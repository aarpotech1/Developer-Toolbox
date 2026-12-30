(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var $$ = function (selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); };
  var html = document.documentElement;

  /* ------------------------------------------------------------------ *
   * Theme
   * ------------------------------------------------------------------ */

  var themeToggle = $('themeToggle');

  function applyTheme(theme) {
    var isDark = theme !== 'light';
    html.dataset.theme = isDark ? 'dark' : 'light';
    var label = isDark ? 'Switch to light theme' : 'Switch to dark theme';
    themeToggle.setAttribute('aria-label', label);
    themeToggle.title = label;
  }

  function initTheme() {
    applyTheme(html.dataset.theme === 'light' ? 'light' : 'dark');
    themeToggle.addEventListener('click', function () {
      var next = html.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem('devtoolbox-theme', next); } catch (e) {}
    });
  }

  /* ------------------------------------------------------------------ *
   * Toast + clipboard
   * ------------------------------------------------------------------ */

  var toast = $('toast');
  var toastTimer = null;

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.remove('is-visible');
    }, 1800);
  }

  function legacyCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.left = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, area.value.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(area);
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { return legacyCopy(text); }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  document.addEventListener('click', function (event) {
    var button = event.target.closest ? event.target.closest('[data-copy-target], [data-copy-value]') : null;
    if (!button) return;

    var text = null;
    if (button.hasAttribute('data-copy-value')) {
      text = button.getAttribute('data-copy-value');
    } else {
      var target = $(button.getAttribute('data-copy-target'));
      if (target) {
        text = (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') ? target.value : target.textContent;
      }
    }

    if (text === null || text === undefined) return;
    text = String(text).trim();
    if (!text || text === '—') {
      showToast('Nothing to copy yet');
      return;
    }

    copyText(text).then(function (ok) {
      if (!ok) {
        showToast('Couldn’t copy automatically — select the value and copy it');
        return;
      }
      showToast('Copied to clipboard');
      button.classList.add('is-copied');
      window.setTimeout(function () { button.classList.remove('is-copied'); }, 1100);
    });
  });

  /* ------------------------------------------------------------------ *
   * Small helpers
   * ------------------------------------------------------------------ */

  function setStatus(element, message, kind) {
    element.textContent = message || '';
    element.classList.toggle('is-error', kind === 'error');
    element.classList.toggle('is-ok', kind === 'ok');
  }

  function countChars(value) {
    return Array.from(value).length;
  }

  function formatCount(count, singular, plural) {
    return count + ' ' + (count === 1 ? singular : (plural || singular + 's'));
  }

  function byteLength(value) {
    if (window.TextEncoder) return new TextEncoder().encode(value).length;
    return unescape(encodeURIComponent(value)).length;
  }

  function pad(value, length) {
    return String(value).padStart(length || 2, '0');
  }

  /* ------------------------------------------------------------------ *
   * Navigation
   * ------------------------------------------------------------------ */

  var TOOLS = {
    json: {
      title: 'JSON Formatter',
      description: 'Format, validate, and minify JSON in a click.'
    },
    base64: {
      title: 'Base64 Encoder & Decoder',
      description: 'Encode text to Base64 or decode it back — with full UTF-8 support.'
    },
    jwt: {
      title: 'JWT Decoder',
      description: 'Decode a JSON Web Token locally to inspect its header, payload, and claim dates. The signature is not verified.'
    },
    url: {
      title: 'URL Encoder & Decoder',
      description: 'Encode or decode a single URL component or a full URL locally, with UTF-8 support.'
    },
    hash: {
      title: 'Hash Generator',
      description: 'Compute SHA-1, SHA-256, SHA-384, and SHA-512 digests locally in your browser.'
    },
    diff: {
      title: 'Diff Checker',
      description: 'Compare two blocks of text line by line, with added and removed lines highlighted.'
    },
    uuid: {
      title: 'UUID Generator',
      description: 'Generate random version 4 UUIDs in batches, ready to copy.'
    },
    timestamp: {
      title: 'Timestamp Converter',
      description: 'Convert between Unix timestamps, ISO dates, and local time.'
    },
    color: {
      title: 'Color Converter',
      description: 'Translate between HEX, RGB, HSL, and HSV in real time.'
    }
  };

  var pageTitle = $('pageTitle');
  var pageDescription = $('pageDescription');
  var navItems = $$('.nav-item');
  var panels = $$('.tool-panel');
  var currentTool = 'json';

  function showTool(tool, updateHash) {
    if (!TOOLS[tool]) tool = 'json';
    currentTool = tool;

    navItems.forEach(function (item) {
      if (item.getAttribute('data-tool') === tool) {
        item.setAttribute('aria-current', 'page');
      } else {
        item.removeAttribute('aria-current');
      }
    });

    panels.forEach(function (panel) {
      panel.hidden = panel.getAttribute('data-panel') !== tool;
    });

    pageTitle.textContent = TOOLS[tool].title;
    pageDescription.textContent = TOOLS[tool].description;
    document.title = TOOLS[tool].title + ' · Developer Toolbox';

    if (updateHash) {
      try { history.replaceState(null, '', '#' + tool); } catch (e) { location.hash = tool; }
    }
  }

  function initNavigation() {
    var skipLink = $('skipLink');
    if (skipLink) {
      skipLink.addEventListener('click', function () {
        $('main').focus();
      });
    }

    var initial = location.hash.replace(/^#/, '');
    showTool(TOOLS[initial] ? initial : 'json', !TOOLS[initial]);

    window.addEventListener('hashchange', function () {
      var tool = location.hash.replace(/^#/, '');
      showTool(TOOLS[tool] ? tool : 'json', !TOOLS[tool]);
    });
  }

  /* ------------------------------------------------------------------ *
   * JSON Formatter
   * ------------------------------------------------------------------ */

  var jsonInput = $('jsonInput');
  var jsonOutput = $('jsonOutput');
  var jsonIndent = $('jsonIndent');
  var jsonStatus = $('jsonStatus');
  var jsonInputMeta = $('jsonInputMeta');

  var JSON_SAMPLE = {
    project: 'Developer Toolbox',
    version: '1.0.0',
    private: true,
    tools: [
      { id: 'json', name: 'JSON Formatter', offline: true },
      { id: 'base64', name: 'Base64 Encoder', offline: true },
      { id: 'uuid', name: 'UUID Generator', offline: true }
    ],
    limits: { maxBatch: 100, warning: null },
    updatedAt: '2025-01-01T12:00:00.000Z'
  };

  function updateJsonMeta() {
    var count = countChars(jsonInput.value);
    jsonInputMeta.textContent = formatCount(count, 'character');
  }

  function describeJsonError(error, source) {
    var message = error && error.message ? error.message : String(error);
    var match = /position (\d+)/i.exec(message);
    if (!match) return 'Invalid JSON: ' + message;
    var position = Math.min(Number(match[1]), source.length);
    var before = source.slice(0, position);
    var lines = before.split(/\r\n|\r|\n/);
    var line = lines.length;
    var column = lines[lines.length - 1].length + 1;
    return 'Invalid JSON at line ' + line + ', column ' + column + ': ' + message;
  }

  function runJson(mode) {
    var raw = jsonInput.value;
    if (!raw.trim()) {
      jsonOutput.value = '';
      setStatus(jsonStatus, 'Paste some JSON first.', 'error');
      return;
    }

    try {
      var parsed = JSON.parse(raw);
      var output;
      if (mode === 'minify') {
        output = JSON.stringify(parsed);
      } else {
        var indent = jsonIndent.value === 'tab' ? '\t' : Number(jsonIndent.value);
        output = JSON.stringify(parsed, null, indent);
      }
      jsonOutput.value = output;
      var bytes = byteLength(output);
      setStatus(
        jsonStatus,
        (mode === 'minify' ? 'Minified' : 'Formatted') + ' successfully · ' +
          formatCount(countChars(output), 'character') + ' · ' + formatCount(bytes, 'byte') + '.',
        'ok'
      );
    } catch (error) {
      jsonOutput.value = '';
      setStatus(jsonStatus, describeJsonError(error, raw), 'error');
    }
  }

  function initJson() {
    jsonInput.addEventListener('input', updateJsonMeta);

    $('jsonFormat').addEventListener('click', function () { runJson('format'); });
    $('jsonMinify').addEventListener('click', function () { runJson('minify'); });

    $('jsonSample').addEventListener('click', function () {
      jsonInput.value = JSON.stringify(JSON_SAMPLE, null, 2);
      updateJsonMeta();
      runJson('format');
    });

    $('jsonClear').addEventListener('click', function () {
      jsonInput.value = '';
      jsonOutput.value = '';
      updateJsonMeta();
      setStatus(jsonStatus, 'Ready when you are.');
      jsonInput.focus();
    });

    jsonInput.addEventListener('keydown', function (event) {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        runJson('format');
      }
    });

    updateJsonMeta();
  }

  /* ------------------------------------------------------------------ *
   * Base64 Encoder / Decoder
   * ------------------------------------------------------------------ */

  var b64Mode = 'encode';
  var b64LastInput = null;
  var b64Input = $('b64Input');
  var b64Output = $('b64Output');
  var b64Status = $('b64Status');
  var b64InputMeta = $('b64InputMeta');
  var b64InputLabel = $('b64InputLabel');
  var b64OutputLabel = $('b64OutputLabel');
  var b64Run = $('b64Run');
  var b64RunLabel = $('b64RunLabel');
  var b64ModeButtons = $$('[data-b64-mode]');

  var B64_COPY = {
    encode: {
      inputLabel: 'Plain text',
      outputLabel: 'Base64 output',
      inputPlaceholder: 'Type or paste text to encode…',
      outputPlaceholder: 'Base64 output will appear here…',
      outputAria: 'Base64 output',
      runLabel: 'Encode to Base64'
    },
    decode: {
      inputLabel: 'Base64 input',
      outputLabel: 'Decoded text',
      inputPlaceholder: 'Paste Base64 to decode…',
      outputPlaceholder: 'Decoded text will appear here…',
      outputAria: 'Decoded text',
      runLabel: 'Decode from Base64'
    }
  };

  function encodeBase64(text) {
    var bytes = new TextEncoder().encode(text);
    var binary = '';
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function decodeBase64(value) {
    var normalized = value.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    if (!normalized) return '';
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
      throw new Error('That doesn’t look like valid Base64 (check for stray characters).');
    }
    var remainder = normalized.length % 4;
    if (remainder === 1) {
      throw new Error('Invalid Base64 length — a character may be missing.');
    }
    var padded = normalized + '='.repeat((4 - remainder) % 4);

    var binary;
    try {
      binary = atob(padded);
    } catch (e) {
      throw new Error('That doesn’t look like valid Base64.');
    }

    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);

    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (e) {
      throw new Error('Decoded bytes aren’t valid UTF-8 text.');
    }
  }

  function updateB64Meta() {
    b64InputMeta.textContent = formatCount(countChars(b64Input.value), 'character');
  }

  function applyB64Mode() {
    var copy = B64_COPY[b64Mode];
    b64ModeButtons.forEach(function (button) {
      var active = button.getAttribute('data-b64-mode') === b64Mode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    b64InputLabel.textContent = copy.inputLabel;
    b64OutputLabel.textContent = copy.outputLabel;
    b64Input.placeholder = copy.inputPlaceholder;
    b64Output.placeholder = copy.outputPlaceholder;
    b64Output.setAttribute('aria-label', copy.outputAria);
    b64RunLabel.textContent = copy.runLabel;
  }

  function setB64Mode(mode, carryOutput) {
    if (mode !== 'encode' && mode !== 'decode') return;
    if (mode === b64Mode) return;
    var hasFreshOutput = b64Output.value.trim() !== '' && b64Input.value === b64LastInput;
    if (carryOutput !== false && hasFreshOutput) {
      b64Input.value = b64Output.value;
      b64Output.value = '';
    } else if (b64Output.value !== '') {
      b64Output.value = '';
    }
    b64LastInput = null;
    b64Mode = mode;
    applyB64Mode();
    updateB64Meta();
    setStatus(b64Status, 'Ready when you are.');
  }

  function runBase64() {
    var value = b64Input.value;
    if (value === '') {
      b64Output.value = '';
      setStatus(b64Status, b64Mode === 'encode' ? 'Type some text to encode.' : 'Paste some Base64 to decode.', 'error');
      return;
    }

    try {
      if (b64Mode === 'encode') {
        b64Output.value = encodeBase64(value);
        b64LastInput = value;
        setStatus(
          b64Status,
          'Encoded ' + formatCount(countChars(value), 'character') + ' to ' + formatCount(b64Output.value.length, 'Base64 character') + '.',
          'ok'
        );
      } else {
        b64Output.value = decodeBase64(value);
        b64LastInput = value;
        setStatus(
          b64Status,
          'Decoded successfully · ' + formatCount(countChars(b64Output.value), 'character') + ' of text.',
          'ok'
        );
      }
    } catch (error) {
      b64Output.value = '';
      b64LastInput = null;
      setStatus(b64Status, error && error.message ? error.message : 'Could not convert that value.', 'error');
    }
  }

  function initBase64() {
    b64ModeButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        setB64Mode(button.getAttribute('data-b64-mode'));
      });
    });

    b64Run.addEventListener('click', runBase64);
    b64Input.addEventListener('input', updateB64Meta);

    b64Input.addEventListener('keydown', function (event) {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        runBase64();
      }
    });

    $('b64Swap').addEventListener('click', function () {
      var previousInput = b64Input.value;
      b64Input.value = b64Output.value;
      b64Output.value = previousInput;
      b64LastInput = null;
      b64Mode = b64Mode === 'encode' ? 'decode' : 'encode';
      applyB64Mode();
      updateB64Meta();
      setStatus(b64Status, 'Swapped. Now ' + (b64Mode === 'encode' ? 'encoding to' : 'decoding from') + ' Base64.');
    });

    $('b64Clear').addEventListener('click', function () {
      b64Input.value = '';
      b64Output.value = '';
      b64LastInput = null;
      updateB64Meta();
      setStatus(b64Status, 'Ready when you are.');
      b64Input.focus();
    });

    applyB64Mode();
    updateB64Meta();
  }

  /* ------------------------------------------------------------------ *
   * JWT Decoder
   * ------------------------------------------------------------------ */

  var jwtInput = $('jwtInput');
  var jwtInputMeta = $('jwtInputMeta');
  var jwtStatus = $('jwtStatus');
  var jwtResults = $('jwtResults');
  var jwtHeader = $('jwtHeader');
  var jwtPayload = $('jwtPayload');
  var jwtClaims = $('jwtClaims');
  var jwtVerdict = $('jwtVerdict');
  var jwtVerdictIcon = $('jwtVerdictIcon');
  var jwtVerdictTitle = $('jwtVerdictTitle');
  var jwtVerdictText = $('jwtVerdictText');
  var JWT_DATE_CLAIMS = ['iat', 'exp', 'nbf'];

  function jwtHasOwn(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }

  function base64UrlEncode(text) {
    return encodeBase64(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeJwtSegment(segment, label) {
    var normalized = segment.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    if (!normalized) throw new Error('The ' + label + ' segment is empty.');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
      throw new Error('The ' + label + ' segment isn’t valid Base64URL.');
    }

    var remainder = normalized.length % 4;
    if (remainder === 1) throw new Error('The ' + label + ' segment has an invalid length.');
    var padded = normalized + '='.repeat((4 - remainder) % 4);

    var binary;
    try {
      binary = atob(padded);
    } catch (e) {
      throw new Error('The ' + label + ' segment could not be decoded.');
    }

    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);

    var text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (e) {
      throw new Error('The ' + label + ' segment isn’t valid UTF-8 text.');
    }

    var parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      throw new Error('The ' + label + ' segment isn’t valid JSON.');
    }

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('The ' + label + ' must decode to a JSON object.');
    }
    return parsed;
  }

  function readJwtNumericDate(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && /^[+-]?\d+(\.\d+)?$/.test(value.trim())) {
      var number = Number(value.trim());
      if (Number.isFinite(number)) return number;
    }
    return null;
  }

  function formatJwtDate(seconds) {
    if (!Number.isFinite(seconds)) return '';
    var date = new Date(seconds * 1000);
    if (Number.isNaN(date.getTime())) return '';
    try {
      return date.toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        timeZoneName: 'short'
      });
    } catch (e) {
      return date.toString();
    }
  }

  function rawClaimText(value) {
    try {
      var json = JSON.stringify(value);
      return json === undefined ? String(value) : json;
    } catch (e) {
      return String(value);
    }
  }

  function renderJwtClaims(payload) {
    jwtClaims.textContent = '';
    var present = JWT_DATE_CLAIMS.filter(function (name) { return jwtHasOwn(payload, name); });

    if (present.length === 0) {
      var empty = document.createElement('p');
      empty.className = 'jwt-empty-note';
      empty.textContent = 'No iat, exp, or nbf claims in this payload.';
      jwtClaims.appendChild(empty);
      return;
    }

    var now = Date.now();
    var fragment = document.createDocumentFragment();

    present.forEach(function (name) {
      var value = payload[name];
      var numeric = readJwtNumericDate(value);
      var formatted = numeric === null ? '' : formatJwtDate(numeric);

      var row = document.createElement('div');
      row.className = 'claim-row';

      var head = document.createElement('div');
      head.className = 'claim-head';

      var key = document.createElement('code');
      key.className = 'claim-key';
      key.textContent = name;

      var date = document.createElement('span');
      date.className = 'claim-date';

      var sub = document.createElement('div');
      sub.className = 'claim-sub';

      var raw = document.createElement('code');
      raw.className = 'claim-raw';
      raw.textContent = 'Raw: ' + rawClaimText(value);

      if (formatted) {
        date.textContent = formatted;
        var relative = document.createElement('span');
        relative.className = 'claim-relative';
        relative.textContent = formatRelative(numeric * 1000 - now);
        sub.appendChild(raw);
        sub.appendChild(relative);
      } else {
        date.textContent = numeric === null ? 'Not a numeric date' : 'Date out of range';
        date.classList.add('is-invalid');
        sub.appendChild(raw);
      }

      head.appendChild(key);
      head.appendChild(date);
      row.appendChild(head);
      row.appendChild(sub);
      fragment.appendChild(row);
    });

    jwtClaims.appendChild(fragment);
  }

  function setJwtVerdict(state, title, text, iconId) {
    jwtVerdict.dataset.state = state;
    jwtVerdictTitle.textContent = title;
    jwtVerdictText.textContent = text;
    var use = jwtVerdictIcon.querySelector('use');
    if (use) use.setAttribute('href', '#' + iconId);
  }

  function renderJwtVerdict(payload) {
    var now = Date.now();
    var hasExp = jwtHasOwn(payload, 'exp');
    var expValue = hasExp ? readJwtNumericDate(payload.exp) : null;
    var expDate = expValue !== null ? formatJwtDate(expValue) : '';
    var expMs = expDate ? expValue * 1000 : null;

    var nbfValue = jwtHasOwn(payload, 'nbf') ? readJwtNumericDate(payload.nbf) : null;
    var nbfDate = nbfValue !== null ? formatJwtDate(nbfValue) : '';
    var nbfMs = nbfDate ? nbfValue * 1000 : null;

    if (hasExp && expMs === null) {
      setJwtVerdict(
        'unknown',
        'Expiration claim can’t be read',
        expValue === null
          ? 'The exp claim is not a numeric date, so the validity window can’t be determined.'
          : 'The exp claim is numeric but falls outside the readable date range.',
        'i-circle-alert'
      );
      return;
    }

    if (expMs !== null && expMs <= now) {
      setJwtVerdict(
        'expired',
        'Token is expired',
        'Expired ' + formatRelative(expMs - now) + ' · ' + expDate + '.',
        'i-circle-alert'
      );
      return;
    }

    if (nbfMs !== null && nbfMs > now) {
      var pendingText = 'Becomes valid ' + formatRelative(nbfMs - now) + '.';
      if (expMs !== null) {
        pendingText += ' Expires ' + formatRelative(expMs - now) + ' · ' + expDate + '.';
      }
      setJwtVerdict('pending', 'Token is not valid yet', pendingText, 'i-clock');
      return;
    }

    if (expMs !== null) {
      setJwtVerdict(
        'valid',
        'Token is still valid',
        'Expires ' + formatRelative(expMs - now) + ' · ' + expDate + '.',
        'i-check-circle'
      );
      return;
    }

    setJwtVerdict(
      'unknown',
      'No expiration claim',
      'This token has no exp claim, so its validity window can’t be determined.',
      'i-clock'
    );
  }

  function updateJwtMeta() {
    jwtInputMeta.textContent = formatCount(countChars(jwtInput.value), 'character');
  }

  function hideJwtResults() {
    jwtResults.hidden = true;
  }

  function decodeJwt() {
    var token = jwtInput.value.trim();
    if (!token) {
      hideJwtResults();
      setStatus(jwtStatus, 'Paste a JWT first.', 'error');
      return;
    }

    var parts = token.split('.');
    if (parts.length !== 3) {
      hideJwtResults();
      setStatus(
        jwtStatus,
        parts.length < 3
          ? 'That token has ' + formatCount(parts.length, 'part') + '. A JWT needs three dot-separated parts: header.payload.signature.'
          : 'That token has ' + parts.length + ' parts. A signed JWT has exactly three: header.payload.signature.',
        'error'
      );
      return;
    }

    var signature = parts[2].replace(/\s+/g, '');
    if (signature && !/^[A-Za-z0-9_-]+={0,2}$/.test(signature)) {
      hideJwtResults();
      setStatus(jwtStatus, 'That token isn’t valid: the signature segment contains characters that aren’t allowed in Base64URL.', 'error');
      return;
    }

    try {
      var header = decodeJwtSegment(parts[0], 'header');
      var payload = decodeJwtSegment(parts[1], 'payload');

      jwtHeader.value = JSON.stringify(header, null, 2);
      jwtPayload.value = JSON.stringify(payload, null, 2);
      renderJwtClaims(payload);
      renderJwtVerdict(payload);
      jwtResults.hidden = false;

      setStatus(
        jwtStatus,
        'Decoded ' + formatCount(Object.keys(payload).length, 'payload claim') + ' · signature not verified.',
        'ok'
      );
    } catch (error) {
      hideJwtResults();
      setStatus(jwtStatus, error && error.message ? error.message : 'That token could not be decoded.', 'error');
    }
  }

  function loadJwtSample() {
    var now = Math.floor(Date.now() / 1000);
    var header = { alg: 'HS256', typ: 'JWT' };
    var payload = {
      sub: '1234567890',
      name: 'Ada Lovelace',
      role: 'admin',
      iat: now - 300,
      nbf: now - 300,
      exp: now + 3600
    };
    jwtInput.value = base64UrlEncode(JSON.stringify(header)) + '.' +
      base64UrlEncode(JSON.stringify(payload)) + '.c2lnbmF0dXJl';
    updateJwtMeta();
    decodeJwt();
  }

  function initJwt() {
    jwtInput.addEventListener('input', updateJwtMeta);
    jwtInput.addEventListener('keydown', function (event) {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        decodeJwt();
      }
    });

    $('jwtDecode').addEventListener('click', decodeJwt);
    $('jwtSample').addEventListener('click', loadJwtSample);

    $('jwtClear').addEventListener('click', function () {
      jwtInput.value = '';
      jwtHeader.value = '';
      jwtPayload.value = '';
      jwtClaims.textContent = '';
      updateJwtMeta();
      hideJwtResults();
      setStatus(jwtStatus, 'Paste a JWT and decode it to inspect its contents.');
      jwtInput.focus();
    });

    updateJwtMeta();
  }

  /* ------------------------------------------------------------------ *
   * URL Encoder / Decoder
   * ------------------------------------------------------------------ */

  var urlMode = 'encode';
  var urlLastInput = null;
  var urlInput = $('urlInput');
  var urlOutput = $('urlOutput');
  var urlStatus = $('urlStatus');
  var urlInputMeta = $('urlInputMeta');
  var urlInputLabel = $('urlInputLabel');
  var urlOutputLabel = $('urlOutputLabel');
  var urlRun = $('urlRun');
  var urlRunLabel = $('urlRunLabel');
  var urlScope = $('urlScope');
  var urlScopeHint = $('urlScopeHint');
  var urlCopy = $('urlCopy');
  var urlModeButtons = $$('[data-url-mode]');

  var URL_COPY = {
    encode: {
      inputLabel: 'Plain text',
      outputLabel: 'Encoded output',
      inputPlaceholder: 'Type or paste text or a URL to encode…',
      outputPlaceholder: 'Encoded output will appear here…',
      outputAria: 'Encoded output',
      copyAria: 'Copy encoded output',
      runLabel: 'Encode URL',
      emptyMessage: 'Type or paste some text to encode.'
    },
    decode: {
      inputLabel: 'Encoded URL',
      outputLabel: 'Decoded text',
      inputPlaceholder: 'Paste an encoded URL or component to decode…',
      outputPlaceholder: 'Decoded text will appear here…',
      outputAria: 'Decoded text',
      copyAria: 'Copy decoded text',
      runLabel: 'Decode URL',
      emptyMessage: 'Paste an encoded URL or component to decode.'
    }
  };

  var URL_SCOPE_HINTS = {
    encode: {
      component: 'Component · encodeURIComponent encodes reserved characters like &, =, ?, /, and spaces — ideal for a single query value.',
      full: 'Full URL · encodeURI keeps URL structure characters like : / ? # & = + intact and encodes spaces and unsafe characters.'
    },
    decode: {
      component: 'Component · decodeURIComponent decodes every %XX sequence, including reserved characters, back into plain text.',
      full: 'Full URL · decodeURI decodes %XX sequences but keeps reserved characters like : / ? # & = + encoded.'
    }
  };

  function currentUrlScope() {
    return urlScope.value === 'full' ? 'full' : 'component';
  }

  function urlFunctionName() {
    var scope = currentUrlScope();
    if (urlMode === 'encode') return scope === 'full' ? 'encodeURI' : 'encodeURIComponent';
    return scope === 'full' ? 'decodeURI' : 'decodeURIComponent';
  }

  function updateUrlMeta() {
    urlInputMeta.textContent = formatCount(countChars(urlInput.value), 'character');
  }

  function applyUrlMode() {
    var copy = URL_COPY[urlMode];
    urlModeButtons.forEach(function (button) {
      var active = button.getAttribute('data-url-mode') === urlMode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    urlInputLabel.textContent = copy.inputLabel;
    urlOutputLabel.textContent = copy.outputLabel;
    urlInput.placeholder = copy.inputPlaceholder;
    urlOutput.placeholder = copy.outputPlaceholder;
    urlOutput.setAttribute('aria-label', copy.outputAria);
    urlCopy.setAttribute('aria-label', copy.copyAria);
    urlRunLabel.textContent = copy.runLabel;
    urlScopeHint.textContent = URL_SCOPE_HINTS[urlMode][currentUrlScope()];
  }

  function setUrlMode(mode) {
    if (mode !== 'encode' && mode !== 'decode') return;
    if (mode === urlMode) return;

    var hasFreshOutput = urlOutput.value !== '' && urlInput.value === urlLastInput;
    if (hasFreshOutput) {
      urlInput.value = urlOutput.value;
      urlOutput.value = '';
    } else if (urlOutput.value !== '') {
      urlOutput.value = '';
    }

    urlLastInput = null;
    urlMode = mode;
    applyUrlMode();
    updateUrlMeta();
    setStatus(urlStatus, 'Ready when you are.');
  }

  function findInvalidPercentSequence(value) {
    for (var i = 0; i < value.length; i += 1) {
      if (value.charAt(i) === '%') {
        if (!/^[0-9a-fA-F]{2}$/.test(value.slice(i + 1, i + 3))) return i;
        i += 2;
      }
    }
    return -1;
  }

  function runUrl() {
    var value = urlInput.value;
    var scope = currentUrlScope();
    var copy = URL_COPY[urlMode];
    var fnName = urlFunctionName();

    if (value === '') {
      urlOutput.value = '';
      urlLastInput = null;
      setStatus(urlStatus, copy.emptyMessage, 'error');
      return;
    }

    try {
      var result;
      if (urlMode === 'encode') {
        result = scope === 'full' ? encodeURI(value) : encodeURIComponent(value);
      } else {
        var invalidAt = findInvalidPercentSequence(value);
        if (invalidAt !== -1) {
          urlOutput.value = '';
          urlLastInput = null;
          var snippet = value.slice(invalidAt, invalidAt + 3);
          setStatus(
            urlStatus,
            'Invalid percent sequence at position ' + (invalidAt + 1) + ': “' + snippet + '”. Each % must be followed by two hex digits (0–9, A–F).',
            'error'
          );
          return;
        }
        result = scope === 'full' ? decodeURI(value) : decodeURIComponent(value);
      }

      urlOutput.value = result;
      urlLastInput = value;
      setStatus(
        urlStatus,
        (urlMode === 'encode' ? 'Encoded' : 'Decoded') + ' with ' + fnName + ' · ' + formatCount(countChars(result), 'character') + '.',
        'ok'
      );
    } catch (error) {
      urlOutput.value = '';
      urlLastInput = null;
      if (urlMode === 'decode') {
        setStatus(urlStatus, 'Those percent-encoded bytes aren’t valid UTF-8, so they can’t be decoded with ' + fnName + '.', 'error');
      } else {
        setStatus(urlStatus, 'That text couldn’t be encoded with ' + fnName + '. It may contain an unpaired surrogate character.', 'error');
      }
    }
  }

  function initUrl() {
    urlModeButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        setUrlMode(button.getAttribute('data-url-mode'));
      });
    });

    urlScope.addEventListener('change', function () {
      var hadFreshOutput = urlOutput.value !== '' && urlInput.value === urlLastInput;
      urlOutput.value = '';
      urlLastInput = null;
      applyUrlMode();
      setStatus(
        urlStatus,
        hadFreshOutput
          ? 'Scope set to ' + (currentUrlScope() === 'full' ? 'Full URL' : 'Component') + ' · run the conversion again to refresh the output.'
          : 'Ready when you are.'
      );
    });

    urlRun.addEventListener('click', runUrl);
    urlInput.addEventListener('input', updateUrlMeta);

    urlInput.addEventListener('keydown', function (event) {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        runUrl();
      }
    });

    $('urlSwap').addEventListener('click', function () {
      var previousInput = urlInput.value;
      urlInput.value = urlOutput.value;
      urlOutput.value = previousInput;
      urlLastInput = null;
      urlMode = urlMode === 'encode' ? 'decode' : 'encode';
      applyUrlMode();
      updateUrlMeta();
      setStatus(urlStatus, 'Swapped. Now set to ' + (urlMode === 'encode' ? 'encode' : 'decode') + ' with ' + urlFunctionName() + '.');
    });

    $('urlClear').addEventListener('click', function () {
      urlInput.value = '';
      urlOutput.value = '';
      urlLastInput = null;
      updateUrlMeta();
      setStatus(urlStatus, 'Ready when you are.');
      urlInput.focus();
    });

    applyUrlMode();
    updateUrlMeta();
  }

  /* ------------------------------------------------------------------ *
   * Hash Generator
   * ------------------------------------------------------------------ */

  var hashInput = $('hashInput');
  var hashInputMeta = $('hashInputMeta');
  var hashStatus = $('hashStatus');
  var hashRunId = 0;

  var HASH_ALGORITHMS = [
    { name: 'SHA-1', toggle: $('hashSha1Toggle'), row: $('hashRowSha1'), output: $('hashSha1') },
    { name: 'SHA-256', toggle: $('hashSha256Toggle'), row: $('hashRowSha256'), output: $('hashSha256') },
    { name: 'SHA-384', toggle: $('hashSha384Toggle'), row: $('hashRowSha384'), output: $('hashSha384') },
    { name: 'SHA-512', toggle: $('hashSha512Toggle'), row: $('hashRowSha512'), output: $('hashSha512') }
  ];

  function selectedHashAlgorithms() {
    return HASH_ALGORITHMS.filter(function (entry) { return entry.toggle.checked; });
  }

  function setHashDigest(entry, value) {
    entry.output.textContent = value;
    entry.output.classList.toggle('is-empty', value === '—');
  }

  function bytesToHex(bytes) {
    var hex = '';
    for (var i = 0; i < bytes.length; i += 1) hex += pad(bytes[i].toString(16), 2);
    return hex;
  }

  function computeHashes() {
    var text = hashInput.value;
    var requestId = (hashRunId += 1);
    var selected = selectedHashAlgorithms();

    HASH_ALGORITHMS.forEach(function (entry) {
      entry.row.hidden = !entry.toggle.checked;
    });
    hashInputMeta.textContent = formatCount(countChars(text), 'character');

    if (selected.length === 0) {
      setStatus(hashStatus, 'Select at least one algorithm to see its digest.');
      return;
    }

    if (text === '') {
      selected.forEach(function (entry) { setHashDigest(entry, '—'); });
      setStatus(hashStatus, 'Type or paste text to hash.');
      return;
    }

    var subtle = window.crypto && window.crypto.subtle;
    if (!subtle || typeof subtle.digest !== 'function') {
      selected.forEach(function (entry) { setHashDigest(entry, '—'); });
      setStatus(hashStatus, 'Web Crypto isn’t available in this browser, so digests can’t be computed.', 'error');
      return;
    }

    var data = new TextEncoder().encode(text);

    Promise.all(selected.map(function (entry) {
      return subtle.digest(entry.name, data).then(function (buffer) {
        return { entry: entry, hex: bytesToHex(new Uint8Array(buffer)) };
      });
    })).then(function (results) {
      if (requestId !== hashRunId) return;
      results.forEach(function (result) {
        setHashDigest(result.entry, result.hex);
      });
      setStatus(
        hashStatus,
        'Computed ' + formatCount(results.length, 'digest') + ' locally · ' +
          formatCount(countChars(text), 'character') + ' · ' + formatCount(data.length, 'byte') + ' of UTF-8 text.',
        'ok'
      );
    }).catch(function (error) {
      if (requestId !== hashRunId) return;
      selected.forEach(function (entry) { setHashDigest(entry, '—'); });
      setStatus(
        hashStatus,
        'Couldn’t compute the digest' + (error && error.message ? ': ' + error.message : '.'),
        'error'
      );
    });
  }

  function initHash() {
    hashInput.addEventListener('input', computeHashes);
    HASH_ALGORITHMS.forEach(function (entry) {
      entry.toggle.addEventListener('change', computeHashes);
    });
    computeHashes();
  }

  /* ------------------------------------------------------------------ *
   * Diff Checker
   * ------------------------------------------------------------------ */

  var diffOld = $('diffOld');
  var diffNew = $('diffNew');
  var diffOldMeta = $('diffOldMeta');
  var diffNewMeta = $('diffNewMeta');
  var diffAddedCount = $('diffAddedCount');
  var diffAddedLabel = $('diffAddedLabel');
  var diffRemovedCount = $('diffRemovedCount');
  var diffRemovedLabel = $('diffRemovedLabel');
  var diffCopy = $('diffCopy');
  var diffUnified = $('diffUnified');
  var diffEmpty = $('diffEmpty');
  var diffEmptyIcon = $('diffEmptyIcon');
  var diffEmptyTitle = $('diffEmptyTitle');
  var diffEmptyText = $('diffEmptyText');
  var diffLines = $('diffLines');
  var diffMore = $('diffMore');
  var diffStatus = $('diffStatus');

  var DIFF_RENDER_LIMIT = 2500;
  var DIFF_LCS_LIMIT = 4000000;

  function splitDiffLines(text) {
    var normalized = text.replace(/\r\n?/g, '\n');
    if (normalized === '') return [];
    return normalized.split('\n');
  }

  function lcsDiffMiddle(oldLines, newLines) {
    var oldCount = oldLines.length;
    var newCount = newLines.length;
    var width = newCount + 1;
    var table = new Uint32Array((oldCount + 1) * width);
    var i;
    var j;

    for (i = oldCount - 1; i >= 0; i -= 1) {
      var row = i * width;
      var nextRow = row + width;
      for (j = newCount - 1; j >= 0; j -= 1) {
        if (oldLines[i] === newLines[j]) {
          table[row + j] = table[nextRow + j + 1] + 1;
        } else {
          var down = table[nextRow + j];
          var right = table[row + j + 1];
          table[row + j] = down >= right ? down : right;
        }
      }
    }

    var ops = [];
    var x = 0;
    var y = 0;

    while (x < oldCount && y < newCount) {
      if (oldLines[x] === newLines[y]) {
        ops.push({ type: 'equal', text: oldLines[x], oldIndex: x, newIndex: y });
        x += 1;
        y += 1;
      } else if (table[(x + 1) * width + y] >= table[x * width + y + 1]) {
        ops.push({ type: 'remove', text: oldLines[x], oldIndex: x, newIndex: null });
        x += 1;
      } else {
        ops.push({ type: 'add', text: newLines[y], oldIndex: null, newIndex: y });
        y += 1;
      }
    }

    while (x < oldCount) {
      ops.push({ type: 'remove', text: oldLines[x], oldIndex: x, newIndex: null });
      x += 1;
    }
    while (y < newCount) {
      ops.push({ type: 'add', text: newLines[y], oldIndex: null, newIndex: y });
      y += 1;
    }

    return ops;
  }

  function positionalDiff(oldLines, newLines) {
    var ops = [];
    var shared = Math.min(oldLines.length, newLines.length);
    var i;

    for (i = 0; i < shared; i += 1) {
      if (oldLines[i] === newLines[i]) {
        ops.push({ type: 'equal', text: oldLines[i], oldIndex: i, newIndex: i });
      } else {
        ops.push({ type: 'remove', text: oldLines[i], oldIndex: i, newIndex: null });
        ops.push({ type: 'add', text: newLines[i], oldIndex: null, newIndex: i });
      }
    }
    for (i = shared; i < oldLines.length; i += 1) {
      ops.push({ type: 'remove', text: oldLines[i], oldIndex: i, newIndex: null });
    }
    for (i = shared; i < newLines.length; i += 1) {
      ops.push({ type: 'add', text: newLines[i], oldIndex: null, newIndex: i });
    }

    return ops;
  }

  function computeLineDiff(oldLines, newLines) {
    var oldCount = oldLines.length;
    var newCount = newLines.length;
    if (oldCount === 0 && newCount === 0) return [];

    var ops = [];
    var prefix = 0;
    while (prefix < oldCount && prefix < newCount && oldLines[prefix] === newLines[prefix]) {
      ops.push({ type: 'equal', text: oldLines[prefix], oldIndex: prefix, newIndex: prefix });
      prefix += 1;
    }

    var suffix = 0;
    while (
      prefix + suffix < oldCount &&
      prefix + suffix < newCount &&
      oldLines[oldCount - 1 - suffix] === newLines[newCount - 1 - suffix]
    ) {
      suffix += 1;
    }

    var oldMiddle = oldLines.slice(prefix, oldCount - suffix);
    var newMiddle = newLines.slice(prefix, newCount - suffix);
    var middleOps;

    if (oldMiddle.length === 0) {
      middleOps = newMiddle.map(function (line, index) {
        return { type: 'add', text: line, oldIndex: null, newIndex: index };
      });
    } else if (newMiddle.length === 0) {
      middleOps = oldMiddle.map(function (line, index) {
        return { type: 'remove', text: line, oldIndex: index, newIndex: null };
      });
    } else if (oldMiddle.length * newMiddle.length > DIFF_LCS_LIMIT) {
      middleOps = positionalDiff(oldMiddle, newMiddle);
    } else {
      middleOps = lcsDiffMiddle(oldMiddle, newMiddle);
    }

    middleOps.forEach(function (op) {
      ops.push({
        type: op.type,
        text: op.text,
        oldIndex: op.oldIndex === null ? null : prefix + op.oldIndex,
        newIndex: op.newIndex === null ? null : prefix + op.newIndex
      });
    });

    for (var s = 0; s < suffix; s += 1) {
      var oldIndex = oldCount - suffix + s;
      var newIndex = newCount - suffix + s;
      ops.push({ type: 'equal', text: oldLines[oldIndex], oldIndex: oldIndex, newIndex: newIndex });
    }

    return ops;
  }

  function formatUnifiedRange(start, count) {
    return count === 1 ? String(start) : start + ',' + count;
  }

  function buildUnifiedDiff(ops) {
    var output = '--- Original\n+++ Modified\n';
    if (ops.length === 0) return output;

    var records = [];
    var oldLine = 1;
    var newLine = 1;

    ops.forEach(function (op) {
      records.push({ op: op, oldLine: oldLine, newLine: newLine });
      if (op.type !== 'add') oldLine += 1;
      if (op.type !== 'remove') newLine += 1;
    });

    var changeIndexes = [];
    for (var i = 0; i < records.length; i += 1) {
      if (records[i].op.type !== 'equal') changeIndexes.push(i);
    }
    if (changeIndexes.length === 0) return output;

    var context = 3;
    var hunks = [];
    var start = Math.max(0, changeIndexes[0] - context);
    var end = Math.min(records.length - 1, changeIndexes[0] + context);

    for (var c = 1; c < changeIndexes.length; c += 1) {
      var index = changeIndexes[c];
      var nextStart = Math.max(0, index - context);
      var nextEnd = Math.min(records.length - 1, index + context);
      if (nextStart <= end + 1) {
        if (nextEnd > end) end = nextEnd;
      } else {
        hunks.push([start, end]);
        start = nextStart;
        end = nextEnd;
      }
    }
    hunks.push([start, end]);

    hunks.forEach(function (hunk) {
      var oldStart = 0;
      var oldCount = 0;
      var newStart = 0;
      var newCount = 0;
      var hasOldLine = false;
      var hasNewLine = false;
      var body = [];

      for (var k = hunk[0]; k <= hunk[1]; k += 1) {
        var record = records[k];
        var op = record.op;

        if (op.type !== 'add') {
          if (!hasOldLine) {
            oldStart = record.oldLine;
            hasOldLine = true;
          }
          oldCount += 1;
        }
        if (op.type !== 'remove') {
          if (!hasNewLine) {
            newStart = record.newLine;
            hasNewLine = true;
          }
          newCount += 1;
        }

        var prefix = op.type === 'add' ? '+' : (op.type === 'remove' ? '-' : ' ');
        body.push(prefix + op.text);
      }

      if (!hasOldLine) oldStart = records[hunk[0]].oldLine - 1;
      if (!hasNewLine) newStart = records[hunk[0]].newLine - 1;

      output += '@@ -' + formatUnifiedRange(oldStart, oldCount) + ' +' + formatUnifiedRange(newStart, newCount) + ' @@\n';
      output += body.join('\n') + '\n';
    });

    return output;
  }

  function renderDiffLines(ops) {
    diffLines.textContent = '';
    var limit = Math.min(ops.length, DIFF_RENDER_LIMIT);
    var fragment = document.createDocumentFragment();

    for (var i = 0; i < limit; i += 1) {
      var op = ops[i];
      var row = document.createElement('div');
      row.className = 'diff-line diff-line-' + op.type;

      var oldGutter = document.createElement('span');
      oldGutter.className = 'diff-gutter';
      oldGutter.textContent = op.oldIndex === null ? '' : String(op.oldIndex + 1);

      var newGutter = document.createElement('span');
      newGutter.className = 'diff-gutter';
      newGutter.textContent = op.newIndex === null ? '' : String(op.newIndex + 1);

      var sign = document.createElement('span');
      sign.className = 'diff-sign';
      sign.textContent = op.type === 'add' ? '+' : (op.type === 'remove' ? '−' : '');

      var text = document.createElement('code');
      text.className = 'diff-text';
      text.textContent = op.text;

      row.appendChild(oldGutter);
      row.appendChild(newGutter);
      row.appendChild(sign);
      row.appendChild(text);
      fragment.appendChild(row);
    }

    diffLines.appendChild(fragment);

    if (ops.length > limit) {
      diffMore.hidden = false;
      diffMore.textContent = 'Showing the first ' + limit.toLocaleString() + ' of ' + ops.length.toLocaleString() +
        ' diff lines. Copy diff includes the complete comparison.';
    } else {
      diffMore.hidden = true;
      diffMore.textContent = '';
    }
  }

  function setDiffEmptyState(iconId, title, text, isMatch) {
    var use = diffEmptyIcon.querySelector('use');
    if (use) use.setAttribute('href', '#' + iconId);
    diffEmptyTitle.textContent = title;
    diffEmptyText.textContent = text;
    diffEmpty.classList.toggle('is-match', isMatch);
  }

  function updateDiff() {
    var oldLines = splitDiffLines(diffOld.value);
    var newLines = splitDiffLines(diffNew.value);
    diffOldMeta.textContent = formatCount(oldLines.length, 'line');
    diffNewMeta.textContent = formatCount(newLines.length, 'line');

    var bothEmpty = oldLines.length === 0 && newLines.length === 0;
    var ops;
    try {
      ops = bothEmpty ? [] : computeLineDiff(oldLines, newLines);
    } catch (error) {
      diffCopy.disabled = true;
      diffCopy.title = 'Comparison failed';
      diffUnified.value = '';
      diffEmpty.hidden = false;
      diffLines.hidden = true;
      diffLines.textContent = '';
      diffMore.hidden = true;
      diffMore.textContent = '';
      setDiffEmptyState('#i-circle-alert', 'Couldn’t compare these texts', 'Try shortening the inputs and comparing again.', false);
      setStatus(diffStatus, 'Couldn’t compare these texts: ' + (error && error.message ? error.message : 'unknown error'), 'error');
      return;
    }

    var additions = 0;
    var removals = 0;
    ops.forEach(function (op) {
      if (op.type === 'add') additions += 1;
      else if (op.type === 'remove') removals += 1;
    });

    diffAddedCount.textContent = String(additions);
    diffAddedLabel.textContent = additions === 1 ? 'addition' : 'additions';
    diffRemovedCount.textContent = String(removals);
    diffRemovedLabel.textContent = removals === 1 ? 'removal' : 'removals';

    var hasChanges = additions > 0 || removals > 0;
    diffUnified.value = buildUnifiedDiff(ops);
    diffCopy.disabled = !hasChanges;
    diffCopy.title = hasChanges ? 'Copy a unified diff' : 'No differences to copy';

    if (bothEmpty) {
      diffEmpty.hidden = false;
      diffLines.hidden = true;
      diffLines.textContent = '';
      diffMore.hidden = true;
      diffMore.textContent = '';
      setDiffEmptyState('#i-diff', 'Paste text into both panes to compare', 'Differences will be highlighted line by line here.', false);
      setStatus(diffStatus, 'Paste text into both panes to compare.');
      return;
    }

    if (!hasChanges) {
      diffEmpty.hidden = false;
      diffLines.hidden = true;
      diffLines.textContent = '';
      diffMore.hidden = true;
      diffMore.textContent = '';
      setDiffEmptyState('#i-circle-check', 'No differences found', 'Both sides match line for line.', true);
      setStatus(diffStatus, 'No differences — both sides match line for line.', 'ok');
      return;
    }

    diffEmpty.hidden = true;
    diffLines.hidden = false;
    renderDiffLines(ops);
    setStatus(diffStatus, formatCount(additions, 'addition') + ' and ' + formatCount(removals, 'removal') + ' found.');
  }

  function initDiff() {
    diffOld.addEventListener('input', updateDiff);
    diffNew.addEventListener('input', updateDiff);
    updateDiff();
  }

  /* ------------------------------------------------------------------ *
   * UUID Generator
   * ------------------------------------------------------------------ */

  var uuidList = $('uuidList');
  var uuidOutput = $('uuidOutput');
  var uuidCount = $('uuidCount');
  var uuidUppercase = $('uuidUppercase');
  var uuidHyphens = $('uuidHyphens');
  var uuidSummary = $('uuidSummary');
  var uuidStatus = $('uuidStatus');
  var uuidGenerated = [];

  function randomUuidV4() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }

    var bytes = new Uint8Array(16);
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      window.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }

    bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
    bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 4122 variant

    var hex = '';
    for (var j = 0; j < bytes.length; j += 1) hex += pad(bytes[j].toString(16), 2);
    return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
  }

  function generateUuids() {
    var count = parseInt(uuidCount.value, 10);
    if (!Number.isFinite(count) || count < 1) count = 1;
    if (count > 100) count = 100;
    uuidCount.value = String(count);

    var upper = uuidUppercase.checked;
    var hyphens = uuidHyphens.checked;

    uuidGenerated = [];
    for (var i = 0; i < count; i += 1) {
      var id = randomUuidV4();
      if (!hyphens) id = id.replace(/-/g, '');
      if (upper) id = id.toUpperCase();
      uuidGenerated.push(id);
    }

    uuidOutput.value = uuidGenerated.join('\n');
    uuidList.textContent = '';

    var fragment = document.createDocumentFragment();
    uuidGenerated.forEach(function (id, index) {
      var item = document.createElement('li');
      item.style.animationDelay = Math.min(index, 10) * 18 + 'ms';

      var code = document.createElement('code');
      code.textContent = id;

      var copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'icon-btn icon-btn-sm';
      copy.setAttribute('data-copy-value', id);
      copy.setAttribute('aria-label', 'Copy UUID ' + (index + 1));
      copy.title = 'Copy';
      copy.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-copy"></use></svg>';

      item.appendChild(code);
      item.appendChild(copy);
      fragment.appendChild(item);
    });
    uuidList.appendChild(fragment);

    uuidSummary.textContent = formatCount(count, 'version 4 UUID');
    setStatus(
      uuidStatus,
      (count === 1 ? 'UUID generated' : count + ' UUIDs generated') + ' · ' +
        (upper ? 'uppercase' : 'lowercase') + ', ' + (hyphens ? 'hyphenated' : 'no hyphens') + '.',
      'ok'
    );
  }

  function initUuid() {
    $('uuidGenerate').addEventListener('click', generateUuids);
    [uuidCount, uuidUppercase, uuidHyphens].forEach(function (control) {
      control.addEventListener('change', generateUuids);
    });
    generateUuids();
  }

  /* ------------------------------------------------------------------ *
   * Timestamp Converter
   * ------------------------------------------------------------------ */

  var tsInput = $('tsInput');
  var tsIso = $('tsIso');
  var tsLocal = $('tsLocal');
  var tsRelative = $('tsRelative');
  var tsStatus = $('tsStatus');
  var dateInput = $('dateInput');
  var dateSeconds = $('dateSeconds');
  var dateMillis = $('dateMillis');
  var dateIso = $('dateIso');
  var dateStatus = $('dateStatus');

  function formatLocal(date) {
    var offset = -date.getTimezoneOffset();
    var sign = offset >= 0 ? '+' : '-';
    var abs = Math.abs(offset);
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' +
      pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds()) +
      ' UTC' + sign + pad(Math.floor(abs / 60)) + ':' + pad(abs % 60);
  }

  function toDateTimeLocalValue(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + 'T' +
      pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds());
  }

  function formatRelative(diffMs) {
    var future = diffMs > 0;
    var abs = Math.abs(diffMs);
    if (abs < 1000) return 'just now';

    var units = [
      { name: 'year', ms: 31557600000 },
      { name: 'month', ms: 2629800000 },
      { name: 'week', ms: 604800000 },
      { name: 'day', ms: 86400000 },
      { name: 'hour', ms: 3600000 },
      { name: 'minute', ms: 60000 },
      { name: 'second', ms: 1000 }
    ];

    for (var i = 0; i < units.length; i += 1) {
      if (abs >= units[i].ms) {
        var amount = Math.floor(abs / units[i].ms);
        var label = units[i].name + (amount === 1 ? '' : 's');
        return future ? 'in ' + amount + ' ' + label : amount + ' ' + label + ' ago';
      }
    }
    return 'just now';
  }

  function parseUnixTimestamp(raw) {
    var trimmed = raw.trim();
    if (!trimmed) return { empty: true };
    if (!/^[+-]?\d+(\.\d+)?$/.test(trimmed)) {
      return { error: 'Enter a Unix timestamp using digits only.' };
    }

    var value = Number(trimmed);
    if (!Number.isFinite(value)) return { error: 'That number is too large to convert.' };

    var isMillis = Math.floor(Math.abs(value)) >= 100000000000; // 11+ digits: treat as milliseconds
    var ms = isMillis ? value : value * 1000;
    var date = new Date(ms);
    if (Number.isNaN(date.getTime())) {
      return { error: 'That timestamp is outside the supported date range.' };
    }
    return { date: date, ms: date.getTime(), unit: isMillis ? 'milliseconds' : 'seconds' };
  }

  function clearTimestampOutputs() {
    tsIso.textContent = '—';
    tsLocal.textContent = '—';
    tsRelative.textContent = '—';
  }

  function updateFromTimestamp() {
    var parsed = parseUnixTimestamp(tsInput.value);
    if (parsed.empty) {
      clearTimestampOutputs();
      setStatus(tsStatus, '');
      return;
    }
    if (parsed.error) {
      clearTimestampOutputs();
      setStatus(tsStatus, parsed.error, 'error');
      return;
    }

    tsIso.textContent = parsed.date.toISOString();
    tsLocal.textContent = formatLocal(parsed.date);
    tsRelative.textContent = formatRelative(parsed.ms - Date.now());
    setStatus(tsStatus, 'Interpreted as Unix ' + parsed.unit + '.', 'ok');
  }

  function clearDateOutputs() {
    dateSeconds.textContent = '—';
    dateMillis.textContent = '—';
    dateIso.textContent = '—';
  }

  function updateFromDateInput() {
    if (!dateInput.value) {
      clearDateOutputs();
      setStatus(dateStatus, '');
      return;
    }

    var date = new Date(dateInput.value);
    if (Number.isNaN(date.getTime())) {
      clearDateOutputs();
      setStatus(dateStatus, 'Enter a valid date and time.', 'error');
      return;
    }

    dateSeconds.textContent = String(Math.floor(date.getTime() / 1000));
    dateMillis.textContent = String(date.getTime());
    dateIso.textContent = date.toISOString();
    setStatus(dateStatus, 'Converted from your local time zone.', 'ok');
  }

  function updateNow() {
    var now = new Date();
    $('nowSeconds').textContent = String(Math.floor(now.getTime() / 1000));
    $('nowMillis').textContent = String(now.getTime());
    $('nowLocal').textContent = formatLocal(now);
  }

  function scheduleNowTick() {
    updateNow();
    var delay = 1000 - (Date.now() % 1000) + 25;
    window.setTimeout(scheduleNowTick, delay);
  }

  function initTimestamp() {
    try {
      var zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (zone) $('nowZone').textContent = 'Local time · ' + zone;
    } catch (e) {}

    tsInput.addEventListener('input', updateFromTimestamp);
    dateInput.addEventListener('input', updateFromDateInput);
    dateInput.addEventListener('change', updateFromDateInput);

    $('tsNow').addEventListener('click', function () {
      tsInput.value = String(Math.floor(Date.now() / 1000));
      updateFromTimestamp();
    });

    $('dateNow').addEventListener('click', function () {
      dateInput.value = toDateTimeLocalValue(new Date());
      updateFromDateInput();
    });

    // Start with useful, live values in both directions.
    tsInput.value = String(Math.floor(Date.now() / 1000));
    dateInput.value = toDateTimeLocalValue(new Date());
    updateFromTimestamp();
    updateFromDateInput();
    scheduleNowTick();
  }

  /* ------------------------------------------------------------------ *
   * Color Converter
   * ------------------------------------------------------------------ */

  var colorInput = $('colorInput');
  var colorPicker = $('colorPicker');
  var colorPreview = $('colorPreview');
  var colorHex = $('colorHex');
  var colorRgb = $('colorRgb');
  var colorHsl = $('colorHsl');
  var colorHsv = $('colorHsv');
  var colorStatus = $('colorStatus');
  var colorSwatches = [$('swatchHex'), $('swatchRgb'), $('swatchHsl'), $('swatchHsv')];

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function normalizeColor(color) {
    return {
      r: Math.round(clamp(color.r, 0, 255)),
      g: Math.round(clamp(color.g, 0, 255)),
      b: Math.round(clamp(color.b, 0, 255)),
      a: Math.round(clamp(color.a, 0, 1) * 1000) / 1000
    };
  }

  function parseAlpha(part) {
    if (part.charAt(part.length - 1) === '%') {
      if (!/^[+-]?(?:\d+\.?\d*|\.\d+)%$/.test(part)) return null;
      return clamp(parseFloat(part) / 100, 0, 1);
    }
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(part)) return null;
    return clamp(parseFloat(part), 0, 1);
  }

  function parseRgbChannel(part) {
    if (part.charAt(part.length - 1) === '%') {
      if (!/^[+-]?(?:\d+\.?\d*|\.\d+)%$/.test(part)) return null;
      return clamp(parseFloat(part) * 2.55, 0, 255);
    }
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(part)) return null;
    return clamp(parseFloat(part), 0, 255);
  }

  function parsePercentage(part) {
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)%$/.test(part)) return null;
    return clamp(parseFloat(part), 0, 100);
  }

  function hslToRgb(hue, saturation, lightness) {
    var h = ((hue % 360) + 360) % 360;
    var s = clamp(saturation, 0, 100) / 100;
    var l = clamp(lightness, 0, 100) / 100;
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs((h / 60) % 2 - 1));
    var m = l - c / 2;
    var r = 0, g = 0, b = 0;

    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }

    return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
  }

  function rgbToHue(r, g, b, max, delta) {
    var h;
    if (delta === 0) return 0;
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h *= 60;
    return (h + 360) % 360;
  }

  function parseColor(input) {
    var text = String(input || '').trim();
    if (!text) return null;
    var match;

    // HEX: #RGB, #RGBA, #RRGGBB, #RRGGBBAA (the leading # is optional)
    match = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(text);
    if (match) {
      var hex = match[1].toLowerCase();
      if (hex.length === 3 || hex.length === 4) {
        hex = hex.split('').map(function (ch) { return ch + ch; }).join('');
      }
      var alpha = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      return normalizeColor({
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
        a: alpha
      });
    }

    // RGB / RGBA, comma or space separated, optional slash alpha
    match = /^rgba?\(([^)]+)\)$/i.exec(text);
    if (match) {
      var rgbParts = match[1].split(/[\s,\/]+/).filter(Boolean);
      if (rgbParts.length !== 3 && rgbParts.length !== 4) return null;
      var r = parseRgbChannel(rgbParts[0]);
      var g = parseRgbChannel(rgbParts[1]);
      var b = parseRgbChannel(rgbParts[2]);
      var a = rgbParts.length === 4 ? parseAlpha(rgbParts[3]) : 1;
      if (r === null || g === null || b === null || a === null) return null;
      return normalizeColor({ r: r, g: g, b: b, a: a });
    }

    // HSL / HSLA
    match = /^hsla?\(([^)]+)\)$/i.exec(text);
    if (match) {
      var hslParts = match[1].split(/[\s,\/]+/).filter(Boolean);
      if (hslParts.length !== 3 && hslParts.length !== 4) return null;

      var hueMatch = /^([+-]?(?:\d+\.?\d*|\.\d+))(deg|rad|grad|turn)?$/i.exec(hslParts[0]);
      if (!hueMatch) return null;
      var hue = parseFloat(hueMatch[1]);
      var hueUnit = (hueMatch[2] || 'deg').toLowerCase();
      if (hueUnit === 'rad') hue = hue * 180 / Math.PI;
      else if (hueUnit === 'grad') hue = hue * 0.9;
      else if (hueUnit === 'turn') hue = hue * 360;

      var sat = parsePercentage(hslParts[1]);
      var light = parsePercentage(hslParts[2]);
      var hslAlpha = hslParts.length === 4 ? parseAlpha(hslParts[3]) : 1;
      if (sat === null || light === null || hslAlpha === null) return null;

      var converted = hslToRgb(hue, sat, light);
      return normalizeColor({ r: converted.r, g: converted.g, b: converted.b, a: hslAlpha });
    }

    return null;
  }

  function colorHexString(color, includeAlpha) {
    var base = [color.r, color.g, color.b].map(function (value) {
      return pad(value.toString(16), 2);
    }).join('').toUpperCase();
    if (!includeAlpha) return '#' + base;
    return '#' + base + pad(Math.round(color.a * 255).toString(16), 2).toUpperCase();
  }

  function formatAlpha(alpha) {
    return String(Math.round(alpha * 1000) / 1000);
  }

  function colorRgbString(color) {
    if (color.a < 1) {
      return 'rgba(' + color.r + ', ' + color.g + ', ' + color.b + ', ' + formatAlpha(color.a) + ')';
    }
    return 'rgb(' + color.r + ', ' + color.g + ', ' + color.b + ')';
  }

  function colorHslString(color) {
    var r = color.r / 255, g = color.g / 255, b = color.b / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var delta = max - min;
    var l = (max + min) / 2;
    var s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
    var h = rgbToHue(r, g, b, max, delta);
    var prefix = color.a < 1 ? 'hsla' : 'hsl';
    var values = Math.round(h) + ', ' + Math.round(s * 100) + '%, ' + Math.round(l * 100) + '%';
    if (color.a < 1) values += ', ' + formatAlpha(color.a);
    return prefix + '(' + values + ')';
  }

  function colorHsvString(color) {
    var r = color.r / 255, g = color.g / 255, b = color.b / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var delta = max - min;
    var h = rgbToHue(r, g, b, max, delta);
    var s = max === 0 ? 0 : delta / max;
    return 'hsv(' + Math.round(h) + ', ' + Math.round(s * 100) + '%, ' + Math.round(max * 100) + '%)';
  }

  function paintColor(color, source) {
    var hex = colorHexString(color, color.a < 1);
    var rgb = colorRgbString(color);
    var hsl = colorHslString(color);
    var hsv = colorHsvString(color);
    var preview = 'rgba(' + color.r + ', ' + color.g + ', ' + color.b + ', ' + color.a + ')';

    colorHex.textContent = hex;
    colorRgb.textContent = rgb;
    colorHsl.textContent = hsl;
    colorHsv.textContent = hsv;
    colorPreview.style.setProperty('--preview-color', preview);
    colorSwatches.forEach(function (swatch) {
      swatch.style.setProperty('--swatch-color', preview);
    });
    colorPicker.value = colorHexString({ r: color.r, g: color.g, b: color.b, a: 1 }, false).toLowerCase();

    if (source !== 'input') colorInput.value = hex;
    if (source === 'init') {
      setStatus(colorStatus, 'Pick a color or type a value to convert.');
      return;
    }
    setStatus(
      colorStatus,
      color.a < 1 ? 'Converted · alpha channel preserved.' : 'Converted. Use the copy button beside any value.',
      'ok'
    );
  }

  function onColorTextInput() {
    var raw = colorInput.value;
    if (!raw.trim()) {
      setStatus(colorStatus, 'Enter a HEX, RGB, or HSL color.', 'error');
      return;
    }
    var parsed = parseColor(raw);
    if (!parsed) {
      setStatus(colorStatus, 'Not a recognized color. Try #6366F1, rgb(99 102 241), or hsl(239 84% 67%).', 'error');
      return;
    }
    paintColor(parsed, 'input');
  }

  function initColor() {
    colorInput.addEventListener('input', onColorTextInput);

    colorInput.addEventListener('blur', function () {
      var parsed = parseColor(colorInput.value);
      if (parsed) {
        colorInput.value = colorHexString(parsed, parsed.a < 1);
        paintColor(parsed, 'blur');
      }
    });

    function onPickerColor() {
      var parsed = parseColor(colorPicker.value);
      if (parsed) paintColor(parsed, 'picker');
    }
    colorPicker.addEventListener('input', onPickerColor);
    colorPicker.addEventListener('change', onPickerColor);

    var initial = parseColor(colorInput.value) || parseColor('#6366F1');
    paintColor(initial, 'init');
  }

  /* ------------------------------------------------------------------ *
   * Shared textarea behavior + boot
   * ------------------------------------------------------------------ */

  // Tab inserts two spaces in editable code areas instead of leaving the field.
  $$('.code-area').forEach(function (area) {
    if (area.readOnly) return;
    area.addEventListener('keydown', function (event) {
      if (event.key !== 'Tab' || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return;
      event.preventDefault();
      var start = area.selectionStart;
      var end = area.selectionEnd;
      area.setRangeText('  ', start, end, 'end');
      area.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });

  initTheme();
  initNavigation();
  initJson();
  initBase64();
  initJwt();
  initUrl();
  initHash();
  initDiff();
  initUuid();
  initTimestamp();
  initColor();
})();
