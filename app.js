'use strict';

(() => {
  const el = id => document.getElementById(id);
  const langStorageKey = 'id-forge.language';
  const prefsStorageKey = 'id-forge.prefs';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const languageSelect = el('language');
  const helpDialog = el('helpDialog');
  const toast = el('toast');

  const idKindGroup = el('idKindGroup');
  const kindBtns = ['kindUuid4Btn', 'kindUuid7Btn', 'kindUlidBtn', 'kindNanoBtn', 'kindTokenBtn'].map(el);
  const batchSummary = el('batchSummary');
  const entropyBadge = el('entropyBadge');
  const idsBoard = el('idsBoard');
  const manualCopyBox = el('manualCopyBox');
  const manualCopyArea = el('manualCopyArea');
  const validationMsg = el('validationMsg');

  const forgeBtn = el('forgeBtn');
  const copyAllBtn = el('copyAllBtn');
  const exportCsvBtn = el('exportCsvBtn');

  const settingsPanel = el('settingsPanel');
  const countDec = el('countDec');
  const countInc = el('countInc');
  const countInput = el('countInput');
  const prefixInput = el('prefixInput');

  const uuidOptionsBox = el('uuidOptionsBox');
  const hyphensToggle = el('hyphensToggle');
  const uppercaseToggle = el('uppercaseToggle');

  const nanoOptionsBox = el('nanoOptionsBox');
  const nanoLenInput = el('nanoLenInput');
  const alphabetSelect = el('alphabetSelect');
  const customAlphabetField = el('customAlphabetField');
  const customAlphabetInput = el('customAlphabetInput');

  const tokenOptionsBox = el('tokenOptionsBox');
  const tokenBytesInput = el('tokenBytesInput');
  const tokenEncodingSelect = el('tokenEncodingSelect');

  const inspectFirstBtn = el('inspectFirstBtn');
  const inspectInput = el('inspectInput');
  const inspectResultBox = el('inspectResultBox');

  let toastTimer = 0;
  function showToast(message, durationMs = 1800) {
    if (!toast) return;
    clearTimeout(toastTimer);
    toast.textContent = String(message ?? '');
    if (typeof toast.showPopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
      try { toast.showPopover(); } catch {}
    }
    toast.classList.add('show');
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
      if (typeof toast.hidePopover === 'function') {
        try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
      }
    }, durationMs);
  }

  let choice = '';
  try { choice = matchLanguage(new URLSearchParams(location.search).get('lang')) || ''; } catch {}
  if (!choice) {
    try { choice = matchLanguage(localStorage.getItem(langStorageKey)) || ''; } catch {}
  }

  function currentLang() {
    return choice || detectLanguage(navigator.languages, navigator.language);
  }

  function T() {
    return messages[currentLang()] || messages.en;
  }

  function fmt(template, vars = {}) {
    return String(template || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
  }

  el('version').textContent = typeof RELEASE === 'string' ? RELEASE : 'v001';
  languageSelect.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) {
    languageSelect.add(new Option(text.name, code));
  }

  let currentKind = 'uuidv7'; // Open directly on RFC 9562 UUID v7 so inspector & sortable timestamp shine immediately!
  let currentSpec = null;
  let currentBatch = null;
  let isValidState = true;
  let hasUserInteracted = false;

  globalThis.webAppCanReload = () => !hasUserInteracted;

  function setKindUI(nextKind) {
    currentKind = ['uuidv4', 'uuidv7', 'ulid', 'nanoid', 'token'].includes(nextKind) ? nextKind : 'uuidv7';
    for (const btn of kindBtns) {
      btn.setAttribute('aria-checked', btn.dataset.kind === currentKind ? 'true' : 'false');
    }
    const isUuid = currentKind === 'uuidv4' || currentKind === 'uuidv7';
    uuidOptionsBox.hidden = !isUuid;
    nanoOptionsBox.hidden = currentKind !== 'nanoid';
    customAlphabetField.hidden = currentKind !== 'nanoid' || alphabetSelect.value !== 'custom';
    tokenOptionsBox.hidden = currentKind !== 'token';
  }

  function syncStepperButtons() {
    const norm = IdCore.normalizeDigits(countInput.value);
    const val = /^\d+$/.test(norm) ? Number(norm) : NaN;
    countDec.disabled = Number.isInteger(val) && val <= 1;
    countInc.disabled = Number.isInteger(val) && val >= IdCore.MAX_BATCH;
  }

  function loadSafePrefs() {
    try {
      const raw = localStorage.getItem(prefsStorageKey);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          if (['uuidv4', 'uuidv7', 'ulid', 'nanoid', 'token'].includes(p.kind)) currentKind = p.kind;
          if (typeof p.count === 'number' && p.count >= 1 && p.count <= IdCore.MAX_BATCH) countInput.value = String(p.count);
          if (typeof p.hyphens === 'boolean') hyphensToggle.checked = p.hyphens;
          if (typeof p.uppercase === 'boolean') uppercaseToggle.checked = p.uppercase;
          if (typeof p.nanoLen === 'number' && p.nanoLen >= 4 && p.nanoLen <= 64) nanoLenInput.value = String(p.nanoLen);
          if (typeof p.tokenBytes === 'number' && p.tokenBytes >= 8 && p.tokenBytes <= 64) tokenBytesInput.value = String(p.tokenBytes);
          if (p.tokenEncoding === 'hex' || p.tokenEncoding === 'base64url') tokenEncodingSelect.value = p.tokenEncoding;
        }
      }
    } catch {}
    setKindUI(currentKind);
  }

  function saveSafePrefs() {
    if (!currentSpec) return;
    try {
      localStorage.setItem(prefsStorageKey, JSON.stringify({
        schemaVersion: 1,
        kind: currentSpec.kind,
        count: currentSpec.count,
        hyphens: hyphensToggle.checked,
        uppercase: uppercaseToggle.checked,
        nanoLen: currentSpec.nanoLen,
        tokenBytes: currentSpec.tokenBytes,
        tokenEncoding: currentSpec.tokenEncoding
      }));
    } catch {}
  }

  function kindDisplayName(kind, t) {
    switch (kind) {
      case 'uuidv4': return 'UUID v4';
      case 'uuidv7': return 'UUID v7';
      case 'ulid': return 'ULID';
      case 'nanoid': return 'NanoID';
      case 'token': return t.kindToken || 'Token';
      default: return kind;
    }
  }

  function describeValidationError(res) {
    const t = T();
    switch (res.code) {
      case 'ERR_BAD_COUNT':
        return fmt(t.errBadCount, { max: res.max });
      case 'ERR_PREFIX_LEN':
        return fmt(t.errPrefixLen, { max: res.max });
      case 'ERR_PREFIX_CHARS':
        return t.errPrefixChars;
      case 'ERR_NANO_LEN':
        return t.errNanoLen;
      case 'ERR_CUSTOM_ALPHABET':
        return t.errCustomAlphabet;
      case 'ERR_TOKEN_BYTES':
      default:
        return t.errTokenBytes;
    }
  }

  function createCopyIconSvg() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('aria-hidden', 'true');
    const r = document.createElementNS(SVG_NS, 'rect');
    r.setAttribute('x', '7');
    r.setAttribute('y', '7');
    r.setAttribute('width', '9.5');
    r.setAttribute('height', '10');
    r.setAttribute('rx', '2');
    r.setAttribute('fill', 'none');
    r.setAttribute('stroke', 'currentColor');
    r.setAttribute('stroke-width', '1.6');
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', 'M4.5 13H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v.5');
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', 'currentColor');
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-width', '1.6');
    svg.append(r, p);
    return svg;
  }

  function renderInspector() {
    const t = T();
    inspectResultBox.replaceChildren();
    const raw = inspectInput.value.trim();
    if (!raw) {
      inspectResultBox.textContent = t.inspectEmptyHint;
      return;
    }
    const activePref = currentSpec ? currentSpec.prefix : prefixInput.value.trim();
    const info = IdCore.inspectIdentifier(raw, activePref);
    if (!info.ok) {
      inspectResultBox.textContent = t.inspectUnrecognized;
      return;
    }
    const fmtLine = document.createElement('div');
    const fmtStrong = document.createElement('strong');
    fmtStrong.dir = 'ltr';
    fmtStrong.textContent = info.format;
    fmtLine.append(document.createTextNode(`${t.inspectFormatLabel}: `), fmtStrong);
    inspectResultBox.append(fmtLine);

    const tsLine = document.createElement('div');
    if (info.hasTimestamp) {
      const isoSpan = document.createElement('span');
      isoSpan.dir = 'ltr';
      isoSpan.textContent = `${info.isoUtc} (${info.epochMs} ms)`;
      tsLine.append(document.createTextNode(`${t.inspectTimestampLabel}: `), isoSpan);
    } else {
      tsLine.textContent = t.inspectNoTimestamp;
    }
    inspectResultBox.append(tsLine);
  }

  function renderBatch() {
    const t = T();
    idsBoard.replaceChildren();

    if (!isValidState || !currentBatch || !currentSpec) {
      idsBoard.className = 'ids-board is-empty';
      const li = document.createElement('li');
      li.className = 'board-empty';
      li.textContent = '—';
      idsBoard.append(li);
      batchSummary.textContent = '—';
      entropyBadge.textContent = '—';
      forgeBtn.disabled = true;
      copyAllBtn.disabled = true;
      exportCsvBtn.disabled = true;
      inspectFirstBtn.disabled = true;
      return;
    }

    idsBoard.className = 'ids-board';
    forgeBtn.disabled = false;
    copyAllBtn.disabled = false;
    exportCsvBtn.disabled = false;
    inspectFirstBtn.disabled = false;

    const kName = kindDisplayName(currentSpec.kind, t);
    batchSummary.textContent = fmt(t.summaryForged, { n: currentBatch.ids.length, format: kName });
    entropyBadge.textContent = fmt(t.entropyPill, { bits: currentBatch.entropyBits });

    const frag = document.createDocumentFragment();
    for (let i = 0; i < currentBatch.ids.length; i++) {
      const idStr = currentBatch.ids[i];
      const li = document.createElement('li');
      li.className = 'id-row';

      const code = document.createElement('code');
      code.className = 'id-code';
      code.dir = 'ltr';
      code.textContent = idStr;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'copy-one-btn';
      btn.setAttribute('aria-label', `${t.copySingleAria} #${i + 1}`);
      btn.append(createCopyIconSvg());
      btn.onclick = () => copyTextHonest(idStr, t.copiedOneToast);

      li.append(code, btn);
      frag.append(li);
    }
    idsBoard.append(frag);
  }

  function clearInvalidAttrs() {
    for (const inp of [countInput, prefixInput, nanoLenInput, customAlphabetInput, tokenBytesInput]) {
      inp.removeAttribute('aria-invalid');
    }
  }

  function markInvalidField(field) {
    const map = {
      count: countInput,
      prefix: prefixInput,
      nanoLength: nanoLenInput,
      customAlphabet: customAlphabetInput,
      tokenBytes: tokenBytesInput
    };
    if (map[field]) map[field].setAttribute('aria-invalid', 'true');
  }

  function syncTokenEncodingOptionLabels() {
    const norm = IdCore.normalizeDigits(tokenBytesInput.value);
    const bytes = /^\d+$/.test(norm) ? Math.min(64, Math.max(8, Number(norm))) : 32;
    const hexChars = bytes * 2;
    const b64Chars = Math.ceil((bytes * 4) / 3);
    if (tokenEncodingSelect.options[0]) tokenEncodingSelect.options[0].textContent = `Hex (${hexChars})`;
    if (tokenEncodingSelect.options[1]) tokenEncodingSelect.options[1].textContent = `Base64url (${b64Chars})`;
  }

  function runForge(recordInteraction = true) {
    manualCopyBox.hidden = true;
    customAlphabetField.hidden = currentKind !== 'nanoid' || alphabetSelect.value !== 'custom';
    syncStepperButtons();
    syncTokenEncodingOptionLabels();
    clearInvalidAttrs();

    const isUuid = currentKind === 'uuidv4' || currentKind === 'uuidv7';
    const v = IdCore.validateForgeSpec({
      kind: currentKind,
      count: countInput.value,
      prefix: prefixInput.value,
      hyphens: hyphensToggle.checked,
      uppercase: isUuid ? uppercaseToggle.checked : false,
      nanoLength: nanoLenInput.value,
      alphabetPreset: alphabetSelect.value,
      customAlphabet: customAlphabetInput.value,
      tokenBytes: tokenBytesInput.value,
      tokenEncoding: tokenEncodingSelect.value
    });

    if (!v.ok) {
      isValidState = false;
      currentSpec = null;
      currentBatch = null;
      markInvalidField(v.field);
      validationMsg.textContent = describeValidationError(v);
      validationMsg.hidden = false;
      renderBatch();
      return;
    }

    if (recordInteraction) hasUserInteracted = true;

    let res;
    try {
      res = IdCore.forgeBatch(v.spec, globalThis.crypto);
    } catch (err) {
      if (err && err.code === 'ERR_NO_WEB_CRYPTO') {
        isValidState = false;
        currentSpec = null;
        currentBatch = null;
        validationMsg.textContent = T().errNoCrypto;
        validationMsg.hidden = false;
        renderBatch();
      }
      return;
    }

    isValidState = true;
    currentSpec = v.spec;
    currentBatch = res;
    validationMsg.hidden = true;
    validationMsg.textContent = '';
    saveSafePrefs();

    // Auto-populate inspector if empty or previously auto-filled on UUIDv7 / ULID
    if (!hasUserInteracted || (!inspectInput.dataset.userEdited && (currentKind === 'uuidv7' || currentKind === 'ulid'))) {
      inspectInput.value = res.ids[0] || '';
      renderInspector();
    }

    renderBatch();
  }

  // R151 / R189 / R259: Three-tier honest copy
  let activeCopySeq = 0;
  async function copyTextHonest(textToCopy, successMsg) {
    const t = T();
    const str = String(textToCopy ?? '');
    if (!str) return false;
    const mySeq = ++activeCopySeq;

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(str);
        if (mySeq !== activeCopySeq) return false;
        manualCopyBox.hidden = true;
        showToast(successMsg || t.copiedToast);
        return true;
      } catch {
        if (mySeq !== activeCopySeq) return false;
      }
    }

    const prevFocus = document.activeElement;
    let execOk = false;
    try {
      const area = document.createElement('textarea');
      area.value = str;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '0';
      area.style.left = '0';
      area.style.opacity = '0';
      document.body.append(area);
      area.focus();
      area.select();
      area.setSelectionRange(0, area.value.length);
      execOk = document.execCommand('copy') === true;
      area.remove();
      if (prevFocus && typeof prevFocus.focus === 'function') {
        try { prevFocus.focus(); } catch {}
      }
    } catch {
      execOk = false;
    }

    if (mySeq !== activeCopySeq) return false;
    if (execOk) {
      manualCopyBox.hidden = true;
      showToast(successMsg || t.copiedToast);
      return true;
    }

    manualCopyArea.value = str;
    manualCopyBox.hidden = false;
    try {
      manualCopyArea.focus();
      manualCopyArea.select();
    } catch {}
    showToast(t.copyFailedToast, 2600);
    return false;
  }

  function translate() {
    const code = currentLang();
    const t = messages[code] || messages.en;
    document.documentElement.lang = code;
    document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
    document.title = t.appName;

    const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (appleTitle) appleTitle.setAttribute('content', t.shortName || t.appName);

    const manifestLink = el('manifestLink');
    if (manifestLink && location.protocol !== 'file:') {
      manifestLink.setAttribute('href', code === 'en' ? './manifest.webmanifest' : `./manifest-${code}.webmanifest`);
    }

    languageSelect.options[0].textContent = t.auto;
    languageSelect.value = choice || 'auto';

    el('language').setAttribute('aria-label', t.language);
    el('help').setAttribute('aria-label', t.help);
    el('close').setAttribute('aria-label', t.close);
    el('share').setAttribute('aria-label', t.share);
    countDec.setAttribute('aria-label', t.decCountAria);
    countInc.setAttribute('aria-label', t.incCountAria);
    if (settingsPanel && t.settingsAria) settingsPanel.setAttribute('aria-label', t.settingsAria);
    if (idKindGroup && t.formatGroupAria) idKindGroup.setAttribute('aria-label', t.formatGroupAria);
    inspectInput.setAttribute('placeholder', t.inspectPlaceholder || '01941f29-...');
    inspectInput.setAttribute('aria-label', t.inspectorTitle);

    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (t[key]) node.textContent = t[key];
    }

    if (!currentBatch && isValidState) {
      runForge(false);
    } else if (!isValidState) {
      const v = IdCore.validateForgeSpec({
        kind: currentKind,
        count: countInput.value,
        prefix: prefixInput.value,
        hyphens: hyphensToggle.checked,
        uppercase: uppercaseToggle.checked,
        nanoLength: nanoLenInput.value,
        alphabetPreset: alphabetSelect.value,
        customAlphabet: customAlphabetInput.value,
        tokenBytes: tokenBytesInput.value,
        tokenEncoding: tokenEncodingSelect.value
      });
      if (!v.ok) validationMsg.textContent = describeValidationError(v);
      renderInspector();
    } else {
      renderBatch();
      renderInspector();
    }

    const moreApps = el('moreApps');
    if (moreApps) moreApps.setAttribute('aria-label', t.moreAppsAria);
    const fb = el('feedback');
    if (fb && location.protocol !== 'file:') {
      const ver = typeof RELEASE === 'string' ? RELEASE : '';
      const params = new URLSearchParams({ app: 'id-forge', v: ver, lang: code });
      fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
    }
  }

  languageSelect.onchange = () => {
    choice = matchLanguage(languageSelect.value) || '';
    try {
      if (choice) localStorage.setItem(langStorageKey, choice);
      else localStorage.removeItem(langStorageKey);
    } catch {}
    if (location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    }
    translate();
  };

  window.addEventListener('languagechange', () => {
    if (!choice) translate();
  });

  el('help').onclick = () => helpDialog.showModal();

  // R053 / R242: Pure developer utility — share button tucked cleanly inside Help dialog, sharing clean URL only (NEVER leaking generated tokens/secrets!)
  el('share').onclick = async () => {
    const t = T();
    const url = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : '';
    const text = t.appName;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share(url ? { title: t.appName, text, url } : { title: t.appName, text });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    await copyTextHonest(url ? `${text}\n${url}` : text, t.shareCopied);
  };

  for (const btn of kindBtns) {
    btn.onclick = () => {
      if (btn.dataset.kind === currentKind) return;
      setKindUI(btn.dataset.kind);
      runForge(true);
    };
  }

  forgeBtn.onclick = () => runForge(true);

  copyAllBtn.onclick = () => {
    if (!isValidState || !currentBatch) return;
    copyTextHonest(currentBatch.ids.join('\n'));
  };

  exportCsvBtn.onclick = () => {
    if (!isValidState || !currentBatch || !currentSpec) return;
    const t = T();
    const csv = IdCore.formatBatchCsv(currentBatch.ids, kindDisplayName(currentSpec.kind, t), {
      no: t.csvNo,
      format: t.csvFormat,
      id: t.csvIdentifier
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ids-${currentSpec.kind}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast(t.exportedCsvToast);
  };

  function adjustCount(delta) {
    const norm = IdCore.normalizeDigits(countInput.value);
    const cur = /^\d+$/.test(norm) ? Number(norm) : 5;
    countInput.value = String(Math.min(IdCore.MAX_BATCH, Math.max(1, cur + delta)));
    runForge(true);
  }

  countDec.onclick = () => adjustCount(-1);
  countInc.onclick = () => adjustCount(1);

  for (const inp of [countInput, prefixInput, nanoLenInput, customAlphabetInput, tokenBytesInput]) {
    inp.addEventListener('input', () => runForge(true));
  }

  hyphensToggle.onchange = () => runForge(true);
  uppercaseToggle.onchange = () => runForge(true);
  alphabetSelect.onchange = () => runForge(true);
  tokenEncodingSelect.onchange = () => runForge(true);

  inspectFirstBtn.onclick = () => {
    if (!isValidState || !currentBatch || !currentBatch.ids.length) return;
    inspectInput.value = currentBatch.ids[0];
    delete inspectInput.dataset.userEdited;
    renderInspector();
  };

  inspectInput.addEventListener('input', () => {
    hasUserInteracted = true;
    inspectInput.dataset.userEdited = '1';
    renderInspector();
  });

  document.addEventListener('keydown', e => {
    if (e.code !== 'Space' || e.repeat) return;
    if (helpDialog.open) return;
    const tag = document.activeElement ? document.activeElement.tagName : '';
    if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'SUMMARY', 'A'].includes(tag)) return;
    if (!forgeBtn.disabled) {
      e.preventDefault();
      runForge(true);
    }
  });

  loadSafePrefs();
  translate();
})();

/* taione-share-result-v1 */
;(function () {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  function getFields() {
    var form = document.querySelector('main form') || document.querySelector('form') || document.querySelector('main') || document.body;
    if (!form) return [];
    var out = [];
    var nodes = form.querySelectorAll('input, select');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!el.id || el.id === 'langSelect' || el.id === 'manualCopyArea' || el.id === 'manualCopyInput') continue;
      if (el.type === 'hidden' || el.type === 'file' || el.type === 'button' || el.type === 'submit' || el.type === 'reset') continue;
      out.push(el);
    }
    return out;
  }
  function encodeState() {
    var fields = getFields();
    var obj = {};
    for (var i = 0; i < fields.length; i++) {
      var el = fields[i];
      if (el.type === 'checkbox') obj[el.id] = el.checked ? 1 : 0;
      else if (el.type === 'radio') { if (el.checked) obj[el.id] = 1; }
      else if (el.value !== '') obj[el.id] = el.value;
    }
    try { return encodeURIComponent(JSON.stringify(obj)); } catch (_) { return ''; }
  }
  function applyHashState() {
    var h = location.hash || '';
    if (h.indexOf('#s=') !== 0) return;
    var raw = h.slice(3);
    if (!raw || raw.length > 4096) return;
    var data;
    try { data = JSON.parse(decodeURIComponent(raw)); } catch (_) { return; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    var fields = getFields();
    var changed = false;
    for (var i = 0; i < fields.length; i++) {
      var el = fields[i];
      if (!Object.prototype.hasOwnProperty.call(data, el.id)) continue;
      var val = data[el.id];
      if (el.type === 'checkbox') {
        el.checked = Boolean(val);
        el.dispatchEvent(new Event('change', { bubbles: true }));
        changed = true;
      } else if (el.type === 'radio') {
        if (val) { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); changed = true; }
      } else if (typeof val === 'string' || typeof val === 'number') {
        el.value = String(val);
        el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
        changed = true;
      }
    }
    if (changed && typeof window.recalc === 'function') { try { window.recalc(); } catch (_) {} }
  }
  function buildSummary() {
    var lines = [document.title || 'TaiOne'];
    for (var i = 0; i < 4; i++) {
      var v = document.getElementById('kpi' + i + 'Val');
      if (!v) continue;
      var txt = (v.textContent || '').trim();
      if (!txt || txt === '—' || txt === '-') continue;
      var card = v.closest('.kpi, .kpi-card, .metric, div');
      var lblEl = card ? card.querySelector('.kpi-label, .label, dt, small, span') : null;
      var lbl = lblEl && lblEl !== v ? (lblEl.textContent || '').trim() : '';
      lines.push(lbl ? (lbl + ': ' + txt) : txt);
    }
    if (lines.length === 1) {
      var dts = document.querySelectorAll('main dt');
      for (var j = 0; j < Math.min(4, dts.length); j++) {
        var dd = dts[j].nextElementSibling;
        if (dd && dd.tagName === 'DD' && (dd.textContent || '').trim() && (dd.textContent || '').trim() !== '—') {
          lines.push((dts[j].textContent || '').trim() + ': ' + (dd.textContent || '').trim());
        }
      }
    }
    var isHttp = /^https?:$/.test(location.protocol);
    var url = '';
    if (isHttp) {
      var enc = encodeState();
      url = location.origin + location.pathname + (location.search || '') + (enc ? '#s=' + enc : '');
      lines.push(url);
    }
    return { title: document.title || 'TaiOne', text: lines.join('\n'), url: url };
  }
  function getMsg(key, fallback) {
    var lang = document.documentElement.lang || 'en';
    var M = (typeof messages === 'object' && messages) ? messages : (window.messages || null);
    if (M) {
      var d = M[lang] || M[lang.split('-')[0]] || M.en;
      if (d && d[key]) return d[key];
    }
    return fallback;
  }
  function initShareResult() {
    applyHashState();
    var btn = document.getElementById('shareResultBtn');
    if (!btn) return;
    var copyBtn = document.getElementById('copyBtn');
    if (copyBtn && typeof MutationObserver !== 'undefined') {
      btn.disabled = !!copyBtn.disabled;
      new MutationObserver(function () { btn.disabled = !!copyBtn.disabled; })
        .observe(copyBtn, { attributes: true, attributeFilter: ['disabled'] });
    }
    btn.addEventListener('click', function () {
      var payload = buildSummary();
      if (navigator.share) {
        var shareData = payload.url ? { title: payload.title, text: payload.text, url: payload.url } : { title: payload.title, text: payload.text };
        navigator.share(shareData).catch(function (err) {
          if (err && err.name === 'AbortError') return;
          fallbackCopy(payload.text, btn);
        });
        return;
      }
      fallbackCopy(payload.text, btn);
    });
  }
  function fallbackCopy(text, btn) {
    var orig = btn.textContent;
    var okMsg = getMsg('shareCopied', 'Copied');
    var showOk = function () {
      btn.textContent = okMsg;
      setTimeout(function () { btn.textContent = getMsg('shareResult', orig); }, 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(showOk).catch(function () { showManual(text); });
    } else {
      showManual(text);
    }
  }
  function showManual(text) {
    var box = document.getElementById('manualCopyBox');
    var area = document.getElementById('manualCopyArea') || document.getElementById('manualCopyInput');
    if (box && area) {
      area.value = text;
      box.hidden = false;
      area.focus();
      area.select();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(initShareResult, 0); });
  else setTimeout(initShareResult, 0);
})();
