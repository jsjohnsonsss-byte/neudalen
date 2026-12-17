const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export class RepoError extends Error {
  constructor(public code: string, message: string) {
    super(message);
    this.name = 'RepoError';
  }
}

export function uuid(): string {
  const g = globalThis as unknown as { crypto?: { randomUUID?: () => string } };
  if (g.crypto?.randomUUID) return g.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function mix64(input: string): [number, number] {
  let h1 = 0x811c9dc5 >>> 0;
  let h2 = 0x01000193 >>> 0;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + c, 0x85ebca6b) >>> 0;
  }
  h1 ^= h1 >>> 16;
  h1 = Math.imul(h1, 0x2545f491) >>> 0;
  h2 ^= h2 >>> 13;
  h2 = Math.imul(h2, 0xc2b2ae35) >>> 0;
  return [h1 >>> 0, h2 >>> 0];
}

export function fingerprint(text: string): string {
  const [a, b] = mix64(text);
  let v = (BigInt(a) << 28n) | BigInt(b >>> 4);
  let out = '';
  for (let i = 0; i < 12; i++) {
    out = ALPHABET[Number(v & 31n)] + out;
    v >>= 5n;
  }
  return out;
}

export function formatCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}`;
}

export function toB64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i] as number);
  const g = globalThis as unknown as { btoa?: (x: string) => string };
  if (typeof g.btoa === 'function') return g.btoa(bin);
  const B = (globalThis as unknown as {
    Buffer?: { from: (b: Uint8Array) => { toString: (enc: string) => string } };
  }).Buffer;
  if (B) return B.from(bytes).toString('base64');
  throw new RepoError('E_B64', 'нет кодировщика');
}

export function fromB64(text: string): string {
  const g = globalThis as unknown as { atob?: (x: string) => string };
  let bytes: Uint8Array;
  if (typeof g.atob === 'function') {
    const bin = g.atob(text);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } else {
    const B = (globalThis as unknown as { Buffer?: { from: (s: string, enc: string) => Uint8Array } }).Buffer;
    if (!B) throw new RepoError('E_B64', 'нет декодера');
    bytes = B.from(text, 'base64');
  }
  return new TextDecoder().decode(bytes);
}
