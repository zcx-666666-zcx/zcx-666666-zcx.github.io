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
  new IntersectionObserver(([entry]) => {
    homeLink.classList.toggle('active', !entry.isIntersecting);
    workLink.classList.toggle('active', entry.isIntersecting);
  }, {rootMargin: '-20% 0px -65%'}).observe(work);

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
