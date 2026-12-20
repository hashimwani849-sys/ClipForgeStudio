(() => {
  const pendingHttp = new Map();
  let reqSeq = 1;

  window.__nativeHttpCallback = (reqId, payload) => {
    const resolver = pendingHttp.get(reqId);
    if (resolver) {
      pendingHttp.delete(reqId);
      resolver(payload);
    }
  };

  function hasBridge() {
    return typeof window.ClipForgeBridge !== 'undefined';
  }

  function toast(msg) {
    if (hasBridge()) window.ClipForgeBridge.showToast(String(msg));
    else showBanner(String(msg), true);
  }

  function setShield(enabled) {
    if (hasBridge() && window.ClipForgeBridge.setPrivacyShield) {
      window.ClipForgeBridge.setPrivacyShield(Boolean(enabled));
    }
  }

  function nativeFetch(url, { method = 'GET', headers = {}, body = '' } = {}) {
    if (hasBridge()) {
      const id = 'r_' + (reqSeq++);
      return new Promise((resolve) => {
        pendingHttp.set(id, resolve);
        window.ClipForgeBridge.httpRequest(id, url, method, JSON.stringify(headers), body || '');
      });
    }
    return fetch(url, { method, headers, body: body || undefined })
      .then(async (res) => ({ ok: res.ok, status: res.status, body: await res.text() }))
      .catch((e) => ({ ok: false, status: 0, error: e.message, body: '' }));
  }

  function nativeSyncSecrets(repo, ghToken, secretsMap) {
    if (!hasBridge() || !window.ClipForgeBridge.syncGitHubSecrets) {
      return Promise.resolve({ ok: false, error: 'Libsodium sync runs inside the Android APK.' });
    }
    const id = 's_' + (reqSeq++);
    return new Promise((resolve) => {
      pendingHttp.set(id, resolve);
      window.ClipForgeBridge.syncGitHubSecrets(id, repo, ghToken, JSON.stringify(secretsMap));
    });
  }

  const AI_PROVIDERS = [
    { id: 'gemini', name: 'Google Gemini (Free tier)', base: 'https://generativelanguage.googleapis.com/v1beta', kind: 'gemini', keyUrl: 'https://aistudio.google.com/apikey', defModel: 'gemini-2.5-flash' },
    { id: 'groq', name: 'Groq (Free tier • Ultra-fast)', base: 'https://api.groq.com/openai/v1', kind: 'openai', keyUrl: 'https://console.groq.com/keys', defModel: 'llama-3.3-70b-versatile' },
    { id: 'openrouter', name: 'OpenRouter (:free models)', base: 'https://openrouter.ai/api/v1', kind: 'openai', keyUrl: 'https://openrouter.ai/keys', defModel: 'google/gemini-2.5-flash' },
    { id: 'openai', name: 'OpenAI (GPT-4o / GPT-5)', base: 'https://api.openai.com/v1', kind: 'openai', keyUrl: 'https://platform.openai.com/api-keys', defModel: 'gpt-4o-mini' },
    { id: 'xai', name: 'Grok (xAI)', base: 'https://api.x.ai/v1', kind: 'openai', keyUrl: 'https://console.x.ai', defModel: 'grok-4' },
    { id: 'anthropic', name: 'Anthropic Claude', base: 'https://api.anthropic.com/v1', kind: 'anthropic', keyUrl: 'https://console.anthropic.com', defModel: 'claude-3-5-sonnet-latest' },
    { id: 'deepseek', name: 'DeepSeek', base: 'https://api.deepseek.com/v1', kind: 'openai', keyUrl: 'https://platform.deepseek.com/api_keys', defModel: 'deepseek-chat' },
    { id: 'mistral', name: 'Mistral AI (Free trial tier)', base: 'https://api.mistral.ai/v1', kind: 'openai', keyUrl: 'https://console.mistral.ai/api-keys', defModel: 'mistral-small-latest' },
    { id: 'nvidia', name: 'NVIDIA NIM (Free dev)', base: 'https://integrate.api.nvidia.com/v1', kind: 'openai', keyUrl: 'https://build.nvidia.com', defModel: 'meta/llama-3.1-70b-instruct' },
    { id: 'cerebras', name: 'Cerebras', base: 'https://api.cerebras.ai/v1', kind: 'openai', keyUrl: 'https://cloud.cerebras.ai', defModel: 'llama3.3-70b' },
    { id: 'together', name: 'Together AI', base: 'https://api.together.xyz/v1', kind: 'openai', keyUrl: 'https://api.together.ai/settings/api-keys', defModel: '' },
    { id: 'fireworks', name: 'Fireworks AI', base: 'https://api.fireworks.ai/inference/v1', kind: 'openai', keyUrl: 'https://fireworks.ai/account/api-keys', defModel: '' },
    { id: 'moonshot', name: 'Moonshot (Kimi)', base: 'https://api.moonshot.ai/v1', kind: 'openai', keyUrl: 'https://platform.moonshot.ai/console/api-keys', defModel: '' },
    { id: 'qwen', name: 'Qwen (Alibaba)', base: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', kind: 'openai', keyUrl: 'https://bailian.console.alibabacloud.com', defModel: 'qwen-plus' },
    { id: 'ollama', name: 'Ollama (Local • No Key)', base: 'http://127.0.0.1:11434/v1', kind: 'openai', keyUrl: 'https://ollama.com', defModel: 'llama3.1' },
    { id: 'lmstudio', name: 'LM Studio (Local • No Key)', base: 'http://127.0.0.1:1234/v1', kind: 'openai', keyUrl: 'https://lmstudio.ai', defModel: '' },
    { id: 'custom', name: 'Custom (OpenAI-compatible)', base: '', kind: 'openai', keyUrl: '', defModel: '' },
  ];

  const CAP_PRESETS = {
    classic: { label: 'Classic Pop', size: 22, color: '#FFFFFF', hi: '#FFF000', bg: 'transparent', shadow: '0 2px 6px rgba(0,0,0,0.85)', per: 3, upper: true },
    bigword: { label: 'Big Word', size: 28, color: '#FFFFFF', hi: '#FF8B33', bg: 'transparent', shadow: '0 3px 10px rgba(0,0,0,0.9)', per: 1, upper: true },
    subtitle: { label: 'Clean Subtitle', size: 17, color: '#F8FAFC', hi: '#F8FAFC', bg: 'rgba(0,0,0,0.55)', shadow: 'none', per: 5, upper: false },
    boxed: { label: 'Boxed Minimal', size: 19, color: '#FFFFFF', hi: '#FF8B33', bg: '#1E1612', shadow: 'none', per: 3, upper: true },
    hype: { label: 'Gaming Hype', size: 24, color: '#FFFFFF', hi: '#22D3EE', bg: 'transparent', shadow: '0 2px 10px rgba(6,182,212,0.55)', per: 2, upper: true },
  };

  const BUILTIN_STREAMERS = [
    { login: 'ironmouse', plat: 'twitch', cat: 'vtuber', label: 'Ironmouse • VTuber' },
    { login: 'cdawgva', plat: 'twitch', cat: 'vtuber', label: 'CDawgVA • Variety' },
    { login: 'vedal987', plat: 'twitch', cat: 'vtuber', label: 'Neuro-sama / Vedal • VTuber' },
    { login: 'shylily', plat: 'twitch', cat: 'vtuber', label: 'Shylily • VTuber' },
    { login: 'emiru', plat: 'twitch', cat: 'variety', label: 'Emiru • Gaming / Cosplay' },
    { login: 'valkyrae', plat: 'twitch', cat: 'variety', label: 'Valkyrae • Variety' },
    { login: 'caseoh_', plat: 'twitch', cat: 'variety', label: 'CaseOh • Horror / Reactions' },
    { login: 'kaicenat', plat: 'twitch', cat: 'variety', label: 'Kai Cenat • IRL / Gaming' },
    { login: 'ishowspeed', plat: 'youtube', cat: 'variety', label: 'IShowSpeed • IRL / Variety' },
    { login: 'jynxzi', plat: 'twitch', cat: 'fps', label: 'Jynxzi • R6 Siege' },
    { login: 'ohnepixel', plat: 'twitch', cat: 'fps', label: 'ohnePixel • CS2' },
    { login: 'xqc', plat: 'kick', cat: 'variety', label: 'xQc • Kick / Twitch' },
  ];

  function istParts(dateObj = new Date()) {
    const d = new Date(dateObj.getTime() + 19800000);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mi = String(d.getUTCMinutes()).padStart(2, '0');
    const h24 = d.getUTCHours();
    const ampm = h24 >= 12 ? 'PM' : 'AM';
    const h12 = (h24 % 12) || 12;
    return {
      dateStr: `${yyyy}-${mm}-${dd}`,
      time24: `${hh}:${mi}`,
      shortLabel: `${mm}-${dd} ${h12}:${mi} ${ampm}`,
    };
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtNum(n) {
    return (Number(n) || 0).toLocaleString('en-US');
  }

  function sanitizeJsonPaste(raw) {
    return String(raw || '')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
  }

  function ghErrMsg(res) {
    try {
      const j = JSON.parse(res.body || '{}');
      const msg = j.message || j.error?.message || (typeof j.error === 'string' ? j.error : '');
      if (msg) return `${msg} (HTTP ${res.status})`;
    } catch {}
    return res.error ? `${res.error} (HTTP ${res.status})` : `HTTP ${res.status}`;
  }

  function parseRssXml(xmlText, channelTag) {
    const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
    return Array.from(doc.getElementsByTagName('entry')).map((e) => {
      const vidNode = e.getElementsByTagName('yt:videoId')[0] || e.getElementsByTagName('videoId')[0];
      const titleNode = e.getElementsByTagName('title')[0];
      const pubNode = e.getElementsByTagName('published')[0];
      const statNode = e.getElementsByTagName('media:statistics')[0] || e.getElementsByTagName('statistics')[0];
      const linkNode = e.getElementsByTagName('link')[0];
      const vid = vidNode ? vidNode.textContent.trim() : '';
      const title = titleNode ? titleNode.textContent.trim() : 'Untitled';
      const pubIso = pubNode ? pubNode.textContent.trim() : '';
      const views = statNode ? parseInt(statNode.getAttribute('views') || '0', 10) : 0;
      const url = (linkNode && linkNode.getAttribute('href')) || (vid ? `https://youtube.com/shorts/${vid}` : '');
      const pubDate = pubIso ? new Date(pubIso) : new Date(0);
      return {
        channel: channelTag,
        id: vid,
        title,
        views,
        url,
        thumb: vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : '',
        publishedMs: pubDate.getTime(),
        ist: istParts(pubDate),
      };
    });
  }

  function showBanner(msg, ok = false) {
    const el = document.getElementById('tokenBanner');
    if (!msg) { el.classList.add('hidden'); return; }
    el.className = ok ? 'banner ok' : 'banner';
    el.innerHTML = `<span>${esc(msg)}</span><button class="mini-btn" onclick="app.hideBanner()">OK</button>`;
  }

  function emptyVault(overrides = {}) {
    return {
      displayName: 'ClipForge Studio',
      ghToken: '',
      aiProvider: 'gemini',
      aiModels: 'gemini-2.5-flash',
      aiBaseUrl: '',
      aiKey: '',
      captionStyle: { preset: 'classic', per: 3, upper: true },
      customStreamers: [],
      serverUrl: '',
      serverToken: '',
      oauthClientId: '',
      oauthClientSecret: '',
      accessToken: '',
      refreshToken: '',
      ytChannels: [],
      personalCid: '',
      peakLabel: 'Clips Channel',
      peakRepo: '',
      peakCid: '',
      peakRt: '',
      townLabel: '3D Stories',
      townRepo: '',
      townCid: '',
      townRt: '',
      apiFavorites: [],
      apiTesterKeys: {},
      ...overrides,
    };
  }

  const memFallback = { index: [], vaults: {} };

  function bridgeListProfiles() {
    if (hasBridge()) {
      try { return JSON.parse(window.ClipForgeBridge.listProfiles()) || []; } catch { return []; }
    }
    return memFallback.index;
  }

  function bridgeSaveVault(meta, vault, pin = '') {
    if (hasBridge()) {
      const res = JSON.parse(window.ClipForgeBridge.saveProfileAndVault(JSON.stringify(meta), JSON.stringify(vault), pin));
      if (!res.ok) throw new Error(res.error || 'Vault save failed');
      return res;
    }
    const idx = memFallback.index.findIndex((x) => x.uid === meta.uid);
    const entry = { ...meta, hasPin: Boolean(pin && pin !== '__REMOVE_PIN__') };
    if (idx >= 0) memFallback.index[idx] = entry; else memFallback.index.push(entry);
    memFallback.vaults[meta.uid] = JSON.parse(JSON.stringify(vault));
    return { ok: true, hasPin: entry.hasPin };
  }

  function bridgeUnlockVault(uid, pin = '') {
    if (hasBridge()) return JSON.parse(window.ClipForgeBridge.unlockVault(uid, pin));
    return { ok: true, hasPin: false, vault: memFallback.vaults[uid] || emptyVault() };
  }

  function bridgeDeleteProfile(uid, pin = '') {
    if (hasBridge()) return JSON.parse(window.ClipForgeBridge.deleteProfile(uid, pin));
    memFallback.index = memFallback.index.filter((x) => x.uid !== uid);
    delete memFallback.vaults[uid];
    return { ok: true };
  }

  const state = {
    profiles: [],
    activeMeta: null,
    activeVault: null,
    pendingOAuth: null,
    oauthModalOpen: false,
    shieldPreferred: true,
    activeTab: 'overview',
    clipsSubtab: 'workflows',
    townSubtab: 'queue',
    studioSubtab: 'ai',
    streamerCat: 'all',
    liveStatusMap: {},
    serverJobs: [],
    peakFeed: [],
    townFeed: [],
    personalFeed: [],
    peakRuns: [],
    townRuns: [],
    stories: [],
    priorityOrder: [],
    peakSecrets: null,
    townSecrets: null,
    refreshing: false,
  };

  function populateAiProviderSelect() {
    const sel = document.getElementById('aiProviderSelect');
    if (!sel || sel.options.length) return;
    sel.innerHTML = AI_PROVIDERS.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  }

  function clearSessionMemory() {
    if (hasBridge()) window.ClipForgeBridge.lockSession();
    state.activeMeta = null;
    state.activeVault = null;
    state.peakFeed = [];
    state.townFeed = [];
    state.personalFeed = [];
    state.peakRuns = [];
    state.townRuns = [];
    state.stories = [];
    state.priorityOrder = [];
    state.serverJobs = [];
    state.peakSecrets = null;
    state.townSecrets = null;
    window.__cfPublicApis?.onSessionLock?.();
    [
      'ghTokenInput', 'aiKeyInput', 'studioAiKeyInput', 'serverTokenInput',
      'wsOAuthCidInput', 'wsOAuthSecInput', 'oauthClientIdInput', 'oauthClientSecretInput',
      'wsPinInput', 'peakRtInput', 'townRtInput',
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el) { el.value = ''; el.type = 'password'; }
    });
  }

  function ghHeaders(v, extra = {}) {
    const h = { Accept: 'application/vnd.github+json', ...extra };
    if (v?.ghToken) h.Authorization = `Bearer ${v.ghToken}`;
    return h;
  }

  function renderAuthGate() {
    state.profiles = bridgeListProfiles();
    const savedCard = document.getElementById('savedProfilesCard');
    const list = document.getElementById('savedProfilesList');
    if (state.profiles.length) {
      savedCard.classList.remove('hidden');
      list.innerHTML = state.profiles.map((p) => {
        const avatarHtml = p.avatarUrl
          ? `<img src="${esc(p.avatarUrl)}" alt=""/>`
          : esc((p.name || 'U')[0].toUpperCase());
        const lockIcon = p.hasPin ? '🔒 ' : '';
        return `
          <div class="story-item" onclick="app.requestOpenProfile('${esc(p.uid)}')">
            <div style="display:flex;align-items:center;gap:10px;min-width:0">
              <span class="avatar-circle">${avatarHtml}</span>
              <div style="min-width:0">
                <div class="story-slug">${lockIcon}${esc(p.name)}</div>
                <div class="story-sub">${esc(p.email || 'Private Vault')} • ${esc(p.layoutMode || 'dual')}</div>
              </div>
            </div>
            <div style="display:flex;gap:6px;align-items:center">
              <span class="badge ${p.hasPin ? 'warn' : 'ok'}">${p.hasPin ? 'PIN' : 'Open'}</span>
              <button class="mini-btn" onclick="event.stopPropagation();app.requestDeleteProfile('${esc(p.uid)}')">✕</button>
            </div>
          </div>`;
      }).join('');
    } else {
      savedCard.classList.add('hidden');
    }
  }

  function renderSetupChecklist(m, v) {
    const card = document.getElementById('setupChecklistCard');
    const row = document.getElementById('setupChipsRow');
    const lm = m.layoutMode || 'dual';
    const hasCh = Boolean(v.personalCid || v.peakCid || v.townCid || v.ytChannels?.length);
    const hasGh = Boolean(v.ghToken || v.serverUrl);
    const hasRepo = Boolean(v.peakRepo || v.townRepo || v.serverUrl || lm === 'youtube');
    const hasAi = Boolean(v.aiKey || v.aiProvider === 'ollama' || v.aiProvider === 'lmstudio' || lm === 'town' || lm === 'youtube');

    if (hasCh && hasGh && hasRepo && hasAi) {
      card.classList.add('hidden');
      return;
    }
    card.classList.remove('hidden');
    const chip = (done, label, tab = 'settings') =>
      `<span class="step-chip ${done ? 'done' : 'todo'}" onclick="app.switchTab('${tab}')">${done ? '✓' : '•'} ${esc(label)}</span>`;
    row.innerHTML = [
      chip(hasCh, 'YouTube Channel'),
      chip(hasGh, v.serverUrl ? 'PeakCut Server' : 'GitHub PAT'),
      ...(lm !== 'youtube' ? [chip(hasRepo, 'Cloud Repo / Server')] : []),
      ...(lm === 'dual' || lm === 'clips' ? [chip(hasAi, 'AI Provider Key', 'studio')] : []),
      chip(Boolean(m.hasPin), 'Passcode Lock'),
    ].join('');
  }

  function applyAccountThemeAndLayout() {
    const m = state.activeMeta;
    const v = state.activeVault;
    if (!m || !v) return;

    populateAiProviderSelect();

    const uiMode = m.uiMode === 'dark' ? 'mode-dark' : 'mode-light';
    document.body.className = `theme-${m.accent || 'tangerine'} ${uiMode}`;
    document.getElementById('headerStudioTitle').textContent = v.displayName || m.name || 'ClipForge Studio';
    document.getElementById('topUserName').textContent = m.name || 'Account';

    const avatarHtml = m.avatarUrl
      ? `<img src="${esc(m.avatarUrl)}" alt=""/>`
      : esc((m.name || 'U')[0].toUpperCase());
    document.getElementById('topAvatar').innerHTML = avatarHtml;
    document.getElementById('profAvatarLg').innerHTML = avatarHtml;
    document.getElementById('profName').textContent = m.name || 'Creator';
    document.getElementById('profEmail').textContent = m.email || 'Encrypted Session';

    const modeNames = { dual: 'Dual Studio', youtube: 'Personal YouTube', clips: 'Clips Engine', town: '3D Studio' };
    document.getElementById('profTags').innerHTML = `
      <span class="pill pill-brand">${esc(modeNames[m.layoutMode] || 'Dual Studio')}</span>
      <span class="badge ${m.hasPin ? 'ok' : 'warn'}">${m.hasPin ? '🔒 PIN Lock' : 'No PIN'}</span>`;

    const gStats = document.getElementById('profGoogleStats');
    if (v.ytChannels && v.ytChannels.length) {
      const ch = v.ytChannels[0];
      gStats.classList.remove('hidden');
      gStats.innerHTML = `
        <div class="gstat-box"><div class="gstat-val">${fmtNum(ch.subs)}</div><div class="gstat-lbl">Subscribers</div></div>
        <div class="gstat-box"><div class="gstat-val">${fmtNum(ch.views)}</div><div class="gstat-lbl">Channel Views</div></div>
        <div class="gstat-box"><div class="gstat-val">${fmtNum(ch.videos)}</div><div class="gstat-lbl">${esc(ch.title)}</div></div>`;
    } else {
      gStats.classList.add('hidden');
    }

    renderSetupChecklist(m, v);

    const lm = m.layoutMode || 'dual';
    const kpiGrid = document.getElementById('overviewKpiGrid');
    const cardPeak = document.getElementById('kpiCardPeak');
    const cardTown = document.getElementById('kpiCardTown');
    const goldenCard = document.getElementById('goldenCard');
    const navPeak = document.getElementById('navPeakBtn');
    const navTown = document.getElementById('navTownBtn');
    const navStudio = document.getElementById('navStudioBtn');

    if (lm === 'youtube') {
      kpiGrid.classList.add('single');
      cardPeak.classList.remove('hidden');
      cardTown.classList.add('hidden');
      goldenCard.classList.add('hidden');
      navPeak.classList.add('hidden');
      navTown.classList.add('hidden');
      navStudio.classList.remove('hidden');
      document.getElementById('bottomNav').style.gridTemplateColumns = 'repeat(3, 1fr)';
      if (state.activeTab === 'peakcut' || state.activeTab === 'town') app.switchTab('overview');
    } else if (lm === 'clips') {
      kpiGrid.classList.add('single');
      cardPeak.classList.remove('hidden');
      cardTown.classList.add('hidden');
      goldenCard.classList.remove('hidden');
      document.getElementById('schedPeakRow').classList.remove('hidden');
      document.getElementById('schedTownRow').classList.add('hidden');
      navPeak.classList.remove('hidden');
      navTown.classList.add('hidden');
      navStudio.classList.remove('hidden');
      document.getElementById('bottomNav').style.gridTemplateColumns = 'repeat(4, 1fr)';
      if (state.activeTab === 'town') app.switchTab('overview');
    } else if (lm === 'town') {
      kpiGrid.classList.add('single');
      cardPeak.classList.add('hidden');
      cardTown.classList.remove('hidden');
      goldenCard.classList.remove('hidden');
      document.getElementById('schedPeakRow').classList.add('hidden');
      document.getElementById('schedTownRow').classList.remove('hidden');
      navPeak.classList.add('hidden');
      navTown.classList.remove('hidden');
      navStudio.classList.remove('hidden');
      document.getElementById('bottomNav').style.gridTemplateColumns = 'repeat(4, 1fr)';
      if (state.activeTab === 'peakcut') app.switchTab('overview');
    } else {
      kpiGrid.classList.remove('single');
      cardPeak.classList.remove('hidden');
      cardTown.classList.remove('hidden');
      goldenCard.classList.remove('hidden');
      document.getElementById('schedPeakRow').classList.remove('hidden');
      document.getElementById('schedTownRow').classList.remove('hidden');
      navPeak.classList.remove('hidden');
      navTown.classList.remove('hidden');
      navStudio.classList.remove('hidden');
      document.getElementById('bottomNav').style.gridTemplateColumns = 'repeat(5, 1fr)';
    }

    document.getElementById('modeBadgeLabel').textContent = modeNames[lm] || 'Workspace';
    document.getElementById('kpiPeakName').textContent = lm === 'youtube' ? (v.ytChannels?.[0]?.title || m.name) : (v.peakLabel || 'Clips Channel');
    document.getElementById('kpiTownName').textContent = v.townLabel || '3D Stories';
    document.getElementById('schedPeakTitle').textContent = `${v.peakLabel || 'Clips'} Daily Short`;
    document.getElementById('schedTownTitle').textContent = `${v.townLabel || '3D Stories'} Short`;
    document.getElementById('peakTabTitle').textContent = `${v.peakLabel || 'Clips'} • PeakCut Engine`;
    document.getElementById('townTabTitle').textContent = `${v.townLabel || '3D Stories'} • 3D Engine`;
    document.getElementById('navPeakBtn').querySelector('.nav-txt').textContent = 'Clips';
    document.getElementById('navTownBtn').querySelector('.nav-txt').textContent = '3D Studio';

    renderQuickActions(m, v);

    document.getElementById('wsTitleInput').value = v.displayName || m.name || 'ClipForge Studio';
    document.getElementById('wsUiModeSelect').value = m.uiMode === 'dark' ? 'dark' : 'light';
    document.getElementById('wsLayoutSelect').value = m.layoutMode || 'dual';
    document.getElementById('wsAccentSelect').value = m.accent || 'tangerine';
    document.getElementById('wsPinInput').value = '';
    document.getElementById('serverUrlInput').value = v.serverUrl || '';
    document.getElementById('serverTokenInput').value = v.serverToken || '';
    document.getElementById('ghTokenInput').value = v.ghToken || '';
    document.getElementById('aiKeyInput').value = v.aiKey || '';
    document.getElementById('studioAiKeyInput').value = v.aiKey || '';
    document.getElementById('aiProviderSelect').value = v.aiProvider || 'gemini';
    document.getElementById('aiModelsInput').value = v.aiModels || 'gemini-2.5-flash';
    document.getElementById('aiBaseUrlInput').value = v.aiBaseUrl || '';
    document.getElementById('wsOAuthCidInput').value = v.oauthClientId || '';
    document.getElementById('wsOAuthSecInput').value = v.oauthClientSecret || '';
    document.getElementById('personalCidInput').value = v.personalCid || v.ytChannels?.[0]?.id || '';
    document.getElementById('peakLabelInput').value = v.peakLabel || 'Clips Channel';
    document.getElementById('peakRepoInput').value = v.peakRepo || '';
    document.getElementById('peakCidInput').value = v.peakCid || '';
    document.getElementById('peakRtInput').value = v.peakRt || '';
    document.getElementById('townLabelInput').value = v.townLabel || '3D Stories';
    document.getElementById('townRepoInput').value = v.townRepo || '';
    document.getElementById('townCidInput').value = v.townCid || '';
    document.getElementById('townRtInput').value = v.townRt || '';
    document.getElementById('peakRepoTag').textContent = v.peakRepo || 'Not configured';
    document.getElementById('townRepoTag').textContent = v.townRepo || 'Not configured';

    const style = v.captionStyle || { preset: 'classic', per: 3, upper: true };
    document.getElementById('capPresetSelect').value = style.preset || 'classic';
    document.getElementById('capPerLine').value = String(style.per || 3);
    document.getElementById('capUpper').value = style.upper === false ? '0' : '1';
    document.getElementById('quickStyleSelect').value = style.preset || 'classic';
    app.updateCaptionPreview();

    const pvObj = AI_PROVIDERS.find((x) => x.id === (v.aiProvider || 'gemini')) || AI_PROVIDERS[0];
    document.getElementById('writerProviderBadge').textContent = `${pvObj.name.split(' ')[0]} • ${v.aiModels || pvObj.defModel || 'Ready'}`;
    document.getElementById('serverBridgeBadge').textContent = v.serverUrl ? 'Server Linked' : 'Cloud Actions Mode';
    document.getElementById('serverBridgeBadge').className = `badge ${v.serverUrl ? 'ok' : ''}`;

    const pinBadge = document.getElementById('pinStatusBadge');
    pinBadge.textContent = m.hasPin ? '🔒 PIN Active' : 'No PIN';

    const ghBadge = document.getElementById('ghAuthBadge');
    ghBadge.textContent = v.ghToken ? 'PAT Saved' : 'Read-Only';
    ghBadge.className = `badge ${v.ghToken ? 'ok' : 'warn'}`;

    renderStreamersList();
    updateShieldUi();
    updateBackupBadge();
    requestAnimationFrame(() => positionLiquidDockPill());
  }

  function positionLiquidDockPill() {
    const nav = document.getElementById('bottomNav');
    const pill = document.getElementById('dockActivePill');
    const activeBtn = nav?.querySelector('.nav-item.active:not(.hidden)');
    if (!nav || !pill || !activeBtn) return;
    const x = activeBtn.offsetLeft;
    const w = activeBtn.offsetWidth;
    if (w > 0) {
      pill.style.width = `${w}px`;
      pill.style.transform = `translate3d(${x}px, 0, 0)`;
      pill.style.opacity = '1';
    }
  }

  function updateBackupBadge() {
    const b = document.getElementById('backupStatusBadge');
    if (!b || !hasBridge()) return;
    try {
      const info = JSON.parse(window.ClipForgeBridge.getAppInfo());
      if (info.fileSyncLinked) {
        b.textContent = 'Google + .cfvault Auto-Sync';
        b.className = 'badge ok';
      } else {
        b.textContent = 'Android Google Backup ON';
        b.className = 'badge run';
      }
    } catch {}
  }

  function updateShieldUi() {
    const txt = document.getElementById('shieldBarText');
    const btn = document.getElementById('shieldToggleBtn');
    if (txt) {
      txt.textContent = state.shieldPreferred
        ? '🛡 Screen Shield Active — Screenshots blocked'
        : '👁 Screen Shield Off — Screenshots allowed';
    }
    if (btn) btn.textContent = state.shieldPreferred ? 'Turn Off' : 'Turn On';
  }

  function renderQuickActions(m, v) {
    const lm = m.layoutMode || 'dual';
    const grid = document.getElementById('quickActionsGrid');
    const btns = [];
    if ((lm === 'dual' || lm === 'clips') && v.peakRepo) {
      btns.push(`<button class="action-btn brand" onclick="app.dispatchPeakCut('auto')"><span class="btn-main">Publish ${esc(v.peakLabel || 'Clips')}</span><span class="btn-sub">viral-shorts • auto</span></button>`);
      btns.push(`<button class="action-btn" onclick="app.openStageHeroPrompt()"><span class="btn-main">Stage Hero Clip</span><span class="btn-sub">prepare_hero queue</span></button>`);
    }
    if ((lm === 'dual' || lm === 'town') && v.townRepo) {
      btns.push(`<button class="action-btn dark" onclick="app.dispatchTownShorts('auto')"><span class="btn-main">Publish ${esc(v.townLabel || '3D Short')}</span><span class="btn-sub">town-shorts • auto</span></button>`);
    }
    if (lm === 'youtube' || (!v.peakRepo && !v.townRepo)) {
      const chId = v.personalCid || v.ytChannels?.[0]?.id || '';
      if (chId) {
        btns.push(`<button class="action-btn brand" onclick="app.openExternal('https://studio.youtube.com/channel/${esc(chId)}')"><span class="btn-main">Open YT Studio</span><span class="btn-sub">Analytics &amp; Revenue</span></button>`);
      }
      btns.push(`<button class="action-btn" onclick="app.startGoogleOAuth('primary')"><span class="btn-main">Sync Google</span><span class="btn-sub">Live subscriber stats</span></button>`);
    }
    btns.push(`<button class="action-btn" onclick="app.switchTab('studio')"><span class="btn-main">Styles &amp; AI</span><span class="btn-sub">Captions &amp; 17 Providers</span></button>`);
    btns.push(`<button class="action-btn" onclick="app.openPublicApis()"><span class="btn-main">Public APIs</span><span class="btn-sub">2,729+ APIs &amp; Tester</span></button>`);
    grid.innerHTML = btns.join('');
  }

  function renderStreamersList() {
    const v = state.activeVault;
    const custom = (v?.customStreamers || []).map((s) => ({ login: s.login, plat: s.plat || 'twitch', cat: 'custom', label: `${s.login} • Custom Tracked` }));
    const all = [...custom, ...BUILTIN_STREAMERS];
    const filtered = state.streamerCat === 'all' ? all : all.filter((s) => s.cat === state.streamerCat);
    const box = document.getElementById('streamersList');
    if (!box) return;
    if (!filtered.length) {
      box.innerHTML = '<div class="empty-state">No streamers in this filter yet. Add any Twitch/Kick username above.</div>';
      return;
    }
    box.innerHTML = filtered.map((s) => {
      const st = state.liveStatusMap[s.login];
      const badgeCls = st === true ? 'ok' : (st === false ? '' : 'warn');
      const badgeTxt = st === true ? 'LIVE NOW' : (st === false ? 'Offline' : s.plat.toUpperCase());
      const openUrl = s.plat === 'kick'
        ? `https://kick.com/${s.login}`
        : (s.plat === 'youtube' ? `https://www.youtube.com/@${s.login}` : `https://www.twitch.tv/${s.login}`);
      return `
        <div class="story-item" onclick="app.openExternal('${esc(openUrl)}')">
          <div style="min-width:0">
            <div class="story-slug">${esc(s.login)}</div>
            <div class="story-sub">${esc(s.label)}</div>
          </div>
          <div style="display:flex;gap:6px;align-items:center">
            <span class="badge ${badgeCls}">${esc(badgeTxt)}</span>
            <button class="mini-btn brand" onclick="event.stopPropagation();app.clipStreamerUrl('${esc(openUrl)}','${esc(s.login)}')">Clip</button>
            ${s.cat === 'custom' ? `<button class="mini-btn" onclick="event.stopPropagation();app.removeCustomStreamer('${esc(s.login)}')">✕</button>` : ''}
          </div>
        </div>`;
    }).join('');
  }

  function parseApproxViews(raw) {
    const s = String(raw || '').toLowerCase().replace(/,/g, '').trim();
    const m = s.match(/([\d.]+)\s*(thousand|k|million|m|billion|b)?/);
    if (!m) return 0;
    const n = parseFloat(m[1]);
    if (!Number.isFinite(n)) return 0;
    const mult = { thousand: 1e3, k: 1e3, million: 1e6, m: 1e6, billion: 1e9, b: 1e9 }[m[2] || ''] || 1;
    return Math.round(n * mult);
  }

  function decodeYouTubeEscapes(raw) {
    return String(raw || '').replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  }

  function extractYtInitialData(html) {
    const decoded = decodeYouTubeEscapes(html);
    const markers = ['ytInitialData = \'', 'ytInitialData = {', 'var ytInitialData = {'];
    for (const mk of markers) {
      const idx = decoded.indexOf(mk);
      if (idx < 0) continue;
      const start = decoded.indexOf('{', idx);
      if (start < 0) continue;
      let depth = 0, inStr = false, escCh = false;
      for (let i = start; i < decoded.length; i++) {
        const ch = decoded[i];
        if (escCh) { escCh = false; continue; }
        if (ch === '\\') { escCh = true; continue; }
        if (ch === '"') { inStr = !inStr; continue; }
        if (!inStr) {
          if (ch === '{') depth++;
          else if (ch === '}' && --depth === 0) {
            try { return JSON.parse(decoded.slice(start, i + 1)); } catch { break; }
          }
        }
      }
    }
    return null;
  }

  function parseYtInitialFeed(html, tag, isShorts) {
    const root = extractYtInitialData(html);
    if (!root) return [];
    const seen = new Set();
    const out = [];
    const readText = (obj) => obj?.simpleText || obj?.content || (Array.isArray(obj?.runs) ? obj.runs.map((r) => r.text || '').join('') : '') || '';
    const pushItem = (id, title, viewsTxt, timeTxt) => {
      if (!id || seen.has(id) || !/^[A-Za-z0-9_-]{11}$/.test(id)) return;
      seen.add(id);
      out.push({
        channel: tag,
        id,
        title: title || 'YouTube Video',
        views: parseApproxViews(viewsTxt),
        url: isShorts ? `https://youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
        thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        publishedMs: Date.now() - out.length * 60000,
        ist: { dateStr: '', time24: '', shortLabel: timeTxt || (isShorts ? 'Shorts' : 'YouTube') },
      });
    };
    const walk = (node) => {
      if (!node || typeof node !== 'object' || out.length >= 15) return;
      if (node.shortsLockupViewModel) {
        const vm = node.shortsLockupViewModel;
        const m = String(vm.entityId || '').match(/([A-Za-z0-9_-]{11})$/);
        const id = m?.[1] || vm.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId || '';
        const title = readText(vm.overlayMetadata?.primaryText) || String(vm.accessibilityText || '').split(',')[0].trim();
        const viewsTxt = readText(vm.overlayMetadata?.secondaryText) || String(vm.accessibilityText || '');
        pushItem(id, title, viewsTxt, 'Shorts');
      } else if (node.reelItemRenderer?.videoId) {
        const r = node.reelItemRenderer;
        pushItem(r.videoId, readText(r.headline), readText(r.viewCountText), 'Shorts');
      } else if (node.videoWithContextRenderer?.videoId || node.videoRenderer?.videoId) {
        const r = node.videoWithContextRenderer || node.videoRenderer;
        pushItem(r.videoId, readText(r.headline) || readText(r.title), readText(r.shortViewCountText) || readText(r.viewCountText), readText(r.publishedTimeText));
      }
      if (Array.isArray(node)) { for (const x of node) walk(x); }
      else { for (const k of Object.keys(node)) walk(node[k]); }
    };
    walk(root);
    return out;
  }

  async function resolveChannelInput(raw) {
    const val = (raw || '').trim();
    if (!val) return '';
    if (/^UC[A-Za-z0-9_-]{20,}$/.test(val)) return val;
    const chMatch = val.match(/youtube\.com\/channel\/(UC[A-Za-z0-9_-]{20,})/i);
    if (chMatch) return chMatch[1];
    const handleUrl = val.startsWith('http')
      ? val
      : (val.startsWith('@') ? `https://www.youtube.com/${val}` : `https://www.youtube.com/@${val}`);
    try {
      const res = await Promise.race([
        nativeFetch(handleUrl),
        new Promise((r) => setTimeout(() => r({ ok: false }), 6000)),
      ]);
      if (res.ok && res.body) {
        const clean = decodeYouTubeEscapes(res.body);
        const m = clean.match(/"(?:externalId|channelId|browseId)":"(UC[A-Za-z0-9_-]{20,})"/)
          || clean.match(/youtube\.com\/channel\/(UC[A-Za-z0-9_-]{20,})/i);
        if (m) return m[1];
      }
    } catch {}
    return val;
  }

  async function refreshGoogleStatsIfToken(m, v) {
    if (!m || !v || m.authType !== 'google_oauth' || (!v.accessToken && !v.refreshToken)) return;
    let res = v.accessToken
      ? await nativeFetch('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true', { headers: { Authorization: `Bearer ${v.accessToken}` } })
      : { ok: false, status: 401 };

    if (!res.ok && res.status === 401 && v.refreshToken && v.oauthClientId) {
      const pairs = [
        `refresh_token=${encodeURIComponent(v.refreshToken)}`,
        `client_id=${encodeURIComponent(v.oauthClientId)}`,
        'grant_type=refresh_token',
      ];
      if (v.oauthClientSecret) pairs.push(`client_secret=${encodeURIComponent(v.oauthClientSecret)}`);
      const tokRes = await nativeFetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: pairs.join('&'),
      });
      if (tokRes.ok) {
        try {
          const tok = JSON.parse(tokRes.body);
          if (tok.access_token) {
            v.accessToken = tok.access_token;
            bridgeSaveVault(m, v, '');
            res = await nativeFetch('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true', { headers: { Authorization: `Bearer ${v.accessToken}` } });
          }
        } catch {}
      }
    }
    if (res.ok) {
      try {
        const items = JSON.parse(res.body).items || [];
        if (items.length) {
          v.ytChannels = items.map((it) => ({
            id: it.id,
            title: it.snippet?.title || 'YouTube Channel',
            customUrl: it.snippet?.customUrl || '',
            thumb: it.snippet?.thumbnails?.default?.url || '',
            subs: it.statistics?.subscriberCount || '0',
            views: it.statistics?.viewCount || '0',
            videos: it.statistics?.videoCount || '0',
          }));
          bridgeSaveVault(m, v, '');
        }
      } catch {}
    }
  }

  async function fetchChannelRss(cid, tag) {
    if (!cid || !/^UC/.test(cid)) return [];
    const res = await nativeFetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(cid)}&_=${Date.now()}`);
    if (res.ok && res.body) {
      const items = parseRssXml(res.body, tag);
      if (items.length) return items;
    }
    const [shRes, vidRes] = await Promise.all([
      nativeFetch(`https://www.youtube.com/channel/${encodeURIComponent(cid)}/shorts`),
      nativeFetch(`https://www.youtube.com/channel/${encodeURIComponent(cid)}/videos`),
    ]);
    const shItems = shRes.ok ? parseYtInitialFeed(shRes.body, tag, true) : [];
    const vidItems = vidRes.ok ? parseYtInitialFeed(vidRes.body, tag, false) : [];
    const seen = new Set(shItems.map((x) => x.id));
    return [...shItems, ...vidItems.filter((x) => !seen.has(x.id))].slice(0, 15);
  }

  async function fetchRuns(repo, v) {
    if (!repo || !repo.includes('/')) return [];
    const res = await nativeFetch(`https://api.github.com/repos/${repo}/actions/runs?per_page=8`, { headers: ghHeaders(v) });
    if (!res.ok) {
      if (res.status === 403 && /rate limit/i.test(res.body || '')) {
        showBanner('GitHub API rate limit reached — add your GitHub PAT in Vault for 5,000 req/hr.', false);
      }
      return [];
    }
    try { return JSON.parse(res.body).workflow_runs || []; } catch { return []; }
  }

  async function fetchSecretsMeta(repo, v) {
    if (!v.ghToken || !repo || !repo.includes('/')) return null;
    const res = await nativeFetch(`https://api.github.com/repos/${repo}/actions/secrets`, { headers: ghHeaders(v) });
    if (!res.ok) return { error: `HTTP ${res.status}` };
    try { return JSON.parse(res.body).secrets || []; } catch { return null; }
  }

  async function fetchTownStories(v) {
    state.stories = [];
    state.priorityOrder = [];
    if (!v.townRepo || !v.townRepo.includes('/')) return;
    try {
      const pyRes = await nativeFetch(`https://raw.githubusercontent.com/${v.townRepo}/main/cloud_town.py?_=${Date.now()}`, { headers: ghHeaders(v) });
      if (pyRes.ok) {
        const m = pyRes.body.match(/PRIORITY_STORIES\s*=\s*\[([^\]]+)\]/s);
        if (m) {
          const slugs = [...m[1].matchAll(/['"]([a-z0-9-]+)['"]/g)].map((x) => x[1]);
          if (slugs.length) state.priorityOrder = slugs;
        }
      }
    } catch {}
    const res = await nativeFetch(`https://api.github.com/repos/${v.townRepo}/contents/stories`, { headers: ghHeaders(v) });
    if (!res.ok) return;
    try {
      const dirs = JSON.parse(res.body).filter((it) => it.type === 'dir' && !it.name.startsWith('_')).map((it) => it.name);
      dirs.sort((a, b) => {
        const ia = state.priorityOrder.indexOf(a);
        const ib = state.priorityOrder.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.localeCompare(b);
      });
      state.stories = dirs;
    } catch {}
  }

  function renderVideoItem(item, showChannelPill) {
    const pillCls = item.isTown ? 'pill-cyan' : 'pill-brand';
    const pill = showChannelPill ? `<span class="pill ${pillCls}">${esc(item.channel)}</span>` : '';
    return `
      <div class="video-item" onclick="app.openExternal('${esc(item.url)}')">
        <img class="video-thumb" src="${esc(item.thumb)}" alt="" loading="lazy" />
        <div class="video-info">
          <div class="video-title">${esc(item.title)}</div>
          <div class="video-meta">${pill}<span class="views-strong">${fmtNum(item.views)} views</span><span>• ${esc(item.ist.dateStr ? `${item.ist.shortLabel} IST` : (item.ist.shortLabel || 'YouTube'))}</span></div>
        </div>
      </div>`;
  }

  function renderRunItem(repo, r) {
    const ist = istParts(new Date(r.created_at));
    let badgeCls = 'warn';
    let label = r.status;
    if (r.status === 'completed') {
      badgeCls = r.conclusion === 'success' ? 'ok' : 'fail';
      label = r.conclusion || 'done';
    } else {
      badgeCls = 'run';
    }
    return `
      <div class="run-item" onclick="app.inspectRun('${esc(repo)}', ${Number(r.id)}, '${esc(r.name)}')">
        <div>
          <div class="run-title">${esc(r.name)}</div>
          <div class="run-sub">#${Number(r.run_number || r.id)} • ${esc(ist.shortLabel)} IST • ${esc(r.event)}</div>
        </div>
        <span class="badge ${badgeCls}">${esc(label)}</span>
      </div>`;
  }

  function renderAll() {
    const m = state.activeMeta;
    const v = state.activeVault;
    if (!m || !v) return;
    applyAccountThemeAndLayout();

    const nowIst = istParts();
    document.getElementById('istNowLabel').textContent = `${nowIst.time24} IST (${nowIst.dateStr})`;

    const primaryFeed = m.layoutMode === 'youtube' ? state.personalFeed : state.peakFeed;
    const peakTotal = primaryFeed.reduce((a, x) => a + x.views, 0);
    const peakMax = primaryFeed.reduce((a, x) => Math.max(a, x.views), 0);
    const peakToday = primaryFeed.filter((x) => x.ist.dateStr === nowIst.dateStr);
    const peakActive = state.peakRuns.some((r) => r.status !== 'completed');

    document.getElementById('ovPeakViews').textContent = primaryFeed.length ? fmtNum(peakTotal) : '—';
    document.getElementById('ovPeakTop').textContent = primaryFeed.length ? `Top: ${fmtNum(peakMax)}` : 'No videos';
    document.getElementById('ovPeakToday').textContent = !v.peakCid && m.layoutMode !== 'youtube'
      ? 'Set Channel ID in Vault'
      : (peakToday.length ? `Today: ${fmtNum(peakToday[0].views)} views (${peakToday[0].title.slice(0, 22)}…)` : (peakActive ? 'Cloud job running…' : `${primaryFeed.length} feed videos`));
    document.getElementById('dotPeakCut').className = `led ${peakToday.length ? 'green' : (peakActive ? 'amber' : (primaryFeed.length ? 'amber' : 'red'))}`;

    const townTotal = state.townFeed.reduce((a, x) => a + x.views, 0);
    const townToday = state.townFeed.filter((x) => x.ist.dateStr === nowIst.dateStr);
    const townActive = state.townRuns.some((r) => r.status !== 'completed');
    document.getElementById('ovTownViews').textContent = state.townFeed.length ? fmtNum(townTotal) : '—';
    document.getElementById('ovTownCount').textContent = `${state.townFeed.length} Shorts`;
    document.getElementById('ovTownToday').textContent = !v.townCid
      ? 'Set Channel ID in Vault'
      : (townToday.length ? `Today: ${fmtNum(townToday[0].views)} views (${townToday[0].title.slice(0, 22)}…)` : (townActive ? '3D Render running…' : `${state.townFeed.length} feed Shorts`));
    document.getElementById('dotTown').className = `led ${townToday.length ? 'green' : (townActive ? 'amber' : (state.townFeed.length ? 'amber' : 'red'))}`;

    const peakSched = document.getElementById('schedPeakBadge');
    peakSched.textContent = peakToday.length ? 'Published Today' : (peakActive ? 'Running…' : (v.peakRepo ? '7:30 PM IST' : 'Not set'));
    peakSched.className = `badge ${peakToday.length ? 'ok' : (peakActive ? 'run' : 'warn')}`;
    const townSched = document.getElementById('schedTownBadge');
    townSched.textContent = townToday.length ? 'Published Today' : (townActive ? 'Rendering…' : (v.townRepo ? '8:15 PM IST' : 'Not set'));
    townSched.className = `badge ${townToday.length ? 'ok' : (townActive ? 'run' : 'warn')}`;

    const pTagged = state.peakFeed.map((x) => ({ ...x, isTown: false }));
    const tTagged = state.townFeed.map((x) => ({ ...x, isTown: true }));
    let combined = [];
    if (m.layoutMode === 'youtube') combined = state.personalFeed.map((x) => ({ ...x, isTown: false }));
    else if (m.layoutMode === 'clips') combined = pTagged;
    else if (m.layoutMode === 'town') combined = tTagged;
    else combined = [...pTagged, ...tTagged].sort((a, b) => b.publishedMs - a.publishedMs);

    document.getElementById('combinedFeed').innerHTML = combined.length
      ? combined.slice(0, 14).map((x) => renderVideoItem(x, m.layoutMode === 'dual')).join('')
      : '<div class="empty-state">Add your YouTube Channel ID or sign in with Google in Vault to load videos.</div>';

    document.getElementById('peakHeroStats').innerHTML = primaryFeed.length
      ? `<strong>${fmtNum(peakTotal)}</strong> feed views • Best: <strong>${fmtNum(peakMax)}</strong>`
      : 'Configure your Clips Repo & Channel ID in Vault.';
    document.getElementById('peakFeedCount').textContent = `${primaryFeed.length} videos`;
    document.getElementById('peakFeed').innerHTML = primaryFeed.length ? primaryFeed.map((x) => renderVideoItem(x, false)).join('') : '<div class="empty-state">No uploads loaded</div>';
    document.getElementById('peakRunsList').innerHTML = state.peakRuns.length ? state.peakRuns.slice(0, 6).map((r) => renderRunItem(v.peakRepo, r)).join('') : '<div class="empty-state">No runs loaded</div>';
    document.getElementById('peakStudioBtn').onclick = () => v.peakCid ? app.openExternal(`https://studio.youtube.com/channel/${v.peakCid}`) : toast('Set Channel ID in Vault');

    const srvCard = document.getElementById('serverJobsCard');
    if (v.serverUrl && state.serverJobs.length) {
      srvCard.classList.remove('hidden');
      document.getElementById('serverJobsList').innerHTML = state.serverJobs.slice(0, 5).map((j) => `
        <div class="run-item">
          <div>
            <div class="run-title">${esc(j.title || j.source || 'PeakCut Job')}</div>
            <div class="run-sub">${esc(j.status || 'queued')} • ${(j.clips || []).length} clips</div>
          </div>
          <span class="badge ${j.status === 'done' ? 'ok' : (j.status === 'error' ? 'fail' : 'run')}">${esc(j.status || 'queued')}</span>
        </div>`).join('');
    } else {
      srvCard.classList.add('hidden');
    }

    document.getElementById('townHeroStats').innerHTML = state.townFeed.length
      ? `<strong>${fmtNum(townTotal)}</strong> total views • <strong>${state.townFeed.length}</strong> Shorts`
      : 'Configure your 3D Stories Repo & Channel ID in Vault.';
    document.getElementById('townFeedCount').textContent = `${state.townFeed.length} Shorts`;
    document.getElementById('townFeed').innerHTML = state.townFeed.length ? state.townFeed.map((x) => renderVideoItem(x, false)).join('') : '<div class="empty-state">No uploads loaded</div>';
    document.getElementById('townRunsList').innerHTML = state.townRuns.length ? state.townRuns.slice(0, 6).map((r) => renderRunItem(v.townRepo, r)).join('') : '<div class="empty-state">No runs loaded</div>';
    document.getElementById('townStudioBtn').onclick = () => v.townCid ? app.openExternal(`https://studio.youtube.com/channel/${v.townCid}`) : toast('Set Channel ID in Vault');

    const storySel = document.getElementById('townStorySelect');
    const prevVal = storySel.value;
    storySel.innerHTML = '<option value="">Auto Queue Next Story</option>' +
      state.stories.map((s) => {
        const idx = state.priorityOrder.indexOf(s);
        return `<option value="${esc(s)}">${esc(s + (idx >= 0 ? ` (Queue #${idx + 1})` : ''))}</option>`;
      }).join('');
    if (prevVal) storySel.value = prevVal;

    document.getElementById('storyCountBadge').textContent = String(state.stories.length);
    document.getElementById('storiesList').innerHTML = state.stories.length
      ? state.stories.map((s) => {
          const idx = state.priorityOrder.indexOf(s);
          const badge = idx === 0 ? '<span class="badge ok">Queue #1 Next</span>' : (idx > 0 ? `<span class="badge run">Queue #${idx + 1}</span>` : '<span class="badge">Library</span>');
          return `<div class="story-item" onclick="app.inspectStory('${esc(s)}')"><div><div class="story-slug">${esc(s)}</div><div class="story-sub">Tap to inspect story.json or render</div></div>${badge}</div>`;
        }).join('')
      : '<div class="empty-state">Configure your 3D Stories repo in Vault</div>';

    renderOAuthHealth(v);
  }

  function renderOAuthHealth(v) {
    const box = document.getElementById('oauthHealthBox');
    if (!v.ghToken || (!v.peakRepo && !v.townRepo)) {
      box.innerHTML = '<div class="empty-state">Add your GitHub token &amp; repos in Vault to track OAuth secret ages.</div>';
      return;
    }
    const checkList = [];
    if (v.peakRepo) checkList.push({ label: v.peakLabel || 'Clips Engine', secretName: 'YT_ACCOUNTS_JSON', list: state.peakSecrets });
    if (v.townRepo) checkList.push({ label: v.townLabel || '3D Stories', secretName: 'TOWN_YT_ACCOUNTS_JSON', list: state.townSecrets });
    box.innerHTML = checkList.map((c) => {
      if (c.list && c.list.error) return `<div class="health-item"><div><div class="run-title">${esc(c.label)}</div><div class="run-sub">${esc(c.secretName)}</div></div><span class="badge fail">${esc(c.list.error)}</span></div>`;
      const sec = Array.isArray(c.list) ? c.list.find((x) => x.name === c.secretName) : null;
      if (!sec) return `<div class="health-item"><div><div class="run-title">${esc(c.label)}</div><div class="run-sub">${esc(c.secretName)} not synced yet</div></div><span class="badge warn">Missing</span></div>`;
      const days = Math.floor((Date.now() - new Date(sec.updated_at).getTime()) / 86400000);
      return `<div class="health-item"><div><div class="run-title">${esc(c.label)}</div><div class="run-sub">Updated ${esc(istParts(new Date(sec.updated_at)).shortLabel)} IST</div></div><span class="badge ${days >= 6 ? 'fail' : (days >= 4 ? 'warn' : 'ok')}">Day ${days}/7</span></div>`;
    }).join('');
  }

  async function dispatchWorkflow(repo, workflowFile, inputs) {
    const v = state.activeVault;
    if (!repo) { toast('Set your GitHub repo in Vault first'); app.switchTab('settings'); return; }
    if (!v?.ghToken) { showBanner('Add your GitHub PAT in Vault to trigger cloud workflows.', false); app.switchTab('settings'); return; }
    const res = await nativeFetch(`https://api.github.com/repos/${repo}/actions/workflows/${workflowFile}/dispatches`, {
      method: 'POST',
      headers: ghHeaders(v, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ ref: 'main', inputs }),
    });
    if (res.status === 204 || res.ok) {
      toast(`Started ${workflowFile}!`);
      showBanner(`Dispatched ${workflowFile} on ${repo}. Refreshing runs…`, true);
      setTimeout(() => app.refreshAll(), 2200);
    } else {
      showBanner(`Dispatch failed: ${ghErrMsg(res)}`, false);
    }
  }

  async function callSingleModel(pv, base, key, model, promptText) {
    const cleanModel = String(model || '').replace(/^models\//, '').trim();
    if (pv.kind === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent?key=${encodeURIComponent(key)}`;
      const res = await nativeFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: promptText }] }] }),
      });
      if (!res.ok) return { ok: false, status: res.status, error: ghErrMsg(res) };
      try {
        const j = JSON.parse(res.body);
        const text = j.candidates?.[0]?.content?.parts?.[0]?.text || '';
        return text ? { ok: true, model: cleanModel, text } : { ok: false, status: res.status, error: 'Empty Gemini response' };
      } catch (e) { return { ok: false, status: res.status, error: e.message }; }
    }
    if (pv.kind === 'anthropic') {
      const res = await nativeFetch(`${base}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: cleanModel, max_tokens: 1200, messages: [{ role: 'user', content: promptText }] }),
      });
      if (!res.ok) return { ok: false, status: res.status, error: ghErrMsg(res) };
      try {
        const j = JSON.parse(res.body);
        return { ok: true, model: cleanModel, text: j.content?.[0]?.text || '' };
      } catch (e) { return { ok: false, status: res.status, error: e.message }; }
    }
    const headers = { 'Content-Type': 'application/json' };
    if (key) headers.Authorization = `Bearer ${key}`;
    const res = await nativeFetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model: cleanModel, messages: [{ role: 'user', content: promptText }] }),
    });
    if (!res.ok) return { ok: false, status: res.status, error: ghErrMsg(res) };
    try {
      const j = JSON.parse(res.body);
      return { ok: true, model: cleanModel, text: j.choices?.[0]?.message?.content || '' };
    } catch (e) { return { ok: false, status: res.status, error: e.message }; }
  }

  async function discoverWorkingGeminiModel(key) {
    const res = await nativeFetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
    if (!res.ok) return '';
    try {
      const j = JSON.parse(res.body || '{}');
      const models = (j.models || []).filter((m) =>
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent') &&
        !/embedding|imagen|veo|tts|aqa/i.test(m.name || '')
      );
      const pref = models.find((m) => /flash/i.test(m.name)) || models[0];
      return pref ? pref.name.replace(/^models\//, '') : '';
    } catch { return ''; }
  }

  async function runDirectAiPrompt(promptText) {
    const v = state.activeVault;
    if (!v) return { ok: false, error: 'Unlock a workspace first.' };
    const pv = AI_PROVIDERS.find((p) => p.id === (v.aiProvider || 'gemini')) || AI_PROVIDERS[0];
    const key = (v.aiKey || '').trim();
    const base = (v.aiBaseUrl || pv.base || '').replace(/\/+$/, '');
    if (!key && pv.id !== 'ollama' && pv.id !== 'lmstudio') {
      return { ok: false, error: `Enter your ${pv.name} API key in Styles & AI tab first.` };
    }

    const rawList = String(v.aiModels || pv.defModel || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (pv.defModel && !rawList.includes(pv.defModel)) rawList.push(pv.defModel);
    if (pv.kind === 'gemini') {
      for (const gm of ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-2.0-flash']) {
        if (!rawList.includes(gm)) rawList.push(gm);
      }
    }

    let lastErr = { ok: false, error: 'No model configured' };
    for (const candidate of rawList) {
      const attempt = await callSingleModel(pv, base, key, candidate, promptText);
      if (attempt.ok) return attempt;
      lastErr = attempt;
      if (attempt.status !== 404 && attempt.status !== 400) break;
    }

    if (pv.kind === 'gemini' && (lastErr.status === 404 || lastErr.status === 400)) {
      const discovered = await discoverWorkingGeminiModel(key);
      if (discovered && !rawList.includes(discovered)) {
        const retry = await callSingleModel(pv, base, key, discovered, promptText);
        if (retry.ok) return retry;
        lastErr = retry;
      }
    }
    return lastErr;
  }

  function openModal(title, sub, bodyHtml, footHtml = '', protectScreen = false) {
    if (protectScreen && state.shieldPreferred) setShield(true);
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalSub').textContent = sub;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalFoot').innerHTML = footHtml;
    document.getElementById('modalOverlay').classList.remove('hidden');
  }

  function enterUnlockedWorkspace(meta, vault) {
    state.activeMeta = meta;
    state.activeVault = emptyVault(vault);
    document.getElementById('authGate').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    applyAccountThemeAndLayout();
    window.__cfPublicApis?.onWorkspaceEnter?.();
    window.__cfCopilot?.onWorkspaceEnter?.();
    app.switchTab('overview');
    app.refreshAll();
  }

  window.__onSessionAutoLocked = () => {
    toast('Session auto-locked for security');
    app.lockAndSwitchAccount();
  };

  window.__onBackupResult = (payload) => {
    if (!payload) return;
    if (payload.cancelled) {
      toast('Backup action cancelled');
      return;
    }
    if (!payload.ok) {
      toast('Backup error: ' + (payload.error || 'failed'));
      return;
    }
    if (payload.action === 'export') {
      toast('Encrypted .cfvault saved & auto-sync linked!');
      showBanner('Encrypted .cfvault backup saved. Future Vault saves will auto-update this file.', true);
      updateBackupBadge();
      return;
    }
    if (payload.action === 'need_passphrase') {
      const hints = Array.isArray(payload.emailHints) && payload.emailHints.length
        ? `Account: ${payload.emailHints.join(', ')}`
        : 'Enter your Backup Password or PIN to decrypt';
      state._pendingRestoreUri = payload.uri;
      openModal(
        'Unlock .cfvault Backup',
        hints,
        `<div class="form-row"><label for="restorePassInput">Backup Password / Vault PIN</label><input id="restorePassInput" type="password" placeholder="Password used when creating backup" autofocus /></div>`,
        `<button class="primary-btn" id="restoreRunBtn" onclick="app.submitRestorePassphrase()">Decrypt &amp; Restore</button>`,
        true
      );
      return;
    }
    if (payload.action === 'import') {
      app.closeModal();
      state.profiles = bridgeListProfiles();
      if (payload.autoUnlocked && payload.meta && payload.vault) {
        toast('Workspace & all secrets restored!');
        enterUnlockedWorkspace(payload.meta, payload.vault);
      } else {
        renderAuthGate();
        toast(`Restored ${payload.count || 1} workspace(s) — tap your profile to unlock`);
      }
    }
  };

  window.__onGoogleAccountPicked = (payload) => {
    const btn = document.getElementById('googleSignInBtn');
    if (btn) {
      btn.disabled = false;
      if (btn.dataset.origLabel) btn.innerHTML = btn.dataset.origLabel;
    }
    try {
      if (!payload || !payload.ok) {
        if (payload?.cancelled) {
          toast('Google account selection cancelled');
          return;
        }
        if (payload?.error === 'no_account_picker') {
          window.app.openManualGoogleSignInModal();
          return;
        }
        toast('Google sign-in unavailable: ' + (payload?.error || 'unknown'));
        return;
      }

      const email = (payload.email || '').trim();
      if (!email) {
        toast('No Google email selected');
        return;
      }

      const uid = 'g_' + email.toLowerCase().replace(/[^a-z0-9]/g, '_');
      const existing = state.profiles.find(
        (p) => p.uid === uid || (p.email && p.email.toLowerCase() === email.toLowerCase())
      );

      if (existing) {
        if (existing.hasPin) {
          window.app.requestOpenProfile(existing.uid);
          return;
        }
        const res = bridgeUnlockVault(existing.uid, '');
        if (res.ok && res.vault) {
          toast(`Signed in as ${existing.email || email}`);
          enterUnlockedWorkspace(existing, res.vault);
          return;
        }
        toast('Could not unlock existing vault: ' + (res.error || 're-creating clean vault'));
      }

      const rawLocal = (email.split('@')[0] || 'Creator').replace(/[._-]+/g, ' ').trim();
      const displayName = rawLocal
        ? rawLocal.replace(/\b\w/g, (c) => c.toUpperCase())
        : 'Creator';
      const layoutMode = document.getElementById('newLayoutSelect')?.value || 'dual';
      const accent = document.getElementById('newAccentSelect')?.value || 'tangerine';

      const meta = {
        uid,
        authType: 'google_account',
        name: displayName,
        email,
        avatarUrl: '',
        accent,
        uiMode: 'light',
        layoutMode,
        hasPin: false,
      };
      const vault = emptyVault({ displayName });
      const saved = bridgeSaveVault(meta, vault, '');
      meta.hasPin = saved.hasPin;
      toast(`Signed in as ${email}`);
      enterUnlockedWorkspace(meta, vault);
    } catch (err) {
      const msg = 'Google sign-in error: ' + (err?.message || err);
      toast(msg);
      showBanner(msg, false);
    }
  };

  window.__onGoogleOAuthProgress = (payload) => {
    const titleEl = document.getElementById('modalTitle');
    if (state.oauthModalOpen && titleEl && payload?.stage) {
      titleEl.textContent = payload.stage;
    }
  };

  window.__onGoogleOAuthComplete = (payload) => {
    document.getElementById('oauthWaitingBox')?.classList.add('hidden');
    if (state.oauthModalOpen) {
      state.oauthModalOpen = false;
      app.closeModal();
    }
    const pending = state.pendingOAuth || {};
    state.pendingOAuth = null;
    if (!payload || !payload.ok) {
      if (payload?.externalHub) {
        toast('Opened http://127.0.0.1:8765/ in browser');
        return;
      }
      if (payload?.cancelled) {
        toast('Google sign-in cancelled');
        return;
      }
      const errMsg = 'Google Login failed: ' + (payload?.error || 'unknown error');
      toast(errMsg);
      showBanner(errMsg, false);
      return;
    }
    const u = payload.user || {};
    const chs = payload.channels || [];
    const primaryCh = chs[0] || {};
    const slot = payload.slot || pending.slot || 'primary';
    const clientId = payload.clientId || pending.clientId || '';
    const clientSecret = payload.clientSecret || pending.clientSecret || '';

    if ((slot === 'clips' || slot === 'town') && state.activeMeta && state.activeVault) {
      const m = state.activeMeta;
      const v = state.activeVault;
      if (clientId && !v.oauthClientId) v.oauthClientId = clientId;
      if (clientSecret && !v.oauthClientSecret) v.oauthClientSecret = clientSecret;
      if (payload.refreshToken && !v.refreshToken) v.refreshToken = payload.refreshToken;
      if (payload.accessToken && !v.accessToken) v.accessToken = payload.accessToken;
      if (chs.length && (!v.ytChannels || !v.ytChannels.length)) v.ytChannels = chs;

      if (slot === 'clips') {
        if (primaryCh.id) v.peakCid = primaryCh.id;
        if (primaryCh.title) v.peakLabel = primaryCh.title;
        if (payload.refreshToken) v.peakRt = payload.refreshToken;
      } else {
        if (primaryCh.id) v.townCid = primaryCh.id;
        if (primaryCh.title) v.townLabel = primaryCh.title;
        if (payload.refreshToken) v.townRt = payload.refreshToken;
      }
      bridgeSaveVault(m, v, '');
      applyAccountThemeAndLayout();

      const hasSlotRt = slot === 'clips' ? Boolean(v.peakRt) : Boolean(v.townRt);
      if (!payload.refreshToken && !hasSlotRt) {
        const warn = `Connected ${primaryCh.title || u.email || 'Google'}, but Google did not return a Refresh Token. Revoke access at myaccount.google.com/permissions and tap Connect Google again.`;
        toast('Connected without Refresh Token — see notice');
        showBanner(warn, false);
      } else if (payload.channelError && !chs.length) {
        toast('Refresh Token saved (YouTube channel lookup warning)');
        showBanner(`Refresh Token saved, but YouTube Data API returned: ${payload.channelError}`, false);
      } else {
        const label = primaryCh.title || u.email || 'YouTube';
        toast(`Connected ${label} — Refresh Token saved!`);
        showBanner(`Connected ${label} & encrypted Refresh Token in Vault.`, true);
      }
      app.refreshAll();
      return;
    }

    const uid = 'g_' + (u.sub || u.email || Date.now());
    const existing = state.profiles.find((p) => p.uid === uid);
    const displayName = u.name || primaryCh.title || 'Google Creator';

    let baseVault = emptyVault({ displayName });
    if (existing && !existing.hasPin) {
      const uRes = bridgeUnlockVault(uid, '');
      if (uRes.ok && uRes.vault) baseVault = emptyVault(uRes.vault);
    }

    const resolvedLayout = existing?.layoutMode || (baseVault.peakRepo || baseVault.townRepo ? 'dual' : 'youtube');
    const meta = {
      uid,
      authType: 'google_oauth',
      name: u.name || primaryCh.title || 'Google Creator',
      email: u.email || '',
      avatarUrl: u.picture || primaryCh.thumb || '',
      accent: existing?.accent || 'tangerine',
      uiMode: existing?.uiMode || 'light',
      layoutMode: resolvedLayout,
      hasPin: existing?.hasPin || false,
    };

    const nextRt = payload.refreshToken || baseVault.refreshToken;
    const nextVault = emptyVault({
      ...baseVault,
      displayName: baseVault.displayName || displayName,
      oauthClientId: clientId || baseVault.oauthClientId,
      oauthClientSecret: clientSecret || baseVault.oauthClientSecret,
      accessToken: payload.accessToken || '',
      refreshToken: nextRt,
      peakRt: baseVault.peakRt || (resolvedLayout === 'clips' ? nextRt : ''),
      townRt: baseVault.townRt || (resolvedLayout === 'town' ? nextRt : ''),
      ytChannels: chs,
      personalCid: baseVault.personalCid || primaryCh.id || '',
    });

    if (existing && existing.hasPin) {
      openModal(
        'Unlock Existing Protected Account',
        meta.email,
        `<div class="form-row"><label>Enter your Passcode to sync Google login</label><input id="pinCheckInput" type="password" inputmode="numeric" autofocus /></div>`,
        `<button class="primary-btn" onclick="app.finishLockedGoogleSync('${esc(uid)}')">Unlock &amp; Sync</button>`,
        true
      );
      state._pendingSync = { meta, nextVault };
      return;
    }

    bridgeSaveVault(meta, nextVault, '');
    toast(`Signed in as ${u.email || u.name}!`);
    enterUnlockedWorkspace(meta, nextVault);
    if (!payload.refreshToken && !nextVault.refreshToken) {
      showBanner('Signed in, but Google did not return a Refresh Token. Use Connect Google in Vault to grant offline YouTube access.', false);
    }
  };

  window.app = {
    toggleEye(inputId) {
      const el = document.getElementById(inputId);
      if (el) el.type = el.type === 'password' ? 'text' : 'password';
    },

    toggleUserShield() {
      state.shieldPreferred = !state.shieldPreferred;
      setShield(state.activeTab === 'settings' && state.shieldPreferred);
      updateShieldUi();
      toast(state.shieldPreferred ? 'Screen Shield enabled' : 'Screen Shield disabled for Vault');
    },

    setClipsSubtab(sub) {
      state.clipsSubtab = sub;
      document.getElementById('clipsPillWf').classList.toggle('on', sub === 'workflows');
      document.getElementById('clipsPillStreamers').classList.toggle('on', sub === 'streamers');
      document.getElementById('clipsSubWorkflows').classList.toggle('hidden', sub !== 'workflows');
      document.getElementById('clipsSubStreamers').classList.toggle('hidden', sub !== 'streamers');
    },

    setTownSubtab(sub) {
      state.townSubtab = sub;
      document.getElementById('townPillQueue').classList.toggle('on', sub === 'queue');
      document.getElementById('townPillWriter').classList.toggle('on', sub === 'writer');
      document.getElementById('townSubQueue').classList.toggle('hidden', sub !== 'queue');
      document.getElementById('townSubWriter').classList.toggle('hidden', sub !== 'writer');
    },

    setStudioSubtab(sub) {
      state.studioSubtab = sub;
      document.getElementById('studioPillAi')?.classList.toggle('on', sub === 'ai');
      document.getElementById('studioPillApis')?.classList.toggle('on', sub === 'apis');
      document.getElementById('studioSubAi')?.classList.toggle('hidden', sub !== 'ai');
      document.getElementById('studioSubApis')?.classList.toggle('hidden', sub !== 'apis');
      if (sub === 'apis') window.__cfPublicApis?.onOpenSubtab?.();
    },

    openPublicApis() {
      app.switchTab('studio');
      app.setStudioSubtab('apis');
    },

    async makeClipsFromComposer() {
      const v = state.activeVault;
      if (!v) return;
      const url = (document.getElementById('quickUrlInput')?.value || '').trim();
      const style = document.getElementById('quickStyleSelect')?.value || 'classic';
      const len = document.getElementById('quickLenSelect')?.value || '12-18';
      const lang = document.getElementById('quickLangSelect')?.value || 'en';

      v.captionStyle = { ...(v.captionStyle || {}), preset: style };
      if (state.activeMeta) bridgeSaveVault(state.activeMeta, v, '');

      if (v.serverUrl) {
        if (!url) { toast('Paste a YouTube, Twitch, or Kick video URL first'); return; }
        const srv = v.serverUrl.replace(/\/+$/, '');
        const headers = { 'Content-Type': 'application/json' };
        if (v.serverToken) headers.Authorization = v.serverToken.startsWith('Bearer ') ? v.serverToken : `Bearer ${v.serverToken}`;
        const res = await nativeFetch(`${srv}/api/jobs`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ url, style, lang, duration: len }),
        });
        if (res.ok) {
          toast('Sent to PeakCut Server!');
          showBanner(`Queued on PeakCut Server: ${url}`, true);
          document.getElementById('quickUrlInput').value = '';
          app.refreshServerStatus();
          return;
        }
        toast(`Server returned HTTP ${res.status} — falling back to GitHub Cloud`);
      }

      if (url && !v.serverUrl) {
        if (!v.peakRepo) {
          toast('Link your PeakCut Server URL or Clips Repo in Vault first');
          app.switchTab('settings');
          return;
        }
        const targetWf = len === 'long' ? 'viral-long.yml' : 'viral-shorts.yml';
        const args = len === 'long' ? {} : { mode: 'auto', target_day: '' };
        openModal(
          'Cloud Actions Auto Mode',
          'Direct URL requires PeakCut Server',
          `<p class="help-text" style="margin-top:0">GitHub Cloud Actions (<code>${esc(targetWf)}</code>) clips top trending creators automatically. To clip a specific pasted link, connect your self-hosted <b>PeakCut Server URL</b> in Vault.</p>`,
          `<button class="secondary-btn" onclick="app.closeModal();app.switchTab('settings')">Open Vault</button><button class="primary-btn" onclick="app.closeModal();app.dispatchPeakCutComposerFallback('${esc(len)}')">Run Cloud Auto Mode</button>`,
          false
        );
        return;
      }

      if (len === 'long') {
        if (v.peakRepo) dispatchWorkflow(v.peakRepo, 'viral-long.yml', {});
        else { toast('Set your Clips GitHub Repo or PeakCut Server URL in Vault'); app.switchTab('settings'); }
        return;
      }

      if (v.peakRepo) {
        dispatchWorkflow(v.peakRepo, 'viral-shorts.yml', { mode: 'auto', target_day: '' });
      } else {
        toast('Set your Clips GitHub Repo or PeakCut Server URL in Vault');
        app.switchTab('settings');
      }
    },

    dispatchPeakCutComposerFallback(len) {
      const v = state.activeVault;
      if (!v?.peakRepo) return;
      if (len === 'long') dispatchWorkflow(v.peakRepo, 'viral-long.yml', {});
      else dispatchWorkflow(v.peakRepo, 'viral-shorts.yml', { mode: 'auto', target_day: '' });
    },

    filterStreamers(cat) {
      state.streamerCat = cat;
      document.querySelectorAll('#streamerFilterRow .filter-chip').forEach((c) => {
        c.classList.toggle('on', c.getAttribute('data-cat') === cat);
      });
      renderStreamersList();
    },

    addCustomStreamer() {
      const m = state.activeMeta;
      const v = state.activeVault;
      if (!m || !v) return;
      const inp = document.getElementById('addStreamerInput');
      const login = (inp?.value || '').trim().replace(/^@/, '').toLowerCase();
      if (!login) { toast('Enter a username'); return; }
      v.customStreamers = v.customStreamers || [];
      if (!v.customStreamers.some((x) => x.login === login)) {
        v.customStreamers.unshift({ login, plat: 'twitch' });
        bridgeSaveVault(m, v, '');
      }
      inp.value = '';
      renderStreamersList();
      toast(`Tracking ${login}`);
    },

    removeCustomStreamer(login) {
      const m = state.activeMeta;
      const v = state.activeVault;
      if (!m || !v) return;
      v.customStreamers = (v.customStreamers || []).filter((x) => x.login !== login);
      bridgeSaveVault(m, v, '');
      renderStreamersList();
    },

    clipStreamerUrl(url, login) {
      app.switchTab('overview');
      const qi = document.getElementById('quickUrlInput');
      if (qi) qi.value = url;
      toast(`Loaded ${login} in Quick Composer — tap Make Clips Now!`);
    },

    async checkStreamersLive() {
      const btn = document.getElementById('checkLiveBtn');
      if (btn) { btn.disabled = true; btn.textContent = 'Checking…'; }
      try {
        const v = state.activeVault;
        const custom = v?.customStreamers || [];
        const all = [...custom, ...BUILTIN_STREAMERS].slice(0, 12);
        await Promise.all(all.map(async (s) => {
          if (s.plat === 'kick') {
            const res = await nativeFetch(`https://kick.com/api/v2/channels/${encodeURIComponent(s.login)}`);
            if (res.ok) {
              try { state.liveStatusMap[s.login] = Boolean(JSON.parse(res.body)?.livestream); } catch {}
            }
          } else if (s.plat === 'twitch') {
            const res = await nativeFetch('https://gql.twitch.tv/gql', {
              method: 'POST',
              headers: { 'Client-ID': 'kimne78kx3ncx6brgo4mv6wki5h1ko', 'Content-Type': 'application/json' },
              body: JSON.stringify({ query: `query{user(login:"${s.login}"){stream{id}}}` }),
            });
            if (res.ok) {
              try { state.liveStatusMap[s.login] = Boolean(JSON.parse(res.body)?.data?.user?.stream); } catch {}
            }
          }
        }));
        renderStreamersList();
        toast('Updated live streamer statuses!');
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Check Live'; }
      }
    },

    onStylePresetChange() {
      app.updateCaptionPreview();
    },

    updateCaptionPreview() {
      const presetKey = document.getElementById('capPresetSelect')?.value || 'classic';
      const p = CAP_PRESETS[presetKey] || CAP_PRESETS.classic;
      const per = parseInt(document.getElementById('capPerLine')?.value || String(p.per), 10);
      const upper = (document.getElementById('capUpper')?.value || '1') === '1';

      document.getElementById('activeStyleBadge').textContent = p.label;
      const box = document.getElementById('capPreviewText');
      if (!box) return;
      box.style.fontSize = `${p.size}px`;
      box.style.color = p.color;
      box.style.background = p.bg;
      box.style.padding = p.bg === 'transparent' ? '0' : '6px 12px';
      box.style.borderRadius = '8px';
      box.style.textShadow = p.shadow;

      const sampleWords = per <= 1 ? ['INSANE'] : (per <= 2 ? ['NO', 'WAY'] : (per >= 5 ? ['Wait', 'what', 'did', 'he', 'do?!'] : ['NO', 'WAY', 'BRO!']));
      const hiIdx = Math.min(1, sampleWords.length - 1);
      box.innerHTML = sampleWords.map((w, i) => {
        const txt = upper ? w.toUpperCase() : w;
        return i === hiIdx ? `<span style="color:${p.hi}">${esc(txt)}</span>` : esc(txt);
      }).join(' ');
    },

    onAiProviderChanged() {
      const pvId = document.getElementById('aiProviderSelect')?.value || 'gemini';
      const pv = AI_PROVIDERS.find((x) => x.id === pvId) || AI_PROVIDERS[0];
      const modelInp = document.getElementById('aiModelsInput');
      const baseInp = document.getElementById('aiBaseUrlInput');
      if (modelInp && pv.defModel) modelInp.value = pv.defModel;
      if (baseInp) baseInp.value = pv.base || '';
    },

    openAiProviderKeyUrl() {
      const pvId = document.getElementById('aiProviderSelect')?.value || 'gemini';
      const pv = AI_PROVIDERS.find((x) => x.id === pvId);
      if (pv?.keyUrl) window.app.openExternal(pv.keyUrl);
      else toast('No external key URL for local/custom provider');
    },

    async testAndDiscoverModels() {
      const pvId = document.getElementById('aiProviderSelect')?.value || 'gemini';
      const pv = AI_PROVIDERS.find((x) => x.id === pvId) || AI_PROVIDERS[0];
      const key = (document.getElementById('studioAiKeyInput')?.value || '').trim();
      const base = (document.getElementById('aiBaseUrlInput')?.value || pv.base || '').replace(/\/+$/, '');
      const badge = document.getElementById('aiTestBadge');
      const out = document.getElementById('aiModelsOut');
      const btn = document.getElementById('testAiBtn');
      if (!key && pv.id !== 'ollama' && pv.id !== 'lmstudio') {
        toast(`Paste your ${pv.name} API key first`);
        return;
      }
      if (btn) { btn.disabled = true; btn.textContent = 'Testing…'; }
      try {
        let res;
        if (pv.kind === 'gemini') {
          res = await nativeFetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
        } else if (pv.kind === 'anthropic') {
          res = await nativeFetch(`${base}/models`, { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' } });
        } else {
          const headers = key ? { Authorization: `Bearer ${key}` } : {};
          res = await nativeFetch(`${base}/models`, { headers });
        }
        out.classList.remove('hidden');
        if (!res.ok) {
          badge.className = 'badge fail';
          badge.textContent = `HTTP ${res.status}`;
          out.innerHTML = `<span class="log-err">Error testing ${esc(pv.name)}: ${esc(ghErrMsg(res))}</span>`;
          return;
        }
        const parsed = JSON.parse(res.body || '{}');
        const list = (parsed.models || parsed.data || [])
          .map((m) => String(m.name || m.id || '').replace(/^models\//, ''))
          .filter(Boolean)
          .slice(0, 15);
        badge.className = 'badge ok';
        badge.textContent = `Verified (${list.length})`;
        out.innerHTML = `<span class="log-hi">✓ Connected to ${esc(pv.name)}</span>\nAvailable models:\n${list.map((x) => '• ' + esc(x)).join('\n')}`;
      } catch (e) {
        badge.className = 'badge fail';
        badge.textContent = 'Failed';
        out.classList.remove('hidden');
        out.innerHTML = `<span class="log-err">${esc(e.message)}</span>`;
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '🔍 Test Key & Models'; }
      }
    },

    saveStudioPrefs() {
      const m = state.activeMeta;
      const v = state.activeVault;
      if (!m || !v) return;
      const newKey = (document.getElementById('studioAiKeyInput')?.value || '').trim();
      v.aiProvider = document.getElementById('aiProviderSelect')?.value || 'gemini';
      v.aiModels = (document.getElementById('aiModelsInput')?.value || '').trim() || 'gemini-2.5-flash';
      v.aiBaseUrl = (document.getElementById('aiBaseUrlInput')?.value || '').trim();
      if (newKey) v.aiKey = newKey;
      v.captionStyle = {
        preset: document.getElementById('capPresetSelect')?.value || 'classic',
        per: parseInt(document.getElementById('capPerLine')?.value || '3', 10),
        upper: (document.getElementById('capUpper')?.value || '1') === '1',
      };
      bridgeSaveVault(m, v, '');
      applyAccountThemeAndLayout();
      toast('Styles & AI config encrypted cleanly!');
    },

    async generateWithAi() {
      const kind = document.getElementById('writerKindSelect')?.value || '3d_story';
      const topic = (document.getElementById('writerPromptInput')?.value || '').trim();
      const box = document.getElementById('writerResultBox');
      const btn = document.getElementById('writerGenBtn');
      if (!topic) { toast('Enter a topic or idea first'); return; }
      const promptMap = {
        '3d_story': `Write a punchy 35-second viral 9:16 3D Roblox-style animated Short outline for: "${topic}". Give: 1) Scroll-stopping 3-second hook line, 2) 7 fast action scenes (speaker + action + short spoken line), 3) Mobile YouTube Title (<=45 chars) + 3-word thumbnail text.`,
        'clips_package': `For a viral gaming/stream clip about "${topic}", write: 3 high-CTR YouTube Shorts titles (<=45 chars), 3 uppercase thumbnail punchlines (<=3 words each), and an opening caption hook.`,
        'ad_script': `Write an energetic 30-second vertical Reels/Shorts promo script about "${topic}" with beat-by-beat visuals and crisp spoken lines.`,
      };
      if (btn) { btn.disabled = true; btn.textContent = 'Generating…'; }
      try {
        const res = await runDirectAiPrompt(promptMap[kind] || promptMap['3d_story']);
        box.classList.remove('hidden');
        box.innerHTML = res.ok
          ? `<span class="log-hi">=== AI RESULT ===</span>\n${esc(res.text)}`
          : `<span class="log-err">${esc(res.error)}</span>`;
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '✨ Generate with AI'; }
      }
    },

    async refreshServerStatus() {
      const v = state.activeVault;
      const srv = (document.getElementById('serverUrlInput')?.value || v?.serverUrl || '').trim().replace(/\/+$/, '');
      if (!srv) { toast('Enter a PeakCut Server URL first'); return; }
      const tok = (document.getElementById('serverTokenInput')?.value || v?.serverToken || '').trim();
      const headers = {};
      if (tok) headers.Authorization = tok.startsWith('Bearer ') ? tok : `Bearer ${tok}`;
      const res = await nativeFetch(`${srv}/api/status`, { headers });
      if (!res.ok) {
        toast(`Server unreachable: HTTP ${res.status}`);
        return;
      }
      try {
        const st = JSON.parse(res.body || '{}');
        state.serverJobs = st.jobs || [];
        renderAll();
        toast('PeakCut Server connected!');
      } catch {
        toast('Connected to PeakCut Server');
      }
    },

    openFeedbackModal() {
      const ver = document.getElementById('appVersionBadge')?.textContent || 'v2.0.0';
      const body = `
        <div class="form-row">
          <label for="fbTypeSelect">Feedback Type</label>
          <select id="fbTypeSelect">
            <option value="bug">🐞 Bug Report</option>
            <option value="enhancement">✨ Feature / Update Request</option>
            <option value="question">💬 General Question / Feedback</option>
          </select>
        </div>
        <div class="form-row">
          <label for="fbTitleInput">Short Summary</label>
          <input id="fbTitleInput" type="text" placeholder="e.g. Suggestion or issue summary" />
        </div>
        <div class="form-row">
          <label for="fbBodyInput">Details / Steps to Reproduce</label>
          <textarea id="fbBodyInput" rows="4" placeholder="Describe what happened or what you want updated…"></textarea>
        </div>
        <div class="form-row" style="margin-bottom:0">
          <label style="justify-content:flex-start;gap:8px;cursor:pointer">
            <input id="fbDiagChk" type="checkbox" checked style="width:auto;margin:0" />
            <span>Attach safe diagnostics (version, layout mode — zero secrets/tokens)</span>
          </label>
        </div>`;
      const foot = `
        <button class="secondary-btn" onclick="app.submitFeedbackForm()">GitHub Form ↗</button>
        <button class="primary-btn" id="fbSendApiBtn" onclick="app.submitFeedbackApi()">Send In-App</button>`;
      openModal('Feedback & Bug Report', `ClipForge Studio (${ver})`, body, foot, false);
    },

    _buildFeedbackPayload() {
      const type = document.getElementById('fbTypeSelect')?.value || 'bug';
      const title = (document.getElementById('fbTitleInput')?.value || '').trim();
      const details = (document.getElementById('fbBodyInput')?.value || '').trim();
      const includeDiag = Boolean(document.getElementById('fbDiagChk')?.checked);
      const labelMap = { bug: 'Bug', enhancement: 'Feature Request', question: 'Feedback' };
      const ver = document.getElementById('appVersionBadge')?.textContent || 'v2.0.0';
      const m = state.activeMeta;
      const v = state.activeVault;
      const diag = includeDiag
        ? `\n\n---\n**App Diagnostics (zero secrets included)**\n- App Version: ${ver}\n- Layout Mode: ${m?.layoutMode || 'signed-out'}\n- Native Bridge: ${hasBridge() ? 'android-apk' : 'web'}\n- GitHub PAT Configured: ${Boolean(v?.ghToken)}`
        : '';
      return {
        type,
        title: title || `[${labelMap[type] || 'Feedback'}] ClipForge Studio feedback`,
        body: `${details || '(No extra details entered)'}${diag}`,
      };
    },

    submitFeedbackForm() {
      const { type, title, body } = window.app._buildFeedbackPayload();
      const url = `https://github.com/hashimwani849-sys/ClipForgeStudio/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}&labels=${encodeURIComponent(type)}`;
      window.app.openExternal(url);
      toast('Opening GitHub feedback form…');
    },

    async submitFeedbackApi() {
      const { type, title, body } = window.app._buildFeedbackPayload();
      const v = state.activeVault;
      if (!v?.ghToken) {
        window.app.submitFeedbackForm();
        return;
      }
      const btn = document.getElementById('fbSendApiBtn');
      if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
      try {
        const res = await nativeFetch('https://api.github.com/repos/hashimwani849-sys/ClipForgeStudio/issues', {
          method: 'POST',
          headers: ghHeaders(v, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ title, body, labels: [type] }),
        });
        if (!res.ok) {
          toast(`In-app send failed (${res.status}) — opening GitHub form`);
          window.app.submitFeedbackForm();
          return;
        }
        const created = JSON.parse(res.body || '{}');
        window.app.closeModal();
        toast('Feedback sent! Thank you.');
        if (created.html_url) {
          showBanner(`Feedback #${created.number || ''} submitted: ${created.html_url}`, true);
        }
      } catch {
        window.app.submitFeedbackForm();
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Send In-App'; }
      }
    },

    finishLockedGoogleSync(uid) {
      const pin = document.getElementById('pinCheckInput')?.value || '';
      const res = bridgeUnlockVault(uid, pin);
      if (!res.ok) { toast(res.error || 'Incorrect passcode'); return; }
      const { meta, nextVault } = state._pendingSync;
      state._pendingSync = null;
      const merged = emptyVault({
        ...res.vault,
        accessToken: nextVault.accessToken,
        refreshToken: nextVault.refreshToken || res.vault.refreshToken,
        ytChannels: nextVault.ytChannels,
        oauthClientId: nextVault.oauthClientId || res.vault.oauthClientId,
        oauthClientSecret: nextVault.oauthClientSecret || res.vault.oauthClientSecret,
      });
      bridgeSaveVault(meta, merged, '');
      app.closeModal();
      enterUnlockedWorkspace(meta, merged);
    },

    lockAndSwitchAccount() {
      setShield(false);
      window.__cfCopilot?.onWorkspaceLock?.();
      clearSessionMemory();
      renderAuthGate();
      document.getElementById('appShell').classList.add('hidden');
      document.getElementById('authGate').classList.remove('hidden');
    },

    requestOpenProfile(uid) {
      const p = state.profiles.find((x) => x.uid === uid);
      if (!p) return;
      if (!p.hasPin) {
        const res = bridgeUnlockVault(uid, '');
        if (!res.ok) { toast(res.error || 'Cannot open vault'); return; }
        enterUnlockedWorkspace(p, res.vault);
        return;
      }
      openModal(
        `Unlock ${p.name}`,
        p.email || 'Passcode required to decrypt this vault',
        `<div class="form-row"><label>Enter Workspace Passcode</label><input id="pinUnlockInput" type="password" inputmode="numeric" placeholder="PIN" autofocus /></div>`,
        `<button class="primary-btn" onclick="app.submitUnlock('${esc(uid)}')">Unlock Vault</button>`,
        true
      );
    },

    submitUnlock(uid) {
      const pin = document.getElementById('pinUnlockInput')?.value || '';
      const p = state.profiles.find((x) => x.uid === uid);
      if (!p) return;
      const res = bridgeUnlockVault(uid, pin);
      if (!res.ok) {
        toast(res.error || 'Wrong PIN');
        if (hasBridge()) {
          try {
            const pInfo = JSON.parse(window.ClipForgeBridge.getAppInfo());
            if (pInfo) document.getElementById('pinUnlockInput').value = '';
          } catch {}
        }
        return;
      }
      app.closeModal();
      enterUnlockedWorkspace(p, res.vault);
    },

    requestDeleteProfile(uid) {
      const p = state.profiles.find((x) => x.uid === uid);
      if (!p) return;
      const pinRow = p.hasPin
        ? `<div class="form-row"><label>Enter Passcode to confirm deletion</label><input id="pinDeleteInput" type="password" inputmode="numeric" autofocus /></div>`
        : '';
      openModal(
        `Delete ${p.name}?`,
        'Permanently erases all encrypted secrets for this account from device storage.',
        pinRow,
        `<button class="primary-btn dark" onclick="app.confirmDeleteProfile('${esc(uid)}')">Delete Permanently</button>`,
        true
      );
    },

    confirmDeleteProfile(uid) {
      const pin = document.getElementById('pinDeleteInput')?.value || '';
      const res = bridgeDeleteProfile(uid, pin);
      if (!res.ok) { toast(res.error || 'Could not delete'); return; }
      app.closeModal();
      renderAuthGate();
      toast('Account erased cleanly');
    },

    copyRedirectUri() {
      const uri = 'http://127.0.0.1:8765/oauth/youtube/callback';
      if (hasBridge()) window.ClipForgeBridge.copyText('Redirect URI', uri);
      else toast(uri);
    },

    previewAuthAccent() {
      const acc = document.getElementById('newAccentSelect')?.value || 'tangerine';
      document.body.className = `theme-${acc} mode-light`;
    },

    onQuickWorkspaceChange(explicit = false) {
      const m = state.activeMeta;
      const v = state.activeVault;
      if (!m || !v) return;
      const title = document.getElementById('wsTitleInput')?.value.trim();
      if (title) v.displayName = title;
      m.uiMode = document.getElementById('wsUiModeSelect')?.value || 'light';
      m.accent = document.getElementById('wsAccentSelect')?.value || 'tangerine';
      m.layoutMode = document.getElementById('wsLayoutSelect')?.value || 'dual';
      bridgeSaveVault(m, v, '');
      applyAccountThemeAndLayout();
      if (explicit) toast('Appearance & workspace saved!');
      else toast(`Applied: ${m.uiMode} • ${m.accent} • ${m.layoutMode}`);
    },

    startGoogleLogin() {
      const cid = (document.getElementById('oauthClientIdInput')?.value || '').trim();
      const csec = (document.getElementById('oauthClientSecretInput')?.value || '').trim();
      if (cid) {
        if (!hasBridge()) { toast('Google OAuth runs inside the Android APK.'); return; }
        state.pendingOAuth = { slot: 'primary', clientId: cid, clientSecret: csec };
        document.getElementById('oauthWaitingBox').classList.remove('hidden');
        if (typeof window.ClipForgeBridge.startGoogleLoginSlot === 'function') {
          window.ClipForgeBridge.startGoogleLoginSlot(cid, csec, 8765, 'primary');
        } else {
          window.ClipForgeBridge.startGoogleLogin(cid, csec, 8765);
        }
        return;
      }
      if (hasBridge() && typeof window.ClipForgeBridge.pickGoogleAccount === 'function') {
        const btn = document.getElementById('googleSignInBtn');
        if (btn) {
          if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.innerHTML;
          btn.disabled = true;
          setTimeout(() => {
            if (btn.disabled) btn.disabled = false;
          }, 12000);
        }
        window.ClipForgeBridge.pickGoogleAccount();
        return;
      }
      this.openManualGoogleSignInModal();
    },

    openManualGoogleSignInModal() {
      const body = `
        <p class="help-text" style="margin-top:0">Sign in quickly with your Google email to create your private AES-256 workspace, or add a Google OAuth Client ID for live YouTube OAuth sync.</p>
        <div class="form-row">
          <label for="qGoogleEmail">Google / Gmail Address</label>
          <input id="qGoogleEmail" type="email" placeholder="you@gmail.com" autofocus />
        </div>
        <div class="form-row">
          <label for="qGoogleName">Your Name or Studio Name</label>
          <input id="qGoogleName" type="text" placeholder="e.g. Alex Studio" />
        </div>
        <div class="form-row">
          <label for="qGoogleCid">YouTube @handle or Channel ID (optional)</label>
          <input id="qGoogleCid" type="text" placeholder="@YourChannel or UC..." />
        </div>
        <div class="form-row" style="margin-bottom:0">
          <label for="qGooglePin">Passcode / PIN (optional)</label>
          <input id="qGooglePin" type="password" inputmode="numeric" placeholder="4+ digits" />
        </div>`;
      const foot = `
        <button class="secondary-btn" onclick="app.openAdvancedOAuthFromModal()">Use OAuth Client ID</button>
        <button class="primary-btn" id="qGoogleSubmitBtn" onclick="app.submitQuickGoogleSignIn()">Continue</button>`;
      openModal('Sign in with Google', 'Instant Private Workspace', body, foot, false);
    },

    openAdvancedOAuthFromModal() {
      window.app.closeModal();
      const det = document.querySelector('.oauth-details');
      if (det) det.open = true;
      document.getElementById('oauthClientIdInput')?.focus();
      toast('Enter your Google OAuth Client ID below');
    },

    async submitQuickGoogleSignIn() {
      const btn = document.getElementById('qGoogleSubmitBtn');
      const email = (document.getElementById('qGoogleEmail')?.value || '').trim();
      if (!email) { toast('Enter your Gmail address'); return; }
      const rawName = (document.getElementById('qGoogleName')?.value || '').trim();
      const name = rawName || email.split('@')[0] || 'Creator';
      const rawCid = (document.getElementById('qGoogleCid')?.value || '').trim();
      const pin = (document.getElementById('qGooglePin')?.value || '').trim();
      const layoutMode = document.getElementById('newLayoutSelect')?.value || 'dual';
      const accent = document.getElementById('newAccentSelect')?.value || 'tangerine';

      if (btn) { btn.disabled = true; btn.textContent = 'Signing in…'; }
      try {
        const resolvedCid = rawCid ? await resolveChannelInput(rawCid) : '';
        const uid = 'g_' + email.toLowerCase().replace(/[^a-z0-9]/g, '_');
        const existing = state.profiles.find((p) => p.uid === uid);
        if (existing) {
          window.app.closeModal();
          window.app.requestOpenProfile(uid);
          return;
        }
        const meta = {
          uid,
          authType: 'profile',
          name,
          email,
          avatarUrl: '',
          accent,
          uiMode: 'light',
          layoutMode,
          hasPin: Boolean(pin),
        };
        const vault = emptyVault({
          displayName: name,
          personalCid: resolvedCid,
          peakCid: layoutMode === 'clips' ? resolvedCid : '',
          townCid: layoutMode === 'town' ? resolvedCid : '',
        });
        const saved = bridgeSaveVault(meta, vault, pin);
        meta.hasPin = saved.hasPin;
        window.app.closeModal();
        toast(`Signed in as ${email}`);
        enterUnlockedWorkspace(meta, vault);
      } catch (err) {
        toast('Sign-in failed: ' + (err?.message || err));
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Continue'; }
      }
    },

    startGoogleOAuth(slot) {
      if (!hasBridge()) { toast('Google Login runs inside the Android APK.'); return; }
      const m = state.activeMeta;
      const v = state.activeVault;
      const cid = (document.getElementById('wsOAuthCidInput')?.value || v?.oauthClientId || '').trim();
      const csec = (document.getElementById('wsOAuthSecInput')?.value || v?.oauthClientSecret || '').trim();
      if (!cid) {
        toast('Enter your Google OAuth Client ID above first');
        return;
      }
      if (m && v) {
        // Persist typed Vault fields synchronously so returning from Chrome never wipes them
        v.oauthClientId = cid;
        v.oauthClientSecret = csec;
        const gh = document.getElementById('ghTokenInput')?.value.trim();
        const ak = document.getElementById('aiKeyInput')?.value.trim();
        const pl = document.getElementById('peakLabelInput')?.value.trim();
        const pr = document.getElementById('peakRepoInput')?.value.trim();
        const tl = document.getElementById('townLabelInput')?.value.trim();
        const tr = document.getElementById('townRepoInput')?.value.trim();
        if (gh !== undefined) v.ghToken = gh;
        if (ak !== undefined) v.aiKey = ak;
        if (pl) v.peakLabel = pl;
        if (pr !== undefined) v.peakRepo = pr;
        if (tl) v.townLabel = tl;
        if (tr !== undefined) v.townRepo = tr;
        bridgeSaveVault(m, v, '');
      }
      state.pendingOAuth = { slot, clientId: cid, clientSecret: csec };
      state.oauthModalOpen = true;
      const slotLabel = slot === 'town' ? '3D Stories / Roblox Channel' : 'Clips Channel';
      openModal(
        'Waiting for Google Sign-In…',
        slotLabel,
        `<p class="help-text" style="margin:0">Approve permissions in the Google popup — it will return automatically.</p>
         <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line)">
           <label for="oauthCallbackUrlInput" style="font-size:11px;color:var(--dim)">If browser sticks on 127.0.0.1, copy its address bar URL &amp; paste below:</label>
           <div style="display:flex;gap:6px;margin-top:6px">
             <input id="oauthCallbackUrlInput" type="url" placeholder="http://127.0.0.1:8765/oauth/youtube/callback?code=…" style="flex:1;font-size:12px" />
             <button class="mini-btn" type="button" onclick="app.finishOAuthFromUrl()">Finish</button>
           </div>
         </div>`,
        '<button class="secondary-btn" onclick="app.cancelGoogleOAuth()">Cancel</button>',
        false
      );
      if (typeof window.ClipForgeBridge.startGoogleLoginSlot === 'function') {
        window.ClipForgeBridge.startGoogleLoginSlot(cid, csec, 8765, slot);
      } else {
        window.ClipForgeBridge.startGoogleLogin(cid, csec, 8765);
      }
    },

    finishOAuthFromUrl() {
      const url = (document.getElementById('oauthCallbackUrlInput')?.value || '').trim();
      if (!url) { toast('Paste the 127.0.0.1 callback URL from Chrome first'); return; }
      if (!hasBridge() || typeof window.ClipForgeBridge.completeOAuthFromUrl !== 'function') {
        toast('Requires Android APK v2.5+');
        return;
      }
      window.ClipForgeBridge.completeOAuthFromUrl(url);
    },

    launchLocalhostRefresh(slot = 'clips') {
      if (!hasBridge()) {
        window.open('http://127.0.0.1:8765/', '_blank');
        return;
      }
      const m = state.activeMeta;
      const v = state.activeVault;
      const cid = (
        (slot === 'primary' ? document.getElementById('oauthClientIdInput')?.value : document.getElementById('wsOAuthCidInput')?.value)
        || v?.oauthClientId
        || ''
      ).trim();
      const csec = (
        (slot === 'primary' ? document.getElementById('oauthClientSecretInput')?.value : document.getElementById('wsOAuthSecInput')?.value)
        || v?.oauthClientSecret
        || ''
      ).trim();
      if (m && v && cid) {
        v.oauthClientId = cid;
        v.oauthClientSecret = csec;
        bridgeSaveVault(m, v, '');
      }
      if (typeof window.ClipForgeBridge.launchLocalhostRefresh === 'function') {
        state.pendingOAuth = { slot, clientId: cid, clientSecret: csec };
        window.ClipForgeBridge.launchLocalhostRefresh(cid, csec, 8765, slot);
      } else {
        window.ClipForgeBridge.openUrl('http://127.0.0.1:8765/');
      }
    },

    cancelGoogleOAuth() {
      state.pendingOAuth = null;
      if (state.oauthModalOpen) {
        state.oauthModalOpen = false;
        app.closeModal();
      }
      if (hasBridge()) window.ClipForgeBridge.cancelGoogleLogin();
      document.getElementById('oauthWaitingBox')?.classList.add('hidden');
    },

    async createCustomProfile() {
      const btn = document.getElementById('createProfileBtn');
      if (btn) { btn.disabled = true; btn.textContent = 'Creating…'; }
      try {
        const name = document.getElementById('newNameInput').value.trim() || 'My Studio';
        const email = document.getElementById('newEmailInput').value.trim() || 'private-profile';
        const pin = document.getElementById('newPinInput').value.trim();
        const layoutMode = document.getElementById('newLayoutSelect').value;
        const accent = document.getElementById('newAccentSelect').value;
        const rawCid = document.getElementById('newChannelIdInput').value.trim();
        const customCid = await resolveChannelInput(rawCid || (email.startsWith('@') ? email : ''));

        const uid = 'prof_' + Date.now();
        const meta = {
          uid,
          authType: 'profile',
          name,
          email,
          avatarUrl: '',
          accent,
          uiMode: 'light',
          layoutMode,
          hasPin: Boolean(pin),
        };
        const vault = emptyVault({
          displayName: name,
          personalCid: customCid,
          peakCid: layoutMode === 'clips' ? customCid : '',
          townCid: layoutMode === 'town' ? customCid : '',
        });
        const saved = bridgeSaveVault(meta, vault, pin);
        meta.hasPin = saved.hasPin;
        document.getElementById('newPinInput').value = '';
        enterUnlockedWorkspace(meta, vault);
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Create Workspace'; }
      }
    },

    openImportModal() {
      openModal(
        'Import Private Setup JSON',
        'Creates an AES-256 encrypted profile strictly on this device',
        `<div class="form-row"><label>Paste Setup JSON</label><textarea id="importJsonArea" rows="6" style="font-family:monospace;font-size:11px" placeholder='{"name":"My Studio","accent":"tangerine","layoutMode":"dual","peakRepo":"owner/repo",...}'></textarea></div>
         <div class="form-row"><label>Protect with Passcode / PIN (optional)</label><input id="importPinInput" type="password" inputmode="numeric" placeholder="4+ digit PIN" /></div>`,
        `<button class="primary-btn" onclick="app.submitImport()">Encrypt &amp; Import</button>`,
        true
      );
    },

    submitImport() {
      try {
        const cleaned = sanitizeJsonPaste(document.getElementById('importJsonArea').value);
        const obj = JSON.parse(cleaned);
        const pin = document.getElementById('importPinInput').value.trim();
        const uid = 'prof_' + Date.now();
        const meta = {
          uid,
          authType: 'profile',
          name: obj.name || obj.displayName || 'Imported Studio',
          email: obj.email || 'Private Vault',
          avatarUrl: obj.avatarUrl || '',
          accent: obj.accent || 'tangerine',
          uiMode: obj.uiMode || 'light',
          layoutMode: obj.layoutMode || 'dual',
          hasPin: Boolean(pin),
        };
        const vault = emptyVault(obj);
        const saved = bridgeSaveVault(meta, vault, pin);
        meta.hasPin = saved.hasPin;
        app.closeModal();
        enterUnlockedWorkspace(meta, vault);
        toast('Encrypted & imported!');
      } catch (e) {
        toast('Invalid JSON — check braces/quotes: ' + e.message);
      }
    },

    exportMyConfig() {
      const m = state.activeMeta;
      const v = state.activeVault;
      if (!m || !v) return;
      const bundle = JSON.stringify({
        name: m.name,
        email: m.email,
        accent: m.accent,
        uiMode: m.uiMode || 'light',
        layoutMode: m.layoutMode,
        ...v,
      }, null, 2);
      state._lastExport = bundle;
      openModal(
        'Private Setup Backup',
        'Keep this JSON private — contains your credentials & repos',
        `<div class="log-box">${esc(bundle)}</div>`,
        `<button class="primary-btn" onclick="app.copyBackupJson()">Copy JSON</button>`,
        true
      );
    },

    copyBackupJson() {
      if (state._lastExport && hasBridge()) {
        window.ClipForgeBridge.copyText('Studio Backup JSON', state._lastExport);
      }
    },

    openSaveBackupModal() {
      if (!hasBridge() || typeof window.ClipForgeBridge.exportBackupFile !== 'function') {
        toast('Requires Android APK v2.6+');
        return;
      }
      const m = state.activeMeta;
      openModal(
        'Save & Link Encrypted .cfvault',
        'Survives uninstall, reinstall & new phones (AES-256 + PBKDF2)',
        `<p class="help-text" style="margin-top:0">Choose a Backup Password (4+ chars). If you already use a Vault PIN, reusing your PIN lets you restore in one step.</p>
         <div class="form-row"><label for="exportBackupPassInput">Backup Password (4+ chars)${m?.email ? ' for ' + esc(m.email) : ''}</label><input id="exportBackupPassInput" type="password" placeholder="Enter backup password or PIN" autofocus /></div>`,
        `<button class="primary-btn" onclick="app.submitExportBackup()">Choose Save Location…</button>`,
        true
      );
    },

    submitExportBackup() {
      const pass = (document.getElementById('exportBackupPassInput')?.value || '').trim();
      if (pass.length < 4) { toast('Use at least 4 characters'); return; }
      app.closeModal();
      window.ClipForgeBridge.exportBackupFile(pass);
    },

    restoreBackupFile() {
      if (!hasBridge() || typeof window.ClipForgeBridge.importBackupFile !== 'function') {
        toast('Requires Android APK v2.6+');
        return;
      }
      window.ClipForgeBridge.importBackupFile();
    },

    submitRestorePassphrase() {
      const pass = (document.getElementById('restorePassInput')?.value || '').trim();
      const uri = state._pendingRestoreUri;
      if (!pass || !uri) { toast('Enter your Backup Password'); return; }
      const btn = document.getElementById('restoreRunBtn');
      if (btn) { btn.disabled = true; btn.textContent = 'Decrypting…'; }
      window.ClipForgeBridge.completeRestoreFromUri(uri, pass);
    },

    removeMyPin() {
      const m = state.activeMeta;
      const v = state.activeVault;
      if (!m || !v) return;
      bridgeSaveVault(m, v, '__REMOVE_PIN__');
      m.hasPin = false;
      applyAccountThemeAndLayout();
      toast('Passcode removed from this profile');
    },

    async syncRepoSecrets(target) {
      await app.saveSettings(true);
      const v = state.activeVault;
      if (!v?.ghToken) { toast('Enter your GitHub PAT first'); return; }
      const isClips = target === 'clips';
      const repo = isClips ? v.peakRepo : v.townRepo;
      if (!repo || !repo.includes('/')) {
        toast(`Enter a valid ${isClips ? 'Clips' : '3D Stories'} Repo (owner/repo) first`);
        return;
      }

      const secretsMap = {};
      const skipped = [];
      if (v.oauthClientId) secretsMap.GOOGLE_CLIENT_ID = v.oauthClientId;
      else skipped.push('GOOGLE_CLIENT_ID missing — enter Google OAuth Client ID');
      if (v.oauthClientSecret) secretsMap.GOOGLE_CLIENT_SECRET = v.oauthClientSecret;

      if (isClips) {
        if (v.aiKey) secretsMap.PEAKCUT_AI_KEY = v.aiKey;
        else if (v.aiProvider !== 'ollama' && v.aiProvider !== 'lmstudio') skipped.push('PEAKCUT_AI_KEY skipped — Active AI Key is empty');
        if (v.aiProvider) secretsMap.PEAKCUT_AI_PROVIDER = v.aiProvider;
        if (v.aiModels) secretsMap.PEAKCUT_AI_MODELS = v.aiModels;
        if (v.aiBaseUrl) secretsMap.PEAKCUT_AI_BASE_URL = v.aiBaseUrl;
        const cid = v.peakCid || v.ytChannels?.[0]?.id || '';
        const rt = v.peakRt || v.refreshToken || '';
        if (cid && rt) {
          secretsMap.YT_ACCOUNTS_JSON = JSON.stringify([{
            id: `yt_${cid}`,
            platform: 'youtube',
            name: v.peakLabel || 'Clips Channel',
            added: Math.floor(Date.now() / 1000),
            refresh_token: rt,
          }]);
        } else {
          skipped.push(!cid
            ? 'YT_ACCOUNTS_JSON skipped — enter Clips Channel ID or tap Connect Google'
            : 'YT_ACCOUNTS_JSON skipped — Refresh Token empty (tap Connect Google first!)');
        }
      } else {
        const cid = v.townCid || v.ytChannels?.[0]?.id || '';
        const rt = v.townRt || v.refreshToken || '';
        if (cid && rt) {
          secretsMap.TOWN_YT_ACCOUNTS_JSON = JSON.stringify({
            [`yt_${cid}`]: { channel_id: cid, title: v.townLabel || '3D Stories', refresh_token: rt },
          });
        } else {
          skipped.push(!cid
            ? 'TOWN_YT_ACCOUNTS_JSON skipped — enter 3D Channel ID or tap Connect Google'
            : 'TOWN_YT_ACCOUNTS_JSON skipped — Refresh Token empty (tap Connect Google first!)');
        }
      }

      if (!Object.keys(secretsMap).length) {
        toast('Nothing to sync yet — enter API keys or connect Google first');
        return;
      }

      openModal('Syncing Encrypted Secrets…', `${repo} via Libsodium`, '<div class="empty-state">Encrypting with repo public key &amp; uploading…</div>', '', true);
      const res = await nativeSyncSecrets(repo, v.ghToken, secretsMap);
      if (res.error) {
        openModal('Secret Sync Failed', repo, `<div class="log-box log-err">${esc(res.error)}</div>`, '', true);
        return;
      }
      const synced = res.synced || [];
      const failed = res.failed || [];
      const html = `
        <div class="log-box">
          ${synced.map((s) => `<span class="log-hi">✓ ${esc(s)} synced to ${esc(repo)}</span>`).join('\n')}
          ${failed.length ? '\n' + failed.map((f) => `<span class="log-err">✕ ${esc(f)}</span>`).join('\n') : ''}
          ${skipped.length ? '\n' + skipped.map((w) => `<span style="color:#FBBF24">⚠ ${esc(w)}</span>`).join('\n') : ''}
        </div>`;
      const modalTitle = failed.length ? 'Partial Secret Sync' : (skipped.length ? 'Synced (Missing Tokens Warning)' : 'Secrets Synced Cleanly!');
      openModal(modalTitle, repo, html, '', true);
      app.refreshAll();
    },

    switchTab(tab) {
      state.activeTab = tab;
      setShield(tab === 'settings' && state.shieldPreferred);
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      document.getElementById(`tab-${tab}`).classList.add('active');
      document.querySelectorAll('.nav-item').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-tab') === tab);
      });
      requestAnimationFrame(() => positionLiquidDockPill());
      document.getElementById('mainScroll').scrollTop = 0;
    },

    hideBanner() { showBanner(''); },

    openExternal(url) {
      if (!url) return;
      if (hasBridge()) window.ClipForgeBridge.openUrl(url);
      else window.open(url, '_blank');
    },

    async refreshAll() {
      const m = state.activeMeta;
      const v = state.activeVault;
      if (!m || !v || state.refreshing) return;
      state.refreshing = true;
      const btn = document.getElementById('refreshAllBtn');
      btn.classList.add('spinning');
      try {
        await refreshGoogleStatsIfToken(m, v);
        const personalCid = v.personalCid || v.ytChannels?.[0]?.id || '';
        const [pf, tf, prf, pr, tr, _st, ps, ts] = await Promise.all([
          fetchChannelRss(v.peakCid, v.peakLabel || 'Clips'),
          fetchChannelRss(v.townCid, v.townLabel || '3D Stories'),
          m.layoutMode === 'youtube' ? fetchChannelRss(personalCid, v.ytChannels?.[0]?.title || m.name) : Promise.resolve([]),
          fetchRuns(v.peakRepo, v),
          fetchRuns(v.townRepo, v),
          fetchTownStories(v),
          fetchSecretsMeta(v.peakRepo, v),
          fetchSecretsMeta(v.townRepo, v),
        ]);
        state.peakFeed = pf;
        state.townFeed = tf;
        state.personalFeed = prf;
        state.peakRuns = pr;
        state.townRuns = tr;
        state.peakSecrets = ps;
        state.townSecrets = ts;
        if (v.serverUrl) {
          app.refreshServerStatus().catch(() => {});
        }
        renderAll();
      } finally {
        state.refreshing = false;
        btn.classList.remove('spinning');
      }
    },

    dispatchPeakCut(mode, targetDay = '') {
      if (state.activeVault) dispatchWorkflow(state.activeVault.peakRepo, 'viral-shorts.yml', { mode, target_day: targetDay });
    },

    dispatchPeakCutFromForm() {
      if (!state.activeVault) return;
      dispatchWorkflow(state.activeVault.peakRepo, 'viral-shorts.yml', {
        mode: document.getElementById('peakModeSelect').value,
        target_day: document.getElementById('peakTargetDay').value.trim(),
      });
    },

    dispatchPeakLong() {
      if (state.activeVault) dispatchWorkflow(state.activeVault.peakRepo, 'viral-long.yml', {});
    },

    openStageHeroPrompt() {
      const tomorrow = istParts(new Date(Date.now() + 86400000)).dateStr;
      app.switchTab('peakcut');
      app.setClipsSubtab('workflows');
      document.getElementById('peakModeSelect').value = 'prepare_hero';
      document.getElementById('peakTargetDay').value = tomorrow;
      toast(`Prepared for ${tomorrow} — tap Trigger!`);
    },

    dispatchTownShorts(mode, story = '', scale = '0.67') {
      if (state.activeVault) dispatchWorkflow(state.activeVault.townRepo, 'town-shorts.yml', { mode, story, scale });
    },

    dispatchTownFromForm() {
      if (!state.activeVault) return;
      dispatchWorkflow(state.activeVault.townRepo, 'town-shorts.yml', {
        mode: document.getElementById('townModeSelect').value,
        story: document.getElementById('townStorySelect').value,
        scale: document.getElementById('townScaleSelect').value,
      });
    },

    async inspectRun(repo, runId, runName) {
      const v = state.activeVault;
      openModal(runName || `Run #${runId}`, `${repo} • Run ${runId}`, '<div class="empty-state">Loading cloud job logs…</div>');
      const foot = `<button class="primary-btn" onclick="app.openExternal('https://github.com/${esc(repo)}/actions/runs/${runId}')">Open Run on GitHub ↗</button>`;
      if (!v?.ghToken) {
        openModal(runName, repo, '<p class="help-text">Add your GitHub token in Vault to inspect live job logs inside the app.</p>', foot);
        return;
      }
      const jobsRes = await nativeFetch(`https://api.github.com/repos/${repo}/actions/runs/${runId}/jobs`, { headers: ghHeaders(v) });
      if (!jobsRes.ok) { openModal(runName, repo, `<div class="log-box log-err">${esc(ghErrMsg(jobsRes))}</div>`, foot); return; }
      const jobs = JSON.parse(jobsRes.body).jobs || [];
      if (!jobs.length) { openModal(runName, repo, '<div class="empty-state">Job queued…</div>', foot); return; }
      const targetJob = jobs.find((j) => j.conclusion === 'failure') || jobs.find((j) => j.status === 'in_progress') || jobs[0];
      const logRes = await nativeFetch(`https://api.github.com/repos/${repo}/actions/jobs/${targetJob.id}/logs`, { headers: ghHeaders(v) });
      if (!logRes.ok) { openModal(runName, repo, `<div class="log-box log-err">Logs: ${esc(ghErrMsg(logRes))}</div>`, foot); return; }
      const lines = logRes.body.split('\n');
      const hi = lines.filter((l) => /\[(PICK-HERO|STAGED-HERO|PICK|UPLOAD|LIVE|SKIP|COOLDOWN|ERROR|FAIL|NONE)\]|youtu\.be|youtube\.com\/shorts/i.test(l));
      const formatted = [...(hi.length ? ['=== KEY EVENTS ===', ...hi.slice(-25), ''] : []), '=== LOG TAIL ===', ...lines.slice(-60)]
        .map((l) => /error|fail|invalid_grant/i.test(l) ? `<span class="log-err">${esc(l)}</span>` : (/\[(LIVE|UPLOAD|STAGED-HERO|PICK-HERO|PICK)\]|youtu/i.test(l) ? `<span class="log-hi">${esc(l)}</span>` : esc(l)))
        .join('\n');
      openModal(runName, `Job ${targetJob.name} • ${targetJob.conclusion || targetJob.status}`, `<div class="log-box">${formatted}</div>`, foot);
    },

    async inspectStory(slug) {
      const v = state.activeVault;
      if (!v?.townRepo) return;
      openModal(slug, 'Loading story.json…', '<div class="empty-state">Fetching script…</div>');
      const res = await nativeFetch(`https://raw.githubusercontent.com/${v.townRepo}/main/stories/${encodeURIComponent(slug)}/story.json?_=${Date.now()}`, { headers: ghHeaders(v) });
      if (!res.ok) { openModal(slug, 'Error', `<div class="log-box log-err">${esc(ghErrMsg(res))}</div>`); return; }
      let data; try { data = JSON.parse(res.body); } catch { data = null; }
      if (!data) { openModal(slug, 'Raw', `<div class="log-box">${esc(res.body.slice(0, 4000))}</div>`); return; }
      const ytTitle = data.youtube?.title || data.title || slug;
      const hook = data.hook || data.beats?.[0]?.narration || '';
      const beats = (data.beats || data.scenes || []).map((b, i) => `<div style="padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.08)"><strong>#${i + 1}</strong> ${esc(b.narration || b.line || b.text || JSON.stringify(b))}</div>`).join('');
      const body = `<div style="margin-bottom:8px"><strong>Title:</strong> ${esc(ytTitle)}</div>${hook ? `<div style="margin-bottom:10px;color:var(--brand-deep)"><strong>Hook:</strong> ${esc(hook)}</div>` : ''}<div class="log-box" style="white-space:normal">${beats}</div>`;
      const foot = `<button class="secondary-btn" onclick="app.dispatchTownShorts('test_render','${esc(slug)}','0.67');app.closeModal()">Test Render</button><button class="primary-btn cyan" onclick="app.dispatchTownShorts('auto','${esc(slug)}','0.67');app.closeModal()">Render &amp; Upload</button>`;
      openModal(slug, `Theme: ${data.theme || data.world || '3D Town'}`, body, foot);
    },

    closeModal(e) {
      if (e && e.target && e.target.id !== 'modalOverlay') return;
      state.oauthModalOpen = false;
      document.getElementById('modalOverlay').classList.add('hidden');
      setShield(state.activeTab === 'settings' && state.shieldPreferred);
    },

    async saveSettings(silent = false) {
      const m = state.activeMeta;
      const v = state.activeVault;
      if (!m || !v) return;

      const btn = document.getElementById('saveSettingsBtn');
      if (btn && !silent) { btn.disabled = true; btn.textContent = 'Encrypting…'; }
      try {
        const newPin = document.getElementById('wsPinInput').value.trim();
        m.uiMode = document.getElementById('wsUiModeSelect').value;
        m.layoutMode = document.getElementById('wsLayoutSelect').value;
        m.accent = document.getElementById('wsAccentSelect').value;

        const rawPersonal = document.getElementById('personalCidInput').value.trim();
        const rawPeak = document.getElementById('peakCidInput').value.trim();
        const rawTown = document.getElementById('townCidInput').value.trim();
        const [personalCid, peakCid, townCid] = await Promise.all([
          rawPersonal && !/^UC[A-Za-z0-9_-]{20,}$/.test(rawPersonal) ? resolveChannelInput(rawPersonal) : rawPersonal,
          rawPeak && !/^UC[A-Za-z0-9_-]{20,}$/.test(rawPeak) ? resolveChannelInput(rawPeak) : rawPeak,
          rawTown && !/^UC[A-Za-z0-9_-]{20,}$/.test(rawTown) ? resolveChannelInput(rawTown) : rawTown,
        ]);

        const vaultAiKey = document.getElementById('aiKeyInput').value.trim();
        const nextVault = emptyVault({
          ...v,
          displayName: document.getElementById('wsTitleInput').value.trim() || m.name || 'ClipForge Studio',
          ghToken: document.getElementById('ghTokenInput').value.trim(),
          aiKey: vaultAiKey,
          serverUrl: document.getElementById('serverUrlInput').value.trim(),
          serverToken: document.getElementById('serverTokenInput').value.trim(),
          oauthClientId: document.getElementById('wsOAuthCidInput').value.trim(),
          oauthClientSecret: document.getElementById('wsOAuthSecInput').value.trim(),
          personalCid,
          peakLabel: document.getElementById('peakLabelInput').value.trim() || 'Clips Channel',
          peakRepo: document.getElementById('peakRepoInput').value.trim(),
          peakCid,
          peakRt: document.getElementById('peakRtInput').value.trim(),
          townLabel: document.getElementById('townLabelInput').value.trim() || '3D Stories',
          townRepo: document.getElementById('townRepoInput').value.trim(),
          townCid,
          townRt: document.getElementById('townRtInput').value.trim(),
        });

        const saved = bridgeSaveVault(m, nextVault, newPin);
        m.hasPin = saved.hasPin;
        state.activeVault = nextVault;
        document.getElementById('wsPinInput').value = '';
        applyAccountThemeAndLayout();
        if (!silent) {
          toast('Vault encrypted & saved!');
          app.refreshAll();
        }
      } finally {
        if (btn && !silent) { btn.disabled = false; btn.textContent = 'Encrypt & Save Vault'; }
      }
    },
  };

  window.__cfHooks = {
    nativeFetch,
    toast,
    esc,
    openModal,
    closeModal: () => app.closeModal(),
    runDirectAiPrompt,
    applyThemeAndLayout: applyAccountThemeAndLayout,
    getActiveMeta: () => state.activeMeta,
    getActiveVault: () => state.activeVault,
    saveVault(nextVault) {
      if (!state.activeMeta || !nextVault) return false;
      state.activeVault = nextVault;
      bridgeSaveVault(state.activeMeta, nextVault, '');
      return true;
    },
    copyText(label, text) {
      if (hasBridge() && window.ClipForgeBridge.copyText) {
        window.ClipForgeBridge.copyText(String(label || 'Text'), String(text || ''));
      } else if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(String(text || '')).then(() => toast(`Copied ${label}`));
      }
    },
  };

  window.__handleBackButton = () => {
    const modal = document.getElementById('modalOverlay');
    if (!modal.classList.contains('hidden')) { app.closeModal(); return true; }
    const gate = document.getElementById('authGate');
    if (!gate.classList.contains('hidden') && state.activeMeta) { enterUnlockedWorkspace(state.activeMeta, state.activeVault); return true; }
    if (state.activeTab !== 'overview') { app.switchTab('overview'); return true; }
    return false;
  };

  document.getElementById('refreshAllBtn').addEventListener('click', () => app.refreshAll());
  window.addEventListener('resize', () => requestAnimationFrame(() => positionLiquidDockPill()));

  if (hasBridge()) {
    try {
      const info = JSON.parse(window.ClipForgeBridge.getAppInfo());
      document.getElementById('appVersionLabel').textContent = `v${info.version} • ${info.encryption}`;
      const badge = document.getElementById('appVersionBadge');
      if (badge) badge.textContent = `v${info.version}`;
    } catch {}
  }

  state.profiles = bridgeListProfiles();
  const lastUid = hasBridge() ? window.ClipForgeBridge.getLastUid() : '';
  const lastProfile = state.profiles.find((p) => p.uid === lastUid);
  if (lastProfile && !lastProfile.hasPin) {
    const res = bridgeUnlockVault(lastProfile.uid, '');
    if (res.ok) {
      enterUnlockedWorkspace(lastProfile, res.vault);
    } else {
      renderAuthGate();
      document.getElementById('authGate').classList.remove('hidden');
    }
  } else {
    renderAuthGate();
    document.getElementById('authGate').classList.remove('hidden');
    if (lastProfile && lastProfile.hasPin) {
      app.requestOpenProfile(lastProfile.uid);
    }
  }
})();
