(() => {
  const ALLOWED_CSS_VARS = new Set([
    '--brand', '--brand-press', '--brand-ink', '--brand-deep',
    '--r-lg', '--r', '--r-sm', '--bg', '--frame', '--frame-2',
    '--text', '--dim', '--good', '--cyan',
  ]);

  const COLOR_PRESETS = {
    cyan: { '--brand': '#06B6D4', '--brand-press': '#028AA3', '--brand-ink': '#042838', '--brand-deep': '#0E7490' },
    neon: { '--brand': '#00F5D4', '--brand-press': '#00BBF9', '--brand-ink': '#042228', '--brand-deep': '#0284C7' },
    violet: { '--brand': '#8B5CF6', '--brand-press': '#6D28D9', '--brand-ink': '#FFFFFF', '--brand-deep': '#5B21B6' },
    purple: { '--brand': '#A855F7', '--brand-press': '#7E22CE', '--brand-ink': '#FFFFFF', '--brand-deep': '#6B21A8' },
    crimson: { '--brand': '#F43F5E', '--brand-press': '#D11E3D', '--brand-ink': '#FFFFFF', '--brand-deep': '#9F1239' },
    red: { '--brand': '#EF4444', '--brand-press': '#DC2626', '--brand-ink': '#FFFFFF', '--brand-deep': '#991B1B' },
    pink: { '--brand': '#EC4899', '--brand-press': '#DB2777', '--brand-ink': '#FFFFFF', '--brand-deep': '#9D174D' },
    emerald: { '--brand': '#10B981', '--brand-press': '#058F62', '--brand-ink': '#FFFFFF', '--brand-deep': '#065F46' },
    green: { '--brand': '#22C55E', '--brand-press': '#16A34A', '--brand-ink': '#052E16', '--brand-deep': '#15803D' },
    gold: { '--brand': '#F59E0B', '--brand-press': '#D97706', '--brand-ink': '#261402', '--brand-deep': '#B45309' },
    blue: { '--brand': '#3B82F6', '--brand-press': '#2563EB', '--brand-ink': '#FFFFFF', '--brand-deep': '#1D4ED8' },
    orange: { '--brand': '#FF8B33', '--brand-press': '#E86A0F', '--brand-ink': '#241409', '--brand-deep': '#A64407' },
  };

  const cState = {
    updateInfo: null,
    downloading: false,
    messages: [
      {
        role: 'assistant',
        text: "Hi! I'm ClipForge Copilot (powered by your AI provider). Ask me anything just like Gemini — ideas, scripts, coding, general questions, app updates — or tell me how to customize ClipForge Studio live (e.g. \"make buttons neon cyan\", \"dark mode\", \"add a Quick Hook button on Home\").",
        badges: [],
      },
    ],
    busy: false,
    modalOpen: false,
    updateModalOpen: false,
  };

  function hooks() { return window.__cfHooks || null; }
  function hasBridge() { return typeof window.ClipForgeBridge !== 'undefined'; }
  function esc(s) { return hooks()?.esc ? hooks().esc(s) : String(s ?? '').replace(/[<>&"']/g, ''); }
  function toast(m) { hooks()?.toast?.(m); }

  function defaultUi() {
    return { cssVars: {}, customCss: '', widgets: [], hiddenIds: [], undoStack: [] };
  }

  function getUi(vault) {
    const raw = vault?.copilotUi;
    if (!raw || typeof raw !== 'object') return defaultUi();
    return {
      cssVars: (raw.cssVars && typeof raw.cssVars === 'object') ? { ...raw.cssVars } : {},
      customCss: typeof raw.customCss === 'string' ? raw.customCss : '',
      widgets: Array.isArray(raw.widgets) ? [...raw.widgets] : [],
      hiddenIds: Array.isArray(raw.hiddenIds) ? [...raw.hiddenIds] : [],
      undoStack: Array.isArray(raw.undoStack) ? [...raw.undoStack] : [],
    };
  }

  function safeCssValue(val) {
    const s = String(val || '').trim();
    if (!s || s.length > 80) return '';
    if (/url\(|expression|@import|javascript:|<\/?style|;/i.test(s)) return '';
    return s;
  }

  function sanitizeCustomCss(css) {
    let s = String(css || '');
    s = s.replace(/<\/?style[^>]*>/gi, '');
    s = s.replace(/@import[^;]*;?/gi, '');
    s = s.replace(/url\s*\([^)]*\)/gi, '');
    s = s.replace(/expression\s*\([^)]*\)/gi, '');
    s = s.replace(/javascript:/gi, '');
    return s.slice(0, 4000);
  }

  function applySavedUi() {
    const v = hooks()?.getActiveVault?.();
    const ui = getUi(v);

    // Clear previously injected custom vars first
    for (const k of ALLOWED_CSS_VARS) {
      document.documentElement.style.removeProperty(k);
    }
    for (const [k, val] of Object.entries(ui.cssVars || {})) {
      if (ALLOWED_CSS_VARS.has(k)) {
        const clean = safeCssValue(val);
        if (clean) document.documentElement.style.setProperty(k, clean);
      }
    }

    let styleEl = document.getElementById('copilotCustomCss');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'copilotCustomCss';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = sanitizeCustomCss(ui.customCss);

    // Toggle safely hidden non-critical elements
    document.querySelectorAll('[data-cf-hidden="1"]').forEach((el) => {
      el.classList.remove('hidden');
      el.removeAttribute('data-cf-hidden');
    });
    for (const id of ui.hiddenIds || []) {
      if (!id || id === 'bottomNav' || id === 'tab-settings' || id === 'authGate') continue;
      const el = document.getElementById(id);
      if (el) {
        el.classList.add('hidden');
        el.setAttribute('data-cf-hidden', '1');
      }
    }

    renderWidgets(ui.widgets);
  }

  function clearUiOnLock() {
    for (const k of ALLOWED_CSS_VARS) {
      document.documentElement.style.removeProperty(k);
    }
    const styleEl = document.getElementById('copilotCustomCss');
    if (styleEl) styleEl.textContent = '';
  }

  function renderWidgets(widgets) {
    const slots = {
      overview: document.getElementById('copilotOverviewWidgets'),
      studio: document.getElementById('copilotStudioWidgets'),
    };
    if (slots.overview) slots.overview.innerHTML = '';
    if (slots.studio) slots.studio.innerHTML = '';

    for (const w of widgets || []) {
      if (!w || !w.id) continue;
      const slot = w.placement === 'studio' ? slots.studio : slots.overview;
      if (!slot) continue;
      const btnBg = safeCssValue(w.buttonColor || '');
      const btnStyle = btnBg ? `style="background:${esc(btnBg)};color:#fff;border-color:rgba(255,255,255,0.28)"` : '';
      const card = document.createElement('div');
      card.className = 'card copilot-widget-card';
      card.innerHTML = `
        <div class="card-title-row">
          <h2>✦ ${esc(w.title || 'Custom Shortcut')}</h2>
          <button class="mini-btn" type="button" onclick="copilot.removeWidget('${esc(w.id)}')" title="Remove widget">✕</button>
        </div>
        ${w.description ? `<p class="help-text">${esc(w.description)}</p>` : ''}
        <button class="primary-btn" type="button" ${btnStyle} onclick="copilot.runWidget('${esc(w.id)}')">${esc(w.buttonLabel || 'Run')}</button>`;
      slot.appendChild(card);
    }
  }

  function snapshotUndo(ui) {
    const snap = JSON.stringify({ cssVars: ui.cssVars, customCss: ui.customCss, widgets: ui.widgets, hiddenIds: ui.hiddenIds });
    ui.undoStack = [snap, ...(ui.undoStack || [])].slice(0, 8);
  }

  function commitUi(mutator) {
    const v = hooks()?.getActiveVault?.();
    if (!v) return false;
    const ui = getUi(v);
    snapshotUndo(ui);
    mutator(ui, v);
    v.copilotUi = ui;
    hooks()?.saveVault?.(v);
    hooks()?.applyThemeAndLayout?.();
    applySavedUi();
    return true;
  }

  function executeActions(actions) {
    const applied = [];
    if (!Array.isArray(actions) || !actions.length) return applied;

    const v = hooks()?.getActiveVault?.();
    const m = hooks()?.getActiveMeta?.();

    const uiActions = actions.filter((a) => ['set_css_vars', 'set_custom_css', 'add_widget', 'remove_widget', 'toggle_element', 'reset_ui'].includes(a?.type));
    if (uiActions.length && v) {
      commitUi((ui) => {
        for (const a of uiActions) {
          if (a.type === 'reset_ui') {
            ui.cssVars = {};
            ui.customCss = '';
            ui.widgets = [];
            ui.hiddenIds = [];
            applied.push('Reset UI to default Liquid Glass');
          } else if (a.type === 'set_css_vars' && a.vars && typeof a.vars === 'object') {
            for (const [k, val] of Object.entries(a.vars)) {
              if (ALLOWED_CSS_VARS.has(k)) {
                const clean = safeCssValue(val);
                if (clean) ui.cssVars[k] = clean;
              }
            }
            applied.push('Updated live UI colors/styles');
          } else if (a.type === 'set_custom_css' && typeof a.css === 'string') {
            const clean = sanitizeCustomCss(a.css);
            ui.customCss = a.append ? (ui.customCss + '\n' + clean).trim() : clean;
            applied.push('Applied custom Liquid CSS');
          } else if (a.type === 'add_widget' && a.widget && typeof a.widget === 'object') {
            const w = a.widget;
            const id = String(w.id || ('cw_' + Date.now())).replace(/[^a-zA-Z0-9_-]/g, '');
            const cleanW = {
              id,
              title: String(w.title || 'Custom Studio Action').slice(0, 60),
              description: String(w.description || '').slice(0, 180),
              placement: w.placement === 'studio' ? 'studio' : 'overview',
              buttonLabel: String(w.buttonLabel || 'Open').slice(0, 40),
              buttonColor: safeCssValue(w.buttonColor || ''),
              actionType: String(w.actionType || 'ai_prompt'),
              actionValue: String(w.actionValue || '').slice(0, 500),
            };
            ui.widgets = [...ui.widgets.filter((x) => x.id !== id), cleanW];
            applied.push(`Added widget: ${cleanW.title}`);
          } else if (a.type === 'remove_widget' && a.id) {
            ui.widgets = ui.widgets.filter((x) => x.id !== a.id);
            applied.push('Removed custom widget');
          } else if (a.type === 'toggle_element' && a.id) {
            if (a.hide) {
              if (!ui.hiddenIds.includes(a.id)) ui.hiddenIds.push(a.id);
              applied.push(`Hid ${a.id}`);
            } else {
              ui.hiddenIds = ui.hiddenIds.filter((x) => x !== a.id);
              applied.push(`Showed ${a.id}`);
            }
          }
        }
      });
    }

    for (const a of actions) {
      if (a?.type === 'set_theme' && m && v) {
        if (a.uiMode === 'dark' || a.uiMode === 'light') m.uiMode = a.uiMode;
        if (['tangerine', 'violet', 'cyan', 'crimson', 'emerald'].includes(a.accent)) m.accent = a.accent;
        hooks()?.saveVault?.(v);
        hooks()?.applyThemeAndLayout?.();
        applySavedUi();
        applied.push(`Theme: ${m.uiMode} / ${m.accent}`);
      } else if (a?.type === 'run_action') {
        const act = a.action;
        if (act === 'check_update') { window.copilot.checkUpdatesNow(false); applied.push('Checking for APK updates'); }
        else if (act === 'download_update') { window.copilot.openUpdateModal(); applied.push('Opened Update Installer'); }
        else if (act === 'switch_tab' && a.target) { window.app?.switchTab?.(a.target); applied.push(`Opened ${a.target} tab`); }
        else if (act === 'save_backup') { window.app?.openSaveBackupModal?.(); applied.push('Opened .cfvault backup'); }
        else if (act === 'refresh_all') { window.app?.refreshAll?.(); applied.push('Refreshed channel stats'); }
        else if (act === 'dispatch_peakcut') { window.app?.dispatchPeakCut?.('auto'); applied.push('Triggered PeakCut auto'); }
        else if (act === 'dispatch_town') { window.app?.dispatchTownShorts?.('auto'); applied.push('Triggered 3D Story auto'); }
        else if (act === 'test_ai') { window.app?.testAndDiscoverModels?.(); applied.push('Testing AI key'); }
        else if (act === 'open_feedback') { window.app?.openFeedbackModal?.(); applied.push('Opened Feedback'); }
      }
    }
    return applied;
  }

  function tryOfflineCommand(text) {
    const t = text.toLowerCase().trim();
    const actions = [];
    const replies = [];

    if (/reset\s*(ui|theme|default|style|button)|undo\s*all|clear\s*custom/i.test(t)) {
      actions.push({ type: 'reset_ui' }, { type: 'set_theme', uiMode: 'light', accent: 'tangerine' });
      replies.push('Restored the default Liquid Glass UI, colors, and layout.');
    }
    if (/\b(dark\s*mode|night\s*mode|go\s*dark|turn\s*on\s*dark)\b/i.test(t)) {
      actions.push({ type: 'set_theme', uiMode: 'dark' });
      replies.push('Switched workspace to Dark Liquid Glass mode.');
    } else if (/\b(light\s*mode|day\s*mode|go\s*light|turn\s*on\s*light)\b/i.test(t)) {
      actions.push({ type: 'set_theme', uiMode: 'light' });
      replies.push('Switched workspace to Light Liquid Glass mode.');
    }

    if (/button|color|theme|tint|accent|primary/i.test(t) || Object.keys(COLOR_PRESETS).some((c) => t.includes(c))) {
      const hexMatch = text.match(/#([0-9a-fA-F]{6})\b/);
      if (hexMatch) {
        const hx = '#' + hexMatch[1];
        actions.push({ type: 'set_css_vars', vars: { '--brand': hx, '--brand-press': hx } });
        replies.push(`Updated app accent & button color to ${hx}.`);
      } else {
        for (const [name, vars] of Object.entries(COLOR_PRESETS)) {
          if (new RegExp(`\\b${name}\\b`, 'i').test(t)) {
            actions.push({ type: 'set_css_vars', vars });
            replies.push(`Changed app buttons & highlight glow to ${name}.`);
            break;
          }
        }
      }
    }

    if (/round(ed)?|pill|sharp|square/i.test(t) && /corner|button|card|radius/i.test(t)) {
      const isSharp = /sharp|square|less\s*round/i.test(t);
      actions.push({ type: 'set_css_vars', vars: isSharp ? { '--r': '8px', '--r-lg': '12px' } : { '--r': '22px', '--r-lg': '28px' } });
      replies.push(isSharp ? 'Sharpened card and button corners.' : 'Made cards and buttons extra rounded.');
    }

    if (/what('s| is)\s*new|latest\s*update|check\s*update|update\s*app|new\s*version/i.test(t)) {
      actions.push({ type: 'run_action', action: 'check_update' });
      const info = cState.updateInfo;
      if (info?.hasUpdate) {
        replies.push(`Update ${info.latestTag} is available (you're on v${info.currentVersion})! Release notes:\n${(info.notes || 'Includes improvements and fixes.').slice(0, 420)}`);
      } else if (info?.currentVersion) {
        replies.push(`Checking GitHub Releases right now… You're on v${info.currentVersion} (latest seen: ${info.latestTag || 'checking'}).`);
      } else {
        replies.push('Checking GitHub Releases for new ClipForge Studio updates now!');
      }
    }

    if (/add\s*(a\s*)?(quick\s*)?(hook|title|idea|script|backup|update)\s*(button|widget|card)/i.test(t)) {
      if (/backup/i.test(t)) {
        actions.push({
          type: 'add_widget',
          widget: {
            id: 'cw_quick_backup',
            title: '1-Tap Vault Backup',
            description: 'Quickly save or update your encrypted .cfvault recovery file.',
            placement: 'overview',
            buttonLabel: 'Save .cfvault Backup',
            actionType: 'save_backup',
          },
        });
        replies.push('Added a 1-Tap Vault Backup widget right onto your Home tab.');
      } else if (/hook|title|idea|script/i.test(t)) {
        actions.push({
          type: 'add_widget',
          widget: {
            id: 'cw_hook_gen',
            title: 'AI Viral Hook & Title Lab',
            description: 'Generate 5 viral YouTube Shorts hooks or titles using your connected AI provider.',
            placement: 'overview',
            buttonLabel: 'Generate 5 Viral Hooks',
            actionType: 'ai_prompt',
            actionValue: 'Write 5 high-retention viral YouTube Shorts opening hooks & titles for this topic: {input}',
          },
        });
        replies.push('Added the AI Viral Hook & Title Lab card onto your Home tab!');
      }
    }

    if (!actions.length) return null;
    const applied = executeActions(actions);
    return { text: replies.join(' '), badges: applied };
  }

  function buildNonSecretContext() {
    const v = hooks()?.getActiveVault?.();
    const m = hooks()?.getActiveMeta?.();
    let appVer = '3.1.0';
    if (hasBridge()) {
      try { appVer = JSON.parse(window.ClipForgeBridge.getAppInfo()).version || appVer; } catch {}
    }
    const ui = getUi(v);
    return {
      app: 'ClipForge Studio',
      installedVersion: appVer,
      latestRelease: cState.updateInfo || 'not fetched yet',
      activeTabHint: 'overview | peakcut | town | studio | settings',
      appearance: { uiMode: m?.uiMode || 'light', accent: m?.accent || 'tangerine', layoutMode: m?.layoutMode || 'dual' },
      setupStatus: {
        hasGitHubToken: Boolean(v?.ghToken),
        hasAiKey: Boolean(v?.aiKey),
        aiProvider: v?.aiProvider || 'gemini',
        hasPeakCutRepo: Boolean(v?.peakRepo),
        hasTownRepo: Boolean(v?.townRepo),
      },
      activeCustomWidgets: ui.widgets.map((w) => ({ id: w.id, title: w.title, placement: w.placement })),
      activeCssVars: ui.cssVars,
    };
  }

  async function askCopilotAi(userMsg) {
    const v = hooks()?.getActiveVault?.();
    if (!v?.aiKey && v?.aiProvider !== 'ollama' && v?.aiProvider !== 'lmstudio') {
      const local = tryOfflineCommand(userMsg);
      if (local) return local;
      return {
        text: "No AI key is configured in Vault yet, so I can only run built-in commands right now (like 'dark mode', 'make buttons neon cyan', 'make corners rounded', 'add a hook button', 'check updates', or 'reset ui'). Add a free Gemini/Groq/OpenAI key in Styles & AI to unlock full conversational AI customization!",
        badges: [],
      };
    }

    const ctx = buildNonSecretContext();
    const recentChat = cState.messages.slice(-7, -1).map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`).join('\n');
    const sys = [
      'You are ClipForge Copilot inside ClipForge Studio, powered by the user\'s AI model.',
      'CONVERSATION ABILITY: Reply naturally, smartly, and helpfully to ANY question the user asks just like Gemini (general knowledge, creative writing, YouTube hooks/scripts, coding help, tech Q&A, plus ClipForge Studio help & update notes). Do NOT refuse general user questions.',
      'APP CUSTOMIZATION ABILITY: When the user specifically asks to edit ClipForge Studio\'s UI, button colors, theme, roundness, custom CSS, add/remove a custom button/widget inside the app, or trigger an app workflow/update check, include a single ```json ... ``` block at the end with format:',
      '{"actions":[...]} where each action is one of:',
      '- {"type":"set_theme","uiMode":"dark"|"light","accent":"tangerine"|"violet"|"cyan"|"crimson"|"emerald"}',
      '- {"type":"set_css_vars","vars":{"--brand":"#hex","--brand-press":"#hex","--brand-ink":"#hex","--r":"16px","--r-lg":"22px"}}',
      '- {"type":"set_custom_css","css":".primary-btn{letter-spacing:0.03em}","append":true}',
      '- {"type":"add_widget","widget":{"id":"slug","title":"Title","description":"Desc","placement":"overview"|"studio","buttonLabel":"Tap Me","buttonColor":"#hex_optional","actionType":"ai_prompt"|"switch_tab"|"dispatch_peakcut"|"dispatch_town"|"save_backup"|"check_update"|"open_url","actionValue":"prompt with {input} or tab name or https URL"}}',
      '- {"type":"remove_widget","id":"slug"}',
      '- {"type":"toggle_element","id":"elementId","hide":true|false}',
      '- {"type":"run_action","action":"check_update"|"download_update"|"switch_tab"|"save_backup"|"refresh_all"|"dispatch_peakcut"|"dispatch_town"|"test_ai"|"open_feedback","target":"optional_tab"}',
      '- {"type":"reset_ui"}',
      'Only output a ```json block when an app UI change or app command was requested; for normal questions just reply naturally.',
      'APP STATE (NON-SECRET): ' + JSON.stringify(ctx),
      recentChat ? ('RECENT CHAT:\n' + recentChat) : '',
      'USER MESSAGE: ' + userMsg,
    ].filter(Boolean).join('\n');

    const res = await hooks().runDirectAiPrompt(sys);
    if (!res?.ok) {
      const local = tryOfflineCommand(userMsg);
      if (local) return local;
      return { text: `AI request failed (${res?.error || 'check key in Vault'}). Built-in commands like "dark mode", "neon cyan buttons", or "check updates" still work anytime!`, badges: [] };
    }

    let raw = String(res.text || '').trim();
    let badges = [];
    const jsonMatch = raw.match(/```json\s*([\s\S]*?)\s*```/i);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[1]);
        if (Array.isArray(parsed.actions)) {
          badges = executeActions(parsed.actions);
        }
      } catch {}
      raw = raw.replace(/```json[\s\S]*?```/i, '').trim();
    }
    return { text: raw || 'Done!', badges };
  }

  function renderCopilotModal() {
    const msgsHtml = cState.messages.map((m) => `
      <div class="cop-msg ${m.role === 'user' ? 'user' : 'bot'}">
        <div class="cop-bubble">${esc(m.text).replace(/\n/g, '<br/>')}</div>
        ${m.badges?.length ? `<div class="cop-badges">${m.badges.map((b) => `<span class="badge ok">✓ ${esc(b)}</span>`).join('')}</div>` : ''}
      </div>`).join('');

    const body = `
      <div class="cop-toolbar">
        <button class="mini-btn" type="button" onclick="copilot.undoLastEdit()">↶ Undo Edit</button>
        <button class="mini-btn" type="button" onclick="copilot.resetUiDefault()">⟲ Reset UI</button>
        <button class="mini-btn brand" type="button" onclick="copilot.checkUpdatesNow(false)">↻ Updates</button>
      </div>
      <div class="cop-chips">
        <button class="mini-btn" type="button" onclick="copilot.quickAsk('What\\'s new in updates?')">What's new?</button>
        <button class="mini-btn" type="button" onclick="copilot.quickAsk('Make buttons neon cyan and turn on dark mode')">Neon Dark UI</button>
        <button class="mini-btn" type="button" onclick="copilot.quickAsk('Add a Quick Hook Idea button on Home')">+ Hook Button</button>
        <button class="mini-btn" type="button" onclick="copilot.quickAsk('Add a 1-tap Vault Backup button on Home')">+ Backup Button</button>
      </div>
      <div class="cop-thread" id="copThreadBox">${msgsHtml}</div>
      <div class="cop-input-row">
        <input id="copPromptInput" type="text" placeholder="Ask about updates or tell me how to edit this app…" onkeydown="if(event.key==='Enter')copilot.sendFromInput()" />
        <button class="primary-btn" id="copSendBtn" style="width:auto;padding:10px 16px" onclick="copilot.sendFromInput()" ${cState.busy ? 'disabled' : ''}>${cState.busy ? '…' : 'Send'}</button>
      </div>`;

    cState.modalOpen = true;
    hooks()?.openModal?.('✦ ClipForge Copilot', 'App Updates & Live Self-Customizing Assistant', body, '', false);
    const box = document.getElementById('copThreadBox');
    if (box) box.scrollTop = box.scrollHeight;
  }

  function renderUpdateBanner() {
    const pill = document.getElementById('updateReadyPill');
    const info = cState.updateInfo;
    if (pill) {
      if (info?.hasUpdate) {
        pill.classList.remove('hidden');
        pill.textContent = `⬇ Update ${info.latestTag}`;
      } else {
        pill.classList.add('hidden');
      }
    }
  }

  function renderUpdateModal(statusObj) {
    const info = statusObj || cState.updateInfo;
    if (!info) return;
    cState.updateModalOpen = true;
    if (!info.hasUpdate) {
      hooks()?.openModal?.(
        'ClipForge Studio is Up to Date',
        `Installed: v${info.currentVersion} • Latest: ${info.latestTag || ('v' + info.currentVersion)}`,
        `<p class="help-text">You're running the newest signed release on GitHub.</p>`,
        `<button class="primary-btn" onclick="app.closeModal()">Great</button>`,
        false
      );
      return;
    }

    const mb = info.apkSize ? ` (${(info.apkSize / (1024 * 1024)).toFixed(1)} MB)` : '';
    const notes = info.notes ? esc(info.notes).replace(/\n/g, '<br/>') : 'Bug fixes and new Liquid Glass features.';
    const body = `
      <div class="card soft" style="margin-bottom:10px">
        <div style="font-weight:800;font-size:14px">Version ${esc(info.latestTag)}${mb}</div>
        <div class="muted" style="margin-top:2px">Currently installed: v${esc(info.currentVersion)}</div>
      </div>
      <div class="help-text" style="max-height:170px;overflow-y:auto">${notes}</div>
      <div id="updProgressWrap" class="hidden" style="margin-top:10px">
        <div class="muted" id="updProgressText">Downloading… 0%</div>
        <div class="upd-bar"><div class="upd-fill" id="updProgressFill" style="width:0%"></div></div>
      </div>`;
    const foot = `
      <button class="secondary-btn" onclick="app.closeModal();copilot.openWithPrompt('Explain what\\'s new in update ${esc(info.latestTag)}')">Ask Copilot</button>
      <button class="primary-btn" id="updInstallBtn" onclick="copilot.startUpdateDownload()">⬇ Download &amp; Update</button>`;
    hooks()?.openModal?.('New ClipForge Update Ready!', info.latestTag, body, foot, false);
  }

  window.__onAppUpdateStatus = (payload) => {
    if (!payload) return;
    if (!payload.ok) {
      toast('Update check failed: ' + (payload.error || 'network'));
      return;
    }
    cState.updateInfo = payload;
    renderUpdateBanner();
    if (payload.hasUpdate || cState._explicitUpdateCheck) {
      cState._explicitUpdateCheck = false;
      renderUpdateModal(payload);
    }
  };

  window.__onAppUpdateProgress = (payload) => {
    const wrap = document.getElementById('updProgressWrap');
    const txt = document.getElementById('updProgressText');
    const fill = document.getElementById('updProgressFill');
    const btn = document.getElementById('updInstallBtn');
    if (wrap) wrap.classList.remove('hidden');
    if (!payload) return;
    if (payload.phase === 'downloading') {
      const pct = Math.max(0, Math.min(100, payload.pct || 0));
      if (txt) txt.textContent = `Downloading update… ${pct}%`;
      if (fill) fill.style.width = `${pct}%`;
      if (btn) { btn.disabled = true; btn.textContent = `${pct}%…`; }
    } else if (payload.phase === 'ready') {
      if (txt) txt.textContent = 'Download complete — launching Android installer…';
      if (fill) fill.style.width = '100%';
      if (btn) { btn.disabled = false; btn.textContent = 'Install Now'; }
    } else if (payload.phase === 'need_install_perm') {
      if (txt) txt.textContent = 'Enable "Allow from this source" in Android Settings, then return to auto-install.';
      if (btn) { btn.disabled = false; btn.textContent = 'Retry Install'; }
    } else if (payload.phase === 'error') {
      cState.downloading = false;
      if (txt) txt.textContent = 'Error: ' + (payload.error || 'download failed');
      if (btn) { btn.disabled = false; btn.textContent = 'Retry Download'; }
      toast(payload.error || 'Update download failed');
    }
  };

  window.__openUpdateFromNotif = () => {
    if (cState.updateInfo?.hasUpdate) renderUpdateModal(cState.updateInfo);
    else window.copilot.checkUpdatesNow(false);
  };

  window.copilot = {
    onWorkspaceEnter() {
      applySavedUi();
      renderUpdateBanner();
    },
    onWorkspaceLock: clearUiOnLock,
    applySavedUi,
    open() {
      renderCopilotModal();
    },
    openWithPrompt(q) {
      renderCopilotModal();
      window.copilot.quickAsk(q);
    },
    quickAsk(q) {
      const inp = document.getElementById('copPromptInput');
      if (inp) inp.value = q;
      window.copilot.sendFromInput();
    },
    async sendFromInput() {
      if (cState.busy) return;
      const inp = document.getElementById('copPromptInput');
      const text = (inp?.value || '').trim();
      if (!text) return;
      if (inp) inp.value = '';
      cState.messages.push({ role: 'user', text, badges: [] });
      cState.busy = true;
      renderCopilotModal();
      try {
        const res = await askCopilotAi(text);
        cState.messages.push({ role: 'assistant', text: res.text, badges: res.badges || [] });
      } finally {
        cState.busy = false;
        if (!document.getElementById('modalOverlay')?.classList.contains('hidden')) {
          renderCopilotModal();
        }
      }
    },
    undoLastEdit() {
      const v = hooks()?.getActiveVault?.();
      if (!v) return;
      const ui = getUi(v);
      const prev = ui.undoStack.shift();
      if (!prev) { toast('Nothing to undo'); return; }
      try {
        const parsed = JSON.parse(prev);
        v.copilotUi = { ...ui, ...parsed };
        hooks()?.saveVault?.(v);
        applySavedUi();
        toast('Undid last Copilot UI edit');
      } catch {}
    },
    resetUiDefault() {
      const m = hooks()?.getActiveMeta?.();
      const v = hooks()?.getActiveVault?.();
      if (!v) return;
      commitUi((ui) => {
        ui.cssVars = {};
        ui.customCss = '';
        ui.widgets = [];
        ui.hiddenIds = [];
      });
      if (m) {
        m.uiMode = 'light';
        m.accent = 'tangerine';
        hooks()?.saveVault?.(v);
        hooks()?.applyThemeAndLayout?.();
      }
      applySavedUi();
      toast('UI reset to default Liquid Glass');
    },
    removeWidget(id) {
      commitUi((ui) => { ui.widgets = ui.widgets.filter((w) => w.id !== id); });
      toast('Removed custom widget');
    },
    async runWidget(id) {
      const v = hooks()?.getActiveVault?.();
      const w = getUi(v).widgets.find((x) => x.id === id);
      if (!w) return;
      if (w.actionType === 'save_backup') { window.app?.openSaveBackupModal?.(); return; }
      if (w.actionType === 'check_update') { window.copilot.checkUpdatesNow(false); return; }
      if (w.actionType === 'switch_tab') { window.app?.switchTab?.(w.actionValue || 'overview'); return; }
      if (w.actionType === 'dispatch_peakcut') { window.app?.dispatchPeakCut?.('auto'); return; }
      if (w.actionType === 'dispatch_town') { window.app?.dispatchTownShorts?.('auto'); return; }
      if (w.actionType === 'open_url' && /^https?:\/\//i.test(w.actionValue || '')) {
        window.app?.openExternal?.(w.actionValue);
        return;
      }
      if (w.actionType === 'ai_prompt') {
        cState._activeWidgetPrompt = w;
        hooks()?.openModal?.(
          w.title,
          'Custom AI Widget',
          `<div class="form-row"><label for="cwTopicInput">Enter topic or idea</label><input id="cwTopicInput" type="text" placeholder="e.g. Roblox cosmic power or Kai Cenat clip" autofocus /></div>
           <div id="cwResultBox" class="log-box hidden" style="margin-top:8px"></div>`,
          `<button class="primary-btn" id="cwRunBtn" onclick="copilot.executeWidgetAi()">Generate</button>`,
          false
        );
      }
    },
    async executeWidgetAi() {
      const w = cState._activeWidgetPrompt;
      const topic = (document.getElementById('cwTopicInput')?.value || '').trim();
      const box = document.getElementById('cwResultBox');
      const btn = document.getElementById('cwRunBtn');
      if (!topic) { toast('Enter a topic first'); return; }
      if (btn) { btn.disabled = true; btn.textContent = 'Generating…'; }
      try {
        const prompt = (w?.actionValue || 'Generate ideas for: {input}').replace(/\{input\}/g, topic);
        const res = await hooks().runDirectAiPrompt(prompt);
        if (box) {
          box.classList.remove('hidden');
          box.textContent = res.ok ? res.text : ('Error: ' + (res.error || 'failed'));
        }
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Generate'; }
      }
    },
    checkUpdatesNow(silent = false) {
      if (!hasBridge() || typeof window.ClipForgeBridge.checkAppUpdate !== 'function') {
        window.app?.openExternal?.('https://github.com/hashimwani849-sys/ClipForgeStudio/releases/latest');
        return;
      }
      cState._explicitUpdateCheck = !silent;
      if (typeof window.ClipForgeBridge.requestNotificationPermission === 'function' && !silent) {
        window.ClipForgeBridge.requestNotificationPermission();
      }
      toast('Checking for updates…');
      window.ClipForgeBridge.checkAppUpdate(Boolean(silent));
    },
    openUpdateModal() {
      if (cState.updateInfo) renderUpdateModal(cState.updateInfo);
      else window.copilot.checkUpdatesNow(false);
    },
    startUpdateDownload() {
      const info = cState.updateInfo;
      if (!info?.apkUrl) { toast('No APK URL found in release'); return; }
      if (!hasBridge() || typeof window.ClipForgeBridge.downloadAndInstallUpdate !== 'function') {
        window.app?.openExternal?.(info.apkUrl);
        return;
      }
      if (typeof window.ClipForgeBridge.requestNotificationPermission === 'function') {
        window.ClipForgeBridge.requestNotificationPermission();
      }
      cState.downloading = true;
      window.ClipForgeBridge.downloadAndInstallUpdate(info.apkUrl, info.latestTag || '');
    },
  };

  window.__cfCopilot = window.copilot;
})();
