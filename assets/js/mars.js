import { makeSurface, loadMap } from './mars-surface.js';
import { makeAtlas, places } from './mars-atlas.js';

// 两张等距圆柱图共享经纬网，正面中央为 0° 经线，北极在上。
(async function marsView() {
  const canvas = document.getElementById('mars');
  const globe = canvas.parentElement;
  const gl = canvas.getContext('webgl', {alpha:true, antialias:true, powerPreference:'low-power'});
  const reset = document.getElementById('mars-reset');
  const motion = document.getElementById('sky-motion');
  const observatory = document.getElementById('observatory');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const pi = Math.PI, rad = pi / 180;
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

  const viewer = document.getElementById('mars-viewer');
  const stage = document.getElementById('mars-stage');
  const initialLabel = canvas.getAttribute('aria-label');
  const fingers = new Map();
  const atlas = makeAtlas(fly, wake);
  const view = {w:1, h:1, cx:0, cy:0, r:1, zoom:1, full:false};
  let baseRadius = 1, surface, color, height;

  // 以四元数保存姿态。拖动绕屏幕上的轴旋转，自转始终绕火星自己的南北轴。
  const unit = v => {
    const length = Math.hypot(...v);
    return v.map(x => x / length);
  };
  function turn([x,y,z], angle) {
    const s = Math.sin(angle / 2);
    return [s*x, s*y, s*z, Math.cos(angle / 2)];
  }
  function compose([x,y,z,w], [a,b,c,d]) {
    return unit([w*a+x*d+y*c-z*b, w*b-x*c+y*d+z*a, w*c+x*b-y*a+z*d, w*d-x*a-y*b-z*c]);
  }
  function matrix([x,y,z,w]) {
    return [
      1-2*(y*y+z*z), 2*(x*y+w*z), 2*(x*z-w*y),
      2*(x*y-w*z), 1-2*(x*x+z*z), 2*(y*z+w*x),
      2*(x*z+w*y), 2*(y*z-w*x), 1-2*(x*x+y*y)
    ];
  }
  const X = [1,0,0], Y = [0,1,0], Z = [0,0,1];
  const home = compose(turn(Z, 24*rad), compose(turn(X, -8*rad), turn(Y, 67*rad)));
  const period = 180;
  let orientation = home, spin = 1, speed = 0, axis = Y;
  let flight = null, frame = 0, last = 0, visible = false;
  let paused = motion.classList.contains('still');
  const canDraw = () => surface && !document.hidden && !observatory.open && (view.full || visible);
  function wake() {
    if (!frame && canDraw()) frame = requestAnimationFrame(advance);
  }
  function render(now) {
    view.r = baseRadius * view.zoom;
    view.destination = flight?.destination;
    const m = matrix(orientation);
    if (view.full) atlas.render(m, view);
    return surface.draw(m, view, now);
  }
  function advance(now) {
    frame = 0;
    if (!canDraw()) { last = 0; return; }
    const elapsed = last ? now - last : 0;
    const spinning = !view.full && !paused;
    if (elapsed && elapsed < (gl ? 32 : 62) && !fingers.size && !flight && !speed && spinning) {
      wake();
      return;
    }
    const dt = Math.min(.1, elapsed / 1000);
    last = now;
    if (flight) {
      const {start, duration, from, to, z0, z1, pullback} = flight;
      const t = clamp((now - start) / duration, 0, 1);
      const u = flight.wheel ? 1 - (1-t)**3 : t*t*(3-2*t);
      orientation = unit(to.map((v,i) => from[i]*(1-u) + v*u));
      const z = z0 + (z1-z0)*u;
      view.zoom = z - (z-1) * pullback * Math.sin(pi*u)**2;
      if (t === 1) flight = null;
    } else if (!fingers.size) {
      if (speed) {
        orientation = compose(turn(axis, speed*dt), orientation);
        speed *= Math.exp(-(view.full ? 6.5 : 4.8) * dt);
        if (speed < .012) speed = 0;
      }
      if (spinning) {
        spin += (1 - spin) * (1 - Math.exp(-dt * 1.8));
        orientation = compose(orientation, turn(Y, spin * 2*pi * dt / period));
      }
    }
    const refining = render(now);
    if (refining || flight || (!fingers.size && (spinning || speed))) wake();
    else last = 0;
  }
  function resize() {
    const {full} = view;
    const diameter = globe.clientWidth * 1.02;
    const w = full ? stage.clientWidth : diameter, h = full ? stage.clientHeight : diameter;
    if (!w || !h) return;
    const short = h <= 510;
    view.w = w;
    view.h = h;
    view.cx = w/2;
    view.cy = full ? h*(short ? .48 : w <= 760 ? .45 : .475) : h/2;
    baseRadius = full ? Math.min(w*.455, h*(short ? .385 : .369)) : w/2.04;
    const budget = gl ? Math.min(2880/Math.max(w,h), Math.sqrt(3500000/(w*h))) : (full ? 720 : 320)/Math.max(w,h);
    const density = Math.min(devicePixelRatio || 1, 2, budget);
    const width = Math.round(w*density), height = Math.round(h*density);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    view.r = baseRadius * view.zoom;
    wake();
  }
  function travel(to, zoom, wheel = false) {
    speed = spin = 0;
    if (reduce.matches || (!view.full && paused)) {
      orientation = to;
      view.zoom = zoom;
      flight = null;
    } else {
      // q 和 -q 表示同一姿态，取较短的路线。跨半球时先拉远再靠近。
      const dot = to.reduce((sum,v,i) => sum + v*orientation[i], 0);
      flight = {
        from:orientation, to:dot < 0 ? to.map(v => -v) : to, z0:view.zoom, z1:zoom,
        start:performance.now(), duration:wheel ? 158 : view.full ? 740 : 580, wheel,
        destination:wheel ? null : {m:matrix(to), zoom},
        pullback:wheel ? 0 : clamp((1-Math.abs(dot))*2.2,0,.94)
      };
    }
    wake();
  }
  function fly(place) {
    if (fingers.size) return;
    atlas.select(place);
    updateAddress(place);
    if (!place) { travel(home, 1); reset.hidden = true; return; }
    const q = compose(turn(X, place.lat*rad), turn(Y, -place.lon*rad));
    const framing = Math.min(1, view.w/(baseRadius*3.7));
    const zoom = place.zoom < 5 ? Math.max(1.8, place.zoom*framing) : place.zoom;
    travel(q, zoom);
    reset.hidden = false;
  }
  function restore() {
    if (fingers.size) return;
    if (view.full) { fly(null); return; }
    travel(home, 1);
    if (reset === document.activeElement) canvas.focus({preventScroll:true});
    reset.hidden = true;
  }

  // 首页和漫游共用同一个 WebGL 上下文。退出时保留用户最后转到的方向。
  const route = /^#mars-atlas(?:\/(\d+))?$/;
  const address = place => '#mars-atlas' + (place ? '/' + place.id : '');
  function updateAddress(place) {
    if (view.full && location.hash !== address(place)) history.replaceState(history.state,'',address(place));
  }
  function openViewer(push = true) {
    if (!surface || viewer.open) return;
    if (push) history.pushState({...history.state, marsEntry:true},'',address(null));
    fingers.clear();
    flight = null;
    speed = last = 0;
    view.full = true;
    view.zoom = 1;
    canvas.removeAttribute('aria-haspopup');
    canvas.removeAttribute('aria-controls');
    canvas.setAttribute('aria-label','火星表面。用方向键旋转，加减键缩放，Home 键回到全貌。');
    stage.prepend(canvas);
    viewer.showModal();
    resize();
    render(performance.now());
    wake();
  }
  function followAddress() {
    const match = location.hash.match(route);
    if (!match) {
      if (viewer.open) viewer.close();
      return;
    }
    openViewer(false);
    const place = places.find(p => p.id === Number(match[1]));
    if (place) fly(place);
    else if (atlas.selected) fly(null);
  }
  window.addEventListener('hashchange', followAddress);
  document.getElementById('mars-close').onclick = () => viewer.close();
  viewer.addEventListener('close', () => {
    if (route.test(location.hash)) {
      if (history.state?.marsEntry) history.back();
      else history.replaceState(history.state,'',location.pathname+location.search);
    }
    view.full = false;
    view.zoom = 1;
    fingers.clear();
    speed = last = 0;
    flight = null;
    atlas.select(null);
    surface?.leave();
    globe.append(canvas);
    canvas.setAttribute('aria-haspopup','dialog');
    canvas.setAttribute('aria-controls',viewer.id);
    canvas.setAttribute('aria-label',initialLabel);
    resize();
    if (surface) render(performance.now());
    if (!document.querySelector('dialog[open]') && document.activeElement === document.body) canvas.focus({preventScroll:true});
    wake();
  });
  reset.addEventListener('click', () => { if (!reset.hidden) restore(); });
  reset.addEventListener('pointerup', event => {
    if (event.pointerType === 'touch' && event.isPrimary &&
        reset.contains(document.elementFromPoint(event.clientX, event.clientY))) restore();
  });
  canvas.addEventListener('click', event => {
    if (!view.full && event.detail === 0) openViewer();
  });

  // 轨迹球边缘接双曲面，手指移出球体时旋转不中断。
  function project(x, y, zoom, surfacePoint = false) {
    const a = (x-view.cx)/(baseRadius*zoom);
    const b = (view.cy-y)/(baseRadius*zoom);
    const d = a*a+b*b;
    if (surfacePoint) return [a,b,Math.sqrt(Math.max(0, 1-d))];
    return [a,b,d < .5 ? Math.sqrt(1-d) : .5/Math.sqrt(d)];
  }
  function between([a,b,c], [x,y,z]) {
    const cross = [b*z-c*y, c*x-a*z, a*y-b*x];
    const angle = Math.atan2(Math.hypot(...cross), a*x+b*y+c*z);
    return angle < .000001 ? null : {direction:unit(cross), angle};
  }
  function dropSelection() {
    if (atlas.selected) {
      atlas.select(null);
      updateAddress(null);
    }
  }
  // 以鼠标所在的地表点或双指中点为锚，缩放前后该地点仍在指尖。
  function zoomBy(factor, x = view.cx, y = view.cy, oldX = x, oldY = y, pinch = false) {
    const queued = !pinch && flight?.wheel;
    const before = queued ? flight.z1 : view.zoom;
    const q = queued ? flight.to : orientation;
    const next = clamp(before * factor, 1, 8);
    if (next === before && x === oldX && y === oldY) return;
    const delta = between(project(oldX,oldY,before,true), project(x,y,next,true));
    const to = delta ? compose(turn(delta.direction,delta.angle),q) : q;
    if (pinch) {
      flight = null;
      speed = 0;
      view.zoom = next;
      orientation = to;
      wake();
    } else travel(to, next, true);
    if (delta) reset.hidden = false;
  }
  viewer.addEventListener('wheel', event => {
    if (event.target.closest('#mars-catalog')) return;
    event.preventDefault();
    if (atlas.browsing || fingers.size) return;
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? view.h : 1);
    zoomBy(Math.exp(clamp(-delta*(event.ctrlKey ? .009 : .0022),-.62,.62)), event.clientX, event.clientY);
  }, {passive:false});
  document.getElementById('mars-in').onclick = () => zoomBy(1.45);
  document.getElementById('mars-out').onclick = () => zoomBy(1/1.45);
  document.getElementById('mars-whole').onclick = restore;

  function keyboard(event) {
    if (fingers.size || event.altKey || event.ctrlKey || event.metaKey || atlas.browsing) return;
    const arrows = {ArrowLeft:[Y,-1], ArrowRight:[Y,1], ArrowDown:[X,1], ArrowUp:[X,-1]};
    if (!view.full && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      if (!event.repeat) openViewer();
    } else if (event.key === 'Home' || (view.full && event.key === '0')) {
      event.preventDefault();
      restore();
    } else if (view.full && ['+','=','-','_'].includes(event.key)) {
      event.preventDefault();
      zoomBy(event.key === '-' || event.key === '_' ? 1/1.4 : 1.4);
    } else if (Object.hasOwn(arrows, event.key)) {
      event.preventDefault();
      flight = null;
      speed = spin = 0;
      const [direction, sign] = arrows[event.key];
      orientation = compose(turn(direction, sign*(event.shiftKey ? 3 : 12)*rad/view.zoom), orientation);
      dropSelection();
      reset.hidden = false;
      wake();
    }
  }
  canvas.addEventListener('keydown', event => { if (!view.full) keyboard(event); });
  document.addEventListener('keydown', event => { if (viewer.open) keyboard(event); });

  let origin, dragged = false;
  function pair() {
    const [a,b] = fingers.values();
    return {x:(a.x+b.x)/2, y:(a.y+b.y)/2, distance:Math.max(1, Math.hypot(a.x-b.x,a.y-b.y))};
  }
  function press(event) {
    if (event.button !== 0 || fingers.size >= (view.full ? 2 : 1)) return;
    if (!view.full && !event.isPrimary) return;
    if (!fingers.size) {
      origin = canvas.getBoundingClientRect();
      dragged = false;
    } else dragged = true;
    const x = event.clientX-origin.left, y = event.clientY-origin.top;
    fingers.set(event.pointerId, {x,y, startX:x, startY:y, time:event.timeStamp});
    if (!event.target.closest('button')) canvas.setPointerCapture(event.pointerId);
    speed = spin = 0;
    flight = null;
  }
  function move(event) {
    const f = fingers.get(event.pointerId);
    if (!f) return;
    const x = event.clientX-origin.left, y = event.clientY-origin.top;
    if (!dragged && Math.hypot(x-f.startX,y-f.startY) < (event.pointerType === 'touch' ? 6 : 3)) return;
    dragged = true;
    if (!canvas.hasPointerCapture(event.pointerId)) canvas.setPointerCapture(event.pointerId);
    if (fingers.size === 2) {
      const old = pair();
      f.x = x; f.y = y;
      const now = pair();
      zoomBy(now.distance/old.distance, now.x, now.y, old.x, old.y, true);
    } else {
      const step = between(project(f.x,f.y,view.zoom), project(x,y,view.zoom));
      if (!step) return;
      axis = step.direction;
      orientation = compose(turn(axis,step.angle),orientation);
      const dt = Math.max(8,event.timeStamp-f.time);
      speed = .45*speed + .55*Math.min(3.6/view.zoom, step.angle*1000/dt);
      f.x = x; f.y = y;
      dropSelection();
      reset.hidden = false;
      wake();
    }
    f.time = event.timeStamp;
  }
  function release(event) {
    const f = fingers.get(event.pointerId);
    if (!f) return;
    fingers.delete(event.pointerId);
    const up = event.type === 'pointerup';
    if (fingers.size || !up || event.timeStamp-f.time > 85 || paused || reduce.matches) speed = 0;
    if (!view.full && up && !dragged &&
        Math.hypot(event.clientX-origin.left-f.startX, event.clientY-origin.top-f.startY)<7) {
      openViewer();
    }
    last = 0;
    wake();
  }
  for (const target of [canvas, stage]) {
    target.addEventListener('pointerdown', e => {
      if (target === (view.full ? stage : canvas)) press(e);
    });
    target.addEventListener('pointermove', e => {
      if (target === (view.full ? stage : canvas)) move(e);
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      target.addEventListener(type, e => {
        if (target !== (view.full ? stage : canvas)) return;
        if (type === 'lostpointercapture' && canvas.hasPointerCapture(e.pointerId)) return;
        release(e);
      });
    }
  }
  // 全屏拖动由轨迹球处理。阻止浏览器同时进入惯性滚动，吞掉下一次轻点。
  stage.addEventListener('touchmove', event => {
    if (event.cancelable) event.preventDefault();
  }, {passive:false});
  stage.addEventListener('click', event => {
    if (dragged && event.detail) event.stopPropagation();
  }, true);

  motion.addEventListener('change', () => {
    paused = motion.classList.contains('still');
    if (paused) {
      speed = 0;
      if (flight) { orientation = flight.to; view.zoom = flight.z1; flight = null; }
    }
    last = 0;
    wake();
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    last = 0;
    wake();
  }).observe(globe);
  const sizes = new ResizeObserver(resize);
  sizes.observe(globe);
  sizes.observe(stage);
  new MutationObserver(wake).observe(observatory,{attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange', () => { last = 0; wake(); });

  function showModel() {
    if (!color || (gl && gl.isContextLost())) return;
    try {
      surface = makeSurface(canvas, gl, color, height, wake);
      resize();
      render(performance.now());
      if (gl && (gl.isContextLost() || gl.getError() !== gl.NO_ERROR)) { surface = null; return; }
      canvas.hidden = motion.hidden = false;
      globe.classList.add('interactive');
      followAddress();
      wake();
    } catch (error) {
      surface = null;
      console.warn('火星模型初始化失败', error);
    }
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    surface?.leave();
    surface = null;
    fingers.clear();
    speed = 0;
    if (viewer.open) viewer.close();
    globe.classList.remove('interactive');
    canvas.hidden = reset.hidden = true;
  });
  canvas.addEventListener('webglcontextrestored', showModel);
  try {
    [color, height] = await Promise.all([
      loadMap('viking'), gl ? loadMap('mola').catch(() => null) : null
    ]);
  } catch { return; }
  showModel();
})();
