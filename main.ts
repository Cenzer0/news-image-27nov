// news-image-20261127 — "THE WORLD TODAY": a newspaper front page summing up
// Friday 27 November 2026 in six stories. Pure TypeScript, standard library
// only: a software rasterizer, a hand-built 5x7 bitmap font, and a PNG encoder
// (node:zlib). No network, no randomness, no external files — the output is
// byte-identical on every run.
//
// Stories (all reported on 27 Nov 2026):
//  1. EU leaders fail to agree a EUR 45bn loan for Ukraine and the 2028-2034
//     budget after 12+ hours of talks in Brussels.
//  2. US forces disable the MV Pacific Archer in the Gulf of Oman for breaching
//     the Iran blockade; Iran vows action "from the air and sea".
//  3. Russia launches 155 drones at Ukraine overnight; Ukraine says it downed a
//     Russian jet drone with a laser for the first time.
//  4. Thanksgiving nor'easter: 750,000+ without power, 1,000+ flights cancelled,
//     Macy's parade postponed for the first time in 100 years.
//  5. DR Congo Ebola outbreak passes 12,000 cases (12,021 cases, 5,904 deaths).
//  6. New Zealand's ruling coalition loses its parliamentary majority by one
//     seat (65 of 130); PM Luxon seeks a deal to stay in power.

import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- palette
const PAPER = [246, 241, 227] as const;
const PANEL = [255, 253, 244] as const;
const INK = [23, 21, 15] as const;
const RED = [168, 35, 26] as const;
const NAVY = [29, 58, 95] as const;
const GOLD = [201, 162, 39] as const;
const GREY = [90, 86, 76] as const;
const DARKGREY = [58, 55, 48] as const;
const SKY = [174, 205, 226] as const;
const TEAL = [18, 110, 105] as const;
const WHITE = [255, 255, 255] as const;

type RGB = readonly [number, number, number];

// ---------------------------------------------------------------- framebuffer
const fb = new Uint8Array(W * H * 3);

function fillAll(c: RGB): void {
  for (let i = 0; i < W * H; i++) {
    fb[i * 3] = c[0];
    fb[i * 3 + 1] = c[1];
    fb[i * 3 + 2] = c[2];
  }
}

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || x >= H || y >= H) return;
  const i = (y * W + x) * 3;
  fb[i] = c[0];
  fb[i + 1] = c[1];
  fb[i + 2] = c[2];
}

function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w));
  const y1 = Math.min(H, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) setPx(xx, yy, c);
  }
}

function circle(cx: number, cy: number, r: number, c: RGB): void {
  const x0 = Math.floor(cx - r);
  const x1 = Math.ceil(cx + r);
  const y0 = Math.floor(cy - r);
  const y1 = Math.ceil(cy + r);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) setPx(x, y, c);
    }
  }
}

function ring(cx: number, cy: number, r: number, t: number, c: RGB): void {
  const x0 = Math.floor(cx - r - t);
  const x1 = Math.ceil(cx + r + t);
  const y0 = Math.floor(cy - r - t);
  const y1 = Math.ceil(cy + r + t);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy));
      if (d >= r - t && d <= r + t) setPx(x, y, c);
    }
  }
}

function line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const n = Math.max(Math.abs(dx), Math.abs(dy), 1);
  for (let i = 0; i <= n; i++) {
    setPx(Math.round(x0 + (dx * i) / n), Math.round(y0 + (dy * i) / n), c);
  }
}

function triangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
  const minX = Math.floor(Math.min(x0, x1, x2));
  const maxX = Math.ceil(Math.max(x0, x1, x2));
  const minY = Math.floor(Math.min(y0, y1, y2));
  const maxY = Math.ceil(Math.max(y0, y1, y2));
  const d = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const a = ((x1 - x) * (y2 - y) - (y1 - y) * (x2 - x)) / d;
      const b = ((x2 - x) * (y0 - y) - (y2 - y) * (x0 - x)) / d;
      const g = 1 - a - b;
      if (a >= 0 && b >= 0 && g >= 0) setPx(x, y, c);
    }
  }
}

// ---------------------------------------------------------------- 5x7 font
// Each glyph: 7 rows, 5 bits each (bit 4 = leftmost pixel).
const FONT: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  '0': [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  '1': [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  '2': [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  '3': [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  '4': [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  '5': [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  '6': [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  '7': [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  '8': [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  '9': [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0x0c, 0x0c],
  ',': [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  ':': [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  ';': [0, 0x0c, 0x0c, 0, 0x0c, 0x04, 0x08],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  '!': [0x04, 0x04, 0x04, 0x04, 0x04, 0, 0x04],
  '?': [0x0e, 0x11, 0x01, 0x02, 0x04, 0, 0x04],
  '-': [0, 0, 0, 0x1f, 0, 0, 0],
  '/': [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  '%': [0x19, 0x19, 0x02, 0x04, 0x08, 0x13, 0x13],
  '(': [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ')': [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  '&': [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
  $: [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  '+': [0, 0x04, 0x04, 0x1f, 0x04, 0x04, 0],
  '=': [0, 0, 0x1f, 0, 0x1f, 0, 0],
  '"': [0x0a, 0x0a, 0x0a, 0, 0, 0, 0],
  '\u2022': [0, 0x0c, 0x0c, 0, 0, 0, 0],
};

function glyph(ch: string): number[] {
  return FONT[ch] ?? FONT[ch.toUpperCase()] ?? FONT['?'];
}

function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}

function drawText(x: number, y: number, s: string, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of s) {
    const g = glyph(ch);
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (g[row] & (1 << (4 - col))) {
          rect(cx + col * scale, y + row * scale, scale, scale, c);
        }
      }
    }
    cx += 6 * scale;
  }
}

function drawTextCentered(cx: number, y: number, s: string, scale: number, c: RGB): void {
  drawText(cx - Math.floor(textWidth(s, scale) / 2), y, s, scale, c);
}

// Greedy word wrap; returns lines that fit maxWidth px at the given scale.
function wrap(s: string, scale: number, maxWidth: number): string[] {
  const words = s.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur === '' ? w : cur + ' ' + w;
    if (textWidth(test, scale) <= maxWidth || cur === '') {
      cur = test;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

function drawPara(x: number, y: number, s: string, scale: number, maxWidth: number, lineGap: number, c: RGB): number {
  const lines = wrap(s, scale, maxWidth);
  for (let i = 0; i < lines.length; i++) {
    drawText(x, y + i * (7 * scale + lineGap), lines[i], scale, c);
  }
  return y + lines.length * (7 * scale + lineGap);
}

// ---------------------------------------------------------------- PNG encoder
function crc32(buf: Buffer): number {
  let table = (crc32 as unknown as { t?: Int32Array }).t;
  if (!table) {
    table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
    (crc32 as unknown as { t: Int32Array }).t = table;
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePNG(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(fb.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolour
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- illustrations
function drawEuStars(cx: number, cy: number, r: number): void {
  // Circle of 12 gold stars on navy.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const sx = cx + Math.cos(a) * r;
    const sy = cy + Math.sin(a) * r;
    // 5-point star, approximated with a small filled diamond + cross.
    circle(sx, sy, 7, GOLD);
    rect(sx - 2, sy - 9, 4, 18, GOLD);
    rect(sx - 9, sy - 2, 18, 4, GOLD);
  }
  // Cracked coin in the middle: a gold disc with the figure on it.
  circle(cx, cy, 34, GOLD);
  drawTextCentered(cx, cy - 13, '45', 3, NAVY);
  drawTextCentered(cx, cy + 11, 'BN', 2, NAVY);
}

function drawShip(x: number, y: number, w: number, h: number): void {
  // Sea + a disabled tanker with a plume of smoke.
  rect(x, y, w, h, SKY);
  rect(x, y + h - 46, w, 46, NAVY);
  for (let i = 0; i < 5; i++) {
    rect(x + 8 + i * 52, y + h - 40 + (i % 2) * 8, 34, 4, WHITE);
  }
  // Hull.
  triangle(x + 40, y + h - 60, x + 190, y + h - 60, x + 170, y + h - 34, RED);
  rect(x + 40, y + h - 60, 150, 14, RED);
  // Bridge + funnel, funnel smoking.
  rect(x + 150, y + h - 92, 26, 34, INK);
  rect(x + 90, y + h - 84, 14, 26, GREY);
  circle(x + 97, y + h - 96, 10, GREY);
  circle(x + 108, y + h - 108, 13, GREY);
  circle(x + 122, y + h - 118, 16, GREY);
  // Warning flag.
  line(x + 60, y + h - 92, x + 60, y + h - 122, INK);
  triangle(x + 60, y + h - 122, x + 92, y + h - 114, x + 60, y + h - 106, RED);
}

function drawDrones(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, SKY);
  circle(x + 40, y + 30, 16, GOLD);
  // Three drones: body + 4 rotors each.
  const drones: Array<[number, number, number]> = [
    [x + 60, y + 90, 1],
    [x + 130, y + 60, 1],
    [x + 105, y + 130, 1],
  ];
  for (const [dx, dy] of drones) {
    rect(dx - 16, dy - 3, 32, 6, INK);
    rect(dx - 3, dy - 16, 6, 32, INK);
    circle(dx - 18, dy - 18, 6, DARKGREY);
    circle(dx + 18, dy - 18, 6, DARKGREY);
    circle(dx - 18, dy + 18, 6, DARKGREY);
    circle(dx + 18, dy + 18, 6, DARKGREY);
    rect(dx - 8, dy - 5, 16, 10, RED);
  }
  // Laser beam from the ground up to the middle drone.
  line(x + 30, y + h - 6, x + 130, y + 66, RED);
  line(x + 34, y + h - 6, x + 134, y + 66, RED);
  triangle(x + 18, y + h - 26, x + 42, y + h - 26, x + 30, y + h - 6, DARKGREY);
}

function drawStorm(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, NAVY);
  // Cloud.
  circle(x + 70, y + 46, 30, WHITE);
  circle(x + 105, y + 38, 36, WHITE);
  circle(x + 142, y + 48, 28, WHITE);
  rect(x + 44, y + 46, 124, 22, WHITE);
  // Rain.
  for (let i = 0; i < 7; i++) {
    const rx = x + 40 + i * 22;
    line(rx, y + 84, rx - 8, y + 108, SKY);
    line(rx, y + 116, rx - 8, y + 140, SKY);
  }
  // Lightning bolt.
  triangle(x + 96, y + 84, x + 122, y + 84, x + 104, y + 118, GOLD);
  triangle(x + 104, y + 118, x + 118, y + 118, x + 88, y + 158, GOLD);
  // Fallen power line + house silhouette.
  line(x + 10, y + h - 30, x + 200, y + h - 46, WHITE);
  rect(x + 20, y + h - 44, 34, 30, DARKGREY);
  triangle(x + 14, y + h - 44, x + 60, y + h - 44, x + 37, y + h - 62, RED);
}

function drawVirus(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, PANEL);
  // Spiked virus ball.
  const cx = x + w / 2;
  const cy = y + h / 2 - 6;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    line(cx, cy, cx + Math.cos(a) * 52, cy + Math.sin(a) * 52, RED);
    circle(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52, 6, RED);
  }
  circle(cx, cy, 38, RED);
  circle(cx - 12, cy - 10, 8, WHITE);
  circle(cx + 12, cy + 10, 8, WHITE);
  drawTextCentered(cx, y + h - 30, '12,021', 3, RED);
}

function drawBallot(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, PANEL);
  // Two bars: coalition 65 vs opposition 65 — a dead heat.
  rect(x + 16, y + 10, 120, 22, NAVY);
  rect(x + 16, y + 38, 120, 22, RED);
  drawText(x + 144, y + 12, '65', 3, NAVY);
  drawText(x + 144, y + 40, '65', 3, RED);
  drawText(x + 16, y + 66, 'ONE SHORT', 2, RED);
}

// ---------------------------------------------------------------- page
function panel(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, PANEL);
  rect(x, y, w, 3, RED);
  rect(x, y, 3, h, INK);
  rect(x + w - 3, y, 3, h, INK);
  rect(x, y + h - 3, w, 3, INK);
}

function kicker(x: number, y: number, s: string): void {
  drawText(x, y, s, 2, RED);
}

function main(): void {
  fillAll(PAPER);

  // Masthead.
  drawTextCentered(W / 2, 26, 'THE WORLD TODAY', 7, INK);
  drawTextCentered(W / 2, 88, 'FRIDAY 27 NOVEMBER 2026', 3, RED);
  rect(32, 124, 960, 4, INK);
  rect(32, 132, 960, 2, RED);

  // ---- Lead story: EU fails on Ukraine funding.
  panel(32, 146, 960, 230);
  kicker(52, 160, 'EUROPE  •  LEAD STORY');
  drawPara(52, 192, 'EU FAILS TO AGREE', 4, 600, 6, INK);
  drawPara(52, 226, 'UKRAINE CASH', 4, 600, 6, INK);
  drawPara(
    52,
    282,
    'EU LEADERS END 12 HOURS OF TALKS IN BRUSSELS WITH NO DEAL ON THE 2028-2034 BUDGET OR A EUR 45BN LOAN FOR UKRAINE IN 2027. 24 STATES BACKED THE LOAN, BUT NO FINAL DECISION UNTIL DECEMBER.',
    2,
    600,
    4,
    DARKGREY,
  );
  rect(672, 160, 300, 200, NAVY);
  drawEuStars(822, 260, 62);

  // ---- Grid: stories 2-5.
  const gx = [32, 536];
  const gy = [388, 580];
  const gw = 456;
  const gh = 180;

  // Story 2: Gulf of Oman.
  panel(gx[0], gy[0], gw, gh);
  kicker(gx[0] + 16, gy[0] + 14, 'MIDDLE EAST');
  drawPara(gx[0] + 16, gy[0] + 40, 'US DISABLES SHIP BREAKING IRAN BLOCKADE', 2, gw - 32, 3, INK);
  drawPara(
    gx[0] + 16,
    gy[0] + 92,
    'A US AIRCRAFT STRUCK THE MV PACIFIC ARCHER IN THE GULF OF OMAN AFTER IT LEFT BANDAR ABBAS. IRAN VOWED ACTION FROM THE AIR AND SEA.',
    2,
    gw - 32,
    3,
    DARKGREY,
  );

  // Story 3: drone war.
  panel(gx[1], gy[0], gw, gh);
  kicker(gx[1] + 16, gy[0] + 14, 'UKRAINE WAR');
  drawPara(gx[1] + 16, gy[0] + 40, '155 DRONES IN ONE NIGHT - AND A LASER FIRST', 2, gw - 32, 3, INK);
  drawPara(
    gx[1] + 16,
    gy[0] + 92,
    'RUSSIA LAUNCHED 155 DRONES OVERNIGHT, 83 JET-POWERED. AIR DEFENCES DOWNED 110. KYIV SAYS IT DOWNED A RUSSIAN JET DRONE WITH A LASER FOR THE FIRST TIME.',
    2,
    gw - 32,
    3,
    DARKGREY,
  );

  // Story 4: Thanksgiving storm.
  panel(gx[0], gy[1], gw, gh);
  kicker(gx[0] + 16, gy[1] + 14, 'UNITED STATES');
  drawPara(gx[0] + 16, gy[1] + 40, 'THANKSGIVING STORM CUTS POWER TO 750,000', 2, gw - 32, 3, INK);
  drawPara(
    gx[0] + 16,
    gy[1] + 92,
    'A NOR\'EASTER BROUGHT FLOODING AND HURRICANE-FORCE WINDS. OVER 1,000 FLIGHTS CANCELLED; THE MACY\'S PARADE POSTPONED FOR THE FIRST TIME IN 100 YEARS.',
    2,
    gw - 32,
    3,
    DARKGREY,
  );

  // Story 5: Ebola.
  panel(gx[1], gy[1], gw, gh);
  kicker(gx[1] + 16, gy[1] + 14, 'AFRICA  •  HEALTH');
  drawPara(gx[1] + 16, gy[1] + 40, 'CONGO EBOLA PASSES 12,000 CASES', 2, gw - 32, 3, INK);
  drawPara(
    gx[1] + 16,
    gy[1] + 92,
    'THE OUTBREAK HAS REACHED 12,021 CASES AND 5,904 DEATHS, HEALTH DATA SHOWED, AS FIGHTING IN ITURI FORCES AID WORKERS TO PULL OUT.',
    2,
    gw - 32,
    3,
    DARKGREY,
  );

  // ---- Story 6: New Zealand, wide strip.
  panel(32, 776, 960, 116);
  kicker(52, 790, 'PACIFIC');
  drawPara(52, 812, 'NEW ZEALAND COALITION LOSES ITS MAJORITY BY ONE SEAT', 2, 660, 5, INK);
  drawPara(
    52,
    852,
    'FINAL COUNT: COALITION 65 OF 130 SEATS. PM LUXON NEEDS A DEAL WITH THE OPPORTUNITY PARTY TO STAY IN POWER.',
    2,
    660,
    3,
    DARKGREY,
  );
  drawBallot(724, 790, 248, 88);

  // ---- Footer strip: also in the news.
  rect(32, 908, 960, 88, INK);
  drawText(52, 922, 'ALSO:', 2, GOLD);
  drawPara(
    52,
    944,
    'ISRAELI STRIKES KILL 10 IN GAZA  •  FUEL TANKER FIRE KILLS 31 IN CAIRO  •  BRENT OIL NEARS $98  •  HOUTHIS HIT SAUDI ARAMCO REFINERY, 1 KILLED',
    2,
    920,
    2,
    WHITE,
  );

  // Small pictograms row inside the lead's right edge is the EU art; the
  // grid panels stay text-led so every story reads at a glance.

  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outDir, { recursive: true });
  const png = encodePNG();
  writeFileSync(join(outDir, 'entry.png'), png);
  // Keep outputs world-readable: the grader collects them as another user.
  chmodSync(join(outDir, 'entry.png'), 0o644);
}

main();
