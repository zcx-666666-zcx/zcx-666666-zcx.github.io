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
  if (!signal || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.matchMedia('(max-width: 720px)').matches) return;
  let raf = 0;
  let tx = 0;
  let ty = 0;
  const onMove = (e) => {
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.5;
    tx = ((e.clientX - cx) / cx) * 10;
    ty = ((e.clientY - cy) / cy) * 8;
    if (!raf) {
      raf = requestAnimationFrame(() => {
        signal.style.transform = `translateY(-50%) rotate(-6deg) translate3d(${tx}px, ${ty}px, 0)`;
        raf = 0;
      });
    }
  };
  window.addEventListener('mousemove', onMove, { passive: true });
})();

(function initCommandPalette() {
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
      const kbd = document.createElement('kbd');
      kbd.textContent = cmd.keys;
      meta.append(hint, kbd);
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
    g: 'github', b: 'blog', r: 'resume', m: 'mail', x: 'gh',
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
