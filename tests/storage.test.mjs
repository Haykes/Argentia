import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  NotebookStore,
  decodeBackup,
  encodeBackup,
  verifyImage,
  MAX_INBOX,
  imageDimensions,
} from '../public/assets/storage.js';

const screens = [
  { id: 'reputation', fields: ['Rang', 'EXP'] },
  { id: 'boss', fields: [] },
];
const onePixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const file = (bytes = onePixel, type = 'image/png') => new Blob([bytes], { type });
const example = () => ({
  id: 'reputation',
  done: true,
  answers: ['0', '430 / 1250'],
  notes: 'À vérifier\n<texte> 📝',
  updated: '2026-03-04T20:33:21.000Z',
  photos: [],
});
const backup = (records, version = 1) => new Blob([JSON.stringify({ format: 'argentia', version, records })]);

// Node has no image decoder. This stand-in only recognises the exact test fixture.
function installDecoder(t) {
  const original = globalThis.createImageBitmap;
  let closed = 0;
  globalThis.createImageBitmap = async (blob) => {
    if (!onePixel.equals(Buffer.from(await blob.arrayBuffer()))) throw new Error('Invalid PNG');
    return {
      width: 1,
      height: 1,
      close() {
        closed++;
      },
    };
  };
  t.after(() => {
    if (original) globalThis.createImageBitmap = original;
    else delete globalThis.createImageBitmap;
  });
  return () => closed;
}

test('round trip preserves French text, zeroes, missing answers and an empty notebook', async () => {
  for (const data of [[], [example(), { ...example(), id: 'boss', answers: [], done: false }]]) {
    const exported = await encodeBackup(data);
    assert.equal(exported.type, 'application/json');
    assert.deepEqual(await decodeBackup(exported, screens), data);
  }
});

test('photo bytes survive backup and restore, without leaking local paths or extra properties', async (t) => {
  const closed = installDecoder(t);
  const image = await verifyImage(file(onePixel, ''));
  assert.equal(image.type, 'image/png');
  const photo = { id: 'photo-1', name: 'Écran.png', blob: image };
  const source = { ...example(), photos: [photo], ignored: 'unrelated' };
  const exported = await encodeBackup([source]);
  assert.doesNotMatch(await exported.text(), /unrelated/);
  const [restored] = await decodeBackup(exported, screens);
  const [copy] = restored.photos;
  assert.equal(copy.id, photo.id);
  assert.equal(copy.name, photo.name);
  assert.equal(copy.blob.type, 'image/png');
  assert.deepEqual(Buffer.from(await copy.blob.arrayBuffer()), onePixel);
  assert.equal(closed(), 2);
  assert.equal(source.photos[0].blob, image);
});

test('rejects malformed, oversized and disguised images before storing them', async (t) => {
  installDecoder(t);
  const hugeDimensions = Buffer.from(onePixel);
  hugeDimensions.writeUInt32BE(20000, 16);
  await assert.rejects(verifyImage(file(hugeDimensions)), /Dimensions/);
  await assert.rejects(verifyImage(file(Buffer.alloc(12 * 1024 * 1024 + 1))), /12 Mio/);
  await assert.rejects(verifyImage(file(onePixel, 'image/jpeg')), /Capture/);
  await assert.rejects(verifyImage(file('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), /Capture/);
  await assert.rejects(verifyImage(file(onePixel.subarray(0, 40))), /Capture/);
  await assert.rejects(verifyImage(file(Buffer.alloc(30, 0xff), 'image/jpeg')), /Capture/);
});

test('rejects wrong format, unknown versions and inconsistent records', async () => {
  await assert.rejects(decodeBackup(new Blob(['not JSON']), screens), /JSON/);
  await assert.rejects(decodeBackup(new Blob(['{}']), screens), /Argentia/);
  await assert.rejects(decodeBackup(backup([], 2), screens), /Argentia/);
  await assert.rejects(decodeBackup(backup([example(), example()]), screens), /double/);
  for (const patch of [
    { id: 'unknown' },
    { id: '__proto__' },
    { updated: 'yesterday' },
    { done: 'true' },
    { notes: 'a'.repeat(10001) },
    { answers: ['too', 'many', 'answers'] },
    { answers: [true] },
    { photos: {} },
    { photos: Array(65).fill(null) },
  ]) {
    await assert.rejects(decodeBackup(backup([{ ...example(), ...patch }]), screens));
  }
});

test('never follows external links and validates every image in an import', async (t) => {
  installDecoder(t);
  const photo = { id: 'p1', name: 'a.png', data: 'data:image/png;base64,' + onePixel.toString('base64') };
  for (const patch of [
    { data: 'https://example.invalid/image.png' },
    { data: 'data:image/svg+xml;base64,PHN2Zz4=' },
    { data: 'data:image/png;base64,%%%%' },
    { data: 'data:image/png;base64,PHN2Zz4=' },
    { name: '../image.png' },
    { name: 'folder\\image.png' },
    { id: 'p1' },
  ]) {
    const photos = [photo, { ...photo, id: 'p2', ...patch }];
    await assert.rejects(decodeBackup(backup([{ ...example(), photos }]), screens));
  }
});

test('no IndexedDB returns explicit errors instead of claiming persistent storage', async () => {
  const db = new NotebookStore();
  await assert.rejects(db.open(), /Stockage local/);
  await assert.rejects(db.all(), /Stockage local/);
  await assert.rejects(db.put(example()), /Stockage local/);
  await assert.rejects(db.replace([]), /Stockage local/);
  await assert.rejects(db.replace([example(), example()]), /double/);
});

test('a failed replacement aborts the same transaction that cleared the store', async (t) => {
  const original = globalThis.indexedDB;
  t.after(() => {
    if (original) globalThis.indexedDB = original;
    else delete globalThis.indexedDB;
  });
  const actions = [];
  const store = {
    clear() {
      actions.push('clear');
    },
    add() {
      throw new Error('DataCloneError');
    },
    put() {
      actions.push('put');
    },
  };
  const transaction = {
    objectStore() {
      return store;
    },
    abort() {
      actions.push('abort');
    },
  };
  const request = {
    result: {
      transaction() {
        return transaction;
      },
    },
  };
  globalThis.indexedDB = {
    open() {
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  };
  const db = new NotebookStore();
  await db.open();
  await assert.rejects(db.replace([example()]), /Stockage local/);
  assert.deepEqual(actions, ['clear', 'abort']);

  // A successful put request can still fail when the transaction tries to commit.
  const saving = db.put(example());
  transaction.error = { name: 'QuotaExceededError' };
  transaction.onabort();
  await assert.rejects(saving, /Espace local/);
});

test('le bitmap reste accessible pendant le traitement asynchrone, puis est fermé même après erreur', async (t) => {
  const closed = installDecoder(t);
  assert.deepEqual(await imageDimensions(file()), { width: 1, height: 1 });
  const blob = await verifyImage(file(), {
    onBitmap: async (bitmap) => {
      await Promise.resolve();
      assert.equal(bitmap.width, 1);
      assert.equal(closed(), 0);
    },
  });
  assert.equal(closed(), 1);
  assert.deepEqual(Buffer.from(await blob.arrayBuffer()), onePixel);
  await assert.rejects(
    verifyImage(file(), {
      onBitmap: async () => {
        throw new Error('Interruption');
      },
    }),
    /Interruption/,
  );
  assert.equal(closed(), 2);
});

const inbox = (count, blob = file()) => ({
  ...example(),
  id: 'inbox',
  answers: [],
  done: false,
  photos: Array.from({ length: count }, (_, i) => ({ id: 'p' + i, name: i + '.png', blob })),
});
const catalog = [...screens, { id: 'inbox', fields: [] }];

test('seule la boîte accepte 256 captures avec le format JSON existant', async (t) => {
  const closed = installDecoder(t);
  assert.equal(MAX_INBOX, 256);
  const bytes = await encodeBackup([inbox(256)]);
  assert.equal(bytes.type, 'application/json');
  const [restored] = await decodeBackup(bytes, catalog);
  assert.equal(restored.photos.length, 256);
  assert.equal(closed(), 256);
  await assert.rejects(encodeBackup([inbox(257)]), /256/);
  await assert.rejects(encodeBackup([{ ...inbox(65), id: 'boss' }]), /64/);
  const [oversized] = JSON.parse(await bytes.text()).records;
  oversized.photos.push({ ...oversized.photos[0], id: 'extra' });
  await assert.rejects(decodeBackup(backup([oversized]), catalog), /256/);
});

const mib = 1024 * 1024;
test('un gros lot devient une archive sans lecture globale ni conversion Base64', async (t) => {
  // Le décodeur de test ne lit que le pixel témoin au début de chaque bloc.
  const original = globalThis.createImageBitmap;
  t.after(() => {
    if (original) globalThis.createImageBitmap = original;
    else delete globalThis.createImageBitmap;
  });
  let active = 0,
    decoded = 0;
  globalThis.createImageBitmap = async (blob) => {
    assert.equal(active++, 0);
    assert.deepEqual(Buffer.from(await blob.slice(0, onePixel.length).arrayBuffer()), onePixel);
    return {
      width: 1,
      height: 1,
      close() {
        active--;
        decoded++;
      },
    };
  };
  const big = file(Buffer.concat([onePixel, Buffer.alloc(11 * mib)]));
  big.arrayBuffer = () => assert.fail('L’export ne doit pas matérialiser les images.');
  const bytes = await encodeBackup([inbox(3, big), example()]);
  assert.equal(bytes.type, 'application/octet-stream');
  assert.ok(bytes.size > 33 * mib && bytes.size < 34 * mib);
  bytes.arrayBuffer = bytes.text = () => assert.fail('Lecture complète de l’archive');
  const header = Buffer.from(await bytes.slice(0, 12).arrayBuffer());
  assert.equal(header.toString('ascii', 0, 8), 'ARGENTIA');
  const manifest = await bytes.slice(12, 12 + header.readUInt32BE(8)).text();
  assert.doesNotMatch(manifest, /base64|data:image/);
  const [box, record] = await decodeBackup(bytes, catalog);
  assert.equal(decoded, 3);
  assert.equal(box.photos[2].blob.size, big.size);
  assert.equal(box.photos[2].name, '2.png');
  assert.deepEqual(record, example());
  await assert.rejects(encodeBackup([inbox(200, big)]), /2 Gio/);
});

function archive(changes = {}, version = 2, payload = onePixel) {
  const photo = { id: 'p0', name: 'écran.png', type: 'image/png', size: onePixel.length, ...changes };
  const manifest = Buffer.from(
    JSON.stringify({ format: 'argentia', version, records: [{ ...example(), photos: [photo] }] }),
  );
  const header = Buffer.alloc(12);
  header.write('ARGENTIA');
  header.writeUInt32BE(manifest.length, 8);
  return new Blob([header, manifest, payload]);
}

test('le contenu distingue les formats, sans se fier au suffixe ni au type MIME', async (t) => {
  installDecoder(t);
  const bytes = archive();
  const [record] = await decodeBackup(new Blob([bytes], { type: 'application/json' }), screens);
  assert.deepEqual(Buffer.from(await record.photos[0].blob.arrayBuffer()), onePixel);
  assert.equal(record.photos[0].name, 'écran.png');
  assert.deepEqual(
    await decodeBackup(new Blob([backup([example()])], { type: 'application/octet-stream' }), screens),
    [example()],
  );
  for (const invalid of [
    bytes.slice(0, 8),
    bytes.slice(0, -1),
    new Blob([bytes, '!']),
    new Blob(['ARGENTIA', Buffer.from([255, 255, 255, 255])]),
    archive({}, 1),
    archive({ type: 'image/jpeg' }),
    archive({ size: -1 }),
    archive({ size: 42.5 }),
    archive({ data: 'inattendu' }),
    archive({}, 2, Buffer.alloc(onePixel.length)),
  ])
    await assert.rejects(decodeBackup(invalid, screens));
});

test('un classement vérifie toutes les versions avant écriture et accepte une boîte vide', async (t) => {
  const original = globalThis.indexedDB;
  t.after(() => {
    if (original) globalThis.indexedDB = original;
    else delete globalThis.indexedDB;
  });
  const writes = [];
  const box = inbox(0);
  let tx;
  const store = {
    get(id) {
      const request = { result: id === 'inbox' ? box : undefined };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
    put(record) {
      writes.push(record.id);
      if (writes.length === 2) queueMicrotask(() => tx.oncomplete());
    },
  };
  const request = {
    result: {
      transaction() {
        tx = {
          objectStore: () => store,
          abort() {
            tx.onabort();
          },
        };
        return tx;
      },
    },
  };
  globalThis.indexedDB = {
    open() {
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  };
  const db = new NotebookStore();
  await db.open();
  const changes = [
    { record: example(), expectedUpdate: null },
    { record: box, expectedUpdate: null },
  ];
  await assert.rejects(db.putMany(changes), /autre onglet/);
  assert.deepEqual(writes, []);
  changes[1].expectedUpdate = box.updated;
  await db.putMany(changes);
  assert.deepEqual(writes, ['reputation', 'inbox']);
  await assert.rejects(db.putMany([changes[0], changes[0]]), /double/);
});
