/* ============================================================
   个人网站 · 任务控制台交互
   1. 首屏遥测启动序列
   2. Ctrl/⌘ + K 命令面板
   3. 滚动进度轨
   4. Hero 信号环视差
   5. 区块序号入场
   ============================================================ */

(function initHudBoot() {
  const boot = document.querySelector('.js-boot-log');
  if (!boot) return;
  const lines = [
    { t: 0,    text: '> uplink.init()', cls: 'boot-cmd' },
    { t: 180,  text: '  channel   : mars-signal / 437.1 MHz', cls: '' },
    { t: 360,  text: '  handshake : ok', cls: 'boot-ok' },
    { t: 520,  text: '> telemetry.lock()', cls: 'boot-cmd' },
    { t: 700,  text: '  lat 34.746°N  lon 113.625°E  ·  Zhengzhou', cls: '' },
    { t: 880,  text: '  stack     : Java · Python · Spring AI · Nginx', cls: '' },
    { t: 1060, text: '  status    : READY_FOR_DEPLOY', cls: 'boot-ok' },
  ];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  boot.innerHTML = '';
  if (reduce) {
    lines.forEach((l) => {
      const row = document.createElement('div');
      row.className = 'boot-line ' + l.cls;
      row.textContent = l.text;
      boot.appendChild(row);
    });
    return;
  }
  lines.forEach((l) => {
    setTimeout(() => {
      const row = document.createElement('div');
      row.className = 'boot-line ' + l.cls;
      row.textContent = l.text;
      boot.appendChild(row);
      boot.scrollTop = boot.scrollHeight;
    }, l.t);
  });
})();

(function initScrollRail() {
  const rail = document.querySelector('.js-scroll-rail');
  if (!rail) return;
  const fill = rail.querySelector('i');
  if (!fill) return;
  const update = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, window.scrollY / max) : 0;
    fill.style.transform = `scaleX(${p})`;
    rail.setAttribute('aria-valuenow', String(Math.round(p * 100)));
  };
  window.addEventListener('scroll', update, { passive: true });
  update();
})();

(function initHeroParallax() {
  const signal = document.querySelector('.hero-signal');
  const depth = document.querySelector('.signal-depth');
  if (!signal || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.matchMedia('(max-width: 720px)').matches) return;
  let raf = 0;
  let tx = 0;
  let ty = 0;
  let rx = 18;
  let rz = -8;
  const onMove = (e) => {
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.5;
    const nx = (e.clientX - cx) / cx;
    const ny = (e.clientY - cy) / cy;
    tx = nx * 14;
    ty = ny * 10;
    rx = 18 + ny * -6;
    rz = -8 + nx * 4;
    if (!raf) {
      raf = requestAnimationFrame(() => {
        signal.style.transform = `translateY(-50%) translate3d(${tx}px, ${ty}px, 0)`;
        if (depth) {
          depth.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
        }
        raf = 0;
      });
    }
  };
  window.addEventListener('mousemove', onMove, { passive: true });
})();

(function initCommandPalette() {
  // 文章页不重复贴面板标记，这里补上，保证阅读时 Ctrl/⌘ K 与 g+字母仍可用
  if (!document.querySelector('.js-cmd-open')) {
    const actions = document.querySelector('.nav-actions');
    if (actions) {
      const btn = document.createElement('button');
      btn.className = 'cmd-trigger js-cmd-open';
      btn.type = 'button';
      btn.setAttribute('aria-label', '打开命令面板');
      const label = document.createElement('span');
      label.className = 'cmd-trigger-label';
      label.textContent = '指令';
      const kbd = document.createElement('kbd');
      kbd.textContent = 'Ctrl K';
      btn.append(label, kbd);
      actions.insertBefore(btn, actions.firstChild);
    }
  }
  if (!document.querySelector('.js-cmd-palette')) {
    const paletteEl = document.createElement('div');
    paletteEl.className = 'cmd-palette js-cmd-palette';
    paletteEl.setAttribute('aria-hidden', 'true');
    paletteEl.setAttribute('role', 'dialog');
    paletteEl.setAttribute('aria-label', '命令面板');

    const backdrop = document.createElement('div');
    backdrop.className = 'cmd-backdrop js-cmd-backdrop';

    const panel = document.createElement('div');
    panel.className = 'cmd-panel';

    const search = document.createElement('div');
    search.className = 'cmd-search';
    const icon = document.createElement('i');
    icon.setAttribute('data-lucide', 'terminal');
    const inputEl = document.createElement('input');
    inputEl.className = 'js-cmd-input';
    inputEl.type = 'text';
    inputEl.placeholder = '输入指令或跳转目标…';
    inputEl.setAttribute('aria-label', '搜索指令');
    inputEl.autocomplete = 'off';
    inputEl.spellcheck = false;
    search.append(icon, inputEl);

    const listEl = document.createElement('ul');
    listEl.className = 'cmd-list js-cmd-list';
    listEl.setAttribute('role', 'listbox');

    const foot = document.createElement('div');
    foot.className = 'cmd-foot';
    [['↑↓', '选择'], ['Enter', '执行'], ['Esc', '关闭']].forEach(([key, name]) => {
      const span = document.createElement('span');
      const keyEl = document.createElement('kbd');
      keyEl.textContent = key;
      span.append(keyEl, document.createTextNode(' ' + name));
      foot.appendChild(span);
    });

    panel.append(search, listEl, foot);
    paletteEl.append(backdrop, panel);
    document.body.appendChild(paletteEl);
    if (window.lucide) window.lucide.createIcons();
  }

  const palette = document.querySelector('.js-cmd-palette');
  if (!palette) return;
  const input = palette.querySelector('.js-cmd-input');
  const list = palette.querySelector('.js-cmd-list');
  const openBtns = document.querySelectorAll('.js-cmd-open');
  if (!input || !list) return;

  // 从 hud.js 位置推站点根，保证 posts/ 子目录里跳转正确
  const siteRoot = (document.currentScript && document.currentScript.src)
    ? new URL('../../', document.currentScript.src)
    : new URL('./', location.href);
  const page = (path) => new URL(path, siteRoot).href;

  const commands = [
    { id: 'home',    label: '首页',           hint: 'index',   href: page('index.html'),     keys: 'g h' },
    { id: 'work',    label: '作品',           hint: '#work',   href: page('index.html') + '#work', keys: 'g w' },
    { id: 'about',   label: '关于 / 技术栈',  hint: '#about',  href: page('index.html') + '#about',keys: 'g a' },
    { id: 'oss',     label: '开源',           hint: '#oss',    href: page('index.html') + '#oss',  keys: 'g o' },
    { id: 'github',  label: 'GitHub 动态',    hint: '#github', href: page('index.html') + '#github', keys: 'g g' },
    { id: 'blog',    label: '博客',           hint: 'blog',    href: page('blog.html'),       keys: 'g b' },
    { id: 'resume',  label: '简历',           hint: 'resume',  href: page('resume.html'),     keys: 'g r' },
    { id: 'mail',    label: '写信',           hint: 'mailto',  href: 'mailto:jimkit666666@gmail.com', keys: 'g m' },
    { id: 'gh',      label: '打开 GitHub',    hint: 'external',href: 'https://github.com/zcx-666666-zcx', keys: 'g x', external: true },
    { id: 'theme',   label: '切换亮 / 暗色',  hint: 'theme',   action: 'theme',           keys: 't' },
  ];

  const notes = window.POST_LOG || [];
  const noteCmds = notes.map((item, i) => ({
    id: i === 0 ? 'latest' : ('note-' + i),
    label: item.title,
    hint: item.hint || 'note',
    href: page(item.path.replace(/^\//, '')),
    keys: i === 0 ? 'g n' : '',
  }));
  const blogAt = commands.findIndex((cmd) => cmd.id === 'blog');
  commands.splice(blogAt + 1, 0, ...noteCmds);

  let active = 0;
  let filtered = commands.slice();

  function render() {
    list.innerHTML = '';
    if (!filtered.length) {
      const empty = document.createElement('li');
      empty.className = 'cmd-empty';
      empty.textContent = '没有匹配的指令';
      list.appendChild(empty);
      return;
    }
    filtered.forEach((cmd, i) => {
      const li = document.createElement('li');
      li.className = 'cmd-item' + (i === active ? ' is-active' : '');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === active));
      li.dataset.index = String(i);
      const label = document.createElement('span');
      label.className = 'cmd-label';
      label.textContent = cmd.label;
      const meta = document.createElement('span');
      meta.className = 'cmd-meta';
      const hint = document.createElement('span');
      hint.className = 'cmd-hint';
      hint.textContent = cmd.hint;
      meta.append(hint);
      if (cmd.keys) {
        const kbd = document.createElement('kbd');
        kbd.textContent = cmd.keys;
        meta.append(kbd);
      }
      li.append(label, meta);
      li.addEventListener('mouseenter', () => { active = i; highlight(); });
      li.addEventListener('click', () => run(cmd));
      list.appendChild(li);
    });
  }

  function highlight() {
    list.querySelectorAll('.cmd-item').forEach((el, i) => {
      el.classList.toggle('is-active', i === active);
      el.setAttribute('aria-selected', String(i === active));
    });
  }

  function filter(q) {
    const s = q.trim().toLowerCase();
    filtered = !s
      ? commands.slice()
      : commands.filter((c) =>
          c.label.toLowerCase().includes(s) ||
          c.hint.toLowerCase().includes(s) ||
          c.id.includes(s)
        );
    active = 0;
    render();
  }

  function run(cmd) {
    close();
    if (cmd.action === 'theme') {
      document.querySelector('.theme-toggle')?.click();
      return;
    }
    if (cmd.href) {
      if (cmd.external) {
        window.open(cmd.href, '_blank', 'noopener');
      } else {
        location.href = cmd.href;
      }
    }
  }

  function open() {
    palette.classList.add('is-open');
    palette.setAttribute('aria-hidden', 'false');
    document.body.classList.add('cmd-open');
    input.value = '';
    filter('');
    requestAnimationFrame(() => input.focus());
  }

  function close() {
    palette.classList.remove('is-open');
    palette.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('cmd-open');
  }

  function isOpen() { return palette.classList.contains('is-open'); }

  openBtns.forEach((btn) => btn.addEventListener('click', open));

  palette.querySelector('.js-cmd-backdrop')?.addEventListener('click', close);

  input.addEventListener('input', () => filter(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!filtered.length) return;
      active = (active + 1) % filtered.length;
      highlight();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!filtered.length) return;
      active = (active - 1 + filtered.length) % filtered.length;
      highlight();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[active]) run(filtered[active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  });

  // Vim 风格：先按 g，再按字母跳转（输入框内不触发）
  let chord = null;
  let chordTimer = 0;
  const chordMap = {
    h: 'home', w: 'work', a: 'about', o: 'oss',
    g: 'github', b: 'blog', n: 'latest', r: 'resume', m: 'mail', x: 'gh',
  };

  document.addEventListener('keydown', (e) => {
    const meta = e.metaKey || e.ctrlKey;
    if (meta && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (isOpen()) close();
      else open();
      return;
    }
    if (e.key === 'Escape' && isOpen()) {
      e.preventDefault();
      close();
      return;
    }

    const tag = (e.target && e.target.tagName) || '';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || e.target?.isContentEditable) return;
    if (meta || e.altKey) return;

    const key = e.key.toLowerCase();
    if (!chord && key === 'g') {
      chord = 'g';
      clearTimeout(chordTimer);
      chordTimer = setTimeout(() => { chord = null; }, 900);
      return;
    }
    if (chord === 'g' && chordMap[key]) {
      e.preventDefault();
      chord = null;
      clearTimeout(chordTimer);
      const cmd = commands.find((c) => c.id === chordMap[key]);
      if (cmd) run(cmd);
    } else if (chord) {
      chord = null;
      clearTimeout(chordTimer);
    }
  });
})();

(function initUptimeChip() {
  const el = document.querySelector('.js-uptime');
  if (!el) return;
  const launch = new Date('2026-08-30T00:00:00');
  const tick = () => {
    const ms = Date.now() - launch.getTime();
    const days = Math.max(0, Math.floor(ms / 86400000));
    const hours = Math.floor((ms % 86400000) / 3600000);
    const mins = Math.floor((ms % 3600000) / 60000);
    el.textContent = `${days}d ${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
  };
  tick();
  setInterval(tick, 30000);
})();

(function initStackBars() {
  const bars = document.querySelectorAll('.js-stack-bar');
  if (!bars.length) return;
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const bar = e.target;
      const v = bar.dataset.level || '0';
      bar.style.setProperty('--level', v + '%');
      bar.classList.add('is-on');
      io.unobserve(bar);
    });
  }, { threshold: 0.4 });
  bars.forEach((b) => io.observe(b));
})();

/* 首屏星场：轻量 canvas，尊重省电与 reduced-motion */
(function initStarfield() {
  const host = document.querySelector('.js-starfield');
  if (!host) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.matchMedia('(prefers-reduced-data: reduce)').matches) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'starfield-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  let stars = [];
  let w = 0;
  let h = 0;
  let raf = 0;
  let running = true;

  function resize() {
    const rect = host.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.min(120, Math.floor((w * h) / 14000));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 1.4 + 0.2,
      a: Math.random() * 0.55 + 0.15,
      s: Math.random() * 0.25 + 0.05,
      tw: Math.random() * Math.PI * 2,
    }));
  }

  function frame() {
    if (!running) return;
    ctx.clearRect(0, 0, w, h);
    const light = document.documentElement.classList.contains('light-mode');
    stars.forEach((st) => {
      st.tw += 0.02;
      st.y -= st.s;
      if (st.y < -2) { st.y = h + 2; st.x = Math.random() * w; }
      const alpha = st.a * (0.65 + 0.35 * Math.sin(st.tw));
      ctx.beginPath();
      ctx.fillStyle = light
        ? `rgba(80, 100, 140, ${alpha * 0.55})`
        : `rgba(238, 242, 247, ${alpha})`;
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    });
    raf = requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      running = false;
      cancelAnimationFrame(raf);
    } else if (!running) {
      running = true;
      raf = requestAnimationFrame(frame);
    }
  });
  raf = requestAnimationFrame(frame);
})();

/* 可交互迷你终端：在启动日志下输入 help / work / blog… */
(function initLiveTerm() {
  const wrap = document.querySelector('.js-live-term');
  if (!wrap) return;
  const out = wrap.querySelector('.js-term-out');
  const form = wrap.querySelector('.js-term-form');
  const input = wrap.querySelector('.js-term-input');
  if (!out || !form || !input) return;

  const siteRoot = (document.currentScript && document.currentScript.src)
    ? new URL('../../', document.currentScript.src)
    : new URL('./', location.href);
  const go = (path) => { location.href = new URL(path, siteRoot).href; };

  const print = (text, cls) => {
    const row = document.createElement('div');
    row.className = 'boot-line' + (cls ? ' ' + cls : '');
    row.textContent = text;
    out.appendChild(row);
    out.scrollTop = out.scrollHeight;
  };

  const commands = {
    help: () => {
      print('commands: help · clear · work · about · blog · latest · resume · github · theme · id · stack');
    },
    clear: () => { out.innerHTML = ''; },
    latest: () => {
      const first = window.POST_LOG && window.POST_LOG[0];
      go(first ? first.path.replace(/^\//, '') : 'blog.html');
    },
    work: () => { go('index.html#work'); },
    about: () => { go('index.html#about'); },
    blog: () => { go('blog.html'); },
    resume: () => { go('resume.html'); },
    github: () => { window.open('https://github.com/zcx-666666-zcx', '_blank', 'noopener'); },
    theme: () => { document.querySelector('.theme-toggle')?.click(); print('theme toggled', 'boot-ok'); },
    id: () => { print('Jack张 · AI / fullstack · ZZULI 2028', 'boot-ok'); },
    stack: () => { print('Java · Python · Spring AI · Ollama · React · Nginx'); },
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = input.value.trim();
    if (!raw) return;
    print('> ' + raw, 'boot-cmd');
    input.value = '';
    const key = raw.toLowerCase().split(/\s+/)[0];
    const fn = commands[key];
    if (fn) fn();
    else print('unknown: ' + key + '  (try help)', 'boot-cmd');
  });
})();
