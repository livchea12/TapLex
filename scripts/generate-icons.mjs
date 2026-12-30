import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

const iconsDir = resolve(process.cwd(), 'public/icons');
mkdirSync(iconsDir, { recursive: true });

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderTapLexIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const radius = size * 0.22;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;

      // Rounded square mask
      const dx = Math.max(radius - x, 0, x - (size - 1 - radius));
      const dy = Math.max(radius - y, 0, y - (size - 1 - radius));
      const dist = Math.hypot(dx, dy);

      if (dist > radius + 0.6) {
        rgba[idx + 3] = 0;
        continue;
      }

      const alphaEdge = dist > radius - 0.6 ? Math.max(0, Math.min(1, radius + 0.6 - dist)) : 1;

      // Lighter sky-blue gradient background
      const t = (x + y) / (2 * size);
      let r = Math.round(59 + t * 20);
      let g = Math.round(130 + t * 60);
      let b = Math.round(246 + t * 4);

      // Stylized "T" glyph in white
      const nx = x / size;
      const ny = y / size;
      const inTopBar = ny >= 0.23 && ny <= 0.36 && nx >= 0.22 && nx <= 0.78;
      const inStem = ny >= 0.34 && ny <= 0.78 && nx >= 0.43 && nx <= 0.57;
      // Small accent dot (representing tap/translation)
      const dotDist = Math.hypot(nx - 0.73, ny - 0.72);
      const inDot = dotDist <= 0.085;

      if (inTopBar || inStem) {
        r = 255;
        g = 255;
        b = 255;
      } else if (inDot) {
        r = 253;
        g = 224;
        b = 71;
      }

      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = Math.round(alphaEdge * 255);
    }
  }

  return encodePng(size, size, rgba);
}

for (const size of [16, 48, 128]) {
  const png = renderTapLexIcon(size);
  writeFileSync(resolve(iconsDir, `icon${size}.png`), png);
}

console.log('Generated TapLex icons (16, 48, 128).');
