(() => {
  const CREATOR_CATS = new Set([
    'Video',
    'Photography',
    'Music',
    'Machine Learning',
    'Games & Comics',
    'Social',
    'Text Analysis',
    'Personality',
    'URL Shorteners',
    'Dictionaries',
  ]);

  const QUICK_ENDPOINTS = {
    'Cat Facts': { method: 'GET', url: 'https://catfact.ninja/fact', headers: '' },
    'Dogs': { method: 'GET', url: 'https://dog.ceo/api/breeds/image/random', headers: '' },
    'Open Trivia': { method: 'GET', url: 'https://opentdb.com/api.php?amount=3', headers: '' },
    'Free Dictionary': { method: 'GET', url: 'https://api.dictionaryapi.dev/api/v2/entries/en/cinema', headers: '' },
    'Open-Meteo': { method: 'GET', url: 'https://api.open-meteo.com/v1/forecast?latitude=28.61&longitude=77.21&current_weather=true', headers: '' },
    'OpenRouter': { method: 'GET', url: 'https://openrouter.ai/api/v1/models', headers: '' },
    'Postman Echo': { method: 'GET', url: 'https://postman-echo.com/get?studio=clipforge', headers: '' },
    'Pexels': { method: 'GET', url: 'https://api.pexels.com/videos/search?query=ocean&per_page=3', headers: 'Authorization: YOUR_PEXELS_KEY' },
    'Freesound': { method: 'GET', url: 'https://freesound.org/apiv2/search/text/?query=whoosh&token=YOUR_FREESOUND_KEY', headers: '' },
    'Giphy': { method: 'GET', url: 'https://api.giphy.com/v1/gifs/trending?api_key=YOUR_GIPHY_KEY&limit=3', headers: '' },
    'GitHub': { method: 'GET', url: 'https://api.github.com/repos/public-apis/public-apis', headers: 'Accept: application/vnd.github+json' },
  };

  const TESTER_PRESETS = [
    { label: 'Cat Facts — Random Fact (No Auth)', method: 'GET', url: 'https://catfact.ninja/fact', headers: '', body: '' },
    { label: 'Dogs — Random Dog Image (No Auth)', method: 'GET', url: 'https://dog.ceo/api/breeds/image/random', headers: '', body: '' },
    { label: 'Yes or No GIF Oracle (No Auth)', method: 'GET', url: 'https://yesno.wtf/api', headers: '', body: '' },
    { label: 'Useless Facts — Random Hook Fact (No Auth)', method: 'GET', url: 'https://uselessfacts.jsph.pl/api/v2/facts/random?language=en', headers: '', body: '' },
    { label: 'Open Trivia — 3 Questions (No Auth)', method: 'GET', url: 'https://opentdb.com/api.php?amount=3', headers: '', body: '' },
    { label: 'Free Dictionary — Define "cinema" (No Auth)', method: 'GET', url: 'https://api.dictionaryapi.dev/api/v2/entries/en/cinema', headers: '', body: '' },
    { label: 'Dad Jokes — Random Joke (No Auth)', method: 'GET', url: 'https://icanhazdadjoke.com/', headers: 'Accept: application/json', body: '' },
    { label: 'Chuck Norris — Random Joke (No Auth)', method: 'GET', url: 'https://api.chucknorris.io/jokes/random', headers: '', body: '' },
    { label: 'Open-Meteo — Live Weather (No Auth)', method: 'GET', url: 'https://api.open-meteo.com/v1/forecast?latitude=28.61&longitude=77.21&current_weather=true', headers: '', body: '' },
    { label: 'OpenRouter — List Models (No Auth)', method: 'GET', url: 'https://openrouter.ai/api/v1/models', headers: '', body: '' },
    { label: 'GitHub — public-apis Repo Info (No Auth)', method: 'GET', url: 'https://api.github.com/repos/public-apis/public-apis', headers: 'Accept: application/vnd.github+json', body: '' },
    { label: 'Postman Echo — GET Test (No Auth)', method: 'GET', url: 'https://postman-echo.com/get?studio=clipforge', headers: '', body: '' },
    { label: 'Postman Echo — POST JSON Test (No Auth)', method: 'POST', url: 'https://postman-echo.com/post', headers: 'Content-Type: application/json', body: '{\n  "studio": "ClipForge",\n  "feature": "Public APIs Tester"\n}' },
    { label: 'Pexels — Stock Videos Search (Needs Key)', method: 'GET', url: 'https://api.pexels.com/videos/search?query=ocean&per_page=3', headers: 'Authorization: YOUR_PEXELS_KEY', body: '' },
    { label: 'Freesound — SFX Search (Needs Key)', method: 'GET', url: 'https://freesound.org/apiv2/search/text/?query=whoosh&token=YOUR_FREESOUND_KEY', headers: '', body: '' },
    { label: 'Giphy — Trending GIFs (Needs Key)', method: 'GET', url: 'https://api.giphy.com/v1/gifs/trending?api_key=YOUR_GIPHY_KEY&limit=3', headers: '', body: '' },
  ];

  const PAGE_SIZE = 40;

  const uiState = {
    mounted: false,
    mode: 'explore', // explore | mcp | tester | saved
    query: '',
    catFilter: 'all',
    authFilter: 'all', // all | noauth | cors | https | apiKey | OAuth
    limit: PAGE_SIZE,
    mcpQuery: '',
    mcpFilter: 'all', // all | noauth | stdio | HTTP | apiKey | OAuth
    mcpLimit: PAGE_SIZE,
    lastResponseText: '',
    lastRequest: null,
    history: [],
  };

  function h() {
    return window.__cfHooks || null;
  }

  function catObj() {
    return window.PUBLIC_APIS_CATALOG || {
      meta: { apiCount: 0, categoryCount: 0, mcpCount: 0, featuredCount: 0 },
      cats: [],
      apis: [],
      mcps: [],
      featured: [],
    };
  }

  function escHtml(s) {
    const hooks = h();
    if (hooks?.esc) return hooks.esc(s);
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function notify(msg) {
    h()?.toast?.(msg);
  }

  function isSafeHttpUrl(url) {
    return /^https?:\/\//i.test(String(url || '').trim());
  }

  function getFavorites() {
    const v = h()?.getActiveVault?.();
    return Array.isArray(v?.apiFavorites) ? v.apiFavorites : [];
  }

  function getSavedKeysMap() {
    const v = h()?.getActiveVault?.();
    return (v?.apiTesterKeys && typeof v.apiTesterKeys === 'object') ? v.apiTesterKeys : {};
  }

  function isSavedUrl(url) {
    return getFavorites().some((f) => f.url === url);
  }

  function saveFavorites(nextList) {
    const hooks = h();
    const v = hooks?.getActiveVault?.();
    if (!hooks || !v) return false;
    v.apiFavorites = nextList;
    hooks.saveVault(v);
    updateSavedBadge();
    return true;
  }

  function updateSavedBadge() {
    const el = document.getElementById('paSavedCountBadge');
    if (el) el.textContent = String(getFavorites().length);
  }

  function authBadgeClass(auth) {
    if (!auth || auth === 'No') return 'ok';
    if (auth === 'apiKey') return 'warn';
    return '';
  }

  function parseMarkdownLinks(raw) {
    const links = [];
    const re = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
    let m;
    while ((m = re.exec(String(raw || ''))) !== null) {
      links.push({ label: m[1].trim(), url: m[2].trim() });
    }
    return links;
  }

  function renderInstallLinks(installRaw) {
    const links = parseMarkdownLinks(installRaw);
    if (!links.length) return '';
    return links
      .map((l) => `<button type="button" class="mini-btn" data-pa-open="${escHtml(l.url)}">${escHtml(l.label)} ↗</button>`)
      .join('');
  }

  function getFilteredApis() {
    const cat = catObj();
    const q = uiState.query.trim().toLowerCase();
    const cf = uiState.catFilter;
    const af = uiState.authFilter;

    if (cf === '__featured__') {
      const items = (cat.featured || []).map((f) => [f[0], f[1], f[2], 'apiKey', 'Yes', 'Unknown', -1, 'APILayer Featured']);
      return items.filter((item) => {
        if (q && !(`${item[0]} ${item[2]} ${item[1]}`.toLowerCase().includes(q))) return false;
        if (af === 'noauth' || af === 'cors' || af === 'OAuth') return false;
        return true;
      });
    }

    const out = [];
    for (let i = 0; i < cat.apis.length; i++) {
      const row = cat.apis[i];
      const catName = cat.cats[row[6]] || '';
      if (cf === '__creator__') {
        if (!CREATOR_CATS.has(catName)) continue;
      } else if (cf !== 'all') {
        if (String(row[6]) !== cf) continue;
      }
      if (af === 'noauth' && row[3] !== 'No') continue;
      if (af === 'cors' && row[5] !== 'Yes') continue;
      if (af === 'https' && row[4] !== 'Yes') continue;
      if (af === 'apiKey' && row[3] !== 'apiKey') continue;
      if (af === 'OAuth' && row[3] !== 'OAuth') continue;
      if (q) {
        const hay = `${row[0]} ${row[2]} ${row[1]} ${catName}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      out.push([row[0], row[1], row[2], row[3], row[4], row[5], row[6], catName]);
    }
    return out;
  }

  function getFilteredMcps() {
    const cat = catObj();
    const q = uiState.mcpQuery.trim().toLowerCase();
    const mf = uiState.mcpFilter;
    return (cat.mcps || []).filter((m) => {
      if (mf === 'noauth' && m[3] !== 'No') return false;
      if (mf === 'stdio' && !m[4].toLowerCase().includes('stdio')) return false;
      if (mf === 'HTTP' && !m[4].toLowerCase().includes('http')) return false;
      if (mf === 'apiKey' && m[3] !== 'apiKey') return false;
      if (mf === 'OAuth' && m[3] !== 'OAuth') return false;
      if (q && !`${m[0]} ${m[2]} ${m[1]} ${m[4]}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function renderExploreList() {
    const box = document.getElementById('paList');
    const countEl = document.getElementById('paResultCount');
    if (!box || !countEl) return;

    const all = getFilteredApis();
    const slice = all.slice(0, uiState.limit);
    countEl.textContent = all.length
      ? `Showing ${slice.length} of ${all.length} APIs`
      : '0 matches';

    if (!slice.length) {
      box.innerHTML = '<div class="empty-state">No matching APIs. Try clearing filters or searching another keyword.</div>';
      return;
    }

    const cards = slice.map((a) => {
      const [name, url, desc, auth, https, cors, _cidx, catName] = a;
      const saved = isSavedUrl(url);
      return `
        <div class="pa-item">
          <div class="pa-item-head">
            <div style="min-width:0">
              <div class="pa-item-title">${escHtml(name)}</div>
              <div class="pa-item-desc">${escHtml(desc)}</div>
            </div>
            <span class="pill pill-brand">${escHtml(catName)}</span>
          </div>
          <div class="pa-meta-row">
            <span class="badge ${authBadgeClass(auth)}">Auth: ${escHtml(auth)}</span>
            <span class="badge ${https === 'Yes' ? 'ok' : 'fail'}">HTTPS: ${escHtml(https)}</span>
            <span class="badge ${cors === 'Yes' ? 'ok' : ''}">CORS: ${escHtml(cors)}</span>
          </div>
          <div class="pa-actions">
            <button type="button" class="mini-btn brand" data-pa-test="${escHtml(url)}" data-pa-name="${escHtml(name)}">⚡ Test</button>
            <button type="button" class="mini-btn" data-pa-save="${escHtml(url)}" data-pa-name="${escHtml(name)}" data-pa-desc="${escHtml(desc)}" data-pa-cat="${escHtml(catName)}" data-pa-kind="api">${saved ? '★ Saved' : '☆ Save'}</button>
            <button type="button" class="mini-btn" data-pa-open="${escHtml(url)}">Docs ↗</button>
          </div>
        </div>`;
    });

    if (all.length > slice.length) {
      const rem = all.length - slice.length;
      cards.push(`<button type="button" class="secondary-btn" id="paLoadMoreBtn">Show More (+${Math.min(PAGE_SIZE, rem)} of ${rem} remaining)</button>`);
    }
    box.innerHTML = cards.join('');
  }

  function renderMcpList() {
    const box = document.getElementById('paMcpList');
    const countEl = document.getElementById('paMcpCount');
    if (!box || !countEl) return;

    const all = getFilteredMcps();
    const slice = all.slice(0, uiState.mcpLimit);
    countEl.textContent = all.length
      ? `Showing ${slice.length} of ${all.length} MCP servers`
      : '0 matching MCP servers';

    if (!slice.length) {
      box.innerHTML = '<div class="empty-state">No matching MCP servers found.</div>';
      return;
    }

    const cards = slice.map((m) => {
      const [name, url, desc, auth, transport, install] = m;
      const saved = isSavedUrl(url);
      return `
        <div class="pa-item">
          <div class="pa-item-head">
            <div style="min-width:0">
              <div class="pa-item-title">${escHtml(name)}</div>
              <div class="pa-item-desc">${escHtml(desc)}</div>
            </div>
            <span class="pill pill-cyan">MCP</span>
          </div>
          <div class="pa-meta-row">
            <span class="badge ${authBadgeClass(auth)}">Auth: ${escHtml(auth)}</span>
            <span class="badge run">${escHtml(transport || 'HTTP')}</span>
          </div>
          <div class="pa-actions">
            <button type="button" class="mini-btn" data-pa-save="${escHtml(url)}" data-pa-name="${escHtml(name)}" data-pa-desc="${escHtml(desc)}" data-pa-cat="MCP (${escHtml(transport)})" data-pa-kind="mcp">${saved ? '★ Saved' : '☆ Save'}</button>
            <button type="button" class="mini-btn" data-pa-open="${escHtml(url)}">Repo / Docs ↗</button>
            ${renderInstallLinks(install)}
          </div>
        </div>`;
    });

    if (all.length > slice.length) {
      const rem = all.length - slice.length;
      cards.push(`<button type="button" class="secondary-btn" id="paMcpLoadMoreBtn">Show More (+${Math.min(PAGE_SIZE, rem)} remaining)</button>`);
    }
    box.innerHTML = cards.join('');
  }

  function renderSavedList() {
    const box = document.getElementById('paSavedList');
    if (!box) return;
    const favs = getFavorites();
    updateSavedBadge();
    if (!favs.length) {
      box.innerHTML = '<div class="empty-state">No saved APIs yet. Tap "☆ Save" on any API or MCP server to store it inside your encrypted Vault.</div>';
      return;
    }
    box.innerHTML = favs.map((f) => `
      <div class="pa-item">
        <div class="pa-item-head">
          <div style="min-width:0">
            <div class="pa-item-title">${escHtml(f.name)}</div>
            <div class="pa-item-desc">${escHtml(f.desc || f.url)}</div>
          </div>
          <span class="pill ${f.kind === 'mcp' ? 'pill-cyan' : 'pill-brand'}">${escHtml(f.cat || 'Saved')}</span>
        </div>
        <div class="pa-actions">
          ${f.kind !== 'mcp' ? `<button type="button" class="mini-btn brand" data-pa-test="${escHtml(f.url)}" data-pa-name="${escHtml(f.name)}">⚡ Test</button>` : ''}
          <button type="button" class="mini-btn" data-pa-open="${escHtml(f.url)}">Docs ↗</button>
          <button type="button" class="mini-btn" data-pa-remove="${escHtml(f.url)}">Remove</button>
        </div>
      </div>`).join('');
  }

  function renderHistoryList() {
    const box = document.getElementById('paHistoryList');
    if (!box) return;
    if (!uiState.history.length) {
      box.innerHTML = '<div class="empty-state">No requests sent in this session yet.</div>';
      return;
    }
    box.innerHTML = uiState.history.map((item, idx) => `
      <div class="run-item" data-pa-hist="${idx}">
        <div style="min-width:0;flex:1">
          <div class="run-title" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escHtml(item.method)} ${escHtml(item.url)}</div>
          <div class="run-sub">${escHtml(item.ms)} ms • ${escHtml(item.bytes)} B</div>
        </div>
        <span class="badge ${item.ok ? 'ok' : 'fail'}">HTTP ${escHtml(item.status)}</span>
      </div>`).join('');
  }

  function parseHeadersInput(raw) {
    const txt = String(raw || '').trim();
    if (!txt) return {};
    if (txt.startsWith('{')) {
      try {
        const obj = JSON.parse(txt);
        const out = {};
        for (const [k, val] of Object.entries(obj || {})) {
          if (k) out[String(k)] = String(val ?? '');
        }
        return out;
      } catch (e) {
        throw new Error('Invalid JSON in Headers: ' + e.message);
      }
    }
    const out = {};
    for (const line of txt.split('\n')) {
      const s = line.trim();
      if (!s) continue;
      const colon = s.indexOf(':');
      if (colon <= 0) throw new Error(`Header line must be "Key: Value": ${s}`);
      out[s.slice(0, colon).trim()] = s.slice(colon + 1).trim();
    }
    return out;
  }

  function extractFirstImageUrl(obj, depth = 0) {
    if (!obj || depth > 3) return '';
    if (typeof obj === 'string') {
      return /^https:\/\/[^\s"'<>]+\.(png|jpe?g|gif|webp)(\?[^\s"'<>]*)?$/i.test(obj) ? obj : '';
    }
    if (Array.isArray(obj)) {
      for (let i = 0; i < Math.min(obj.length, 6); i++) {
        const found = extractFirstImageUrl(obj[i], depth + 1);
        if (found) return found;
      }
      return '';
    }
    if (typeof obj === 'object') {
      for (const val of Object.values(obj)) {
        const found = extractFirstImageUrl(val, depth + 1);
        if (found) return found;
      }
    }
    return '';
  }

  function toggleBodyRowVisibility() {
    const method = document.getElementById('paTestMethod')?.value || 'GET';
    const row = document.getElementById('paTestBodyRow');
    if (row) row.classList.toggle('hidden', !['POST', 'PUT', 'PATCH'].includes(method));
  }

  function openInTester(url, name) {
    setMode('tester');
    document.getElementById('mainScroll')?.scrollTo({ top: 0, behavior: 'smooth' });
    const preset = QUICK_ENDPOINTS[name];
    const mEl = document.getElementById('paTestMethod');
    const uEl = document.getElementById('paTestUrl');
    const hEl = document.getElementById('paTestHeaders');
    const bEl = document.getElementById('paTestBody');
    if (preset) {
      if (mEl) mEl.value = preset.method;
      if (uEl) uEl.value = preset.url;
      if (hEl) hEl.value = preset.headers;
      if (bEl) bEl.value = '';
      notify(`Loaded ${name} test endpoint`);
    } else {
      if (mEl) mEl.value = 'GET';
      if (uEl) uEl.value = url || '';
      if (hEl) hEl.value = 'Accept: application/json';
      if (bEl) bEl.value = '';
      notify(`Loaded ${name || 'URL'} — edit path if docs require a subpath`);
    }
    toggleBodyRowVisibility();
  }

  function toggleSaveItem(item) {
    const favs = [...getFavorites()];
    const idx = favs.findIndex((x) => x.url === item.url);
    if (idx >= 0) {
      favs.splice(idx, 1);
      saveFavorites(favs);
      notify(`Removed ${item.name} from Vault`);
    } else {
      favs.unshift(item);
      saveFavorites(favs);
      notify(`Saved ${item.name} in encrypted Vault`);
    }
    renderExploreList();
    renderMcpList();
    renderSavedList();
  }

  function buildCurlCommand(method, url, headersObj, bodyStr) {
    const parts = [`curl -X ${method} '${String(url).replace(/'/g, "'\\''")}'`];
    for (const [k, v] of Object.entries(headersObj || {})) {
      parts.push(`-H '${k}: ${String(v).replace(/'/g, "'\\''")}'`);
    }
    if (bodyStr && ['POST', 'PUT', 'PATCH'].includes(method)) {
      parts.push(`-d '${bodyStr.replace(/'/g, "'\\''")}'`);
    }
    return parts.join(' \\\n  ');
  }

  function applyVaultKeyValue(keyVal, mode) {
    const uEl = document.getElementById('paTestUrl');
    const hEl = document.getElementById('paTestHeaders');
    if (mode === 'bearer' && hEl) {
      const existing = parseSafeHeadersSilent(hEl.value);
      existing.Authorization = `Bearer ${keyVal}`;
      hEl.value = Object.entries(existing).map(([k, v]) => `${k}: ${v}`).join('\n');
      notify('Inserted Bearer Authorization header');
      return;
    }
    if (mode === 'header_raw' && hEl) {
      const existing = parseSafeHeadersSilent(hEl.value);
      existing.Authorization = keyVal;
      hEl.value = Object.entries(existing).map(([k, v]) => `${k}: ${v}`).join('\n');
      notify('Inserted Authorization header');
      return;
    }
    if (uEl) {
      const cur = uEl.value.trim();
      if (/YOUR_[A-Z0-9_]+_KEY/i.test(cur)) {
        uEl.value = cur.replace(/YOUR_[A-Z0-9_]+_KEY/gi, encodeURIComponent(keyVal));
      } else {
        const sep = cur.includes('?') ? '&' : '?';
        uEl.value = `${cur}${sep}api_key=${encodeURIComponent(keyVal)}`;
      }
      notify('Inserted key into URL');
    }
  }

  function parseSafeHeadersSilent(raw) {
    try { return parseHeadersInput(raw); } catch { return {}; }
  }

  function openKeysModal() {
    const hooks = h();
    const v = hooks?.getActiveVault?.();
    if (!hooks || !v) { notify('Unlock a workspace first'); return; }

    const saved = getSavedKeysMap();
    const entries = Object.entries(saved);

    const builtinRows = [];
    if (v.aiKey) builtinRows.push({ label: `Vault AI Key (${v.aiProvider || 'AI'})`, val: v.aiKey });
    if (v.ghToken) builtinRows.push({ label: 'Vault GitHub PAT', val: v.ghToken });

    const renderKeyRow = (label, val, removableName = '') => `
      <div class="run-item" style="cursor:default">
        <div style="min-width:0;flex:1">
          <div class="run-title">${escHtml(label)}</div>
          <div class="run-sub">Encrypted in Vault • ••••${escHtml(String(val).slice(-4))}</div>
        </div>
        <div style="display:flex;gap:4px;flex-wrap:wrap">
          <button type="button" class="mini-btn brand" data-vk-use="${escHtml(val)}" data-vk-mode="bearer">Bearer</button>
          <button type="button" class="mini-btn" data-vk-use="${escHtml(val)}" data-vk-mode="header_raw">Auth</button>
          <button type="button" class="mini-btn" data-vk-use="${escHtml(val)}" data-vk-mode="query">?key=</button>
          ${removableName ? `<button type="button" class="mini-btn" data-vk-del="${escHtml(removableName)}">✕</button>` : ''}
        </div>
      </div>`;

    const bodyHtml = `
      <p class="help-text">Keys added here are encrypted per account inside your hardware-backed AndroidKeyStore Vault.</p>
      <div class="form-row">
        <label for="paNewKeyName">Service Name (e.g. Pexels, Freesound, Giphy)</label>
        <input id="paNewKeyName" type="text" placeholder="e.g. Pexels" />
      </div>
      <div class="form-row">
        <label for="paNewKeyVal">API Key / Token</label>
        <input id="paNewKeyVal" type="password" placeholder="Paste API key…" autocomplete="off" />
      </div>
      <button type="button" class="primary-btn" id="paSaveNewKeyBtn" style="margin-bottom:12px">Encrypt &amp; Save Key to Vault</button>
      <div class="stories-list" id="paVaultKeyList">
        ${builtinRows.map((b) => renderKeyRow(b.label, b.val)).join('')}
        ${entries.map(([k, val]) => renderKeyRow(k, val, k)).join('')}
        ${!builtinRows.length && !entries.length ? '<div class="empty-state">No API keys saved yet.</div>' : ''}
      </div>`;

    hooks.openModal('Vault API Keys for Tester', 'Insert or store encrypted API keys', bodyHtml, '', true);

    const saveKeyBtn = document.getElementById('paSaveNewKeyBtn');
    if (saveKeyBtn) {
      saveKeyBtn.onclick = () => {
        const kName = (document.getElementById('paNewKeyName')?.value || '').trim();
        const kVal = (document.getElementById('paNewKeyVal')?.value || '').trim();
        if (!kName || !kVal) { notify('Enter both a service name and API key'); return; }
        const curV = hooks.getActiveVault();
        curV.apiTesterKeys = { ...(curV.apiTesterKeys || {}), [kName]: kVal };
        hooks.saveVault(curV);
        notify(`Saved ${kName} key to encrypted Vault`);
        openKeysModal();
      };
    }

    const keyListEl = document.getElementById('paVaultKeyList');
    if (keyListEl) {
      keyListEl.onclick = (ev) => {
        const target = ev.target instanceof HTMLElement ? ev.target.closest('button') : null;
        if (!target) return;
        const useVal = target.getAttribute('data-vk-use');
        if (useVal) {
          const mode = target.getAttribute('data-vk-mode') || 'bearer';
          applyVaultKeyValue(useVal, mode);
          hooks.closeModal();
          return;
        }
        const delName = target.getAttribute('data-vk-del');
        if (delName) {
          const curV = hooks.getActiveVault();
          if (curV.apiTesterKeys) {
            delete curV.apiTesterKeys[delName];
            hooks.saveVault(curV);
            notify(`Deleted ${delName}`);
            openKeysModal();
          }
        }
      };
    }
  }

  async function sendTestRequest() {
    const hooks = h();
    if (!hooks) return;
    const url = (document.getElementById('paTestUrl')?.value || '').trim();
    const method = (document.getElementById('paTestMethod')?.value || 'GET').toUpperCase();
    const headersRaw = document.getElementById('paTestHeaders')?.value || '';
    const bodyStr = document.getElementById('paTestBody')?.value || '';
    const sendBtn = document.getElementById('paSendBtn');
    const resBox = document.getElementById('paResCard');
    const statusBadge = document.getElementById('paResBadge');
    const metaEl = document.getElementById('paResMeta');
    const outEl = document.getElementById('paResBody');
    const imgBox = document.getElementById('paResImgWrap');

    if (!isSafeHttpUrl(url)) {
      notify('Enter a valid https:// or http:// URL');
      return;
    }

    let headersObj;
    try {
      headersObj = parseHeadersInput(headersRaw);
    } catch (e) {
      notify(e.message);
      return;
    }

    if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = 'Sending…'; }
    const t0 = Date.now();
    try {
      const res = await hooks.nativeFetch(url, { method, headers: headersObj, body: bodyStr });
      const ms = Date.now() - t0;
      const rawBody = String(res.body || '');
      const bytes = rawBody.length;

      uiState.lastRequest = { method, url, headersObj, bodyStr };
      uiState.lastResponseText = rawBody;
      uiState.history.unshift({
        method,
        url,
        headersRaw,
        bodyStr,
        ok: Boolean(res.ok),
        status: res.status || 0,
        ms,
        bytes,
      });
      if (uiState.history.length > 8) uiState.history.length = 8;
      renderHistoryList();

      if (resBox) resBox.classList.remove('hidden');
      if (statusBadge) {
        statusBadge.className = `badge ${res.ok ? 'ok' : 'fail'}`;
        statusBadge.textContent = res.status ? `HTTP ${res.status}` : 'Network Error';
      }
      if (metaEl) metaEl.textContent = `${ms} ms • ${bytes} chars`;

      let display = rawBody;
      let imgUrl = '';
      if (/^https:\/\/[^\s]+\.(png|jpe?g|gif|webp)(\?[^\s]*)?$/i.test(url)) {
        imgUrl = url;
        display = '(Direct image URL — preview shown below)';
      } else if (res.error && !rawBody) {
        display = `Error: ${res.error}`;
      } else {
        try {
          const parsed = JSON.parse(rawBody);
          display = JSON.stringify(parsed, null, 2);
          imgUrl = extractFirstImageUrl(parsed);
        } catch {
          if (!rawBody) display = res.ok ? '(Empty 2xx response)' : `Request failed (HTTP ${res.status || 0})`;
        }
      }

      if (outEl) {
        const clipped = display.length > 16000 ? `${display.slice(0, 16000)}\n\n… (truncated for display, full body available via Copy)` : display;
        outEl.textContent = clipped;
      }

      if (imgBox) {
        if (imgUrl && isSafeHttpUrl(imgUrl)) {
          imgBox.classList.remove('hidden');
          imgBox.innerHTML = `<img src="${escHtml(imgUrl)}" alt="API image preview" class="pa-img-preview" />`;
        } else {
          imgBox.classList.add('hidden');
          imgBox.innerHTML = '';
        }
      }
    } finally {
      if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = '⚡ Send Request'; }
    }
  }

  async function useResponseWithAi() {
    const hooks = h();
    if (!hooks) return;
    const raw = (uiState.lastResponseText || '').trim();
    if (!raw) { notify('Run an API request first'); return; }

    const snippet = raw.slice(0, 1800);
    const v = hooks.getActiveVault?.();
    if (!v?.aiKey && !['ollama', 'lmstudio'].includes(v?.aiProvider)) {
      notify('Add an AI API key in Styles & AI first');
      return;
    }

    hooks.openModal(
      'Generating Creator Hook from API Data…',
      'Using your encrypted AI provider',
      '<div class="empty-state">Turning API response into a Short script &amp; hook…</div>'
    );
    const prompt = `Turn this live API data into: 1) A 3-second scroll-stopping hook line for a YouTube Short/Reel, 2) A crisp 25-second spoken script, and 3) A short title (<=45 chars):\n\n${snippet}`;
    const res = await hooks.runDirectAiPrompt(prompt);
    if (!res.ok) {
      hooks.openModal('AI Error', 'Check provider key in Styles & AI', `<div class="log-box log-err">${escHtml(res.error)}</div>`);
      return;
    }
    const foot = `<button type="button" class="primary-btn" id="paCopyAiScriptBtn">Copy Script</button>`;
    hooks.openModal('AI Script from API Data', 'Ready for Shorts / 3D Stories', `<div class="log-box">${escHtml(res.text)}</div>`, foot);
    const copyBtn = document.getElementById('paCopyAiScriptBtn');
    if (copyBtn) copyBtn.onclick = () => hooks.copyText('AI Script', res.text);
  }

  function setMode(mode) {
    uiState.mode = mode;
    document.querySelectorAll('[data-pa-mode]').forEach((btn) => {
      btn.classList.toggle('on', btn.getAttribute('data-pa-mode') === mode);
    });
    const map = {
      explore: 'paExploreView',
      mcp: 'paMcpView',
      tester: 'paTesterView',
      saved: 'paSavedView',
    };
    Object.entries(map).forEach(([k, id]) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('hidden', k !== mode);
    });
    if (mode === 'saved') renderSavedList();
  }

  function mountUi() {
    const root = document.getElementById('studioSubApis');
    if (!root || uiState.mounted) return;
    uiState.mounted = true;

    const cat = catObj();
    const catCounts = new Array(cat.cats.length).fill(0);
    for (let i = 0; i < cat.apis.length; i++) {
      catCounts[cat.apis[i][6]] = (catCounts[cat.apis[i][6]] || 0) + 1;
    }

    const catOptions = [
      `<option value="all">All Categories (${cat.apis.length.toLocaleString()})</option>`,
      `<option value="__creator__">★ Creator Picks (Video, Photo, Music, AI, Games)</option>`,
      `<option value="__featured__">⚡ APILayer Featured (${cat.featured.length})</option>`,
      ...cat.cats.map((c, idx) => `<option value="${idx}">${escHtml(c)} (${catCounts[idx] || 0})</option>`),
    ].join('');

    const presetOptions = [
      `<option value="">— Pick a Ready-to-Run API Preset —</option>`,
      ...TESTER_PRESETS.map((p, i) => `<option value="${i}">${escHtml(p.label)}</option>`),
    ].join('');

    root.innerHTML = `
      <div class="card">
        <div class="card-title-row">
          <h2>Public APIs Hub &amp; Live Tester</h2>
          <span class="badge ok">${cat.apis.length.toLocaleString()} APIs • ${cat.mcps.length} MCP</span>
        </div>
        <p class="help-text">
          Offline directory from <code>public-apis/public-apis</code> (${cat.cats.length} categories). Test any endpoint directly in-app without CORS limits, and store API keys in your encrypted Vault.
        </p>
        <div class="utabs" role="tablist">
          <button type="button" class="utab on" data-pa-mode="explore">Explore</button>
          <button type="button" class="utab" data-pa-mode="mcp">MCP (${cat.mcps.length})</button>
          <button type="button" class="utab" data-pa-mode="tester">Live Tester</button>
          <button type="button" class="utab" data-pa-mode="saved">Saved (<span id="paSavedCountBadge">0</span>)</button>
        </div>
      </div>

      <!-- EXPLORE VIEW -->
      <div id="paExploreView" class="pa-stack">
        <div class="card">
          <div class="secret-wrap" style="margin-bottom:8px">
            <input id="paSearchInput" type="search" placeholder="Search ${cat.apis.length.toLocaleString()} APIs (e.g. pexels, trivia, weather, ocr)…" class="pa-input" />
            <button type="button" class="mini-btn" id="paClearSearchBtn" title="Clear">✕</button>
          </div>
          <div class="form-row">
            <select id="paCatSelect">${catOptions}</select>
          </div>
          <div class="streamer-chips" id="paAuthChips">
            <button type="button" class="filter-chip on" data-pa-auth="all">All</button>
            <button type="button" class="filter-chip" data-pa-auth="noauth">No Auth</button>
            <button type="button" class="filter-chip" data-pa-auth="cors">CORS: Yes</button>
            <button type="button" class="filter-chip" data-pa-auth="https">HTTPS</button>
            <button type="button" class="filter-chip" data-pa-auth="apiKey">apiKey</button>
            <button type="button" class="filter-chip" data-pa-auth="OAuth">OAuth</button>
          </div>
          <div class="card-title-row" style="margin-bottom:8px">
            <span class="muted" id="paResultCount"></span>
            <button type="button" class="mini-btn" id="paResetFiltersBtn">Reset</button>
          </div>
          <div id="paList" class="pa-list"></div>
        </div>
      </div>

      <!-- MCP SERVERS VIEW -->
      <div id="paMcpView" class="pa-stack hidden">
        <div class="card">
          <div class="secret-wrap" style="margin-bottom:8px">
            <input id="paMcpSearchInput" type="search" placeholder="Search ${cat.mcps.length} MCP servers for AI agents…" class="pa-input" />
            <button type="button" class="mini-btn" id="paMcpClearBtn">✕</button>
          </div>
          <div class="streamer-chips" id="paMcpChips">
            <button type="button" class="filter-chip on" data-pa-mcp="all">All</button>
            <button type="button" class="filter-chip" data-pa-mcp="noauth">No Auth</button>
            <button type="button" class="filter-chip" data-pa-mcp="HTTP">HTTP</button>
            <button type="button" class="filter-chip" data-pa-mcp="stdio">stdio</button>
            <button type="button" class="filter-chip" data-pa-mcp="apiKey">apiKey</button>
            <button type="button" class="filter-chip" data-pa-mcp="OAuth">OAuth</button>
          </div>
          <div class="muted" id="paMcpCount" style="margin-bottom:8px"></div>
          <div id="paMcpList" class="pa-list"></div>
        </div>
      </div>

      <!-- LIVE API TESTER VIEW -->
      <div id="paTesterView" class="pa-stack hidden">
        <div class="card">
          <div class="card-title-row">
            <h2>Live HTTP Request Runner</h2>
            <button type="button" class="mini-btn brand" id="paManageKeysBtn">🔑 Vault Keys</button>
          </div>
          <div class="form-row">
            <label for="paPresetSelect">Quick Presets (1-Tap Test)</label>
            <select id="paPresetSelect">${presetOptions}</select>
          </div>
          <div class="pa-url-row">
            <select id="paTestMethod" class="pa-method-select">
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
              <option value="PATCH">PATCH</option>
              <option value="DELETE">DELETE</option>
              <option value="HEAD">HEAD</option>
            </select>
            <input id="paTestUrl" type="url" placeholder="https://catfact.ninja/fact" class="pa-input" style="flex:1" />
          </div>
          <div class="form-row">
            <label for="paTestHeaders">
              <span>Headers (Key: Value per line or JSON)</span>
              <button type="button" class="mini-btn" id="paAddJsonHdrBtn">+ JSON Header</button>
            </label>
            <textarea id="paTestHeaders" rows="2" placeholder="Accept: application/json"></textarea>
          </div>
          <div class="form-row hidden" id="paTestBodyRow">
            <label for="paTestBody">Request Body (JSON / Text)</label>
            <textarea id="paTestBody" rows="3" placeholder='{"key": "value"}'></textarea>
          </div>
          <button type="button" class="primary-btn" id="paSendBtn">⚡ Send Request</button>
        </div>

        <div class="card hidden" id="paResCard">
          <div class="card-title-row">
            <h2>Response</h2>
            <div style="display:flex;gap:6px;align-items:center">
              <span class="muted" id="paResMeta"></span>
              <span class="badge" id="paResBadge">—</span>
            </div>
          </div>
          <div id="paResImgWrap" class="hidden" style="margin-bottom:10px;text-align:center"></div>
          <div id="paResBody" class="log-box"></div>
          <div class="btn-row" style="margin-top:10px">
            <button type="button" class="secondary-btn" id="paCopyResBtn">📋 Copy Body</button>
            <button type="button" class="secondary-btn" id="paCopyCurlBtn">⌘ Copy cURL</button>
            <button type="button" class="primary-btn" id="paAiFromResBtn">✨ AI Hook</button>
          </div>
        </div>

        <div class="card">
          <div class="card-title-row">
            <h2>Session Request History</h2>
            <button type="button" class="mini-btn" id="paClearHistBtn">Clear</button>
          </div>
          <div id="paHistoryList" class="runs-list"></div>
        </div>
      </div>

      <!-- SAVED BOOKMARKS VIEW -->
      <div id="paSavedView" class="pa-stack hidden">
        <div class="card">
          <div class="card-title-row">
            <h2>Saved APIs &amp; MCP Servers</h2>
            <span class="badge ok">Encrypted in Vault</span>
          </div>
          <div id="paSavedList" class="pa-list"></div>
        </div>
      </div>
    `;

    // Wire events cleanly using delegation and direct listeners
    let searchTimer = null;
    document.getElementById('paSearchInput').addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        uiState.query = e.target.value || '';
        uiState.limit = PAGE_SIZE;
        renderExploreList();
      }, 110);
    });

    document.getElementById('paClearSearchBtn').addEventListener('click', () => {
      const inp = document.getElementById('paSearchInput');
      if (inp) inp.value = '';
      uiState.query = '';
      uiState.limit = PAGE_SIZE;
      renderExploreList();
    });

    document.getElementById('paCatSelect').addEventListener('change', (e) => {
      uiState.catFilter = e.target.value || 'all';
      uiState.limit = PAGE_SIZE;
      renderExploreList();
    });

    document.getElementById('paResetFiltersBtn').addEventListener('click', () => {
      uiState.query = '';
      uiState.catFilter = 'all';
      uiState.authFilter = 'all';
      uiState.limit = PAGE_SIZE;
      document.getElementById('paSearchInput').value = '';
      document.getElementById('paCatSelect').value = 'all';
      document.querySelectorAll('#paAuthChips .filter-chip').forEach((c) => {
        c.classList.toggle('on', c.getAttribute('data-pa-auth') === 'all');
      });
      renderExploreList();
    });

    let mcpTimer = null;
    document.getElementById('paMcpSearchInput').addEventListener('input', (e) => {
      clearTimeout(mcpTimer);
      mcpTimer = setTimeout(() => {
        uiState.mcpQuery = e.target.value || '';
        uiState.mcpLimit = PAGE_SIZE;
        renderMcpList();
      }, 110);
    });

    document.getElementById('paMcpClearBtn').addEventListener('click', () => {
      document.getElementById('paMcpSearchInput').value = '';
      uiState.mcpQuery = '';
      uiState.mcpLimit = PAGE_SIZE;
      renderMcpList();
    });

    document.getElementById('paPresetSelect').addEventListener('change', (e) => {
      const idx = parseInt(e.target.value, 10);
      if (Number.isNaN(idx) || !TESTER_PRESETS[idx]) return;
      const p = TESTER_PRESETS[idx];
      document.getElementById('paTestMethod').value = p.method;
      document.getElementById('paTestUrl').value = p.url;
      document.getElementById('paTestHeaders').value = p.headers;
      document.getElementById('paTestBody').value = p.body;
      toggleBodyRowVisibility();
    });

    document.getElementById('paTestMethod').addEventListener('change', toggleBodyRowVisibility);
    document.getElementById('paManageKeysBtn').addEventListener('click', openKeysModal);
    document.getElementById('paAddJsonHdrBtn').addEventListener('click', () => {
      const hEl = document.getElementById('paTestHeaders');
      if (!hEl) return;
      const existing = parseSafeHeadersSilent(hEl.value);
      existing['Content-Type'] = 'application/json';
      existing.Accept = 'application/json';
      hEl.value = Object.entries(existing).map(([k, v]) => `${k}: ${v}`).join('\n');
    });
    document.getElementById('paSendBtn').addEventListener('click', sendTestRequest);
    document.getElementById('paCopyResBtn').addEventListener('click', () => {
      if (!uiState.lastResponseText) { notify('Nothing to copy yet'); return; }
      h()?.copyText?.('API Response', uiState.lastResponseText);
    });
    document.getElementById('paCopyCurlBtn').addEventListener('click', () => {
      if (!uiState.lastRequest) { notify('Send a request first'); return; }
      const { method, url, headersObj, bodyStr } = uiState.lastRequest;
      h()?.copyText?.('cURL Command', buildCurlCommand(method, url, headersObj, bodyStr));
    });
    document.getElementById('paAiFromResBtn').addEventListener('click', useResponseWithAi);
    document.getElementById('paClearHistBtn').addEventListener('click', () => {
      uiState.history = [];
      renderHistoryList();
    });

    root.addEventListener('click', (ev) => {
      const el = ev.target instanceof HTMLElement ? ev.target.closest('button, [data-pa-hist]') : null;
      if (!el) return;

      const mode = el.getAttribute('data-pa-mode');
      if (mode) { setMode(mode); return; }

      const authF = el.getAttribute('data-pa-auth');
      if (authF) {
        uiState.authFilter = authF;
        uiState.limit = PAGE_SIZE;
        document.querySelectorAll('#paAuthChips .filter-chip').forEach((c) => {
          c.classList.toggle('on', c.getAttribute('data-pa-auth') === authF);
        });
        renderExploreList();
        return;
      }

      const mcpF = el.getAttribute('data-pa-mcp');
      if (mcpF) {
        uiState.mcpFilter = mcpF;
        uiState.mcpLimit = PAGE_SIZE;
        document.querySelectorAll('#paMcpChips .filter-chip').forEach((c) => {
          c.classList.toggle('on', c.getAttribute('data-pa-mcp') === mcpF);
        });
        renderMcpList();
        return;
      }

      if (el.id === 'paLoadMoreBtn') {
        uiState.limit += PAGE_SIZE;
        renderExploreList();
        return;
      }
      if (el.id === 'paMcpLoadMoreBtn') {
        uiState.mcpLimit += PAGE_SIZE;
        renderMcpList();
        return;
      }

      const testUrl = el.getAttribute('data-pa-test');
      if (testUrl) {
        openInTester(testUrl, el.getAttribute('data-pa-name') || '');
        return;
      }

      const saveUrl = el.getAttribute('data-pa-save');
      if (saveUrl) {
        toggleSaveItem({
          url: saveUrl,
          name: el.getAttribute('data-pa-name') || saveUrl,
          desc: el.getAttribute('data-pa-desc') || '',
          cat: el.getAttribute('data-pa-cat') || 'API',
          kind: el.getAttribute('data-pa-kind') || 'api',
        });
        return;
      }

      const remUrl = el.getAttribute('data-pa-remove');
      if (remUrl) {
        saveFavorites(getFavorites().filter((x) => x.url !== remUrl));
        renderExploreList();
        renderMcpList();
        renderSavedList();
        notify('Removed from Saved');
        return;
      }

      const openUrl = el.getAttribute('data-pa-open');
      if (openUrl && isSafeHttpUrl(openUrl)) {
        window.app?.openExternal?.(openUrl);
        return;
      }

      const histIdx = el.getAttribute('data-pa-hist');
      if (histIdx !== null) {
        const item = uiState.history[parseInt(histIdx, 10)];
        if (item) {
          document.getElementById('paTestMethod').value = item.method;
          document.getElementById('paTestUrl').value = item.url;
          document.getElementById('paTestHeaders').value = item.headersRaw || '';
          document.getElementById('paTestBody').value = item.bodyStr || '';
          toggleBodyRowVisibility();
          notify('Loaded request from history');
        }
      }
    });

    // Default initial test URL for convenience
    const urlInput = document.getElementById('paTestUrl');
    if (urlInput && !urlInput.value) urlInput.value = 'https://catfact.ninja/fact';

    renderExploreList();
    renderMcpList();
    renderHistoryList();
    renderSavedList();
  }

  window.__cfPublicApis = {
    onOpenSubtab() {
      mountUi();
      updateSavedBadge();
    },
    onWorkspaceEnter() {
      if (uiState.mounted) {
        updateSavedBadge();
        renderExploreList();
        renderMcpList();
        renderSavedList();
      }
    },
    onSessionLock() {
      uiState.history = [];
      uiState.lastResponseText = '';
      uiState.lastRequest = null;
      const resCard = document.getElementById('paResCard');
      if (resCard) resCard.classList.add('hidden');
      const resBody = document.getElementById('paResBody');
      if (resBody) resBody.textContent = '';
      const hdrs = document.getElementById('paTestHeaders');
      if (hdrs) hdrs.value = '';
      const bdy = document.getElementById('paTestBody');
      if (bdy) bdy.value = '';
      if (uiState.mounted) {
        renderHistoryList();
        updateSavedBadge();
      }
    },
  };
})();
