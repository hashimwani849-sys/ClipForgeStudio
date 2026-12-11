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

  function nativeActivatePro(licenseKey) {
    if (!hasBridge() || !window.ClipForgeBridge.activateProLicense) {
      return Promise.resolve({ ok: false, error: 'License activation runs inside the Android APK.' });
    }
    const id = 'p_' + (reqSeq++);
    return new Promise((resolve) => {
      pendingHttp.set(id, resolve);
      window.ClipForgeBridge.activateProLicense(id, licenseKey);
    });
  }

  function refreshBillingState() {
    let info = { isPro: false, plan: 'free', priceDisplay: '₹299 / $4.99 Lifetime', hasCheckoutUrl: false, checkoutUrl: '' };
    if (hasBridge() && window.ClipForgeBridge.getBillingInfo) {
      try { info = JSON.parse(window.ClipForgeBridge.getBillingInfo()); } catch {}
    }
    state.billing = info;

    const authBtn = document.getElementById('authProBtn');
    const topBtn = document.getElementById('topProBtn');
    const upgCard = document.getElementById('upgradeBannerCard');
    const priceTag = document.getElementById('proPriceTag');

    if (authBtn) {
      authBtn.textContent = info.isPro ? '★ ClipForge Pro Active' : `★ Free Plan • Upgrade (${info.priceDisplay})`;
      authBtn.className = info.isPro ? 'pro-pill active' : 'pro-pill';
    }
    if (topBtn) {
      topBtn.textContent = info.isPro ? 'PRO' : 'FREE';
      topBtn.className = info.isPro ? 'pro-pill active' : 'pro-pill';
    }
    if (upgCard) upgCard.classList.toggle('hidden', Boolean(info.isPro));
    if (priceTag) priceTag.textContent = info.priceDisplay || '₹299 / $4.99 Lifetime';
    return info;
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
      aiKey: '',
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
    billing: { isPro: false, plan: 'free', priceDisplay: '₹299 / $4.99 Lifetime', hasCheckoutUrl: false, checkoutUrl: '' },
    profiles: [],
    activeMeta: null,
    activeVault: null,
    pendingOAuth: null,
    activeTab: 'overview',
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
    state.peakSecrets = null;
    state.townSecrets = null;
    [
      'ghTokenInput', 'aiKeyInput', 'wsOAuthCidInput', 'wsOAuthSecInput',
      'oauthClientIdInput', 'oauthClientSecretInput', 'wsPinInput', 'peakRtInput', 'townRtInput',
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
                <div class="story-sub">${esc(p.email || 'Private Profile')} • ${esc(p.layoutMode || 'dual')}</div>
              </div>
            </div>
            <div style="display:flex;gap:6px;align-items:center">
              <span class="badge ${p.hasPin ? 'warn' : 'ok'}">${p.hasPin ? 'Locked' : 'Open'}</span>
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
    const hasGh = Boolean(v.ghToken);
    const hasRepo = Boolean(v.peakRepo || v.townRepo || lm === 'youtube');
    const hasAi = Boolean(v.aiKey || lm === 'town' || lm === 'youtube');

    if (hasCh && hasGh && hasRepo && hasAi) {
      card.classList.add('hidden');
      return;
    }
    card.classList.remove('hidden');
    const chip = (done, label) =>
      `<span class="step-chip ${done ? 'done' : 'todo'}" onclick="app.switchTab('settings')">${done ? '✓' : '•'} ${esc(label)}</span>`;
    row.innerHTML = [
      chip(hasCh, 'YouTube Channel'),
      chip(hasGh, 'GitHub PAT'),
      ...(lm !== 'youtube' ? [chip(hasRepo, 'Cloud Repo(s)')] : []),
      ...(lm === 'dual' || lm === 'clips' ? [chip(hasAi, 'Gemini AI Key')] : []),
      chip(Boolean(m.hasPin), 'Passcode Lock'),
    ].join('');
  }

  function applyAccountThemeAndLayout() {
    const m = state.activeMeta;
    const v = state.activeVault;
    if (!m || !v) return;

    document.body.className = `theme-${m.accent || 'violet'}`;
    document.getElementById('headerStudioTitle').textContent = v.displayName || m.name || 'ClipForge Studio';
    document.getElementById('topUserName').textContent = m.name || 'Account';

    const avatarHtml = m.avatarUrl
      ? `<img src="${esc(m.avatarUrl)}" alt=""/>`
      : esc((m.name || 'U')[0].toUpperCase());
    document.getElementById('topAvatar').innerHTML = avatarHtml;
    document.getElementById('profAvatarLg').innerHTML = avatarHtml;
    document.getElementById('profName').textContent = m.name || 'Creator';
    document.getElementById('profEmail').textContent = m.email || 'Encrypted Session';

    const modeNames = { dual: 'Dual Studio', youtube: 'Personal YouTube', clips: 'Clips Engine', town: '3D Story Engine' };
    document.getElementById('profTags').innerHTML = `
      <span class="pill pill-accent">${esc(modeNames[m.layoutMode] || 'Dual Studio')}</span>
      <span class="badge ${m.hasPin ? 'ok' : 'warn'}">${m.hasPin ? '🔒 PIN Protected' : 'No PIN'}</span>`;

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

    if (lm === 'youtube') {
      kpiGrid.classList.add('single');
      cardPeak.classList.remove('hidden');
      cardTown.classList.add('hidden');
      goldenCard.classList.add('hidden');
      navPeak.classList.add('hidden');
      navTown.classList.add('hidden');
      document.getElementById('bottomNav').style.gridTemplateColumns = 'repeat(2, 1fr)';
    } else if (lm === 'clips') {
      kpiGrid.classList.add('single');
      cardPeak.classList.remove('hidden');
      cardTown.classList.add('hidden');
      goldenCard.classList.remove('hidden');
      document.getElementById('schedPeakRow').classList.remove('hidden');
      document.getElementById('schedTownRow').classList.add('hidden');
      navPeak.classList.remove('hidden');
      navTown.classList.add('hidden');
      document.getElementById('bottomNav').style.gridTemplateColumns = 'repeat(3, 1fr)';
    } else if (lm === 'town') {
      kpiGrid.classList.add('single');
      cardPeak.classList.add('hidden');
      cardTown.classList.remove('hidden');
      goldenCard.classList.remove('hidden');
      document.getElementById('schedPeakRow').classList.add('hidden');
      document.getElementById('schedTownRow').classList.remove('hidden');
      navPeak.classList.add('hidden');
      navTown.classList.remove('hidden');
      document.getElementById('bottomNav').style.gridTemplateColumns = 'repeat(3, 1fr)';
    } else {
      kpiGrid.classList.remove('single');
      cardPeak.classList.remove('hidden');
      cardTown.classList.remove('hidden');
      goldenCard.classList.remove('hidden');
      document.getElementById('schedPeakRow').classList.remove('hidden');
      document.getElementById('schedTownRow').classList.remove('hidden');
      navPeak.classList.remove('hidden');
      navTown.classList.remove('hidden');
      document.getElementById('bottomNav').style.gridTemplateColumns = 'repeat(4, 1fr)';
    }

    document.getElementById('modeBadgeLabel').textContent = modeNames[lm] || 'Workspace';
    document.getElementById('kpiPeakName').textContent = lm === 'youtube' ? (v.ytChannels?.[0]?.title || m.name) : (v.peakLabel || 'Clips Channel');
    document.getElementById('kpiTownName').textContent = v.townLabel || '3D Stories';
    document.getElementById('schedPeakTitle').textContent = `${v.peakLabel || 'Clips'} Daily Short`;
    document.getElementById('schedTownTitle').textContent = `${v.townLabel || '3D Stories'} Short`;
    document.getElementById('peakTabTitle').textContent = `${v.peakLabel || 'Clips'} • Engine`;
    document.getElementById('townTabTitle').textContent = `${v.townLabel || '3D Stories'} • Engine`;
    document.getElementById('navPeakBtn').querySelector('.nav-txt').textContent = v.peakLabel || 'Clips';
    document.getElementById('navTownBtn').querySelector('.nav-txt').textContent = v.townLabel || '3D Stories';

    renderQuickActions(m, v);

    document.getElementById('wsTitleInput').value = v.displayName || m.name || 'ClipForge Studio';
    document.getElementById('wsLayoutSelect').value = m.layoutMode || 'dual';
    document.getElementById('wsAccentSelect').value = m.accent || 'violet';
    document.getElementById('wsPinInput').value = '';
    document.getElementById('ghTokenInput').value = v.ghToken || '';
    document.getElementById('aiKeyInput').value = v.aiKey || '';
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

    const pinBadge = document.getElementById('pinStatusBadge');
    pinBadge.textContent = m.hasPin ? '🔒 PIN Active' : 'No PIN Set';

    const ghBadge = document.getElementById('ghAuthBadge');
    ghBadge.textContent = v.ghToken ? 'PAT Saved' : 'Read-Only';
    ghBadge.className = `badge ${v.ghToken ? 'ok' : 'warn'}`;
  }

  function renderQuickActions(m, v) {
    const lm = m.layoutMode || 'dual';
    const grid = document.getElementById('quickActionsGrid');
    const btns = [];
    if ((lm === 'dual' || lm === 'clips') && v.peakRepo) {
      btns.push(`<button class="action-btn btn-red" onclick="app.dispatchPeakCut('auto')"><span class="btn-main">Publish ${esc(v.peakLabel || 'Clips')}</span><span class="btn-sub">viral-shorts • auto</span></button>`);
      btns.push(`<button class="action-btn btn-purple" onclick="app.openStageHeroPrompt()"><span class="btn-main">Pre-Stage Hero Clip</span><span class="btn-sub">prepare_hero queue</span></button>`);
    }
    if ((lm === 'dual' || lm === 'town') && v.townRepo) {
      btns.push(`<button class="action-btn btn-cyan" onclick="app.dispatchTownShorts('auto')"><span class="btn-main">Publish ${esc(v.townLabel || '3D Short')}</span><span class="btn-sub">town-shorts • auto</span></button>`);
    }
    if (lm === 'youtube' || (!v.peakRepo && !v.townRepo)) {
      const chId = v.personalCid || v.ytChannels?.[0]?.id || '';
      if (chId) {
        btns.push(`<button class="action-btn btn-red" onclick="app.openExternal('https://studio.youtube.com/channel/${esc(chId)}')"><span class="btn-main">Open YT Studio</span><span class="btn-sub">Analytics &amp; Revenue</span></button>`);
      }
      btns.push(`<button class="action-btn btn-cyan" onclick="app.startGoogleOAuth('primary')"><span class="btn-main">Sync Google Account</span><span class="btn-sub">Live subscriber stats</span></button>`);
    }
    btns.push(`<button class="action-btn btn-dark" onclick="app.switchTab('settings')"><span class="btn-main">Vault, Keys &amp; Sync</span><span class="btn-sub">API keys &amp; GitHub Secrets</span></button>`);
    grid.innerHTML = btns.join('');
  }

  async function resolveChannelInput(raw) {
    const val = (raw || '').trim();
    if (!val) return '';
    if (/^UC[A-Za-z0-9_-]{20,}$/.test(val)) return val;
    const handleUrl = val.startsWith('http')
      ? val
      : (val.startsWith('@') ? `https://www.youtube.com/${val}` : `https://www.youtube.com/@${val}`);
    const res = await nativeFetch(handleUrl);
    if (res.ok && res.body) {
      const m = res.body.match(/"(?:externalId|channelId)":"(UC[A-Za-z0-9_-]{20,})"/);
      if (m) return m[1];
    }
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
    if (!cid) return [];
    const res = await nativeFetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(cid)}&_=${Date.now()}`);
    return res.ok ? parseRssXml(res.body, tag) : [];
  }

  async function fetchRuns(repo, v) {
    if (!repo) return [];
    const res = await nativeFetch(`https://api.github.com/repos/${repo}/actions/runs?per_page=8`, { headers: ghHeaders(v) });
    if (!res.ok) return [];
    try { return JSON.parse(res.body).workflow_runs || []; } catch { return []; }
  }

  async function fetchSecretsMeta(repo, v) {
    if (!v.ghToken || !repo) return null;
    const res = await nativeFetch(`https://api.github.com/repos/${repo}/actions/secrets`, { headers: ghHeaders(v) });
    if (!res.ok) return { error: `HTTP ${res.status}` };
    try { return JSON.parse(res.body).secrets || []; } catch { return null; }
  }

  async function fetchTownStories(v) {
    state.stories = [];
    state.priorityOrder = [];
    if (!v.townRepo) return;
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
    const pillCls = item.isTown ? 'pill-cyan' : 'pill-red';
    const pill = showChannelPill ? `<span class="pill ${pillCls}">${esc(item.channel)}</span>` : '';
    return `
      <div class="video-item" onclick="app.openExternal('${esc(item.url)}')">
        <img class="video-thumb" src="${esc(item.thumb)}" alt="" loading="lazy" />
        <div class="video-info">
          <div class="video-title">${esc(item.title)}</div>
          <div class="video-meta">${pill}<span class="views-strong">${fmtNum(item.views)} views</span><span>• ${esc(item.ist.shortLabel)} IST</span></div>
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
      ? 'Set Channel ID in Settings'
      : (peakToday.length ? `Today: ${fmtNum(peakToday[0].views)} views (${peakToday[0].title.slice(0, 22)}…)` : (peakActive ? 'Cloud job running…' : `${primaryFeed.length} feed videos loaded`));
    document.getElementById('dotPeakCut').className = `status-dot ${peakToday.length ? 'green' : (peakActive ? 'amber' : (primaryFeed.length ? 'amber' : 'red'))}`;

    const townTotal = state.townFeed.reduce((a, x) => a + x.views, 0);
    const townToday = state.townFeed.filter((x) => x.ist.dateStr === nowIst.dateStr);
    const townActive = state.townRuns.some((r) => r.status !== 'completed');
    document.getElementById('ovTownViews').textContent = state.townFeed.length ? fmtNum(townTotal) : '—';
    document.getElementById('ovTownCount').textContent = `${state.townFeed.length} Shorts`;
    document.getElementById('ovTownToday').textContent = !v.townCid
      ? 'Set Channel ID in Settings'
      : (townToday.length ? `Today: ${fmtNum(townToday[0].views)} views (${townToday[0].title.slice(0, 22)}…)` : (townActive ? '3D Render running…' : `${state.townFeed.length} feed Shorts loaded`));
    document.getElementById('dotTown').className = `status-dot ${townToday.length ? 'green' : (townActive ? 'amber' : (state.townFeed.length ? 'amber' : 'red'))}`;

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
      : '<div class="empty-state">Add your YouTube Channel ID or sign in with Google in Settings to load videos.</div>';

    document.getElementById('peakHeroStats').innerHTML = primaryFeed.length
      ? `<strong>${fmtNum(peakTotal)}</strong> feed views • Best: <strong>${fmtNum(peakMax)}</strong> views`
      : 'Configure your Clips Repo & Channel ID in Settings.';
    document.getElementById('peakFeedCount').textContent = `${primaryFeed.length} videos`;
    document.getElementById('peakFeed').innerHTML = primaryFeed.length ? primaryFeed.map((x) => renderVideoItem(x, false)).join('') : '<div class="empty-state">No uploads loaded</div>';
    document.getElementById('peakRunsList').innerHTML = state.peakRuns.length ? state.peakRuns.slice(0, 6).map((r) => renderRunItem(v.peakRepo, r)).join('') : '<div class="empty-state">No runs loaded</div>';
    document.getElementById('peakStudioBtn').onclick = () => v.peakCid ? app.openExternal(`https://studio.youtube.com/channel/${v.peakCid}`) : toast('Set Channel ID in Settings');

    document.getElementById('townHeroStats').innerHTML = state.townFeed.length
      ? `<strong>${fmtNum(townTotal)}</strong> total views across <strong>${state.townFeed.length}</strong> Shorts`
      : 'Configure your 3D Stories Repo & Channel ID in Settings.';
    document.getElementById('townFeedCount').textContent = `${state.townFeed.length} Shorts`;
    document.getElementById('townFeed').innerHTML = state.townFeed.length ? state.townFeed.map((x) => renderVideoItem(x, false)).join('') : '<div class="empty-state">No uploads loaded</div>';
    document.getElementById('townRunsList').innerHTML = state.townRuns.length ? state.townRuns.slice(0, 6).map((r) => renderRunItem(v.townRepo, r)).join('') : '<div class="empty-state">No runs loaded</div>';
    document.getElementById('townStudioBtn').onclick = () => v.townCid ? app.openExternal(`https://studio.youtube.com/channel/${v.townCid}`) : toast('Set Channel ID in Settings');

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
      : '<div class="empty-state">Configure your 3D Stories repo in Settings</div>';

    renderOAuthHealth(v);
  }

  function renderOAuthHealth(v) {
    const box = document.getElementById('oauthHealthBox');
    if (!v.ghToken || (!v.peakRepo && !v.townRepo)) {
      box.innerHTML = '<div class="empty-state">Add your GitHub token &amp; repos in Settings to track OAuth secret ages.</div>';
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
    if (!repo) { toast('Set your GitHub repo in Settings first'); app.switchTab('settings'); return; }
    if (!v?.ghToken) { showBanner('Add your GitHub PAT in Settings to trigger cloud workflows.', false); app.switchTab('settings'); return; }
    const res = await nativeFetch(`https://api.github.com/repos/${repo}/actions/workflows/${workflowFile}/dispatches`, {
      method: 'POST',
      headers: ghHeaders(v, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ ref: 'main', inputs }),
    });
    if (res.status === 204 || res.ok) {
      toast(`Started ${workflowFile}!`);
      showBanner(`Dispatched ${workflowFile} on ${repo}.`, true);
      setTimeout(() => app.refreshAll(), 2200);
    } else {
      showBanner(`Dispatch failed (HTTP ${res.status}): check GitHub PAT scopes.`, false);
    }
  }

  function openModal(title, sub, bodyHtml, footHtml = '', protectScreen = false) {
    if (protectScreen) setShield(true);
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalSub').textContent = sub;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalFoot').innerHTML = footHtml;
    document.getElementById('modalOverlay').classList.remove('hidden');
  }

  function enterUnlockedWorkspace(meta, vault) {
    refreshBillingState();
    state.activeMeta = meta;
    state.activeVault = emptyVault(vault);
    document.getElementById('authGate').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    app.switchTab('overview');
    app.refreshAll();
  }

  window.__onSessionAutoLocked = () => {
    toast('Session auto-locked for security');
    app.lockAndSwitchAccount();
  };

  window.__onGoogleOAuthComplete = (payload) => {
    document.getElementById('oauthWaitingBox')?.classList.add('hidden');
    const pending = state.pendingOAuth || {};
    state.pendingOAuth = null;
    if (!payload || !payload.ok) {
      toast('Google Login failed: ' + (payload?.error || 'cancelled'));
      return;
    }
    const u = payload.user || {};
    const chs = payload.channels || [];
    const primaryCh = chs[0] || {};

    // Connecting a specific channel slot inside an unlocked workspace
    if ((pending.slot === 'clips' || pending.slot === 'town') && state.activeMeta && state.activeVault) {
      const m = state.activeMeta;
      const v = state.activeVault;
      if (pending.slot === 'clips') {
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
      toast(`Connected ${primaryCh.title || u.email} to ${pending.slot}!`);
      return;
    }

    const uid = 'google_' + (u.id || u.email || Date.now());
    const displayName = (primaryCh.title || u.name || 'Creator') + ' Studio';
    const existing = state.profiles.find((p) => p.uid === uid);
    let baseVault = emptyVault();
    if (existing && !existing.hasPin) {
      const uRes = bridgeUnlockVault(uid, '');
      if (uRes.ok && uRes.vault) baseVault = emptyVault(uRes.vault);
    }

    const meta = {
      uid,
      authType: 'google_oauth',
      name: u.name || primaryCh.title || 'Google Creator',
      email: u.email || '',
      avatarUrl: u.picture || primaryCh.thumb || '',
      accent: existing?.accent || 'violet',
      layoutMode: existing?.layoutMode || (baseVault.peakRepo || baseVault.townRepo ? 'dual' : 'youtube'),
      hasPin: existing?.hasPin || false,
    };

    const nextVault = emptyVault({
      ...baseVault,
      displayName: baseVault.displayName || displayName,
      oauthClientId: pending.clientId || baseVault.oauthClientId,
      oauthClientSecret: pending.clientSecret || baseVault.oauthClientSecret,
      accessToken: payload.accessToken || '',
      refreshToken: payload.refreshToken || baseVault.refreshToken,
      ytChannels: chs,
      personalCid: baseVault.personalCid || primaryCh.id || '',
    });

    if (existing && existing.hasPin) {
      openModal(
        'Unlock Existing Protected Account',
        meta.email,
        `<div class="form-row"><label>Enter your Passcode to sync Google login</label><input id="pinCheckInput" type="password" inputmode="numeric" autofocus /></div>`,
        `<button class="primary-btn btn-purple-solid" onclick="app.finishLockedGoogleSync('${esc(uid)}')">Unlock &amp; Sync</button>`,
        true
      );
      state._pendingSync = { meta, nextVault };
      return;
    }

    if (!existing && state.profiles.length >= 1 && !state.billing.isPro) {
      app.openUpgradeModal('Free tier includes 1 account. Upgrade to Pro for unlimited accounts.');
      return;
    }

    bridgeSaveVault(meta, nextVault, '');
    toast(`Signed in as ${u.email || u.name}!`);
    enterUnlockedWorkspace(meta, nextVault);
  };

  window.app = {
    openUpgradeModal(reason = '') {
      const b = refreshBillingState();
      if (b.isPro) {
        openModal(
          '★ ClipForge Pro Active',
          `Plan: ${b.plan || 'Lifetime'}`,
          `<div class="banner ok" style="margin:0 0 12px">Your device has full ClipForge Pro unlocked (AES-256 encrypted license).</div>
           <div class="feature-list">
             <div>✓ Unlimited Multi-Account Switcher</div>
             <div>✓ Dual Studio Mode (Clips + 3D Stories)</div>
             <div>✓ 1-Tap Libsodium GitHub Secret Sync</div>
             <div>✓ Story Script Inspector &amp; Custom Themes</div>
             <div>✓ Encrypted Backup Export</div>
           </div>`,
          `<button class="secondary-btn" onclick="app.closeModal()">Close</button>`
        );
        return;
      }

      const reasonHtml = reason ? `<div class="banner" style="margin:0 0 10px">${esc(reason)}</div>` : '';
      const buyBtn = b.hasCheckoutUrl
        ? `<button class="primary-btn btn-purple-solid" onclick="app.openExternal('${esc(b.checkoutUrl)}')" style="width:100%;margin-bottom:12px">Buy Pro License (${esc(b.priceDisplay)}) ↗</button>`
        : `<div class="banner" style="margin:0 0 10px">Checkout link not linked yet — ask seller for your Dodo / Pro License Key or configure PRO_CHECKOUT_URL in BillingConfig.</div>`;

      openModal(
        '★ Upgrade to ClipForge Pro',
        `${b.priceDisplay} • Real Verified License`,
        `${reasonHtml}
         <div class="feature-list">
           <div>✓ <strong>Unlimited Accounts</strong> &amp; instant switcher</div>
           <div>✓ <strong>Dual Studio Mode</strong> (Clips + 3D Stories together)</div>
           <div>✓ <strong>1-Tap Libsodium Secret Sync</strong> to GitHub repos</div>
           <div>✓ <strong>Story Script Inspector</strong> &amp; <strong>Custom Themes</strong></div>
           <div>✓ <strong>Encrypted JSON Backup Export</strong></div>
         </div>
         ${buyBtn}
         <div class="form-row">
           <label for="proKeyInput">Already paid? Paste your License Key</label>
           <input id="proKeyInput" type="text" placeholder="Dodo license key or CFPRO..." autocomplete="off" />
         </div>`,
        `<button class="primary-btn btn-green-solid" onclick="app.submitProActivation()">Verify &amp; Unlock Pro</button>`,
        true
      );
    },

    async submitProActivation() {
      const key = document.getElementById('proKeyInput')?.value?.trim() || '';
      if (!key) { toast('Paste your license key first'); return; }
      toast('Verifying license…');
      const res = await nativeActivatePro(key);
      if (!res.ok) {
        toast(res.error || 'Invalid license key');
        return;
      }
      refreshBillingState();
      app.closeModal();
      toast('★ ClipForge Pro unlocked!');
      if (state.activeMeta) renderAll();
    },

    toggleEye(inputId) {
      const el = document.getElementById(inputId);
      if (el) el.type = el.type === 'password' ? 'text' : 'password';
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
        `<button class="primary-btn btn-purple-solid" onclick="app.submitUnlock('${esc(uid)}')">Unlock Vault</button>`,
        true
      );
    },

    submitUnlock(uid) {
      const pin = document.getElementById('pinUnlockInput')?.value || '';
      const p = state.profiles.find((x) => x.uid === uid);
      const res = bridgeUnlockVault(uid, pin);
      if (!res.ok) { toast(res.error || 'Incorrect passcode'); return; }
      app.closeModal();
      enterUnlockedWorkspace(p, res.vault);
    },

    requestDeleteProfile(uid) {
      const p = state.profiles.find((x) => x.uid === uid);
      if (!p) return;
      if (!p.hasPin) {
        bridgeDeleteProfile(uid, '');
        renderAuthGate();
        toast('Account deleted');
        return;
      }
      openModal(
        `Delete ${p.name}?`,
        'Passcode required to remove encrypted vault',
        `<div class="form-row"><label>Enter Passcode to Confirm Delete</label><input id="pinDeleteInput" type="password" inputmode="numeric" autofocus /></div>`,
        `<button class="primary-btn btn-red-solid" onclick="app.submitDelete('${esc(uid)}')">Delete Account</button>`,
        true
      );
    },

    submitDelete(uid) {
      const pin = document.getElementById('pinDeleteInput')?.value || '';
      const res = bridgeDeleteProfile(uid, pin);
      if (!res.ok) { toast(res.error || 'Incorrect passcode'); return; }
      app.closeModal();
      renderAuthGate();
      toast('Encrypted vault deleted');
    },

    copyRedirectUri() {
      const uri = document.getElementById('redirectUriCode').textContent;
      if (hasBridge()) window.ClipForgeBridge.copyText('Redirect URI', uri);
    },

    startGoogleOAuth(slot = 'primary') {
      let cid = '';
      let csec = '';
      if (slot === 'clips' || slot === 'town') {
        cid = document.getElementById('wsOAuthCidInput').value.trim() || state.activeVault?.oauthClientId || '';
        csec = document.getElementById('wsOAuthSecInput').value.trim() || state.activeVault?.oauthClientSecret || '';
      } else {
        cid = document.getElementById('oauthClientIdInput').value.trim() || state.activeVault?.oauthClientId || '';
        csec = document.getElementById('oauthClientSecretInput').value.trim() || state.activeVault?.oauthClientSecret || '';
      }
      if (!cid) {
        const det = document.getElementById('oauthConfigDetails');
        if (det) det.open = true;
        toast('Enter your Google OAuth Client ID first');
        return;
      }
      if (!hasBridge()) { toast('Google OAuth runs inside the Android APK.'); return; }
      state.pendingOAuth = { slot, clientId: cid, clientSecret: csec };
      document.getElementById('oauthWaitingBox')?.classList.remove('hidden');
      window.ClipForgeBridge.startGoogleLogin(cid, csec, 8765);
    },

    cancelGoogleOAuth() {
      if (hasBridge()) window.ClipForgeBridge.cancelGoogleLogin();
      document.getElementById('oauthWaitingBox')?.classList.add('hidden');
    },

    async createCustomProfile() {
      if (state.profiles.length >= 1 && !state.billing.isPro) {
        app.openUpgradeModal('Free tier includes 1 account. Upgrade to Pro to add more accounts!');
        return;
      }
      const name = document.getElementById('newNameInput').value.trim() || 'My Studio';
      const email = document.getElementById('newEmailInput').value.trim() || 'private-profile';
      const pin = document.getElementById('newPinInput').value.trim();
      let layoutMode = document.getElementById('newLayoutSelect').value;
      let accent = document.getElementById('newAccentSelect').value;
      if (!state.billing.isPro) {
        if (layoutMode === 'dual') layoutMode = 'youtube';
        accent = 'violet';
      }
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
    },

    openImportModal() {
      openModal(
        'Import Private Setup JSON',
        'Creates an AES-256 encrypted profile strictly on this device',
        `<div class="form-row"><label>Paste Setup JSON</label><textarea id="importJsonArea" rows="6" style="width:100%;background:#07090E;color:#E2E8F0;border:1px solid #232A3E;border-radius:10px;padding:8px;font-family:monospace;font-size:11px" placeholder='{"name":"My Studio","accent":"crimson","layoutMode":"dual","peakRepo":"owner/repo",...}'></textarea></div>
         <div class="form-row"><label>Protect with Passcode / PIN (optional)</label><input id="importPinInput" type="password" inputmode="numeric" placeholder="4+ digit PIN" /></div>`,
        `<button class="primary-btn btn-purple-solid" onclick="app.submitImport()">Encrypt &amp; Import</button>`,
        true
      );
    },

    submitImport() {
      if (state.profiles.length >= 1 && !state.billing.isPro) {
        app.openUpgradeModal('Importing a 2nd account requires ClipForge Pro.');
        return;
      }
      try {
        const obj = JSON.parse(document.getElementById('importJsonArea').value.trim());
        const pin = document.getElementById('importPinInput').value.trim();
        const uid = 'prof_' + Date.now();
        const meta = {
          uid,
          authType: 'profile',
          name: obj.name || obj.displayName || 'Imported Studio',
          email: obj.email || 'Private Vault',
          avatarUrl: obj.avatarUrl || '',
          accent: obj.accent || 'violet',
          layoutMode: obj.layoutMode || 'dual',
          hasPin: Boolean(pin),
        };
        const vault = emptyVault(obj);
        const saved = bridgeSaveVault(meta, vault, pin);
        meta.hasPin = saved.hasPin;
        if (saved.layoutMode) meta.layoutMode = saved.layoutMode;
        if (saved.accent) meta.accent = saved.accent;
        app.closeModal();
        enterUnlockedWorkspace(meta, vault);
        toast('Encrypted & imported!');
      } catch (e) {
        toast('Invalid JSON: ' + e.message);
      }
    },

    exportMyConfig() {
      if (!state.billing.isPro) {
        app.openUpgradeModal('Encrypted Backup Export is a ClipForge Pro feature.');
        return;
      }
      const m = state.activeMeta;
      const v = state.activeVault;
      if (!m || !v) return;
      const bundle = JSON.stringify({
        name: m.name,
        email: m.email,
        accent: m.accent,
        layoutMode: m.layoutMode,
        ...v,
      }, null, 2);
      state._lastExport = bundle;
      openModal(
        'Private Setup Backup',
        'Screen Shield Active — Keep this JSON private',
        `<div class="log-box">${esc(bundle)}</div>`,
        `<button class="primary-btn btn-purple-solid" onclick="app.copyBackupJson()">Copy JSON</button>`,
        true
      );
    },

    copyBackupJson() {
      if (state._lastExport && hasBridge()) {
        window.ClipForgeBridge.copyText('Studio Backup JSON', state._lastExport);
      }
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
      if (!state.billing.isPro) {
        app.openUpgradeModal('1-Tap Libsodium Secret Sync requires ClipForge Pro.');
        return;
      }
      app.saveSettings();
      const v = state.activeVault;
      if (!v?.ghToken) {
        toast('Enter your GitHub PAT first');
        return;
      }
      const isClips = target === 'clips';
      const repo = isClips ? v.peakRepo : v.townRepo;
      if (!repo) {
        toast(`Enter your ${isClips ? 'Clips' : '3D Stories'} GitHub Repo first`);
        return;
      }

      const secretsMap = {};
      if (v.oauthClientId) secretsMap.GOOGLE_CLIENT_ID = v.oauthClientId;
      if (v.oauthClientSecret) secretsMap.GOOGLE_CLIENT_SECRET = v.oauthClientSecret;

      if (isClips) {
        if (v.aiKey) secretsMap.PEAKCUT_AI_KEY = v.aiKey;
        const cid = v.peakCid || v.ytChannels?.[0]?.id || '';
        const rt = v.peakRt || v.refreshToken || '';
        if (cid && rt) {
          secretsMap.YT_ACCOUNTS_JSON = JSON.stringify({
            [`yt_${cid}`]: { channel_id: cid, title: v.peakLabel || 'Clips Channel', refresh_token: rt },
          });
        }
      } else {
        const cid = v.townCid || v.ytChannels?.[0]?.id || '';
        const rt = v.townRt || v.refreshToken || '';
        if (cid && rt) {
          secretsMap.TOWN_YT_ACCOUNTS_JSON = JSON.stringify({
            [`yt_${cid}`]: { channel_id: cid, title: v.townLabel || '3D Stories', refresh_token: rt },
          });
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
        </div>`;
      openModal(failed.length ? 'Partial Secret Sync' : 'Secrets Synced Cleanly!', repo, html, '', true);
      app.refreshAll();
    },

    switchTab(tab) {
      state.activeTab = tab;
      setShield(tab === 'settings');
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      document.getElementById(`tab-${tab}`).classList.add('active');
      document.querySelectorAll('.nav-item').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-tab') === tab);
      });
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
      const foot = `<button class="primary-btn btn-purple-solid" onclick="app.openExternal('https://github.com/${esc(repo)}/actions/runs/${runId}')">Open Run on GitHub ↗</button>`;
      if (!v?.ghToken) {
        openModal(runName, repo, '<p class="help-text">Add your GitHub token in Settings to inspect live job logs.</p>', foot);
        return;
      }
      const jobsRes = await nativeFetch(`https://api.github.com/repos/${repo}/actions/runs/${runId}/jobs`, { headers: ghHeaders(v) });
      if (!jobsRes.ok) { openModal(runName, repo, `<div class="log-box log-err">HTTP ${jobsRes.status}</div>`, foot); return; }
      const jobs = JSON.parse(jobsRes.body).jobs || [];
      if (!jobs.length) { openModal(runName, repo, '<div class="empty-state">Job queued…</div>', foot); return; }
      const logRes = await nativeFetch(`https://api.github.com/repos/${repo}/actions/jobs/${jobs[0].id}/logs`, { headers: ghHeaders(v) });
      if (!logRes.ok) { openModal(runName, repo, `<div class="log-box log-err">Logs HTTP ${logRes.status}</div>`, foot); return; }
      const lines = logRes.body.split('\n');
      const hi = lines.filter((l) => /\[(PICK-HERO|STAGED-HERO|PICK|UPLOAD|LIVE|SKIP|COOLDOWN|ERROR|FAIL|NONE)\]|youtu\.be|youtube\.com\/shorts/i.test(l));
      const formatted = [...(hi.length ? ['=== KEY EVENTS ===', ...hi.slice(-25), ''] : []), '=== LOG TAIL ===', ...lines.slice(-60)]
        .map((l) => /error|fail|invalid_grant/i.test(l) ? `<span class="log-err">${esc(l)}</span>` : (/\[(LIVE|UPLOAD|STAGED-HERO|PICK-HERO|PICK)\]|youtu/i.test(l) ? `<span class="log-hi">${esc(l)}</span>` : esc(l)))
        .join('\n');
      openModal(runName, `Job ${jobs[0].name} • ${jobs[0].conclusion || jobs[0].status}`, `<div class="log-box">${formatted}</div>`, foot);
    },

    async inspectStory(slug) {
      if (!state.billing.isPro) {
        app.openUpgradeModal('Full Story Script Inspector requires ClipForge Pro.');
        return;
      }
      const v = state.activeVault;
      if (!v?.townRepo) return;
      openModal(slug, 'Loading story.json…', '<div class="empty-state">Fetching script…</div>');
      const res = await nativeFetch(`https://raw.githubusercontent.com/${v.townRepo}/main/stories/${encodeURIComponent(slug)}/story.json?_=${Date.now()}`, { headers: ghHeaders(v) });
      if (!res.ok) { openModal(slug, 'Error', `<div class="log-box log-err">HTTP ${res.status}</div>`); return; }
      let data; try { data = JSON.parse(res.body); } catch { data = null; }
      if (!data) { openModal(slug, 'Raw', `<div class="log-box">${esc(res.body.slice(0, 4000))}</div>`); return; }
      const ytTitle = data.youtube?.title || data.title || slug;
      const hook = data.hook || data.beats?.[0]?.narration || '';
      const beats = (data.beats || data.scenes || []).map((b, i) => `<div style="padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.06)"><strong>#${i + 1}</strong> ${esc(b.narration || b.line || b.text || JSON.stringify(b))}</div>`).join('');
      const body = `<div style="margin-bottom:8px"><strong>Title:</strong> ${esc(ytTitle)}</div>${hook ? `<div style="margin-bottom:10px;color:#67E8F9"><strong>Hook:</strong> ${esc(hook)}</div>` : ''}<div class="log-box" style="white-space:normal">${beats}</div>`;
      const foot = `<button class="secondary-btn" onclick="app.dispatchTownShorts('test_render','${esc(slug)}','0.67');app.closeModal()">Test Render</button><button class="primary-btn btn-cyan-solid" onclick="app.dispatchTownShorts('auto','${esc(slug)}','0.67');app.closeModal()">Render &amp; Upload</button>`;
      openModal(slug, `Theme: ${data.theme || data.world || '3D Town'}`, body, foot);
    },

    closeModal(e) {
      if (e && e.target && e.target.id !== 'modalOverlay') return;
      document.getElementById('modalOverlay').classList.add('hidden');
      setShield(state.activeTab === 'settings');
    },

    saveSettings() {
      const m = state.activeMeta;
      const v = state.activeVault;
      if (!m || !v) return;

      const reqLayout = document.getElementById('wsLayoutSelect').value;
      const reqAccent = document.getElementById('wsAccentSelect').value;
      if (!state.billing.isPro && (reqLayout === 'dual' || reqAccent !== 'violet')) {
        app.openUpgradeModal('Dual Studio Mode & Custom Theme Accents require ClipForge Pro.');
        return;
      }

      const newPin = document.getElementById('wsPinInput').value.trim();
      m.layoutMode = reqLayout;
      m.accent = reqAccent;

      const nextVault = emptyVault({
        ...v,
        displayName: document.getElementById('wsTitleInput').value.trim() || m.name || 'ClipForge Studio',
        ghToken: document.getElementById('ghTokenInput').value.trim(),
        aiKey: document.getElementById('aiKeyInput').value.trim(),
        oauthClientId: document.getElementById('wsOAuthCidInput').value.trim(),
        oauthClientSecret: document.getElementById('wsOAuthSecInput').value.trim(),
        personalCid: document.getElementById('personalCidInput').value.trim(),
        peakLabel: document.getElementById('peakLabelInput').value.trim() || 'Clips Channel',
        peakRepo: document.getElementById('peakRepoInput').value.trim(),
        peakCid: document.getElementById('peakCidInput').value.trim(),
        peakRt: document.getElementById('peakRtInput').value.trim(),
        townLabel: document.getElementById('townLabelInput').value.trim() || '3D Stories',
        townRepo: document.getElementById('townRepoInput').value.trim(),
        townCid: document.getElementById('townCidInput').value.trim(),
        townRt: document.getElementById('townRtInput').value.trim(),
      });

      const saved = bridgeSaveVault(m, nextVault, newPin);
      m.hasPin = saved.hasPin;
      state.activeVault = nextVault;
      document.getElementById('wsPinInput').value = '';
      toast('Vault encrypted & saved!');
      app.refreshAll();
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

  if (hasBridge()) {
    try {
      const info = JSON.parse(window.ClipForgeBridge.getAppInfo());
      document.getElementById('appVersionLabel').textContent = `v${info.version} • ${info.encryption}`;
    } catch {}
  }

  refreshBillingState();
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
