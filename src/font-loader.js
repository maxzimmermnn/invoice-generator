import fontkit from '@pdf-lib/fontkit';
import pako from 'pako';
import { StandardFonts } from 'pdf-lib';
import { FONT_DATA } from './fonts.js';

export const FONT_OPTIONS = {
  'courier-prime':  { label: 'Courier Prime',  description: 'Klassische Schreibmaschine · classic typewriter' },
  'ibm-plex-mono':  { label: 'IBM Plex Mono',  description: 'Moderne Slab-Serifen · modern slab serifs' },
  'jetbrains-mono': { label: 'JetBrains Mono', description: 'Geometrisch · geometric, neutral' },
  'inconsolata':    { label: 'Inconsolata',    description: 'Schmal · narrow, clean' },
  'space-mono':     { label: 'Space Mono',     description: 'Retro-Geometrie · retro display' },
};
export const DEFAULT_FONT_KEY = 'courier-prime';
export const FONT_KEY = 'erechnung:font:v1';

const _fontDataCache = {};

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function decodeFontTables(key) {
  if (_fontDataCache[key] === undefined) {
    try {
      const data = FONT_DATA[key];
      if (!data) throw new Error('font data missing for ' + key);
      _fontDataCache[key] = {
        reg:  woffToSfnt(base64ToBytes(data.reg)),
        bold: woffToSfnt(base64ToBytes(data.bold)),
      };
    } catch (e) {
      console.warn(`Font "${key}" failed to decode, using Courier fallback:`, e);
      _fontDataCache[key] = false;
    }
  }
  return _fontDataCache[key];
}

export function isFontDecodable(fontKey) {
  return Boolean(decodeFontTables(FONT_OPTIONS[fontKey] ? fontKey : DEFAULT_FONT_KEY));
}

const _charsetCache = {};

export function fontCharacterSet(fontKey) {
  const key = FONT_OPTIONS[fontKey] ? fontKey : DEFAULT_FONT_KEY;
  if (_charsetCache[key] !== undefined) return _charsetCache[key];
  const tables = decodeFontTables(key);
  let set = null;
  if (tables) {
    try {
      const bold = new Set(fontkit.create(tables.bold).characterSet);
      set = new Set(fontkit.create(tables.reg).characterSet.filter(cp => bold.has(cp)));
    } catch (e) {
      console.warn(`Font "${key}" character set unavailable:`, e);
    }
  }
  _charsetCache[key] = set;
  return set;
}

export async function loadInvoiceFonts(pdfDoc, fontKey) {
  const key = FONT_OPTIONS[fontKey] ? fontKey : DEFAULT_FONT_KEY;
  fontCharacterSet(key);
  const fontTables = decodeFontTables(key);
  if (fontTables && fontTables.reg) {
    pdfDoc.registerFontkit(fontkit);
    const mono     = await pdfDoc.embedFont(fontTables.reg,  { subset: true });
    const monoBold = await pdfDoc.embedFont(fontTables.bold, { subset: true });
    return { mono, monoBold, synthBold: false };
  }
  const mono     = await pdfDoc.embedFont(StandardFonts.Courier);
  const monoBold = await pdfDoc.embedFont(StandardFonts.CourierBold);
  return { mono, monoBold, synthBold: false };
}

function woffToSfnt(woff) {
  const dv = new DataView(woff.buffer, woff.byteOffset, woff.byteLength);
  const sig = dv.getUint32(0, false);
  if (sig !== 0x774F4646) throw new Error('Not a WOFF file');
  const flavor = dv.getUint32(4, false);
  const numTables = dv.getUint16(12, false);
  const log2 = (n) => Math.floor(Math.log2(n));
  const entrySelector = log2(numTables);
  const searchRange = (1 << entrySelector) * 16;
  const rangeShift = numTables * 16 - searchRange;

  const tables = [];
  let woffOff = 44;
  for (let i = 0; i < numTables; i++) {
    const tag = dv.getUint32(woffOff, false);
    const offset = dv.getUint32(woffOff + 4, false);
    const compLength = dv.getUint32(woffOff + 8, false);
    const origLength = dv.getUint32(woffOff + 12, false);
    const origChecksum = dv.getUint32(woffOff + 16, false);
    tables.push({ tag, offset, compLength, origLength, origChecksum });
    woffOff += 20;
  }

const inflate = (compressed, originalLen) => {
  if (compressed.length === originalLen) return compressed;
  return pako.inflate(compressed);
};

  const decompressed = [];
  for (const t of tables) {
    const compressed = woff.subarray(t.offset, t.offset + t.compLength);
    const data = t.compLength !== t.origLength ? inflate(compressed, t.origLength) : compressed;
    decompressed.push({ ...t, data });
  }

  const sfntHeaderSize = 12;
  const sfntDirSize = 16 * numTables;
  let totalSize = sfntHeaderSize + sfntDirSize;
  for (const t of decompressed) totalSize += (t.origLength + 3) & ~3;

  const out = new Uint8Array(totalSize);
  const outDv = new DataView(out.buffer);
  outDv.setUint32(0, flavor, false);
  outDv.setUint16(4, numTables, false);
  outDv.setUint16(6, searchRange, false);
  outDv.setUint16(8, entrySelector, false);
  outDv.setUint16(10, rangeShift, false);

  decompressed.sort((a, b) => a.tag - b.tag);
  let dataOffset = sfntHeaderSize + sfntDirSize;
  let dirOffset = sfntHeaderSize;
  for (const t of decompressed) {
    outDv.setUint32(dirOffset, t.tag, false);
    outDv.setUint32(dirOffset + 4, t.origChecksum, false);
    outDv.setUint32(dirOffset + 8, dataOffset, false);
    outDv.setUint32(dirOffset + 12, t.origLength, false);
    dirOffset += 16;
    out.set(t.data, dataOffset);
    dataOffset += (t.origLength + 3) & ~3;
  }
  return out;
}

export function injectUIFontFaces() {
  try {
    const data = FONT_DATA['ibm-plex-mono'];
    if (!data) return;
    const style = document.createElement('style');
    style.textContent = `
      @font-face {
        font-family: 'IBM Plex Mono';
        font-weight: 100 500;
        font-style: normal;
        src: url(data:font/woff;base64,${data.reg}) format('woff');
      }
      @font-face {
        font-family: 'IBM Plex Mono';
        font-weight: 600 900;
        font-style: normal;
        src: url(data:font/woff;base64,${data.bold}) format('woff');
      }`;
    document.head.appendChild(style);
  } catch (e) {
    console.warn('[erechnung] UI font injection failed:', e?.message || e);
  }
}
