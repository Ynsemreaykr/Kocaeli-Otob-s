/**
 * Saf Node.js ile PNG PWA ikonları üretir (ek bağımlılık gerektirmez).
 * #064E3B arka plan üzerinde sade beyaz otobüs simgesi.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'icons');
fs.mkdirSync(OUT, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function makeIcon(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const bg = [6, 78, 59, 255]; // #064E3B
  const fg = [255, 255, 255, 255];
  const mint = [232, 245, 236, 255]; // #E8F5EC

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      let col = bg;

      // Otobüs gövdesi (merkezde yuvarlatılmış dikdörtgen)
      const inBody = nx >= 0.24 && nx <= 0.76 && ny >= 0.22 && ny <= 0.74;
      const inWindshield = nx >= 0.29 && nx <= 0.71 && ny >= 0.30 && ny <= 0.50;
      const inLightL = Math.hypot(nx - 0.34, ny - 0.62) <= 0.045;
      const inLightR = Math.hypot(nx - 0.66, ny - 0.62) <= 0.045;
      const inWheelL = nx >= 0.29 && nx <= 0.39 && ny > 0.74 && ny <= 0.80;
      const inWheelR = nx >= 0.61 && nx <= 0.71 && ny > 0.74 && ny <= 0.80;

      if (inBody || inWheelL || inWheelR) col = fg;
      if (inWindshield) col = bg;
      if (inLightL || inLightR) col = mint;

      const idx = rowStart + 1 + x * 4;
      raw[idx] = col[0];
      raw[idx + 1] = col[1];
      raw[idx + 2] = col[2];
      raw[idx + 3] = col[3];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

fs.writeFileSync(path.join(OUT, 'icon-192.png'), makeIcon(192));
fs.writeFileSync(path.join(OUT, 'icon-512.png'), makeIcon(512));
fs.writeFileSync(path.join(OUT, 'apple-touch-icon.png'), makeIcon(180));
console.log('PWA ikonları oluşturuldu:', fs.readdirSync(OUT).join(', '));
