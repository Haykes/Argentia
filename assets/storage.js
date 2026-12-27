const MIB = 1024 * 1024;
const MAX_IMAGE = 12 * MIB;
const MAX_JSON = 256 * MIB;
const MAX_ARCHIVE = 2048 * MIB;
const MAX_MANIFEST = 32 * MIB;
const MAGIC = new TextEncoder().encode('ARGENTIA');
const HEADER_SIZE = MAGIC.length + 4;
const ARCHIVE_LIMIT =
  'Une sauvegarde .argentia est limitée à 2 Gio. Conserve tes captures avant de les retirer.';
const MAX_PHOTOS = 64;
export const MAX_INBOX = 256;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const STORE = 'screens';
const INVALID_IMAGE = 'Capture illisible. Choisis une image PNG, JPEG ou WebP valide.';

function check(condition, message = 'Le contenu de la sauvegarde est invalide.') {
  if (!condition) throw new Error(message);
}

function storageError(error) {
  const message =
    error?.name === 'QuotaExceededError'
      ? 'Espace local insuffisant. Exporte ton carnet avant de libérer de la place.'
      : 'Stockage local indisponible. Vérifie les autorisations du navigateur et recharge la page.';
  return new Error(message, { cause: error });
}

export class NotebookStore {
  #db;

  async open() {
    if (this.#db) return;
    let request;
    try {
      // Different GitHub Pages projects can share the same origin.
      const path = new URL('../', import.meta.url).pathname;
      request = indexedDB.open('argentia:' + path, 1);
    } catch (error) {
      throw storageError(error);
    }

    return new Promise((resolve, reject) => {
      let blocked = false;
      request.onblocked = () => {
        blocked = true;
        reject(new Error('Ferme les autres onglets Argentia puis recharge cette page.'));
      };
      request.onerror = () => reject(storageError(request.error));
      request.onupgradeneeded = () => {
        if (blocked) return request.transaction.abort();
        request.result.createObjectStore(STORE, { keyPath: 'id' });
      };
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) return db.close();
        this.#db = db;
        db.onclose = db.onversionchange = () => {
          db.close();
          if (this.#db === db) this.#db = undefined;
        };
        resolve();
      };
    });
  }

  all() {
    return this.#run('readonly', (store) => store.getAll());
  }

  async put(record, expectedUpdate) {
    const data = cleanRecord(record);
    await this.#run(
      'readwrite',
      (store) => store.put(data),
      expectedUpdate === undefined ? null : { id: data.id, expectedUpdate },
    );
  }

  async putMany(changes) {
    check(Array.isArray(changes) && changes.length > 0);
    const records = cleanRecords(changes.map((change) => change.record));
    const guards = changes.map(({ record, expectedUpdate }) => {
      check(expectedUpdate === null || typeof expectedUpdate === 'string');
      return { id: record.id, expectedUpdate };
    });
    await this.#run(
      'readwrite',
      (store) => {
        for (const record of records) store.put(record);
      },
      guards,
    );
  }

  async replace(records) {
    const data = cleanRecords(records);
    await this.#run('readwrite', (store) => {
      store.clear();
      for (const record of data) store.add(record);
    });
  }

  // Only resolve on commit. Even a synchronous cloning error after clear() must roll back.
  #run(mode, operation, guard = null) {
    return new Promise((resolve, reject) => {
      let transaction;
      try {
        transaction = this.#db.transaction(STORE, mode);
        const store = transaction.objectStore(STORE);
        let request, conflict;
        transaction.oncomplete = () => resolve(request?.result);
        transaction.onabort = () => reject(conflict || storageError(transaction.error));
        if (!guard) {
          request = operation(store);
          return;
        }
        // Vérifier toutes les versions avant la première écriture dans la même transaction.
        const guards = Array.isArray(guard) ? guard : [guard];
        let pending = guards.length;
        for (const { id, expectedUpdate } of guards) {
          const current = store.get(id);
          current.onsuccess = () => {
            if ((current.result?.updated ?? null) !== expectedUpdate) {
              conflict = new Error(
                'Cette fiche a changé dans un autre onglet. Copie tes modifications puis rouvre la fiche pour la mettre à jour.',
              );
              transaction.abort();
              return;
            }
            if (--pending !== 0) return;
            try {
              request = operation(store);
            } catch {
              transaction.abort();
            }
          };
        }
      } catch (error) {
        transaction?.abort();
        reject(storageError(error));
      }
    });
  }
}

// Read the encoded dimensions before asking the browser to allocate decoded pixels.
function jpegDimensions(bytes) {
  let pos = 2;
  while (pos + 8 < bytes.byteLength) {
    check(bytes.getUint8(pos++) === 0xff, INVALID_IMAGE);
    while (pos < bytes.byteLength && bytes.getUint8(pos) === 0xff) pos++;
    check(pos + 8 <= bytes.byteLength, INVALID_IMAGE);
    const marker = bytes.getUint8(pos++);
    const length = bytes.getUint16(pos);
    check(length >= 2 && pos + length <= bytes.byteLength, INVALID_IMAGE);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      check(length >= 8, INVALID_IMAGE);
      return [bytes.getUint16(pos + 5), bytes.getUint16(pos + 3)];
    }
    check(marker !== 0xda && marker !== 0xd9, INVALID_IMAGE);
    pos += length;
  }
  throw new Error(INVALID_IMAGE);
}

function imageHeader(bytes) {
  const size = bytes.byteLength;
  const signature = (offset) => String.fromCharCode(...new Uint8Array(bytes.buffer, offset, 4));
  if (bytes.getUint32(0) === 0x89504e47 && bytes.getUint32(4) === 0x0d0a1a0a) {
    check(bytes.getUint32(8) === 13 && signature(12) === 'IHDR', INVALID_IMAGE);
    return ['image/png', bytes.getUint32(16), bytes.getUint32(20)];
  }
  if (bytes.getUint16(0) === 0xffd8) {
    return ['image/jpeg', ...jpegDimensions(bytes)];
  }
  if (signature(0) === 'RIFF' && signature(8) === 'WEBP') {
    check(bytes.getUint32(4, true) + 8 === size, INVALID_IMAGE);
    const dimensions = bytes.getUint32(21, true);
    switch (signature(12)) {
      case 'VP8X':
        return [
          'image/webp',
          1 + (bytes.getUint32(24, true) & 0xffffff),
          1 + (bytes.getUint32(26, true) >>> 8),
        ];
      case 'VP8L':
        return ['image/webp', 1 + (dimensions & 0x3fff), 1 + ((dimensions >>> 14) & 0x3fff)];
      case 'VP8 ':
        return ['image/webp', bytes.getUint16(26, true) & 0x3fff, bytes.getUint16(28, true) & 0x3fff];
    }
  }
  throw new Error(INVALID_IMAGE);
}

function checkDimensions(width, height) {
  check(
    width && height && Math.max(width, height) <= 16384 && width * height <= 32000000,
    'Dimensions invalides. Limite de 32 mégapixels et 16 384 pixels par côté.',
  );
}

export async function imageDimensions(blob) {
  const [, width, height] = imageHeader(new DataView(await blob.arrayBuffer()));
  checkDimensions(width, height);
  return { width, height };
}

export async function verifyImage(file, { onBitmap } = {}) {
  check(file instanceof Blob && file.size >= 30, INVALID_IMAGE);
  check(file.size <= MAX_IMAGE, 'Chaque capture est limitée à 12 Mio.');
  const [type, width, height] = imageHeader(new DataView(await file.arrayBuffer()));
  check(!file.type || file.type === type, INVALID_IMAGE);
  checkDimensions(width, height);

  const blob = file.slice(0, file.size, type);
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch (error) {
    throw new Error(INVALID_IMAGE, { cause: error });
  }
  try {
    checkDimensions(bitmap.width, bitmap.height);
    if (onBitmap) await onBitmap(bitmap);
  } finally {
    bitmap.close();
  }
  return blob;
}

const validId = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(value);
const validText = (value) => typeof value === 'string' && value.length <= 10000;

function checkPhotoCount(id, photos) {
  const inbox = id === 'inbox';
  check(
    Array.isArray(photos) && photos.length <= (inbox ? MAX_INBOX : MAX_PHOTOS),
    inbox ? 'Maximum 256 captures dans la boîte d’import.' : 'Maximum 64 captures par fiche.',
  );
}

function cleanRecord(record) {
  check(record && validId(record.id));
  const { id, done, answers, notes, updated, photos } = record;
  check(typeof done === 'boolean');
  check(validText(notes), 'Les notes sont limitées à 10 000 caractères.');
  check(
    Array.isArray(answers) && answers.length <= 100 && [...answers].every(validText),
    'Chaque réponse est limitée à 10 000 caractères.',
  );
  check(
    typeof updated === 'string' && /^\d{4}-\d\d-\d\dT/.test(updated) && Number.isFinite(Date.parse(updated)),
  );
  checkPhotoCount(id, photos);
  const ids = new Set();
  const images = Array.from(photos, (photo) => {
    check(photo && validId(photo.id) && !ids.has(photo.id));
    ids.add(photo.id);
    check(
      typeof photo.name === 'string' && photo.name.length <= 255 && !/[\u0000-\u001f\\/]/.test(photo.name),
    );
    check(
      photo.blob instanceof Blob &&
        photo.blob.size >= 30 &&
        photo.blob.size <= MAX_IMAGE &&
        IMAGE_TYPES.includes(photo.blob.type),
      INVALID_IMAGE,
    );
    return { id: photo.id, name: photo.name, blob: photo.blob };
  });
  return { id, done, answers: [...answers], notes, updated, photos: images };
}

function cleanRecords(records) {
  check(Array.isArray(records));
  const data = Array.from(records, (record) => cleanRecord(record));
  check(new Set(data.map((record) => record.id)).size === data.length, 'Une fiche est présente en double.');
  return data;
}

async function dataURL(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.toBase64) return 'data:' + blob.type + ';base64,' + bytes.toBase64();
  // Multiples of 3 guarantee no intermediate Base64 padding.
  let url = 'data:' + blob.type + ';base64,';
  const step = 24576;
  for (let i = 0; i < bytes.length; i += step) {
    url += btoa(String.fromCharCode(...bytes.subarray(i, i + step)));
  }
  return url;
}

function readDataURL(url) {
  check(typeof url === 'string', INVALID_IMAGE);
  const type = IMAGE_TYPES.find((t) => url.startsWith('data:' + t + ';base64,'));
  check(type, INVALID_IMAGE);
  const encoded = url.slice(url.indexOf(',') + 1);
  check(
    encoded.length <= (MAX_IMAGE * 4) / 3 &&
      encoded.length % 4 === 0 &&
      /^[a-zA-Z0-9+/]+={0,2}$/.test(encoded),
    INVALID_IMAGE,
  );
  const raw = atob(encoded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new Blob([bytes], { type });
}

// V2 : signature ASCII, longueur du manifeste UTF-8 (uint32 big-endian),
// manifeste JSON, puis octets des images dans l’ordre des fiches et des photos.
function encodeArchive(data, imageBytes) {
  const images = [];
  const records = data.map((record) => ({
    ...record,
    photos: record.photos.map(({ id, name, blob }) => {
      images.push(blob);
      return { id, name, type: blob.type, size: blob.size };
    }),
  }));
  const manifest = new Blob([JSON.stringify({ format: 'argentia', version: 2, records })]);
  check(manifest.size <= MAX_MANIFEST, 'Le descriptif de la sauvegarde dépasse 32 Mio.');
  check(HEADER_SIZE + manifest.size + imageBytes <= MAX_ARCHIVE, ARCHIVE_LIMIT);
  const header = new Uint8Array(HEADER_SIZE);
  header.set(MAGIC);
  new DataView(header.buffer).setUint32(MAGIC.length, manifest.size);
  return new Blob([header, manifest, ...images], { type: 'application/octet-stream' });
}

export async function encodeBackup(records) {
  const data = cleanRecords(records);
  const imageBytes = data.reduce((sum, r) => r.photos.reduce((n, p) => n + p.blob.size, sum), 0);
  if (imageBytes > 32 * MIB) return encodeArchive(data, imageBytes);
  // Keep only one record's Base64 strings in memory at a time.
  const parts = ['{"format":"argentia","version":1,"records":['];
  for (const record of data) {
    const photos = [];
    for (const { id, name, blob } of record.photos) photos.push({ id, name, data: await dataURL(blob) });
    if (parts.length > 1) parts.push(',');
    parts.push(new Blob([JSON.stringify({ ...record, photos })]));
  }
  parts.push(']}');
  const result = new Blob(parts, { type: 'application/json' });
  check(result.size <= MAX_JSON, 'La sauvegarde JSON dépasse 256 Mio.');
  return result;
}

export async function decodeBackup(file, screens) {
  check(file instanceof Blob && file.size <= MAX_ARCHIVE, ARCHIVE_LIMIT);
  const header = new Uint8Array(await file.slice(0, HEADER_SIZE).arrayBuffer());
  const binary = MAGIC.every((byte, i) => byte === header[i]);
  let offset = 0;
  if (binary) {
    check(header.length === HEADER_SIZE, 'En-tête .argentia incomplet.');
    const length = new DataView(header.buffer).getUint32(MAGIC.length);
    offset = HEADER_SIZE + length;
    check(
      length > 0 && length <= MAX_MANIFEST && offset <= file.size,
      'Taille du manifeste .argentia invalide.',
    );
  } else {
    check(file.size <= MAX_JSON, 'Choisis un fichier JSON de 256 Mio maximum.');
  }
  let data;
  try {
    const json = binary
      ? new TextDecoder('utf-8', { fatal: true }).decode(await file.slice(HEADER_SIZE, offset).arrayBuffer())
      : await file.text();
    data = JSON.parse(json);
  } catch (error) {
    throw new Error(binary ? 'Manifeste .argentia illisible.' : 'Impossible de lire ce fichier JSON.', {
      cause: error,
    });
  }
  check(
    data?.format === 'argentia' && data.version === (binary ? 2 : 1) && Array.isArray(data.records),
    'Choisis une sauvegarde exportée par Argentia.',
  );
  const fields = new Map(screens.map((screen) => [screen.id, screen.fields.length]));
  check(data.records.length <= fields.size);
  for (const record of data.records) {
    check(record && fields.has(record.id), 'Cette sauvegarde contient une fiche inconnue.');
    check(Array.isArray(record.answers) && record.answers.length <= fields.get(record.id));
    checkPhotoCount(record.id, record.photos);
    for (const photo of record.photos) {
      check(photo && typeof photo === 'object' && !Array.isArray(photo));
      if (binary) {
        const { type, size } = photo;
        check(!('data' in photo) && IMAGE_TYPES.includes(type), INVALID_IMAGE);
        check(
          Number.isSafeInteger(size) && size >= 30 && size <= MAX_IMAGE && offset + size <= file.size,
          'Une capture est incomplète ou de taille invalide.',
        );
        photo.blob = file.slice(offset, offset + size, type);
        offset += size;
      } else {
        photo.blob = readDataURL(photo.data);
        delete photo.data;
      }
    }
  }
  if (binary) check(offset === file.size, 'Données inattendues à la fin de la sauvegarde.');
  const records = cleanRecords(data.records);
  // Une seule image décodée à la fois, avant toute écriture dans le carnet.
  for (const record of records) {
    for (const photo of record.photos) photo.blob = await verifyImage(photo.blob);
  }
  return records;
}
