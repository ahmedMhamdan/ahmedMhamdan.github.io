// A picture in LED dots, carried in the page as text: the Arabic words the LCD and the LED wall spell (src/build/
// arabic.ts shapes them at build time; the browser only lights them). Row by row from the top, each row left to
// right, eight dots to a byte with the first dot in the highest bit, in base64.

/** w × h dots, 1 where one is lit. */
export interface Dots {
  w: number;
  h: number;
  m: Uint8Array;
}

/** Dots as the page carries them. */
export interface PackedDots {
  w: number;
  h: number;
  b: string;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function pack({ w, h, m }: Dots): PackedDots {
  const bytes = new Uint8Array(Math.ceil((w * h) / 8));
  for (let i = 0; i < w * h; i++) if (m[i]) bytes[i >> 3] |= 128 >> (i & 7);
  let b = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const left = bytes.length - i;
    b += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (left > 1 ? B64[(n >> 6) & 63] : '=') + (left > 2 ? B64[n & 63] : '=');
  }
  return { w, h, b };
}

export function unpack({ w, h, b }: PackedDots): Dots {
  const m = new Uint8Array(w * h);
  let i = 0;
  for (let at = 0; at < b.length; at += 4) {
    const v = [0, 1, 2, 3].map((k) => B64.indexOf(b[at + k]));
    const n = (v[0] << 18) | (v[1] << 12) | (Math.max(0, v[2]) << 6) | Math.max(0, v[3]);
    for (const byte of [(n >> 16) & 255, (n >> 8) & 255, n & 255])
      for (let bit = 0; bit < 8; bit++, i++) if (i < w * h && byte & (128 >> bit)) m[i] = 1;
  }
  return { w, h, m };
}

/** Rows of "0" and "1", for tests and build errors. */
export const rowsOf = ({ w, h, m }: Dots) =>
  Array.from({ length: h }, (_, y) => Array.from(m.subarray(y * w, y * w + w), (v) => (v ? '1' : '0')).join(''));
