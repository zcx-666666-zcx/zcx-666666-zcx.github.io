(() => {
  const clock = document.querySelector('#local-time');
  const formatter = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', hour12: false, timeStyle: 'medium'
  });
  function tick() {
    const now = new Date();
    clock.dateTime = now.toISOString();
    clock.textContent = formatter.format(now);
  }
  tick();
  setInterval(tick, 1000);

  const work = document.querySelector('#work');
  const homeLink = document.querySelector('.nav-links .active');
  const workLink = document.querySelector('.nav-links a[href="#work"]');
  function trackWork() {
    const bounds = work.getBoundingClientRect();
    const active = bounds.top <= innerHeight * .35 && bounds.bottom >= innerHeight * .2;
    homeLink.classList.toggle('active', !active);
    workLink.classList.toggle('active', active);
  }
  trackWork();
  window.addEventListener('pageshow', trackWork);
  window.addEventListener('scroll', trackWork, { passive: true });
  window.addEventListener('resize', trackWork);

  document.querySelectorAll('.cover').forEach(button => {
    const detail = document.getElementById(button.getAttribute('aria-controls'));
    button.addEventListener('click', () => detail.showModal());
    detail.addEventListener('click', event => {
      if (event.target === detail) detail.close();
    });
    window.addEventListener('hashchange', () => detail.close());
  });

  const panel = document.querySelector('#console');
  document.querySelector('#shell').onclick = () => {
    panel.showModal();
    panel.querySelector('input').focus();
  };
  panel.querySelector('button').onclick = () => panel.close();
  panel.addEventListener('click', e => {
    if (e.target === panel) panel.close();
  });
  window.addEventListener('hashchange', () => panel.close());
})();

// 只加载贡献日期和数量。项目由首页显式选择，不自动转载仓库内容。
(async function activity() {
  const chart = document.querySelector('.activity-chart');
  const status = document.querySelector('.activity-status');
  const days = chart.querySelector('.days');
  const note = chart.querySelector('output');
  const ranges = chart.querySelectorAll('.period button');
  let entriesByDate;
  try {
    const response = await fetch('./assets/data/github-contributions.json');
    if (!response.ok) throw new Error();
    const weeks = (await response.json()).contributionCalendar.weeks;
    entriesByDate = weeks.flatMap(week => week.contributionDays);
    if (!entriesByDate.length || !entriesByDate.every(day =>
      /^\d{4}-\d{2}-\d{2}$/.test(day.date) && Number.isInteger(day.contributionCount) &&
      day.contributionCount >= 0 && day.weekday >= 0 && day.weekday <= 6
    )) throw new Error();
  } catch {
    status.textContent = '暂时无法读取贡献记录，可以前往 GitHub 查看。';
    return;
  }
  status.hidden = true;
  chart.hidden = false;
  const counts = entriesByDate.map(day => day.contributionCount)
    .filter(Boolean).sort((a, b) => a - b);
  const bands = [.25, .5, .75].map(q => counts[Math.floor(q * counts.length)]);
  let summary;
  function render(button) {
    for (const option of ranges) option.setAttribute('aria-pressed', String(option === button));
    // 首尾可能只有半周，按实际天数截取，保留星期对齐。
    const span = Number(button.dataset.weeks) * 7;
    const entries = span ? entriesByDate.slice(-span) : entriesByDate;
    const columns = Math.ceil((entries[0].weekday + entries.length) / 7);
    const total = entries.reduce((n, d) => n + d.contributionCount, 0);
    chart.querySelector('strong').textContent = total.toLocaleString('zh-CN');
    summary = entries[0].date + ' 至 ' + entries.at(-1).date;
    note.textContent = summary;
    const months = chart.querySelector('.months');
    days.parentElement.style.setProperty('--weeks', columns);
    months.replaceChildren();
    entries.forEach((day, i) => {
      if (!day.date.endsWith('-01')) return;
      const col = Math.floor((entries[0].weekday + i) / 7) + 1;
      if (col > columns - 2) return;
      const label = document.createElement('span');
      label.style.gridColumn = col + ' / span 3';
      label.textContent = Number(day.date.slice(5, 7)) + ' 月';
      months.append(label);
    });
    const cells = entries.map((day, index) => {
      const cell = document.createElement('button');
      const n = day.contributionCount;
      cell.style.gridRow = day.weekday + 1;
      cell.style.gridColumn = 1 + Math.floor((entries[0].weekday + index) / 7);
      cell.dataset.level = n ? 1 + bands.filter(limit => n > limit).length : 0;
      cell.setAttribute('aria-label', day.date + ' · ' + n + ' 次贡献');
      cell.tabIndex = index === entries.length - 1 ? 0 : -1;
      return cell;
    });
    days.replaceChildren(...cells);
    days.parentElement.scrollLeft = days.scrollWidth;
  }
  const describe = cell => {
    note.textContent = cell?.getAttribute('aria-label') || summary;
  };
  days.addEventListener('focusin', e => {
    days.querySelector('[tabindex="0"]').tabIndex = -1;
    e.target.tabIndex = 0;
    describe(e.target);
  });
  days.addEventListener('pointerover', e => describe(e.target.closest('button')));
  days.addEventListener('pointerleave', () => describe(days.querySelector(':focus')));
  days.addEventListener('focusout', () => describe());
  days.addEventListener('click', e => describe(e.target.closest('button')));
  days.addEventListener('keydown', e => {
    const step = {ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7}[e.key];
    if (!step) return;
    e.preventDefault();
    const index = Array.prototype.indexOf.call(days.children, e.target);
    days.children[index + step]?.focus();
  });
  for (const option of ranges) option.addEventListener('click', () => render(option));
  render(ranges[matchMedia('(max-width: 720px)').matches ? 0 : 2]);
})();
