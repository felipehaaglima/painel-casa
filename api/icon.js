// Icone PNG gerado em codigo (sem binario no repo): fundo preto,
// anel verde de relogio com ponteiros roxos. Serve 512x512; o iOS
// redimensiona para apple-touch-icon.
const zlib = require('zlib');

const SIZE = 512;
let cached = null;

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq ? ((px - x1) * dx + (py - y1) * dy) / lenSq : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

function buildPng() {
  const cx = SIZE / 2;
  const cy = SIZE / 2;
  const ringR = SIZE * 0.34;
  const ringW = SIZE * 0.045;
  const raw = Buffer.alloc(SIZE * (1 + SIZE * 4));
  let o = 0;
  for (let y = 0; y < SIZE; y++) {
    raw[o++] = 0; // filter: none
    for (let x = 0; x < SIZE; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      const d = Math.hypot(x - cx, y - cy);
      if (Math.abs(d - ringR) <= ringW) {
        r = 46; g = 204; b = 113; // verde do saldo
      }
      // Ponteiros: hora ~10h10, roxos.
      const hour = distToSegment(x, y, cx, cy, cx - ringR * 0.52, cy - ringR * 0.52);
      const minute = distToSegment(x, y, cx, cy, cx + ringR * 0.72, cy - ringR * 0.42);
      if (hour <= SIZE * 0.028 || minute <= SIZE * 0.022 || d <= SIZE * 0.035) {
        r = 155; g = 89; b = 182;
      }
      raw[o++] = r;
      raw[o++] = g;
      raw[o++] = b;
      raw[o++] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0);
  ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

module.exports = (req, res) => {
  if (!cached) cached = buildPng();
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.status(200).send(cached);
};
