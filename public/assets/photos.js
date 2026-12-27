import { imageDimensions, verifyImage } from './storage.js';

const MIB = 1024 * 1024;
const THUMB_WIDTH = 320;
const THUMB_HEIGHT = 200;

async function originalId(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (globalThis.crypto?.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  // Local HTTP without Web Crypto. Non-security checksums for duplicate detection only.
  let a = 2166136261,
    b = 5381;
  for (let start = 0; start < bytes.length; start += MIB) {
    if (start) await new Promise((resolve) => setTimeout(resolve, 0));
    const end = Math.min(start + MIB, bytes.length);
    for (let i = start; i < end; i++) {
      a = Math.imul(a ^ bytes[i], 16777619);
      b = Math.imul(b, 33) ^ bytes[i];
    }
  }
  return [bytes.length, a, b].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
}

function fit({ width, height }, maxWidth, maxHeight) {
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

async function encode(bitmap, size, quality) {
  const canvas = document.createElement('canvas');
  try {
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
  } finally {
    canvas.width = canvas.height = 0;
  }
}

function fileName(file, type) {
  const suffix = type === 'image/jpeg' ? 'jpg' : type.slice(6);
  const base = (file.name || '')
    .split(/[\\/]/)
    .pop()
    .replace(/[\u0000-\u001f]/g, '')
    .trim();
  const existing = base.split('.').pop().toLowerCase();
  if (
    base.includes('.') &&
    base.length <= 255 &&
    (existing === suffix || (suffix === 'jpg' && existing === 'jpeg'))
  )
    return base;
  const stem = base
    .replace(/\.[^.]*$/, '')
    .slice(0, 250)
    .replace(/[\ud800-\udbff]$/, '');
  return (stem || 'Capture') + '.' + suffix;
}

export async function preparePhoto(file) {
  let id, reduced;
  const original = await verifyImage(file, {
    onBitmap: async (bitmap) => {
      id = await originalId(file);
      if (file.size <= MIB && bitmap.width <= 2560 && bitmap.height <= 1600) return;
      // Canvas conversion is optional. A failed encoder must not discard the validated original.
      const copy = await encode(bitmap, fit(bitmap, 2560, 1600), 0.91).catch(() => null);
      if (copy?.type === 'image/webp' && copy.size && copy.size < file.size) reduced = copy;
    },
  });
  const blob = reduced ?? original;
  return { id, name: fileName(file, blob.type), blob };
}

const pending = new Set();
let running = 0;

function pump() {
  while (pending.size && running < 2) {
    const job = pending.values().next().value;
    pending.delete(job);
    running++;
    job().finally(() => {
      running--;
      pump();
    });
  }
}

async function preview(blob, cancelled) {
  const source = await imageDimensions(blob);
  if (cancelled() || (source.width <= THUMB_WIDTH && source.height <= THUMB_HEIGHT)) return blob;
  const size = fit(source, THUMB_WIDTH, THUMB_HEIGHT);
  const bitmap = await createImageBitmap(blob, {
    resizeWidth: size.width,
    resizeHeight: size.height,
    resizeQuality: 'medium',
  }).catch(() => (cancelled() ? null : createImageBitmap(blob)));
  if (!bitmap) return null;
  try {
    if (cancelled()) return null;
    const result = await encode(bitmap, fit(bitmap, THUMB_WIDTH, THUMB_HEIGHT), 0.82);
    return result?.size ? result : blob;
  } finally {
    bitmap.close();
  }
}

export function thumbnail(img, blob) {
  let observer, url;
  let disposed = false,
    started = false;
  const cancelled = () => disposed;

  function revoke() {
    if (!url) return;
    if (img.getAttribute('src') === url) img.removeAttribute('src');
    URL.revokeObjectURL(url);
    url = null;
  }

  async function display(image) {
    url = URL.createObjectURL(image);
    img.decoding = 'async';
    img.src = url;
    // Keep fallback decodes in the same bounded queue as thumbnail generation.
    await img.decode?.();
  }

  async function load() {
    started = true;
    observer?.disconnect();
    const image = await preview(blob, cancelled).catch(() => blob);
    if (disposed || !image) return;
    try {
      await display(image);
    } catch {
      revoke();
      if (!disposed && image !== blob) await display(blob).catch(revoke);
    }
  }

  function enqueue() {
    if (disposed || started) return;
    pending.add(load);
    pump();
  }

  if (typeof IntersectionObserver === 'function') {
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.at(-1)?.isIntersecting) enqueue();
        else pending.delete(load);
      },
      { rootMargin: '320px' },
    );
    observer.observe(img);
  } else {
    enqueue();
  }

  return () => {
    if (disposed) return;
    disposed = true;
    observer?.disconnect();
    pending.delete(load);
    revoke();
    img = blob = observer = null;
  };
}
