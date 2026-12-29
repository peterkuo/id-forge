// Geometric keytag / binary block stamp icon for ID Forge.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

function inRoundedRect(px, py, x0, y0, x1, y1, r) {
  if (px < x0 || px > x1 || py < y0 || py > y1) return false;
  const cx = Math.max(x0 + r, Math.min(x1 - r, px));
  const cy = Math.max(y0 + r, Math.min(y1 - r, py));
  return Math.hypot(px - cx, py - cy) <= r;
}

const BG = 0x2f4d43;
const PLATE = 0xfaf6eb;
const ACCENT_BAR = 0xc59b52;
const INK = 0x2f4d43;

const bars = [
  [0.24, 0.43, 0.45, 0.49, ACCENT_BAR],
  [0.49, 0.43, 0.62, 0.49, INK],
  [0.66, 0.43, 0.76, 0.49, INK],
  [0.24, 0.56, 0.36, 0.62, INK],
  [0.40, 0.56, 0.76, 0.62, INK],
  [0.24, 0.69, 0.56, 0.75, ACCENT_BAR],
  [0.60, 0.69, 0.76, 0.75, INK]
];

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const px = (x + 0.5) / n;
      const py = (y + 0.5) / n;
      let col = BG;

      if (inRoundedRect(px, py, 0.16, 0.18, 0.84, 0.84, 0.08)) {
        col = PLATE;
        if (Math.hypot(px - 0.50, py - 0.28) <= 0.045) {
          col = BG;
        } else {
          for (const [x0, y0, x1, y1, bc] of bars) {
            if (inRoundedRect(px, py, x0, y0, x1, y1, 0.02)) {
              col = bc;
              break;
            }
          }
        }
      }

      data.writeUIntBE(col, y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }

  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
