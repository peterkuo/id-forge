'use strict';

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.IdCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MAX_BATCH = 500;
  const MAX_PREFIX_LEN = 24;
  const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const CROCKFORD_DECODE = new Map();
  for (let i = 0; i < CROCKFORD.length; i++) {
    CROCKFORD_DECODE.set(CROCKFORD[i], i);
    CROCKFORD_DECODE.set(CROCKFORD[i].toLowerCase(), i);
  }
  CROCKFORD_DECODE.set('O', 0);
  CROCKFORD_DECODE.set('o', 0);
  CROCKFORD_DECODE.set('I', 1);
  CROCKFORD_DECODE.set('i', 1);
  CROCKFORD_DECODE.set('L', 1);
  CROCKFORD_DECODE.set('l', 1);

  const ALPHABETS = {
    urlsafe: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz-',
    alnum: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
    nolookalike: '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz',
    hex: '0123456789abcdef'
  };

  function getCryptoApi(cryptoObj) {
    const c = cryptoObj || (typeof globalThis !== 'undefined' ? globalThis.crypto : null);
    if (!c || typeof c.getRandomValues !== 'function') {
      const err = new Error('Web Crypto API unavailable');
      err.code = 'ERR_NO_WEB_CRYPTO';
      throw err;
    }
    return c;
  }

  function createByteStream(cryptoObj) {
    const c = getCryptoApi(cryptoObj);
    const buf = new Uint8Array(1024);
    let idx = buf.length;
    return {
      nextBytes(n) {
        const out = new Uint8Array(n);
        for (let i = 0; i < n; i++) {
          if (idx >= buf.length) {
            c.getRandomValues(buf);
            idx = 0;
          }
          out[i] = buf[idx++];
        }
        return out;
      },
      nextU32() {
        const b = this.nextBytes(4);
        return ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
      }
    };
  }

  function randomIntBelow(maxExclusive, stream) {
    const m = Math.floor(maxExclusive);
    if (!(m > 1)) return 0;
    const limit = Math.floor(0x100000000 / m) * m;
    let r = stream.nextU32();
    while (r >= limit) {
      r = stream.nextU32();
    }
    return r % m;
  }

  function normalizeDigits(raw) {
    return String(raw ?? '')
      .replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
      .trim();
  }

  const HEX_TABLE = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

  function bytesToUuidString(bytes, hyphens = true, uppercase = false) {
    let h = '';
    for (let i = 0; i < 16; i++) h += HEX_TABLE[bytes[i]];
    const formatted = hyphens
      ? `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`
      : h;
    return uppercase ? formatted.toUpperCase() : formatted;
  }

  // RFC 9562 §5.4 UUID v4
  function makeUuidV4(stream, hyphens, uppercase) {
    const b = stream.nextBytes(16);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    return bytesToUuidString(b, hyphens, uppercase);
  }

  // RFC 9562 §5.7 & §6.2 Monotonic UUID v7 state
  function createUuidV7Generator(stream) {
    let lastMs = -1;
    let seq12 = 0;
    return function nextUuidV7(nowMs, hyphens, uppercase) {
      let ts = Math.floor(nowMs);
      if (ts > lastMs) {
        lastMs = ts;
        // Seed 11-bit random start so room remains for monotonic increments within same ms
        const r = stream.nextBytes(2);
        seq12 = ((r[0] << 8) | r[1]) & 0x07ff;
      } else {
        seq12 = (seq12 + 1) & 0x0fff;
        if (seq12 === 0) {
          // 12-bit counter rollover carries +1 ms per RFC 9562 §6.2
          lastMs += 1;
        }
        ts = lastMs;
      }

      const b = stream.nextBytes(16);
      const hi16 = Math.floor(ts / 0x100000000);
      const lo32 = ts >>> 0;
      b[0] = (hi16 >>> 8) & 0xff;
      b[1] = hi16 & 0xff;
      b[2] = (lo32 >>> 24) & 0xff;
      b[3] = (lo32 >>> 16) & 0xff;
      b[4] = (lo32 >>> 8) & 0xff;
      b[5] = lo32 & 0xff;
      b[6] = 0x70 | ((seq12 >>> 8) & 0x0f);
      b[7] = seq12 & 0xff;
      b[8] = (b[8] & 0x3f) | 0x80;
      return bytesToUuidString(b, hyphens, uppercase);
    };
  }

  function encodeTimeCrockford10(ms) {
    let rem = Math.floor(ms);
    const chars = new Array(10);
    for (let i = 9; i >= 0; i--) {
      chars[i] = CROCKFORD[rem % 32];
      rem = Math.floor(rem / 32);
    }
    return chars.join('');
  }

  // Official ULID monotonic 80-bit (16 Base32 digit) generator
  function createUlidGenerator(stream) {
    let lastMs = -1;
    let lastRand16 = null;

    return function nextUlid(nowMs, lowercase = false) {
      let ts = Math.floor(nowMs);
      if (ts > lastMs || !lastRand16) {
        lastMs = ts;
        lastRand16 = new Uint8Array(16);
        for (let i = 0; i < 16; i++) {
          lastRand16[i] = randomIntBelow(32, stream);
        }
      } else {
        // Increment 16-digit base-32 big-endian array by +1
        let carry = 1;
        for (let i = 15; i >= 0 && carry > 0; i--) {
          const sum = lastRand16[i] + carry;
          lastRand16[i] = sum & 31;
          carry = sum >>> 5;
        }
        if (carry > 0) {
          lastMs += 1;
          for (let i = 0; i < 16; i++) lastRand16[i] = 0;
        }
        ts = lastMs;
      }

      const timePart = encodeTimeCrockford10(ts);
      let randPart = '';
      for (let i = 0; i < 16; i++) randPart += CROCKFORD[lastRand16[i]];
      const ulid = timePart + randPart;
      return lowercase ? ulid.toLowerCase() : ulid;
    };
  }

  function makeNanoId(stream, length, alphabet) {
    let out = '';
    for (let i = 0; i < length; i++) {
      out += alphabet[randomIntBelow(alphabet.length, stream)];
    }
    return out;
  }

  function bytesToBase64Url(bytes) {
    const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const b0 = bytes[i];
      const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
      const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
      out += B64[b0 >>> 2];
      out += B64[((b0 & 3) << 4) | (b1 >>> 4)];
      if (i + 1 < bytes.length) out += B64[((b1 & 15) << 2) | (b2 >>> 6)];
      if (i + 2 < bytes.length) out += B64[b2 & 63];
    }
    return out;
  }

  function makeToken(stream, byteLen, encoding, uppercaseHex) {
    const b = stream.nextBytes(byteLen);
    if (encoding === 'base64url') {
      return bytesToBase64Url(b);
    }
    let h = '';
    for (let i = 0; i < b.length; i++) h += HEX_TABLE[b[i]];
    return uppercaseHex ? h.toUpperCase() : h;
  }

  function deduplicateAlphabet(str) {
    const seen = new Set();
    let out = '';
    for (const ch of String(str ?? '')) {
      if (/\s/.test(ch)) continue;
      if (!seen.has(ch)) {
        seen.add(ch);
        out += ch;
      }
    }
    return out;
  }

  function validateForgeSpec(params) {
    const kind = ['uuidv4', 'uuidv7', 'ulid', 'nanoid', 'token'].includes(params?.kind) ? params.kind : 'uuidv4';

    const countStr = normalizeDigits(params?.count);
    if (!/^\d+$/.test(countStr)) return { ok: false, field: 'count', code: 'ERR_BAD_COUNT', max: MAX_BATCH };
    const count = Number(countStr);
    if (count < 1 || count > MAX_BATCH) return { ok: false, field: 'count', code: 'ERR_BAD_COUNT', max: MAX_BATCH };

    const prefix = String(params?.prefix ?? '').trim();
    if (prefix.length > MAX_PREFIX_LEN) {
      return { ok: false, field: 'prefix', code: 'ERR_PREFIX_LEN', max: MAX_PREFIX_LEN };
    }
    if (prefix && !/^[\x21-\x7E]+$/.test(prefix)) {
      return { ok: false, field: 'prefix', code: 'ERR_PREFIX_CHARS' };
    }

    let nanoLen = 21;
    let alphabet = ALPHABETS.urlsafe;
    if (kind === 'nanoid') {
      const lenStr = normalizeDigits(params?.nanoLength);
      if (!/^\d+$/.test(lenStr)) return { ok: false, field: 'nanoLength', code: 'ERR_NANO_LEN' };
      nanoLen = Number(lenStr);
      if (nanoLen < 4 || nanoLen > 64) return { ok: false, field: 'nanoLength', code: 'ERR_NANO_LEN' };

      const presetKey = params?.alphabetPreset || 'urlsafe';
      if (presetKey === 'custom') {
        alphabet = deduplicateAlphabet(params?.customAlphabet);
        if (alphabet.length < 2 || alphabet.length > 128) {
          return { ok: false, field: 'customAlphabet', code: 'ERR_CUSTOM_ALPHABET' };
        }
      } else {
        alphabet = ALPHABETS[presetKey] || ALPHABETS.urlsafe;
      }
    }

    let tokenBytes = 32;
    let tokenEncoding = 'hex';
    if (kind === 'token') {
      const bStr = normalizeDigits(params?.tokenBytes);
      if (!/^\d+$/.test(bStr)) return { ok: false, field: 'tokenBytes', code: 'ERR_TOKEN_BYTES' };
      tokenBytes = Number(bStr);
      if (tokenBytes < 8 || tokenBytes > 64) return { ok: false, field: 'tokenBytes', code: 'ERR_TOKEN_BYTES' };
      tokenEncoding = params?.tokenEncoding === 'base64url' ? 'base64url' : 'hex';
    }

    return {
      ok: true,
      spec: {
        kind,
        count,
        prefix,
        hyphens: params?.hyphens !== false,
        uppercase: Boolean(params?.uppercase),
        nanoLen,
        alphabet,
        tokenBytes,
        tokenEncoding
      }
    };
  }

  function forgeBatch(spec, cryptoObj, baseNowMs) {
    const stream = createByteStream(cryptoObj);
    const startMs = typeof baseNowMs === 'number' ? baseNowMs : Date.now();
    const nextV7 = createUuidV7Generator(stream);
    const nextUlid = createUlidGenerator(stream);

    const ids = [];
    for (let i = 0; i < spec.count; i++) {
      let core = '';
      if (spec.kind === 'uuidv4') {
        core = makeUuidV4(stream, spec.hyphens, spec.uppercase);
      } else if (spec.kind === 'uuidv7') {
        core = nextV7(startMs, spec.hyphens, spec.uppercase);
      } else if (spec.kind === 'ulid') {
        // ULID canonical is uppercase; if uppercase toggle is OFF when user prefers lowercase? Default ULID is uppercase; respect spec.uppercase if explicitly toggled or keep standard uppercase unless lowercase option
        core = nextUlid(startMs, false);
        if (!spec.uppercase && spec.ulidLowercase) core = core.toLowerCase();
      } else if (spec.kind === 'nanoid') {
        core = makeNanoId(stream, spec.nanoLen, spec.alphabet);
      } else {
        core = makeToken(stream, spec.tokenBytes, spec.tokenEncoding, spec.uppercase);
      }
      ids.push(spec.prefix + core);
    }

    let entropyBits = 122;
    if (spec.kind === 'uuidv7') entropyBits = 74;
    else if (spec.kind === 'ulid') entropyBits = 80;
    else if (spec.kind === 'nanoid') entropyBits = Math.round(spec.nanoLen * Math.log2(spec.alphabet.length) * 10) / 10;
    else if (spec.kind === 'token') entropyBits = spec.tokenBytes * 8;

    return {
      ok: true,
      ids,
      entropyBits
    };
  }

  // Offline decoder for UUID v1..v8 (especially v7 timestamp) & ULID 26-char Crockford Base32
  function inspectIdentifier(rawInput, activePrefix = '') {
    let raw = String(rawInput ?? '').trim();
    if (!raw) return { ok: false, code: 'EMPTY' };

    // Strip RFC 9562 URN prefix and optional surrounding braces
    raw = raw.replace(/^\{|\}$/g, '').replace(/^urn:uuid:/i, '');

    let candidate = raw;
    const cleanPref = String(activePrefix ?? '').trim();
    if (cleanPref && candidate.startsWith(cleanPref) && candidate.length > cleanPref.length) {
      candidate = candidate.slice(cleanPref.length);
    } else {
      const mUuid = /^(?:[\x21-\x7E]{1,24}?[_:\-.])([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/.exec(candidate);
      const mHex = /^(?:[\x21-\x7E]{1,24}?[_:\-.])([0-9a-fA-F]{32})$/.exec(candidate);
      const mUlid = /^(?:[\x21-\x7E]{1,24}?[_:\-.])([0-7][0-9A-Za-z]{25})$/.exec(candidate);
      if (mUuid) candidate = mUuid[1];
      else if (mHex) candidate = mHex[1];
      else if (mUlid) candidate = mUlid[1];
    }

    // Check UUID (36 chars with hyphens or 32 hex chars)
    const uuidHex = candidate.replace(/-/g, '');
    const isHyphenUuid = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(candidate);
    const isCompactUuid = /^[0-9a-fA-F]{32}$/.test(candidate);

    if (isHyphenUuid || isCompactUuid) {
      const ver = parseInt(uuidHex[12], 16);
      const varNibble = parseInt(uuidHex[16], 16);
      const isRfcVariant = (varNibble & 0xc) === 0x8;
      if (ver === 7 && isRfcVariant) {
        const ms = parseInt(uuidHex.slice(0, 12), 16);
        const dt = new Date(ms);
        const validDate = Number.isFinite(dt.getTime()) && ms >= 0 && ms <= 8640000000000000;
        return {
          ok: true,
          format: 'UUID v7 (RFC 9562)',
          version: 7,
          hasTimestamp: validDate,
          epochMs: validDate ? ms : null,
          isoUtc: validDate ? dt.toISOString() : null
        };
      }
      return {
        ok: true,
        format: isRfcVariant ? `UUID v${ver}` : 'Hex / Non-RFC 128-bit',
        version: isRfcVariant ? ver : null,
        hasTimestamp: false,
        epochMs: null,
        isoUtc: null
      };
    }

    // Check 26-char ULID (first char must be 0..7 so 48-bit timestamp <= 2^48 - 1)
    if (candidate.length === 26 && /^[0-7][0-9A-Za-z]{25}$/.test(candidate)) {
      let ms = 0;
      let valid = true;
      for (let i = 0; i < 10; i++) {
        const v = CROCKFORD_DECODE.get(candidate[i]);
        if (v === undefined) { valid = false; break; }
        ms = ms * 32 + v;
      }
      for (let i = 10; i < 26 && valid; i++) {
        if (!CROCKFORD_DECODE.has(candidate[i])) valid = false;
      }
      if (valid) {
        const dt = new Date(ms);
        const validDate = Number.isFinite(dt.getTime());
        return {
          ok: true,
          format: 'ULID (Crockford Base32)',
          version: null,
          hasTimestamp: validDate,
          epochMs: validDate ? ms : null,
          isoUtc: validDate ? dt.toISOString() : null
        };
      }
    }

    return { ok: false, code: 'UNRECOGNIZED' };
  }

  function csvSafeCell(val) {
    let s = String(val ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function formatBatchCsv(ids, kindLabel, headers = {}) {
    const lines = [[headers.no || 'No', headers.format || 'Format', headers.id || 'Identifier'].map(csvSafeCell).join(',')];
    for (let i = 0; i < (ids?.length || 0); i++) {
      lines.push([String(i + 1), kindLabel, ids[i]].map(csvSafeCell).join(','));
    }
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  return {
    MAX_BATCH,
    MAX_PREFIX_LEN,
    ALPHABETS,
    normalizeDigits,
    validateForgeSpec,
    forgeBatch,
    inspectIdentifier,
    csvSafeCell,
    formatBatchCsv
  };
});
