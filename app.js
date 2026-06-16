(() => {
  'use strict';

  /* ---------- Config ---------- */
  const MIRRORS = [
    'https://de1.api.radio-browser.info',
    'https://de2.api.radio-browser.info',
    'https://nl1.api.radio-browser.info',
    'https://fr1.api.radio-browser.info'
  ];
  const COUNTRIES = [
    { code: 'US', label: 'USA' },
    { code: 'CA', label: 'Kanada' },
    { code: 'AU', label: 'Australien' }
  ];
  const FAV_TAB = 'FAV';
  const PAGE_SIZE = 80;

  /* ---------- Tiny storage wrapper (localStorage, falls back to memory) ---------- */
  const memoryStore = new Map();
  let storageOk = true;
  try {
    localStorage.setItem('__t', '1');
    localStorage.removeItem('__t');
  } catch (e) {
    storageOk = false;
  }
  const store = {
    get(key) {
      if (storageOk) { try { return localStorage.getItem(key); } catch (e) { /* fallthrough */ } }
      return memoryStore.has(key) ? memoryStore.get(key) : null;
    },
    set(key, val) {
      if (storageOk) { try { localStorage.setItem(key, val); return; } catch (e) { /* fallthrough */ } }
      memoryStore.set(key, val);
    },
    remove(key) {
      if (storageOk) { try { localStorage.removeItem(key); return; } catch (e) { /* fallthrough */ } }
      memoryStore.delete(key);
    },
    keys(prefix) {
      const out = [];
      if (storageOk) {
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.indexOf(prefix) === 0) out.push(k);
          }
          return out;
        } catch (e) { /* fallthrough */ }
      }
      for (const k of memoryStore.keys()) if (k.indexOf(prefix) === 0) out.push(k);
      return out;
    }
  };

  function favKey(uuid) { return 'funkwelle:fav:' + uuid; }
  function isFav(uuid) { return store.get(favKey(uuid)) !== null; }
  function toggleFav(station) {
    const key = favKey(station.stationuuid);
    if (store.get(key) !== null) { store.remove(key); return false; }
    store.set(key, JSON.stringify(station));
    return true;
  }
  function getFavs() {
    return store.keys('funkwelle:fav:').map(k => {
      try { return JSON.parse(store.get(k)); } catch (e) { return null; }
    }).filter(Boolean);
  }

  /* ---------- API ---------- */
  async function apiGet(path) {
    let lastErr;
    for (const base of MIRRORS) {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 6000);
        const res = await fetch(base + path, { signal: ctrl.signal, headers: { 'User-Agent': 'Funkwelle/1.0' } });
        clearTimeout(t);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return await res.json();
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('Keine API-Spiegelserver erreichbar');
  }

  function searchStations(countryCode, query) {
    const params = new URLSearchParams({
      countrycode: countryCode,
      hidebroken: 'true',
      limit: String(PAGE_SIZE),
      order: query ? 'votes' : 'clickcount',
      reverse: 'true'
    });
    if (query) params.set('name', query);
    return apiGet('/json/stations/search?' + params.toString());
  }

  async function resolveStreamUrl(station) {
    try {
      const data = await apiGet('/json/url/' + encodeURIComponent(station.stationuuid));
      if (data && data.url) return data.url;
    } catch (e) { /* fall through to cached url */ }
    return station.url_resolved || station.url;
  }

  /* ---------- DOM refs ---------- */
  const tabsEl = document.getElementById('tabs');
  const searchInput = document.getElementById('searchInput');
  const listStatus = document.getElementById('listStatus');
  const listEl = document.getElementById('stationList');
  const audioEl = document.getElementById('audioEl');
  const tunerName = document.getElementById('tunerName');
  const tunerSub = document.getElementById('tunerSub');
  const tunerStatus = document.getElementById('tunerStatus');
  const tunerCodec = document.getElementById('tunerCodec');
  const led = document.getElementById('led');
  const vu = document.getElementById('vu');
  const playPauseBtn = document.getElementById('playPauseBtn');
  const stopBtn = document.getElementById('stopBtn');
  const iconPlay = document.getElementById('iconPlay');
  const iconPause = document.getElementById('iconPause');
  const volume = document.getElementById('volume');

  let activeTab = 'US';
  let currentStation = null;
  let isPlaying = false;
  let stationsCache = [];
  let searchDebounce = null;

  /* ---------- Tabs ---------- */
  function renderTabs() {
    tabsEl.innerHTML = '';
    const all = [...COUNTRIES, { code: FAV_TAB, label: '★ Favoriten' }];
    all.forEach(c => {
      const btn = document.createElement('button');
      btn.className = 'tab-btn' + (c.code === activeTab ? ' active' : '');
      btn.textContent = c.label;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', c.code === activeTab ? 'true' : 'false');
      btn.addEventListener('click', () => {
        if (activeTab === c.code) return;
        activeTab = c.code;
        searchInput.value = '';
        renderTabs();
        loadList();
      });
      tabsEl.appendChild(btn);
    });
  }

  /* ---------- List rendering ---------- */
  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function stationMeta(s) {
    const bits = [];
    if (s.state) bits.push(s.state);
    else if (s.country) bits.push(s.country);
    if (s.bitrate) bits.push(s.bitrate + 'kbps');
    if (s.codec) bits.push(String(s.codec).toUpperCase());
    const tags = (s.tags || '').split(',').map(t => t.trim()).filter(Boolean).slice(0, 2);
    return bits.concat(tags).join(' · ');
  }

  function renderList(stations) {
    listEl.innerHTML = '';
    if (!stations.length) {
      listStatus.hidden = false;
      listStatus.textContent = activeTab === FAV_TAB
        ? 'Noch keine Favoriten. Tippe auf den Stern bei einem Sender.'
        : 'Keine Sender gefunden.';
      return;
    }
    listStatus.hidden = true;
    const frag = document.createDocumentFragment();
    stations.forEach(s => {
      const li = document.createElement('li');
      li.className = 'station-row' + (currentStation && currentStation.stationuuid === s.stationuuid ? ' now-playing' : '');
      li.dataset.uuid = s.stationuuid;

      const icon = document.createElement('div');
      icon.className = 'row-icon';
      if (s.favicon) {
        const img = document.createElement('img');
        img.src = s.favicon;
        img.loading = 'lazy';
        img.alt = '';
        img.onerror = () => { icon.textContent = '📻'; };
        icon.appendChild(img);
      } else {
        icon.textContent = '📻';
      }

      const main = document.createElement('div');
      main.className = 'row-main';
      main.innerHTML =
        '<div class="row-name">' + escapeHtml(s.name) + '</div>' +
        '<div class="row-meta">' + escapeHtml(stationMeta(s)) + '</div>';

      const actions = document.createElement('div');
      actions.className = 'row-actions';

      const favBtn = document.createElement('button');
      favBtn.className = 'fav-btn' + (isFav(s.stationuuid) ? ' active' : '');
      favBtn.setAttribute('aria-label', 'Favorit umschalten');
      favBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 17.3l-5.45 3.3 1.45-6.2L3 10.2l6.3-.55L12 4l2.7 5.65 6.3.55-4.99 4.2 1.44 6.2z" fill="' + (isFav(s.stationuuid) ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.5"/></svg>';
      favBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const nowFav = toggleFav(s);
        favBtn.classList.toggle('active', nowFav);
        favBtn.querySelector('path').setAttribute('fill', nowFav ? 'currentColor' : 'none');
        if (activeTab === FAV_TAB && !nowFav) loadList();
      });

      const playBtn = document.createElement('button');
      playBtn.className = 'row-play';
      playBtn.setAttribute('aria-label', 'Abspielen');
      playBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M7 5l13 7-13 7V5z" fill="currentColor"/></svg>';

      actions.appendChild(favBtn);
      actions.appendChild(playBtn);

      li.appendChild(icon);
      li.appendChild(main);
      li.appendChild(actions);
      li.addEventListener('click', () => playStation(s));
      frag.appendChild(li);
    });
    listEl.appendChild(frag);
  }

  async function loadList() {
    listStatus.hidden = false;
    listStatus.textContent = 'Sender werden geladen…';
    listEl.innerHTML = '';

    if (activeTab === FAV_TAB) {
      stationsCache = getFavs();
      renderList(stationsCache);
      return;
    }
    try {
      const query = searchInput.value.trim();
      const data = await searchStations(activeTab, query);
      stationsCache = data;
      renderList(data);
    } catch (e) {
      listStatus.hidden = false;
      listStatus.textContent = 'Sender konnten nicht geladen werden. Prüfe deine Internetverbindung.';
    }
  }

  /* ---------- Search ---------- */
  searchInput.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      if (activeTab !== FAV_TAB) loadList();
    }, 450);
  });

  /* ---------- Playback ---------- */
  function setTunerLoading(station) {
    tunerStatus.textContent = 'VERBINDE…';
    tunerName.textContent = station.name;
    tunerSub.textContent = station.country || '';
    tunerCodec.textContent = '';
    led.classList.remove('live');
  }

  function setTunerLive(station) {
    tunerStatus.textContent = 'ON AIR';
    tunerCodec.textContent = (station.codec || '') + (station.bitrate ? ' ' + station.bitrate + 'kbps' : '');
    led.classList.add('live');
    vu.classList.add('playing');
  }

  function setTunerError(station) {
    tunerStatus.textContent = 'NICHT ERREICHBAR';
    tunerSub.textContent = 'Versuch einen anderen Sender';
    led.classList.remove('live');
    vu.classList.remove('playing');
  }

  function setTunerStopped() {
    tunerStatus.textContent = currentStation ? 'PAUSIERT' : 'KEIN EMPFANG';
    led.classList.remove('live');
    vu.classList.remove('playing');
  }

  async function playStation(station) {
    currentStation = station;
    isPlaying = false;
    playPauseBtn.disabled = true;
    stopBtn.disabled = false;
    setTunerLoading(station);
    renderList(stationsCache);

    const url = await resolveStreamUrl(station);
    if (!url) { setTunerError(station); playPauseBtn.disabled = false; return; }

    audioEl.src = url;
    audioEl.volume = Number(volume.value) / 100;
    try {
      await audioEl.play();
    } catch (e) {
      setTunerError(station);
    }
    playPauseBtn.disabled = false;
  }

  audioEl.addEventListener('playing', () => {
    isPlaying = true;
    setTunerLive(currentStation);
    iconPlay.style.display = 'none';
    iconPause.style.display = '';
  });
  audioEl.addEventListener('pause', () => {
    isPlaying = false;
    setTunerStopped();
    iconPlay.style.display = '';
    iconPause.style.display = 'none';
  });
  audioEl.addEventListener('error', () => {
    if (currentStation) setTunerError(currentStation);
    isPlaying = false;
    iconPlay.style.display = '';
    iconPause.style.display = 'none';
  });
  audioEl.addEventListener('waiting', () => {
    tunerStatus.textContent = 'PUFFERT…';
  });

  playPauseBtn.addEventListener('click', () => {
    if (!currentStation) return;
    if (isPlaying) {
      audioEl.pause();
    } else if (audioEl.src) {
      audioEl.play().catch(() => setTunerError(currentStation));
    }
  });

  stopBtn.addEventListener('click', () => {
    audioEl.pause();
    audioEl.removeAttribute('src');
    audioEl.load();
    currentStation = null;
    tunerName.textContent = 'Sender auswählen';
    tunerSub.textContent = 'Wähle unten ein Land und tippe auf einen Sender';
    tunerCodec.textContent = '';
    tunerStatus.textContent = 'KEIN EMPFANG';
    stopBtn.disabled = true;
    playPauseBtn.disabled = true;
    renderList(stationsCache);
  });

  volume.addEventListener('input', () => {
    audioEl.volume = Number(volume.value) / 100;
  });

  /* ---------- Service worker (app-shell offline cache; no-op if unsupported) ---------- */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => { /* ignore in sandboxed/preview contexts */ });
    });
  }

  /* ---------- Init ---------- */
  renderTabs();
  loadList();
})();
