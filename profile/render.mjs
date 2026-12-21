import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import subsetFont from "subset-font";
import * as simpleIcons from "simple-icons";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CONFIG_PATH = path.join(__dirname, "config.json");
const DATA_PATH = path.join(__dirname, "data", "github.json");
const CARDS_DIR = path.join(__dirname, "cards");
const README_PATH = path.join(ROOT, "README.md");

const FONT_400_PATH = path.join(
  ROOT,
  "node_modules",
  "@fontsource",
  "jetbrains-mono",
  "files",
  "jetbrains-mono-latin-400-normal.woff2"
);
const FONT_700_PATH = path.join(
  ROOT,
  "node_modules",
  "@fontsource",
  "jetbrains-mono",
  "files",
  "jetbrains-mono-latin-700-normal.woff2"
);

// Build slug -> simple-icons entry lookup once.
const ICON_BY_SLUG = new Map();
for (const value of Object.values(simpleIcons)) {
  if (value && typeof value === "object" && value.slug && value.path) {
    ICON_BY_SLUG.set(value.slug.toLowerCase(), value);
  }
}

// Fallback clean icons for brands omitted from newer simple-icons (e.g. LinkedIn).
const FALLBACK_ICONS = {
  linkedin: {
    title: "LinkedIn",
    path: "M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.45v6.29zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.23 0H1.77C.79 0 0 .77 0 1.72v20.56C0 23.23.79 24 1.77 24h20.46c.98 0 1.77-.77 1.77-1.72V1.72C24 .77 23.21 0 22.23 0z",
  },
  mail: {
    title: "Email",
    path: "M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm9 7.2L4.4 7h15.2L12 12.2zM4 8.9V17h16V8.9l-7.4 5.1a1 1 0 0 1-1.2 0L4 8.9z",
  },
  code: {
    title: "Code",
    path: "M9.4 16.6L4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0l4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z",
  },
};

// Crisp 5x7 bitmap font for the Header name grid.
const PIXEL_FONT_5X7 = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

function escXml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function shortHash(text) {
  return crypto.createHash("sha1").update(text).digest("hex").slice(0, 7);
}

// Deterministic PRNG (mulberry32) so renders are reproducible.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function wrapText(text, maxChars, maxLines = 3) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= maxChars) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (line && lines.length < maxLines) {
    const consumedWords = lines.join(" ").split(/\s+/).filter(Boolean).length;
    const remaining = words.slice(consumedWords).join(" ");
    if (remaining.length > maxChars) {
      lines.push(remaining.slice(0, maxChars - 1).trimEnd() + "…");
    } else {
      lines.push(remaining);
    }
  }
  return lines;
}

function formatNumber(n) {
  if (n >= 1000) return n.toLocaleString("en-US");
  return String(n);
}

function formatShortDate(isoDate) {
  if (!isoDate) return "—";
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatMonthDay(isoDate) {
  if (!isoDate) return "—";
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatMonthShort(isoDate) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
}

function getIcon(slug) {
  const key = String(slug || "").toLowerCase();
  return ICON_BY_SLUG.get(key) || FALLBACK_ICONS[key] || FALLBACK_ICONS.code;
}

async function loadFonts() {
  const [regular, bold] = await Promise.all([
    fs.readFile(FONT_400_PATH),
    fs.readFile(FONT_700_PATH),
  ]);
  return { regular, bold };
}

async function buildFontFaceCss(fonts, text, includeBold = true) {
  const uniqueChars = [...new Set((text + " .:-/·•↗$→()%0123456789").split(""))].join("");
  const sub400 = await subsetFont(fonts.regular, uniqueChars, {
    targetFormat: "woff2",
  });
  let css = `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:400;font-display:swap;src:url(data:font/woff2;base64,${sub400.toString("base64")}) format('woff2');}`;
  if (includeBold) {
    const sub700 = await subsetFont(fonts.bold, uniqueChars, {
      targetFormat: "woff2",
    });
    css += `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:700;font-display:swap;src:url(data:font/woff2;base64,${sub700.toString("base64")}) format('woff2');}`;
  }
  return css;
}

// Convert user photo to a crisp 40x40 grid of shade indices (0..6).
async function buildPortraitGrid(avatarPath, options = {}) {
  const size = 40;
  const img = sharp(avatarPath);
  const meta = await img.metadata();
  const srcW = meta.width || 400;
  const srcH = meta.height || 400;

  const zoom = Math.max(1, Number(options.zoom) || 1);
  const topBias =
    options.topBias !== undefined ? Number(options.topBias) : 0.14;
  const cropSide = Math.round(Math.min(srcW, srcH) / zoom);

  let pipeline;
  if (zoom > 1) {
    const left = Math.round((srcW - cropSide) / 2);
    const top = Math.max(
      0,
      Math.min(srcH - cropSide, Math.round((srcH - cropSide) * topBias))
    );
    pipeline = sharp(avatarPath)
      .extract({ left, top, width: cropSide, height: cropSide })
      .resize(size, size, { fit: "cover" });
  } else {
    pipeline = sharp(avatarPath).resize(size, size, {
      fit: "cover",
      position: options.crop === "top" ? "top" : sharp.strategy.attention,
    });
  }

  const contrast = Number(options.contrast) || 1.2;
  const brightness = Number(options.brightness) || 1.0;

  const { data } = await pipeline
    .greyscale()
    .normalize()
    .linear(contrast, -(128 * contrast - 128) + (brightness - 1) * 255)
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Build 40x40 array of luminance [0..1] with optional soft edge fade
  // so the face stays the bright focal point rather than bright shirt corners.
  const useVignette = options.vignette !== false;
  const levels = 7;
  const grid = [];
  for (let y = 0; y < size; y += 1) {
    const row = [];
    for (let x = 0; x < size; x += 1) {
      const idx = y * size + x;
      let v = Math.min(1, Math.max(0, data[idx] / 255));
      if (useVignette) {
        const dx = (x - (size - 1) / 2) / (size / 2);
        const dy = (y - (size - 1) * 0.44) / (size / 2);
        const dist = Math.sqrt(dx * dx * 1.15 + dy * dy * 0.9);
        if (dist > 0.78) {
          const fade = Math.max(0, 1 - (dist - 0.78) * 0.95);
          v = v * (0.45 + 0.55 * fade);
        }
      }
      const shade = Math.min(levels - 1, Math.max(0, Math.round(v * (levels - 1))));
      row.push(shade);
    }
    grid.push(row);
  }
  return grid;
}

// Clearly marked sample data (used ONLY when profile/data/github.json is missing).
function buildSampleData(config) {
  const rand = mulberry32(hashSeed(`${config.username}-sample-v1`));
  const today = new Date("2026-12-21T00:00:00Z");
  const totalDays = 52 * 7 + 1;
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - (totalDays - 1));

  // Align start back to Sunday so columns match GitHub's contribution graph.
  while (start.getUTCDay() !== 0) {
    start.setUTCDate(start.getUTCDate() - 1);
  }

  const weeks = [];
  let cursor = new Date(start);
  let total = 0;
  let dayIndex = 0;

  while (cursor <= today) {
    const week = [];
    for (let dow = 0; dow < 7; dow += 1) {
      const iso = cursor.toISOString().slice(0, 10);
      const isFuture = cursor > today;
      let count = 0;
      let level = 0;

      if (!isFuture) {
        // Synthetic burst pattern for preview only — never represented as real data.
        const inShowcaseStreak = dayIndex >= 210 && dayIndex <= 232;
        const inCurrentStreak = dayIndex >= totalDays - 10;
        const r = rand();
        if (inShowcaseStreak || inCurrentStreak) {
          count = 3 + Math.floor(rand() * 9);
        } else if (r > 0.42) {
          count = 1 + Math.floor(rand() * 6);
        } else if (r > 0.34) {
          count = 8 + Math.floor(rand() * 7);
        }
        level =
          count === 0 ? 0 : count <= 2 ? 1 : count <= 5 ? 2 : count <= 9 ? 3 : 4;
        total += count;
      }

      week.push({ date: iso, count, level, future: isFuture });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      dayIndex += 1;
    }
    weeks.push(week);
  }

  const flat = weeks.flat().filter((d) => !d.future);
  let longest = { length: 0, start: null, end: null };
  let run = 0;
  let runStart = null;
  for (const d of flat) {
    if (d.count > 0) {
      if (run === 0) runStart = d.date;
      run += 1;
      if (run > longest.length) {
        longest = { length: run, start: runStart, end: d.date };
      }
    } else {
      run = 0;
      runStart = null;
    }
  }
  let curLen = 0;
  let curStart = null;
  let curEnd = null;
  for (let i = flat.length - 1; i >= 0; i -= 1) {
    if (flat[i].count > 0) {
      if (curEnd === null) curEnd = flat[i].date;
      curStart = flat[i].date;
      curLen += 1;
    } else if (curLen > 0) {
      break;
    } else if (i < flat.length - 1) {
      break;
    }
  }

  return {
    isSample: true,
    fetchedAt: null,
    username: config.username,
    followers: 0,
    stats: {
      commits: 482,
      prs: 19,
      issues: 14,
      stars: 28,
      repos: 24,
    },
    contributions: {
      total,
      weeks,
      currentStreak: { length: curLen, start: curStart, end: curEnd },
      longestStreak: longest,
    },
    languages: [
      { name: "Python", percent: 40 },
      { name: "Kotlin", percent: 26 },
      { name: "JavaScript", percent: 14 },
      { name: "HTML/CSS", percent: 10 },
      { name: "C++", percent: 6 },
      { name: "Java", percent: 4 },
    ],
  };
}

function largestRemainder100(languages) {
  const top = languages.slice(0, 5);
  const restPct = languages
    .slice(5)
    .reduce((sum, l) => sum + Number(l.percent || 0), 0);
  const items = top.map((l) => ({
    name: l.name,
    raw: Number(l.percent || 0),
  }));
  if (restPct >= 0.5) {
    items.push({ name: "Other", raw: restPct });
  }
  const totalRaw = items.reduce((s, i) => s + i.raw, 0) || 1;
  const scaled = items.map((item) => {
    const exact = (item.raw / totalRaw) * 100;
    const floor = Math.floor(exact);
    return { ...item, count: floor, rem: exact - floor };
  });
  let missing = 100 - scaled.reduce((s, i) => s + i.count, 0);
  scaled
    .sort((a, b) => b.rem - a.rem)
    .forEach((item, idx) => {
      if (idx < missing) item.count += 1;
    });
  return scaled
    .filter((i) => i.count > 0)
    .sort((a, b) => b.count - a.count);
}

function wrapSvg({ width, height, title, css, body }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escXml(title)}">
  <title>${escXml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    text { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    ${css}
  </style>
  ${body}
</svg>
`;
}

function cardFrame(width, height, theme) {
  return `<rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="18" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5"/>`;
}

function sectionHeader(x, y, width, title, command, theme, rightBadge = null, themeName = "dark") {
  let badgeSvg = "";
  if (rightBadge) {
    const pillW = Math.max(82, rightBadge.text.length * 7.6 + 24);
    const pillX = x + width - pillW;
    const fill = rightBadge.accent
      ? themeName === "dark"
        ? "#3D0B10"
        : "#FBE0DC"
      : theme.tile;
    const stroke = rightBadge.accent ? theme.accent : theme.border;
    const txtColor = rightBadge.accent
      ? themeName === "dark"
        ? "#FF9EA1"
        : "#9A0B10"
      : theme.muted;
    badgeSvg = `
      <rect x="${pillX}" y="${y - 14}" width="${pillW}" height="22" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="1"/>
      <text x="${pillX + pillW / 2}" y="${y + 1}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${txtColor}">${escXml(rightBadge.text)}</text>
    `;
  }
  return `
    <rect x="${x}" y="${y - 9}" width="11" height="11" rx="2.5" fill="${theme.accent}"/>
    <text x="${x + 20}" y="${y + 1.5}" font-size="15" font-weight="700" fill="${theme.text}">${escXml(title)}</text>
    <text x="${x + 20 + title.length * 9.6 + 16}" y="${y + 1.5}" font-size="13" font-weight="400" fill="${theme.muted}">${escXml(command)}</text>
    ${badgeSvg}
  `;
}

// ---------------------------------------------------------------------------
// 1. HEADER CARD (1280 x 420)
// ---------------------------------------------------------------------------
async function renderHeader(config, themeName, portraitGrid, fonts) {
  const theme = config.colors[themeName];
  const W = 1280;
  const H = 420;
  const name = String(config.headerName || config.username).toUpperCase().slice(0, 8);
  const role = config.role || "";
  const location = config.location || "";
  const handle = `@${config.username}`;
  const fontText = `${name}${role}${location}${handle}main · online`;
  const fontCss = await buildFontFaceCss(fonts, fontText, true);

  // Left portrait: 40x40 rounded squares
  const pSize = 40;
  const pPitch = 8.4;
  const pSq = 6.9;
  const pX0 = 40;
  const pY0 = 42;
  const pFrameW = pSize * pPitch + 16;
  const pFrameH = pSize * pPitch + 16;
  const shadeColors = theme.portrait;

  let portraitRects = "";
  for (let y = 0; y < pSize; y += 1) {
    for (let x = 0; x < pSize; x += 1) {
      const rawShade = portraitGrid[y][x];
      // Light mode: dark hair/eyes -> darkest red (high index).
      // Dark mode: bright lit face -> brightest coral-red (high index).
      const shadeIdx = themeName === "light" ? 6 - rawShade : rawShade;
      const color = shadeColors[shadeIdx];
      // 10 diagonal wave buckets keep CSS lean while rippling smoothly.
      const wave = Math.min(9, Math.floor(((x + y) / (pSize * 2 - 2)) * 10));
      const rx = (pX0 + 8 + x * pPitch).toFixed(1);
      const ry = (pY0 + 8 + y * pPitch).toFixed(1);
      portraitRects += `<rect class="pw-${wave}" x="${rx}" y="${ry}" width="${pSq}" height="${pSq}" rx="1.6" fill="${color}"/>`;
    }
  }

  // Right name grid: 5x7 bitmap font on a contribution square grid.
  const chars = name.split("");
  const glyphCols = chars.length * 5 + Math.max(0, chars.length - 1);
  const padCols = 2;
  const totalCols = glyphCols + padCols * 2;
  const totalRows = 11;
  const gridLeft = 434;
  const gridAvailW = W - gridLeft - 44; // ~802px
  const pitch = Math.min(16.2, gridAvailW / totalCols);
  const sqSize = Math.max(9, pitch - 3.1);
  const gridW = totalCols * pitch;
  const gridOffsetX = gridLeft + (gridAvailW - gridW) / 2;
  const gridOffsetY = 56;

  // Build bitmap mask
  const isLetter = Array.from({ length: totalRows }, () =>
    Array(totalCols).fill(false)
  );
  let colCursor = padCols;
  for (const ch of chars) {
    const glyph = PIXEL_FONT_5X7[ch] || PIXEL_FONT_5X7[" "];
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        if (glyph[r][c] === "1") {
          isLetter[r + 2][colCursor + c] = true;
        }
      }
    }
    colCursor += 6;
  }

  const rand = mulberry32(hashSeed(`${name}-header-noise-${themeName}`));
  let nameGridRects = "";
  const sweepBuckets = 16;

  for (let r = 0; r < totalRows; r += 1) {
    for (let c = 0; c < totalCols; c += 1) {
      const x = (gridOffsetX + c * pitch).toFixed(1);
      const y = (gridOffsetY + r * pitch).toFixed(1);
      const bucket = Math.min(
        sweepBuckets - 1,
        Math.floor((c / totalCols) * sweepBuckets)
      );
      if (isLetter[r][c]) {
        const litFill = r <= 3 ? theme.squares[4] : theme.squares[3];
        const randomStartFill = theme.squares[Math.floor(rand() * 3)];
        nameGridRects += `<rect class="nl nl-${bucket}" x="${x}" y="${y}" width="${sqSize.toFixed(1)}" height="${sqSize.toFixed(1)}" rx="2.6" fill="${litFill}" data-s="${randomStartFill}"/>`;
      } else {
        const bgLevel = rand() > 0.84 ? 1 : 0;
        const bgFill = theme.squares[bgLevel];
        const nb = bucket % 8;
        nameGridRects += `<rect class="nb nb-${nb}" x="${x}" y="${y}" width="${sqSize.toFixed(1)}" height="${sqSize.toFixed(1)}" rx="2.6" fill="${bgFill}" opacity="0.55"/>`;
      }
    }
  }

  const roleY = gridOffsetY + totalRows * pitch + 58;
  const locY = roleY + 34;

  // Compact CSS rules for diagonal portrait ripple + random->name reveal + sheen sweep.
  let waveCss = "";
  for (let i = 0; i < 10; i += 1) {
    const start = 1 + i * 1.4;
    const peak = start + 5;
    waveCss += `@media (prefers-reduced-motion: no-preference){.pw-${i}{animation:pw${i} 12s ease-in-out infinite;}@keyframes pw${i}{0%,${start}%{opacity:0.08;transform:scale(0.65);}${peak}%,86%{opacity:1;transform:scale(1);}94%,100%{opacity:0.08;transform:scale(0.65);}}}`;
  }

  let nameCss = "";
  for (let i = 0; i < sweepBuckets; i += 1) {
    const tOn = 8 + i * 0.95;
    const tLit = tOn + 3.2;
    const sheenA = 34 + i * 1.1;
    const sheenB = sheenA + 3.0;
    const sheenC = sheenB + 3.8;
    nameCss += `@media (prefers-reduced-motion: no-preference){.nl-${i}{animation:nl${i} 12s cubic-bezier(.2,.8,.2,1) infinite;}@keyframes nl${i}{0%,${tOn}%{fill:${theme.squares[1]};opacity:0.55;transform:scale(0.9);}${tLit}%,${sheenA}%{fill:${theme.accent};opacity:1;transform:scale(1);}${sheenB}%{fill:${themeName === "dark" ? "#FFC2C4" : "#FF6E71"};opacity:1;transform:scale(1.06);}${sheenC}%,86%{fill:${theme.accent};opacity:1;transform:scale(1);}94%,100%{fill:${theme.squares[1]};opacity:0.25;transform:scale(0.85);}}}`;
  }

  let bgCss = "";
  for (let i = 0; i < 8; i += 1) {
    const tDim = 9 + i * 1.1;
    bgCss += `@media (prefers-reduced-motion: no-preference){.nb-${i}{animation:nb${i} 12s ease-in-out infinite;}@keyframes nb${i}{0%{opacity:0.95;fill:${theme.squares[(i % 2) + 1]};}${tDim}%,86%{opacity:0.5;fill:${theme.squares[0]};}94%,100%{opacity:0.95;fill:${theme.squares[(i % 2) + 1]};}}}`;
  }

  const css = `
    ${fontCss}
    .pw-0,.pw-1,.pw-2,.pw-3,.pw-4,.pw-5,.pw-6,.pw-7,.pw-8,.pw-9,
    .nl,.nb { transform-box: fill-box; transform-origin: center; }
    ${waveCss}
    ${nameCss}
    ${bgCss}
    @media (prefers-reduced-motion: no-preference) {
      .h-meta { animation: hMeta 12s ease-in-out infinite; }
      @keyframes hMeta {
        0%, 16% { opacity: 0; transform: translateY(8px); }
        25%, 86% { opacity: 1; transform: translateY(0); }
        94%, 100% { opacity: 0; transform: translateY(6px); }
      }
    }
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    <rect x="${pX0}" y="${pY0}" width="${pFrameW}" height="${pFrameH}" rx="12" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
    <g>${portraitRects}</g>

    <rect x="${gridLeft - 12}" y="42" width="${gridAvailW + 24}" height="${totalRows * pitch + 28}" rx="12" fill="${theme.tile}" stroke="${theme.border}" stroke-width="1"/>
    <g>${nameGridRects}</g>

    <g class="h-meta">
      <text x="${gridLeft}" y="${roleY}" font-size="19.5" font-weight="400" fill="${theme.text}">${escXml(role)}</text>
      <rect x="${gridLeft}" y="${locY - 11}" width="11" height="11" rx="2.5" fill="${theme.accent}"/>
      <text x="${gridLeft + 21}" y="${locY}" font-size="15" font-weight="400" fill="${theme.muted}">${escXml(location)}</text>
      <text x="${W - 44}" y="${locY}" text-anchor="end" font-size="14" font-weight="700" fill="${theme.accent}">${escXml(handle)}</text>
      <line x1="${gridLeft}" y1="${roleY - 30}" x2="${W - 44}" y2="${roleY - 30}" stroke="${theme.border}" stroke-width="1"/>
    </g>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${config.fullName} — ${role}`,
    css,
    body,
  });
}

// ---------------------------------------------------------------------------
// 2. ABOUT CARD — git log --graph (1280 x dynamic)
// ---------------------------------------------------------------------------
async function renderAbout(config, themeName, fonts) {
  const theme = config.colors[themeName];
  const entries = config.about || [];
  const W = 1280;
  const rowH = 52;
  const topY = 92;
  const H = topY + entries.length * rowH + 34;

  const commitHashes = entries.map((e) => shortHash(`${e.message}|${e.date}`));
  const allText = [
    "about git log --graph --oneline (HEAD -> main)",
    `${entries.length} commits`,
    ...commitHashes,
    ...entries.map((e) => `${e.message} ${e.date}`),
  ].join(" ");
  const fontCss = await buildFontFaceCss(fonts, allText, true);

  const lineX = 56;
  const lineStartY = topY + 4;
  const lineEndY = topY + (entries.length - 1) * rowH + 4;
  const lineLen = lineEndY - lineStartY;

  let rowsSvg = "";
  let rowCss = "";

  entries.forEach((entry, i) => {
    const y = topY + i * rowH + 4;
    const hash = commitHashes[i];
    const isHead = i === 0;
    const headTag = isHead ? ` (HEAD -&gt; main)` : "";
    const msgX = isHead ? 290 : 162;

    const tStart = 4 + i * 3.0;
    const tIn = tStart + 5;
    rowCss += `@media (prefers-reduced-motion: no-preference){.cm-${i}{animation:cm${i} 12s cubic-bezier(.2,.8,.2,1) infinite;}@keyframes cm${i}{0%,${tStart}%{opacity:0;transform:translateX(-10px);}${tIn}%,86%{opacity:1;transform:translateX(0);}94%,100%{opacity:0;transform:translateX(-6px);}}}`;

    const node = isHead
      ? `<rect x="${lineX - 8}" y="${y - 8}" width="16" height="16" rx="3" fill="${theme.card}" stroke="${theme.accent}" stroke-width="2.5"/><rect x="${lineX - 3}" y="${y - 3}" width="6" height="6" rx="1" fill="${theme.accent}"/>`
      : `<rect x="${lineX - 6}" y="${y - 6}" width="12" height="12" rx="2.5" fill="${theme.squares[i <= 2 ? 3 : 2]}" stroke="${theme.card}" stroke-width="1.5"/>`;

    rowsSvg += `
      <g class="cm-${i}">
        ${node}
        <text x="86" y="${y + 5}" font-size="14" font-weight="700" fill="${theme.squares[3]}">${hash}</text>
        ${isHead ? `<text x="158" y="${y + 5}" font-size="13.5" font-weight="700" fill="${theme.accent}">${headTag.trim()}</text>` : ""}
        <text x="${msgX}" y="${y + 5}" font-size="15.5" font-weight="400" fill="${theme.text}">${escXml(entry.message)}</text>
        <text x="${W - 44}" y="${y + 5}" text-anchor="end" font-size="13.5" font-weight="400" fill="${theme.muted}">${escXml(entry.date)}</text>
      </g>
    `;
  });

  const css = `
    ${fontCss}
    @media (prefers-reduced-motion: no-preference) {
      .branch-line {
        stroke-dasharray: ${lineLen};
        stroke-dashoffset: 0;
        animation: branchDraw 12s ease-in-out infinite;
      }
      @keyframes branchDraw {
        0%, 2% { stroke-dashoffset: ${lineLen}; }
        22%, 86% { stroke-dashoffset: 0; }
        94%, 100% { stroke-dashoffset: ${lineLen}; }
      }
    }
    ${rowCss}
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    ${sectionHeader(40, 42, W - 80, "about", "git log --graph", theme, { text: `${entries.length} commits`, accent: false }, themeName)}
    <line x1="40" y1="64" x2="${W - 40}" y2="64" stroke="${theme.border}" stroke-width="1"/>
    <line class="branch-line" x1="${lineX}" y1="${lineStartY}" x2="${lineX}" y2="${lineEndY}" stroke="${theme.squares[3]}" stroke-width="2.5" stroke-linecap="round"/>
    ${rowsSvg}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `About ${config.fullName}`,
    css,
    body,
  });
}

// ---------------------------------------------------------------------------
// 3. STACK CARD — 8 square tiles per row (1280 x dynamic)
// ---------------------------------------------------------------------------
async function renderStack(config, themeName, fonts) {
  const theme = config.colors[themeName];
  const stack = (config.stack || []).slice(0, 16);
  const cols = 8;
  const rows = Math.max(1, Math.ceil(stack.length / cols));
  const W = 1280;
  const padX = 40;
  const gap = 16;
  const tileW = (W - padX * 2 - gap * (cols - 1)) / cols; // ~136px
  const tileH = 122;
  const topY = 86;
  const H = topY + rows * tileH + (rows - 1) * gap + 34;

  const allText = [
    "stack ls ~/stack | wc -l",
    String(stack.length),
    ...stack.map((t) => t.name),
  ].join(" ");
  const fontCss = await buildFontFaceCss(fonts, allText, true);

  let tilesSvg = "";
  let tileCss = "";

  stack.forEach((item, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const x = padX + c * (tileW + gap);
    const y = topY + r * (tileH + gap);
    const icon = getIcon(item.slug);

    const iconSize = 42;
    const iconScale = iconSize / 24;
    const iconX = x + (tileW - iconSize) / 2;
    const iconY = y + 22;
    const accentDotColor = i < 8 ? theme.accent : theme.squares[3];

    const tStart = 2 + i * 1.1;
    const tMid = tStart + 3.2;
    const tEnd = tMid + 1.8;
    tileCss += `@media (prefers-reduced-motion: no-preference){.st-${i}{transform-box:fill-box;transform-origin:center;animation:st${i} 12s cubic-bezier(.2,.8,.2,1) infinite;}@keyframes st${i}{0%,${tStart}%{opacity:0;transform:scaleX(0.05) scaleY(0.92);}${tMid}%{opacity:1;transform:scaleX(1.04) scaleY(1);}${tEnd}%,86%{opacity:1;transform:scaleX(1) scaleY(1);}94%,100%{opacity:0;transform:scaleX(0.05) scaleY(0.92);}}}`;

    tilesSvg += `
      <g class="st-${i}">
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${tileW.toFixed(1)}" height="${tileH}" rx="12" fill="${theme.tile}" stroke="${theme.border}" stroke-width="1"/>
        <rect x="${(x + 12).toFixed(1)}" y="${(y + 12).toFixed(1)}" width="6" height="6" rx="1.5" fill="${accentDotColor}" opacity="0.75"/>
        <g transform="translate(${iconX.toFixed(1)}, ${iconY.toFixed(1)}) scale(${iconScale.toFixed(4)})">
          <path d="${icon.path}" fill="${theme.text}"/>
        </g>
        <text x="${(x + tileW / 2).toFixed(1)}" y="${(y + 96).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="700" fill="${theme.text}">${escXml(item.name)}</text>
      </g>
    `;
  });

  const css = `${fontCss}\n${tileCss}`;
  const body = `
    ${cardFrame(W, H, theme)}
    ${sectionHeader(40, 42, W - 80, "stack", "ls ~/stack | wc -l", theme, { text: `${stack.length} tools`, accent: true }, themeName)}
    <line x1="40" y1="64" x2="${W - 40}" y2="64" stroke="${theme.border}" stroke-width="1"/>
    ${tilesSvg}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${config.fullName} — Tech Stack`,
    css,
    body,
  });
}

// ---------------------------------------------------------------------------
// 4. STATS CARD — half width (630 x 356)
// ---------------------------------------------------------------------------
async function renderStats(config, data, themeName, fonts) {
  const theme = config.colors[themeName];
  const W = 630;
  const H = 356;

  const items = [
    { label: "Commits", value: data.stats.commits },
    { label: "PRs", value: data.stats.prs },
    { label: "Issues", value: data.stats.issues },
    { label: "Stars", value: data.stats.stars },
    { label: "Repos", value: data.stats.repos },
  ];

  const maxLog = Math.max(
    1,
    ...items.map((it) => Math.log10(Math.max(0, it.value) + 1))
  );

  const badge = data.isSample ? { text: "Sample data", accent: true } : null;
  const footerNote = data.isSample
    ? "Sample data — live counts sync daily via GitHub Actions"
    : `Followers: ${formatNumber(data.followers)} · Updated ${formatShortDate(data.fetchedAt?.slice(0, 10))}`;

  const allText = [
    "stats github",
    "Sample data",
    footerNote,
    ...items.map((i) => `${i.label} ${formatNumber(i.value)}`),
  ].join(" ");
  const fontCss = await buildFontFaceCss(fonts, allText, true);

  const maxBlocks = 10;
  const blockW = 68;
  const blockH = 14;
  const blockGap = 4;
  const baseLineY = 278;
  const colSpacing = 110;
  const firstColCenterX = 95;

  let towersSvg = "";
  let blockCss = "";

  items.forEach((item, colIdx) => {
    const cx = firstColCenterX + colIdx * colSpacing;
    const val = Math.max(0, item.value);
    const ratio = val === 0 ? 0 : Math.log10(val + 1) / maxLog;
    const count =
      val === 0 ? 1 : Math.min(maxBlocks, Math.max(2, Math.round(ratio * maxBlocks)));

    for (let b = 0; b < count; b += 1) {
      const bx = cx - blockW / 2;
      const by = baseLineY - (b + 1) * blockH - b * blockGap;
      const shadeIdx =
        val === 0
          ? 0
          : Math.min(4, Math.max(1, Math.ceil(((b + 1) / count) * 4)));
      const fill = theme.squares[shadeIdx];
      const cls = `sb-${colIdx}-${b}`;
      const tStart = 2 + colIdx * 1.4 + b * 0.9;
      const tLand = tStart + 3.8;
      blockCss += `@media (prefers-reduced-motion: no-preference){.${cls}{transform-box:fill-box;transform-origin:center;animation:sb_${colIdx}_${b} 12s cubic-bezier(.22,1,.36,1) infinite;}@keyframes sb_${colIdx}_${b}{0%,${tStart}%{opacity:0;transform:translateY(-26px);}${tLand}%,86%{opacity:1;transform:translateY(0);}94%,100%{opacity:0;transform:translateY(-10px);}}}`;
      towersSvg += `<rect class="${cls}" x="${bx}" y="${by}" width="${blockW}" height="${blockH}" rx="3.5" fill="${fill}"/>`;
    }

    const labelY = baseLineY - count * blockH - Math.max(0, count - 1) * blockGap - 14;
    const tNum = 8 + colIdx * 1.4 + count * 0.9;
    blockCss += `@media (prefers-reduced-motion: no-preference){.sn-${colIdx}{animation:sn_${colIdx} 12s ease-out infinite;}@keyframes sn_${colIdx}{0%,${tNum}%{opacity:0;transform:translateY(6px);}${tNum + 4}%,86%{opacity:1;transform:translateY(0);}94%,100%{opacity:0;transform:translateY(4px);}}}`;

    towersSvg += `
      <text class="sn-${colIdx}" x="${cx}" y="${labelY}" text-anchor="middle" font-size="16" font-weight="700" fill="${theme.text}">${formatNumber(val)}</text>
      <text x="${cx}" y="${baseLineY + 24}" text-anchor="middle" font-size="12.5" font-weight="400" fill="${theme.muted}">${escXml(item.label)}</text>
    `;
  });

  const css = `${fontCss}\n${blockCss}`;
  const body = `
    ${cardFrame(W, H, theme)}
    ${sectionHeader(30, 40, W - 60, "stats", "log scale", theme, badge, themeName)}
    <line x1="30" y1="62" x2="${W - 30}" y2="62" stroke="${theme.border}" stroke-width="1"/>
    <line x1="40" y1="${baseLineY + 2}" x2="${W - 40}" y2="${baseLineY + 2}" stroke="${theme.border}" stroke-width="1.5"/>
    ${towersSvg}
    <text x="30" y="${H - 20}" font-size="11" font-weight="400" fill="${theme.muted}">${escXml(footerNote)}</text>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${config.fullName} — GitHub Stats`,
    css,
    body,
  });
}

// ---------------------------------------------------------------------------
// 5. LANGUAGES CARD — half width 10x10 waffle grid (630 x 356)
// ---------------------------------------------------------------------------
async function renderLanguages(config, data, themeName, fonts) {
  const theme = config.colors[themeName];
  const W = 630;
  const H = 356;

  const slices = largestRemainder100(data.languages || []);
  const badge = data.isSample ? { text: "Sample data", accent: true } : null;
  const footerNote = data.isSample
    ? "Sample data — live byte ratios sync daily"
    : "Calculated across public non-fork repositories";

  const langPalette =
    themeName === "light"
      ? ["#9A0B10", "#E1141A", "#F08A80", "#F7C6BF", "#B68F89", "#E6D2CC"]
      : ["#FF5A5E", "#E1141A", "#9A1218", "#6B191E", "#8F6B67", "#53383A"];

  const allText = [
    "languages 1 sq = 1%",
    "Sample data",
    footerNote,
    ...slices.map((s) => `${s.name} ${s.count}%`),
  ].join(" ");
  const fontCss = await buildFontFaceCss(fonts, allText, true);

  // Assign each of the 100 cells to a language index.
  const cells = [];
  slices.forEach((s, idx) => {
    for (let k = 0; k < s.count; k += 1) {
      cells.push(idx);
    }
  });
  while (cells.length < 100) cells.push(Math.max(0, slices.length - 1));

  const gridX = 36;
  const gridY = 82;
  const sq = 19;
  const gap = 4.5;

  let gridSvg = "";
  let cellCss = "";
  const buckets = 20;

  for (let i = 0; i < 100; i += 1) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gridX + c * (sq + gap);
    const y = gridY + r * (sq + gap);
    const color = langPalette[cells[i] % langPalette.length];
    const bucket = Math.floor((i / 100) * buckets);
    gridSvg += `<rect class="lg-${bucket}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${sq}" height="${sq}" rx="3.5" fill="${color}"/>`;
  }

  for (let b = 0; b < buckets; b += 1) {
    const tStart = 2 + b * 1.15;
    const tEnd = tStart + 3.2;
    cellCss += `@media (prefers-reduced-motion: no-preference){.lg-${b}{transform-box:fill-box;transform-origin:center;animation:lg_${b} 12s cubic-bezier(.2,.8,.2,1) infinite;}@keyframes lg_${b}{0%,${tStart}%{opacity:0;transform:scale(0.35);}${tEnd}%,86%{opacity:1;transform:scale(1);}94%,100%{opacity:0;transform:scale(0.35);}}}`;
  }

  let legendSvg = "";
  const legX = 306;
  const legY0 = 96;
  const legRowH = 35;
  slices.forEach((slice, idx) => {
    const y = legY0 + idx * legRowH;
    const color = langPalette[idx % langPalette.length];
    const tLeg = 6 + idx * 2.5;
    cellCss += `@media (prefers-reduced-motion: no-preference){.ll-${idx}{animation:ll_${idx} 12s ease-out infinite;}@keyframes ll_${idx}{0%,${tLeg}%{opacity:0;transform:translateX(8px);}${tLeg + 5}%,86%{opacity:1;transform:translateX(0);}94%,100%{opacity:0;transform:translateX(4px);}}}`;
    legendSvg += `
      <g class="ll-${idx}">
        <rect x="${legX}" y="${y - 12}" width="13" height="13" rx="3" fill="${color}"/>
        <text x="${legX + 24}" y="${y - 1}" font-size="14" font-weight="700" fill="${theme.text}">${escXml(slice.name)}</text>
        <text x="${W - 36}" y="${y - 1}" text-anchor="end" font-size="14" font-weight="400" fill="${theme.muted}">${slice.count}%</text>
        <rect x="${legX + 24}" y="${y + 7}" width="${Math.max(6, ((W - 36 - (legX + 24)) * slice.count) / 100).toFixed(1)}" height="4" rx="2" fill="${color}" opacity="0.6"/>
      </g>
    `;
  });

  const css = `${fontCss}\n${cellCss}`;
  const body = `
    ${cardFrame(W, H, theme)}
    ${sectionHeader(30, 40, W - 60, "languages", "1 sq = 1%", theme, badge, themeName)}
    <line x1="30" y1="62" x2="${W - 30}" y2="62" stroke="${theme.border}" stroke-width="1"/>
    <g>${gridSvg}</g>
    <g>${legendSvg}</g>
    <text x="30" y="${H - 20}" font-size="11" font-weight="400" fill="${theme.muted}">${escXml(footerNote)}</text>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${config.fullName} — Languages`,
    css,
    body,
  });
}

// ---------------------------------------------------------------------------
// 6. STREAK CARD — full year contribution graph (1280 x 376)
// ---------------------------------------------------------------------------
async function renderStreak(config, data, themeName, fonts) {
  const theme = config.colors[themeName];
  const W = 1280;
  const H = 376;

  const weeks = data.contributions.weeks || [];
  const totalCols = weeks.length;
  const longest = data.contributions.longestStreak || { length: 0, start: null, end: null };
  const current = data.contributions.currentStreak || { length: 0, start: null, end: null };
  const badge = data.isSample ? { text: "Sample data", accent: true } : null;

  const firstValidDay = weeks.flat().find((d) => !d.future);
  const lastValidDay = [...weeks.flat()].reverse().find((d) => !d.future);
  const firstDate = firstValidDay?.date || "";
  const lastDate = lastValidDay?.date || "";
  const totalRange = `${formatShortDate(firstDate)} – ${formatShortDate(lastDate)}`;
  const curRange =
    current.length > 0
      ? `${formatMonthDay(current.start)} – ${formatMonthDay(current.end)}`
      : "No active streak";
  const longRange =
    longest.length > 0
      ? `${formatMonthDay(longest.start)} – ${formatMonthDay(longest.end)}`
      : "—";

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const allText = [
    "streak last 365 days Sample data Less More",
    "Total contributions Current streak Longest streak days",
    formatNumber(data.contributions.total),
    totalRange,
    curRange,
    longRange,
    `${current.length} ${longest.length}`,
    "Mon Wed Fri",
    ...months,
  ].join(" ");
  const fontCss = await buildFontFaceCss(fonts, allText, true);

  const calX = 76;
  const calY = 104;
  const availW = W - calX - 40; // 1164px
  const pitch = availW / Math.max(1, totalCols);
  const sq = Math.min(18.5, Math.max(12, pitch - 4.2));

  // Month labels (skip cramped labels less than 3 columns apart)
  let lastMonth = "";
  let lastMonthCol = -10;
  let monthSvg = "";
  weeks.forEach((week, col) => {
    const sampleDay = week.find((d) => !d.future) || week[0];
    if (!sampleDay) return;
    const m = formatMonthShort(sampleDay.date);
    if (m && m !== lastMonth && col - lastMonthCol >= 3 && col < totalCols - 2) {
      const mx = calX + col * pitch;
      monthSvg += `<text x="${mx.toFixed(1)}" y="${calY - 12}" font-size="11.5" font-weight="400" fill="${theme.muted}">${m}</text>`;
      lastMonth = m;
      lastMonthCol = col;
    }
  });

  // Collect ordered longest-streak cells so they light up day-by-day.
  const streakDates = [];
  weeks.forEach((week) => {
    week.forEach((d) => {
      if (
        !d.future &&
        longest.start &&
        longest.end &&
        d.date >= longest.start &&
        d.date <= longest.end
      ) {
        streakDates.push(d.date);
      }
    });
  });
  const streakIdxMap = new Map(streakDates.map((d, i) => [d, i]));

  let calSvg = "";
  let streakCss = "";
  const colBuckets = 14;

  weeks.forEach((week, col) => {
    const cb = Math.min(colBuckets - 1, Math.floor((col / Math.max(1, totalCols)) * colBuckets));
    week.forEach((day, row) => {
      if (day.future) return;
      const x = calX + col * pitch;
      const y = calY + row * (sq + 4.2);
      const fill = theme.squares[day.level] || theme.squares[0];
      const sIdx = streakIdxMap.get(day.date);

      if (sIdx !== undefined) {
        // Highlight longest streak day-by-day after calendar finishes filling.
        const cls = `sk-${Math.min(35, sIdx)}`;
        const streakStroke = themeName === "dark" ? theme.text : theme.accentStrong;
        calSvg += `<rect class="${cls}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${sq.toFixed(1)}" height="${sq.toFixed(1)}" rx="3" fill="${theme.accent}" stroke="${streakStroke}" stroke-width="1.1"/>`;
      } else {
        calSvg += `<rect class="cb-${cb}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${sq.toFixed(1)}" height="${sq.toFixed(1)}" rx="3" fill="${fill}"/>`;
      }
    });
  });

  for (let b = 0; b < colBuckets; b += 1) {
    const tStart = 2 + b * 1.1;
    const tIn = tStart + 3.5;
    streakCss += `@media (prefers-reduced-motion: no-preference){.cb-${b}{animation:cb_${b} 13s ease-out infinite;}@keyframes cb_${b}{0%,${tStart}%{opacity:0.08;}${tIn}%,86%{opacity:1;}94%,100%{opacity:0.08;}}}`;
  }

  const maxStreakAnim = Math.min(35, Math.max(0, streakDates.length - 1));
  for (let i = 0; i <= maxStreakAnim; i += 1) {
    const tOn = 22 + i * Math.min(1.1, 24 / Math.max(1, maxStreakAnim + 1));
    streakCss += `@media (prefers-reduced-motion: no-preference){.sk-${i}{animation:sk_${i} 13s ease-out infinite;}@keyframes sk_${i}{0%,${tOn.toFixed(1)}%{fill:${theme.squares[2]};stroke-opacity:0;opacity:0.65;}${(tOn + 2.8).toFixed(1)}%,86%{fill:${theme.accent};stroke-opacity:0.75;opacity:1;}94%,100%{fill:${theme.squares[2]};stroke-opacity:0;opacity:0.1;}}}`;
  }

  // Legend: Less [][][][][] More
  const legY = calY + 7 * (sq + 4.2) + 8;
  let legendSvg = `<text x="${W - 182}" y="${legY + 10}" text-anchor="end" font-size="11" fill="${theme.muted}">Less</text>`;
  theme.squares.forEach((col, i) => {
    legendSvg += `<rect x="${W - 172 + i * 16}" y="${legY}" width="12" height="12" rx="2.5" fill="${col}"/>`;
  });
  legendSvg += `<text x="${W - 84}" y="${legY + 10}" font-size="11" fill="${theme.muted}">More</text>`;

  // Bottom 3 KPI metric boxes
  const boxY = 278;
  const boxH = 74;
  const boxGap = 18;
  const boxW = (W - 80 - boxGap * 2) / 3;
  const metrics = [
    {
      label: "Total contributions",
      value: formatNumber(data.contributions.total),
      sub: totalRange,
      highlight: false,
    },
    {
      label: "Current streak",
      value: `${current.length} ${current.length === 1 ? "day" : "days"}`,
      sub: curRange,
      highlight: true,
    },
    {
      label: "Longest streak",
      value: `${longest.length} ${longest.length === 1 ? "day" : "days"}`,
      sub: longRange,
      highlight: false,
    },
  ];

  let boxesSvg = "";
  metrics.forEach((m, i) => {
    const bx = 40 + i * (boxW + boxGap);
    boxesSvg += `
      <rect x="${bx.toFixed(1)}" y="${boxY}" width="${boxW.toFixed(1)}" height="${boxH}" rx="12" fill="${theme.tile}" stroke="${m.highlight ? theme.accent : theme.border}" stroke-width="${m.highlight ? "1.5" : "1"}"/>
      <text x="${(bx + 22).toFixed(1)}" y="${boxY + 26}" font-size="12" font-weight="400" fill="${theme.muted}">${escXml(m.label)}</text>
      <text x="${(bx + 22).toFixed(1)}" y="${boxY + 56}" font-size="22" font-weight="700" fill="${m.highlight ? theme.accent : theme.text}">${escXml(m.value)}</text>
      <text x="${(bx + boxW - 22).toFixed(1)}" y="${boxY + 54}" text-anchor="end" font-size="11.5" font-weight="400" fill="${theme.muted}">${escXml(m.sub)}</text>
    `;
  });

  const dayLabels = [
    { r: 1, label: "Mon" },
    { r: 3, label: "Wed" },
    { r: 5, label: "Fri" },
  ]
    .map(
      (d) =>
        `<text x="40" y="${(calY + d.r * (sq + 4.2) + sq * 0.78).toFixed(1)}" font-size="11" fill="${theme.muted}">${d.label}</text>`
    )
    .join("");

  const css = `${fontCss}\n${streakCss}`;
  const body = `
    ${cardFrame(W, H, theme)}
    ${sectionHeader(40, 40, W - 80, "streak", "last 365 days · longest run highlighted", theme, badge, themeName)}
    <line x1="40" y1="62" x2="${W - 40}" y2="62" stroke="${theme.border}" stroke-width="1"/>
    ${monthSvg}
    ${dayLabels}
    <g>${calSvg}</g>
    ${legendSvg}
    ${boxesSvg}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${config.fullName} — Contribution Streak`,
    css,
    body,
  });
}

// ---------------------------------------------------------------------------
// 7a. PROJECTS HEADING CARD (1280 x 72)
// ---------------------------------------------------------------------------
async function renderProjectsHeading(config, themeName, fonts) {
  const theme = config.colors[themeName];
  const W = 1280;
  const H = 72;
  const count = (config.projects || []).length;
  const fontCss = await buildFontFaceCss(
    fonts,
    `projects ls ~/repos --featured ${count} selected`,
    true
  );

  const css = `
    ${fontCss}
    @media (prefers-reduced-motion: no-preference) {
      .ph-sq { animation: phPulse 12s ease-in-out infinite; }
      @keyframes phPulse {
        0%, 10% { opacity: 0.35; }
        20%, 86% { opacity: 1; }
        94%, 100% { opacity: 0.35; }
      }
    }
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    ${sectionHeader(40, 39, W - 80, "projects", "ls ~/repos --featured", theme, { text: `${count} selected`, accent: false }, themeName)}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${config.fullName} — Featured Projects`,
    css,
    body,
  });
}

// ---------------------------------------------------------------------------
// 7b. PROJECT CARD — half width (630 x 212)
// ---------------------------------------------------------------------------
async function renderProjectCard(project, idx, config, themeName, fonts) {
  const theme = config.colors[themeName];
  const W = 630;
  const H = 212;
  const descLines = wrapText(project.description || "", 54, 2);
  const tags = (project.tags || []).slice(0, 3);

  const allText = [
    project.name,
    ...descLines,
    project.language || "",
    ...tags,
  ].join(" ");
  const fontCss = await buildFontFaceCss(fonts, allText, true);

  let barSvg = "";
  const barSquares = 10;
  for (let i = 0; i < barSquares; i += 1) {
    const filled = i < 4 + (idx % 3) * 2;
    const fill = filled ? theme.squares[Math.min(4, 2 + (i % 3))] : theme.squares[0];
    barSvg += `<rect class="pb-${i}" x="${(W - 32 - (barSquares - i) * 14).toFixed(1)}" y="34" width="10" height="10" rx="2" fill="${fill}"/>`;
  }

  let tagsSvg = "";
  let tagX = 148;
  const tagY = H - 46;
  tags.forEach((tag) => {
    const tw = Math.max(52, tag.length * 7.6 + 20);
    if (tagX + tw > W - 52) return;
    tagsSvg += `
      <rect x="${tagX}" y="${tagY}" width="${tw}" height="24" rx="6" fill="${theme.tile}" stroke="${theme.border}" stroke-width="1"/>
      <text x="${tagX + tw / 2}" y="${tagY + 16}" text-anchor="middle" font-size="11.5" font-weight="400" fill="${theme.muted}">${escXml(tag)}</text>
    `;
    tagX += tw + 8;
  });

  const tStart = 4 + idx * 2.4;
  let pbCss = "";
  for (let i = 0; i < barSquares; i += 1) {
    const tb = tStart + i * 1.1;
    pbCss += `@media (prefers-reduced-motion: no-preference){.pb-${i}{animation:pb_${idx}_${i} 12s ease-out infinite;}@keyframes pb_${idx}_${i}{0%,${tb}%{opacity:0.15;}${tb + 3}%,86%{opacity:1;}94%,100%{opacity:0.15;}}}`;
  }

  const css = `
    ${fontCss}
    @media (prefers-reduced-motion: no-preference) {
      .pc-wrap { animation: pc_${idx} 12s cubic-bezier(.2,.8,.2,1) infinite; }
      @keyframes pc_${idx} {
        0%, ${tStart}% { opacity: 0.2; transform: translateY(6px); }
        ${tStart + 8}%, 86% { opacity: 1; transform: translateY(0); }
        94%, 100% { opacity: 0.2; transform: translateY(4px); }
      }
    }
    ${pbCss}
  `;

  const descSvg = descLines
    .map(
      (line, li) =>
        `<text x="32" y="${96 + li * 25}" font-size="14.5" font-weight="400" fill="${theme.muted}">${escXml(line)}</text>`
    )
    .join("");

  const body = `
    ${cardFrame(W, H, theme)}
    <g class="pc-wrap">
      <rect x="32" y="30" width="14" height="14" rx="3" fill="${theme.accent}"/>
      <text x="58" y="43" font-size="19" font-weight="700" fill="${theme.text}">${escXml(project.name)}</text>
      <g>${barSvg}</g>
      <line x1="32" y1="62" x2="${W - 32}" y2="62" stroke="${theme.border}" stroke-width="1"/>
      ${descSvg}
      <circle cx="38" cy="${H - 34}" r="5.5" fill="${escXml(project.languageColor || theme.accent)}"/>
      <text x="52" y="${H - 29.5}" font-size="13" font-weight="700" fill="${theme.text}">${escXml(project.language || "Code")}</text>
      ${tagsSvg}
      <path d="M${W - 44} ${H - 39}h10v10M${W - 34} ${H - 39}l-10 10" fill="none" stroke="${theme.accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${project.name} — ${project.description}`,
    css,
    body,
  });
}

// ---------------------------------------------------------------------------
// 8. LINK BUTTON — quarter width (300 x 84)
// ---------------------------------------------------------------------------
async function renderLinkButton(link, idx, config, themeName, fonts) {
  const theme = config.colors[themeName];
  const W = 300;
  const H = 84;
  const icon = getIcon(link.slug);
  const allText = `${link.name} ${link.handle || ""}`;
  const fontCss = await buildFontFaceCss(fonts, allText, true);

  const tStart = 4 + idx * 2.5;
  const css = `
    ${fontCss}
    @media (prefers-reduced-motion: no-preference) {
      .lk-${idx} { animation: lk_${idx} 12s cubic-bezier(.2,.8,.2,1) infinite; }
      @keyframes lk_${idx} {
        0%, ${tStart}% { opacity: 0.25; transform: translateY(5px); }
        ${tStart + 7}%, 86% { opacity: 1; transform: translateY(0); }
        94%, 100% { opacity: 0.25; transform: translateY(3px); }
      }
    }
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    <g class="lk-${idx}">
      <rect x="18" y="18" width="48" height="48" rx="12" fill="${theme.tile}" stroke="${theme.border}" stroke-width="1"/>
      <g transform="translate(29, 29) scale(1.08)">
        <path d="${icon.path}" fill="${theme.accent}"/>
      </g>
      <text x="80" y="38" font-size="15.5" font-weight="700" fill="${theme.text}">${escXml(link.name)}</text>
      <text x="80" y="58" font-size="11.2" font-weight="400" fill="${theme.muted}">${escXml(link.handle || "")}</text>
      <path d="M270 36h8v8M278 36l-8 8" fill="none" stroke="${theme.muted}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${link.name}: ${link.handle || link.url}`,
    css,
    body,
  });
}

// ---------------------------------------------------------------------------
// 9. FOOTER CARD — git push progress bar (1280 x 116)
// ---------------------------------------------------------------------------
async function renderFooter(config, themeName, fonts) {
  const theme = config.colors[themeName];
  const W = 1280;
  const H = 116;
  const fontCss = await buildFontFaceCss(
    fonts,
    "$ git push origin main Everything up-to-date pushing...",
    true
  );

  const count = 52;
  const padX = 40;
  const gap = 5.4;
  const sq = (W - padX * 2 - gap * (count - 1)) / count;
  const barY = 66;

  let barSvg = "";
  let barCss = "";
  for (let i = 0; i < count; i += 1) {
    const x = padX + i * (sq + gap);
    const shade =
      i === count - 1
        ? theme.squares[4]
        : theme.squares[1 + Math.min(3, Math.floor((i / count) * 4))];
    const tOn = 2 + (i / count) * 20;
    barCss += `@media (prefers-reduced-motion: no-preference){.ft-${i}{animation:ft_${i} 12s ease-out infinite;}@keyframes ft_${i}{0%,${tOn.toFixed(1)}%{fill:${theme.squares[0]};}${(tOn + 2.5).toFixed(1)}%,86%{fill:${shade};}94%,100%{fill:${theme.squares[0]};}}}`;
    barSvg += `<rect class="ft-${i}" x="${x.toFixed(1)}" y="${barY}" width="${sq.toFixed(1)}" height="22" rx="3.5" fill="${shade}"/>`;
  }

  const css = `
    ${fontCss}
    @media (prefers-reduced-motion: no-preference) {
      .ft-pushing { animation: ftPushing 12s step-end infinite; }
      @keyframes ftPushing {
        0%, 23% { opacity: 1; }
        24%, 93% { opacity: 0; }
        94%, 100% { opacity: 1; }
      }
      .ft-done { animation: ftDone 12s ease-out infinite; }
      @keyframes ftDone {
        0%, 23% { opacity: 0; }
        26%, 86% { opacity: 1; }
        94%, 100% { opacity: 0; }
      }
    }
    .ft-pushing { opacity: 0; }
    .ft-done { opacity: 1; }
    ${barCss}
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    <text x="40" y="42" font-size="15" font-weight="700" fill="${theme.accent}">$</text>
    <text x="58" y="42" font-size="15" font-weight="700" fill="${theme.text}">git push origin main</text>
    <text class="ft-pushing" x="${W - 40}" y="42" text-anchor="end" font-size="14" font-weight="400" fill="${theme.muted}">pushing...</text>
    <text class="ft-done" x="${W - 40}" y="42" text-anchor="end" font-size="14" font-weight="700" fill="${theme.accent}">Everything up-to-date</text>
    <g>${barSvg}</g>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `git push origin main — Everything up-to-date`,
    css,
    body,
  });
}

// ---------------------------------------------------------------------------
// README.md generator (<picture> prefers-color-scheme light/dark)
// ---------------------------------------------------------------------------
function pictureTag(name, alt, width) {
  return [
    `<picture>`,
    `  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg" />`,
    `  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg" />`,
    `  <img alt="${escXml(alt)}" src="profile/cards/${name}-dark.svg" width="${width}" />`,
    `</picture>`,
  ].join("\n");
}

function buildReadme(config, data) {
  const projects = (config.projects || []).slice(0, 4);
  const links = (config.links || []).slice(0, 4);

  const projectLink = (idx, p) =>
    `<a href="${p.url}">\n${pictureTag(`project-${idx}`, `${p.name}: ${p.description}`, "49%")}\n</a>`;

  const linkBtn = (idx, l) =>
    `<a href="${l.url}">\n${pictureTag(`link-${idx}`, `${l.name} (${l.handle || l.url})`, "23%")}\n</a>`;

  const sampleNote = data.isSample
    ? `\n<!-- Sample data is shown on Stats, Languages, and Streak until the "Profile cards" GitHub Action runs. -->\n`
    : "";

  return `<div align="center">

${pictureTag("header", `${config.fullName} — ${config.role}`, "100%")}

<br/>

${pictureTag("about", `About ${config.fullName} as a git log`, "100%")}

<br/>

${pictureTag("stack", `${config.fullName} tech stack`, "100%")}

<br/>

<p align="center">
${pictureTag("stats", `${config.fullName} GitHub stats`, "49%")}
${pictureTag("languages", `${config.fullName} top languages`, "49%")}
</p>

<br/>

${pictureTag("streak", `${config.fullName} contribution calendar and streak`, "100%")}

<br/>

${pictureTag("projects-heading", `Featured projects by ${config.fullName}`, "100%")}

<p align="center">
${projects.slice(0, 2).map((p, i) => projectLink(i, p)).join("\n")}
</p>

<p align="center">
${projects.slice(2, 4).map((p, i) => projectLink(i + 2, p)).join("\n")}
</p>

<br/>

<p align="center">
${links.map((l, i) => linkBtn(i, l)).join("\n")}
</p>

<br/>

${pictureTag("footer", "git push origin main — Everything up-to-date", "100%")}

</div>
${sampleNote}`;
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8"));
  let data;
  try {
    const raw = await fs.readFile(DATA_PATH, "utf8");
    data = { ...JSON.parse(raw), isSample: false };
    console.log("Loaded live GitHub data from profile/data/github.json.");
  } catch {
    data = buildSampleData(config);
    console.log(
      "No profile/data/github.json found — rendering Stats, Languages, and Streak with clearly labeled sample data."
    );
  }

  const avatarFullPath = path.join(ROOT, config.avatar || "profile/avatar.jpg");
  const [fonts, portraitGrid] = await Promise.all([
    loadFonts(),
    buildPortraitGrid(avatarFullPath, config.avatarOptions),
  ]);

  await fs.mkdir(CARDS_DIR, { recursive: true });

  const outputs = [];
  for (const themeName of ["light", "dark"]) {
    outputs.push([`header-${themeName}.svg`, await renderHeader(config, themeName, portraitGrid, fonts)]);
    outputs.push([`about-${themeName}.svg`, await renderAbout(config, themeName, fonts)]);
    outputs.push([`stack-${themeName}.svg`, await renderStack(config, themeName, fonts)]);
    outputs.push([`stats-${themeName}.svg`, await renderStats(config, data, themeName, fonts)]);
    outputs.push([`languages-${themeName}.svg`, await renderLanguages(config, data, themeName, fonts)]);
    outputs.push([`streak-${themeName}.svg`, await renderStreak(config, data, themeName, fonts)]);
    outputs.push([`projects-heading-${themeName}.svg`, await renderProjectsHeading(config, themeName, fonts)]);

    const projects = (config.projects || []).slice(0, 4);
    for (let i = 0; i < projects.length; i += 1) {
      outputs.push([`project-${i}-${themeName}.svg`, await renderProjectCard(projects[i], i, config, themeName, fonts)]);
    }

    const links = (config.links || []).slice(0, 4);
    for (let i = 0; i < links.length; i += 1) {
      outputs.push([`link-${i}-${themeName}.svg`, await renderLinkButton(links[i], i, config, themeName, fonts)]);
    }

    outputs.push([`footer-${themeName}.svg`, await renderFooter(config, themeName, fonts)]);
  }

  await Promise.all(
    outputs.map(([file, svg]) => fs.writeFile(path.join(CARDS_DIR, file), svg, "utf8"))
  );

  const readme = buildReadme(config, data);
  await fs.writeFile(README_PATH, readme, "utf8");

  const totalBytes = outputs.reduce((s, [, svg]) => s + Buffer.byteLength(svg, "utf8"), 0);
  console.log(
    `Rendered ${outputs.length} SVGs (${(totalBytes / 1024).toFixed(1)} KB total) into profile/cards/ and updated README.md.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
