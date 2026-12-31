(async () => {
  const INSTANCE = '__codexPerlicaNova__';
  if (window[INSTANCE]?.active) return { installed: true, alreadyActive: true };

  const DB_NAME = 'codex-perlica-nova-store';
  const DB_VERSION = 1;
  const MEDIA_STORE = 'media';
  const PREF_STORE = 'preferences';
  const hostId = 'codex-perlica-nova-root';
  const controlsHostId = 'codex-perlica-nova-controls';
  const introId = 'codex-perlica-nova-intro';

  const waitForBody = () => new Promise(resolve => {
    if (document.body) return resolve();
    const observer = new MutationObserver(() => {
      if (document.body) { observer.disconnect(); resolve(); }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(() => { observer.disconnect(); resolve(); }, 12000);
  });
  await waitForBody();
  if (!document.body) return { installed: false, reason: 'document-body-not-ready' };

  // Remove leftovers from an earlier installation that failed part-way.
  for (const id of [hostId, controlsHostId, introId, 'codex-perlica-nova-page-style']) {
    document.getElementById(id)?.remove();
  }
  document.documentElement.removeAttribute('data-perlica-nova-intro');

  const openDatabase = () => new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(MEDIA_STORE)) db.createObjectStore(MEDIA_STORE, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(PREF_STORE)) db.createObjectStore(PREF_STORE, { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open local media storage.'));
  });
  const db = await openDatabase();

  const transact = (storeName, mode, action) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const request = action(tx.objectStore(storeName));
    let result;
    if (request) {
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => reject(request.error || new Error('Local storage request failed.'));
    }
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error('Local storage transaction failed.'));
    tx.onabort = () => reject(tx.error || new Error('Local storage transaction was cancelled.'));
  });
  const getPref = async (key, fallback) => (await transact(PREF_STORE, 'readonly', store => store.get(key)))?.value ?? fallback;
  const setPref = (key, value) => transact(PREF_STORE, 'readwrite', store => store.put({ key, value }));
  const getMedia = id => transact(MEDIA_STORE, 'readonly', store => store.get(id));
  const getAllMedia = () => transact(MEDIA_STORE, 'readonly', store => store.getAll());
  const putMedia = record => transact(MEDIA_STORE, 'readwrite', store => store.put(record));
  const deleteMedia = id => transact(MEDIA_STORE, 'readwrite', store => store.delete(id));

  const globalStyle = document.createElement('style');
  globalStyle.id = 'codex-perlica-nova-page-style';
  globalStyle.textContent = `
    html[data-perlica-nova-intro] body > :not(#${hostId}):not(#${introId}) { opacity: 0 !important; pointer-events: none !important; }
    html[data-perlica-nova-intro] #${controlsHostId} { visibility: hidden !important; }
    html[data-perlica-nova-reveal] body > :not(#${hostId}):not(#${introId}) { transition: opacity .6s ease; }
    html[data-perlica-nova] { background: transparent !important; color-scheme: dark; }
    html[data-perlica-nova] body { background: transparent !important; background-color: transparent !important; }
    html[data-perlica-nova] :is(#root,[data-app-shell-frame],[data-app-shell-page-surface="true"],.app-shell-left-panel) {
      background-color: transparent !important;
      background-image: none !important;
    }
    html[data-perlica-nova] :is([data-app-shell-frame],[data-app-shell-page-surface="true"]) { background: transparent !important; }
    html[data-perlica-nova] [data-perlica-nova-clear-surface="true"] {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
      border-color: transparent !important;
      backdrop-filter: none !important;
    }
    html[data-perlica-nova] [data-perlica-nova-clear-surface="true"]::before,
    html[data-perlica-nova] [data-perlica-nova-clear-surface="true"]::after {
      background-color: transparent !important;
      background-image: none !important;
      backdrop-filter: none !important;
    }
  `;
  (document.head || document.documentElement).append(globalStyle);
  document.documentElement.setAttribute('data-perlica-nova', '');

  // Full-screen launch splash. It owns its background media so the welcome
  // animation remains visible while the actual Codex interface is hidden.
  // Audio is deliberately started later, only after this splash has painted.
  async function createIntro(prefs) {
    const element = document.createElement('div');
    element.id = introId;
    element.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:auto;background:#090b14;';
    const root = element.attachShadow({ mode: 'closed' });
    root.innerHTML = `
      <style>
        * { box-sizing:border-box; }
        .screen { position:fixed; inset:0; overflow:hidden; display:grid; place-items:center; background:#080a12; color:#f2f4ff; font-family:system-ui,'Segoe UI',sans-serif; }
        .screen::before { content:''; position:absolute; inset:0; background:radial-gradient(ellipse at 20% 15%,#38304f 0%,#171522 48%,#080a12 100%); }
        .media { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; display:none; opacity:1; }
        .shade { position:absolute; inset:0; background:linear-gradient(135deg,rgba(5,7,14,.10),rgba(5,7,14,.28)); }
        .brand { position:relative; z-index:1; display:grid; justify-items:center; gap:17px; padding:24px; text-align:center; text-shadow:0 5px 32px #000d; }
        .wordmark { font-size:clamp(28px,4vw,46px); line-height:1; font-weight:650; letter-spacing:.04em; }
        .caption { margin:0; color:rgba(239,242,255,.84); font-size:14px; letter-spacing:.04em; }
        .pulse { width:42px; height:3px; border-radius:99px; background:linear-gradient(90deg,#8aa7ff,#e5c4ff); box-shadow:0 0 22px #9ab2ff99; animation:pulse 1.5s ease-in-out infinite; }
        @keyframes pulse { 0%,100% { opacity:.35; transform:scaleX(.62); } 50% { opacity:1; transform:scaleX(1); } }
        .skip { display:none !important; position:fixed; right:24px; bottom:24px; z-index:2; padding:10px 16px; border:1px solid #ffffff55; border-radius:999px; background:#0f121ecc; color:#edf2ff; font:13px system-ui,'Segoe UI',sans-serif; cursor:pointer; backdrop-filter:blur(12px); }
        .skip:hover { background:#30364dcc; }
      </style>
      <section class="screen" aria-label="Codex welcome screen">
        <video class="media" id="intro-video" autoplay muted loop playsinline preload="auto"></video>
        <div class="shade"></div>
        <div class="brand"><div class="pulse"></div><p class="caption" id="caption">Đang khởi động Codex…</p></div>
      </section>
      <button class="skip" type="button">Bỏ qua</button>`;

    let timer = null;
    const urls = new Set();
    const video = root.querySelector('#intro-video');
    const caption = root.querySelector('#caption');
    const api = {
      done: false,
      onSkip: null,
      ready: Promise.resolve(),
      element,
      backgroundVideo: video,
      setCaption(text) { if (!api.done) caption.textContent = text; },
      arm(ms) { clearTimeout(timer); timer = setTimeout(api.finish, Math.max(500, ms)); },
      finish() {
        if (api.done) return;
        api.done = true;
        clearTimeout(timer);
        window.removeEventListener('keydown', onKey, true);
        document.documentElement.setAttribute('data-perlica-nova-reveal', '');
        document.documentElement.removeAttribute('data-perlica-nova-intro');
        element.style.pointerEvents = 'none';
        element.style.transition = 'opacity .55s ease';
        element.style.opacity = '0';
        setTimeout(() => {
          element.remove();
          document.documentElement.removeAttribute('data-perlica-nova-reveal');
          for (const url of urls) URL.revokeObjectURL(url);
        }, 600);
      }
    };
    const skip = () => { api.onSkip?.(); api.finish(); };
    const onKey = event => {
      if (event.key !== 'Escape') return;
      event.preventDefault(); event.stopPropagation(); skip();
    };
    window.addEventListener('keydown', onKey, true);
    root.querySelector('.skip').addEventListener('click', skip);
    document.documentElement.setAttribute('data-perlica-nova-intro', '');
    document.body.append(element);
    api.arm(120000);

    api.ready = (async () => {
      try {
        // Load the selected opening video without starting playback yet. The
        // video is played only after the splash is actually visible/focused.
        const record = prefs.introVideoId ? await getMedia(prefs.introVideoId) : null;
        if (record?.blob && record.kind === 'intro-video' && !api.done) {
          const url = URL.createObjectURL(record.blob); urls.add(url);
          video.src = url;
          video.style.display = 'block';
          video.style.setProperty('--intro-opacity', '1');
          const mediaReady = new Promise(resolve => {
            let settled = false;
            const finish = value => {
              if (settled) return;
              settled = true;
              clearTimeout(timeout);
              video.removeEventListener('loadeddata', onLoaded);
              video.removeEventListener('error', onError);
              resolve(value);
            };
            const onLoaded = () => finish(video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA);
            const onError = () => finish(false);
            const timeout = setTimeout(() => finish(video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA), 8000);
            video.addEventListener('loadeddata', onLoaded, { once: true });
            video.addEventListener('error', onError, { once: true });
            video.load();
            if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) finish(true);
          });
          const loaded = await mediaReady;
          if (!loaded && !api.done) {
            video.pause();
            video.style.display = 'none';
            video.removeAttribute('src');
            video.load();
            caption.textContent = 'Video mở đầu chưa sẵn sàng · đang dùng nền dự phòng';
          }
        } else if (prefs.introVideoId && !api.done) {
          caption.textContent = 'Không tìm thấy video mở đầu hợp lệ';
        }
      } catch {
        if (!api.done) {
          video.style.display = 'none';
          caption.textContent = 'Không thể tải video mở đầu · đang dùng nền dự phòng';
        }
      }
    })();
    return api;
  }
  let intro = null;

  // Codex can place its opaque workspace inside one or more open Shadow DOM roots.
  // A document-only query misses those nodes, which is why earlier builds could
  // reveal the wallpaper in the sidebar but leave the main workspace opaque.
  const clearSurfaceAttribute = 'data-perlica-nova-clear-surface';
  const clearSurfaceStyleId = 'codex-perlica-nova-shadow-surface-style';
  const clearedSurfaceNodes = new Set();
  const observedRoots = new Map();
  const shadowRoots = new Set();
  const ignoredSurfaceTags = new Set([
    'BUTTON', 'INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'SVG', 'PATH',
    'CANVAS', 'VIDEO', 'IMG', 'IFRAME', 'STYLE', 'SCRIPT', 'LINK',
    'META', 'TITLE', 'TEMPLATE', 'SLOT'
  ]);
  const clearSurfaceCss = `
    [${clearSurfaceAttribute}="true"] {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
      border-color: transparent !important;
      backdrop-filter: none !important;
    }
    [${clearSurfaceAttribute}="true"]::before,
    [${clearSurfaceAttribute}="true"]::after {
      background-color: transparent !important;
      background-image: none !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
    }
    :host([${clearSurfaceAttribute}="true"]) {
      background-color: transparent !important;
      background-image: none !important;
    }
    :host([${clearSurfaceAttribute}="true"])::before,
    :host([${clearSurfaceAttribute}="true"])::after {
      background-color: transparent !important;
      background-image: none !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
    }
  `;
  const colorAlpha = value => {
    if (!value || value === 'transparent') return 0;
    const slash = value.match(/\/\s*([\d.]+%?)/);
    if (slash) return slash[1].endsWith('%') ? Number.parseFloat(slash[1]) / 100 : Number.parseFloat(slash[1]);
    const rgba = value.match(/^rgba?\((.*)\)$/i);
    if (rgba) {
      const parts = rgba[1].split(/[，,\s]+/).filter(Boolean);
      if (parts.length >= 4) return Number.parseFloat(parts[3]) || 0;
      return 1;
    }
    return 1;
  };
  const hasVisiblePaint = style => Boolean(style && (
    (style.backgroundImage && style.backgroundImage !== 'none')
    || colorAlpha(style.backgroundColor) > 0.02
    || (style.backdropFilter && style.backdropFilter !== 'none')
    || (style.webkitBackdropFilter && style.webkitBackdropFilter !== 'none')
  ));

  function hasLargeViewportFootprint(element, viewportWidth, viewportHeight) {
    if (!(element instanceof HTMLElement) || ignoredSurfaceTags.has(element.tagName)) return false;
    if (element.id === hostId || element.id === controlsHostId || element.id === introId || element.closest(`#${hostId},#${controlsHostId}`)) return false;
    const rect = element.getBoundingClientRect();
    const left = Math.max(0, rect.left);
    const top = Math.max(0, rect.top);
    const right = Math.min(viewportWidth, rect.right);
    const bottom = Math.min(viewportHeight, rect.bottom);
    const visibleWidth = Math.max(0, right - left);
    const visibleHeight = Math.max(0, bottom - top);
    const visibleArea = visibleWidth * visibleHeight;
    return visibleWidth >= viewportWidth * 0.52
      && visibleHeight >= viewportHeight * 0.60
      && visibleArea >= viewportWidth * viewportHeight * 0.38;
  }

  // Header fades and the bar behind the composer are wide but short, so the
  // large-surface test misses them. Rounded boxes (composer, bubbles) are kept.
  function isWideStrip(element, viewportWidth) {
    if (!(element instanceof HTMLElement) || ignoredSurfaceTags.has(element.tagName)) return false;
    if (element.closest(`#${hostId},#${controlsHostId}`)) return false;
    const rect = element.getBoundingClientRect();
    if (rect.width < viewportWidth * 0.5 || rect.height < 4) return false;
    const style = getComputedStyle(element);
    return ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius']
      .every(key => !(Number.parseFloat(style[key]) > 1));
  }

  function isLargePaintedSurface(element, viewportWidth, viewportHeight) {
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden' || Number.parseFloat(style.opacity || '1') < 0.08) return false;
    if (hasVisiblePaint(style)) return true;
    for (const pseudo of ['::before', '::after']) {
      const pseudoStyle = getComputedStyle(element, pseudo);
      if (pseudoStyle.content !== 'none' && pseudoStyle.content !== 'normal' && hasVisiblePaint(pseudoStyle)) return true;
    }
    return false;
  }

  function installShadowRootSupport(root) {
    if (!root || observedRoots.has(root)) return;
    if (root.host) {
      const existing = root.getElementById?.(clearSurfaceStyleId);
      if (!existing) {
        const style = document.createElement('style');
        style.id = clearSurfaceStyleId;
        style.textContent = clearSurfaceCss;
        root.prepend(style);
      }
      shadowRoots.add(root);
    }
    const observer = new MutationObserver(records => {
      if (records.some(record => record.type === 'childList' || record.type === 'attributes')) scheduleSurfaceScan();
    });
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style']
    });
    observedRoots.set(root, observer);
  }

  function discoverOpenShadowRoots() {
    const pending = [document];
    const visited = new Set();
    while (pending.length) {
      const root = pending.pop();
      if (!root || visited.has(root) || typeof root.querySelectorAll !== 'function') continue;
      visited.add(root);
      for (const element of root.querySelectorAll('*')) {
        if (element.id === hostId || element.id === controlsHostId) continue;
        if (element.shadowRoot) {
          if (!shadowRoots.has(element.shadowRoot)) installShadowRootSupport(element.shadowRoot);
          pending.push(element.shadowRoot);
        }
      }
    }
  }

  function clearLargePaintedSurfaces() {
    if (!document.body) return;
    discoverOpenShadowRoots();
    const width = Math.max(1, window.innerWidth || document.documentElement.clientWidth);
    const height = Math.max(1, window.innerHeight || document.documentElement.clientHeight);
    const roots = [document, ...shadowRoots];
    const visitedElements = new Set();
    for (const root of roots) {
      if (root.host && (root.host.id === hostId || root.host.id === controlsHostId)) continue;
      for (const element of root.querySelectorAll('*')) {
        if (visitedElements.has(element)) continue;
        visitedElements.add(element);
        const large = hasLargeViewportFootprint(element, width, height) || isWideStrip(element, width);
        if (!large) {
          if (element.hasAttribute(clearSurfaceAttribute)) {
            element.removeAttribute(clearSurfaceAttribute);
            clearedSurfaceNodes.delete(element);
          }
          continue;
        }
        if (!element.hasAttribute(clearSurfaceAttribute) && isLargePaintedSurface(element, width, height)) {
          element.setAttribute(clearSurfaceAttribute, 'true');
          clearedSurfaceNodes.add(element);
        }
      }
    }
    for (const element of clearedSurfaceNodes) {
      if (!element.isConnected) clearedSurfaceNodes.delete(element);
    }
  }

  let surfaceScanQueued = false;
  const scheduleSurfaceScan = () => {
    if (surfaceScanQueued) return;
    surfaceScanQueued = true;
    const run = () => {
      surfaceScanQueued = false;
      clearLargePaintedSurfaces();
    };
    // Animation frames do not fire while the window is still hidden (startup).
    if (document.visibilityState === 'hidden') setTimeout(run, 30);
    else requestAnimationFrame(run);
  };
  installShadowRootSupport(document.body);
  window.addEventListener('resize', scheduleSurfaceScan, { passive: true });
  clearLargePaintedSurfaces();
  const surfaceRefreshTimer = setInterval(scheduleSurfaceScan, 1500);
  setTimeout(scheduleSurfaceScan, 350);
  setTimeout(scheduleSurfaceScan, 1200);
  setTimeout(scheduleSurfaceScan, 2600);

  // Keep the wallpaper and its controls in separate stacking contexts.
  // The wallpaper must stay behind Codex, while the settings button must be
  // above Codex so it remains clickable.
  const host = document.createElement('div');
  host.id = hostId;
  Object.assign(host.style, {
    position: 'fixed', inset: '0', width: '100vw', height: '100vh',
    maxWidth: 'none', maxHeight: 'none', overflow: 'hidden',
    zIndex: '-1', pointerEvents: 'none'
  });
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      :host { all: initial; position: fixed; inset: 0; display: block; width: 100vw; height: 100vh; max-width: none; max-height: none; overflow: hidden; pointer-events: none; }
      * { box-sizing: border-box; }
      .backdrop { position: fixed; inset: 0; width: 100vw; height: 100vh; min-width: 100%; min-height: 100%; overflow: hidden; pointer-events: none; background: transparent; }
      .backdrop::before { content:''; position:absolute; inset:0; z-index:0; background: radial-gradient(ellipse at 20% 12%, #312b47 0%, #14141e 48%, #090a11 100%); filter:brightness(calc(.68 + var(--wallpaper-opacity,.78) * .32)); }
      .backdrop video,.backdrop img { position:absolute; inset:0; z-index:1; width:100%; height:100%; object-fit:cover; opacity:var(--wallpaper-opacity,.78); display:none; }
      .shade { position:absolute; inset:0; z-index:2; background:linear-gradient(120deg,rgba(7,8,15,var(--wallpaper-shade-strong,.088)),rgba(9,10,18,var(--wallpaper-shade-soft,.128))); pointer-events:none; }
    </style>
    <div class="backdrop"><video id="wall-video" muted loop playsinline></video><img id="wall-image" alt=""><div class="shade"></div></div>`;
  document.body.prepend(host);

  // The controls have their own topmost host. Its root ignores pointer input;
  // only the gear button and the open modal can receive clicks.
  const controlsHost = document.createElement('div');
  controlsHost.id = controlsHostId;
  Object.assign(controlsHost.style, {
    position: 'fixed', inset: '0', width: '100vw', height: '100vh',
    maxWidth: 'none', maxHeight: 'none', overflow: 'visible',
    zIndex: '2147483647', pointerEvents: 'none', isolation: 'isolate'
  });
  const controlsShadow = controlsHost.attachShadow({ mode: 'open' });
  controlsShadow.innerHTML = `
    <style>
      :host { all: initial; position: fixed; inset: 0; display: block; width: 100vw; height: 100vh; max-width: none; max-height: none; overflow: visible; pointer-events: none; }
      * { box-sizing: border-box; }
      button,input { font:inherit; }
      button { cursor:pointer; }
      .gear { display:none !important; position:fixed; right:18px; bottom:18px; z-index:2; display:flex; align-items:center; gap:8px; min-height:44px; padding:0 15px; border:1px solid rgba(210,220,255,.42); border-radius:999px; background:rgba(15,18,30,.94); color:#edf2ff; font:13px/1 system-ui,'Segoe UI',sans-serif; cursor:pointer; pointer-events:auto; box-shadow:0 8px 28px #0009; backdrop-filter:blur(14px); }
      .gear:hover { background:rgba(47,57,86,.98); border-color:rgba(210,220,255,.72); }
      .gear-icon { font-size:18px; line-height:1; }
      .veil { position:fixed; inset:0; z-index:1; display:none; align-items:center; justify-content:center; padding:22px; background:rgba(4,6,12,.72); backdrop-filter:blur(12px); pointer-events:auto; }
      .veil.open { display:flex; }
      .veil.open ~ .gear { opacity:0; pointer-events:none; }
      .panel { width:min(760px,100%); max-height:min(850px,92vh); overflow:auto; border:1px solid rgba(184,200,236,.2); border-radius:20px; background:linear-gradient(145deg,rgba(28,31,47,.99),rgba(15,18,30,.99)); color:#eef2ff; box-shadow:0 28px 100px #0009; font:14px/1.45 system-ui,'Segoe UI',sans-serif; padding:22px; pointer-events:auto; }
      .top { display:flex; justify-content:space-between; align-items:flex-start; gap:16px; margin-bottom:18px; }
      .kicker { color:#a9b8dd; text-transform:uppercase; font-size:10px; letter-spacing:2px; font-weight:700; }
      h2 { margin:5px 0 4px; font-size:23px; letter-spacing:-.4px; }
      .hint { color:#aeb8cf; font-size:12px; margin:0; }
      .close { border:1px solid #4c5670; border-radius:10px; color:#e9edfa; background:#252b3d; padding:7px 11px; }
      .columns { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
      .section { border:1px solid rgba(175,191,226,.17); background:rgba(255,255,255,.035); padding:15px; border-radius:14px; min-width:0; }
      .section.full { grid-column:1 / -1; }
      h3 { margin:0 0 5px; font-size:14px; color:#dce5ff; }
      .section p { margin:0 0 11px; color:#aab5ce; font-size:12px; }
      .actions { display:flex; flex-wrap:wrap; gap:8px; }
      .primary,.secondary,.danger { border:1px solid transparent; border-radius:9px; padding:8px 11px; color:#f4f6ff; }
      .primary { background:#5268a8; border-color:#8297d5; }
      .secondary { background:#30384e; border-color:#4d5873; }
      .danger { background:#512d3a; border-color:#805065; }
      .rows { display:grid; gap:7px; margin-top:11px; max-height:190px; overflow:auto; }
      .rowitem { display:flex; align-items:center; gap:8px; border:1px solid #3a435c; border-radius:10px; padding:8px; background:#151a29; min-width:0; }
      .name { min-width:0; flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#e1e8fa; font-size:12px; }
      .tag { color:#9fb8f2; font-size:10px; white-space:nowrap; }
      .tiny { border:1px solid #53617f; background:#2b344b; color:#edf2ff; border-radius:7px; padding:5px 7px; font-size:11px; }
      .tiny.red { border-color:#805065; background:#482b39; }
      .range { display:flex; align-items:center; gap:10px; margin-top:9px; color:#c9d4ef; font-size:12px; }
      .range input { flex:1; min-width:80px; accent-color:#95aef5; }
      .toggle { display:flex; align-items:center; gap:9px; margin:9px 0; color:#dbe4fa; font-size:12px; }
      .toggle input { accent-color:#95aef5; }
      .status { border-radius:9px; background:rgba(130,160,230,.1); color:#b9c8ed; padding:9px 11px; margin-top:14px; font-size:11px; min-height:35px; overflow-wrap:anywhere; }
      .footer { display:flex; justify-content:space-between; gap:10px; align-items:center; margin-top:14px; color:#8491ae; font-size:10px; }
      input[type=file] { display:none; }
      @media(max-width:620px) { .columns { grid-template-columns:1fr; } .section.full { grid-column:auto; } .panel { padding:15px; max-height:94vh; } }
    </style>
    <div class="veil" id="veil" role="dialog" aria-modal="true" aria-label="Codex settings">
      <div class="panel">
        <div class="top"><div><div class="kicker">Cài đặt giao diện</div><h2>Cài đặt Codex</h2><p class="hint">Nền và âm thanh được lưu trên thiết bị này.</p></div><button class="close" id="close" type="button">Đóng ✕</button></div>
        <div class="columns">
          <section class="section full">
            <h3>Chế độ nền</h3><p>Chọn video, ảnh tĩnh hoặc nền mặc định. Các tệp được lưu trong hồ sơ Codex.</p>
            <div class="actions"><button class="secondary" id="mode-video" type="button">Video</button><button class="secondary" id="mode-image" type="button">Ảnh tĩnh</button><button class="secondary" id="mode-gradient" type="button">Nền mặc định</button></div>
            <label class="range">Độ hiển thị nền (càng cao càng rõ và sáng) <input id="opacity" type="range" min="0" max="100" value="78"><output id="opacity-value">78%</output></label>
          </section>
          <section class="section">
            <h3>Thư viện video</h3><p>Thêm MP4, WebM hoặc OGV; chọn video để sử dụng.</p>
            <label class="primary" style="display:inline-block;cursor:pointer">＋ Thêm video<input id="video-files" type="file" accept="video/mp4,video/webm,video/ogg,.mp4,.webm,.ogv,.ogg" multiple></label>
            <div class="rows" id="video-list"></div>
          </section>
          <section class="section">
            <h3>Thư viện ảnh</h3><p>Ảnh tĩnh dùng thay video trên máy cấu hình yếu.</p>
            <label class="primary" style="display:inline-block;cursor:pointer">＋ Thêm ảnh<input id="image-files" type="file" accept="image/png,image/jpeg,image/webp,image/avif" multiple></label>
            <div class="rows" id="image-list"></div>
          </section>
          <section class="section full">
            <h3>Video mở đầu</h3><p>Tùy chọn màn hình chờ và lời chào khi mở Codex. Mặc định tắt để Codex mở thẳng vào giao diện chính.</p>
            <label class="toggle"><input id="intro-enabled" type="checkbox"> Hiện màn hình chờ khi mở Codex</label>
            <div class="actions"><label class="primary" style="display:inline-block;cursor:pointer">＋ Thêm video mở đầu<input id="intro-video-files" type="file" accept="video/mp4,video/webm,video/ogg,.mp4,.webm,.ogv,.ogg" multiple></label></div>
            <div class="rows" id="intro-video-list"></div>
          </section>
          <section class="section full">
            <h3>Lời chào</h3><p>Chỉ phát sau khi màn hình chờ đã xuất hiện. Chỉ hoạt động khi bật màn hình chờ.</p>
            <label class="primary" style="display:inline-block;cursor:pointer">＋ Thêm âm thanh<input id="audio-files" type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.webm" multiple></label>
            <label class="toggle"><input id="voice-enabled" type="checkbox"> Phát lời chào sau khi màn hình chờ xuất hiện</label>
            <label class="range">Âm lượng <input id="volume" type="range" min="0" max="100" value="70"><output id="volume-value">70%</output></label>
            <div class="rows" id="audio-list"></div>
          </section>
        </div>
        <div class="status" id="status" role="status">Sẵn sàng. Nhấn Ctrl + Alt + Z để mở bảng này bất cứ lúc nào.</div>
        <div class="footer"><span>Cài đặt cục bộ · chỉ lưu trên thiết bị</span><span>Ctrl + Alt + Z</span></div>
      </div>
    </div>
    <button class="gear" id="open" type="button" title="Cài đặt Codex (Ctrl+Alt+Z)" aria-label="Open wallpaper settings"><span class="gear-icon" aria-hidden="true">⚙</span><span>Cài đặt</span></button>`;
  document.body.append(controlsHost);

  const $ = selector => controlsShadow.querySelector(selector);
  const wall$ = selector => shadow.querySelector(selector);
  const status = message => { $('#status').textContent = message; };
  // One-time upgrade migration: stop showing the launch splash on every
  // Codex start. Users can still opt in again from Settings. This avoids an
  // old saved 'true' preference from silently re-enabling the splash.
  const splashDefaultOffMigration = await getPref('splashDefaultOffMigrationV1', false);
  if (!splashDefaultOffMigration) {
    await setPref('launchSplashEnabled', false);
    await setPref('splashDefaultOffMigrationV1', true);
  }

  let preferences = {
    mode: await getPref('mode', 'gradient'),
    videoId: await getPref('videoId', null),
    imageId: await getPref('imageId', null),
    audioId: await getPref('audioId', null),
    introVideoId: await getPref('introVideoId', null),
    voiceEnabled: await getPref('voiceEnabled', false),
    volume: await getPref('volume', 70),
    opacity: await getPref('opacity', 78),
    introEnabled: await getPref('launchSplashEnabled', false)
  };
  const launchSession = String(window.__perlicaNovaLaunchSession || '');
  try { delete window.__perlicaNovaLaunchSession; } catch {}
  const lastLaunchSession = await getPref('lastLaunchSession', null);
  const validLaunchSession = /^[a-f0-9]{32}$/i.test(launchSession) && launchSession.toLowerCase() !== String(lastLaunchSession || '').toLowerCase();
  if (validLaunchSession) {
    if (preferences.introEnabled) intro = await createIntro(preferences);
    await setPref('lastLaunchSession', launchSession.toLowerCase());
  }
  let backgroundUrl = null;
  let previewAudioUrl = null;
  let previewAudio = null;
  let disposed = false;

  async function save(key, value) {
    preferences[key] = value;
    await setPref(key, value);
  }
  function revokeBackgroundUrl() {
    if (backgroundUrl) URL.revokeObjectURL(backgroundUrl);
    backgroundUrl = null;
  }
  function applyWallpaperVisibility(value = preferences.opacity) {
    const percent = Math.max(0, Math.min(100, Number(value) || 0));
    const level = percent / 100;
    const dim = 1 - level;
    // Higher visibility both reveals more of the media and removes the dark veil.
    host.style.setProperty('--wallpaper-opacity', String(level));
    host.style.setProperty('--wallpaper-shade-strong', (dim * 0.4).toFixed(3));
    host.style.setProperty('--wallpaper-shade-soft', (dim * 0.58).toFixed(3));
  }
  async function applyBackground() {
    revokeBackgroundUrl();
    const video = wall$('#wall-video');
    const image = wall$('#wall-image');
    video.pause(); video.removeAttribute('src'); image.removeAttribute('src');
    video.style.display = 'none'; image.style.display = 'none';
    applyWallpaperVisibility(preferences.opacity);
    const id = preferences.mode === 'video' ? preferences.videoId : preferences.mode === 'image' ? preferences.imageId : null;
    if (!id) return;
    const record = await getMedia(id);
    if (!record?.blob) { status('Không tìm thấy tệp nền đã chọn. Hãy chọn lại trong thư viện.'); return; }
    backgroundUrl = URL.createObjectURL(record.blob);
    if (preferences.mode === 'video' && record.kind === 'video') {
      video.src = backgroundUrl; video.style.display = 'block';
      try { await video.play(); } catch { status('Trình phát chưa tự chạy được video. Hãy kiểm tra định dạng tệp.'); }
    } else if (preferences.mode === 'image' && record.kind === 'image') {
      image.src = backgroundUrl; image.style.display = 'block';
    }
  }
  function makeId() { return `media-${Date.now()}-${crypto.randomUUID()}`; }
  function button(label, className, callback) {
    const element = document.createElement('button');
    element.className = className; element.type = 'button'; element.textContent = label;
    element.addEventListener('click', callback);
    return element;
  }
  async function renderMediaList(kind, selector, selectedKey, applyMode) {
    const container = $(selector); container.replaceChildren();
    const records = (await getAllMedia()).filter(record => record.kind === kind);
    if (!records.length) {
      const empty = document.createElement('div'); empty.className = 'name'; empty.textContent = 'Chưa có tệp nào được thêm.'; container.append(empty); return;
    }
    for (const record of records) {
      const row = document.createElement('div'); row.className = 'rowitem';
      const name = document.createElement('span'); name.className = 'name'; name.textContent = record.name;
      const selected = preferences[selectedKey] === record.id;
      const badge = document.createElement('span'); badge.className = 'tag'; badge.textContent = selected ? 'Đang dùng' : '';
      const use = button('Dùng', 'tiny', async () => {
        await save(selectedKey, record.id); await save('mode', applyMode); await applyBackground(); await renderAll(); status(`Đã chọn ${record.name}.`);
      });
      const remove = button('Xóa', 'tiny red', async () => {
        await deleteMedia(record.id);
        if (preferences[selectedKey] === record.id) { await save(selectedKey, null); await save('mode', 'gradient'); await applyBackground(); }
        await renderAll(); status(`Đã xóa ${record.name} khỏi thư viện.`);
      });
      row.append(name, badge, use, remove); container.append(row);
    }
  }
  async function renderAudioList() {
    const container = $('#audio-list'); container.replaceChildren();
    const records = (await getAllMedia()).filter(record => record.kind === 'audio');
    if (!records.length) { const empty = document.createElement('div'); empty.className = 'name'; empty.textContent = 'Chưa có âm thanh nào được thêm.'; container.append(empty); return; }
    for (const record of records) {
      const row = document.createElement('div'); row.className = 'rowitem';
      const name = document.createElement('span'); name.className = 'name'; name.textContent = record.name;
      const badge = document.createElement('span'); badge.className = 'tag'; badge.textContent = preferences.audioId === record.id ? 'Đang chọn' : '';
      const choose = button('Chọn', 'tiny', async () => { await save('audioId', record.id); await renderAudioList(); status(`Đã chọn lời chào: ${record.name}.`); });
      const listen = button('▶ Nghe', 'tiny', async () => { await playAudio(record.id, false); });
      const remove = button('Xóa', 'tiny red', async () => {
        await deleteMedia(record.id);
        if (preferences.audioId === record.id) await save('audioId', null);
        await renderAudioList(); status(`Đã xóa ${record.name}.`);
      });
      row.append(name, badge, choose, listen, remove); container.append(row);
    }
  }
  async function renderIntroVideoList() {
    const container = $('#intro-video-list');
    container.replaceChildren();
    const records = (await getAllMedia()).filter(record => record.kind === 'intro-video');
    if (!records.length) {
      const empty = document.createElement('div');
      empty.className = 'name';
      empty.textContent = 'Chưa có video mở đầu. Hãy thêm MP4, WebM hoặc OGV.';
      container.append(empty);
      return;
    }
    for (const record of records) {
      const row = document.createElement('div'); row.className = 'rowitem';
      const name = document.createElement('span'); name.className = 'name'; name.textContent = record.name;
      const badge = document.createElement('span'); badge.className = 'tag';
      badge.textContent = preferences.introVideoId === record.id ? 'Đang dùng' : '';
      const choose = button('Chọn', 'tiny', async () => {
        await save('introVideoId', record.id);
        await renderIntroVideoList();
        status(`Đã chọn video mở đầu: ${record.name}.`);
      });
      const remove = button('Xóa', 'tiny red', async () => {
        await deleteMedia(record.id);
        if (preferences.introVideoId === record.id) await save('introVideoId', null);
        await renderIntroVideoList();
        status(`Đã xóa video mở đầu: ${record.name}.`);
      });
      row.append(name, badge, choose, remove); container.append(row);
    }
  }
  async function renderAll() {
    await renderMediaList('video', '#video-list', 'videoId', 'video');
    await renderMediaList('image', '#image-list', 'imageId', 'image');
    await renderAudioList();
    await renderIntroVideoList();
    $('#voice-enabled').checked = Boolean(preferences.voiceEnabled);
    $('#intro-enabled').checked = Boolean(preferences.introEnabled);
    $('#volume').value = String(preferences.volume); $('#volume-value').textContent = `${preferences.volume}%`;
    $('#opacity').value = String(preferences.opacity); $('#opacity-value').textContent = `${preferences.opacity}%`;
  }
  async function addFiles(files, kind) {
    for (const file of files) {
      if (!file.size) continue;
      const record = { id: makeId(), kind, name: file.name, mime: file.type, size: file.size, blob: file, created: Date.now() };
      await putMedia(record);
    }
    await renderAll(); status(`Đã thêm ${files.length} tệp vào thư viện cục bộ.`);
  }
  async function playAudio(id, isWelcome) {
    const record = await getMedia(id);
    if (!record?.blob) { status('Không tìm thấy tệp âm thanh đã chọn.'); return null; }
    if (previewAudio) { previewAudio.pause(); previewAudio = null; }
    if (previewAudioUrl) URL.revokeObjectURL(previewAudioUrl);
    previewAudioUrl = URL.createObjectURL(record.blob);
    previewAudio = new Audio(previewAudioUrl);
    previewAudio.volume = Math.max(0, Math.min(1, preferences.volume / 100));
    try {
      await previewAudio.play();
      if (!isWelcome) status(`Đang phát thử: ${record.name}.`);
      return previewAudio;
    } catch (error) {
      status(`Không phát được âm thanh: ${error?.message || 'định dạng hoặc quyền tự phát không được hỗ trợ'}.`);
      return null;
    }
  }

  $('#open').addEventListener('click', () => $('#veil').classList.add('open'));
  $('#close').addEventListener('click', () => $('#veil').classList.remove('open'));
  $('#veil').addEventListener('click', event => { if (event.target === $('#veil')) $('#veil').classList.remove('open'); });
  $('#mode-video').addEventListener('click', async () => { await save('mode', 'video'); await applyBackground(); status('Đã chuyển sang nền video.'); });
  $('#mode-image').addEventListener('click', async () => { await save('mode', 'image'); await applyBackground(); status('Đã chuyển sang ảnh tĩnh.'); });
  $('#mode-gradient').addEventListener('click', async () => { await save('mode', 'gradient'); await applyBackground(); status('Đã chuyển sang nền mặc định.'); });
  $('#video-files').addEventListener('change', async event => { await addFiles([...event.target.files].filter(file => file.type.startsWith('video/') || /\.(mp4|webm|ogv|ogg)$/i.test(file.name)), 'video'); event.target.value = ''; });
  $('#image-files').addEventListener('change', async event => { await addFiles([...event.target.files].filter(file => file.type.startsWith('image/')), 'image'); event.target.value = ''; });
  $('#audio-files').addEventListener('change', async event => { await addFiles([...event.target.files].filter(file => file.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac|webm)$/i.test(file.name)), 'audio'); event.target.value = ''; });
  $('#voice-enabled').addEventListener('change', async event => { await save('voiceEnabled', event.target.checked); status(event.target.checked ? 'Đã bật Welcome Voice.' : 'Đã tắt Welcome Voice.'); });
  $('#volume').addEventListener('input', async event => { const value = Number(event.target.value); await save('volume', value); $('#volume-value').textContent = `${value}%`; if (previewAudio) previewAudio.volume = value / 100; });
  $('#opacity').addEventListener('input', async event => { const value = Number(event.target.value); await save('opacity', value); $('#opacity-value').textContent = `${value}%`; applyWallpaperVisibility(value); });
  const onKeyDown = event => {
    if (event.ctrlKey && event.altKey && event.key.toLowerCase() === 'z') {
      event.preventDefault(); event.stopPropagation(); $('#veil').classList.toggle('open');
    }
    if (event.key === 'Escape') $('#veil').classList.remove('open');
  };
  window.addEventListener('keydown', onKeyDown, true);

  $('#intro-enabled').addEventListener('change', async event => { preferences.introEnabled = event.target.checked; await save('launchSplashEnabled', event.target.checked); status(event.target.checked ? 'Đã bật video mở đầu.' : 'Đã tắt video mở đầu.'); });
  $('#intro-video-files').addEventListener('change', async event => {
    const files = [...event.target.files].filter(file => file.type.startsWith('video/') || /\.(mp4|webm|ogv|ogg)$/i.test(file.name));
    await addFiles(files, 'intro-video');
    if (files.length === 1) {
      const records = (await getAllMedia()).filter(record => record.kind === 'intro-video');
      const newest = records.sort((a, b) => b.created - a.created)[0];
      if (newest) await save('introVideoId', newest.id);
      await renderIntroVideoList();
      if (newest) status(`Đã đặt ${newest.name} làm video mở đầu.`);
    }
    event.target.value = '';
  });

  // Welcome audio is gated by three separate facts: an explicit launcher
  // session, a foreground/focused Codex window with the splash covering it,
  // and (when selected) the first decoded intro-video frame being presented.
  // Merely attaching the bridge or creating the splash DOM never starts voice.
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const nextPaint = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

  function splashSurfaceIsVisible(targetIntro) {
    const element = targetIntro?.element;
    if (!element?.isConnected || document.visibilityState !== 'visible') return false;
    if (typeof document.hasFocus === 'function' && !document.hasFocus()) return false;
    if (!document.documentElement.hasAttribute('data-perlica-nova-intro')) return false;
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const opacity = Number.parseFloat(style.opacity || '1');
    return style.display !== 'none'
      && style.visibility !== 'hidden'
      && opacity >= 0.95
      && rect.width >= window.innerWidth * 0.95
      && rect.height >= window.innerHeight * 0.95;
  }

  async function waitForSplashVisibility(targetIntro, timeoutMs = 45000) {
    const deadline = Date.now() + timeoutMs;
    while (!disposed && !targetIntro.done && Date.now() < deadline) {
      if (splashSurfaceIsVisible(targetIntro)) {
        await nextPaint();
        if (splashSurfaceIsVisible(targetIntro)) return true;
      }
      await pause(100);
    }
    return false;
  }

  function waitForFirstVideoFrame(video, timeoutMs = 6500) {
    if (!video?.getAttribute('src')) return Promise.resolve(true);
    return new Promise(resolve => {
      let settled = false;
      let callbackId = null;
      const finish = value => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (callbackId !== null && typeof video.cancelVideoFrameCallback === 'function') {
          try { video.cancelVideoFrameCallback(callbackId); } catch {}
        }
        video.removeEventListener('playing', tryFallbackFrame);
        video.removeEventListener('loadeddata', tryFallbackFrame);
        resolve(value);
      };
      const tryFallbackFrame = () => {
        if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) return;
        nextPaint().then(() => finish(true));
      };
      const timeout = setTimeout(() => finish(false), timeoutMs);
      if (typeof video.requestVideoFrameCallback === 'function') {
        callbackId = video.requestVideoFrameCallback(() => finish(true));
      } else {
        video.addEventListener('playing', tryFallbackFrame, { once: true });
        video.addEventListener('loadeddata', tryFallbackFrame, { once: true });
        tryFallbackFrame();
      }
    });
  }

  const waitForSplashPaint = async targetIntro => {
    await nextPaint();
    await pause(120);
    return splashSurfaceIsVisible(targetIntro);
  };

  let splashVisibleConfirmed = false;
  let splashVideoFramePresented = false;
  let welcomeVoiceStarted = false;

  async function runWelcome() {
    if (!intro || !validLaunchSession) return;
    await intro.ready;
    const surfaceVisible = await waitForSplashVisibility(intro);
    if (disposed || intro.done) return;
    if (!surfaceVisible) {
      intro.setCaption('Màn hình chờ chưa được kích hoạt · Codex sẽ tiếp tục');
      intro.arm(1200);
      return;
    }
    splashVisibleConfirmed = true;

    const splashVideo = intro.backgroundVideo;
    if (splashVideo?.getAttribute('src')) {
      const firstFrame = waitForFirstVideoFrame(splashVideo);
      try { await splashVideo.play(); } catch {}
      const framePresented = await firstFrame;
      splashVideoFramePresented = framePresented;
      if (!framePresented && !intro.done) {
        splashVideo.pause();
        splashVideo.style.display = 'none';
        intro.setCaption('Video chưa phát được · đang dùng nền dự phòng');
      }
    }

    const painted = await waitForSplashPaint(intro);
    if (disposed || intro.done) return;
    if (!painted) {
      intro.setCaption('Đang chờ màn hình chờ hiển thị…');
      intro.arm(1200);
      return;
    }

    // The audio element is created only after the splash is visible and its
    // video frame (or gradient fallback) has had a chance to reach the screen.
    if (!preferences.voiceEnabled || !preferences.audioId) {
      intro.setCaption('Codex sẵn sàng');
      intro.arm(1500);
      return;
    }

    intro.setCaption('Đang phát lời chào…');
    const audio = await playAudio(preferences.audioId, true);
    welcomeVoiceStarted = Boolean(audio);
    if (intro.done) { audio?.pause(); return; }
    if (!audio) {
      intro.setCaption('Không phát được lời chào · Codex sẽ tiếp tục');
      intro.arm(3500);
      return;
    }
    const durationMs = Number.isFinite(audio.duration) && audio.duration > 0
      ? Math.min(audio.duration * 1000 + 5000, 120000)
      : 120000;
    intro.arm(durationMs);
    if (audio.ended) intro.finish();
    else {
      audio.addEventListener('ended', intro.finish, { once: true });
      audio.addEventListener('error', () => { intro.setCaption('Âm thanh bị gián đoạn · Codex sẽ tiếp tục'); intro.arm(2500); }, { once: true });
    }
  }
  if (intro) intro.onSkip = () => previewAudio?.pause();

  await renderAll();
  await applyBackground();
  runWelcome().catch(error => {
    status(`Không thể chạy màn hình mở đầu: ${error?.message || 'lỗi không xác định'}.`);
    intro?.finish();
  });

  window[INSTANCE] = {
    active: true,
    getDiagnostics: () => ({ shadowRoots: shadowRoots.size, clearedSurfaces: clearedSurfaceNodes.size, mode: preferences.mode, selectedMedia: preferences.mode === 'video' ? preferences.videoId : preferences.mode === 'image' ? preferences.imageId : null, launchTriggered: Boolean(validLaunchSession), introActive: Boolean(intro && !intro.done), introVideoSelected: Boolean(preferences.introVideoId), voiceEnabled: Boolean(preferences.voiceEnabled && preferences.audioId), splashDocumentVisible: document.visibilityState === 'visible', splashWindowFocused: document.hasFocus ? document.hasFocus() : null, splashVisibleConfirmed, splashVideoFramePresented, welcomeVoiceStarted }),
    openSettings: () => $('#veil').classList.add('open'),
    dispose() {
      if (disposed) return;
      disposed = true;
      intro?.finish();
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', scheduleSurfaceScan);
      clearInterval(surfaceRefreshTimer);
      for (const observer of observedRoots.values()) observer.disconnect();
      observedRoots.clear();
      for (const element of clearedSurfaceNodes) element.removeAttribute(clearSurfaceAttribute);
      clearedSurfaceNodes.clear();
      revokeBackgroundUrl();
      if (previewAudio) previewAudio.pause();
      if (previewAudioUrl) URL.revokeObjectURL(previewAudioUrl);
      host.remove(); controlsHost.remove(); globalStyle.remove(); document.documentElement.removeAttribute('data-perlica-nova');
      db.close(); delete window[INSTANCE];
    }
  };
  return { installed: true, alreadyActive: false, shadowRoots: shadowRoots.size, clearedSurfaces: clearedSurfaceNodes.size, mode: preferences.mode, mediaSelected: Boolean(preferences.mode === 'video' ? preferences.videoId : preferences.mode === 'image' ? preferences.imageId : false) };
})()
