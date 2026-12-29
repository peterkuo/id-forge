import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const IdCore = createRequire(import.meta.url)('../id-core.js');

// Invariant 1: 500 UUID v7s forged in a single frozen millisecond overflow/increment cleanly with 100% uniqueness & lexicographic order
const spec7 = IdCore.validateForgeSpec({ kind: 'uuidv7', count: 500 }).spec;
const batch7 = IdCore.forgeBatch(spec7, globalThis.crypto, 1798500000000);
assert.equal(new Set(batch7.ids).size, 500);
for (let i = 1; i < batch7.ids.length; i++) {
  assert.ok(batch7.ids[i - 1] < batch7.ids[i], `UUID v7 index ${i} must be strictly monotonic`);
}

// Invariant 2: Non-power-of-2 NanoID alphabet (length 5) has uniform character frequency (zero modulo bias)
const specNano = IdCore.validateForgeSpec({
  kind: 'nanoid',
  count: 200,
  nanoLength: 25,
  alphabetPreset: 'custom',
  customAlphabet: 'VWXYZ'
}).spec;
const batchNano = IdCore.forgeBatch(specNano, globalThis.crypto);
const charFreq = { V: 0, W: 0, X: 0, Y: 0, Z: 0 };
for (const s of batchNano.ids) {
  for (const ch of s) charFreq[ch]++;
}
for (const k of Object.keys(charFreq)) {
  assert.ok(charFreq[k] > 850 && charFreq[k] < 1150, `Char ${k} freq ${charFreq[k]} within uniform band around 1000`);
}

console.log('PASS state-test: 500-item RFC 9562 monotonic UUID v7 & non-power-of-2 NanoID uniformity invariants green');
