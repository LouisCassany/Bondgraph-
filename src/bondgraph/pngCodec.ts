import { BGBond, BGModel, BGNode } from './types';

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const BONDGRAPH_KEYWORD = 'bondgraph';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function isPngFile(bytes: Uint8Array): boolean {
  if (bytes.length < PNG_SIGNATURE.length) return false;
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false;
  }
  return true;
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function writeUint32BE(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = (value >>> 24) & 0xff;
  bytes[offset + 1] = (value >>> 16) & 0xff;
  bytes[offset + 2] = (value >>> 8) & 0xff;
  bytes[offset + 3] = value & 0xff;
}

function buildChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  writeUint32BE(chunk, 0, data.length);
  for (let i = 0; i < 4; i += 1) {
    chunk[4 + i] = type.charCodeAt(i) & 0xff;
  }
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  writeUint32BE(chunk, 8 + data.length, crc);
  return chunk;
}

function isValidModelShape(raw: unknown): raw is BGModel {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<BGModel>;
  if (!Array.isArray(candidate.nodes) || !Array.isArray(candidate.bonds)) return false;
  for (const n of candidate.nodes as Partial<BGNode>[]) {
    if (
      !n ||
      typeof n.id !== 'string' ||
      typeof n.type !== 'string' ||
      typeof n.x !== 'number' ||
      typeof n.y !== 'number'
    ) {
      return false;
    }
  }
  for (const b of candidate.bonds as Partial<BGBond>[]) {
    if (
      !b ||
      typeof b.id !== 'string' ||
      typeof b.from !== 'string' ||
      typeof b.to !== 'string'
    ) {
      return false;
    }
  }
  return true;
}

function parseEmbeddedPayload(jsonText: string): BGModel | null {
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    if (isValidModelShape(parsed)) {
      return {
        name: typeof parsed.name === 'string' ? parsed.name : 'Sans titre',
        nodes: parsed.nodes,
        bonds: parsed.bonds,
      };
    }
    if (parsed && typeof parsed === 'object' && 'model' in parsed) {
      const wrapped = (parsed as { model: unknown }).model;
      if (isValidModelShape(wrapped)) {
        return {
          name: typeof wrapped.name === 'string' ? wrapped.name : 'Sans titre',
          nodes: wrapped.nodes,
          bonds: wrapped.bonds,
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Embeds a Bondgraph model inside a PNG `iTXt` chunk (UTF-8) immediately before `IEND`.
 */
export function embedModelInPng(pngBytes: Uint8Array, model: BGModel): Uint8Array {
  if (!isPngFile(pngBytes)) {
    throw new Error('Invalid PNG signature');
  }

  const encoder = new TextEncoder();
  const payload = JSON.stringify({
    format: 'bondgraph',
    version: '1.0',
    model: {
      name: model.name,
      nodes: model.nodes,
      bonds: model.bonds,
    },
  });

  const keywordBytes = encoder.encode(BONDGRAPH_KEYWORD);
  const payloadBytes = encoder.encode(payload);
  // iTXt layout: keyword\0 + compressionFlag(0) + compressionMethod(0) + langTag\0 + translatedKeyword\0 + text
  const itxtData = new Uint8Array(keywordBytes.length + 5 + payloadBytes.length);
  itxtData.set(keywordBytes, 0);
  let cursor = keywordBytes.length;
  itxtData[cursor++] = 0; // null after keyword
  itxtData[cursor++] = 0; // compression flag = 0 (uncompressed)
  itxtData[cursor++] = 0; // compression method = 0
  itxtData[cursor++] = 0; // empty language tag + null
  itxtData[cursor++] = 0; // empty translated keyword + null
  itxtData.set(payloadBytes, cursor);

  const customChunk = buildChunk('iTXt', itxtData);

  // Copy existing chunks up to (but replacing any old bondgraph metadata chunk) IEND
  const parts: Uint8Array[] = [PNG_SIGNATURE];
  let iendChunk: Uint8Array | null = null;
  let offset = PNG_SIGNATURE.length;

  while (offset + 12 <= pngBytes.length) {
    const length = readUint32BE(pngBytes, offset);
    const totalChunkLen = 12 + length;
    if (offset + totalChunkLen > pngBytes.length) break;

    const type = String.fromCharCode(
      pngBytes[offset + 4],
      pngBytes[offset + 5],
      pngBytes[offset + 6],
      pngBytes[offset + 7]
    );
    const chunkSlice = pngBytes.subarray(offset, offset + totalChunkLen);

    if (type === 'IEND') {
      iendChunk = chunkSlice;
      break;
    }

    let skipExisting = false;
    if (type === 'iTXt' || type === 'tEXt') {
      const data = pngBytes.subarray(offset + 8, offset + 8 + length);
      const nullIdx = data.indexOf(0);
      if (nullIdx > 0) {
        const kw = new TextDecoder('ascii').decode(data.subarray(0, nullIdx));
        if (kw === BONDGRAPH_KEYWORD) skipExisting = true;
      }
    }

    if (!skipExisting) {
      parts.push(chunkSlice);
    }

    offset += totalChunkLen;
  }

  parts.push(customChunk);
  parts.push(iendChunk ?? buildChunk('IEND', new Uint8Array(0)));

  const totalSize = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of parts) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

/**
 * Extracts an embedded Bondgraph model from a PNG's `iTXt` or `tEXt` chunk.
 */
export function extractModelFromPng(pngBytes: Uint8Array): BGModel | null {
  if (!isPngFile(pngBytes)) return null;

  const utf8Decoder = new TextDecoder('utf-8');
  const asciiDecoder = new TextDecoder('ascii');
  let offset = PNG_SIGNATURE.length;

  while (offset + 12 <= pngBytes.length) {
    const length = readUint32BE(pngBytes, offset);
    const totalChunkLen = 12 + length;
    if (offset + totalChunkLen > pngBytes.length) break;

    const type = String.fromCharCode(
      pngBytes[offset + 4],
      pngBytes[offset + 5],
      pngBytes[offset + 6],
      pngBytes[offset + 7]
    );
    const data = pngBytes.subarray(offset + 8, offset + 8 + length);

    if (type === 'iTXt') {
      const kwEnd = data.indexOf(0);
      if (kwEnd > 0) {
        const keyword = asciiDecoder.decode(data.subarray(0, kwEnd));
        if (keyword === BONDGRAPH_KEYWORD && kwEnd + 5 <= data.length) {
          const compressionFlag = data[kwEnd + 1];
          if (compressionFlag === 0) {
            const langStart = kwEnd + 3;
            const langEnd = data.indexOf(0, langStart);
            if (langEnd >= 0) {
              const transStart = langEnd + 1;
              const transEnd = data.indexOf(0, transStart);
              if (transEnd >= 0) {
                const textBytes = data.subarray(transEnd + 1);
                const parsed = parseEmbeddedPayload(utf8Decoder.decode(textBytes));
                if (parsed) return parsed;
              }
            }
          }
        }
      }
    } else if (type === 'tEXt') {
      const kwEnd = data.indexOf(0);
      if (kwEnd > 0) {
        const keyword = asciiDecoder.decode(data.subarray(0, kwEnd));
        if (keyword === BONDGRAPH_KEYWORD) {
          const parsed = parseEmbeddedPayload(utf8Decoder.decode(data.subarray(kwEnd + 1)));
          if (parsed) return parsed;
        }
      }
    } else if (type === 'IEND') {
      break;
    }

    offset += totalChunkLen;
  }

  return null;
}
