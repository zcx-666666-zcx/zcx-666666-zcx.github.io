// 火星与星空共用暂停开关，任一资源加载失败时另一个仍可单独使用。
(function landingMotion() {
  const motion = document.getElementById('sky-motion');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function setMotion(stop) {
    motion.classList.toggle('still',stop);
    motion.title = stop ? '播放星空和火星自转' : '暂停星空和火星自转';
    motion.setAttribute('aria-label',motion.title);
    motion.dispatchEvent(new Event('change'));
  }
  motion.onclick = () => setMotion(!motion.classList.contains('still'));
  reduce.addEventListener('change', event => setMotion(event.matches));
  setMotion(reduce.matches);
})();

// 星空背景和观星模式共用一个相机。坐标系为 J2000，赤经向左增加。
(async function skyView() {
  const get = id => document.getElementById(id);
  const hero = document.querySelector('.landing');
  const planet = hero.querySelector('.planet');
  const [far, near] = planet.querySelectorAll('.beacon');
  const sky = get('sky');
  const modal = get('observatory');
  const marsViewer = get('mars-viewer');
  const motion = get('sky-motion');
  const lines = get('sky-lines');
  const hint = get('sky-hint');
  const help = hint.textContent;
  const field = get('stars');
  const ctx = field.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const rad = Math.PI / 180;
  const clamp = (v, low, high) => Math.max(low, Math.min(v, high));
  const sin = Math.sin, cos = Math.cos;
  const figures = [
    {
      title:'天蝎座', ra:254, dec:-31, span:52,
      paths:[[78820,78401,78265],[78401,80763,81266,82396,82514,82729,84143,86228,87073,86670,85927,85696]],
      names:{80763:'心宿二',85927:'尾宿八'}
    }, {
      title:'夏季大三角', ra:295, dec:27, span:67,
      paths:[[91262,102098,97649,91262]],
      names:{91262:'织女星',102098:'天津四',97649:'牛郎星'}
    }, {
      title:'仙后座', ra:15, dec:60, span:34,
      paths:[[746,3179,4427,6686,8886]],
      names:{746:'王良一',3179:'王良四'}
    }, {
      title:'猎户座', ra:84, dec:-1, span:35,
      paths:[[27989,25336,25930,24436,27366,26727,27989],[25930,26311,26727]],
      names:{27989:'参宿四',24436:'参宿七',25336:'参宿五',27366:'参宿六'}
    }, {
      title:'北斗七星', ra:186, dec:56, span:44,
      paths:[[54061,53910,58001,59774,54061],[59774,62956,65378,67301]],
      names:{54061:'天枢',53910:'天璇',58001:'天玑',59774:'天权',62956:'玉衡',65378:'开阳',67301:'摇光'}
    }
  ];

  // 半透明天空层下方始终保留静态底色。WebGL 不可用时，恒星照常在 2D 层投影。
  function initGalaxy(image) {
    const canvas = get('galaxy');
    const gl = canvas.getContext('webgl', {antialias:false, depth:false, alpha:true});
    if (!gl) return null;
    const program = gl.createProgram();
    function shader(type, source) {
      const part = gl.createShader(type);
      gl.shaderSource(part, source);
      gl.compileShader(part);
      gl.attachShader(program, part);
      gl.deleteShader(part);
    }
    shader(gl.VERTEX_SHADER, `
      attribute vec2 point;
      varying vec2 screen;
      void main() {
        screen = point;
        gl_Position = vec4(point,0.,1.);
      }`);
    shader(gl.FRAGMENT_SHADER, `
      precision highp float;
      varying vec2 screen;
      uniform sampler2D milkyWay;
      uniform mat3 camera;
      uniform vec2 fov;
      void main() {
        vec3 ray = normalize(camera * vec3(screen * fov, 1.));
        vec2 uv = vec2(.5 - atan(ray.z,ray.x) / 6.2831853, .5 - asin(clamp(ray.y,-1.,1.)) / 3.14159265);
        vec3 data = texture2D(milkyWay, uv).rgb;
        float density = max(0., dot(data,vec3(.28,.6,.12)) - .006);
        vec3 ice = vec3(.38,.59,1.);
        vec3 rose = vec3(1.,.72,.58);
        vec3 light = mix(ice, rose, smoothstep(.11,.48,density));
        vec3 color = (light * .78 + data * .4) * (1. - exp(-density * 2.55));
        gl_FragColor = vec4(color,max(color.r,max(color.g,color.b)));
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(program,'point');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);
    const camera = gl.getUniformLocation(program,'camera');
    const fov = gl.getUniformLocation(program,'fov');
    return (axes, focal) => {
      const scale = Math.min(1, 1700 / Math.max(w,h));
      const width = Math.round(w*scale), height = Math.round(h*scale);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0,0,width,height);
      }
      gl.uniformMatrix3fv(camera,false,axes);
      gl.uniform2f(fov,w/(2*focal),h/(2*focal));
      gl.drawArrays(gl.TRIANGLES,0,3);
    };
  }

  // 预烘焙不同色温的星点，避免逐帧构建渐变。
  function sprite(rgb, light) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 64;
    const brush = tile.getContext('2d');
    const glow = brush.createRadialGradient(32,32,0,32,32,32);
    glow.addColorStop(0,light ? '#102745' : '#ffffff');
    glow.addColorStop(.12,light ? '#34486d' : 'rgb('+rgb+')');
    glow.addColorStop(.25,'rgba('+rgb+',.29)');
    glow.addColorStop(.46,'rgba('+rgb+',.08)');
    glow.addColorStop(1,'rgba('+rgb+',0)');
    brush.fillStyle = glow;
    brush.fillRect(0,0,64,64);
    return tile;
  }
  const cool = sprite('152,194,255');
  const neutral = sprite('231,240,255');
  const warm = sprite('255,198,145');
  const day = sprite('74,116,166',true);
  let stars;
  try {
    const response = await fetch('./assets/data/sky.json');
    if (!response.ok || !ctx) return;
    stars = (await response.json()).map(([id,ra,dec,mag,bv]) => ({
      id,mag,x:cos(ra*rad)*cos(dec*rad),y:sin(dec*rad),z:sin(ra*rad)*cos(dec*rad),
      image:bv < .32 ? cool : bv > .9 ? warm : neutral,
      size:5.6 + 28 * Math.pow((6.8-mag)/8.4,2.65),
      strength:clamp(1.54-mag*.185,.29,1), phase:id%71
    }));
  } catch { return; }
  const catalog = new Map(stars.map(s => [s.id,s]));
  for (const figure of figures) {
    for (const [id,name] of Object.entries(figure.names)) catalog.get(+id).name = name;
  }
  const axes = new Float32Array(9);
  let w=1, h=1, dpr=1, focal=1, time=0, last=0, frame=0, nextMeteor=3;
  let paused=motion.classList.contains('still'), visible=true, galaxy=null, marker=null;
  let target=0, tracks=true, pulse=null, shot=null;
  const aim = {ra:0,dec:0,span:0};
  const view = {...aim};
  const pointer = {x:-1000,y:-1000};
  const drift = {x:0,y:0};
  const fingers = new Map();
  const image = new Image();
  function setup() {
    try { galaxy = initGalaxy(image); } catch { galaxy = null; }
    wake();
  }
  image.onload = setup;
  image.src = './assets/img/milky-way.webp';
  get('galaxy').addEventListener('webglcontextlost', e => {e.preventDefault();galaxy=null;});
  get('galaxy').addEventListener('webglcontextrestored', setup);

  function camera(ra,dec,span) {
    const a=ra*rad,d=dec*rad;
    axes[0]=sin(a); axes[1]=0; axes[2]=-cos(a);
    axes[3]=-sin(d)*cos(a); axes[4]=cos(d); axes[5]=-sin(d)*sin(a);
    axes[6]=cos(d)*cos(a); axes[7]=sin(d); axes[8]=cos(d)*sin(a);
    focal = Math.min(w,h)/(2*Math.tan(span*rad/2));
    if (galaxy) galaxy(axes,focal);
  }
  function project(s) {
    const depth = s.x*axes[6]+s.y*axes[7]+s.z*axes[8];
    if (depth < .05) { s.u=NaN; return false; }
    const k=focal/depth;
    s.u=w/2+k*(s.x*axes[0]+s.z*axes[2]);
    s.v=h/2-k*(s.x*axes[3]+s.y*axes[4]+s.z*axes[5]);
    return s.u>-24 && s.u<w+24 && s.v>-24 && s.v<h+24;
  }

  function paintStars(light) {
    const zoom = modal.open ? clamp(Math.sqrt(56/view.span),1,2.4) : 1;
    ctx.clearRect(0,0,w,h);
    let best = 40*40;
    let closest;
    for (const s of stars) {
      if (!project(s)) continue;
      const dx = pointer.x-s.u, dy = pointer.y-s.v;
      const dist = dx*dx + dy*dy;
      if (dist<best) { best=dist; closest=s; }
      const twinkle = .93+.07*sin(s.phase+time*(1.2+s.phase*.024));
      const diameter = s.size * zoom * (dist<1600 ? 1.55-dist*.00034 : 1);
      ctx.globalAlpha = Math.min(1, s.strength*twinkle*zoom + (dist<1600 ? .5 : 0));
      ctx.drawImage(light ? day : s.image,s.u-diameter/2,s.v-diameter/2,diameter,diameter);
    }
    ctx.globalAlpha=1;
    if (!modal.open && closest && best<180 && !paused && pointer.x>=0) {
      ctx.strokeStyle=light ? '#1c416863' : '#d9eaff66';
      ctx.beginPath();
      ctx.arc(closest.u,closest.v,9,0,Math.PI*2);
      ctx.stroke();
      if (closest.name || closest.mag<3) {
        ctx.font='12px system-ui, sans-serif';
        ctx.fillStyle=light ? '#314965' : '#d6e6ff';
        ctx.fillText(closest.name || 'HIP '+closest.id,closest.u+(closest.u>w-90 ? -82 : 14),closest.v-10);
      }
    }
  }

  function drawFigure() {
    const figure=figures[target];
    if (tracks) {
      ctx.lineWidth=1;
      ctx.strokeStyle='#9fcaff88';
      for (const path of figure.paths) {
        ctx.beginPath();
        let previous=null;
        for (const id of path) {
          const s=catalog.get(id);
          if (previous && Number.isFinite(s.u) && Number.isFinite(previous.u)) {
            ctx.moveTo(previous.u,previous.v);
            ctx.lineTo(s.u,s.v);
          }
          previous=s;
        }
        ctx.stroke();
      }
      ctx.font='14px system-ui, sans-serif';
      ctx.fillStyle='#e2efff';
      ctx.shadowColor='#020514';
      ctx.shadowBlur=4;
      const occupied=[];
      for (const id of Object.keys(figure.names)) {
        const s=catalog.get(+id);
        if (!Number.isFinite(s.u) || s.v<60 || s.v>h-115 || s.u<0 || s.u>w) continue;
        const x=s.u>w-78 ? s.u-ctx.measureText(s.name).width-12 : s.u+12;
        if (occupied.some(([a,b])=>Math.abs(x-a)<58 && Math.abs(s.v-b)<22)) continue;
        ctx.fillText(s.name,x,s.v-13);
        occupied.push([x,s.v]);
      }
      ctx.shadowBlur=0;
    }
    if (marker && Number.isFinite(marker.u)) {
      ctx.beginPath();
      ctx.strokeStyle='#ffac79';
      ctx.arc(marker.u,marker.v,13,0,Math.PI*2);
      ctx.stroke();
    }
  }

  function meteor(x,y) {
    // 让经过火星的流星擦过边缘，避免整段轨迹都被遮住。
    const globe=planet.querySelector('.globe').getBoundingClientRect();
    const area=hero.getBoundingClientRect();
    const cx=globe.left-area.left+globe.width/2;
    const cy=globe.top-area.top+globe.height/2;
    if (Math.hypot(cx-x,cy-y)<globe.width*.55) {
      x=cx-globe.width*.45;
      y=cy-globe.height*.35;
    }
    const length=Math.min(w*.42,420);
    const direction=x>w*.72 ? -1 : 1;
    shot={x,y,t:time,dx:direction*length,dy:length*.42};
    nextMeteor=time+12+Math.random()*15;
    wake();
  }
  function drawMeteor() {
    if (!shot) return;
    const {x,y,t,dx,dy}=shot;
    const u=(time-t)/1.05;
    if (u>=1) { shot=null; return; }
    const px=x+dx*(u-.38), py=y+dy*(u-.38);
    const tail=.37*Math.sin(Math.PI*u);
    const tx=px-tail*dx,ty=py-tail*dy;
    if (!tail) return;
    const trail=ctx.createLinearGradient(tx,ty,px,py);
    trail.addColorStop(0,'#81adff00');
    trail.addColorStop(.75,'#9ecaff8c');
    trail.addColorStop(1,'#fff9ec');
    ctx.globalAlpha=Math.pow(Math.sin(Math.PI*u),1.45);
    ctx.strokeStyle=trail;
    ctx.lineWidth=1.4;
    ctx.shadowBlur=7;
    ctx.shadowColor='#bddfff';
    ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(px,py);ctx.stroke();
    ctx.shadowBlur=0;
    ctx.drawImage(neutral,px-11,py-11,22,22);
    ctx.globalAlpha=1;
  }

  // 轨道前、后两段分别处于火星球体前方和后方。
  function orbit() {
    const phase=2.38-time*.105;
    const front=sin(phase)>=0;
    const dot=front ? near : far;
    const x=300+380*cos(phase),y=300+102*sin(phase);
    near.setAttribute('visibility',front?'visible':'hidden');
    far.setAttribute('visibility',front?'hidden':'visible');
    dot.setAttribute('cx',x);
    dot.setAttribute('cy',y);
    planet.style.translate = (-drift.x*5)+'px '+(-drift.y*4)+'px';
  }
  function resize() {
    w=sky.clientWidth || 1;
    h=sky.clientHeight || 1;
    dpr=Math.min(window.devicePixelRatio||1,2,2560/Math.max(w,h));
    field.width=Math.round(w*dpr);
    field.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    wake();
  }
  function advance(now) {
    frame=0;
    if (document.hidden || marsViewer.open || (!modal.open && !visible)) {last=0;return;}
    const elapsed=last ? now-last : 34;
    if (elapsed<1000/(modal.open || fingers.size ? 60 : 30)-1) { wake();return; }
    const dt=Math.min(.06,elapsed*.001);
    last=now;
    const ease=reduce.matches ? 1 : 1-Math.exp(-dt*(fingers.size ? 28 : 7));
    const light=!modal.open && document.documentElement.classList.contains('light-mode');
    let moving=false;
    if (modal.open) {
      for (const prop of ['ra','dec','span']) {
        const delta=aim[prop]-view[prop];
        if (Math.abs(delta)<.001) view[prop]=aim[prop];
        else {view[prop]+=delta*ease;moving=true;}
      }
      camera(view.ra,view.dec,view.span);
    } else {
      if (!paused) {
        time+=dt;
        drift.x+=((pointer.x<0 ? 0 : pointer.x/w*2-1)-drift.x)*ease;
        drift.y+=((pointer.y<0 ? 0 : pointer.y/h*2-1)-drift.y)*ease;
      }
      const portrait=w<h;
      const ra=(portrait ? 275 : 268)+drift.x*4+sin(time*.052)*4;
      const dec=(portrait ? -38 : -16)-drift.y*2.5+sin(time*.04)*1.7;
      camera(ra,dec,portrait ? 51 : 57);
      orbit();
    }
    paintStars(light);
    // 首帧真正画好后才撤下静态星空，避开移动浏览器初次编译着色器时的空白。
    if (!modal.open && !hero.classList.contains('sky-ready')) hero.classList.add('sky-ready');
    if (modal.open) drawFigure();
    else if (!paused) {
      if (time>=nextMeteor && !light) meteor(w*(.19+Math.random()*.45),h*(.18+Math.random()*.24));
      drawMeteor();
    }
    if (moving || (!modal.open && !paused)) wake();
    else last=0;
  }
  function wake() {
    if (!frame && !document.hidden && !marsViewer.open && (visible || modal.open)) frame=requestAnimationFrame(advance);
  }
  function clearPointer() {pointer.x=pointer.y=-1000;}
  motion.addEventListener('change',()=>{
    paused=motion.classList.contains('still');
    clearPointer();
    shot=null;
    wake();
  });
  new MutationObserver(wake).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if (visible) wake();
  }).observe(hero);
  document.addEventListener('visibilitychange',()=>{last=0;wake();});
  new ResizeObserver(resize).observe(sky);
  new MutationObserver(wake).observe(marsViewer,{attributes:true,attributeFilter:['open']});

  function locate(index, immediate=false) {
    target=(index+figures.length)%figures.length;
    const f=figures[target];
    aim.ra=view.ra+((f.ra-view.ra)%360+540)%360-180;
    aim.dec=f.dec;
    aim.span=f.span;
    if (immediate || reduce.matches) Object.assign(view,aim);
    marker=null;
    hint.textContent=help;
    get('sky-center').textContent=f.title;
    get('sky-center').setAttribute('aria-label','重新定位到'+f.title);
    wake();
  }
  function zoom(factor) {
    aim.span=clamp(aim.span*factor,12,95);
    wake();
  }
  function pan(dx,dy) {
    aim.ra+=dx/(focal*rad*Math.max(.3,cos(view.dec*rad)));
    aim.dec=clamp(aim.dec+dy/(focal*rad),-89,89);
    marker=null;
    hint.textContent=help;
    wake();
  }
  function openSky() {
    if (modal.open) return;
    clearPointer();
    fingers.clear();
    modal.prepend(sky);
    modal.showModal();
    locate(target,true);
    resize();
  }
  // 分享链接可直接进入观星，退出时恢复之前的页面锚点。
  let previousHash='';
  get('observe').onclick=()=>{
    previousHash=location.hash;
    history.replaceState(history.state,'','#stargaze');
    openSky();
  };
  window.addEventListener('hashchange',()=>{
    if (location.hash==='#stargaze') openSky();
    else if (modal.open) modal.close();
  });
  get('sky-close').onclick=()=>modal.close();
  modal.onclose=()=>{
    if (location.hash==='#stargaze') {
      history.replaceState(history.state,'',location.pathname+location.search+previousHash);
    }
    previousHash='';
    fingers.clear();
    clearPointer();
    hero.prepend(sky);
    resize();
  };
  get('sky-prev').onclick=()=>locate(target-1);
  get('sky-next').onclick=()=>locate(target+1);
  get('sky-center').onclick=()=>locate(target);
  get('sky-in').onclick=()=>zoom(.8);
  get('sky-out').onclick=()=>zoom(1.25);
  lines.onclick=()=>{
    tracks=!tracks;
    lines.setAttribute('aria-pressed',String(tracks));
    wake();
  };
  modal.addEventListener('keydown',event=>{
    const actions={
      ArrowLeft:()=>pan(48,0), ArrowRight:()=>pan(-48,0),
      ArrowUp:()=>pan(0,48), ArrowDown:()=>pan(0,-48),
      '+':()=>zoom(.8),'=':()=>zoom(.8),'-':()=>zoom(1.25),
      Home:()=>locate(target)
    };
    if (Object.hasOwn(actions,event.key)) { event.preventDefault();actions[event.key](); }
  });
  sky.addEventListener('wheel',event=>{
    if (!modal.open || event.ctrlKey) return;
    event.preventDefault();
    zoom(Math.exp(clamp(event.deltaY*.0015,-.25,.25)));
  },{passive:false});

  function inspect(x,y) {
    let best=28*28;
    marker=null;
    for (const s of stars) {
      const distance=(s.u-x)**2+(s.v-y)**2;
      if (distance<best) {best=distance;marker=s;}
    }
    hint.textContent=marker ? (marker.name || 'HIP '+marker.id)+'  ·  视星等 '+marker.mag.toFixed(2) : help;
    wake();
  }
  function distance() {
    const [a,b]=fingers.values();
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
  }
  sky.addEventListener('pointerdown',event=>{
    if (!modal.open || event.button!==0) return;
    clearPointer();
    sky.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId,{x:event.clientX,y:event.clientY,travel:0});
    if (fingers.size>1) for (const pos of fingers.values()) pos.travel=10;
  });
  sky.addEventListener('pointermove',event=>{
    if (!modal.open) return;
    const pos=fingers.get(event.pointerId);
    const x=event.clientX,y=event.clientY;
    if (pos) {
      const dx=x-pos.x,dy=y-pos.y;
      const before=fingers.size===2 ? distance() : 0;
      pos.x=x;pos.y=y;
      pos.travel+=Math.hypot(dx,dy);
      if (before) zoom(before/distance());
      else if (pos.travel>4) pan(dx,dy);
    } else {
      pointer.x=x;pointer.y=y;
      wake();
    }
  });
  sky.addEventListener('pointerup',event=>{
    const pos=fingers.get(event.pointerId);
    if (pos && pos.travel<=4) inspect(pos.x,pos.y);
    fingers.delete(event.pointerId);
  });
  sky.addEventListener('lostpointercapture',event=>fingers.delete(event.pointerId));
  sky.addEventListener('pointerleave',()=>{clearPointer();wake();});

  function point(event) {
    if (paused || modal.open) return;
    if (event.target.closest('.bio, #mars, #mars-reset')) {clearPointer();return;}
    const rect=hero.getBoundingClientRect();
    pointer.x=event.clientX-rect.left;
    pointer.y=event.clientY-rect.top;
  }
  hero.addEventListener('pointermove',point);
  hero.addEventListener('pointerdown',event=>{
    if (event.button!==0 || event.target.closest('.bio, #mars, #mars-reset') || paused || modal.open) return;
    point(event);
    pulse={x:pointer.x,y:pointer.y};
  });
  hero.addEventListener('pointerup',event=>{
    if (pulse && !paused && !modal.open && !event.target.closest('.bio, #mars, #mars-reset')) {
      point(event);
      if (Math.hypot(pointer.x-pulse.x,pointer.y-pulse.y)<10) meteor(pointer.x,pointer.y);
    }
    pulse=null;
    if (event.pointerType!=='mouse') clearPointer();
  });
  function leave() { pulse=null;clearPointer(); }
  hero.addEventListener('pointerleave',leave);
  hero.addEventListener('pointercancel',leave);
  get('observe').hidden=motion.hidden=false;
  if (location.hash==='#stargaze') openSky();
  resize();
})();
