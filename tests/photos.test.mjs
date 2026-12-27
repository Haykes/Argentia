import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { setImmediate as flush } from 'node:timers/promises';
import { preparePhoto, thumbnail } from '../public/assets/photos.js';

// Stub codecs isolate scaling, scheduling and lifetimes. Playwright exercises the browser codecs.
const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const photo = (name = 'exemple.png') => new File([pixel], name, { type: 'image/png' });

function stub(t, name, value) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value, configurable: true });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  });
}

test('small captures keep original bytes, safe name and identical ID across file names', async (t) => {
  const close = t.mock.fn();
  stub(t, 'createImageBitmap', async () => ({ width: 1, height: 1, close }));
  const first = await preparePhoto(photo('test/dossier/écran.png'));
  assert.equal(first.name, 'écran.png');
  assert.equal(first.id, createHash('sha256').update(pixel).digest('hex'));
  assert.equal(first.id, (await preparePhoto(photo())).id);
  assert.deepEqual(Buffer.from(await first.blob.arrayBuffer()), pixel);
  await assert.rejects(preparePhoto(new Blob(['invalid'])), /illisible/);
  assert.equal(close.mock.callCount(), 2);
});

test('duplicate detection is still deterministic without Web Crypto', async (t) => {
  stub(t, 'crypto', undefined);
  stub(t, 'createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
  const { id } = await preparePhoto(photo());
  assert.match(id, /^[a-f0-9]+$/);
  assert.equal(id, (await preparePhoto(photo('autre.png'))).id);
});

test('resizes proportionally, releases the canvas and keeps smaller originals', async (t) => {
  let width = 4096,
    height = 2048;
  stub(t, 'createImageBitmap', async () => ({ width, height, close() {} }));
  let output = 40;
  const calls = [];
  const canvas = {
    getContext: () => ({ drawImage() {} }),
    toBlob(resolve, type, quality) {
      calls.push([this.width, this.height, type, quality]);
      resolve(new Blob([new Uint8Array(output)], { type }));
    },
  };
  stub(t, 'document', { createElement: () => canvas });
  const first = await preparePhoto(photo());
  assert.equal(first.name, 'exemple.webp');
  assert.equal(first.blob.type, 'image/webp');
  assert.equal(first.id, createHash('sha256').update(pixel).digest('hex'));
  output = pixel.length + 1;
  width = 1000;
  height = 2000;
  const second = await preparePhoto(photo());
  assert.equal(second.name, 'exemple.png');
  assert.equal(second.blob.size, pixel.length);
  width = 640;
  height = 360;
  await preparePhoto(new Blob([pixel, new Uint8Array(1024 * 1024)]));
  assert.deepEqual(calls, [
    [2560, 1280, 'image/webp', 0.91],
    [800, 1600, 'image/webp', 0.91],
    [640, 360, 'image/webp', 0.91],
  ]);
  assert.equal(canvas.width + canvas.height, 0);
});

test('thumbnail loading is lazy and bounded, disposal cancels queued work and revokes URLs', async (t) => {
  const notify = [];
  const releases = [];
  const urls = [];
  stub(
    t,
    'IntersectionObserver',
    class {
      constructor(callback) {
        notify.push(() => callback([{ isIntersecting: true }]));
      }
      observe() {}
      disconnect() {}
    },
  );
  const cleanups = Array.from({ length: 4 }, () =>
    thumbnail(
      {
        getAttribute(key) {
          return this[key];
        },
        removeAttribute(key) {
          delete this[key];
        },
        decode() {
          urls.push(this.src);
          return new Promise((resolve) => releases.push(resolve));
        },
      },
      photo(),
    ),
  );
  await flush();
  assert.equal(urls.length, 0);
  notify.forEach((show) => show());
  await flush();
  assert.equal(urls.length, 2);
  cleanups[2]();
  releases[0]();
  await flush();
  assert.equal(urls.length, 3);
  releases.forEach((release) => release());
  cleanups.forEach((clean) => clean());
  await flush();
  for (const url of urls) await assert.rejects(fetch(url));
});
