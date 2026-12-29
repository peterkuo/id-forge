import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const IdCore = createRequire(import.meta.url)('../id-core.js');

test('forgeBatch generates RFC 9562 compliant UUID v4 and strictly monotonic UUID v7 with timestamp round-trip', () => {
  const fixedMs = 1798574400123;
  const v7Spec = IdCore.validateForgeSpec({ kind: 'uuidv7', count: 50, prefix: 'usr_' }).spec;
  const res7 = IdCore.forgeBatch(v7Spec, globalThis.crypto, fixedMs);
  assert.equal(res7.ids.length, 50);

  for (let i = 0; i < res7.ids.length; i++) {
    assert.ok(res7.ids[i].startsWith('usr_'));
    const dec = IdCore.inspectIdentifier(res7.ids[i]);
    assert.equal(dec.ok, true);
    assert.equal(dec.version, 7);
    assert.ok(dec.epochMs >= fixedMs && dec.epochMs <= fixedMs + 1);
    if (i > 0) {
      assert.ok(res7.ids[i - 1] < res7.ids[i], 'Batch UUID v7 within same ms must sort strictly monotonically');
    }
  }

  const v4Spec = IdCore.validateForgeSpec({ kind: 'uuidv4', count: 10 }).spec;
  const res4 = IdCore.forgeBatch(v4Spec, globalThis.crypto);
  for (const id of res4.ids) {
    assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const dec4 = IdCore.inspectIdentifier(id);
    assert.equal(dec4.version, 4);
    assert.equal(dec4.hasTimestamp, false);
  }
});

test('forgeBatch generates strictly monotonic 26-char Crockford Base32 ULIDs with exact timestamp decode', () => {
  const fixedMs = 1798574400987;
  const ulidSpec = IdCore.validateForgeSpec({ kind: 'ulid', count: 40 }).spec;
  const resU = IdCore.forgeBatch(ulidSpec, globalThis.crypto, fixedMs);
  assert.equal(resU.ids.length, 40);
  for (let i = 0; i < resU.ids.length; i++) {
    assert.match(resU.ids[i], /^[0-7][0-9ABCDEFGHJKMNPQRSTVWXYZ]{25}$/);
    const dec = IdCore.inspectIdentifier(resU.ids[i]);
    assert.equal(dec.ok, true);
    assert.equal(dec.epochMs, fixedMs);
    if (i > 0) {
      assert.ok(resU.ids[i - 1] < resU.ids[i], 'Batch ULID within same ms must sort strictly monotonically');
    }
  }
});

test('NanoID custom alphabet, Base64url token, and CSV formula injection guard (R190)', () => {
  const nanoSpec = IdCore.validateForgeSpec({
    kind: 'nanoid',
    count: 10,
    nanoLength: 16,
    alphabetPreset: 'custom',
    customAlphabet: 'ABC123'
  }).spec;
  const resN = IdCore.forgeBatch(nanoSpec, globalThis.crypto);
  for (const id of resN.ids) {
    assert.match(id, /^[ABC123]{16}$/);
  }

  const tokSpec = IdCore.validateForgeSpec({
    kind: 'token',
    count: 3,
    tokenBytes: 32,
    tokenEncoding: 'base64url'
  }).spec;
  const resT = IdCore.forgeBatch(tokSpec, globalThis.crypto);
  assert.equal(resT.ids[0].length, 43);

  const csv = IdCore.formatBatchCsv(['=2+2'], 'Token');
  assert.ok(csv.startsWith('\uFEFFNo,Format,Identifier\r\n'));
  assert.ok(csv.includes("'=2+2"));
});

test('inspectIdentifier strips URN, hyphen/colon prefixes, and active custom prefix cleanly (ID-01)', () => {
  const fixedMs = 1798574400555;
  const s1 = IdCore.validateForgeSpec({ kind: 'uuidv7', count: 1, prefix: 'usr-' }).spec;
  const id1 = IdCore.forgeBatch(s1, globalThis.crypto, fixedMs).ids[0];
  assert.equal(IdCore.inspectIdentifier(id1).epochMs, fixedMs);
  assert.equal(IdCore.inspectIdentifier(`urn:uuid:${id1.slice(4)}`).epochMs, fixedMs);

  const s2 = IdCore.validateForgeSpec({ kind: 'ulid', count: 1, prefix: 'prodNoSep' }).spec;
  const id2 = IdCore.forgeBatch(s2, globalThis.crypto, fixedMs).ids[0];
  assert.equal(IdCore.inspectIdentifier(id2, 'prodNoSep').epochMs, fixedMs);
});
