import { deflateSync } from 'node:zlib'; import { writeFileSync } from 'node:fs';
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
const star = (() => { const p = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.2 : 0.46, a = -Math.PI / 2 + (i * Math.PI) / 5; p.push([0.5 + r * Math.cos(a), 0.52 + r * Math.sin(a)]); } return p; })();
const inPoly = (x, y) => { let c = false; for (let i = 0, j = 9; i < 10; j = i++) { const [xi, yi] = star[i], [xj, yj] = star[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
function png(n) {
  const S = 3, raw = Buffer.alloc(n * (n * 4 + 1));
  for (let y = 0; y < n; y++) { raw[y * (n * 4 + 1)] = 0; for (let x = 0; x < n; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const u = (x + (sx + .5) / S) / n, v = (y + (sy + .5) / S) / n, k = .22;
      const dx = Math.max(Math.abs(u - .5) - (.5 - k), 0), dy = Math.max(Math.abs(v - .5) - (.5 - k), 0);
      if (Math.hypot(dx, dy) > k) continue; a++;
      if (inPoly(u, v)) { r += 255; g += 255; b += 255; } else { r += 255 - 0 * v; g += 159 - 120 * (u + v) / 2 * 1; b += 10 + 85 * (u + v) / 2; }
    }
    const o = y * (n * 4 + 1) + 1 + x * 4, t = S * S; raw[o] = a ? r / a : 0; raw[o + 1] = a ? g / a : 0; raw[o + 2] = a ? b / a : 0; raw[o + 3] = Math.round((a / t) * 255);
  } }
  const h = Buffer.alloc(13); h.writeUInt32BE(n, 0); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
for (const n of [16, 32, 48, 128]) writeFileSync(new URL(`../icons/icon${n}.png`, import.meta.url), png(n));
