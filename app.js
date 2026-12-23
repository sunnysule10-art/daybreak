(() => {
  'use strict';

  const STORAGE_KEY = 'daybreak_app_state_v1';

  // ---------- Utilities ----------
  function uid() {
    return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  }

  function localDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function offsetDateKey(daysOffset) {
    const dt = new Date();
    dt.setDate(dt.getDate() + daysOffset);
    return localDateKey(dt);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNum(val, maxDec = 4) {
    if (!Number.isFinite(val)) return '—';
    if (Math.abs(val) >= 1e9 || (val !== 0 && Math.abs(val) < 1e-5)) {
      return val.toExponential(3).replace(/\.?0+e/, 'e');
    }
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: maxDec }).format(val);
  }

  function formatMoney(amount, symbol) {
    const safe = Number.isFinite(amount) ? amount : 0;
    const decimals = (symbol === '¥') ? 0 : 2;
    return `${symbol}${safe.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
  }

  function detectDefaultCurrency() {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      if (tz === 'Africa/Lagos') return '₦';
      if (tz === 'Africa/Accra') return 'GH₵';
      if (tz === 'Africa/Nairobi') return 'KSh ';
      if (tz === 'Africa/Johannesburg') return 'R';
      if (tz === 'Europe/London') return '£';
      if (tz === 'Asia/Tokyo') return '¥';
      if (tz === 'Asia/Kolkata') return '₹';
      if (tz.startsWith('Australia/')) return 'A$';
      if (['America/Toronto', 'America/Vancouver', 'America/Edmonton'].includes(tz)) return 'CA$';
      if (['Europe/Paris', 'Europe/Berlin', 'Europe/Madrid', 'Europe/Rome', 'Europe/Amsterdam', 'Europe/Dublin'].includes(tz)) return '€';
    } catch {}
    return '$';
  }

  function copyText(text, label = 'Copied to clipboard') {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(label)).catch(() => fallbackCopy(text, label));
    } else {
      fallbackCopy(text, label);
    }
  }

  function fallbackCopy(text, label) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(label);
    } catch {
      showToast('Could not copy automatically');
    }
    document.body.removeChild(ta);
  }

  // ---------- Reference Data ----------
  const REFLECTION_PROMPTS = [
    'What is one small win that would make today feel genuinely worthwhile?',
    'What is taking up unnecessary space in your mind right now?',
    'Who could use a kind message or check-in from you today?',
    'What worked well yesterday that you want to repeat?',
    'If you could only finish one thing before resting, which one matters most?',
    'What are you quietly grateful for right at this moment?',
    'What can you simplify or postpone so today feels lighter?',
    'What gave you energy recently, and how can you protect more of it?',
    'What is something you have been avoiding that takes less than ten minutes?',
    'What would being patient with yourself look like today?'
  ];

  const CITIES = [
    { id: 'Lagos', label: 'Lagos', tz: 'Africa/Lagos' },
    { id: 'London', label: 'London', tz: 'Europe/London' },
    { id: 'New York', label: 'New York', tz: 'America/New_York' },
    { id: 'San Francisco', label: 'San Francisco', tz: 'America/Los_Angeles' },
    { id: 'Toronto', label: 'Toronto', tz: 'America/Toronto' },
    { id: 'Paris', label: 'Paris', tz: 'Europe/Paris' },
    { id: 'Berlin', label: 'Berlin', tz: 'Europe/Berlin' },
    { id: 'Cairo', label: 'Cairo', tz: 'Africa/Cairo' },
    { id: 'Nairobi', label: 'Nairobi', tz: 'Africa/Nairobi' },
    { id: 'Johannesburg', label: 'Johannesburg', tz: 'Africa/Johannesburg' },
    { id: 'Accra', label: 'Accra', tz: 'Africa/Accra' },
    { id: 'Dubai', label: 'Dubai', tz: 'Asia/Dubai' },
    { id: 'Mumbai', label: 'Mumbai', tz: 'Asia/Kolkata' },
    { id: 'Singapore', label: 'Singapore', tz: 'Asia/Singapore' },
    { id: 'Tokyo', label: 'Tokyo', tz: 'Asia/Tokyo' },
    { id: 'Sydney', label: 'Sydney', tz: 'Australia/Sydney' },
    { id: 'São Paulo', label: 'São Paulo', tz: 'America/Sao_Paulo' },
    { id: 'Chicago', label: 'Chicago', tz: 'America/Chicago' }
  ];

  const CATEGORY_COLORS = {
    Health: 'var(--success)',
    Mind: 'var(--primary)',
    Growth: '#4B82B8',
    Connection: 'var(--warning)',
    Home: 'var(--muted-foreground)'
  };

  const UNIT_DEFS = {
    length: {
      label: 'Length',
      units: {
        m: { name: 'Meters (m)', factor: 1 },
        km: { name: 'Kilometers (km)', factor: 1000 },
        cm: { name: 'Centimeters (cm)', factor: 0.01 },
        mm: { name: 'Millimeters (mm)', factor: 0.001 },
        mi: { name: 'Miles (mi)', factor: 1609.344 },
        yd: { name: 'Yards (yd)', factor: 0.9144 },
        ft: { name: 'Feet (ft)', factor: 0.3048 },
        in: { name: 'Inches (in)', factor: 0.0254 }
      },
      defaults: ['km', 'mi'],
      refs: [[1, 'km', 'mi'], [5, 'km', 'mi'], [1, 'm', 'ft'], [1, 'mi', 'km'], [10, 'cm', 'in'], [6, 'ft', 'cm']]
    },
    weight: {
      label: 'Weight',
      units: {
        kg: { name: 'Kilograms (kg)', factor: 1 },
        g: { name: 'Grams (g)', factor: 0.001 },
        mg: { name: 'Milligrams (mg)', factor: 1e-6 },
        lb: { name: 'Pounds (lb)', factor: 0.45359237 },
        oz: { name: 'Ounces (oz)', factor: 0.028349523125 },
        st: { name: 'Stone (st)', factor: 6.35029318 }
      },
      defaults: ['kg', 'lb'],
      refs: [[1, 'kg', 'lb'], [70, 'kg', 'lb'], [1, 'lb', 'g'], [100, 'g', 'oz'], [1, 'oz', 'g'], [1, 'st', 'kg']]
    },
    temp: {
      label: 'Temp',
      units: {
        c: { name: 'Celsius (°C)' },
        f: { name: 'Fahrenheit (°F)' },
        k: { name: 'Kelvin (K)' }
      },
      defaults: ['c', 'f'],
      refs: [[0, 'c', 'f'], [20, 'c', 'f'], [37, 'c', 'f'], [100, 'c', 'f'], [72, 'f', 'c'], [30, 'c', 'f']]
    },
    volume: {
      label: 'Volume',
      units: {
        l: { name: 'Liters (L)', factor: 1 },
        ml: { name: 'Milliliters (mL)', factor: 0.001 },
        cup: { name: 'US Cups', factor: 0.2365882365 },
        tbsp: { name: 'Tablespoons (tbsp)', factor: 0.0147867648 },
        tsp: { name: 'Teaspoons (tsp)', factor: 0.0049289216 },
        floz: { name: 'US Fluid oz', factor: 0.0295735296 },
        gal: { name: 'US Gallons', factor: 3.785411784 }
      },
      defaults: ['l', 'gal'],
      refs: [[1, 'l', 'cup'], [1, 'cup', 'ml'], [1, 'gal', 'l'], [1, 'tbsp', 'ml'], [500, 'ml', 'cup'], [1, 'l', 'floz']]
    },
    speed: {
      label: 'Speed',
      units: {
        kmh: { name: 'km/h', factor: 1 / 3.6 },
        mph: { name: 'mph', factor: 0.44704 },
        ms: { name: 'm/s', factor: 1 },
        kn: { name: 'Knots', factor: 0.514444 }
      },
      defaults: ['kmh', 'mph'],
      refs: [[60, 'kmh', 'mph'], [100, 'kmh', 'mph'], [55, 'mph', 'kmh'], [1, 'ms', 'kmh'], [10, 'kn', 'kmh'], [120, 'kmh', 'mph']]
    },
    data: {
      label: 'Data',
      units: {
        b: { name: 'Bytes (B)', factor: 1 },
        kb: { name: 'Kilobytes (KB)', factor: 1e3 },
        mb: { name: 'Megabytes (MB)', factor: 1e6 },
        gb: { name: 'Gigabytes (GB)', factor: 1e9 },
        tb: { name: 'Terabytes (TB)', factor: 1e12 },
        gib: { name: 'Gibibytes (GiB)', factor: 1024 ** 3 }
      },
      defaults: ['gb', 'mb'],
      refs: [[1, 'gb', 'mb'], [1, 'tb', 'gb'], [1, 'gb', 'gib'], [500, 'mb', 'gb'], [100, 'gb', 'gib'], [1, 'mb', 'kb']]
    },
    area: {
      label: 'Area',
      units: {
        sqm: { name: 'Square meters (m²)', factor: 1 },
        sqkm: { name: 'Square km (km²)', factor: 1e6 },
        sqft: { name: 'Square feet (ft²)', factor: 0.09290304 },
        acre: { name: 'Acres', factor: 4046.8564224 },
        ha: { name: 'Hectares (ha)', factor: 10000 }
      },
      defaults: ['sqm', 'sqft'],
      refs: [[1, 'sqm', 'sqft'], [1, 'ha', 'acre'], [1, 'acre', 'sqm'], [100, 'sqm', 'sqft'], [1, 'sqkm', 'ha'], [1000, 'sqft', 'sqm']]
    }
  };

  const BREATH_PATTERNS = {
    calm: {
      desc: 'Longer exhales gently signal your nervous system to slow down.',
      steps: [
        { cue: 'Inhale', secs: 4, scale: 1.0, inner: 1.0 },
        { cue: 'Hold', secs: 4, scale: 1.0, inner: 0.96 },
        { cue: 'Exhale', secs: 6, scale: 0.58, inner: 0.78 }
      ]
    },
    box: {
      desc: 'Equal four-count rhythm used to steady attention under pressure.',
      steps: [
        { cue: 'Inhale', secs: 4, scale: 1.0, inner: 1.0 },
        { cue: 'Hold', secs: 4, scale: 1.0, inner: 0.96 },
        { cue: 'Exhale', secs: 4, scale: 0.58, inner: 0.8 },
        { cue: 'Rest', secs: 4, scale: 0.58, inner: 0.78 }
      ]
    },
    sleep: {
      desc: 'A slow, restorative cadence to help release tension before rest.',
      steps: [
        { cue: 'Inhale', secs: 4, scale: 1.0, inner: 1.0 },
        { cue: 'Hold', secs: 7, scale: 1.0, inner: 0.95 },
        { cue: 'Exhale', secs: 8, scale: 0.56, inner: 0.75 }
      ]
    },
    quick: {
      desc: 'A brisk one-minute centering rhythm between meetings or tasks.',
      steps: [
        { cue: 'Inhale', secs: 3, scale: 0.98, inner: 0.98 },
        { cue: 'Hold', secs: 3, scale: 0.98, inner: 0.94 },
        { cue: 'Exhale', secs: 3, scale: 0.6, inner: 0.8 }
      ]
    }
  };

  // ---------- State ----------
  function defaultState() {
    return {
      activeTab: 'today',
      activeTool: 'split',
      settings: {
        name: '',
        theme: 'system',
        currency: detectDefaultCurrency(),
        dayStart: 7,
        dayEnd: 23,
        chimeEnabled: true
      },
      tasks: [
        { id: uid(), text: 'Pick the 1–3 things that truly matter today', done: false, starred: true, createdAt: Date.now() },
        { id: uid(), text: 'Take a short walk or stretch away from screens', done: false, starred: false, createdAt: Date.now() + 1 }
      ],
      reflections: {},
      promptOffset: 0,
      scratchpad: '',
      focusLogs: [],
      habits: [
        { id: uid(), name: 'Drink water', category: 'Health', logs: {} },
        { id: uid(), name: 'Move for 20 minutes', category: 'Health', logs: {} },
        { id: uid(), name: 'Read or learn something new', category: 'Growth', logs: {} },
        { id: uid(), name: '5 quiet minutes offline', category: 'Mind', logs: {} },
        { id: uid(), name: 'Message someone I appreciate', category: 'Connection', logs: {} }
      ],
      tzCities: ['London', 'New York', 'Tokyo'],
      lastSavedDate: localDateKey()
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      return {
        ...base,
        ...parsed,
        settings: { ...base.settings, ...(parsed.settings || {}) },
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : base.tasks,
        habits: Array.isArray(parsed.habits) ? parsed.habits : base.habits,
        focusLogs: Array.isArray(parsed.focusLogs) ? parsed.focusLogs : [],
        tzCities: Array.isArray(parsed.tzCities) ? parsed.tzCities : base.tzCities,
        reflections: parsed.reflections && typeof parsed.reflections === 'object' ? parsed.reflections : {}
      };
    } catch {
      return defaultState();
    }
  }

  let state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }

  // ---------- Theme ----------
  const themeBtn = document.getElementById('theme-toggle-btn');
  const themeIcon = document.getElementById('theme-icon');
  const metaTheme = document.getElementById('meta-theme-color');
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  function isEffectiveDark() {
    if (state.settings.theme === 'dark') return true;
    if (state.settings.theme === 'light') return false;
    return darkQuery.matches;
  }

  function applyTheme() {
    const pref = state.settings.theme || 'system';
    if (pref === 'system') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', pref);
    }
    const dark = isEffectiveDark();
    metaTheme.setAttribute('content', dark ? '#121210' : '#2F5D50');
    themeBtn.title = `Theme: ${pref.charAt(0).toUpperCase() + pref.slice(1)}`;
    themeBtn.setAttribute('aria-label', `Switch color theme (currently ${pref})`);

    if (pref === 'dark') {
      themeIcon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />';
    } else if (pref === 'light') {
      themeIcon.innerHTML = '<circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />';
    } else {
      themeIcon.innerHTML = '<circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none" />';
    }
  }

  themeBtn.addEventListener('click', () => {
    const order = ['system', 'light', 'dark'];
    const idx = order.indexOf(state.settings.theme || 'system');
    state.settings.theme = order[(idx + 1) % order.length];
    saveState();
    applyTheme();
    showToast(`Theme: ${state.settings.theme}`);
  });
  darkQuery.addEventListener('change', applyTheme);

  // ---------- Toast ----------
  let toastTimer = null;
  const toastEl = document.getElementById('toast');
  const toastMsgEl = document.getElementById('toast-message');
  const toastActionEl = document.getElementById('toast-action');

  function showToast(msg, actionLabel, onAction) {
    clearTimeout(toastTimer);
    toastMsgEl.textContent = msg;
    if (actionLabel && typeof onAction === 'function') {
      toastActionEl.textContent = actionLabel;
      toastActionEl.classList.remove('hidden');
      toastActionEl.onclick = () => {
        onAction();
        hideToast();
      };
    } else {
      toastActionEl.classList.add('hidden');
      toastActionEl.onclick = null;
    }
    toastEl.classList.add('show');
    toastTimer = setTimeout(hideToast, actionLabel ? 5500 : 2500);
  }

  function hideToast() {
    toastEl.classList.remove('show');
  }

  // ---------- Navigation ----------
  function switchTab(tabId) {
    if (!['today', 'focus', 'toolkit', 'habits'].includes(tabId)) return;
    state.activeTab = tabId;
    saveState();

    document.querySelectorAll('.nav-tab[data-tab]').forEach(btn => {
      btn.setAttribute('aria-selected', String(btn.dataset.tab === tabId));
    });

    document.querySelectorAll('.view-panel').forEach(panel => {
      const match = panel.id === `view-${tabId}`;
      panel.classList.toggle('hidden', !match);
      if (match) {
        panel.classList.remove('panel-in');
        void panel.offsetWidth;
        panel.classList.add('panel-in');
      }
    });

    if (tabId === 'habits') renderHabits();
    if (tabId === 'today') updateSnapshots();
    if (tabId === 'toolkit' && state.activeTool === 'time') renderWorldClocks();
  }

  document.querySelectorAll('.nav-tab[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.getElementById('brand-btn').addEventListener('click', () => switchTab('today'));
  document.getElementById('snap-focus-btn').addEventListener('click', () => switchTab('focus'));
  document.getElementById('snap-habits-btn').addEventListener('click', () => switchTab('habits'));

  // ---------- Clock & Greeting ----------
  function updateClockAndGreeting() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    document.getElementById('header-clock').textContent = `${hh}:${mm}`;

    const hr = now.getHours();
    let greet = 'Good evening';
    if (hr < 12) greet = 'Good morning';
    else if (hr < 17) greet = 'Good afternoon';
    const nm = (state.settings.name || '').trim();
    document.getElementById('greeting-text').textContent = nm ? `${greet}, ${nm}` : greet;

    document.getElementById('date-subtitle').textContent = now.toLocaleDateString(undefined, {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
    });

    const startH = Number(state.settings.dayStart);
    const endH = Number(state.settings.dayEnd);
    const validEnd = endH > startH ? endH : 23;
    const startMin = startH * 60;
    const endMin = validEnd * 60;
    const currMin = now.getHours() * 60 + now.getMinutes();
    const span = Math.max(60, endMin - startMin);
    const elapsed = Math.min(span, Math.max(0, currMin - startMin));
    const pctElapsed = Math.round((elapsed / span) * 100);
    const pctLeft = Math.max(0, 100 - pctElapsed);
    const minsLeft = Math.max(0, endMin - currMin);

    document.getElementById('day-left-label').textContent = `${pctLeft}%`;
    document.getElementById('day-progress-fill').style.width = `${pctElapsed}%`;
    document.getElementById('day-progress-bar-wrap').setAttribute('aria-valuenow', String(pctElapsed));
    document.getElementById('day-start-label').textContent = `${String(startH).padStart(2, '0')}:00`;
    document.getElementById('day-end-label').textContent = `${String(validEnd).padStart(2, '0')}:00`;
    document.getElementById('day-remaining-hours').textContent = minsLeft === 0 ? 'Day winding down' : `${Math.floor(minsLeft / 60)}h ${minsLeft % 60}m left`;
  }

  // ---------- Tasks ----------
  const taskListEl = document.getElementById('task-list');
  const taskCounterEl = document.getElementById('task-counter');
  const clearDoneBtn = document.getElementById('clear-done-btn');

  function renderTasks() {
    const sorted = [...state.tasks].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      if (a.starred !== b.starred) return a.starred ? -1 : 1;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });

    const doneCount = state.tasks.filter(t => t.done).length;
    taskCounterEl.textContent = `${doneCount}/${state.tasks.length}`;
    clearDoneBtn.classList.toggle('hidden', doneCount === 0);

    if (sorted.length === 0) {
      taskListEl.innerHTML = '<li class="empty-state">A clean slate. Add one small priority to start.</li>';
      return;
    }

    taskListEl.innerHTML = sorted.map(t => `
      <li class="task-item ${t.starred && !t.done ? 'starred' : ''}" data-id="${escapeHtml(t.id)}">
        <button type="button" class="task-toggle check-btn ${t.done ? 'done' : ''}" aria-label="${t.done ? 'Mark incomplete' : 'Mark complete'}">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </button>
        <span class="task-text ${t.done ? 'done' : ''}" title="Click to edit">${escapeHtml(t.text)}</span>
        <div class="task-actions">
          <button type="button" class="icon-btn-ghost task-focus" title="Focus on this task" aria-label="Focus on this task">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
          </button>
          <button type="button" class="icon-btn-ghost task-star ${t.starred ? 'star-active' : ''}" title="${t.starred ? 'Unstar priority' : 'Star as top priority'}" aria-label="${t.starred ? 'Unstar' : 'Star priority'}">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="${t.starred ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </button>
          <button type="button" class="icon-btn-ghost task-del" title="Delete task" aria-label="Delete task">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </li>
    `).join('');
  }

  document.getElementById('add-task-form').addEventListener('submit', e => {
    e.preventDefault();
    const input = document.getElementById('new-task-input');
    const text = input.value.trim();
    if (!text) return;
    state.tasks.push({ id: uid(), text, done: false, starred: false, createdAt: Date.now() });
    input.value = '';
    saveState();
    renderTasks();
  });

  taskListEl.addEventListener('click', e => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    const id = li.dataset.id;
    const task = state.tasks.find(t => t.id === id);
    if (!task) return;

    if (e.target.closest('.task-toggle')) {
      task.done = !task.done;
      saveState();
      renderTasks();
    } else if (e.target.closest('.task-star')) {
      const activeStars = state.tasks.filter(t => t.starred && !t.done).length;
      if (!task.starred && !task.done && activeStars >= 3) {
        showToast('Try keeping top priorities to 3 for real focus');
      }
      task.starred = !task.starred;
      saveState();
      renderTasks();
    } else if (e.target.closest('.task-del')) {
      const backup = [...state.tasks];
      state.tasks = state.tasks.filter(t => t.id !== id);
      saveState();
      renderTasks();
      showToast('Task removed', 'Undo', () => {
        state.tasks = backup;
        saveState();
        renderTasks();
      });
    } else if (e.target.closest('.task-focus')) {
      document.getElementById('focus-intention-input').value = task.text;
      switchTab('focus');
      setFocusMode('timer');
      showToast('Linked to Focus timer');
    } else if (e.target.closest('.task-text')) {
      const span = e.target.closest('.task-text');
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.value = task.text;
      inp.maxLength = 140;
      inp.className = 'input input-sm';
      inp.style.flex = '1';
      span.replaceWith(inp);
      inp.focus();
      inp.select();
      const commit = () => {
        const v = inp.value.trim();
        if (v) task.text = v;
        saveState();
        renderTasks();
      };
      inp.addEventListener('blur', commit);
      inp.addEventListener('keydown', ev => {
        if (ev.key === 'Enter') { ev.preventDefault(); inp.blur(); }
        if (ev.key === 'Escape') renderTasks();
      });
    }
  });

  clearDoneBtn.addEventListener('click', () => {
    const backup = [...state.tasks];
    const removed = backup.filter(t => t.done).length;
    state.tasks = state.tasks.filter(t => !t.done);
    saveState();
    renderTasks();
    showToast(`Cleared ${removed} completed task${removed === 1 ? '' : 's'}`, 'Undo', () => {
      state.tasks = backup;
      saveState();
      renderTasks();
    });
  });

  // ---------- Reflection ----------
  const reflectionInput = document.getElementById('reflection-input');
  const reflectionStatus = document.getElementById('reflection-status');

  function currentPrompt() {
    const d = new Date();
    const dayIndex = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    return REFLECTION_PROMPTS[(dayIndex + (state.promptOffset || 0)) % REFLECTION_PROMPTS.length];
  }

  function renderReflection() {
    document.getElementById('reflection-prompt').textContent = currentPrompt();
    reflectionInput.value = state.reflections[localDateKey()] || '';
    reflectionStatus.textContent = reflectionInput.value ? 'Saved locally' : 'Ready';
  }

  let reflDebounce = null;
  reflectionInput.addEventListener('input', () => {
    reflectionStatus.textContent = 'Saving…';
    clearTimeout(reflDebounce);
    reflDebounce = setTimeout(() => {
      state.reflections[localDateKey()] = reflectionInput.value;
      saveState();
      reflectionStatus.textContent = 'Saved locally';
    }, 250);
  });

  document.getElementById('shuffle-prompt-btn').addEventListener('click', () => {
    state.promptOffset = ((state.promptOffset || 0) + 1) % REFLECTION_PROMPTS.length;
    saveState();
    document.getElementById('reflection-prompt').textContent = currentPrompt();
  });

  // ---------- Scratchpad ----------
  const scratchpadEl = document.getElementById('scratchpad-input');
  const noteStatsEl = document.getElementById('note-stats');

  function updateNoteStats() {
    const val = scratchpadEl.value;
    const words = val.trim() ? val.trim().split(/\s+/).length : 0;
    noteStatsEl.textContent = `${words} word${words === 1 ? '' : 's'} · ${val.length} char${val.length === 1 ? '' : 's'}`;
  }

  let noteDebounce = null;
  scratchpadEl.addEventListener('input', () => {
    updateNoteStats();
    clearTimeout(noteDebounce);
    noteDebounce = setTimeout(() => {
      state.scratchpad = scratchpadEl.value;
      saveState();
    }, 200);
  });

  document.getElementById('note-copy-btn').addEventListener('click', () => {
    if (!scratchpadEl.value.trim()) return showToast('Nothing to copy yet');
    copyText(scratchpadEl.value, 'Notes copied');
  });

  document.getElementById('note-download-btn').addEventListener('click', () => {
    if (!scratchpadEl.value.trim()) return showToast('Nothing to download yet');
    const blob = new Blob([scratchpadEl.value], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daybreak-notes-${localDateKey()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded .txt file');
  });

  document.getElementById('note-to-task-btn').addEventListener('click', () => {
    const s = scratchpadEl.selectionStart;
    const en = scratchpadEl.selectionEnd;
    const snippet = en > s
      ? scratchpadEl.value.slice(s, en).trim()
      : (scratchpadEl.value.split('\n').find(l => l.trim()) || '').trim();
    if (!snippet) return showToast('Write or select a line first');
    state.tasks.push({ id: uid(), text: snippet.slice(0, 140), done: false, starred: false, createdAt: Date.now() });
    saveState();
    renderTasks();
    showToast('Added to Priorities');
  });

  document.getElementById('note-clear-btn').addEventListener('click', () => {
    if (!scratchpadEl.value) return;
    const prev = scratchpadEl.value;
    scratchpadEl.value = '';
    state.scratchpad = '';
    saveState();
    updateNoteStats();
    showToast('Notes cleared', 'Undo', () => {
      scratchpadEl.value = prev;
      state.scratchpad = prev;
      saveState();
      updateNoteStats();
    });
  });

  // ---------- Snapshots ----------
  function updateSnapshots() {
    const today = localDateKey();
    const logs = state.focusLogs.filter(l => l.date === today);
    const totalMins = logs.reduce((s, l) => s + (Number(l.minutes) || 0), 0);
    document.getElementById('snap-focus-mins').textContent = String(totalMins);
    document.getElementById('snap-focus-sessions').textContent = `${logs.length} session${logs.length === 1 ? '' : 's'}`;

    const doneHabits = state.habits.filter(h => h.logs && h.logs[today]).length;
    const totalHabits = state.habits.length;
    const pct = totalHabits ? Math.round((doneHabits / totalHabits) * 100) : 0;
    document.getElementById('snap-habits-done').textContent = `${doneHabits}/${totalHabits}`;
    document.getElementById('snap-habits-pct').textContent = doneHabits === totalHabits && totalHabits > 0 ? 'All checked in!' : `${pct}% complete`;
  }

  // ---------- Audio (Chime + Ambient Soundscapes) ----------
  let audioCtx = null;
  const activeSounds = {};
  const soundConfig = [
    { id: 'rain', label: 'Soft rain', volume: 0.35 },
    { id: 'brown', label: 'Warm noise', volume: 0.4 },
    { id: 'ocean', label: 'Ocean surf', volume: 0.35 }
  ];

  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function playChime() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.11);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.09, now + idx * 0.11 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 1.8);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 1.85);
    });
  }

  function createNoiseBuffer(ctx, type) {
    const length = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    if (type === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.06;
        b6 = w * 0.115926;
      }
    } else {
      let last = 0;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        data[i] = ((last + 0.02 * w) / 1.02);
        last = data[i];
        data[i] *= 2.8;
      }
    }
    return buffer;
  }

  function toggleSound(id) {
    if (activeSounds[id]) {
      try {
        activeSounds[id].source.stop();
        if (activeSounds[id].lfo) activeSounds[id].lfo.stop();
      } catch {}
      delete activeSounds[id];
      renderSoundscapes();
      return;
    }
    const ctx = ensureAudio();
    if (!ctx) return showToast('Audio unavailable in this browser');
    const cfg = soundConfig.find(s => s.id === id);
    if (!cfg) return;

    const src = ctx.createBufferSource();
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = cfg.volume * 0.35;

    if (id === 'rain') {
      src.buffer = createNoiseBuffer(ctx, 'pink');
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1200;
      filter.Q.value = 0.45;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      activeSounds[id] = { source: src, gain };
    } else if (id === 'brown') {
      src.buffer = createNoiseBuffer(ctx, 'brown');
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      activeSounds[id] = { source: src, gain };
    } else {
      src.buffer = createNoiseBuffer(ctx, 'pink');
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.12;
      lfoGain.gain.value = 190;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      lfo.start();
      activeSounds[id] = { source: src, gain, lfo };
    }
    renderSoundscapes();
  }

  function renderSoundscapes() {
    document.getElementById('soundscape-list').innerHTML = soundConfig.map(s => {
      const on = !!activeSounds[s.id];
      return `
        <div class="sound-row">
          <button type="button" data-sound="${s.id}" class="sound-btn ${on ? 'active' : ''}">
            <div class="sound-name">${s.label}</div>
            <div class="sound-state">${on ? 'Playing' : 'Off'}</div>
          </button>
          <input type="range" min="0" max="1" step="0.02" value="${s.volume}" data-sound-vol="${s.id}" class="clean-range" aria-label="${s.label} volume" />
        </div>
      `;
    }).join('');
  }

  document.getElementById('soundscape-list').addEventListener('click', e => {
    const btn = e.target.closest('.sound-btn');
    if (btn) toggleSound(btn.dataset.sound);
  });
  document.getElementById('soundscape-list').addEventListener('input', e => {
    const rng = e.target.closest('input[data-sound-vol]');
    if (!rng) return;
    const id = rng.dataset.soundVol;
    const val = Number(rng.value);
    const cfg = soundConfig.find(s => s.id === id);
    if (cfg) cfg.volume = val;
    if (activeSounds[id] && audioCtx) {
      activeSounds[id].gain.gain.setTargetAtTime(val * 0.35, audioCtx.currentTime, 0.05);
    }
  });
  document.getElementById('test-chime-btn').addEventListener('click', () => {
    playChime();
    showToast('Gentle chime played');
  });

  const chimeToggle = document.getElementById('chime-enabled-toggle');
  chimeToggle.addEventListener('change', () => {
    state.settings.chimeEnabled = chimeToggle.checked;
    saveState();
  });

  // ---------- Focus Mode & Timer ----------
  function setFocusMode(mode) {
    const isTimer = mode === 'timer';
    document.getElementById('focus-timer-panel').classList.toggle('hidden', !isTimer);
    document.getElementById('focus-breathe-panel').classList.toggle('hidden', isTimer);
    document.getElementById('mode-timer-btn').setAttribute('aria-selected', String(isTimer));
    document.getElementById('mode-breathe-btn').setAttribute('aria-selected', String(!isTimer));
    if (isTimer) stopBreathing();
  }
  document.getElementById('mode-timer-btn').addEventListener('click', () => setFocusMode('timer'));
  document.getElementById('mode-breathe-btn').addEventListener('click', () => setFocusMode('breathe'));

  const RING_CIRC = 2 * Math.PI * 96;
  const PRESETS = {
    focus: { mins: 25, label: 'Focus session' },
    deep: { mins: 50, label: 'Deep focus' },
    short: { mins: 5, label: 'Short break' },
    long: { mins: 15, label: 'Long rest' },
    stopwatch: { mins: 0, label: 'Stopwatch' },
    custom: { mins: 30, label: 'Custom timer' }
  };

  let timerPreset = 'focus';
  let timerTotalSec = 25 * 60;
  let timerSec = 25 * 60;
  let timerRunning = false;
  let timerInterval = null;
  let lastTickMs = 0;

  const timerDisplayEl = document.getElementById('timer-display');
  const timerRingEl = document.getElementById('timer-ring');
  const timerToggleBtn = document.getElementById('timer-toggle-btn');
  const timerPhaseEl = document.getElementById('timer-phase-label');
  const timerEtaEl = document.getElementById('timer-finish-eta');

  function formatTimer(sec) {
    const s = Math.max(0, Math.round(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function updatePresetButtons() {
    document.querySelectorAll('.timer-preset').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.preset === timerPreset);
    });
    document.getElementById('custom-minutes-row').classList.toggle('hidden', timerPreset !== 'custom');
    document.getElementById('timer-plus5-btn').classList.toggle('hidden', timerPreset === 'stopwatch');
  }

  function renderTimer() {
    timerDisplayEl.textContent = formatTimer(timerSec);
    timerPhaseEl.textContent = PRESETS[timerPreset].label;
    timerToggleBtn.textContent = timerRunning ? 'Pause' : 'Start';

    if (timerPreset === 'stopwatch') {
      timerRingEl.setAttribute('stroke-dashoffset', String(RING_CIRC * (1 - ((timerSec % 60) / 60))));
      timerEtaEl.textContent = timerRunning ? 'Counting up…' : 'Open-ended session';
    } else {
      const frac = timerTotalSec > 0 ? Math.max(0, Math.min(1, timerSec / timerTotalSec)) : 0;
      timerRingEl.setAttribute('stroke-dashoffset', String(RING_CIRC * (1 - frac)));
      if (timerRunning && timerSec > 0) {
        const end = new Date(Date.now() + timerSec * 1000);
        timerEtaEl.textContent = `Ends at ${end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      } else if (timerSec === 0) {
        timerEtaEl.textContent = 'Session complete';
      } else {
        timerEtaEl.textContent = 'Press Start or Space';
      }
    }
    document.title = timerRunning ? `${formatTimer(timerSec)} · Daybreak` : 'Daybreak — Calm Everyday Utility';
  }

  function logFocusSession(minutes) {
    const cleanMins = Math.max(1, Math.round(minutes));
    const intention = document.getElementById('focus-intention-input').value.trim() || PRESETS[timerPreset].label;
    const now = new Date();
    state.focusLogs.unshift({
      id: uid(),
      date: localDateKey(now),
      time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      minutes: cleanMins,
      label: intention
    });
    saveState();
    renderSessionLogs();
    updateSnapshots();
  }

  function stopTimer() {
    timerRunning = false;
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
    renderTimer();
  }

  function startTimer() {
    if (timerRunning) return;
    if (timerPreset !== 'stopwatch' && timerSec <= 0) timerSec = timerTotalSec;
    timerRunning = true;
    lastTickMs = Date.now();
    timerInterval = setInterval(() => {
      const now = Date.now();
      const dt = (now - lastTickMs) / 1000;
      lastTickMs = now;
      if (timerPreset === 'stopwatch') {
        timerSec += dt;
      } else {
        timerSec -= dt;
        if (timerSec <= 0) {
          timerSec = 0;
          stopTimer();
          if (state.settings.chimeEnabled) playChime();
          if (['focus', 'deep', 'custom'].includes(timerPreset)) {
            logFocusSession(timerTotalSec / 60);
            showToast('Focus session logged — well done');
          } else {
            showToast('Break complete — ready when you are');
          }
          return;
        }
      }
      renderTimer();
    }, 250);
    renderTimer();
  }

  function selectPreset(key) {
    stopTimer();
    timerPreset = key;
    if (key === 'custom') {
      PRESETS.custom.mins = Math.max(1, Math.min(180, Number(document.getElementById('custom-minutes-input').value) || 30));
    }
    timerTotalSec = PRESETS[key].mins * 60;
    timerSec = key === 'stopwatch' ? 0 : timerTotalSec;
    updatePresetButtons();
    renderTimer();
  }

  document.querySelectorAll('.timer-preset').forEach(btn => btn.addEventListener('click', () => selectPreset(btn.dataset.preset)));
  document.getElementById('apply-custom-btn').addEventListener('click', () => selectPreset('custom'));
  timerToggleBtn.addEventListener('click', () => (timerRunning ? stopTimer() : startTimer()));
  document.getElementById('timer-reset-btn').addEventListener('click', () => selectPreset(timerPreset));
  document.getElementById('timer-plus5-btn').addEventListener('click', () => {
    if (timerPreset === 'stopwatch') return;
    timerSec += 300;
    timerTotalSec += 300;
    renderTimer();
  });
  document.getElementById('timer-complete-btn').addEventListener('click', () => {
    const elapsedSec = timerPreset === 'stopwatch' ? timerSec : (timerTotalSec - timerSec);
    if (elapsedSec < 30) return showToast('Run for at least 30 seconds before logging');
    stopTimer();
    logFocusSession(elapsedSec / 60);
    if (state.settings.chimeEnabled) playChime();
    showToast(`Logged ${Math.max(1, Math.round(elapsedSec / 60))} min session`);
    selectPreset(timerPreset);
  });

  function renderSessionLogs() {
    const today = localDateKey();
    const logs = state.focusLogs.filter(l => l.date === today);
    const total = logs.reduce((s, l) => s + (Number(l.minutes) || 0), 0);
    document.getElementById('focus-total-badge').textContent = `${total} min`;
    const ul = document.getElementById('session-log-list');
    if (logs.length === 0) {
      ul.innerHTML = '<li class="muted-xs" style="text-align: center; padding: 12px 0;">No sessions logged yet today.</li>';
      return;
    }
    ul.innerHTML = logs.slice(0, 8).map(l => `
      <li class="session-item">
        <span class="truncate">${escapeHtml(l.label)}</span>
        <span class="mono muted-xs" style="flex-shrink: 0;">${l.minutes}m · ${escapeHtml(l.time)}</span>
      </li>
    `).join('');
  }

  // ---------- Breathe Mode ----------
  let breathKey = 'calm';
  let breathRunning = false;
  let breathTimeout = null;
  let breathCountInt = null;
  let breathStepIdx = 0;
  let breathCycles = 0;

  const breathOuter = document.getElementById('breath-outer-orb');
  const breathInner = document.getElementById('breath-inner-orb');
  const breathCue = document.getElementById('breath-cue');
  const breathCount = document.getElementById('breath-count');
  const breathToggleBtn = document.getElementById('breath-toggle-btn');

  function updateBreathButtons() {
    document.querySelectorAll('.breath-pattern-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.breath === breathKey);
    });
    document.getElementById('breath-desc').textContent = BREATH_PATTERNS[breathKey].desc;
  }

  function stopBreathing() {
    breathRunning = false;
    clearTimeout(breathTimeout);
    clearInterval(breathCountInt);
    breathToggleBtn.textContent = 'Begin';
    breathCue.textContent = 'Ready';
    breathCount.textContent = '—';
    breathOuter.style.transitionDuration = '500ms';
    breathInner.style.transitionDuration = '500ms';
    breathOuter.style.transform = 'scale(0.62)';
    breathInner.style.transform = 'scale(0.85)';
  }

  function runBreathStep() {
    if (!breathRunning) return;
    const steps = BREATH_PATTERNS[breathKey].steps;
    const step = steps[breathStepIdx];
    breathCue.textContent = step.cue;
    let left = step.secs;
    breathCount.textContent = String(left);

    breathOuter.style.transitionDuration = `${step.secs * 1000}ms`;
    breathInner.style.transitionDuration = `${step.secs * 1000}ms`;
    breathOuter.style.transform = `scale(${step.scale})`;
    breathInner.style.transform = `scale(${step.inner})`;

    clearInterval(breathCountInt);
    breathCountInt = setInterval(() => {
      left -= 1;
      if (left > 0) breathCount.textContent = String(left);
    }, 1000);

    breathTimeout = setTimeout(() => {
      breathStepIdx += 1;
      if (breathStepIdx >= steps.length) {
        breathStepIdx = 0;
        breathCycles += 1;
        document.getElementById('breath-cycles').textContent = `${breathCycles} cycle${breathCycles === 1 ? '' : 's'}`;
      }
      runBreathStep();
    }, step.secs * 1000);
  }

  breathToggleBtn.addEventListener('click', () => {
    if (breathRunning) stopBreathing();
    else {
      breathRunning = true;
      breathStepIdx = 0;
      breathToggleBtn.textContent = 'Pause';
      runBreathStep();
    }
  });
  document.querySelectorAll('.breath-pattern-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      breathKey = btn.dataset.breath;
      stopBreathing();
      updateBreathButtons();
    });
  });

  // ---------- Toolkit Navigation ----------
  function switchTool(toolId) {
    if (!['split', 'convert', 'time', 'percent'].includes(toolId)) return;
    state.activeTool = toolId;
    saveState();
    document.querySelectorAll('.tool-tab').forEach(btn => btn.setAttribute('aria-selected', String(btn.dataset.tool === toolId)));
    document.querySelectorAll('.tool-panel').forEach(p => p.classList.toggle('hidden', p.id !== `tool-${toolId}`));
    if (toolId === 'time') renderWorldClocks();
  }
  document.querySelectorAll('.tool-tab').forEach(btn => btn.addEventListener('click', () => switchTool(btn.dataset.tool)));

  // ---------- Toolkit 1: Split Bill ----------
  const billAmountEl = document.getElementById('bill-amount');
  const billCurrencyEl = document.getElementById('bill-currency');
  const billTipRangeEl = document.getElementById('bill-tip-range');
  const billPeopleEl = document.getElementById('bill-people');
  const billTaxEl = document.getElementById('bill-tax');
  const billRoundEl = document.getElementById('bill-round-toggle');

  function calcBill() {
    const cur = billCurrencyEl.value;
    document.getElementById('bill-currency-prefix').textContent = cur.trim();
    const subtotal = Math.max(0, Number(billAmountEl.value) || 0);
    const tipPct = Math.max(0, Number(billTipRangeEl.value) || 0);
    const taxPct = Math.max(0, Number(billTaxEl.value) || 0);
    const people = Math.max(1, Math.floor(Number(billPeopleEl.value) || 1));

    const tip = subtotal * (tipPct / 100);
    const tax = subtotal * (taxPct / 100);
    const rawTotal = subtotal + tip + tax;
    const perPerson = billRoundEl.checked ? Math.ceil(rawTotal / people) : rawTotal / people;
    const displayTotal = billRoundEl.checked ? perPerson * people : rawTotal;

    document.getElementById('bill-tip-display').textContent = `${tipPct}%`;
    document.getElementById('split-per-person').textContent = formatMoney(perPerson, cur);
    document.getElementById('split-subtotal-out').textContent = formatMoney(subtotal, cur);
    document.getElementById('split-tip-out').textContent = formatMoney(tip, cur);
    document.getElementById('split-tax-row').classList.toggle('hidden', taxPct === 0);
    document.getElementById('split-tax-out').textContent = formatMoney(tax, cur);
    document.getElementById('split-total-out').textContent = formatMoney(displayTotal, cur);

    document.querySelectorAll('.tip-chip').forEach(ch => ch.classList.toggle('active', Number(ch.dataset.tip) === tipPct));
  }

  [billAmountEl, billTipRangeEl, billPeopleEl, billTaxEl, billRoundEl].forEach(el => {
    el.addEventListener('input', calcBill);
    el.addEventListener('change', calcBill);
  });
  billCurrencyEl.addEventListener('change', () => {
    state.settings.currency = billCurrencyEl.value;
    saveState();
    calcBill();
  });
  document.querySelectorAll('.tip-chip').forEach(ch => ch.addEventListener('click', () => {
    billTipRangeEl.value = ch.dataset.tip;
    calcBill();
  }));
  document.getElementById('people-minus').addEventListener('click', () => {
    billPeopleEl.value = String(Math.max(1, (Number(billPeopleEl.value) || 1) - 1));
    calcBill();
  });
  document.getElementById('people-plus').addEventListener('click', () => {
    billPeopleEl.value = String(Math.min(100, (Number(billPeopleEl.value) || 1) + 1));
    calcBill();
  });
  document.getElementById('copy-split-btn').addEventListener('click', () => {
    const people = Math.max(1, Math.floor(Number(billPeopleEl.value) || 1));
    const tipPct = Number(billTipRangeEl.value) || 0;
    const taxPct = Number(billTaxEl.value) || 0;
    const per = document.getElementById('split-per-person').textContent;
    const sub = document.getElementById('split-subtotal-out').textContent;
    const tot = document.getElementById('split-total-out').textContent;
    copyText(`Bill split (${people} ${people === 1 ? 'person' : 'people'}): ${per} each\nSubtotal ${sub} + ${tipPct}% tip${taxPct > 0 ? ` + ${taxPct}% tax` : ''} = ${tot}`, 'Split summary copied');
  });

  // ---------- Toolkit 2: Unit Converter ----------
  let convCat = 'length';
  const convFromVal = document.getElementById('conv-from-val');
  const convToVal = document.getElementById('conv-to-val');
  const convFromUnit = document.getElementById('conv-from-unit');
  const convToUnit = document.getElementById('conv-to-unit');

  function convertValue(cat, val, fromU, toU) {
    if (!Number.isFinite(val)) return NaN;
    if (cat === 'temp') {
      let c = val;
      if (fromU === 'f') c = (val - 32) * (5 / 9);
      else if (fromU === 'k') c = val - 273.15;
      if (toU === 'c') return c;
      if (toU === 'f') return c * (9 / 5) + 32;
      return c + 273.15;
    }
    const def = UNIT_DEFS[cat].units;
    return (val * def[fromU].factor) / def[toU].factor;
  }

  function renderConvCategories() {
    document.getElementById('conv-categories').innerHTML = Object.entries(UNIT_DEFS).map(([k, v]) => `
      <button type="button" data-cat="${k}" class="btn-chip conv-cat-btn ${k === convCat ? 'active' : ''}">${v.label}</button>
    `).join('');
  }

  function updateConvFormula() {
    const res = convertValue(convCat, 1, convFromUnit.value, convToUnit.value);
    document.getElementById('conv-formula').textContent = `1 ${convFromUnit.value} = ${formatNum(res, 6)} ${convToUnit.value}`;
  }

  function updateConvFromLeft() {
    const v = convFromVal.value === '' ? NaN : Number(convFromVal.value);
    const out = convertValue(convCat, v, convFromUnit.value, convToUnit.value);
    convToVal.value = Number.isFinite(out) ? String(Number(out.toPrecision(8))) : '';
    updateConvFormula();
  }

  function updateConvFromRight() {
    const v = convToVal.value === '' ? NaN : Number(convToVal.value);
    const out = convertValue(convCat, v, convToUnit.value, convFromUnit.value);
    convFromVal.value = Number.isFinite(out) ? String(Number(out.toPrecision(8))) : '';
    updateConvFormula();
  }

  function loadConvCategory(cat) {
    convCat = cat;
    renderConvCategories();
    const def = UNIT_DEFS[cat];
    const opts = Object.entries(def.units).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('');
    convFromUnit.innerHTML = opts;
    convToUnit.innerHTML = opts;
    convFromUnit.value = def.defaults[0];
    convToUnit.value = def.defaults[1];
    updateConvFromLeft();
    document.getElementById('conv-reference-grid').innerHTML = def.refs.map(([num, fromU, toU]) => {
      const r = convertValue(convCat, num, fromU, toU);
      return `<div class="ref-pill"><span class="muted-xs">${num} ${fromU}</span><span style="font-weight: 600;">${formatNum(r, 2)} ${toU}</span></div>`;
    }).join('');
  }

  document.getElementById('conv-categories').addEventListener('click', e => {
    const b = e.target.closest('.conv-cat-btn');
    if (b) loadConvCategory(b.dataset.cat);
  });
  convFromVal.addEventListener('input', updateConvFromLeft);
  convToVal.addEventListener('input', updateConvFromRight);
  convFromUnit.addEventListener('change', updateConvFromLeft);
  convToUnit.addEventListener('change', updateConvFromLeft);
  document.getElementById('conv-swap-btn').addEventListener('click', () => {
    const tmp = convFromUnit.value;
    convFromUnit.value = convToUnit.value;
    convToUnit.value = tmp;
    updateConvFromLeft();
  });
  document.getElementById('conv-copy-btn').addEventListener('click', () => {
    if (!convToVal.value) return;
    copyText(`${convFromVal.value} ${convFromUnit.value} = ${convToVal.value} ${convToUnit.value}`, 'Conversion copied');
  });

  // ---------- Toolkit 3: World Time ----------
  const tzSlider = document.getElementById('tz-slider');
  const tzAddSelect = document.getElementById('tz-add-select');

  function populateCityDropdown() {
    tzAddSelect.innerHTML = CITIES.map(c => `<option value="${c.id}">${c.label} (${c.tz.replace(/_/g, ' ')})</option>`).join('');
  }

  function dayStatusForHour(hr) {
    if (hr >= 9 && hr < 17) return { label: 'Working hours', color: 'var(--success)' };
    if (hr >= 7 && hr < 22) return { label: 'Awake', color: 'var(--warning)' };
    return { label: 'Quiet hours', color: 'var(--muted-foreground)' };
  }

  function formatCityRow(label, tz, targetDate, localDayStr, removableId = null) {
    const timeStr = new Intl.DateTimeFormat(undefined, { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(targetDate);
    const dayStr = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(targetDate);
    const hr = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(targetDate)) % 24;
    const friendlyDate = new Intl.DateTimeFormat(undefined, { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' }).format(targetDate);
    const shiftTag = dayStr > localDayStr ? 'Tomorrow' : (dayStr < localDayStr ? 'Yesterday' : 'Today');
    const status = dayStatusForHour(hr);

    return `
      <div class="tz-row">
        <div style="min-width: 0;">
          <div class="row" style="gap: 8px;">
            <span style="font-weight: 600;" class="truncate">${escapeHtml(label)}</span>
            ${!removableId ? '<span class="badge">Local</span>' : ''}
          </div>
          <div class="row muted-xs" style="gap: 6px; margin-top: 2px; flex-wrap: wrap;">
            <span>${escapeHtml(friendlyDate)}</span><span>·</span><span>${shiftTag}</span><span>·</span>
            <span class="row" style="gap: 5px;"><span class="status-dot" style="background: ${status.color};"></span>${status.label}</span>
          </div>
        </div>
        <div class="row" style="gap: 10px; flex-shrink: 0;">
          <span class="tz-time">${timeStr}</span>
          ${removableId ? `<button type="button" data-remove-city="${escapeHtml(removableId)}" class="icon-btn-ghost tz-remove" aria-label="Remove ${escapeHtml(label)}">×</button>` : '<span style="width: 28px;"></span>'}
        </div>
      </div>
    `;
  }

  function renderWorldClocks() {
    const offsetMin = Number(tzSlider.value) || 0;
    const target = new Date(Date.now() + offsetMin * 60000);
    const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const localDayStr = new Intl.DateTimeFormat('en-CA', { timeZone: localTz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

    if (offsetMin === 0) {
      document.getElementById('tz-offset-label').textContent = 'Live (now)';
    } else {
      const sign = offsetMin > 0 ? '+' : '−';
      const abs = Math.abs(offsetMin);
      document.getElementById('tz-offset-label').textContent = `${sign}${Math.floor(abs / 60)}h${abs % 60 ? ` ${abs % 60}m` : ''}`;
    }

    const rows = [formatCityRow(`Your time (${localTz.split('/').pop().replace(/_/g, ' ')})`, localTz, target, localDayStr, null)];
    state.tzCities.forEach(cid => {
      const c = CITIES.find(x => x.id === cid);
      if (c && c.tz !== localTz) rows.push(formatCityRow(c.label, c.tz, target, localDayStr, c.id));
    });
    document.getElementById('tz-city-list').innerHTML = rows.join('');
  }

  tzSlider.addEventListener('input', renderWorldClocks);
  document.getElementById('tz-reset-btn').addEventListener('click', () => { tzSlider.value = '0'; renderWorldClocks(); });
  document.getElementById('tz-add-btn').addEventListener('click', () => {
    const id = tzAddSelect.value;
    if (!state.tzCities.includes(id)) {
      state.tzCities.push(id);
      saveState();
      renderWorldClocks();
      showToast(`Added ${id}`);
    } else showToast(`${id} is already in your list`);
  });
  document.getElementById('tz-city-list').addEventListener('click', e => {
    const btn = e.target.closest('.tz-remove');
    if (!btn) return;
    state.tzCities = state.tzCities.filter(c => c !== btn.dataset.removeCity);
    saveState();
    renderWorldClocks();
  });
  document.getElementById('tz-copy-btn').addEventListener('click', () => {
    const target = new Date(Date.now() + (Number(tzSlider.value) || 0) * 60000);
    const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const lines = [`Local: ${new Intl.DateTimeFormat(undefined, { timeZone: localTz, weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(target)}`];
    state.tzCities.forEach(cid => {
      const c = CITIES.find(x => x.id === cid);
      if (c) lines.push(`${c.label}: ${new Intl.DateTimeFormat(undefined, { timeZone: c.tz, weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(target)}`);
    });
    copyText(lines.join('\n'), 'World times copied');
  });

  // ---------- Toolkit 4: Percent Math ----------
  function calcPercent() {
    const x1 = Number(document.getElementById('p1-x').value);
    const y1 = Number(document.getElementById('p1-y').value);
    document.getElementById('p1-out').textContent = formatNum((x1 / 100) * y1, 4);

    const x2 = Number(document.getElementById('p2-x').value);
    const y2 = Number(document.getElementById('p2-y').value);
    document.getElementById('p2-out').textContent = y2 === 0 ? '—' : `${formatNum((x2 / y2) * 100, 2)}%`;

    const pr = Number(document.getElementById('p3-price').value);
    const di = Number(document.getElementById('p3-disc').value);
    const saved = pr * (di / 100);
    document.getElementById('p3-out').textContent = formatNum(pr - saved, 2);
    document.getElementById('p3-saved').textContent = `You save ${formatNum(saved, 2)}`;

    const fr = Number(document.getElementById('p4-from').value);
    const to = Number(document.getElementById('p4-to').value);
    const delta = to - fr;
    const pct = fr === 0 ? NaN : (delta / Math.abs(fr)) * 100;
    const sign = delta >= 0 ? '+' : '';
    document.getElementById('p4-out').textContent = Number.isFinite(pct) ? `${sign}${formatNum(pct, 2)}%` : '—';
    document.getElementById('p4-delta').textContent = `Difference: ${sign}${formatNum(delta, 2)}`;
  }
  ['p1-x', 'p1-y', 'p2-x', 'p2-y', 'p3-price', 'p3-disc', 'p4-from', 'p4-to'].forEach(id => {
    document.getElementById(id).addEventListener('input', calcPercent);
  });
  document.querySelectorAll('[data-copy-target]').forEach(btn => {
    btn.addEventListener('click', () => {
      const val = document.getElementById(btn.dataset.copyTarget).textContent;
      copyText(val, `Copied ${val}`);
    });
  });

  // ---------- Habits ----------
  function computeStreak(logs) {
    if (!logs) return 0;
    let streak = 0;
    let offset = logs[offsetDateKey(0)] ? 0 : -1;
    while (offset >= -365) {
      if (logs[offsetDateKey(offset)]) { streak += 1; offset -= 1; }
      else break;
    }
    return streak;
  }

  function renderHabits() {
    const days = [];
    for (let i = -6; i <= 0; i++) {
      const dt = new Date();
      dt.setDate(dt.getDate() + i);
      days.push({
        key: localDateKey(dt),
        short: dt.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2),
        num: dt.getDate(),
        isToday: i === 0
      });
    }

    const todayKey = localDateKey();
    const doneToday = state.habits.filter(h => h.logs && h.logs[todayKey]).length;
    const total = state.habits.length;
    const ringCirc = 2 * Math.PI * 16;
    const pct = total ? doneToday / total : 0;
    document.getElementById('habit-ring').setAttribute('stroke-dashoffset', String(ringCirc * (1 - pct)));
    document.getElementById('habit-ring-title').textContent = `${doneToday} / ${total} today`;
    document.getElementById('habit-ring-sub').textContent = total === 0 ? 'Add your first habit' : (doneToday === total ? 'Every habit done!' : `${Math.round(pct * 100)}% complete`);

    const wrap = document.getElementById('habit-matrix');
    if (state.habits.length === 0) {
      wrap.innerHTML = '<div class="empty-state">No habits yet. Pick one tiny thing you want to repeat daily.</div>';
      return;
    }

    const headerCols = days.map(d => `
      <div style="text-align: center;">
        <div class="muted-xs" style="${d.isToday ? 'color: var(--foreground); font-weight: 600;' : ''}">${d.short}</div>
        <div class="mono muted-xs" style="${d.isToday ? 'color: var(--primary); font-weight: 600;' : ''}">${d.num}</div>
      </div>
    `).join('');

    const rows = state.habits.map(h => {
      const streak = computeStreak(h.logs);
      const color = CATEGORY_COLORS[h.category] || 'var(--primary)';
      const dots = days.map(d => {
        const done = !!(h.logs && h.logs[d.key]);
        return `
          <button type="button" data-habit="${escapeHtml(h.id)}" data-date="${d.key}" class="habit-dot ${done ? 'done' : ''} ${d.isToday ? 'today' : ''}" aria-label="${escapeHtml(h.name)} on ${d.key}: ${done ? 'done' : 'not done'}">
            ${done ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
          </button>
        `;
      }).join('');

      return `
        <div class="habit-row">
          <div style="min-width: 0; padding-right: 8px;">
            <div class="row" style="gap: 8px;">
              <span class="status-dot" style="background: ${color}; flex-shrink: 0;"></span>
              <span class="truncate" style="font-weight: 500;">${escapeHtml(h.name)}</span>
            </div>
            <div class="muted-xs" style="padding-left: 15px;">${escapeHtml(h.category || 'Daily')}</div>
          </div>
          ${dots}
          <div class="mono muted-xs" style="text-align: right; ${streak > 0 ? 'color: var(--foreground); font-weight: 600;' : ''}">${streak}d</div>
          <button type="button" data-del-habit="${escapeHtml(h.id)}" class="icon-btn-ghost habit-del" title="Remove habit" aria-label="Remove ${escapeHtml(h.name)}">×</button>
        </div>
      `;
    }).join('');

    wrap.innerHTML = `
      <div class="habit-row header">
        <div class="label-xs">Habit</div>
        ${headerCols}
        <div class="label-xs" style="text-align: right;">Streak</div>
        <div></div>
      </div>
      ${rows}
    `;
  }

  document.getElementById('add-habit-form').addEventListener('submit', e => {
    e.preventDefault();
    const inp = document.getElementById('new-habit-input');
    const name = inp.value.trim();
    if (!name) return;
    state.habits.push({ id: uid(), name, category: document.getElementById('new-habit-category').value, logs: {} });
    inp.value = '';
    saveState();
    renderHabits();
    updateSnapshots();
    showToast('Habit added');
  });

  document.getElementById('habit-matrix').addEventListener('click', e => {
    const dot = e.target.closest('.habit-dot');
    if (dot) {
      const h = state.habits.find(x => x.id === dot.dataset.habit);
      if (!h) return;
      if (!h.logs) h.logs = {};
      if (h.logs[dot.dataset.date]) delete h.logs[dot.dataset.date];
      else h.logs[dot.dataset.date] = true;
      saveState();
      renderHabits();
      updateSnapshots();
      return;
    }
    const del = e.target.closest('.habit-del');
    if (del) {
      const backup = [...state.habits];
      state.habits = state.habits.filter(h => h.id !== del.dataset.delHabit);
      saveState();
      renderHabits();
      updateSnapshots();
      showToast('Habit removed', 'Undo', () => {
        state.habits = backup;
        saveState();
        renderHabits();
        updateSnapshots();
      });
    }
  });

  // ---------- Settings Modal ----------
  const settingsModal = document.getElementById('settings-modal');
  const startSel = document.getElementById('setting-day-start');
  const endSel = document.getElementById('setting-day-end');
  for (let h = 0; h <= 23; h++) {
    const lbl = `${String(h).padStart(2, '0')}:00`;
    startSel.insertAdjacentHTML('beforeend', `<option value="${h}">${lbl}</option>`);
    endSel.insertAdjacentHTML('beforeend', `<option value="${h}">${lbl}</option>`);
  }

  function openSettings() {
    document.getElementById('setting-name').value = state.settings.name || '';
    document.getElementById('setting-theme').value = state.settings.theme || 'system';
    startSel.value = String(state.settings.dayStart);
    endSel.value = String(state.settings.dayEnd);
    settingsModal.classList.remove('hidden');
  }
  function closeSettings() { settingsModal.classList.add('hidden'); }

  document.getElementById('open-settings-btn').addEventListener('click', openSettings);
  document.getElementById('close-settings-btn').addEventListener('click', closeSettings);
  settingsModal.addEventListener('click', e => { if (e.target === settingsModal) closeSettings(); });
  document.getElementById('save-settings-btn').addEventListener('click', () => {
    const s = Number(startSel.value);
    const en = Number(endSel.value);
    if (en <= s) return showToast('Day end hour should be after start hour');
    state.settings.name = document.getElementById('setting-name').value.trim();
    state.settings.theme = document.getElementById('setting-theme').value;
    state.settings.dayStart = s;
    state.settings.dayEnd = en;
    saveState();
    applyTheme();
    updateClockAndGreeting();
    closeSettings();
    showToast('Preferences saved');
  });

  document.getElementById('export-data-btn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daybreak-backup-${localDateKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup exported');
  });

  document.getElementById('import-data-input').addEventListener('change', e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== 'object') throw new Error('Invalid');
        const base = defaultState();
        state = { ...base, ...parsed, settings: { ...base.settings, ...(parsed.settings || {}) } };
        saveState();
        hydrateAll();
        closeSettings();
        showToast('Backup restored');
      } catch {
        showToast('Could not read backup JSON');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  document.getElementById('reset-all-btn').addEventListener('click', () => {
    const prev = JSON.parse(JSON.stringify(state));
    state = defaultState();
    saveState();
    hydrateAll();
    closeSettings();
    showToast('All data reset', 'Undo', () => {
      state = prev;
      saveState();
      hydrateAll();
    });
  });

  // ---------- PWA Install Flow & Offline Status ----------
  let deferredInstallPrompt = null;
  const installBtn = document.getElementById('install-app-btn');
  const installModal = document.getElementById('install-modal');
  const offlineBadge = document.getElementById('offline-badge');

  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;

  if (isIOS && !isStandalone) {
    installBtn.classList.remove('hidden');
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (!isStandalone) installBtn.classList.remove('hidden');
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installBtn.classList.add('hidden');
    showToast('Daybreak installed — launch it anytime offline');
  });

  installBtn.addEventListener('click', async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (outcome === 'accepted') {
        installBtn.classList.add('hidden');
      }
      return;
    }
    installModal.classList.remove('hidden');
  });

  function closeInstallModal() { installModal.classList.add('hidden'); }
  document.getElementById('close-install-btn').addEventListener('click', closeInstallModal);
  document.getElementById('install-got-it-btn').addEventListener('click', closeInstallModal);
  installModal.addEventListener('click', e => { if (e.target === installModal) closeInstallModal(); });

  function updateOnlineStatus() {
    offlineBadge.classList.toggle('hidden', navigator.onLine);
  }
  window.addEventListener('online', () => { updateOnlineStatus(); showToast('Back online'); });
  window.addEventListener('offline', () => { updateOnlineStatus(); showToast('Offline — all features still work'); });

  // ---------- Service Worker Registration & Update Prompt ----------
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;

    window.addEventListener('load', async () => {
      try {
        const reg = await navigator.serviceWorker.register('./sw.js');

        if (reg.waiting) promptUpdate(reg.waiting);

        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              promptUpdate(worker);
            }
          });
        });

        let refreshing = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (refreshing) return;
          refreshing = true;
          window.location.reload();
        });
      } catch (err) {
        console.warn('Service worker registration skipped:', err);
      }
    });
  }

  function promptUpdate(worker) {
    showToast('A newer version of Daybreak is ready', 'Update', () => {
      worker.postMessage({ type: 'SKIP_WAITING' });
    });
  }

  // ---------- Keyboard Shortcuts ----------
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!settingsModal.classList.contains('hidden')) return closeSettings();
      if (!installModal.classList.contains('hidden')) return closeInstallModal();
    }
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.key === '1') switchTab('today');
    else if (e.key === '2') switchTab('focus');
    else if (e.key === '3') switchTab('toolkit');
    else if (e.key === '4') switchTab('habits');
    else if (e.code === 'Space' && state.activeTab === 'focus' && !document.getElementById('focus-timer-panel').classList.contains('hidden')) {
      if (tag === 'BUTTON') return;
      e.preventDefault();
      timerRunning ? stopTimer() : startTimer();
    }
  });

  // ---------- Init ----------
  function hydrateAll() {
    applyTheme();
    updateOnlineStatus();
    updateClockAndGreeting();
    renderTasks();
    renderReflection();
    scratchpadEl.value = state.scratchpad || '';
    updateNoteStats();
    updateSnapshots();
    chimeToggle.checked = state.settings.chimeEnabled !== false;
    renderSoundscapes();
    renderSessionLogs();
    updatePresetButtons();
    renderTimer();
    updateBreathButtons();
    billCurrencyEl.value = state.settings.currency || detectDefaultCurrency();
    calcBill();
    loadConvCategory(convCat);
    populateCityDropdown();
    renderWorldClocks();
    calcPercent();
    renderHabits();

    // Respect manifest shortcut ?tab=... on launch
    const paramTab = new URLSearchParams(window.location.search).get('tab');
    const initialTab = ['today', 'focus', 'toolkit', 'habits'].includes(paramTab) ? paramTab : (state.activeTab || 'today');
    switchTab(initialTab);
    switchTool(state.activeTool || 'split');
    setFocusMode('timer');
  }

  hydrateAll();
  registerServiceWorker();
  setInterval(() => {
    updateClockAndGreeting();
    if (state.activeTab === 'toolkit' && state.activeTool === 'time' && Number(tzSlider.value) === 0) {
      renderWorldClocks();
    }
  }, 15000);
})();
