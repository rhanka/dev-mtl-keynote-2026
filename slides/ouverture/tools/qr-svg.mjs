// Minimal zero-dependency ISO/IEC 18004 QR Code SVG generator (Byte mode, ECC level M, versions 1..6).
// Produces a crisp black-on-white SVG with a 4-module quiet zone, suitable for build-time embedding.

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
}

function gfMul(a, b) {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecCount) {
  const gen = rsGenerator(ecCount);
  const rem = new Uint8Array(ecCount);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) rem[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return rem;
}

// ISO/IEC 18004 Table 9 — ECC level M (format bits 00) for versions 1..6
const VERSIONS_M = [
  null,
  { ver: 1, size: 21, dataCw: 16, ecPerBlock: 10, blocks: 1, align: [] },
  { ver: 2, size: 25, dataCw: 28, ecPerBlock: 16, blocks: 1, align: [6, 18] },
  { ver: 3, size: 29, dataCw: 44, ecPerBlock: 26, blocks: 1, align: [6, 22] },
  { ver: 4, size: 33, dataCw: 64, ecPerBlock: 18, blocks: 2, align: [6, 26] },
  { ver: 5, size: 37, dataCw: 86, ecPerBlock: 24, blocks: 2, align: [6, 30] },
  { ver: 6, size: 41, dataCw: 108, ecPerBlock: 16, blocks: 4, align: [6, 34] },
];

function encodeCodewords(text) {
  const bytes = Buffer.from(text, 'utf8');
  // 4-bit mode (0100) + 8-bit length + payload bytes => need dataCw >= bytes.length + 2
  const spec = VERSIONS_M.find((v) => v && v.dataCw >= bytes.length + 2);
  if (!spec) throw new Error(`QR payload too long (${bytes.length} bytes, max 106 for v1..6 M)`);

  const bits = [];
  const pushBits = (val, n) => {
    for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  const capBits = spec.dataCw * 8;
  const term = Math.min(4, capBits - bits.length);
  pushBits(0, term);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    data.push(b);
  }
  const pads = [0xec, 0x11];
  for (let p = 0; data.length < spec.dataCw; p++) data.push(pads[p & 1]);

  const blockSize = spec.dataCw / spec.blocks;
  const dataBlocks = [];
  const ecBlocks = [];
  for (let i = 0; i < spec.blocks; i++) {
    const blk = data.slice(i * blockSize, (i + 1) * blockSize);
    dataBlocks.push(blk);
    ecBlocks.push(rsRemainder(blk, spec.ecPerBlock));
  }

  const out = [];
  for (let i = 0; i < blockSize; i++) for (const blk of dataBlocks) out.push(blk[i]);
  for (let i = 0; i < spec.ecPerBlock; i++) for (const ec of ecBlocks) out.push(ec[i]);
  return { spec, codewords: out };
}

function makeMatrix(size) {
  return Array.from({ length: size }, () => new Uint8Array(size));
}

function setFunc(grid, isFunc, r, c, dark) {
  grid[r][c] = dark ? 1 : 0;
  isFunc[r][c] = 1;
}

function drawFinder(grid, isFunc, top, left, size) {
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = top + dr, c = left + dc;
      if (r < 0 || c < 0 || r >= size || c >= size) continue;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const dark = inOuter && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
      setFunc(grid, isFunc, r, c, dark);
    }
  }
}

function drawAlignment(grid, isFunc, cr, cc) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      setFunc(grid, isFunc, cr + dr, cc + dc, dark);
    }
  }
}

function formatBits(maskId) {
  // ECC level M = 00
  const data = (0b00 << 3) | (maskId & 7);
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function writeFormat(grid, isFunc, maskId) {
  const size = grid.length;
  const bits = formatBits(maskId);
  const bit = (i) => (bits >>> i) & 1; // i = 14 (MSB) down to 0 (LSB)
  // Top-left copy
  for (let i = 0; i <= 5; i++) setFunc(grid, isFunc, 8, i, bit(14 - i));
  setFunc(grid, isFunc, 8, 7, bit(8));
  setFunc(grid, isFunc, 8, 8, bit(7));
  setFunc(grid, isFunc, 7, 8, bit(6));
  for (let i = 0; i <= 5; i++) setFunc(grid, isFunc, 5 - i, 8, bit(5 - i));
  // Bottom-left + top-right copy
  for (let i = 0; i <= 6; i++) setFunc(grid, isFunc, size - 1 - i, 8, bit(14 - i));
  setFunc(grid, isFunc, size - 8, 8, 1); // Fixed dark module
  for (let i = 0; i <= 7; i++) setFunc(grid, isFunc, 8, size - 8 + i, bit(7 - i));
}

const MASKS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function penaltyScore(grid) {
  const n = grid.length;
  let score = 0;
  // N1: 5+ consecutive same-colored modules in row/col
  for (let i = 0; i < n; i++) {
    let runR = 1, runC = 1;
    for (let j = 1; j < n; j++) {
      if (grid[i][j] === grid[i][j - 1]) {
        runR++;
        if (runR === 5) score += 3;
        else if (runR > 5) score += 1;
      } else runR = 1;
      if (grid[j][i] === grid[j - 1][i]) {
        runC++;
        if (runC === 5) score += 3;
        else if (runC > 5) score += 1;
      } else runC = 1;
    }
  }
  // N2: 2x2 blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) score += 3;
    }
  }
  // N3: finder-like patterns 10111010000 or 00001011101
  const matchP = (arr, i) => {
    const p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    const p2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    let ok1 = true, ok2 = true;
    for (let k = 0; k < 11; k++) {
      if (arr[i + k] !== p1[k]) ok1 = false;
      if (arr[i + k] !== p2[k]) ok2 = false;
    }
    return (ok1 ? 40 : 0) + (ok2 ? 40 : 0);
  };
  const colBuf = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) colBuf[j] = grid[j][i];
    for (let j = 0; j <= n - 11; j++) {
      score += matchP(grid[i], j) + matchP(colBuf, j);
    }
  }
  // N4: dark ratio balance
  let dark = 0;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) dark += grid[r][c];
  const pct = (dark * 100) / (n * n);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

export function generateQrMatrix(text) {
  const { spec, codewords } = encodeCodewords(text);
  const size = spec.size;
  const base = makeMatrix(size);
  const isFunc = makeMatrix(size);

  drawFinder(base, isFunc, 0, 0, size);
  drawFinder(base, isFunc, 0, size - 7, size);
  drawFinder(base, isFunc, size - 7, 0, size);

  for (const r of spec.align) {
    for (const c of spec.align) {
      if (isFunc[r][c]) continue;
      drawAlignment(base, isFunc, r, c);
    }
  }

  for (let i = 8; i < size - 8; i++) {
    setFunc(base, isFunc, 6, i, i % 2 === 0);
    setFunc(base, isFunc, i, 6, i % 2 === 0);
  }

  // Reserve format info cells before placing data
  writeFormat(base, isFunc, 0);

  // Place data bits in upward/downward 2-column zig-zag
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col = 5;
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (isFunc[row][c]) continue;
        const v = bitIdx < totalBits ? (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1 : 0;
        base[row][c] = v;
        bitIdx++;
      }
    }
    upward = !upward;
  }

  // Pick best mask 0..7
  let bestGrid = null;
  let bestScore = Infinity;
  let bestMask = 0;
  for (let m = 0; m < 8; m++) {
    const candidate = base.map((row) => row.slice());
    const fn = MASKS[m];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r][c] && fn(r, c)) candidate[r][c] ^= 1;
      }
    }
    writeFormat(candidate, isFunc, m);
    const sc = penaltyScore(candidate);
    if (sc < bestScore) {
      bestScore = sc;
      bestGrid = candidate;
      bestMask = m;
    }
  }

  return { grid: bestGrid, size, version: spec.ver, mask: bestMask };
}

export function generateQrSvg(text, { margin = 4, darkColor = '#000000', lightColor = '#ffffff' } = {}) {
  const { grid, size, version, mask } = generateQrMatrix(text);
  const full = size + margin * 2;
  const parts = [];
  for (let r = 0; r < size; r++) {
    let runStart = -1;
    for (let c = 0; c <= size; c++) {
      const on = c < size && grid[r][c] === 1;
      if (on && runStart < 0) runStart = c;
      if (!on && runStart >= 0) {
        parts.push(`M${runStart + margin} ${r + margin}h${c - runStart}v1h-${c - runStart}z`);
        runStart = -1;
      }
    }
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" width="${full * 5}" height="${full * 5}" shape-rendering="crispEdges">` +
    `<rect width="${full}" height="${full}" fill="${lightColor}"/>` +
    `<path fill="${darkColor}" d="${parts.join('')}"/>` +
    `</svg>`;
  return { svg, size, full, version, mask };
}
