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

  // 正交相机。按 MOLA 高程抬升顶点，保留从轨道上看去很浅的起伏。
  const vertex = `
    attribute vec2 coords;
    uniform mat3 orientation;
    uniform sampler2D heights;
    varying vec2 uv;
    varying vec3 normal, east;
    const float PI = 3.14159265;
    void main() {
      uv = coords;
      float lon = (uv.x - .5) * 2. * PI;
      float lat = (.5 - uv.y) * PI;
      east = orientation * vec3(cos(lon), 0., -sin(lon));
      normal = orientation * vec3(sin(lon)*cos(lat), sin(lat), cos(lon)*cos(lat));
      float meters = texture2D(heights, uv).r * 30500. - 8500.;
      vec3 p = normal * (1. + meters / 3390000.);
      gl_Position = vec4(p.xy / 1.02, -p.z * .9, 1.);
    }`;
  const fragment = `
    precision highp float;
    uniform sampler2D colorMap, heights;
    varying vec2 uv;
    varying vec3 normal, east;
    void main() {
      vec3 n = normalize(normal);
      vec3 e = normalize(east);
      vec3 north = cross(n, e);
      // 高程中央差分。经线在极区收敛，限制分母，避免放大极点附近的误差。
      vec2 dx = vec2(1./2048., 0.);
      vec2 dy = vec2(0., 1./1024.);
      float slopeE = texture2D(heights, uv+dx).r - texture2D(heights, uv-dx).r;
      float slopeN = texture2D(heights, uv-dy).r - texture2D(heights, uv+dy).r;
      slopeE /= max(.16, sin(3.14159265 * uv.y));
      vec3 terrain = normalize(n - 4.2 * (slopeE * e + slopeN * north));

      vec3 sun = normalize(vec3(-.64, .57, .63));
      float day = dot(n, sun);
      float diffuse = max(0., mix(day, dot(terrain, sun), .82));
      float facing = max(n.z, 0.);
      float lit = smoothstep(-.15, .23, day);
      vec3 rock = texture2D(colorMap, uv).rgb;
      // 极冠保留明亮的冰色，低纬的浅色盆地仍属于暖色岩土。
      float frost = smoothstep(.36, .45, abs(uv.y - .5)) * smoothstep(.36, .72, rock.b);
      vec3 dust = rock * vec3(1.83, 1.36, .92) + vec3(.052, .036, .03);
      dust.r = min(.9, dust.r) + .21 * (1. - exp(-max(dust.r - .9, 0.) * 5.));
      dust.gb = min(dust.gb, dust.r * vec2(.81, .64));
      vec3 ice = vec3(1.04, 1., 1.) * (.41 + .78 * rock.b);
      vec3 albedo = mix(dust, ice, frost);
      vec3 night = vec3(.032, .045, .078) + albedo * (.027 + .041 * facing);
      vec3 color = mix(night, albedo * (.12 + .90 * pow(diffuse, .71)), lit);
      // 低掠射角下的尘埃薄层。亮缘随入射角衰减，背光侧保持暗色。
      float rim = pow(1. - min(1., facing), 3.);
      float glow = smoothstep(-.12, .88, day);
      color += vec3(.26, .13, .06) * rim * glow;
      color = mix(color, vec3(1., .805, .61), pow(rim, 2.5) * glow);
      gl_FragColor = vec4(color, 1.);
    }`;

  function buildRenderer(gl, color, height) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);

    const columns = 256, rows = 128;
    const grid = new Float32Array((columns + 1) * (rows + 1) * 2);
    const indices = new Uint16Array(columns * rows * 6);
    let k = 0;
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x <= columns; x++) {
        const i = y * (columns + 1) + x, j = i + columns + 1;
        grid[2*i] = x / columns;
        grid[2*i+1] = y / rows;
        if (x < columns && y < rows) {
          indices.set([i, j, i+1, j, j+1, i+1], k);
          k += 6;
        }
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, grid, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    const coords = gl.getAttribLocation(program, 'coords');
    gl.enableVertexAttribArray(coords);
    gl.vertexAttribPointer(coords, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);

    function texture(unit, name, source) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      if (source) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
      else {
        // 无高程数据时，色彩图仍可单独在球面上旋转。
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([71,71,71]));
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const aniso = unit === 0 && gl.getExtension('EXT_texture_filter_anisotropic');
      if (aniso) {
        gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT,
          Math.min(4, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      }
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(gl.getUniformLocation(program, name), unit);
    }
    texture(0, 'colorMap', color);
    texture(1, 'heights', height);
    const orientation = gl.getUniformLocation(program, 'orientation');
    return matrix => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix3fv(orientation, false, matrix);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    };
  }

  // 禁用 WebGL 时，用正交射线与单位球的交点反查经纬度。光照只在尺寸变化时计算。
  function softwareRenderer(image) {
    const ctx = canvas.getContext('2d');
    const source = document.createElement('canvas');
    source.width = 1024;
    source.height = 512;
    const map = source.getContext('2d');
    map.drawImage(image, 0, 0, 1024, 512);
    const texture = map.getImageData(0, 0, 1024, 512).data;
    let frame, normals;
    function prepare(size) {
      frame = ctx.createImageData(size, size);
      normals = new Float32Array(size * size * 4);
      const radius = size / 2.04;
      for (let i = 0; i < size*size; i++) {
        const x = (i%size + .5 - size/2) / radius;
        const y = (size/2 - Math.floor(i/size) - .5) / radius;
        const d = x*x + y*y;
        if (d > 1) continue;
        const z = Math.sqrt(1-d), light = (-.64*x + .57*y + .63*z) / 1.064;
        const shade = .04 + .96 * Math.pow(Math.max(0, light), .7);
        normals.set([x,y,z,shade], i*4);
        frame.data[i*4+3] = Math.min(255, (1-d)*radius*128);
      }
    }
    return m => {
      if (canvas.width !== frame?.width) prepare(canvas.width);
      const pixels = frame.data;
      for (let i = 0; i < pixels.length; i += 4) {
        if (!pixels[i+3]) continue;
        const x = normals[i], y = normals[i+1], z = normals[i+2], light = normals[i+3];
        const lon = Math.atan2(m[0]*x+m[1]*y+m[2]*z, m[6]*x+m[7]*y+m[8]*z);
        const lat = Math.asin(clamp(m[3]*x+m[4]*y+m[5]*z, -1, 1));
        const u = 511.5 + lon * 512/pi, v = clamp(255.5 - lat * 512/pi, 0, 510.999);
        const left = Math.floor(u), top = Math.floor(v), a = u - left, b = v - top;
        const j = 4*(1024*top + (left & 1023)), k = 4*(1024*top + ((left+1) & 1023));
        const frost = Math.abs(lat) > 1.23 && texture[j+2] > 142;
        for (let c = 0; c < 3; c++) {
          const row = texture[j+c]*(1-a) + texture[k+c]*a;
          const next = texture[j+c+4096]*(1-a) + texture[k+c+4096]*a;
          const tone = frost ? 1.19 : c === 0 ? 1.85 : c === 1 ? 1.4 : .96;
          pixels[i+c] = (row*(1-b) + next*b) * light * tone + 8 + c*4*(1-light);
        }
      }
      ctx.putImageData(frame, 0, 0);
    };
  }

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
  let pointer = null, returning = null;
  let draw, frame = 0, last = 0, visible = false;
  let paused = motion.classList.contains('still');

  function wake() {
    if (!frame && draw && visible && !document.hidden && !observatory.open) {
      frame = requestAnimationFrame(advance);
    }
  }
  function advance(now) {
    frame = 0;
    if (!draw || !visible || document.hidden || observatory.open) { last = 0; return; }
    const elapsed = last ? now - last : 0;
    const interval = gl ? 32 : 62;
    if (elapsed && elapsed < interval && !pointer && !returning && !speed && !paused) {
      wake();
      return;
    }
    const dt = Math.min(.1, elapsed / 1000);
    last = now;
    if (returning) {
      const t = clamp((now - returning.start) / 580, 0, 1);
      const u = (1 - t) ** 3;
      orientation = unit(home.map((v, i) => v*(1-u) + returning.from[i]*u));
      if (t === 1) returning = null;
    } else if (!pointer && !paused) {
      if (speed) {
        orientation = compose(turn(axis, speed * dt), orientation);
        speed *= Math.exp(-4.8 * dt);
        if (speed < .012) speed = 0;
      }
      spin += (1 - spin) * (1 - Math.exp(-dt * 1.8));
      orientation = compose(orientation, turn(Y, spin * 2*pi * dt / period));
    }
    draw(matrix(orientation));
    if (returning || (!paused && !pointer)) wake();
    else last = 0;
  }
  function resize() {
    const size = Math.min(gl ? 1024 : 320, Math.round(globe.clientWidth * 1.02 * Math.min(devicePixelRatio || 1, 2)));
    if (size && (canvas.width !== size || canvas.height !== size)) {
      canvas.width = canvas.height = size;
      wake();
    }
  }
  function restore() {
    if (pointer) return;
    speed = spin = 0;
    if (reduce.matches || paused) {
      orientation = home;
      returning = null;
    } else {
      // q 和 -q 表示同一姿态，选择回程较短的方向。
      const dot = home.reduce((sum,v,i) => sum + v*orientation[i], 0);
      returning = {start:performance.now(), from:dot < 0 ? orientation.map(v => -v) : orientation};
    }
    if (reset === document.activeElement) canvas.focus({preventScroll:true});
    reset.hidden = true;
    wake();
  }
  reset.addEventListener('click', () => { if (!reset.hidden) restore(); });
  // 移动浏览器在快速划动后可能吞掉下一次 click，只在手指仍落在按钮上时复位。
  reset.addEventListener('pointerup', event => {
    if (event.pointerType === 'touch' && event.isPrimary &&
        reset.contains(document.elementFromPoint(event.clientX, event.clientY))) restore();
  });
  canvas.addEventListener('keydown', event => {
    if (pointer || event.altKey || event.ctrlKey || event.metaKey) return;
    const arrows = {ArrowLeft:[Y,-1], ArrowRight:[Y,1], ArrowDown:[X,1], ArrowUp:[X,-1]};
    if (event.key === 'Home') {
      event.preventDefault();
      restore();
    } else if (Object.hasOwn(arrows, event.key)) {
      event.preventDefault();
      speed = spin = 0;
      returning = null;
      const [direction, sign] = arrows[event.key];
      orientation = compose(turn(direction, sign * (event.shiftKey ? 3 : 12) * rad), orientation);
      reset.hidden = false;
      wake();
    }
  });

  // 虚拟轨迹球，边缘外接双曲面。即便手指划出球面也能连续转动。
  function project(event) {
    const {cx,cy,r} = pointer;
    const x = (event.clientX - cx) / r, y = (cy - event.clientY) / r;
    const d = x*x + y*y;
    return unit([x, y, d < .5 ? Math.sqrt(1-d) : .5 / Math.sqrt(d)]);
  }
  canvas.addEventListener('pointerdown', event => {
    if (pointer || event.button !== 0 || !event.isPrimary) return;
    canvas.setPointerCapture(event.pointerId);
    const box = globe.getBoundingClientRect();
    pointer = {
      id:event.pointerId, cx:box.x + box.width/2, cy:box.y + box.height/2,
      r:box.width/2, time:event.timeStamp
    };
    pointer.point = project(event);
    speed = spin = 0;
    returning = null;
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer?.id) return;
    const [a,b,c] = pointer.point, [x,y,z] = project(event);
    const cross = [b*z-c*y, c*x-a*z, a*y-b*x];
    const angle = Math.atan2(Math.hypot(...cross), a*x+b*y+c*z);
    if (angle < .0001) return;
    axis = unit(cross);
    orientation = compose(turn(axis, angle), orientation);
    const dt = Math.max(8, event.timeStamp - pointer.time);
    speed = .45*speed + .55*Math.min(3.6, angle * 1000 / dt);
    pointer.point = [x,y,z];
    pointer.time = event.timeStamp;
    reset.hidden = false;
    wake();
  });
  function release(event) {
    if (event.pointerId !== pointer?.id) return;
    if (event.type !== 'pointerup' || event.timeStamp - pointer.time > 85 || paused || reduce.matches) {
      speed = 0;
    }
    pointer = null;
    last = 0;
    wake();
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, release);
  }
  motion.addEventListener('change', () => {
    paused = motion.classList.contains('still');
    if (paused) {
      speed = 0;
      if (returning) { returning = null; orientation = home; }
    }
    last = 0;
    wake();
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    last = 0;
    wake();
  }).observe(globe);
  new ResizeObserver(resize).observe(globe);
  new MutationObserver(wake).observe(observatory, {attributes:true, attributeFilter:['open']});
  document.addEventListener('visibilitychange', () => { last = 0; wake(); });

  // 图片就绪且首帧可绘制后再替换静态封面。失去图形上下文时回到封面。
  let color, height;
  async function loadMap(name) {
    const image = new Image();
    image.src = './assets/img/mars-' + name + '.webp';
    await image.decode();
    return image;
  }
  function showModel() {
    if (!color || (gl && gl.isContextLost())) return;
    try {
      draw = gl ? buildRenderer(gl, color, height) : softwareRenderer(color);
      resize();
      draw(matrix(orientation));
      if (gl && (gl.isContextLost() || gl.getError() !== gl.NO_ERROR)) { draw = null; return; }
      canvas.hidden = motion.hidden = false;
      globe.classList.add('interactive');
      wake();
    } catch (error) {
      draw = null;
      console.warn('火星模型初始化失败', error);
    }
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    draw = pointer = null;
    speed = 0;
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
