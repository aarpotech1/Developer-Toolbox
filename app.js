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
   * Pinned tools
   * ------------------------------------------------------------------ */

  var PIN_KEY = 'devtoolbox-pins';
  var pinnedTools = [];
  var pinStorageOk = true;

  function pinRead() {
    try {
      if (!window.localStorage) throw new Error('no storage');
      var raw = window.localStorage.getItem(PIN_KEY);
      if (!raw) return [];
      var list = JSON.parse(raw);
      if (!Array.isArray(list)) return [];
      // Keep the user's order, drop anything that is not a known tool or repeats.
      var seen = {};
      return list.filter(function (id) {
        if (typeof id !== 'string' || !TOOLS[id] || seen[id]) return false;
        seen[id] = true;
        return true;
      });
    } catch (e) {
      pinStorageOk = false;
      return [];
    }
  }

  function pinWrite() {
    if (!pinStorageOk) return false;
    try {
      window.localStorage.setItem(PIN_KEY, JSON.stringify(pinnedTools));
      return true;
    } catch (e) {
      pinStorageOk = false;
      return false;
    }
  }

  function pinHas(tool) {
    return pinnedTools.indexOf(tool) !== -1;
  }

  function pinToggle(tool) {
    if (!TOOLS[tool]) return false;
    var at = pinnedTools.indexOf(tool);
    if (at === -1) pinnedTools.push(tool);
    else pinnedTools.splice(at, 1);
    pinWrite();
    pinRender();
    return at === -1;
  }

  function pinRender() {
    // Sidebar: a Pinned section above the Tools list, built from copies of the nav links.
    var nav = document.querySelector('.tool-nav');
    if (nav) {
      var section = nav.querySelector('.pinned-section');
      if (pinnedTools.length) {
        if (!section) {
          section = document.createElement('div');
          section.className = 'pinned-section';
          var label = document.createElement('span');
          label.className = 'nav-label';
          label.textContent = 'Pinned';
          section.appendChild(label);
          var list = document.createElement('div');
          list.className = 'pinned-list';
          section.appendChild(list);
          nav.insertBefore(section, nav.firstChild);
        } else {
          section.hidden = false;
        }
        var holder = section.querySelector('.pinned-list');
        holder.textContent = '';
        pinnedTools.forEach(function (id) {
          var source = document.querySelector('.tool-nav .nav-item[data-tool="' + id + '"]');
          if (!source) return;
          var link = source.cloneNode(true);
          link.className = 'nav-item is-pinned';
          link.setAttribute('data-tool', id);
          if (id === currentTool) link.setAttribute('aria-current', 'page');
          else link.removeAttribute('aria-current');
          holder.appendChild(link);
        });
        section.hidden = false;
      } else if (section) {
        nav.removeChild(section);
      }
    }

    // Every nav link, in the pinned section and the full list alike, follows the pin state.
    $$('.tool-nav .nav-item').forEach(function (item) {
      item.classList.toggle('is-pinned', pinHas(item.getAttribute('data-tool')));
    });
    $$('[data-pin-tool]').forEach(function (button) {
      var id = button.getAttribute('data-pin-tool');
      var on = pinHas(id);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      button.setAttribute('aria-label', on ? 'Unpin from top' : 'Pin to top');
      button.title = on ? 'Unpin from top' : 'Pin to top';
      button.classList.toggle('is-pinned', on);
    });
    if (paletteModal && !paletteModal.hidden) palettePaint();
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
    regex: {
      title: 'Regex Tester',
      description: 'Test regular expressions live with highlighted matches, capture groups, and flag toggles.'
    },
    markdown: {
      title: 'Markdown Previewer',
      description: 'Write Markdown and see a live, safely rendered preview. Raw HTML is escaped and shown as text.'
    },
    base: {
      title: 'Number Base Converter',
      description: 'Convert whole numbers between binary, octal, decimal, and hexadecimal, with exact BigInt precision.'
    },
    lines: {
      title: 'Line Sorter & Deduplicator',
      description: 'Sort, deduplicate, trim, filter, and reverse lines of text live in your browser.'
    },
    yaml: {
      title: 'JSON to YAML',
      description: 'Turn JSON into clean, correctly quoted YAML live, covering nested objects, lists, numbers, booleans, and empty values.'
    },
    chmod: {
      title: 'Chmod Calculator',
      description: 'Toggle Unix permission bits or type an octal value to see the symbolic form and a chmod command.'
    },
    ai: {
      title: 'AI Helper',
      description: 'Explain code, fix an error, or write a test with NVIDIA’s hosted NIM chat-completions API.'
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
    },
    cron: {
      title: 'Cron Explainer',
      description: 'Translate a five-field cron expression into plain English and see its next run times in your local time zone.'
    },
    finder: {
      title: 'NVIDIA Skill Finder',
      description: 'Find the NVIDIA skill that fits an NVIDIA task. Reads the Roger 2.0 Library first, checks the live GitHub catalog, and labels every result by where it came from.'
    }
  };

  var pageTitle = $('pageTitle');
  var pageDescription = $('pageDescription');
  var navItems = $$('.nav-item');
  var panels = $$('.tool-panel');
  var currentTool = 'json';
  var pendingShareHash = null;

  function showTool(tool, updateHash) {
    if (!TOOLS[tool]) tool = 'json';
    currentTool = tool;

    $$('.tool-nav .nav-item').forEach(function (item) {
      if (item.getAttribute('data-tool') === tool) {
        item.setAttribute('aria-current', 'page');
      } else {
        item.removeAttribute('aria-current');
      }
      item.classList.toggle('is-pinned', pinHas(item.getAttribute('data-tool')));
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

    recentActivate(tool);
  }

  function initNavigation() {
    var skipLink = $('skipLink');
    if (skipLink) {
      skipLink.addEventListener('click', function () {
        $('main').focus();
      });
    }

    // A shared link is "#<tool>&s=<payload>": open the tool it names, then fill in what it carried.
    // The hash is read before showTool replaces it with the plain tool name.
    var initialHash = location.hash;
    var initialPart = shareToolFromHash(initialHash);
    pendingShareHash = initialPart.payload ? initialHash : null;
    showTool(TOOLS[initialPart.tool] ? initialPart.tool : 'json', !TOOLS[initialPart.tool]);

    window.addEventListener('hashchange', function () {
      var part = shareToolFromHash(location.hash);
      showTool(TOOLS[part.tool] ? part.tool : 'json', !TOOLS[part.tool]);
      if (part.payload) shareApplyFromHash(location.hash);
    });
  }

  /* ------------------------------------------------------------------ *
   * Tool search command palette
   * ------------------------------------------------------------------ */

  // Tool name and description indexed for search, plus the icon used in the sidebar.
  var PALETTE_INDEX = Object.keys(TOOLS).map(function (id) {
    var navItem = document.querySelector('.nav-item[data-tool="' + id + '"]');
    var iconUse = navItem ? navItem.querySelector('use') : null;
    return {
      id: id,
      title: TOOLS[id].title,
      description: TOOLS[id].description,
      icon: iconUse ? iconUse.getAttribute('href') : '#i-search'
    };
  });

  var paletteModal = $('paletteModal');
  var paletteDialog = paletteModal ? paletteModal.querySelector('.palette') : null;
  var paletteOpen = $('paletteOpen');
  var paletteInput = $('paletteInput');
  var paletteList = $('paletteList');
  var paletteEmpty = $('paletteEmpty');
  var paletteLastFocus = null;
  var paletteMatches = [];
  var paletteActive = 0;

  // Letters of `word` found in order inside `text`, as a list of indices, or null when they do not appear.
  // A start-of-word hit, a letter right after the previous hit, and the start of the text score highest.
  // Where a letter can go in several places, the place that scores best is chosen.
  function paletteSubsequence(word, text) {
    var length = text.length;

    // For each query letter, every index it could sit at (capped, so long text stays fast).
    var options = [];
    for (var w = 0; w < word.length; w++) {
      var places = [];
      var from = 0;
      while (from < length && places.length < 40) {
        var at = text.indexOf(word.charAt(w), from);
        if (at === -1) break;
        places.push(at);
        from = at + 1;
      }
      if (!places.length) return null;
      options.push(places);
    }

    // best[i][j]: the best score for the first i + 1 letters, with the last of them at options[i][j].
    var best = [];
    best.push(options[0].map(function (place) { return paletteLetterScore(text, place, -1); }));
    for (var i = 1; i < options.length; i++) {
      var row = [];
      for (var k = 0; k < options[i].length; k++) {
        var place = options[i][k];
        var top = -Infinity;
        for (var p = 0; p < options[i - 1].length; p++) {
          var prevPlace = options[i - 1][p];
          if (prevPlace >= place) break;
          var candidate = best[i - 1][p] + paletteLetterScore(text, place, prevPlace) - (place - prevPlace - 1) * 0.8;
          if (candidate > top) top = candidate;
        }
        row.push(top);
      }
      best.push(row);
    }

    var last = best[best.length - 1];
    var chosen = 0;
    for (var t = 1; t < last.length; t++) if (last[t] > last[chosen]) chosen = t;
    if (!isFinite(last[chosen])) return null;

    // Walk back through the table to recover the places that gave the score.
    var indices = [];
    var column = chosen;
    for (var b = options.length - 1; b >= 0; b--) {
      indices.unshift(options[b][column]);
      if (b === 0) break;
      var want = best[b][column];
      for (var q = 0; q < options[b - 1].length; q++) {
        var prevAt = options[b - 1][q];
        if (prevAt >= options[b][column]) break;
        var total = best[b - 1][q] + paletteLetterScore(text, options[b][column], prevAt) - (options[b][column] - prevAt - 1) * 0.8;
        if (Math.abs(total - want) < 0.001) {
          column = q;
          break;
        }
      }
    }
    return { indices: indices, score: last[chosen] };
  }

  function paletteLetterScore(text, at, prevAt) {
    var prev = at > 0 ? text.charAt(at - 1) : '';
    var boundary = at === 0 || /[^a-z0-9]/.test(prev);
    var score = 1;
    if (boundary) score += 6;
    if (at === 0) score += 4;
    if (prevAt === at - 1) score += 2;
    return score;
  }

  function paletteRange(from, to) {
    var out = [];
    for (var i = from; i < to; i++) out.push(i);
    return out;
  }

  // How well one query term matches a tool: exact hits beat in-order letters, name beats description.
  // `field` says which text the indices point into.
  function paletteMatchTerm(term, tool) {
    var title = tool.title.toLowerCase();
    var desc = tool.description.toLowerCase();

    var at = title.indexOf(term);
    if (at !== -1) return { field: 'title', indices: paletteRange(at, at + term.length), score: (at === 0 ? 120 : 90) - at * 0.2 };
    at = desc.indexOf(term);
    if (at !== -1) return { field: 'desc', indices: paletteRange(at, at + term.length), score: (at === 0 ? 50 : 40) - at * 0.2 };

    var sub = paletteSubsequence(term, title);
    if (sub) return { field: 'title', indices: sub.indices, score: sub.score + 20 };
    sub = paletteSubsequence(term, desc);
    if (sub) return { field: 'desc', indices: sub.indices, score: sub.score };

    return null;
  }

  function paletteFilter(query) {
    var words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) {
      return PALETTE_INDEX.map(function (tool) {
        return { tool: tool, titleIndices: [], descIndices: [] };
      });
    }

    var results = [];
    PALETTE_INDEX.forEach(function (tool) {
      var score = 0;
      var titleHits = {};
      var descHits = {};

      for (var w = 0; w < words.length; w++) {
        var hit = paletteMatchTerm(words[w], tool);
        if (!hit) return;
        score += hit.score;
        var target = hit.field === 'title' ? titleHits : descHits;
        hit.indices.forEach(function (index) { target[index] = true; });
      }

      results.push({
        tool: tool,
        score: score,
        titleIndices: Object.keys(titleHits).map(Number).sort(function (a, b) { return a - b; }),
        descIndices: Object.keys(descHits).map(Number).sort(function (a, b) { return a - b; })
      });
    });

    results.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.tool.title.localeCompare(b.tool.title);
    });
    // Pinned tools sit above everything else, in the order they were pinned. A pinned tool that
    // matched only weakly still comes first: the pin is the user's own ordering.
    var pinned = results.filter(function (match) { return pinHas(match.tool.id); });
    var rest = results.filter(function (match) { return !pinHas(match.tool.id); });
    pinned.sort(function (a, b) {
      return pinnedTools.indexOf(a.tool.id) - pinnedTools.indexOf(b.tool.id);
    });
    return pinned.concat(rest);
  }

  // Builds a span's text with every character at one of `indices` wrapped in a <mark>.
  function paletteHighlight(element, text, indices) {
    element.textContent = '';
    if (!indices.length) {
      element.textContent = text;
      return;
    }
    var marks = {};
    indices.forEach(function (index) { marks[index] = true; });
    var run = '';
    var runMarked = false;
    for (var i = 0; i <= text.length; i++) {
      var marked = i < text.length && !!marks[i];
      if (i === text.length || marked !== runMarked) {
        if (run) {
          if (runMarked) {
            var mark = document.createElement('mark');
            mark.className = 'palette-hl';
            mark.textContent = run;
            element.appendChild(mark);
          } else {
            element.appendChild(document.createTextNode(run));
          }
        }
        run = '';
        runMarked = marked;
      }
      if (i < text.length) run += text.charAt(i);
    }
  }

  function palettePaint() {
    paletteList.textContent = '';
    paletteEmpty.hidden = paletteMatches.length > 0;
    if (paletteActive >= paletteMatches.length) paletteActive = Math.max(0, paletteMatches.length - 1);

    var sawUnpinned = false;
    paletteMatches.forEach(function (match, index) {
      var tool = match.tool;
      var pinned = pinHas(tool.id);

      if (!pinned && !sawUnpinned && index > 0) {
        var head = document.createElement('li');
        head.className = 'palette-section';
        head.setAttribute('role', 'presentation');
        head.textContent = 'All tools';
        paletteList.appendChild(head);
      }
      if (!pinned) sawUnpinned = true;

      var item = document.createElement('li');
      item.className = 'palette-option';
      item.setAttribute('role', 'option');
      item.setAttribute('id', 'palette-option-' + tool.id);
      item.setAttribute('aria-selected', index === paletteActive ? 'true' : 'false');

      var icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('class', 'icon');
      icon.setAttribute('aria-hidden', 'true');
      var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', tool.icon);
      icon.appendChild(use);
      item.appendChild(icon);

      var copy = document.createElement('span');
      copy.className = 'palette-option-copy';
      var title = document.createElement('span');
      title.className = 'palette-option-title';
      paletteHighlight(title, tool.title, match.titleIndices);
      copy.appendChild(title);
      var desc = document.createElement('span');
      desc.className = 'palette-option-desc';
      paletteHighlight(desc, tool.description, match.descIndices);
      copy.appendChild(desc);
      item.appendChild(copy);

      var pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'palette-pin' + (pinned ? ' is-pinned' : '');
      pin.setAttribute('data-pin-tool', tool.id);
      pin.setAttribute('aria-pressed', pinned ? 'true' : 'false');
      pin.setAttribute('aria-label', pinned ? 'Unpin ' + tool.title : 'Pin ' + tool.title);
      pin.title = pinned ? 'Unpin from top' : 'Pin to top';
      pin.innerHTML = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M12 17v5"/><path d="M8 3h8l-1.2 6.2 2.7 2.8H6.5l2.7-2.8L8 3Z"/></svg>';
      pin.addEventListener('click', function (event) {
        event.stopPropagation();
        var nowPinned = pinToggle(tool.id);
        showToast(nowPinned ? 'Pinned to top' : 'Unpinned');
        paletteUpdate();
        paletteInput.focus();
      });
      item.appendChild(pin);

      item.addEventListener('mousemove', function () {
        if (paletteActive === index) return;
        paletteActive = index;
        paletteMark();
      });
      item.addEventListener('click', function () {
        paletteChoose(index);
      });
      paletteList.appendChild(item);
    });

    paletteMark();
  }

  function paletteMark() {
    var options = paletteList.children;
    for (var i = 0; i < options.length; i++) {
      options[i].setAttribute('aria-selected', i === paletteActive ? 'true' : 'false');
    }
    if (options[paletteActive] && options[paletteActive].scrollIntoView) {
      options[paletteActive].scrollIntoView({ block: 'nearest' });
    }
    paletteInput.setAttribute('aria-activedescendant', paletteMatches[paletteActive] ? 'palette-option-' + paletteMatches[paletteActive].tool.id : '');
  }

  function paletteUpdate() {
    paletteMatches = paletteFilter(paletteInput.value);
    paletteActive = 0;
    palettePaint();
  }

  function paletteChoose(index) {
    var match = paletteMatches[index];
    if (!match) return;
    var tool = match.tool;
    paletteClose();
    showTool(tool.id, true);
    var panel = $('panel-' + tool.id);
    var focusTarget = panel ? panel.querySelector('textarea:not([readonly]), input:not([type="hidden"]):not([readonly]), select') : null;
    if (focusTarget && focusTarget.focus) focusTarget.focus();
  }

  function paletteLaunch() {
    if (!paletteModal || !paletteModal.hidden) return;
    if (document.querySelector('.shortcuts-backdrop:not([hidden])')) return;
    paletteLastFocus = document.activeElement && document.activeElement.focus ? document.activeElement : null;
    paletteInput.value = '';
    paletteUpdate();
    paletteModal.hidden = false;
    document.body.classList.add('has-modal');
    paletteInput.focus();
  }

  function paletteClose() {
    if (!paletteModal || paletteModal.hidden) return;
    paletteModal.hidden = true;
    if (!document.querySelector('.shortcuts-backdrop:not([hidden])')) {
      document.body.classList.remove('has-modal');
    }
    var target = paletteLastFocus && document.contains(paletteLastFocus) ? paletteLastFocus : paletteOpen;
    paletteLastFocus = null;
    if (target && target.focus) target.focus();
  }

  function pinAddPanelButtons() {
    panels.forEach(function (panel) {
      var id = panel.getAttribute('data-panel');
      if (!TOOLS[id] || panel.querySelector('[data-pin-tool]')) return;
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip-btn pin-btn';
      button.setAttribute('data-pin-tool', id);
      button.innerHTML = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M12 17v5"/><path d="M8 3h8l-1.2 6.2 2.7 2.8H6.5l2.7-2.8L8 3Z"/></svg><span>Pin</span>';
      button.addEventListener('click', function () {
        var nowPinned = pinToggle(id);
        button.querySelector('span').textContent = nowPinned ? 'Pinned' : 'Pin';
        showToast(nowPinned ? 'Pinned to top' : 'Unpinned');
      });

      var header = panel.querySelector('.toolbar') || panel.querySelector('.card');
      if (header) header.insertBefore(button, header.firstChild);
    });
  }

  function initPins() {
    pinnedTools = pinRead();
    pinAddPanelButtons();
    pinRender();
  }

  function initPalette() {
    if (!paletteModal || !paletteDialog) return;
    paletteOpen.addEventListener('click', paletteLaunch);
    paletteModal.addEventListener('mousedown', function (event) {
      if (event.target === paletteModal) paletteClose();
    });
    paletteInput.addEventListener('input', paletteUpdate);

    paletteInput.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowDown' || event.key === 'Down') {
        if (!paletteMatches.length) return;
        event.preventDefault();
        paletteActive = (paletteActive + 1) % paletteMatches.length;
        paletteMark();
      } else if (event.key === 'ArrowUp' || event.key === 'Up') {
        if (!paletteMatches.length) return;
        event.preventDefault();
        paletteActive = (paletteActive - 1 + paletteMatches.length) % paletteMatches.length;
        paletteMark();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        paletteChoose(paletteActive);
      } else if (event.key === 'Escape' || event.key === 'Esc') {
        event.preventDefault();
        paletteClose();
      } else if (event.key === 'Tab') {
        event.preventDefault();
      }
    });

    document.addEventListener('keydown', function (event) {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && (event.key === 'k' || event.key === 'K')) {
        event.preventDefault();
        if (paletteModal.hidden) paletteLaunch();
        else paletteClose();
      } else if ((event.key === 'Escape' || event.key === 'Esc') && !paletteModal.hidden) {
        event.preventDefault();
        paletteClose();
      }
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
    // Browsers word it differently: "position 12", "line 1 column 5", or neither (Safari).
    var match = /position (\d+)/i.exec(message);
    if (!match) match = /line (\d+) column (\d+)/i.exec(message);
    if (!match) return 'Invalid JSON: ' + message;

    var line;
    var column;
    if (match.length > 2) {
      line = Number(match[1]);
      column = Number(match[2]);
    } else {
      var position = Math.min(Number(match[1]), source.length);
      var before = source.slice(0, position);
      var lines = before.split(/\r\n|\r|\n/);
      line = lines.length;
      column = lines[lines.length - 1].length + 1;
    }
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
   * Regex Tester
   * ------------------------------------------------------------------ */

  var regexPattern = $('regexPattern');
  var regexText = $('regexText');
  var regexTextMeta = $('regexTextMeta');
  var regexFlagEcho = $('regexFlagEcho');
  var regexFlagInputs = $$('[data-regex-flag]');
  var regexStatus = $('regexStatus');
  var regexPreview = $('regexPreview');
  var regexMatchList = $('regexMatchList');
  var regexMatchCount = $('regexMatchCount');
  var regexEmpty = $('regexEmpty');
  var regexEmptyIcon = $('regexEmptyIcon');
  var regexEmptyTitle = $('regexEmptyTitle');
  var regexEmptyText = $('regexEmptyText');
  var regexMore = $('regexMore');
  var regexSampleButtons = $$('[data-regex-sample]');
  var REGEX_MATCH_LIMIT = 2000;

  var REGEX_SAMPLES = {
    emails: {
      pattern: '[\\w.+-]+@[\\w-]+\\.[\\w.-]+',
      flags: 'gi',
      text: 'Contact ada@example.com or grace@dev.io for help.\nNot an email: hello@ or @example.com'
    },
    dates: {
      pattern: '\\b(\\d{4})-(\\d{2})-(\\d{2})\\b',
      flags: 'g',
      text: 'Release 2025-01-15\nPatch 2025-02-03\nDraft due 2025-12-31'
    },
    hashtags: {
      pattern: '#([A-Za-z][A-Za-z0-9_]*)',
      flags: 'g',
      text: 'Launch notes #devtools #regex\nIgnore #123 and # with no name.'
    },
    logLevels: {
      pattern: '^(INFO|WARN|ERROR)\\b',
      flags: 'gm',
      text: 'INFO server started\nWARN cache miss\nERROR request failed\nINFO ready'
    }
  };

  function currentRegexFlags() {
    return regexFlagInputs
      .filter(function (input) { return input.checked; })
      .map(function (input) { return input.getAttribute('data-regex-flag'); })
      .join('');
  }

  function advanceRegexIndex(text, index, unicode) {
    if (!unicode) return index + 1;
    if (index + 1 >= text.length) return index + 1;
    var first = text.charCodeAt(index);
    if (first >= 0xD800 && first <= 0xDBFF) {
      var second = text.charCodeAt(index + 1);
      if (second >= 0xDC00 && second <= 0xDFFF) return index + 2;
    }
    return index + 1;
  }

  function describeRegexError(error) {
    var message = error && error.message ? error.message : String(error);
    var cleaned = message.replace(/^Invalid regular expression:\s*\/[\s\S]*\/[a-z]*:\s*/i, '');
    if (cleaned === message) {
      cleaned = message.replace(/^Invalid regular expression:\s*/i, '');
    }
    cleaned = cleaned.replace(/\s+/g, ' ').trim();
    return 'Invalid pattern: ' + (cleaned || 'the regular expression could not be compiled.');
  }

  function setRegexEmptyState(iconId, title, text, isError) {
    var use = regexEmptyIcon.querySelector('use');
    if (use) use.setAttribute('href', '#' + iconId);
    regexEmptyTitle.textContent = title;
    regexEmptyText.textContent = text;
    regexEmpty.classList.toggle('is-error', isError);
  }

  function resetRegexMatches(iconId, title, text, isError) {
    regexMatchList.hidden = true;
    regexMatchList.textContent = '';
    regexMore.hidden = true;
    regexMore.textContent = '';
    regexEmpty.hidden = false;
    setRegexEmptyState(iconId, title, text, isError);
    regexMatchCount.textContent = '0 matches';
  }

  function buildRegexPreview(text, matches) {
    regexPreview.textContent = '';

    if (text === '') {
      var placeholder = document.createElement('span');
      placeholder.className = 'regex-preview-placeholder';
      placeholder.textContent = 'Test text will appear here, with matches highlighted.';
      regexPreview.appendChild(placeholder);
      return;
    }

    var fragment = document.createDocumentFragment();
    var cursor = 0;

    matches.forEach(function (match) {
      var start = match.index;
      var end = start + match.text.length;

      if (start > cursor) {
        fragment.appendChild(document.createTextNode(text.slice(cursor, start)));
      }

      if (match.text.length === 0) {
        var zero = document.createElement('mark');
        zero.className = 'regex-hit regex-hit-zero';
        zero.setAttribute('aria-label', 'Empty match');
        zero.title = 'Empty match';
        fragment.appendChild(zero);
      } else {
        var mark = document.createElement('mark');
        mark.className = 'regex-hit';
        mark.textContent = text.slice(start, end);
        fragment.appendChild(mark);
      }

      if (end > cursor) cursor = end;
    });

    if (cursor < text.length) {
      fragment.appendChild(document.createTextNode(text.slice(cursor)));
    }

    regexPreview.appendChild(fragment);
  }

  function renderRegexMatches(matches) {
    regexMatchList.textContent = '';
    var fragment = document.createDocumentFragment();

    matches.forEach(function (match, index) {
      var card = document.createElement('div');
      card.className = 'regex-match';

      var head = document.createElement('div');
      head.className = 'regex-match-head';

      var number = document.createElement('span');
      number.className = 'regex-match-no';
      number.textContent = '#' + (index + 1);

      var position = document.createElement('span');
      position.className = 'regex-match-index';
      position.textContent = 'index ' + match.index;

      head.appendChild(number);
      head.appendChild(position);

      var matchedText = document.createElement('code');
      matchedText.className = 'regex-match-text';
      if (match.text === '') {
        matchedText.classList.add('is-empty');
        matchedText.textContent = '(empty match)';
      } else {
        matchedText.textContent = match.text;
      }

      card.appendChild(head);
      card.appendChild(matchedText);

      if (match.groups.length > 0) {
        var groups = document.createElement('div');
        groups.className = 'regex-groups';

        match.groups.forEach(function (value, groupIndex) {
          var row = document.createElement('div');
          row.className = 'regex-group';

          var label = document.createElement('span');
          label.className = 'regex-group-no';
          label.textContent = 'Group ' + (groupIndex + 1);

          var groupValue = document.createElement('code');
          groupValue.className = 'regex-group-value';
          if (value === undefined) {
            groupValue.classList.add('is-empty');
            groupValue.textContent = 'undefined';
          } else if (value === '') {
            groupValue.classList.add('is-empty');
            groupValue.textContent = '(empty)';
          } else {
            groupValue.textContent = value;
          }

          row.appendChild(label);
          row.appendChild(groupValue);
          groups.appendChild(row);
        });

        card.appendChild(groups);
      }

      fragment.appendChild(card);
    });

    regexMatchList.appendChild(fragment);
  }

  function runRegex() {
    var pattern = regexPattern.value;
    var flags = currentRegexFlags();
    var text = regexText.value;

    regexFlagEcho.textContent = '/' + flags;
    regexTextMeta.textContent = formatCount(countChars(text), 'character');

    if (pattern === '') {
      buildRegexPreview(text, []);
      resetRegexMatches('#i-search', 'No matches yet', 'Enter a pattern and some test text to see matches here.', false);
      setStatus(regexStatus, 'Enter a pattern to start testing.');
      return;
    }

    var regex;
    try {
      regex = new RegExp(pattern, flags);
    } catch (error) {
      buildRegexPreview(text, []);
      resetRegexMatches('#i-circle-alert', 'Pattern error', 'Fix the pattern above to see matches.', true);
      setStatus(regexStatus, describeRegexError(error), 'error');
      return;
    }

    if (text === '') {
      buildRegexPreview('', []);
      resetRegexMatches('#i-search', 'Add test text to run this pattern', 'Type or paste some text above to see matches highlighted.', false);
      setStatus(regexStatus, 'Pattern is valid — add test text to see matches.');
      return;
    }

    var matches = [];
    var truncated = false;

    try {
      if (flags.indexOf('g') !== -1) {
        var match;
        while ((match = regex.exec(text)) !== null) {
          if (matches.length >= REGEX_MATCH_LIMIT) {
            truncated = true;
            break;
          }
          matches.push({ index: match.index, text: match[0], groups: match.slice(1) });
          if (match[0] === '') {
            regex.lastIndex = advanceRegexIndex(text, regex.lastIndex, flags.indexOf('u') !== -1);
          }
        }
      } else {
        var single = regex.exec(text);
        if (single) {
          matches.push({ index: single.index, text: single[0], groups: single.slice(1) });
        }
      }
    } catch (error) {
      buildRegexPreview(text, []);
      resetRegexMatches('#i-circle-alert', 'Couldn’t run this pattern', 'Try simplifying the pattern or flags.', true);
      setStatus(regexStatus, 'Couldn’t run this pattern: ' + (error && error.message ? error.message : 'unknown error'), 'error');
      return;
    }

    var count = matches.length;

    if (count === 0) {
      buildRegexPreview(text, []);
      resetRegexMatches('#i-search', 'No matches found', 'Try a different pattern, flags, or test text.', false);
      setStatus(regexStatus, 'No matches found.');
      return;
    }

    buildRegexPreview(text, matches);
    regexEmpty.hidden = true;
    regexMatchList.hidden = false;
    renderRegexMatches(matches);

    if (truncated) {
      regexMatchCount.textContent = REGEX_MATCH_LIMIT.toLocaleString() + '+ matches';
      regexMore.hidden = false;
      regexMore.textContent = 'Showing the first ' + REGEX_MATCH_LIMIT.toLocaleString() +
        ' matches. Narrow the pattern or test text to see the rest.';
    } else {
      regexMatchCount.textContent = formatCount(count, 'match');
      regexMore.hidden = true;
      regexMore.textContent = '';
    }

    if (flags.indexOf('g') === -1) {
      setStatus(regexStatus, formatCount(count, 'match') + ' found · enable g to find every match.', 'ok');
    } else {
      setStatus(
        regexStatus,
        truncated ? 'Showing the first ' + REGEX_MATCH_LIMIT.toLocaleString() + ' matches.' : formatCount(count, 'match') + ' found.',
        'ok'
      );
    }
  }

  function loadRegexSample(name) {
    var sample = REGEX_SAMPLES[name];
    if (!sample) return;

    regexPattern.value = sample.pattern;
    regexFlagInputs.forEach(function (input) {
      input.checked = sample.flags.indexOf(input.getAttribute('data-regex-flag')) !== -1;
    });
    regexText.value = sample.text;
    runRegex();
  }

  function initRegex() {
    regexPattern.addEventListener('input', runRegex);
    regexText.addEventListener('input', runRegex);
    regexFlagInputs.forEach(function (input) {
      input.addEventListener('change', runRegex);
    });
    regexSampleButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        loadRegexSample(button.getAttribute('data-regex-sample'));
      });
    });
    runRegex();
  }

  /* ------------------------------------------------------------------ *
   * Markdown Previewer
   * ------------------------------------------------------------------ */

  var markdownInput = $('markdownInput');
  var markdownInputMeta = $('markdownInputMeta');
  var markdownPreview = $('markdownPreview');
  var markdownEmpty = $('markdownEmpty');
  var markdownBody = $('markdownBody');
  var markdownHtml = $('markdownHtml');
  var markdownCopy = $('markdownCopy');
  var MARKDOWN_ESCAPABLE = '\\`*_{}[]()#+-.!|>~<';

  function escapeMarkdownHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/\uE000/g, '&#xE000;')
      .replace(/\uE001/g, '&#xE001;');
  }

  function findMarkdownClosingBackticks(text, start, runLength) {
    var i = start;
    while (i < text.length) {
      if (text.charAt(i) === '`') {
        var run = 1;
        while (text.charAt(i + run) === '`') run += 1;
        if (run === runLength) return i;
        i += run;
      } else {
        i += 1;
      }
    }
    return -1;
  }

  function sanitizeMarkdownUrl(rawUrl) {
    var url = String(rawUrl).replace(/[\u0000-\u001F\u007F]/g, '').trim();
    if (url === '') return '';
    var scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(url);
    if (scheme) {
      var name = scheme[1].toLowerCase();
      if (name !== 'http' && name !== 'https' && name !== 'mailto' && name !== 'tel' && name !== 'ftp') {
        return '#';
      }
    }
    return url;
  }

  function parseMarkdownAutolink(text, start) {
    var close = text.indexOf('>', start + 1);
    if (close === -1) return null;
    var inner = text.slice(start + 1, close);
    if (inner === '' || /[\s<>]/.test(inner)) return null;

    if (/^https?:\/\/[^\s<>]+$/i.test(inner)) {
      return { url: sanitizeMarkdownUrl(inner), label: inner, external: true, nextIndex: close + 1 };
    }
    if (/^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/.test(inner)) {
      return { url: 'mailto:' + inner, label: inner, external: false, nextIndex: close + 1 };
    }
    return null;
  }

  function parseMarkdownLink(text, start) {
    var depth = 0;
    var i = start;
    for (; i < text.length; i += 1) {
      var ch = text.charAt(i);
      if (ch === '\\') {
        i += 1;
      } else if (ch === '[') {
        depth += 1;
      } else if (ch === ']') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    if (depth !== 0 || text.charAt(i + 1) !== '(') return null;

    var label = text.slice(start + 1, i);
    var j = i + 2;
    while (j < text.length && /[ \t\n]/.test(text.charAt(j))) j += 1;

    var url = '';
    if (text.charAt(j) === '<') {
      var closeAngle = text.indexOf('>', j + 1);
      if (closeAngle === -1) return null;
      url = text.slice(j + 1, closeAngle);
      if (/[\n<>]/.test(url)) return null;
      j = closeAngle + 1;
    } else {
      var urlStart = j;
      var parenDepth = 0;
      while (j < text.length) {
        var c = text.charAt(j);
        if (c === '\\' && j + 1 < text.length) {
          j += 2;
          continue;
        }
        if (c === '(') {
          parenDepth += 1;
          j += 1;
          continue;
        }
        if (c === ')') {
          if (parenDepth === 0) break;
          parenDepth -= 1;
          j += 1;
          continue;
        }
        if (/\s/.test(c)) break;
        j += 1;
      }
      url = text.slice(urlStart, j);
    }

    while (j < text.length && /[ \t\n]/.test(text.charAt(j))) j += 1;

    var title = '';
    var quote = text.charAt(j);
    if (quote === '"' || quote === "'" || quote === '(') {
      var closeQuote = quote === '(' ? ')' : quote;
      var titleStart = j + 1;
      j = titleStart;
      while (j < text.length && text.charAt(j) !== closeQuote) {
        if (text.charAt(j) === '\\' && j + 1 < text.length) {
          j += 2;
        } else {
          j += 1;
        }
      }
      if (j >= text.length) return null;
      title = text.slice(titleStart, j).replace(/\\(["'()\\])/g, '$1');
      j += 1;
      while (j < text.length && /[ \t\n]/.test(text.charAt(j))) j += 1;
    }

    if (text.charAt(j) !== ')') return null;

    url = url.replace(/\\([\\()<>])/g, '$1');
    var safeUrl = sanitizeMarkdownUrl(url);
    return {
      label: label,
      url: safeUrl,
      title: title,
      external: /^https?:\/\//i.test(safeUrl),
      nextIndex: j + 1
    };
  }

  function applyMarkdownEmphasis(text) {
    text = text.replace(/\*\*\*([\s\S]+?)\*\*\*/g, '<strong><em>$1</em></strong>');
    text = text.replace(/(^|[^\w])___([\s\S]+?)___(?!\w)/g, '$1<strong><em>$2</em></strong>');
    text = text.replace(/\*\*([\s\S]+?)\*\*(?!\*)/g, '<strong>$1</strong>');
    text = text.replace(/(^|[^\w])__([\s\S]+?)__(?!\w)/g, '$1<strong>$2</strong>');
    text = text.replace(/~~([\s\S]+?)~~/g, '<del>$1</del>');
    text = text.replace(/\*([^*]+?)\*/g, '<em>$1</em>');
    text = text.replace(/(^|[^\w])_([^_]+?)_(?!\w)/g, '$1<em>$2</em>');
    return text;
  }

  function parseMarkdownInline(text) {
    var tokens = [];
    var buffer = '';
    var i = 0;

    function addToken(html) {
      var key = '\uE000' + tokens.length + '\uE001';
      tokens.push(html);
      buffer += key;
    }

    while (i < text.length) {
      var ch = text.charAt(i);

      if (ch === '\\' && i + 1 < text.length && MARKDOWN_ESCAPABLE.indexOf(text.charAt(i + 1)) !== -1) {
        addToken(escapeMarkdownHtml(text.charAt(i + 1)));
        i += 2;
        continue;
      }

      if (ch === '`') {
        var run = 1;
        while (text.charAt(i + run) === '`') run += 1;
        var close = findMarkdownClosingBackticks(text, i + run, run);
        if (close !== -1) {
          var code = text.slice(i + run, close).replace(/\n/g, ' ');
          if (code.length >= 2 && code.charAt(0) === ' ' && code.charAt(code.length - 1) === ' ' && /[^ ]/.test(code)) {
            code = code.slice(1, -1);
          }
          addToken('<code>' + escapeMarkdownHtml(code) + '</code>');
          i = close + run;
          continue;
        }
        buffer += escapeMarkdownHtml(text.slice(i, i + run));
        i += run;
        continue;
      }

      if (ch === '[') {
        var link = parseMarkdownLink(text, i);
        if (link) {
          var labelHtml = parseMarkdownInline(link.label);
          var titleAttr = link.title ? ' title="' + escapeMarkdownHtml(link.title) + '"' : '';
          addToken(
            '<a href="' + escapeMarkdownHtml(link.url) + '"' + titleAttr +
            (link.external ? ' target="_blank" rel="noopener noreferrer"' : '') +
            '>' + labelHtml + '</a>'
          );
          i = link.nextIndex;
          continue;
        }
      }

      if (ch === '<') {
        var auto = parseMarkdownAutolink(text, i);
        if (auto) {
          addToken(
            '<a href="' + escapeMarkdownHtml(auto.url) + '"' +
            (auto.external ? ' target="_blank" rel="noopener noreferrer"' : '') +
            '>' + escapeMarkdownHtml(auto.label) + '</a>'
          );
          i = auto.nextIndex;
          continue;
        }
      }

      buffer += escapeMarkdownHtml(ch);
      i += 1;
    }

    var html = applyMarkdownEmphasis(buffer);
    return html.replace(/\uE000(\d+)\uE001/g, function (match, index) {
      var token = tokens[Number(index)];
      return token === undefined ? '' : token;
    });
  }

  function matchMarkdownFence(line) {
    var fence = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(line);
    if (!fence) return null;
    var marker = fence[2];
    if (marker.charAt(0) === '`' && fence[3].indexOf('`') !== -1) return null;
    return { char: marker.charAt(0), length: marker.length, info: fence[3].trim() };
  }

  function isClosingMarkdownFence(line, char, minLength) {
    var trimmed = line.replace(/^ {0,3}/, '');
    var count = 0;
    while (count < trimmed.length && trimmed.charAt(count) === char) count += 1;
    return count >= minLength && /^[ \t]*$/.test(trimmed.slice(count));
  }

  function matchMarkdownHeading(line) {
    var heading = /^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/.exec(line);
    if (!heading) return null;
    return {
      level: heading[1].length,
      text: (heading[2] || '').replace(/[ \t]+#+[ \t]*$/, '').trim()
    };
  }

  function countMarkdownIndent(line) {
    var indent = /^ */.exec(line);
    return indent ? indent[0].length : 0;
  }

  function matchMarkdownListItem(line) {
    var item = /^( *)([-+*]|(\d{1,9})([.)]))[ \t]+(.*)$/.exec(line);
    if (!item) return null;
    var ordered = item[3] !== undefined;
    return {
      indent: item[1].length,
      ordered: ordered,
      startNumber: ordered ? parseInt(item[3], 10) : null,
      content: item[5]
    };
  }

  function isMarkdownListStart(line) {
    var item = matchMarkdownListItem(line);
    return !!item && item.indent <= 3;
  }

  function splitMarkdownTableRow(line) {
    var text = line.trim();
    var cells = [];
    var current = '';
    var codeTickLength = 0;
    var i = 0;

    while (i < text.length) {
      var ch = text.charAt(i);
      if (ch === '\\' && i + 1 < text.length) {
        current += ch + text.charAt(i + 1);
        i += 2;
        continue;
      }
      if (ch === '`') {
        var run = 1;
        while (i + run < text.length && text.charAt(i + run) === '`') run += 1;
        if (codeTickLength === 0) codeTickLength = run;
        else if (run === codeTickLength) codeTickLength = 0;
        current += text.slice(i, i + run);
        i += run;
        continue;
      }
      if (ch === '|' && codeTickLength === 0) {
        cells.push(current);
        current = '';
        i += 1;
        continue;
      }
      current += ch;
      i += 1;
    }
    cells.push(current);

    if (cells.length > 0 && cells[0].trim() === '') cells.shift();
    if (cells.length > 0 && cells[cells.length - 1].trim() === '') cells.pop();
    return cells.map(function (cell) { return cell.trim(); });
  }

  function parseMarkdownTableDelimiter(line) {
    if (line.indexOf('-') === -1) return null;
    var cells = splitMarkdownTableRow(line);
    if (cells.length === 0) return null;
    var alignments = [];

    for (var i = 0; i < cells.length; i += 1) {
      var match = /^(:?)(-{3,})(:?)$/.exec(cells[i]);
      if (!match) return null;
      if (match[1] && match[3]) alignments.push('center');
      else if (match[1]) alignments.push('left');
      else if (match[3]) alignments.push('right');
      else alignments.push('');
    }
    return alignments;
  }

  function isMarkdownTableStart(lines, index) {
    if (index + 1 >= lines.length) return false;
    var headerLine = lines[index];
    if (headerLine.indexOf('|') === -1) return false;
    var alignments = parseMarkdownTableDelimiter(lines[index + 1]);
    if (!alignments) return false;
    return splitMarkdownTableRow(headerLine).length === alignments.length;
  }

  function isMarkdownBlockStart(lines, index) {
    var line = lines[index];
    return !!matchMarkdownFence(line) ||
      !!matchMarkdownHeading(line) ||
      /^ {0,3}>/.test(line) ||
      isMarkdownListStart(line) ||
      isMarkdownTableStart(lines, index);
  }

  function makeMarkdownListItem(content) {
    var task = false;
    var checked = false;
    var taskMatch = /^\[([ xX])\](?:\s+([\s\S]*))?$/.exec(content);
    if (taskMatch) {
      task = true;
      checked = taskMatch[1] !== ' ';
      content = taskMatch[2] || '';
    }
    return { content: content, task: task, checked: checked, children: [] };
  }

  function buildMarkdownListTree(entries) {
    var roots = [];
    var stack = [];

    entries.forEach(function (entry) {
      while (stack.length > 0 && entry.indent < stack[stack.length - 1].indent) stack.pop();
      var frame = stack.length > 0 ? stack[stack.length - 1] : null;

      if (frame && entry.indent === frame.indent && frame.list.ordered === entry.ordered) {
        frame.list.items.push(makeMarkdownListItem(entry.content));
        return;
      }

      if (frame && entry.indent === frame.indent) {
        stack.pop();
        frame = stack.length > 0 ? stack[stack.length - 1] : null;
      }

      var newList = {
        ordered: entry.ordered,
        start: entry.startNumber,
        items: [makeMarkdownListItem(entry.content)]
      };

      if (frame) {
        var parentItem = frame.list.items[frame.list.items.length - 1];
        if (parentItem) {
          parentItem.children.push(newList);
          stack.push({ indent: entry.indent, list: newList });
          return;
        }
      }

      roots.push(newList);
      stack.push({ indent: entry.indent, list: newList });
    });

    return roots;
  }

  function renderMarkdownList(list) {
    var tag = list.ordered ? 'ol' : 'ul';
    var allTasks = list.items.length > 0 && list.items.every(function (item) { return item.task; });
    var attrs = '';
    if (list.ordered && list.start !== null && list.start !== 1) attrs += ' start="' + list.start + '"';
    if (allTasks) attrs += ' class="task-list"';

    var html = '<' + tag + attrs + '>';
    list.items.forEach(function (item) {
      var content = parseMarkdownInline(item.content);
      if (item.task) {
        content = '<input type="checkbox" disabled' + (item.checked ? ' checked' : '') + '>' + (content ? ' ' + content : '');
      }
      html += '<li' + (item.task ? ' class="task-list-item"' : '') + '>' + content;
      item.children.forEach(function (child) {
        html += renderMarkdownList(child);
      });
      html += '</li>';
    });
    return html + '</' + tag + '>';
  }

  function parseMarkdownListBlock(lines, startIndex) {
    var entries = [];
    var i = startIndex;
    var baseIndent = null;

    while (i < lines.length) {
      var line = lines[i];

      if (line.trim() === '') {
        var j = i + 1;
        while (j < lines.length && lines[j].trim() === '') j += 1;
        if (j < lines.length) {
          var nextItem = matchMarkdownListItem(lines[j]);
          var nextIndented = baseIndent !== null && countMarkdownIndent(lines[j]) > baseIndent;
          if (nextItem || nextIndented) {
            i = j;
            continue;
          }
        }
        break;
      }

      var item = matchMarkdownListItem(line);
      if (item) {
        if (baseIndent === null) baseIndent = item.indent;
        entries.push({
          indent: item.indent,
          ordered: item.ordered,
          startNumber: item.startNumber,
          content: item.content
        });
        i += 1;
        continue;
      }

      if (baseIndent !== null && countMarkdownIndent(line) > baseIndent) {
        entries[entries.length - 1].content += '\n' + line.trim();
        i += 1;
        continue;
      }

      break;
    }

    var lists = buildMarkdownListTree(entries);
    return {
      html: lists.map(renderMarkdownList).join(''),
      nextIndex: i
    };
  }

  function renderMarkdownTableCell(tag, content, alignment) {
    var style = alignment ? ' style="text-align:' + alignment + '"' : '';
    return '<' + tag + style + '>' + parseMarkdownInline(content) + '</' + tag + '>';
  }

  function parseMarkdownTable(lines, startIndex) {
    var headerCells = splitMarkdownTableRow(lines[startIndex]);
    var alignments = parseMarkdownTableDelimiter(lines[startIndex + 1]) || [];
    var columnCount = headerCells.length;
    var rowIndex = startIndex + 2;
    var bodyRows = [];

    while (rowIndex < lines.length) {
      var rowLine = lines[rowIndex];
      if (rowLine.trim() === '' || rowLine.indexOf('|') === -1) break;
      if (matchMarkdownFence(rowLine) || matchMarkdownHeading(rowLine) || /^ {0,3}>/.test(rowLine)) break;
      bodyRows.push(splitMarkdownTableRow(rowLine));
      rowIndex += 1;
    }

    var html = '<div class="table-wrap"><table><thead><tr>';
    headerCells.forEach(function (cell, index) {
      html += renderMarkdownTableCell('th', cell, alignments[index] || '');
    });
    html += '</tr></thead>';

    if (bodyRows.length > 0) {
      html += '<tbody>';
      bodyRows.forEach(function (row) {
        html += '<tr>';
        for (var c = 0; c < columnCount; c += 1) {
          html += renderMarkdownTableCell('td', row[c] !== undefined ? row[c] : '', alignments[c] || '');
        }
        html += '</tr>';
      });
      html += '</tbody>';
    }

    html += '</table></div>';
    return { html: html, nextIndex: rowIndex };
  }

  function parseMarkdownBlocks(lines) {
    var html = '';
    var i = 0;

    while (i < lines.length) {
      var line = lines[i];
      if (line.trim() === '') {
        i += 1;
        continue;
      }

      var fence = matchMarkdownFence(line);
      if (fence) {
        i += 1;
        var codeLines = [];
        while (i < lines.length && !isClosingMarkdownFence(lines[i], fence.char, fence.length)) {
          codeLines.push(lines[i]);
          i += 1;
        }
        if (i < lines.length) i += 1;

        var language = '';
        if (fence.info) {
          language = fence.info.split(/\s+/)[0].replace(/[^A-Za-z0-9_+#.-]/g, '');
        }
        html += '<pre><code' + (language ? ' class="language-' + escapeMarkdownHtml(language) + '"' : '') + '>' +
          escapeMarkdownHtml(codeLines.join('\n')) + '</code></pre>\n';
        continue;
      }

      var heading = matchMarkdownHeading(line);
      if (heading) {
        html += '<h' + heading.level + '>' + parseMarkdownInline(heading.text) + '</h' + heading.level + '>\n';
        i += 1;
        continue;
      }

      if (/^ {0,3}>/.test(line)) {
        var quoteLines = [];
        while (i < lines.length) {
          var quote = /^ {0,3}> ?(.*)$/.exec(lines[i]);
          if (!quote) break;
          quoteLines.push(quote[1]);
          i += 1;
        }
        html += '<blockquote>\n' + parseMarkdownBlocks(quoteLines) + '</blockquote>\n';
        continue;
      }

      if (isMarkdownListStart(line)) {
        var listResult = parseMarkdownListBlock(lines, i);
        html += listResult.html + '\n';
        i = listResult.nextIndex;
        continue;
      }

      if (isMarkdownTableStart(lines, i)) {
        var tableResult = parseMarkdownTable(lines, i);
        html += tableResult.html + '\n';
        i = tableResult.nextIndex;
        continue;
      }

      var paragraphLines = [line];
      i += 1;
      while (i < lines.length && lines[i].trim() !== '' && !isMarkdownBlockStart(lines, i)) {
        paragraphLines.push(lines[i]);
        i += 1;
      }
      html += '<p>' + parseMarkdownInline(paragraphLines.join('\n')) + '</p>\n';
    }

    return html;
  }

  function renderMarkdown(source) {
    var normalized = String(source).replace(/\r\n?/g, '\n');
    if (normalized.trim() === '') return '';
    return parseMarkdownBlocks(normalized.split('\n'));
  }

  function updateMarkdown() {
    var source = markdownInput.value;
    markdownInputMeta.textContent = formatCount(countChars(source), 'character');

    var html = renderMarkdown(source);
    markdownPreview.scrollTop = 0;

    if (html === '') {
      markdownEmpty.hidden = false;
      markdownBody.hidden = true;
      markdownBody.textContent = '';
      markdownHtml.value = '';
      markdownCopy.disabled = true;
      markdownCopy.title = 'Nothing to copy yet';
    } else {
      markdownEmpty.hidden = true;
      markdownBody.hidden = false;
      markdownBody.innerHTML = html;
      markdownHtml.value = html;
      markdownCopy.disabled = false;
      markdownCopy.title = 'Copy the rendered HTML';
    }
  }

  function initMarkdown() {
    markdownInput.addEventListener('input', updateMarkdown);
    updateMarkdown();
  }

  /* ------------------------------------------------------------------ *
   * Number Base Converter
   * ------------------------------------------------------------------ */

  var baseInput = $('baseInput');
  var baseInputLabel = $('baseInputLabel');
  var baseStatus = $('baseStatus');
  var baseButtons = $$('[data-base]');
  var baseCurrent = 10;

  var BASE_INFO = {
    2: {
      label: 'Binary',
      inputLabel: 'Binary value',
      placeholder: 'e.g. 10101101',
      output: $('baseBinary'),
      digitHelp: 'Use only 0 and 1.'
    },
    8: {
      label: 'Octal',
      inputLabel: 'Octal value',
      placeholder: 'e.g. 755',
      output: $('baseOctal'),
      digitHelp: 'Use only 0–7.'
    },
    10: {
      label: 'Decimal',
      inputLabel: 'Decimal value',
      placeholder: 'e.g. 12345',
      output: $('baseDecimal'),
      digitHelp: 'Use only 0–9.'
    },
    16: {
      label: 'Hexadecimal',
      inputLabel: 'Hexadecimal value',
      placeholder: 'e.g. FF00A1',
      output: $('baseHex'),
      digitHelp: 'Use only 0–9 and A–F.'
    }
  };
  var BASE_OUTPUT_ORDER = [2, 8, 10, 16];

  function setBaseOutput(base, value) {
    var output = BASE_INFO[base].output;
    output.textContent = value;
    output.classList.toggle('is-empty', value === '—');
  }

  function clearBaseOutputs() {
    BASE_OUTPUT_ORDER.forEach(function (base) {
      setBaseOutput(base, '—');
    });
  }

  function applyBaseSelection(base) {
    baseCurrent = base;
    baseButtons.forEach(function (button) {
      var active = Number(button.getAttribute('data-base')) === base;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    baseInputLabel.textContent = BASE_INFO[base].inputLabel;
    baseInput.placeholder = BASE_INFO[base].placeholder;
  }

  function parseBaseValue(raw, base) {
    var text = String(raw).trim();
    if (text === '') return { empty: true };

    var sign = 1n;
    var first = text.charAt(0);
    if (first === '-' || first === '+') {
      if (first === '-') sign = -1n;
      text = text.slice(1);
    }
    if (text === '') {
      return { error: 'Enter at least one digit after the sign.' };
    }

    for (var i = 0; i < text.length; i += 1) {
      var ch = text.charAt(i);
      if (/\s/.test(ch)) {
        return { error: 'Spaces aren’t allowed inside a number. Remove the space and try again.' };
      }
      var digit = parseInt(ch, 16);
      if (isNaN(digit) || digit >= base) {
        return {
          error: '“' + ch + '” is not a valid ' + BASE_INFO[base].label.toLowerCase() +
            ' digit. ' + BASE_INFO[base].digitHelp
        };
      }
    }

    var radix = BigInt(base);
    var value = 0n;
    for (var j = 0; j < text.length; j += 1) {
      value = value * radix + BigInt(parseInt(text.charAt(j), base));
    }
    value *= sign;

    var negative = value < 0n;
    var magnitude = negative ? -value : value;
    var prefix = negative ? '-' : '';

    return {
      digits: text.length,
      binary: prefix + magnitude.toString(2),
      octal: prefix + magnitude.toString(8),
      decimal: prefix + magnitude.toString(10),
      hex: prefix + magnitude.toString(16).toUpperCase()
    };
  }

  function updateBase() {
    var raw = baseInput.value;
    var info = BASE_INFO[baseCurrent];

    if (raw.trim() === '') {
      clearBaseOutputs();
      setStatus(baseStatus, 'Enter a ' + info.label.toLowerCase() + ' value to convert.');
      return;
    }

    var parsed = parseBaseValue(raw, baseCurrent);
    if (parsed.empty) {
      clearBaseOutputs();
      setStatus(baseStatus, 'Enter a ' + info.label.toLowerCase() + ' value to convert.');
      return;
    }
    if (parsed.error) {
      clearBaseOutputs();
      setStatus(baseStatus, parsed.error, 'error');
      return;
    }

    setBaseOutput(2, parsed.binary);
    setBaseOutput(8, parsed.octal);
    setBaseOutput(10, parsed.decimal);
    setBaseOutput(16, parsed.hex);
    setStatus(
      baseStatus,
      'Converted from ' + info.label.toLowerCase() + ' · ' + formatCount(parsed.digits, 'digit') + '.',
      'ok'
    );
  }

  function initBase() {
    baseButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        var base = Number(button.getAttribute('data-base'));
        if (!BASE_INFO[base]) return;
        applyBaseSelection(base);
        updateBase();
      });
    });

    baseInput.addEventListener('input', updateBase);

    $('baseClear').addEventListener('click', function () {
      baseInput.value = '';
      updateBase();
      baseInput.focus();
    });

    applyBaseSelection(10);
    updateBase();
  }

  /* ------------------------------------------------------------------ *
   * Line Sorter & Deduplicator
   * ------------------------------------------------------------------ */

  var lineInput = $('lineInput');
  var lineOutput = $('lineOutput');
  var lineInputMeta = $('lineInputMeta');
  var lineOutputMeta = $('lineOutputMeta');
  var lineSort = $('lineSort');
  var lineDedupe = $('lineDedupe');
  var lineTrim = $('lineTrim');
  var lineDropEmpty = $('lineDropEmpty');
  var lineReverse = $('lineReverse');
  var lineStatus = $('lineStatus');
  var lineCollator = new Intl.Collator(undefined, { numeric: false, sensitivity: 'base' });

  function splitLineSorterInput(text) {
    var normalized = text.replace(/\r\n?/g, '\n');
    if (normalized === '') return [];
    var lines = normalized.split('\n');
    if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
    return lines;
  }

  function lineNumericValue(line) {
    var match = /^[ \t]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(line);
    if (!match) return null;
    var value = Number(match[1]);
    return Number.isFinite(value) ? value : null;
  }

  function updateLines() {
    var inputLines = splitLineSorterInput(lineInput.value);
    var lines = inputLines.slice();

    if (lineTrim.checked) {
      lines = lines.map(function (line) { return line.trim(); });
    }
    if (lineDropEmpty.checked) {
      lines = lines.filter(function (line) { return line !== ''; });
    }
    if (lineDedupe.checked) {
      var seen = new Set();
      lines = lines.filter(function (line) {
        if (seen.has(line)) return false;
        seen.add(line);
        return true;
      });
    }

    var sortMode = lineSort.value;
    var entries = lines.map(function (line, index) {
      return { line: line, index: index };
    });

    if (sortMode === 'az' || sortMode === 'za') {
      var direction = sortMode === 'za' ? -1 : 1;
      entries.sort(function (a, b) {
        var compared = lineCollator.compare(a.line, b.line);
        if (compared === 0) compared = a.index - b.index;
        return compared * direction;
      });
    } else if (sortMode === 'numeric') {
      entries.sort(function (a, b) {
        var aNumber = lineNumericValue(a.line);
        var bNumber = lineNumericValue(b.line);
        if (aNumber !== null && bNumber !== null) {
          if (aNumber !== bNumber) return aNumber - bNumber;
        } else if (aNumber !== null) {
          return -1;
        } else if (bNumber !== null) {
          return 1;
        } else {
          var compared = lineCollator.compare(a.line, b.line);
          if (compared !== 0) return compared;
        }
        return a.index - b.index;
      });
    } else if (sortMode === 'length') {
      entries.sort(function (a, b) {
        if (a.line.length !== b.line.length) return a.line.length - b.line.length;
        return a.index - b.index;
      });
    }

    lines = entries.map(function (entry) { return entry.line; });
    if (lineReverse.checked) lines.reverse();

    lineOutput.value = lines.join('\n');
    lineInputMeta.textContent = formatCount(inputLines.length, 'line');
    lineOutputMeta.textContent = formatCount(lines.length, 'line');

    if (inputLines.length === 0) {
      setStatus(lineStatus, 'Paste some lines to get started.');
    } else {
      setStatus(
        lineStatus,
        formatCount(inputLines.length, 'input line') + ' → ' + formatCount(lines.length, 'output line') + '.'
      );
    }
  }

  function initLines() {
    lineInput.addEventListener('input', updateLines);
    [lineSort, lineDedupe, lineTrim, lineDropEmpty, lineReverse].forEach(function (control) {
      control.addEventListener('change', updateLines);
    });

    $('lineClear').addEventListener('click', function () {
      lineInput.value = '';
      updateLines();
      lineInput.focus();
    });

    updateLines();
  }

  /* ------------------------------------------------------------------ *
   * JSON to YAML
   * ------------------------------------------------------------------ */

  var yamlInput = $('yamlInput');
  var yamlOutput = $('yamlOutput');
  var yamlInputMeta = $('yamlInputMeta');
  var yamlStatus = $('yamlStatus');

  var YAML_RESERVED = /^(?:true|false|null|yes|no|on|off|y|n|~)$/i;

  // A JSON string as a YAML scalar: plain when that is unambiguous, double-quoted otherwise.
  function yamlScalar(value) {
    if (value === '') return "''";

    // Anything YAML would read back as something other than a string needs quotes.
    var plain = true;
    if (YAML_RESERVED.test(value)) plain = false;
    if (/^[-+]?(?:\d|\.\d)/.test(value)) plain = false;
    if (/^0[xXoObB][0-9a-fA-F_]+$/.test(value)) plain = false;
    if (/^[-+]?\d{4}-\d{2}-\d{2}/.test(value)) plain = false;
    // Characters that mean something to YAML at the start of a plain scalar, or anywhere.
    if (/^[\s\-?:,[\]{}#&*!|>'"%@`]/.test(value)) plain = false;
    if (/[\s]$/.test(value)) plain = false;
    if (/[:#]/.test(value)) plain = false;
    if (/[\n\r\t]/.test(value)) plain = false;
    if (/\s{2,}/.test(value)) plain = false;
    if (plain) return value;

    return JSON.stringify(value);
  }

  function yamlKey(key) {
    if (/^[A-Za-z_][A-Za-z0-9_-]*$/.test(key) && !YAML_RESERVED.test(key)) return key;
    return yamlScalar(key);
  }

  function yamlIsEmpty(value) {
    if (value === null || value === undefined) return true;
    if (Array.isArray(value)) return value.length === 0;
    if (typeof value === 'object') return Object.keys(value).length === 0;
    return false;
  }

  function yamlEmptyValue(value) {
    if (Array.isArray(value)) return '[]';
    if (typeof value === 'object' && value !== null) return '{}';
    return 'null';
  }

  // A JSON number as YAML text. Exponent forms are written out in full so YAML's core schema
  // reads them as numbers rather than strings.
  function yamlNumber(value) {
    if (!isFinite(value)) return String(value);
    var text = String(value);
    var match = /^(-?)(\d)(?:\.(\d+))?[eE]([+-]?\d+)$/.exec(text);
    if (!match) return text;

    var sign = match[1];
    var digits = match[2] + (match[3] || '');
    var pointAt = 1 + Number(match[4]);
    if (pointAt <= 0) return sign + '0.' + new Array(-pointAt + 1).join('0') + digits;
    if (pointAt >= digits.length) return sign + digits + new Array(pointAt - digits.length + 1).join('0');
    return sign + digits.slice(0, pointAt) + '.' + digits.slice(pointAt);
  }

  function yamlLines(value, depth, out) {
    var pad = new Array(depth + 1).join('  ');

    if (Array.isArray(value)) {
      if (!value.length) {
        out.push(pad + '[]');
        return;
      }
      value.forEach(function (item) {
        if (item === null || item === undefined) {
          out.push(pad + '- null');
        } else if (typeof item === 'object' && yamlIsEmpty(item)) {
          out.push(pad + '- ' + yamlEmptyValue(item));
        } else if (typeof item === 'object') {
          var nested = [];
          yamlLines(item, depth + 1, nested);
          // The first line of the nested block sits on the dash; the rest keep their own indent.
          out.push(pad + '- ' + nested[0].slice(pad.length + 2));
          nested.slice(1).forEach(function (line) { out.push(line); });
        } else if (typeof item === 'string') {
          out.push(pad + '- ' + yamlScalar(item));
        } else {
          out.push(pad + '- ' + yamlNumber(item));
        }
      });
      return;
    }

    if (typeof value === 'object' && value !== null) {
      var keys = Object.keys(value);
      if (!keys.length) {
        out.push(pad + '{}');
        return;
      }
      keys.forEach(function (key) {
        var item = value[key];
        if (item === null || item === undefined) {
          out.push(pad + yamlKey(key) + ': null');
        } else if (typeof item === 'object' && yamlIsEmpty(item)) {
          out.push(pad + yamlKey(key) + ': ' + yamlEmptyValue(item));
        } else if (typeof item === 'object') {
          out.push(pad + yamlKey(key) + ':');
          yamlLines(item, depth + 1, out);
        } else if (typeof item === 'string') {
          out.push(pad + yamlKey(key) + ': ' + yamlScalar(item));
        } else {
          out.push(pad + yamlKey(key) + ': ' + yamlNumber(item));
        }
      });
      return;
    }

    // A scalar at the top level.
    out.push(pad + (typeof value === 'string' ? yamlScalar(value) : (value === null ? 'null' : yamlNumber(value))));
  }

  function toYaml(value) {
    var out = [];
    yamlLines(value, 0, out);
    return out.join('\n') + '\n';
  }

  /* --- YAML → JSON --- */

  // Parses a YAML document, or throws { yamlLine, message } for the line that is wrong.
  // Covers block mappings and sequences, flow collections, single- and double-quoted scalars,
  // plain scalars typed by the core schema, comments, and literal/folded block scalars.
  function parseYaml(text) {
    var rawLines = String(text).replace(/\r\n?/g, '\n').split('\n');
    var lines = [];
    rawLines.forEach(function (raw, index) {
      var stripped = raw.replace(/^ +/, '');
      if (stripped === '' || /^\s*#/.test(stripped)) return;
      if (/^(---|\.\.\.)\s*(#.*)?$/.test(stripped.trim())) return;
      var indent = raw.length - stripped.length;
      if (/\t/.test(raw.slice(0, indent))) {
        throw yamlError(index + 1, 'Tabs cannot indent YAML — use spaces.');
      }
      lines.push({ no: index + 1, indent: indent, text: stripped.replace(/\s+#(?![^\'"]*[\'"])[^\s].*$/, '').replace(/\s+#$/, '').replace(/\s+$/, ''), raw: raw });
    });
    if (!lines.length) return null;

    var pos = 0;
    var anchors = {};

    function current() { return lines[pos]; }
    function yamlError(no, message) { var e = new Error(message); e.yamlLine = no; return e; }
    function fail(line, message) { throw yamlError(line.no, message); }

    function isSeqItem(text) { return /^-(?:$| )/.test(text); }

    // The key of a block mapping entry "key: value", or null when the line is not one.
    function splitKey(line) {
      var text = line.text;
      if (isSeqItem(text)) return null;
      var quote = text.charAt(0);
      if (quote === '"' || quote === "'") {
        var close = findQuoteEnd(text, quote);
        if (close === -1) return null;
        var after = text.slice(close + 1).trim();
        if (after.charAt(0) !== ':') return null;
        if (after.length > 1 && after.charAt(1) !== ' ') return null;
        return { key: parseQuoted(text.slice(0, close + 1), line), rest: after.slice(1).trim() };
      }
      // A plain key ends at the first ": " outside brackets, or a colon at the very end.
      var depth = 0;
      for (var i = 0; i < text.length; i++) {
        var ch = text.charAt(i);
        if (ch === '[' || ch === '{') depth++;
        else if (ch === ']' || ch === '}') depth--;
        else if (ch === ':' && depth === 0 && (i === text.length - 1 || text.charAt(i + 1) === ' ')) {
          return { key: text.slice(0, i).trim(), rest: text.slice(i + 1).trim() };
        }
      }
      return null;
    }

    function findQuoteEnd(text, quote) {
      for (var i = 1; i < text.length; i++) {
        var ch = text.charAt(i);
        if (quote === '"' && ch === '\\') { i++; continue; }
        if (ch === quote) {
          if (quote === "'" && text.charAt(i + 1) === "'") { i++; continue; }
          return i;
        }
      }
      return -1;
    }

    function parseQuoted(token, line) {
      var quote = token.charAt(0);
      var body = token.slice(1, -1);
      if (quote === "'") return body.replace(/''/g, "'");
      try {
        return JSON.parse('"' + body.replace(/"/g, '\\"').replace(/\\"/g, '"') + '"');
      } catch (e) {
        // Fall back to decoding the common escapes by hand.
        return body
          .replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '\r')
          .replace(/\\"/g, '"').replace(/\\\\/g, '\\');
      }
    }

    function scalar(text, line) {
      if (text === '') return null;
      var first = text.charAt(0);
      if (first === '"' || first === "'") {
        var end = findQuoteEnd(text, first);
        if (end === -1) fail(line, 'Unclosed ' + (first === '"' ? 'double' : 'single') + '-quoted string.');
        if (text.slice(end + 1).trim() !== '') fail(line, 'Unexpected text after the quoted string.');
        return parseQuoted(text, line);
      }
      if (first === '[' || first === '{') return flow(text, line);
      if (first === '*' ) {
        // An alias: the value an earlier "&name" anchor held.
        var name = text.slice(1).trim();
        if (!Object.prototype.hasOwnProperty.call(anchors, name)) fail(line, 'Unknown alias *' + name + '.');
        return anchors[name];
      }
      if (first === '&' || first === '!') {
        var mark = /^(&[^\s]+|!\S*)(?:\s+(.*))?$/.exec(text);
        if (mark) {
          var after = mark[2] === undefined ? '' : mark[2];
          if (mark[1].charAt(0) === '!') {
            if (/str|string/i.test(mark[1])) return after;
            if (after === '') return null;
          }
          return after === '' ? null : scalar(after, line);
        }
      }
      if (/^(?:null|Null|NULL|~)$/.test(text)) return null;
      if (/^(?:true|True|TRUE|yes|Yes|YES|on|On|ON)$/.test(text)) return true;
      if (/^(?:false|False|FALSE|no|No|NO|off|Off|OFF)$/.test(text)) return false;
      if (/^[-+]?(?:0|[1-9][0-9]*)$/.test(text)) return Number(text);
      if (/^[-+]?0x[0-9a-fA-F]+$/.test(text)) return Number(text);
      if (/^[-+]?0o[0-7]+$/.test(text)) return Number(text);
      if (/^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)(?:[eE][-+]?[0-9]+)?$/.test(text)) return Number(text);
      if (/^[-+]?\.(?:inf|Inf|INF)$/.test(text)) return text.charAt(0) === '-' ? -Infinity : Infinity;
      if (/^\.(?:nan|NaN|NAN)$/.test(text)) return null;
      return text;
    }

    // Flow collections on one line: [a, b], {k: v}.
    function flow(text, line) {
      var flat = text;
      var i = 0;

      function skip() { while (i < flat.length && /\s/.test(flat.charAt(i))) i++; }
      function value() {
        skip();
        var ch = flat.charAt(i);
        if (ch === '[') {
          i++;
          var list = [];
          skip();
          if (flat.charAt(i) === ']') { i++; return list; }
          while (true) {
            list.push(value());
            skip();
            if (flat.charAt(i) === ',') { i++; skip(); if (flat.charAt(i) === ']') { i++; return list; } continue; }
            if (flat.charAt(i) === ']') { i++; return list; }
            fail(line, 'Malformed flow list — expected , or ].');
          }
        }
        if (ch === '{') {
          i++;
          var object = {};
          skip();
          if (flat.charAt(i) === '}') { i++; return object; }
          while (true) {
            skip();
            var key = atom(true);
            skip();
            if (flat.charAt(i) !== ':') fail(line, 'Malformed flow mapping — expected : after a key.');
            i++;
            var item = value();
            object[String(key)] = item;
            skip();
            if (flat.charAt(i) === ',') { i++; skip(); if (flat.charAt(i) === '}') { i++; return object; } continue; }
            if (flat.charAt(i) === '}') { i++; return object; }
            fail(line, 'Malformed flow mapping — expected , or }.');
          }
        }
        return atom(false);
      }
      function atom(isKey) {
        skip();
        var ch = flat.charAt(i);
        if (ch === '"' || ch === "'") {
          var end = findQuoteEnd(flat.slice(i), ch);
          if (end === -1) fail(line, 'Unclosed quoted string.');
          var token = flat.slice(i, i + end + 1);
          i += end + 1;
          return parseQuoted(token, line);
        }
        var start = i;
        while (i < flat.length) {
          var c = flat.charAt(i);
          if (c === ',' || c === ']' || c === '}') break;
          if (isKey && c === ':') break;
          i++;
        }
        return scalar(flat.slice(start, i).trim(), line);
      }

      var result = value();
      skip();
      if (i < flat.length) fail(line, 'Unexpected text after the flow collection.');
      return result;
    }

    function blockScalar(lines, style, line) {
      // Content lines are the ones indented deeper than the parent line.
      var collected = [];
      var parentIndent = line.indent;
      var contentIndent = null;
      while (pos < lines.length) {
        var next = lines[pos];
        if (next.indent <= parentIndent) break;
        if (contentIndent === null) contentIndent = next.indent;
        collected.push(next.raw.slice(contentIndent));
        pos++;
      }
      if (style === '>') return collected.join(' ');
      return collected.join('\n') + (collected.length ? '\n' : '');
    }

    function parseBlock(minIndent) {
      var line = current();
      if (!line) return null;
      if (line.indent < minIndent) return null;

      if (isSeqItem(line.text)) return parseSequence(line.indent);
      if (splitKey(line)) return parseMapping(line.indent);
      // A lone scalar, possibly a block scalar or a flow collection spanning several lines.
      pos++;
      var text = line.text;
      if (/^[|>][+-]?[0-9]?$/.test(text)) return blockScalar(lines, text.charAt(0), line);
      while (needsMore(text) && pos < lines.length && lines[pos].indent >= line.indent) {
        text += ' ' + lines[pos].text;
        pos++;
      }
      return scalar(text, line);
    }

    function needsMore(text) {
      var depth = 0;
      var quote = null;
      for (var i = 0; i < text.length; i++) {
        var ch = text.charAt(i);
        if (quote) {
          if (quote === '"' && ch === '\\') { i++; continue; }
          if (ch === quote) quote = null;
          continue;
        }
        if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '[' || ch === '{') depth++;
        else if (ch === ']' || ch === '}') depth--;
      }
      return depth > 0 || quote !== null;
    }

    function parseSequence(indent) {
      var list = [];
      while (pos < lines.length) {
        var line = current();
        if (line.indent < indent) break;
        if (line.indent > indent) fail(line, 'Unexpected indentation in a list.');
        if (!isSeqItem(line.text)) break;

        var rest = line.text.slice(1).trim();
        pos++;
        if (rest === '') {
          // "- " alone: the item is the block below, or null when there is none.
          if (pos < lines.length && lines[pos].indent > indent) list.push(parseBlock(lines[pos].indent));
          else list.push(null);
          continue;
        }
        if (/^[|>][+-]?[0-9]?$/.test(rest)) {
          list.push(blockScalar(lines, rest.charAt(0), line));
          continue;
        }
        // Anything after the dash starts a block at the dash's content column: a mapping
        // ("- key: value"), a nested list ("- - 1"), or a scalar. Splice that text back as a
        // line and let the block parser read it; any deeper follow-up lines belong to it.
        var itemIndent = line.indent + 2;
        var hasFollower = pos < lines.length && lines[pos].indent > indent;
        var splices = isSeqItem(rest) || !!splitKey({ text: rest, no: line.no }) || hasFollower;
        if (splices && !/^["'[{]/.test(rest)) {
          lines.splice(pos, 0, { no: line.no, indent: itemIndent, text: rest, raw: ' '.repeat(itemIndent) + rest });
          list.push(parseBlock(itemIndent));
          continue;
        }
        var scan = rest;
        if (needsMore(rest)) {
          // A flow collection spread over several lines continues on the following deeper lines.
          while (pos < lines.length && lines[pos].indent > indent) { scan += ' ' + lines[pos].text; pos++; }
          if (needsMore(scan)) fail(line, 'Unclosed flow collection.');
        }
        list.push(scalar(scan, line));
      }
      return list;
    }

    function parseMapping(indent) {
      var object = {};
      while (pos < lines.length) {
        var line = current();
        if (line.indent < indent) break;
        if (line.indent > indent) fail(line, 'Unexpected indentation in a mapping.');
        if (isSeqItem(line.text)) break;
        var entry = splitKey(line);
        if (!entry) fail(line, 'Expected "key: value", a list item, or a comment.');
        if (entry.key === '' && line.text.charAt(0) === ':') fail(line, 'Missing key before ":".');

        pos++;
        var rest = entry.rest;
        // "key: &name" anchors the block that follows.
        var anchor = /^&([^\s]+)$/.exec(rest);
        if (anchor) rest = '';
        var value;
        if (rest === '') {
          // The value is the block below, or null when there is none.
          if (pos < lines.length && lines[pos].indent > indent) value = parseBlock(lines[pos].indent);
          else if (pos < lines.length && lines[pos].indent === indent && isSeqItem(lines[pos].text)) value = parseSequence(indent);
          else value = null;
        } else if (/^[|>][+-]?[0-9]?$/.test(rest)) {
          value = blockScalar(lines, rest.charAt(0), line);
        } else {
          var scan = rest;
          if (needsMore(rest)) {
            while (pos < lines.length && lines[pos].indent > indent) { scan += ' ' + lines[pos].text; pos++; }
            if (needsMore(scan)) fail(line, 'Unclosed flow collection or quoted string.');
          }
          value = scalar(scan, line);
        }
        if (anchor) anchors[anchor[1]] = value;
        object[entry.key] = value;
      }
      return object;
    }

    var result = parseBlock(lines[0].indent);
    if (pos < lines.length) {
      var leftover = lines[pos];
      throw yamlError(leftover.no, 'Unexpected content — check this line’s indentation.');
    }
    return result;
  }

  var yamlMode = 'j2y';
  var yamlModeButtons = $$('[data-yaml-mode]');

  function setYamlMode(mode) {
    yamlMode = mode === 'y2j' ? 'y2j' : 'j2y';
    yamlModeButtons.forEach(function (button) {
      var active = button.getAttribute('data-yaml-mode') === yamlMode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    var toYamlMode = yamlMode === 'j2y';
    $('yamlInputLabel').textContent = toYamlMode ? 'JSON input' : 'YAML input';
    $('yamlOutputLabel').textContent = toYamlMode ? 'YAML output' : 'JSON output';
    $('yamlCopy').setAttribute('aria-label', toYamlMode ? 'Copy YAML output' : 'Copy JSON output');
    var input = yamlInput;
    input.placeholder = toYamlMode
      ? 'Paste JSON here, for example:{"name":"app","ports":[80,443]}'
      : 'Paste YAML here, for example:name: app\nports:\n  - 80\n  - 443';
    yamlOutput.placeholder = toYamlMode ? 'YAML will appear here…' : 'JSON will appear here…';
    yamlOutput.setAttribute('aria-label', toYamlMode ? 'YAML output' : 'JSON output');
  }

  function updateYaml() {
    var text = yamlInput.value;
    yamlInputMeta.textContent = formatCount(countChars(text), 'character');
    var toYamlMode = yamlMode === 'j2y';

    if (text.trim() === '') {
      yamlOutput.value = '';
      setStatus(yamlStatus, toYamlMode ? 'Paste JSON to see it as YAML.' : 'Paste YAML to see it as JSON.');
      return;
    }

    if (toYamlMode) {
      var parsed;
      try {
        parsed = JSON.parse(text);
      } catch (error) {
        yamlOutput.value = '';
        setStatus(yamlStatus, describeJsonError(error, text), 'error');
        return;
      }
      yamlOutput.value = toYaml(parsed);
      setStatus(yamlStatus, 'Converted from JSON · top level is ' + kindPhrase(parsed) + '.', 'ok');
      return;
    }

    var data;
    try {
      data = parseYaml(text);
    } catch (error) {
      yamlOutput.value = '';
      if (error && error.yamlLine) {
        setStatus(yamlStatus, 'Invalid YAML at line ' + error.yamlLine + ': ' + error.message, 'error');
      } else {
        setStatus(yamlStatus, 'Could not read this YAML: ' + (error && error.message ? error.message : 'unknown error'), 'error');
      }
      return;
    }
    yamlOutput.value = JSON.stringify(data, null, 2) + (data === null ? '' : '\n');
    setStatus(yamlStatus, 'Converted from YAML · top level is ' + kindPhrase(data) + '.', 'ok');
  }

  function kindPhrase(value) {
    var kind = Array.isArray(value) ? 'list' : (value === null ? 'value' : typeof value);
    return (/^[aeiou]/.test(kind) ? 'an ' : 'a ') + kind;
  }

  function initYaml() {
    yamlInput.addEventListener('input', updateYaml);
    yamlModeButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        var mode = button.getAttribute('data-yaml-mode');
        if (mode === yamlMode) return;
        setYamlMode(mode);
        updateYaml();
      });
    });

    $('yamlClear').addEventListener('click', function () {
      yamlInput.value = '';
      updateYaml();
      yamlInput.focus();
    });

    setYamlMode('j2y');
    updateYaml();
  }

  /* ------------------------------------------------------------------ *
   * Chmod Calculator
   * ------------------------------------------------------------------ */

  var chmodOctal = $('chmodOctal');
  var chmodOctalValue = $('chmodOctalValue');
  var chmodSymbolic = $('chmodSymbolic');
  var chmodCommand = $('chmodCommand');
  var chmodStatus = $('chmodStatus');
  var chmodBitInputs = $$('[data-chmod-bit]');
  var chmodSpecialInputs = $$('[data-chmod-special]');

  var CHMOD_BIT_VALUES = {
    ownerRead: 256,
    ownerWrite: 128,
    ownerExecute: 64,
    groupRead: 32,
    groupWrite: 16,
    groupExecute: 8,
    othersRead: 4,
    othersWrite: 2,
    othersExecute: 1
  };
  var CHMOD_SPECIAL_VALUES = {
    setuid: 2048,
    setgid: 1024,
    sticky: 512
  };

  function chmodValueFromControls() {
    var value = 0;
    chmodBitInputs.forEach(function (input) {
      if (input.checked) value |= CHMOD_BIT_VALUES[input.getAttribute('data-chmod-bit')] || 0;
    });
    chmodSpecialInputs.forEach(function (input) {
      if (input.checked) value |= CHMOD_SPECIAL_VALUES[input.getAttribute('data-chmod-special')] || 0;
    });
    return value;
  }

  function applyChmodValueToControls(value) {
    chmodBitInputs.forEach(function (input) {
      var mask = CHMOD_BIT_VALUES[input.getAttribute('data-chmod-bit')] || 0;
      input.checked = (value & mask) !== 0;
    });
    chmodSpecialInputs.forEach(function (input) {
      var mask = CHMOD_SPECIAL_VALUES[input.getAttribute('data-chmod-special')] || 0;
      input.checked = (value & mask) !== 0;
    });
  }

  function chmodParts(value) {
    return {
      special: (value >> 9) & 7,
      owner: (value >> 6) & 7,
      group: (value >> 3) & 7,
      others: value & 7
    };
  }

  function formatChmodOctal(value) {
    var parts = chmodParts(value);
    var basic = parts.owner.toString(8) + parts.group.toString(8) + parts.others.toString(8);
    return parts.special ? parts.special.toString(8) + basic : basic;
  }

  function chmodTriad(read, write, execute, special) {
    var triad = (read ? 'r' : '-') + (write ? 'w' : '-');
    if (special === 's') triad += execute ? 's' : 'S';
    else if (special === 't') triad += execute ? 't' : 'T';
    else triad += execute ? 'x' : '-';
    return triad;
  }

  function formatChmodSymbolic(value) {
    var parts = chmodParts(value);
    var owner = chmodTriad(
      !!(parts.owner & 4),
      !!(parts.owner & 2),
      !!(parts.owner & 1),
      (parts.special & 4) ? 's' : ''
    );
    var group = chmodTriad(
      !!(parts.group & 4),
      !!(parts.group & 2),
      !!(parts.group & 1),
      (parts.special & 2) ? 's' : ''
    );
    var others = chmodTriad(
      !!(parts.others & 4),
      !!(parts.others & 2),
      !!(parts.others & 1),
      (parts.special & 1) ? 't' : ''
    );
    return owner + group + others;
  }

  function updateChmodReadouts(value) {
    var octal = formatChmodOctal(value);
    chmodOctalValue.textContent = octal;
    chmodSymbolic.textContent = formatChmodSymbolic(value);
    chmodCommand.textContent = 'chmod ' + octal + ' path/to/file';
  }

  function setChmodOctalMessage(message, isError) {
    chmodOctal.classList.toggle('is-invalid', !!isError);
    if (isError) {
      setStatus(chmodStatus, message, 'error');
    } else {
      setStatus(chmodStatus, message || '');
    }
  }

  function parseChmodOctalText(raw) {
    var text = raw.trim();
    if (text === '') return { empty: true };
    if (text.length > 4) {
      return { error: 'Octal permissions use at most four digits, such as 755 or 4755.' };
    }
    for (var i = 0; i < text.length; i += 1) {
      var ch = text.charAt(i);
      if (/\s/.test(ch)) {
        return { error: 'Spaces aren’t allowed in an octal value.' };
      }
      if (ch < '0' || ch > '7') {
        return { error: '“' + ch + '” isn’t a valid octal digit. Use only 0–7.' };
      }
    }
    return { value: parseInt(text, 8) };
  }

  function onChmodControlChange() {
    var value = chmodValueFromControls();
    chmodOctal.value = formatChmodOctal(value);
    setChmodOctalMessage('');
    updateChmodReadouts(value);
  }

  function onChmodOctalInput() {
    var parsed = parseChmodOctalText(chmodOctal.value);
    if (parsed.empty) {
      setChmodOctalMessage('Enter an octal value such as 755.');
      return;
    }
    if (parsed.error) {
      setChmodOctalMessage(parsed.error, true);
      return;
    }

    setChmodOctalMessage('');
    applyChmodValueToControls(parsed.value);
    updateChmodReadouts(parsed.value);
  }

  function initChmod() {
    chmodBitInputs.concat(chmodSpecialInputs).forEach(function (input) {
      input.addEventListener('change', onChmodControlChange);
    });
    chmodOctal.addEventListener('input', onChmodOctalInput);
    onChmodControlChange();
  }

  /* ------------------------------------------------------------------ *
   * AI Helper
   * ------------------------------------------------------------------ */

  var aiInput = $('aiInput');
  var aiInputLabel = $('aiInputLabel');
  var aiInputMeta = $('aiInputMeta');
  var aiRun = $('aiRun');
  var aiRunLabel = $('aiRunLabel');
  var aiStatus = $('aiStatus');
  var aiTaskButtons = $$('[data-ai-task]');
  var aiAnswerCard = $('aiAnswerCard');
  var aiAnswer = $('aiAnswer');
  var aiAnswerMeta = $('aiAnswerMeta');
  var aiCurrentTask = 'explain';
  var aiPending = false;

  var AI_TASKS = {
    explain: {
      buttonLabel: 'Explain code',
      inputLabel: 'Code to explain',
      placeholder: 'Paste a small piece of code to explain…',
      emptyMessage: 'Paste some code to explain.',
      pendingMessage: 'Asking NVIDIA to explain this code…'
    },
    fix: {
      buttonLabel: 'Fix an error',
      inputLabel: 'Error message or broken code',
      placeholder: 'Paste the error message or the code that’s misbehaving…',
      emptyMessage: 'Paste an error message or the code that needs fixing.',
      pendingMessage: 'Asking NVIDIA what’s wrong…'
    },
    test: {
      buttonLabel: 'Write a test',
      inputLabel: 'Code to test',
      placeholder: 'Paste the code you want a test for…',
      emptyMessage: 'Paste the code you want a test for.',
      pendingMessage: 'Asking NVIDIA to write a test…'
    }
  };

  function applyAiTask(task) {
    var config = AI_TASKS[task];
    if (!config) return;
    aiCurrentTask = task;
    aiTaskButtons.forEach(function (button) {
      var active = button.getAttribute('data-ai-task') === task;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    aiInputLabel.textContent = config.inputLabel;
    aiInput.placeholder = config.placeholder;
    aiRunLabel.textContent = config.buttonLabel;
  }

  function updateAiMeta() {
    aiInputMeta.textContent = formatCount(countChars(aiInput.value), 'character');
  }

  function showAiAnswer(text, meta) {
    aiAnswer.textContent = text;
    aiAnswerMeta.textContent = meta;
    aiAnswerCard.hidden = false;
    aiAnswer.scrollTop = 0;
  }

  function askAi() {
    if (aiPending) return;
    var input = aiInput.value.trim();
    var config = AI_TASKS[aiCurrentTask];

    if (input === '') {
      setStatus(aiStatus, config.emptyMessage, 'error');
      aiInput.focus();
      return;
    }

    aiPending = true;
    aiRun.disabled = true;
    aiRun.setAttribute('aria-busy', 'true');
    setStatus(aiStatus, config.pendingMessage);
    aiAnswerCard.hidden = true;

    fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ task: aiCurrentTask, input: input })
    }).then(function (response) {
      return response.json().catch(function () { return null; }).then(function (data) {
        return { response: response, data: data };
      });
    }).then(function (result) {
      var response = result.response;
      var data = result.data;

      if (response.status === 404) {
        setStatus(aiStatus, 'The AI proxy is only available when the app runs on its server. Run or publish the app to use the AI helper.', 'error');
        return;
      }
      if (!response.ok) {
        setStatus(aiStatus, (data && data.error) || ('The AI helper returned HTTP ' + response.status + '.'), 'error');
        return;
      }
      if (!data || typeof data.answer !== 'string' || !data.answer.trim()) {
        setStatus(aiStatus, 'The AI helper returned an empty answer. Try again.', 'error');
        return;
      }

      showAiAnswer(data.answer.trim(), (data.model ? 'NVIDIA NIM · ' + data.model : 'NVIDIA NIM'));
      setStatus(aiStatus, 'Answer ready.', 'ok');
    }).catch(function () {
      setStatus(aiStatus, 'Could not reach the AI helper. Check your connection and try again.', 'error');
    }).then(function () {
      aiPending = false;
      aiRun.disabled = false;
      aiRun.removeAttribute('aria-busy');
    });
  }

  function initAi() {
    aiTaskButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        applyAiTask(button.getAttribute('data-ai-task'));
      });
    });

    aiInput.addEventListener('input', updateAiMeta);
    aiInput.addEventListener('keydown', function (event) {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        askAi();
      }
    });
    aiRun.addEventListener('click', askAi);

    applyAiTask('explain');
    updateAiMeta();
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
   * Cron Explainer
   * ------------------------------------------------------------------ */

  var cronExpression = $('cronExpression');
  var cronStatus = $('cronStatus');
  var cronResults = $('cronResults');
  var cronSentence = $('cronSentence');
  var cronNextList = $('cronNextList');
  var cronZone = $('cronZone');
  var cronPresetButtons = $$('[data-cron-preset]');
  var CRON_MAX_DAYS = 366 * 100;

  var CRON_MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  var CRON_DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var CRON_MONTH_ALIASES = {
    JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
    JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12
  };
  var CRON_DAY_ALIASES = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 };
  var CRON_FIELD_DEFS = [
    { key: 'minute', label: 'Minute', min: 0, max: 59, names: null, normalize: null },
    { key: 'hour', label: 'Hour', min: 0, max: 23, names: null, normalize: null },
    { key: 'dom', label: 'Day of month', min: 1, max: 31, names: null, normalize: null },
    { key: 'month', label: 'Month', min: 1, max: 12, names: CRON_MONTH_ALIASES, normalize: null },
    {
      key: 'dow',
      label: 'Day of week',
      min: 0,
      max: 7,
      names: CRON_DAY_ALIASES,
      normalize: function (value) { return value === 7 ? 0 : value; }
    }
  ];
  var CRON_PRESETS = {
    everyMinute: '* * * * *',
    every15: '*/15 * * * *',
    everyHour: '0 * * * *',
    weekdaysAt9: '0 9 * * 1-5',
    midnight: '0 0 * * *'
  };

  function parseCronValue(token, def) {
    if (/^\d+$/.test(token)) return parseInt(token, 10);
    var upper = token.toUpperCase();
    if (def.names && Object.prototype.hasOwnProperty.call(def.names, upper)) return def.names[upper];
    throw new Error(
      'Unsupported value “' + token + '” in the ' + def.label.toLowerCase() +
      ' field. Use numbers, names, *, lists (,), ranges (-), and steps (/).'
    );
  }

  function parseCronField(raw, def) {
    var values = {};
    var label = def.label.toLowerCase();
    var parts = raw.split(',');

    for (var p = 0; p < parts.length; p += 1) {
      var part = parts[p];
      if (part === '') {
        throw new Error('There is an empty item in the ' + label + ' field (check for a stray comma).');
      }

      var step = 1;
      var rangePart = part;
      var slash = part.indexOf('/');
      if (slash !== -1) {
        if (part.indexOf('/', slash + 1) !== -1) {
          throw new Error('Invalid step in “' + part + '” in the ' + label + ' field.');
        }
        var stepToken = part.slice(slash + 1);
        rangePart = part.slice(0, slash);
        if (!/^\d+$/.test(stepToken) || parseInt(stepToken, 10) < 1) {
          throw new Error('Step “' + stepToken + '” in the ' + label + ' field must be a whole number of at least 1.');
        }
        step = parseInt(stepToken, 10);
      }

      if (rangePart === '') {
        throw new Error('Missing value before “/” in the ' + label + ' field.');
      }

      var start;
      var end;
      if (rangePart === '*') {
        start = def.min;
        end = def.max;
      } else if (rangePart.indexOf('-') !== -1) {
        var dash = rangePart.indexOf('-');
        if (rangePart.indexOf('-', dash + 1) !== -1) {
          throw new Error('Invalid range “' + rangePart + '” in the ' + label + ' field.');
        }
        var startToken = rangePart.slice(0, dash);
        var endToken = rangePart.slice(dash + 1);
        if (!startToken || !endToken) {
          throw new Error('Incomplete range “' + rangePart + '” in the ' + label + ' field.');
        }
        start = parseCronValue(startToken, def);
        end = parseCronValue(endToken, def);
      } else {
        start = parseCronValue(rangePart, def);
        end = slash !== -1 ? def.max : start;
      }

      if (start < def.min || start > def.max) {
        throw new Error(def.label + ' value ' + start + ' is outside ' + def.min + '–' + def.max + '.');
      }
      if (end < def.min || end > def.max) {
        throw new Error(def.label + ' value ' + end + ' is outside ' + def.min + '–' + def.max + '.');
      }
      if (start > end) {
        throw new Error('Range “' + rangePart + '” in the ' + label + ' field counts backwards. Start with the smaller value.');
      }

      for (var v = start; v <= end; v += step) {
        var normalized = def.normalize ? def.normalize(v) : v;
        values[normalized] = true;
      }
    }

    return {
      raw: raw,
      restricted: raw.indexOf('*') === -1,
      values: Object.keys(values).map(Number).sort(function (a, b) { return a - b; }),
      set: values
    };
  }

  function parseCronExpression(expression) {
    var trimmed = expression.trim();
    if (trimmed === '') return { empty: true };

    var first = trimmed.split(/\s+/)[0];
    if (first.charAt(0) === '@') {
      throw new Error('Macros like “' + first + '” are not supported here. Use a five-field expression such as 0 0 * * * instead.');
    }

    var rawFields = trimmed.split(/\s+/);
    if (rawFields.length !== 5) {
      throw new Error(
        'A cron expression needs exactly five fields (minute, hour, day of month, month, day of week), but found ' +
        rawFields.length + '.'
      );
    }

    var parsed = { empty: false, raw: rawFields };
    CRON_FIELD_DEFS.forEach(function (def, index) {
      parsed[def.key] = parseCronField(rawFields[index], def);
    });
    return parsed;
  }

  function joinCronWords(items) {
    if (items.length === 0) return '';
    if (items.length === 1) return items[0];
    if (items.length === 2) return items[0] + ' and ' + items[1];
    return items.slice(0, -1).join(', ') + ', and ' + items[items.length - 1];
  }

  function summarizeCronValues(values, format) {
    var units = [];
    var i = 0;
    while (i < values.length) {
      var start = values[i];
      var end = start;
      while (i + 1 < values.length && values[i + 1] === end + 1) {
        end = values[i + 1];
        i += 1;
      }
      if (end - start >= 2) {
        units.push(format(start) + ' through ' + format(end));
      } else if (end - start === 1) {
        units.push(format(start));
        units.push(format(end));
      } else {
        units.push(format(start));
      }
      i += 1;
    }
    return joinCronWords(units);
  }

  function cronOrdinal(value) {
    var lastTwo = value % 100;
    if (lastTwo >= 11 && lastTwo <= 13) return value + 'th';
    if (value % 10 === 1) return value + 'st';
    if (value % 10 === 2) return value + 'nd';
    if (value % 10 === 3) return value + 'rd';
    return value + 'th';
  }

  function cronDomPhrase(values) {
    if (values.length === 1) return 'the ' + cronOrdinal(values[0]) + ' of the month';
    return 'days ' + summarizeCronValues(values, function (value) { return String(value); }) + ' of the month';
  }

  function cronDowPhrase(values) {
    if (values.length === 1) return CRON_DAY_NAMES[values[0]] + 's';
    if (values.length === 5 && values.indexOf(1) !== -1 && values.indexOf(2) !== -1 &&
        values.indexOf(3) !== -1 && values.indexOf(4) !== -1 && values.indexOf(5) !== -1) {
      return 'weekdays';
    }
    if (values.length === 2 && values.indexOf(0) !== -1 && values.indexOf(6) !== -1) {
      return 'weekends';
    }
    return summarizeCronValues(values, function (value) { return CRON_DAY_NAMES[value]; });
  }

  function cronDayPhrase(parsed) {
    var domValues = parsed.dom.values;
    var dowValues = parsed.dow.values;
    var domAll = domValues.length === 31;
    var dowAll = dowValues.length === 7;
    if (domAll && dowAll) return '';

    var bothRestricted = parsed.dom.restricted && parsed.dow.restricted;
    var domPhrase = domAll ? '' : cronDomPhrase(domValues);
    var dowPhrase = dowAll ? '' : cronDowPhrase(dowValues);

    if (bothRestricted) {
      if (domAll || dowAll) return '';
      return 'on ' + domPhrase + ' or on ' + dowPhrase;
    }
    if (domAll) return 'on ' + dowPhrase;
    if (dowAll) return 'on ' + domPhrase;
    return 'on ' + domPhrase + ' and on ' + dowPhrase;
  }

  function cronMonthPhrase(months) {
    if (months.length === 12) return '';
    return 'in ' + summarizeCronValues(months, function (value) { return CRON_MONTH_NAMES[value - 1]; });
  }

  function cronHourPhrase(hours) {
    if (hours.length === 1) return 'hour ' + hours[0];
    return 'hours ' + summarizeCronValues(hours, function (value) { return String(value); });
  }

  function cronTimePhrase(parsed) {
    var minutes = parsed.minute.values;
    var hours = parsed.hour.values;
    var allMinutes = minutes.length === 60;
    var allHours = hours.length === 24;
    var step = null;
    var stepMatch = /^\*\/(\d+)$/.exec(parsed.minute.raw);
    if (stepMatch) {
      var stepValue = Number(stepMatch[1]);
      if (stepValue >= 2 && stepValue < 60 && 60 % stepValue === 0) step = stepValue;
    }

    if (allMinutes && allHours) return 'Every minute';
    if (allMinutes) return 'Every minute during ' + cronHourPhrase(hours);
    if (allHours) {
      if (step) return 'Every ' + step + ' minutes';
      if (minutes.length === 1) return 'At minute ' + minutes[0] + ' of every hour';
      return 'At minutes ' + summarizeCronValues(minutes, function (value) { return String(value); }) + ' of every hour';
    }
    if (step) return 'Every ' + step + ' minutes during ' + cronHourPhrase(hours);

    if (minutes.length * hours.length <= 12) {
      var times = [];
      hours.forEach(function (hour) {
        minutes.forEach(function (minute) {
          times.push(pad(hour, 2) + ':' + pad(minute, 2));
        });
      });
      return 'At ' + joinCronWords(times);
    }

    if (minutes.length === 1) {
      return 'At minute ' + minutes[0] + ' past ' + cronHourPhrase(hours);
    }
    return 'At minutes ' + summarizeCronValues(minutes, function (value) { return String(value); }) + ' past ' + cronHourPhrase(hours);
  }

  function buildCronSentence(parsed) {
    var sentence = cronTimePhrase(parsed);
    var dayPhrase = cronDayPhrase(parsed);
    var monthPhrase = cronMonthPhrase(parsed.month.values);

    if (dayPhrase) {
      sentence += ' ' + dayPhrase;
    } else if (sentence.indexOf('At ') === 0 && sentence.indexOf('every hour') === -1) {
      sentence += ' every day';
    }
    if (monthPhrase) sentence += ' ' + monthPhrase;
    return sentence + '.';
  }

  function computeCronRuns(parsed, now) {
    var runs = [];
    var dayCursor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
    var nowTime = now.getTime();
    var bothRestricted = parsed.dom.restricted && parsed.dow.restricted;
    var minutes = parsed.minute.values;
    var hours = parsed.hour.values;

    for (var dayOffset = 0; dayOffset < CRON_MAX_DAYS && runs.length < 5; dayOffset += 1) {
      var year = dayCursor.getFullYear();
      var month = dayCursor.getMonth();
      var date = dayCursor.getDate();
      var monthAllowed = !!parsed.month.set[month + 1];
      var domMatch = !!parsed.dom.set[date];
      var dowMatch = !!parsed.dow.set[dayCursor.getDay()];
      var dayMatches = bothRestricted ? (domMatch || dowMatch) : (domMatch && dowMatch);

      if (monthAllowed && dayMatches) {
        for (var hi = 0; hi < hours.length && runs.length < 5; hi += 1) {
          for (var mi = 0; mi < minutes.length && runs.length < 5; mi += 1) {
            var hour = hours[hi];
            var minute = minutes[mi];
            var candidate = new Date(year, month, date, hour, minute, 0, 0);
            if (candidate.getFullYear() !== year || candidate.getMonth() !== month || candidate.getDate() !== date ||
                candidate.getHours() !== hour || candidate.getMinutes() !== minute) {
              continue;
            }
            if (candidate.getTime() > nowTime) runs.push(candidate);
          }
        }
      }

      dayCursor.setDate(date + 1);
    }

    return runs;
  }

  function formatCronRun(date) {
    try {
      return date.toLocaleString(undefined, {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short'
      });
    } catch (error) {
      return date.toString();
    }
  }

  function renderCronRuns(runs) {
    cronNextList.textContent = '';
    var fragment = document.createDocumentFragment();

    runs.forEach(function (date, index) {
      var item = document.createElement('li');
      item.className = 'cron-run';

      var number = document.createElement('span');
      number.className = 'cron-run-no';
      number.textContent = String(index + 1);

      var when = document.createElement('span');
      when.className = 'cron-run-when';
      when.textContent = formatCronRun(date);

      item.appendChild(number);
      item.appendChild(when);
      fragment.appendChild(item);
    });

    cronNextList.appendChild(fragment);
  }

  function runCron() {
    var expression = cronExpression.value.trim();
    if (expression === '') {
      cronResults.hidden = true;
      setStatus(cronStatus, 'Enter a five-field cron expression.');
      return;
    }

    var parsed;
    try {
      parsed = parseCronExpression(expression);
    } catch (error) {
      cronResults.hidden = true;
      setStatus(cronStatus, error && error.message ? error.message : 'That cron expression is not valid.', 'error');
      return;
    }

    var runs = computeCronRuns(parsed, new Date());
    if (runs.length === 0) {
      cronResults.hidden = true;
      setStatus(cronStatus, 'This expression does not match any real date in the next 100 years. Check the day-of-month and month fields.', 'error');
      return;
    }

    cronSentence.textContent = buildCronSentence(parsed);
    renderCronRuns(runs);
    cronResults.hidden = false;

    if (runs.length < 5) {
      setStatus(cronStatus, 'Valid expression · only ' + formatCount(runs.length, 'run time') + ' found in the next 100 years.', 'ok');
    } else {
      setStatus(cronStatus, 'Valid expression · next five runs listed below.', 'ok');
    }
  }

  function initCron() {
    var zone = '';
    try {
      zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch (error) {}
    if (zone) cronZone.textContent = 'Local time zone · ' + zone;

    cronExpression.addEventListener('input', runCron);
    cronPresetButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        var key = button.getAttribute('data-cron-preset');
        if (CRON_PRESETS[key]) {
          cronExpression.value = CRON_PRESETS[key];
          runCron();
        }
      });
    });

    runCron();
  }

  /* ------------------------------------------------------------------ *
   * NVIDIA Skill Finder
   *
   * Built on Roger 2.0's rules (DESIGN.md rev 2, layers/4-library,
   * nvidia-skill-finder skill):
   *  - the Library (the NVIDIA skills standing in Roger) is read first;
   *  - the live catalog at github.com/NVIDIA/skills is the source of truth
   *    for names, lanes and availability;
   *  - every result is labelled by where it came from: SHELF (stands in
   *    the Roger Library), CATALOG (live catalog only), UNPROVEN (could
   *    not be checked);
   *  - nothing is installed without the user's say-so.
   * ------------------------------------------------------------------ */

  var FINDER_STORAGE_KEY = 'devtoolbox-finder';
  var FINDER_CATALOG_URL = 'https://raw.githubusercontent.com/NVIDIA/skills/main/skills.sh.json';
  var FINDER_SKILL_RAW = 'https://raw.githubusercontent.com/NVIDIA/skills/main/skills/';
  var FINDER_CATALOG_PAGE = 'https://github.com/NVIDIA/skills/tree/main/skills';
  var FINDER_SOURCE_LABELS = {
    library: 'SHELF',
    catalog: 'CATALOG',
    unproven: 'UNPROVEN'
  };

  // The lanes of the NVIDIA catalog (taxonomy-routing.md), used to read
  // the question as an NVIDIA task before anything is fetched.
  var FINDER_LANES = [
    { lane: 'Agentic AI', words: ['rag', 'agent', 'agents', 'evaluation', 'eval', 'tool', 'policy', 'sandbox', 'nemoclaw', 'retriever', 'retrieval'] },
    { lane: 'Physical AI', words: ['autonomy', 'simulation', 'synthetic', 'embodied', 'omniverse', 'openusd', 'usd', 'simready', 'nurec', 'defect', 'augmentation'] },
    { lane: 'Robotics', words: ['jetson', 'jetpack', 'l4t', 'bsp', 'flash', 'flashing', 'sdk manager', 'force recovery', 'camera', 'fan', 'pinmux', 'pcie', 'carrier', 'robot', 'robotics'] },
    { lane: 'Vision AI', words: ['video', 'vision', 'deepstream', 'vss', 'tao', 'dicom', 'medical', 'imaging', 'ocr', 'detection', 'segmentation'] },
    { lane: 'Conversational AI', words: ['speech', 'voice', 'asr', 'tts', 'nmt', 'nemotron speech', 'riva', 'transcription'] },
    { lane: 'Simulation and Modeling', words: ['weather', 'climate', 'physics', 'earth2', 'sionna', 'newton', 'alcami', 'molecular'] },
    { lane: 'Data Science', words: ['cudf', 'rapids', 'pandas', 'dataframe', 'dataframes', 'cugraph', 'graph', 'numpy', 'scipy', 'parquet', 'etl', 'kumo', 'cuml'] },
    { lane: 'Training AI', words: ['training', 'train', 'distributed', 'megatron', 'mcore', 'nemo', 'finetune', 'fine-tune', 'pretrain', 'nvflare', 'federated', 'data designer'] },
    { lane: 'Inference AI', words: ['serving', 'serve', 'router', 'inference', 'dynamo', 'nim', 'triton', 'trtllm', 'disaggregated', 'kv'] },
    { lane: 'Decision Optimization', words: ['routing', 'scheduling', 'resource', 'optimization', 'cuopt', 'milp', 'linear program'] },
    { lane: 'GPU Development', words: ['cuda', 'kernel', 'kernels', 'profiling', 'nsight', 'compute-sanitizer', 'tilegym', 'cute', 'cutlass', 'nvshmem', 'nccl'] },
    { lane: 'Quantum Computing', words: ['cuda-q', 'cudaq', 'quantum', 'qubit'] },
    { lane: 'Infrastructure', words: ['cluster', 'deploy', 'deployment', 'holoscan', 'run:ai', 'runai', 'dgx', 'spark', 'k8s', 'kubernetes', 'slurm'] },
    { lane: 'Networking', words: ['doca', 'bluefield', 'dpu', 'connectx', 'rdma', 'roce', 'ethernet', 'flow', 'gpunetio', 'nic', 'network'] }
  ];

  // The products and words that make a question plausibly NVIDIA's business.
  var FINDER_NVIDIA_WORDS = [
    'nvidia', 'cuda', 'gpu', 'nims', 'nim', 'nemo', 'nemotron', 'omniverse', 'openusd', 'simready', 'isaac',
    'cuopt', 'rapids', 'cudf', 'cugraph', 'cupy', 'dynamo', 'holoscan', 'tensorrt', 'trt', 'deepstream', 'vss',
    'jetson', 'jetpack', 'l4t', 'bsp', 'tao', 'ngc', 'nvcf', 'doca', 'bluefield', 'connectx', 'dpu', 'nvflare',
    'cuda-q', 'triton', 'nvshmem', 'nccl', 'cutlass', 'tilegym', 'kumo', 'earth2', 'sionna', 'newton', 'cuml'
  ];

  var finderNeed = $('finderNeed');
  var finderKind = 'library';
  var finderRun = $('finderRun');
  var finderClear = $('finderClear');
  var finderStatus = $('finderStatus');
  var finderResults = $('finderResults');
  var finderSearching = false;

  // The live catalog, fetched once per visit: { lanes: [{title, description, skills: []}], bySkill: {slug: {lane, title}} }
  var finderCatalog = null;
  // The Roger Library index, when the page can reach it (a server behind the
  // page serves layers/4-library/shelves/nvidia-agent-skills.json); on a bare
  // preview it is null and every result is honestly labelled CATALOG.
  var finderLibrary = null;
  var finderLibraryChecked = false;

  function finderSquash(text) {
    return String(text || '').replace(/\s+/g, ' ').trim();
  }

  function finderTitle(slug) {
    return slug.split('-').map(function (part) {
      if (/^(ai|ar|vfx|afx|cudf|cugraph|cuopt|cuda|cudaq|gpu|llm|vlm|nim|nemo|nv|rg|rag|doc|cu|trt|tts|asr|i4h|ov|usd|moe|kv|cp|tp|dp|pp|gpu|hpc|api|sdk|mcp|hf|cudnn|nccl|nvshmem)$/i.test(part)) return part.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1);
    }).join(' ');
  }

  // Where does the question belong? The lane whose words it uses most.
  function finderGuessLane(question) {
    var text = ' ' + question.toLowerCase().replace(/[-\/]+/g, ' ').replace(/\s+/g, ' ') + ' ';
    var best = null;
    FINDER_LANES.forEach(function (entry) {
      var hits = 0;
      entry.words.forEach(function (word) {
        if (text.indexOf(' ' + word + ' ') !== -1) hits += 1;
        else if (text.indexOf(word) !== -1) hits += 0.5;
      });
      if (hits > 0 && (!best || hits > best.hits)) best = { lane: entry.lane, hits: hits };
    });
    return best ? best.lane : null;
  }

  function finderLooksNvidia(question) {
    var text = question.toLowerCase();
    return FINDER_NVIDIA_WORDS.some(function (word) { return text.indexOf(word) !== -1; });
  }

  function finderLoadCatalog() {
    if (finderCatalog) return Promise.resolve(finderCatalog);
    return fetch(FINDER_CATALOG_URL).then(function (response) {
      if (!response.ok) throw new Error('catalog answered ' + response.status);
      return response.json();
    }).then(function (data) {
      var bySkill = {};
      var lanes = [];
      (data.groupings || []).forEach(function (group) {
        var entry = { title: group.title || '', description: finderSquash(group.description), skills: [] };
        (group.skills || []).forEach(function (slug) {
          if (typeof slug !== 'string') return;
          entry.skills.push(slug);
          if (!bySkill[slug]) bySkill[slug] = { lane: entry.title, description: entry.description };
        });
        lanes.push(entry);
      });
      finderCatalog = { lanes: lanes, bySkill: bySkill };
      return finderCatalog;
    });
  }

  // The Roger Library shelf, when reachable: the server route reads the shelf
  // and checks each linked skill folder is really there. On a bare preview
  // with no server behind it the Library is unknown, and results say so.
  function finderLoadLibrary() {
    if (finderLibraryChecked) return Promise.resolve(finderLibrary);
    finderLibraryChecked = true;
    return fetch('/api/skills-library').then(function (response) {
      if (!response.ok) return null;
      return response.json();
    }).then(function (data) {
      if (!data || !Array.isArray(data.skills)) return null;
      var bySlug = {};
      data.skills.forEach(function (slug) { bySlug[slug] = true; });
      finderLibrary = { shelf: data.shelf || 'NVIDIA Agent Skills', bySlug: bySlug, count: data.skills.length, missing: data.missing || [] };
      return finderLibrary;
    }).catch(function () { return null; });
  }

  function finderBadge(text, kind) {
    var badge = document.createElement('span');
    badge.className = 'finder-badge' + (kind ? ' finder-badge-' + kind : '');
    badge.textContent = text;
    return badge;
  }

  // A result: one skill, with its label saying where its claim came from.
  function finderRenderList(items, emptyMessage) {
    finderResults.textContent = '';

    if (!items.length) {
      var empty = document.createElement('p');
      empty.className = 'finder-empty';
      empty.textContent = emptyMessage;
      finderResults.appendChild(empty);
      finderResults.hidden = false;
      return;
    }

    items.forEach(function (item) {
      var card = document.createElement('article');
      card.className = 'finder-item';

      var head = document.createElement('div');
      head.className = 'finder-item-head';
      var name = document.createElement('a');
      name.className = 'finder-name';
      name.href = FINDER_CATALOG_PAGE + '/' + item.slug;
      name.target = '_blank';
      name.rel = 'noopener noreferrer';
      name.textContent = item.slug;
      head.appendChild(name);
      head.appendChild(finderBadge(FINDER_SOURCE_LABELS[item.source] || 'UNPROVEN', item.source));
      card.appendChild(head);

      var desc = document.createElement('p');
      desc.className = 'finder-desc';
      desc.textContent = item.description || 'No description in the catalog yet — its SKILL.md on GitHub tells what it does.';
      card.appendChild(desc);

      var badges = document.createElement('div');
      badges.className = 'finder-badges';
      if (item.lane) badges.appendChild(finderBadge(item.lane));
      badges.appendChild(finderBadge(item.source === 'library'
        ? 'Stands in the Roger Library'
        : (item.source === 'catalog' ? 'Listed in the live NVIDIA catalog' : 'Could not be checked')));
      card.appendChild(badges);

      var actions = document.createElement('div');
      actions.className = 'finder-actions';
      var open = document.createElement('a');
      open.className = 'btn btn-ghost';
      open.href = 'https://github.com/NVIDIA/skills/tree/main/skills/' + item.slug;
      open.target = '_blank';
      open.rel = 'noopener noreferrer';
      open.textContent = 'Open SKILL.md';
      actions.appendChild(open);

      var install = document.createElement('button');
      install.type = 'button';
      install.className = 'btn btn-primary';
      install.textContent = 'Copy install command';
      install.addEventListener('click', function () {
        // The Finder skill's rule: recommend, never install without the user's say-so.
        var command = 'npx skills add nvidia/skills --skill ' + item.slug + ' --global --yes';
        copyText(command).then(function (ok) {
          showToast(ok ? 'Install command copied — run it yourself when ready' : 'Couldn’t copy automatically');
        });
      });
      actions.appendChild(install);
      card.appendChild(actions);

      finderResults.appendChild(card);
    });

    finderResults.hidden = false;
  }

  function finderRemember() {
    try {
      localStorage.setItem(FINDER_STORAGE_KEY, JSON.stringify({
        need: finderNeed.value,
        kind: finderKind
      }));
    } catch (e) {}
  }

  function finderSetKind(kind) {
    finderKind = kind === 'github' ? 'github' : (kind === 'any' ? 'any' : 'library');
    $$('.finder-kinds .segmented-btn').forEach(function (button) {
      var active = button.getAttribute('data-finder-kind') === finderKind;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function finderRestore() {
    try {
      var saved = JSON.parse(localStorage.getItem(FINDER_STORAGE_KEY) || 'null');
      if (!saved) return;
      if (saved.need) finderNeed.value = saved.need;
      if (saved.kind) finderSetKind(saved.kind);
    } catch (e) {}
  }

  // Rank catalog skills against the question, within the guessed lane first.
  function finderRank(question, lane) {
    var terms = question.toLowerCase().split(/[^a-z0-9-]+/).filter(function (word) { return word.length > 1; });
    var bySkill = finderCatalog.bySkill;
    var scored = [];
    Object.keys(bySkill).forEach(function (slug) {
      var info = bySkill[slug];
      var title = finderTitle(slug).toLowerCase();
      var text = slug + ' ' + title + ' ' + info.lane + ' ' + (info.description || '');
      text = text.toLowerCase();
      var score = 0;
      terms.forEach(function (term) {
        if (slug.toLowerCase().indexOf(term) !== -1) score += 4;
        else if (title.indexOf(term) !== -1) score += 2;
        if (text.indexOf(term) !== -1) score += 1;
      });
      if (!score) return;
      if (lane && info.lane === lane) score += 3;
      // The catalog carries the lane's description, not a per-skill one: the
      // skill's own line comes later from its SKILL.md.
      scored.push({ slug: slug, lane: info.lane, description: '', score: score });
    });
    scored.sort(function (a, b) {
      return b.score - a.score || a.slug.localeCompare(b.slug);
    });
    return scored.slice(0, 6);
  }

  // The one-line description of a skill, from its SKILL.md: the Roger Library
  // copy when the server has it, else the NVIDIA/skills copy on GitHub.
  function finderLoadDescription(slug) {
    if (finderLibrary) {
      return fetch('/api/skills-description?slug=' + encodeURIComponent(slug)).then(function (response) {
        if (!response.ok) throw new Error('no description');
        return response.json();
      }).then(function (data) { return data.description || ''; }).catch(function () { return ''; });
    }
    return fetch(FINDER_SKILL_RAW + slug + '/SKILL.md').then(function (response) {
      if (!response.ok) return '';
      return response.text();
    }).then(function (text) {
      var head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
      if (!head) return '';
      var lines = head[1].split(/\r?\n/);
      for (var i = 0; i < lines.length; i++) {
        var match = /^description:\s*(.*)$/.exec(lines[i]);
        if (!match) continue;
        var value = match[1].trim();
        if (value === '>' || value === '>-' || value === '|' || value === '|-') {
          var parts = [];
          while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) parts.push(lines[++i].trim());
          value = parts.join(' ');
        }
        return value.replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1').replace(/\s+/g, ' ').trim();
      }
      return '';
    }).catch(function () { return ''; });
  }

  function finderRunSearch() {
    if (finderSearching) return;

    var question = finderNeed.value.trim();
    if (!question) {
      setStatus(finderStatus, 'Describe the NVIDIA task or product first.', 'error');
      finderNeed.focus();
      return;
    }

    finderRemember();
    finderSearching = true;
    finderRun.disabled = true;
    finderResults.hidden = true;
    finderResults.textContent = '';

    // The Finder skill's gate: NVIDIA relevance first.
    if (!finderLooksNvidia(question) && !finderGuessLane(question)) {
      setStatus(finderStatus, 'That does not read as an NVIDIA task. The NVIDIA catalog check is for NVIDIA products, hardware, SDKs and workflows.', 'error');
      finderSearching = false;
      finderRun.disabled = false;
      return;
    }

    var lane = finderGuessLane(question);
    setStatus(finderStatus, 'Checking the Roger Library and the live NVIDIA catalog' + (lane ? ' · lane: ' + lane : '') + '…');

    Promise.all([finderLoadCatalog(), finderLoadLibrary()]).then(function (results) {
      var catalog = results[0];
      var library = results[1];
      var ranked = finderRank(question, lane);

      // Label every result by where its claim came from.
      ranked.forEach(function (item) {
        if (library && Object.prototype.hasOwnProperty.call(library.bySlug, item.slug)) item.source = 'library';
        else item.source = 'catalog';
      });

      var shelfMatches = library ? ranked.filter(function (item) { return item.source === 'library'; }) : [];
      var catalogOnly = ranked.filter(function (item) { return item.source === 'catalog'; });

      if (finderKind === 'library') ranked = shelfMatches;
      else if (finderKind === 'github') ranked = catalogOnly;

      if (!ranked.length) {
        // Nothing found: say so plainly and name what would prove it (UNPROVEN).
        var reason = finderKind === 'library' && !library
          ? 'The Roger Library shelf is not reachable from this page, so Library Mode has nothing to read here'
          : 'No NVIDIA catalog skill matched “' + question + '”';
        setStatus(finderStatus, reason + ' · UNPROVEN: what would settle it is a catalog search at ' + FINDER_CATALOG_PAGE + '.', 'error');
        finderRenderList([], 'Nothing found. Try an NVIDIA product name (Jetson, cuDF, DOCA, NeMo) or a task in an NVIDIA lane.');
        return;
      }

      var shelfCount = ranked.filter(function (item) { return item.source === 'library'; }).length;
      var summary = 'Found ' + formatCount(ranked.length, 'skill') + ' · ' + shelfCount + ' on the Roger shelf (SHELF)';
      if (shelfCount < ranked.length) summary += ', ' + (ranked.length - shelfCount) + ' from the live catalog (CATALOG)';
      setStatus(finderStatus, summary + '. Copy an install command and run it when ready.', 'ok');
      finderRenderList(ranked, '');

      // Descriptions come from each skill's SKILL.md: only the results shown.
      Promise.all(ranked.map(function (item) {
        if (item.description) return Promise.resolve();
        return finderLoadDescription(item.slug).then(function (description) {
          if (!description) return;
          item.description = description.length > 260 ? description.slice(0, 257).trimEnd() + '…' : description;
        });
      })).then(function () {
        if (finderResults.hidden) return;
        finderRenderList(ranked, '');
      });
    }).catch(function (error) {
      var detail = error && error.message ? error.message : 'the catalog could not be checked';
      setStatus(finderStatus, 'The NVIDIA catalog could not be checked (' + detail + ') · UNPROVEN: nothing is named until the catalog answers.', 'error');
      finderRenderList([], 'UNPROVEN — the catalog could not be checked. Try again, or browse ' + FINDER_CATALOG_PAGE + '.');
    }).then(function () {
      finderSearching = false;
      finderRun.disabled = false;
    });
  }

  function initFinder() {
    $$('.finder-kinds .segmented-btn').forEach(function (button) {
      button.addEventListener('click', function () {
        finderSetKind(button.getAttribute('data-finder-kind'));
        finderRemember();
      });
    });

    finderRun.addEventListener('click', finderRunSearch);
    finderNeed.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      finderRunSearch();
    });

    finderClear.addEventListener('click', function () {
      finderNeed.value = '';
      finderResults.textContent = '';
      finderResults.hidden = true;
      setStatus(finderStatus, 'Cleared. Describe the NVIDIA task to search again.');
      finderRemember();
    });

    finderRestore();
  }

  /* ------------------------------------------------------------------ *
   * Recent inputs
   * ------------------------------------------------------------------ */

  // Tools that keep no history: the finder and the AI helper send their input off the device.
  var RECENT_EXCLUDED = { finder: true, ai: true };
  var RECENT_LIMIT = 5;
  var RECENT_MAX_LENGTH = 4000;
  var RECENT_KEY = 'devtoolbox-history';
  var recentEntries = {};
  var recentCountEls = {};
  var recentStorageOk = true;
  var recentBound = false;

  // The editable field history is kept for, per tool.
  var RECENT_FIELDS = {
    json: ['jsonInput'],
    base64: ['b64Input'],
    jwt: ['jwtInput'],
    url: ['urlInput'],
    hash: ['hashInput'],
    diff: ['diffOld'],
    regex: ['regexPattern'],
    markdown: ['markdownInput'],
    base: ['baseInput'],
    lines: ['lineInput'],
    chmod: ['chmodOctal'],
    uuid: [],
    timestamp: ['tsInput', 'dateInput'],
    color: ['colorInput'],
    cron: ['cronExpression']
  };

  function recentStorageGet() {
    try {
      return window.localStorage ? window.localStorage.getItem(RECENT_KEY) : null;
    } catch (e) {
      return null;
    }
  }

  function recentSanitize(data) {
    var clean = {};
    if (!data || typeof data !== 'object') return clean;
    Object.keys(data).forEach(function (tool) {
      if (RECENT_EXCLUDED[tool] || !Object.prototype.hasOwnProperty.call(RECENT_FIELDS, tool)) return;
      var list = data[tool];
      if (!Array.isArray(list)) return;
      var values = list.filter(function (value) {
        return typeof value === 'string' && value.length > 0 && value.length <= RECENT_MAX_LENGTH;
      }).slice(0, RECENT_LIMIT);
      if (values.length) clean[tool] = values;
    });
    return clean;
  }

  function recentLoad() {
    recentStorageOk = true;
    try {
      if (!window.localStorage) throw new Error('no storage');
      var raw = recentStorageGet();
      recentEntries = raw ? recentSanitize(JSON.parse(raw)) : {};
    } catch (e) {
      recentEntries = {};
      recentStorageOk = false;
    }
  }

  function recentSave() {
    if (!recentStorageOk) return false;
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(recentEntries));
      return true;
    } catch (e) {
      recentStorageOk = false;
      return false;
    }
  }

  function recentField(tool) {
    var ids = RECENT_FIELDS[tool];
    if (!ids) return null;
    for (var i = 0; i < ids.length; i++) {
      var field = $(ids[i]);
      if (field) return field;
    }
    return null;
  }

  function recentSnippet(text) {
    var flat = String(text).replace(/\s+/g, ' ').trim();
    return flat.length > 90 ? flat.slice(0, 90) + '…' : flat;
  }

  function recentRenderBadge(tool) {
    var badge = recentCountEls[tool];
    if (!badge) return;
    var count = (recentEntries[tool] || []).length;
    badge.textContent = count ? 'Recent · ' + count : 'Clear history';
    badge.disabled = count === 0;
  }

  function recentRecord(tool, value) {
    if (RECENT_EXCLUDED[tool] || !recentEntries) return;
    var text = typeof value === 'string' ? value : '';
    if (!text || !text.trim()) return;
    if (text.length > RECENT_MAX_LENGTH) return;
    var list = recentEntries[tool] || [];
    list = list.filter(function (item) { return item !== text; });
    list.unshift(text);
    recentEntries[tool] = list.slice(0, RECENT_LIMIT);
    recentSave();
    recentRenderBadge(tool);
  }

  function recentApply(tool, entry) {
    var field = recentField(tool);
    if (!field) return;
    showTool(tool, true);
    field.value = entry;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    if (field.focus) field.focus();
    var root = $('panel-' + tool);
    var status = root && root.querySelector('.status[role="status"]');
    if (status) setStatus(status, 'Loaded a recent input.', 'ok');
  }

  function recentBurst(tool) {
    var field = recentField(tool);
    if (!field) return;
    var value = field.value;
    if (value === field.dataset.recentLast) return;
    field.dataset.recentLast = value;
    recentRecord(tool, value);
  }

  function recentBind(tool) {
    var field = recentField(tool);
    if (!field) return;
    if (field.dataset.recentBound) return;
    field.dataset.recentBound = '1';

    var timer = null;
    field.addEventListener('input', function () {
      window.clearTimeout(timer);
      timer = window.setTimeout(function () { recentBurst(tool); }, 900);
    });
    field.addEventListener('blur', function () {
      window.clearTimeout(timer);
      recentBurst(tool);
    });
    field.addEventListener('change', function () {
      window.clearTimeout(timer);
      recentBurst(tool);
    });
  }

  function recentActivate(tool) {
    if (!RECENT_FIELDS[tool]) return;

    if (!recentBound) {
      recentLoad();
      recentBind(tool);
      Object.keys(RECENT_FIELDS).forEach(function (id) {
        if (id !== tool) recentBind(id);
      });
      recentBound = true;
    } else {
      recentBind(tool);
    }

    var field = recentField(tool);
    if (field) field.dataset.recentLast = field.value;
  }

  function recentModalEntries() {
    var groups = [];
    Object.keys(RECENT_FIELDS).forEach(function (tool) {
      var list = recentEntries[tool] || [];
      if (list.length) groups.push({ tool: tool, list: list });
    });
    return groups;
  }

  function recentRenderModal() {
    var list = $('historyList');
    if (!list) return;
    list.textContent = '';
    if (!recentStorageOk) {
      var note = document.createElement('p');
      note.className = 'history-empty';
      note.textContent = 'This browser is not keeping history right now, so recent inputs cannot be saved here.';
      list.appendChild(note);
      return;
    }
    var groups = recentModalEntries();
    if (!groups.length) {
      var empty = document.createElement('p');
      empty.className = 'history-empty';
      empty.textContent = 'No recent inputs yet. Use a tool and its last few inputs will appear here.';
      list.appendChild(empty);
      return;
    }
    groups.forEach(function (group) {
      var section = document.createElement('section');
      section.className = 'history-group';
      var title = document.createElement('span');
      title.className = 'history-group-title';
      title.textContent = TOOLS[group.tool].title;
      section.appendChild(title);
      var items = document.createElement('div');
      items.className = 'history-group-items';
      group.list.forEach(function (entry) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'history-entry';
        var text = document.createElement('span');
        text.className = 'history-entry-text';
        text.textContent = recentSnippet(entry);
        button.appendChild(text);
        button.setAttribute('aria-label', 'Load a recent ' + TOOLS[group.tool].title + ' input');
        button.addEventListener('click', function () {
          recentApply(group.tool, entry);
          closeHistory(true);
        });
        items.appendChild(button);
      });
      section.appendChild(items);
      list.appendChild(section);
    });
  }

  var historyModal = $('historyModal');
  var historyOpen = $('historyOpen');
  var historyClose = $('historyClose');
  var historyClear = $('historyClear');
  var historyStatus = $('historyStatus');
  var historyDialog = historyModal ? historyModal.querySelector('.shortcuts-modal') : null;
  var historyLastFocus = null;

  function openHistory() {
    historyLastFocus = document.activeElement && document.activeElement.focus ? document.activeElement : null;
    historyModal.hidden = false;
    document.body.classList.add('has-modal');
    setStatus(historyStatus, '');
    recentRenderModal();
    historyDialog.focus();
  }

  function closeHistory(restoreFocus) {
    if (!historyModal || historyModal.hidden) return;
    historyModal.hidden = true;
    document.body.classList.remove('has-modal');
    var target = restoreFocus && historyLastFocus && document.contains(historyLastFocus)
      ? historyLastFocus
      : historyOpen;
    historyLastFocus = null;
    if (target && target.focus) target.focus();
  }

  function recentClearAll() {
    recentEntries = {};
    recentSave();
    Object.keys(recentCountEls).forEach(recentRenderBadge);
    recentRenderModal();
    setStatus(historyStatus, recentStorageOk ? 'History cleared.' : 'History cleared for this visit only — storage is unavailable.', 'ok');
  }

  function addRecentControls() {
    panels.forEach(function (panel) {
      var tool = panel.getAttribute('data-panel');
      if (!RECENT_FIELDS[tool]) return;
      var badge = document.createElement('button');
      badge.type = 'button';
      badge.className = 'chip-btn recent-badge';
      badge.setAttribute('data-recent-badge', tool);
      badge.setAttribute('aria-label', 'Show recent inputs for this tool');
      badge.disabled = true;
      badge.addEventListener('click', openHistory);
      recentCountEls[tool] = badge;

      var target = panel.querySelector('.pane-head') || panel.querySelector('.toolbar') || panel;
      if (target.classList && target.classList.contains('pane-head')) {
        target.appendChild(badge);
      } else if (target.classList && target.classList.contains('toolbar')) {
        target.appendChild(badge);
      } else {
        target.insertBefore(badge, target.firstChild);
      }
    });
  }

  function initRecent() {
    addRecentControls();
    recentLoad();
    Object.keys(recentCountEls).forEach(recentRenderBadge);

    if (!historyModal || !historyOpen) return;
    historyOpen.addEventListener('click', openHistory);
    historyClose.addEventListener('click', function () { closeHistory(true); });
    historyClear.addEventListener('click', recentClearAll);
    historyModal.addEventListener('mousedown', function (event) {
      if (event.target === historyModal) closeHistory(true);
    });
    document.addEventListener('keydown', function (event) {
      if (historyModal.hidden) return;
      if (event.key === 'Escape' || event.key === 'Esc') {
        event.preventDefault();
        closeHistory(true);
      } else if (event.key === 'Tab') {
        var focusable = $$('button, [href], [tabindex]:not([tabindex="-1"])', historyDialog).filter(function (el) {
          return !el.disabled && el.offsetParent !== null;
        });
        if (!focusable.length) return;
        var first = focusable[0];
        var last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });
  }

  /* ------------------------------------------------------------------ *
   * Export & import toolkit
   * ------------------------------------------------------------------ */

  var TOOLKIT_VERSION = 1;

  // Each tool's inputs, as the user sees them. Outputs are left out: they come back when an input is restored.
  var TOOLKIT_FIELDS = {
    json: ['jsonInput', 'jsonIndent'],
    base64: ['b64Input'],
    jwt: ['jwtInput'],
    url: ['urlInput', 'urlScope'],
    hash: ['hashInput', 'hashSha1Toggle', 'hashSha256Toggle', 'hashSha384Toggle', 'hashSha512Toggle'],
    diff: ['diffOld', 'diffNew'],
    regex: ['regexPattern', 'regexFlagG', 'regexFlagI', 'regexFlagM', 'regexFlagS', 'regexFlagU', 'regexText'],
    markdown: ['markdownInput'],
    base: ['baseInput'],
    lines: ['lineInput', 'lineSort', 'lineDedupe', 'lineTrim', 'lineDropEmpty', 'lineReverse'],
    chmod: ['chmodOctal'],
    ai: ['aiInput'],
    uuid: ['uuidCount', 'uuidUppercase', 'uuidHyphens'],
    timestamp: ['tsInput', 'dateInput'],
    color: ['colorInput'],
    cron: ['cronExpression'],
    finder: ['finderNeed']
  };

  function toolkitFieldIds() {
    var ids = [];
    Object.keys(TOOLKIT_FIELDS).forEach(function (tool) {
      ids = ids.concat(TOOLKIT_FIELDS[tool]);
    });
    return ids;
  }

  function toolkitValueOf(field) {
    var type = (field.type || '').toLowerCase();
    if (type === 'checkbox') return field.checked;
    return field.value;
  }

  // The JSON written to the file: same ids everywhere, nothing else about the page.
  function toolkitFeatures() {
    return {
      baseRadix: String(baseCurrent),
      regexFlags: regexFlagInputs.map(function (input) {
        return input.checked ? input.getAttribute('data-regex-flag') : '';
      }).join(''),
      chmodValue: formatChmodOctal(chmodValueFromControls()),
      aiTask: aiCurrentTask
    };
  }

  function toolkitSnapshot() {
    var data = {};
    toolkitFieldIds().forEach(function (id) {
      var field = $(id);
      if (!field) return;
      data[id] = toolkitValueOf(field);
    });
    return {
      app: 'Developer Toolbox',
      kind: 'toolkit',
      version: TOOLKIT_VERSION,
      exportedAt: new Date().toISOString(),
      inputs: data,
      features: toolkitFeatures()
    };
  }

  function toolkitFilename() {
    var date = new Date();
    return 'developer-toolbox-' + date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + '.json';
  }

  function toolkitStatus(message, kind) {
    setStatus($('toolkitStatus'), message, kind);
  }

  /**
   * Checks a parsed toolkit file before anything touches the page.
   * Returns { inputs } when it is usable, or { error } naming the problem.
   */
  function toolkitValidate(parsed) {
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { error: 'That file is not a toolkit: a JSON object was expected.' };
    }
    if (parsed.kind !== 'toolkit') {
      return { error: 'That JSON file is not a Developer Toolbox toolkit.' };
    }
    if (parsed.version !== undefined) {
      if (typeof parsed.version !== 'number' || parsed.version !== Math.floor(parsed.version) || parsed.version < 1) {
        return { error: 'The toolkit file has an invalid "version" value.' };
      }
      if (parsed.version > TOOLKIT_VERSION) {
        return { error: 'That toolkit came from a newer version of Developer Toolbox (format ' + parsed.version + ').' };
      }
    }
    var inputs = parsed.inputs;
    if (inputs === null || typeof inputs !== 'object' || Array.isArray(inputs)) {
      return { error: 'The toolkit file is missing its "inputs" object.' };
    }

    var known = {};
    toolkitFieldIds().forEach(function (id) { known[id] = true; });

    var clean = {};
    var keys = Object.keys(inputs);
    for (var i = 0; i < keys.length; i++) {
      var id = keys[i];
      if (!known[id]) continue;
      var field = $(id);
      var value = inputs[id];
      var isFlag = field && (field.type || '').toLowerCase() === 'checkbox';
      if (isFlag) {
        if (typeof value !== 'boolean') {
          return { error: 'The value for "' + id + '" should be true or false.' };
        }
      } else if (typeof value !== 'string') {
        return { error: 'The value for "' + id + '" should be text.' };
      }
      clean[id] = value;
    }

    var features = parsed.features;
    if (features !== undefined) {
      if (features === null || typeof features !== 'object' || Array.isArray(features)) {
        return { error: 'The toolkit file has an invalid "features" value.' };
      }
      var names = Object.keys(toolkitFeatures());
      for (var n = 0; n < names.length; n++) {
        if (!Object.prototype.hasOwnProperty.call(features, names[n])) continue;
        var feature = features[names[n]];
        if (typeof feature !== 'string') {
          return { error: 'The value for "' + names[n] + '" in features should be text.' };
        }
      }
    }
    return { inputs: clean, features: features || {} };
  }

  function toolkitApply(inputs, features) {
    var changed = 0;
    Object.keys(inputs).forEach(function (id) {
      var field = $(id);
      if (!field) return;
      var type = (field.type || '').toLowerCase();
      if (type === 'checkbox') field.checked = inputs[id];
      else field.value = inputs[id];
      changed += 1;
    });
    features = features || {};
    function has(name) { return Object.prototype.hasOwnProperty.call(features, name); }

    if (has('baseRadix') && BASE_INFO[Number(features.baseRadix)]) {
      applyBaseSelection(Number(features.baseRadix));
    }
    if (has('regexFlags')) {
      var flags = features.regexFlags;
      regexFlagInputs.forEach(function (input) {
        input.checked = flags.indexOf(input.getAttribute('data-regex-flag')) !== -1;
      });
    }
    if (has('chmodValue') && /^[0-7]{1,4}$/.test(features.chmodValue)) {
      var chmod = parseInt(features.chmodValue, 8);
      applyChmodValueToControls(chmod);
      chmodOctal.value = formatChmodOctal(chmod);
      updateChmodReadouts(chmod);
    }
    if (has('aiTask') && AI_TASKS[features.aiTask]) {
      applyAiTask(features.aiTask);
    }

    // Re-run each tool's own update so the outputs that follow from a restored input are rebuilt.
    Object.keys(inputs).forEach(function (id) {
      var field = $(id);
      if (!field) return;
      if (field.tagName === 'SELECT' || (field.type || '').toLowerCase() === 'checkbox') {
        field.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        field.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    if (changed) updateBase();
    return changed;
  }

  function toolkitExport() {
    var snapshot = toolkitSnapshot();
    var text = JSON.stringify(snapshot, null, 2);
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = toolkitFilename();
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toolkitStatus('Downloaded ' + toolkitFilename() + ' with ' + formatCount(Object.keys(snapshot.inputs).length, 'input') + '.', 'ok');
  }

  function kitReadFile(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toolkitStatus('That file is over 5 MB — it does not look like a toolkit.', 'error');
      return;
    }
    var reader = new FileReader();
    reader.onerror = function () {
      toolkitStatus('The file could not be read. Try choosing it again.', 'error');
    };
    reader.onload = function () {
      toolkitImportText(String(reader.result || ''));
    };
    reader.readAsText(file);
  }

  function toolkitImportText(text) {
    var parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      var detail = e && e.message ? e.message : 'it is not valid JSON';
      toolkitStatus('That file is not valid JSON — ' + detail + '. Nothing was changed.', 'error');
      return;
    }
    var result = toolkitValidate(parsed);
    if (result.error) {
      toolkitStatus(result.error + ' Nothing was changed.', 'error');
      return;
    }
    var count = toolkitApply(result.inputs, result.features);
    toolkitStatus('Restored ' + formatCount(count, 'input') + ' from the toolkit file.', 'ok');
    showToast('Toolkit imported');
  }

  function initToolkit() {
    var modal = $('toolkitModal');
    if (!modal) return;
    var open = $('toolkitOpen');
    var close = $('toolkitClose');
    var exportBtn = $('toolkitExport');
    var importBtn = $('toolkitImport');
    var fileInput = $('toolkitFile');
    var dialog = modal.querySelector('.shortcuts-modal');
    var lastFocus = null;

    function closeModal(restore) {
      if (modal.hidden) return;
      modal.hidden = true;
      document.body.classList.remove('has-modal');
      var target = restore && lastFocus && document.contains(lastFocus) ? lastFocus : open;
      lastFocus = null;
      if (target && target.focus) target.focus();
    }

    open.addEventListener('click', function () {
      lastFocus = document.activeElement && document.activeElement.focus ? document.activeElement : null;
      modal.hidden = false;
      document.body.classList.add('has-modal');
      toolkitStatus('');
      dialog.focus();
    });
    close.addEventListener('click', function () { closeModal(true); });
    modal.addEventListener('mousedown', function (event) {
      if (event.target === modal) closeModal(true);
    });
    exportBtn.addEventListener('click', toolkitExport);
    importBtn.addEventListener('click', function () {
      fileInput.value = '';
      fileInput.click();
    });
    fileInput.addEventListener('change', function () {
      if (fileInput.files && fileInput.files[0]) kitReadFile(fileInput.files[0]);
    });
    document.addEventListener('keydown', function (event) {
      if (modal.hidden) return;
      if (event.key === 'Escape' || event.key === 'Esc') {
        event.preventDefault();
        closeModal(true);
      } else if (event.key === 'Tab') {
        var focusable = $$('button, [href], input:not(.sr-only), select, textarea, [tabindex]:not([tabindex="-1"])', dialog)
          .filter(function (element) { return !element.disabled && element.offsetParent !== null; });
        if (!focusable.length) return;
        var first = focusable[0];
        var last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });
  }

  /* ------------------------------------------------------------------ *
   * Shareable links
   * ------------------------------------------------------------------ */

  // A link is "#<tool>" for a plain tool, or "#<tool>&s=<payload>" when it carries an input.
  // The payload is the tool's inputs as JSON, deflated (when the browser can) and base64url-encoded,
  // so it stays short for large inputs and travels safely in a URL.
  var SHARE_MAX_PAYLOAD = 200000;

  function shareToolFromHash(hash) {
    var raw = String(hash || '').replace(/^#/, '');
    var amp = raw.indexOf('&');
    var name = amp === -1 ? raw : raw.slice(0, amp);
    var payload = null;
    if (amp !== -1) {
      raw.slice(amp + 1).split('&').forEach(function (part) {
        if (part.indexOf('s=') === 0) payload = part.slice(2);
      });
    }
    return { tool: name, payload: payload };
  }

  function shareBase64Url(bytes) {
    var binary = '';
    for (var i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function shareFromBase64Url(text) {
    var padded = text.replace(/-/g, '+').replace(/_/g, '/');
    while (padded.length % 4) padded += '=';
    var binary = atob(padded);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  // Deflates `text` when the browser has CompressionStream, so a long input becomes a short link.
  // Resolves to a payload string: 'z' + base64url of the deflated bytes, or 'b' + base64url of the
  // plain UTF-8 bytes when compression is unavailable or does not help.
  function shareEncode(text) {
    var bytes = new TextEncoder().encode(text);
    var plain = 'b' + shareBase64Url(bytes);
    if (!window.CompressionStream || !window.Response) return Promise.resolve(plain);

    var stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Response(stream).arrayBuffer().then(function (buffer) {
      var packed = 'z' + shareBase64Url(new Uint8Array(buffer));
      return packed.length < plain.length ? packed : plain;
    }, function () {
      return plain;
    });
  }

  function shareDecode(payload) {
    var tag = payload.charAt(0);
    if (tag !== 'z' && tag !== 'b') return Promise.resolve(null);
    var bytes;
    try {
      bytes = shareFromBase64Url(payload.slice(1));
    } catch (e) {
      return Promise.resolve(null);
    }
    if (tag === 'b') return Promise.resolve(bytes);
    if (!window.DecompressionStream) return Promise.resolve(null);
    var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).arrayBuffer().then(function (buffer) {
      return new Uint8Array(buffer);
    }, function () {
      return null;
    });
  }

  // The inputs of the tool on screen that a link carries: the field the user types in, plus any
  // settings the toolkit export keeps for that tool.
  function sharePayloadFor(tool) {
    var data = {};
    var ids = TOOLKIT_FIELDS[tool] || [];
    ids.forEach(function (id) {
      var field = $(id);
      if (!field) return;
      var value = toolkitValueOf(field);
      data[id] = value;
    });
    return data;
  }

  // Resolves to the link for `tool`, or null when the inputs are too large to fit in a link.
  function shareLinkFor(tool) {
    var base = location.href.replace(/#.*$/, '');
    var data = sharePayloadFor(tool);
    // Keep what differs from an empty field: any text, and the checkbox state that is not its default.
    var relevant = Object.keys(data).filter(function (id) {
      var value = data[id];
      if (typeof value === 'string') return value !== '';
      var field = $(id);
      return field && value !== field.defaultChecked;
    });
    if (!relevant.length) return Promise.resolve(base + '#' + tool);

    var compact = {};
    relevant.forEach(function (id) { compact[id] = data[id]; });
    return shareEncode(JSON.stringify(compact)).then(function (encoded) {
      if (encoded.length > SHARE_MAX_PAYLOAD) return null;
      return base + '#' + tool + '&s=' + encoded;
    });
  }

  function shareCopy() {
    shareLinkFor(currentTool).then(function (link) {
      if (link === null) {
        showToast('Too much text to fit in a link — copy the toolkit file instead');
        return;
      }
      copyText(link).then(function (ok) {
        if (!ok) {
          showToast('Couldn’t copy the link automatically');
          return;
        }
        showToast('Link copied');
        var button = $('shareOpen');
        if (button) {
          button.classList.add('is-copied');
          window.setTimeout(function () { button.classList.remove('is-copied'); }, 1100);
        }
      });
    });
  }

  function shareApplyValues(tool, decoded) {
    if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) return;
    var applied = 0;
    Object.keys(decoded).forEach(function (id) {
      var field = $(id);
      if (!field) return;
      var value = decoded[id];
      var type = (field.type || '').toLowerCase();
      if (type === 'checkbox') {
        if (typeof value !== 'boolean') return;
        field.checked = value;
      } else if (typeof value === 'string') {
        field.value = value;
      } else {
        return;
      }
      applied += 1;
    });
    if (!applied) return;

    // Re-run the tool's own update so the output follows the restored input.
    Object.keys(decoded).forEach(function (id) {
      var field = $(id);
      if (!field) return;
      if (field.tagName === 'SELECT' || (field.type || '').toLowerCase() === 'checkbox') {
        field.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        field.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    if (decoded.baseInput !== undefined) updateBase();
  }

  // Opening a link with a payload fills the tool's field and lets the tool compute its output.
  function shareApplyFromHash(hash) {
    var part = shareToolFromHash(hash);
    if (!part.payload || !TOOLS[part.tool]) return;

    shareDecode(part.payload).then(function (bytes) {
      if (!bytes) return;
      var decoded;
      try {
        decoded = JSON.parse(new TextDecoder().decode(bytes));
      } catch (e) {
        return;
      }
      // A malformed payload must not stop the tool from opening: the tool is already shown.
      shareApplyValues(part.tool, decoded);
    }).catch(function () {});
  }

  function initShare() {
    var button = $('shareOpen');
    if (!button) return;
    button.addEventListener('click', shareCopy);
  }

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

  /* ------------------------------------------------------------------ *
   * Keyboard shortcuts cheatsheet
   * ------------------------------------------------------------------ */

  var shortcutsModal = $('shortcutsModal');
  var shortcutsOpen = $('shortcutsOpen');
  var shortcutsClose = $('shortcutsClose');
  var shortcutsDialog = shortcutsModal.querySelector('.shortcuts-modal');
  var shortcutsLastFocus = null;

  function openShortcuts() {
    shortcutsLastFocus = document.activeElement && document.activeElement.focus ? document.activeElement : null;
    shortcutsModal.hidden = false;
    document.body.classList.add('has-modal');
    shortcutsDialog.focus();
  }

  function closeShortcuts(restoreFocus) {
    if (shortcutsModal.hidden) return;
    shortcutsModal.hidden = true;
    document.body.classList.remove('has-modal');
    var target = restoreFocus && shortcutsLastFocus && document.contains(shortcutsLastFocus)
      ? shortcutsLastFocus
      : shortcutsOpen;
    shortcutsLastFocus = null;
    if (target && target.focus) target.focus();
  }

  function trapShortcutsTab(event) {
    if (shortcutsModal.hidden || event.key !== 'Tab') return;
    var focusable = $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', shortcutsDialog)
      .filter(function (element) { return !element.disabled && element.offsetParent !== null; });
    if (focusable.length === 0) {
      event.preventDefault();
      shortcutsDialog.focus();
      return;
    }
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === shortcutsDialog)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function initShortcuts() {
    if (!shortcutsOpen || !shortcutsModal) return;

    shortcutsOpen.addEventListener('click', openShortcuts);
    shortcutsClose.addEventListener('click', function () { closeShortcuts(true); });

    shortcutsModal.addEventListener('mousedown', function (event) {
      if (event.target === shortcutsModal) closeShortcuts(true);
    });

    document.addEventListener('keydown', function (event) {
      if (shortcutsModal.hidden) return;
      if (event.key === 'Escape' || event.key === 'Esc') {
        event.preventDefault();
        closeShortcuts(true);
      } else if (event.key === 'Tab') {
        trapShortcutsTab(event);
      }
    });
  }

  initTheme();
  initPins();
  initNavigation();
  initPalette();
  initRecent();
  initToolkit();
  initShortcuts();
  initJson();
  initBase64();
  initJwt();
  initUrl();
  initHash();
  initDiff();
  initRegex();
  initMarkdown();
  initBase();
  initLines();
  initYaml();
  initChmod();
  initAi();
  initUuid();
  initTimestamp();
  initColor();
  initCron();
  initFinder();
  initShare();
  if (pendingShareHash && pendingShareHash.indexOf('&s=') !== -1) {
    shareApplyFromHash(pendingShareHash);
    pendingShareHash = null;
  }
})();
