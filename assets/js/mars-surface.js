// 经纬图采用东经为正，0° 经线居中，北极在上。高清图只在漫游时按需加载。
export async function loadMap(name, priority = 'auto') {
  const image = new Image();
  image.fetchPriority = priority;
  image.src = './assets/img/mars-' + name + '.webp';
  await image.decode();
  return image;
}

export function makeSurface(canvas, gl, color, height, wake) {
  // 正交相机。按 MOLA 高程抬升顶点，保留从轨道上看去很浅的起伏。
  const vertex = `
    attribute vec2 coords;
    uniform mat3 orientation;
    uniform vec4 frame;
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
      gl_Position = vec4(p.xy * frame.xy + frame.zw, -p.z * .9, 1.);
    }`;
  const fragment = `
    precision highp float;
    uniform sampler2D colorMap, heights, detailMap;
    uniform vec3 region;
    uniform vec4 neighbors;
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
      if (region.z > 0.) {
        // 1024 像素的图块每边留 8 像素，缩小采样时边界也能读到相邻地貌。
        vec2 local = uv * vec2(16., 8.) - region.xy;
        vec2 tile = (local * 1008. + 8.) / 1024.;
        // 邻块尚未加载时，向底图柔和过渡，不露出方形分界。
        vec4 edge = vec4(local, 1. - local) + neighbors;
        float feather = smoothstep(0., .105, min(min(edge.x, edge.y), min(edge.z, edge.w)));
        rock = mix(rock, texture2D(detailMap, tile).rgb, region.z * feather);
      }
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

  function buildRenderer() {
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
        const i = y * (columns + 1) + x;
        grid[2*i] = x / columns;
        grid[2*i+1] = y / rows;
      }
    }
    // 每个经纬图块在索引缓冲区里连续排列，可以只重绘已加载的高清区域。
    const count = 16 * 16 * 6;
    for (let tile = 0; tile < 128; tile++) {
      const base = (tile >> 4)*16*(columns+1) + (tile % 16)*16;
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const i = base + y*(columns+1) + x, j = i + columns + 1;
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

    gl.depthFunc(gl.LEQUAL);
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const filtering = aniso ? Math.min(4, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1;
    function texture(unit, source) {
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (source) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
      else {
        // 无高程数据时，色彩图仍可单独在球面上旋转。
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([71,71,71]));
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, unit === 2 ? gl.CLAMP_TO_EDGE : gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (aniso && unit !== 1) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, filtering);
      gl.generateMipmap(gl.TEXTURE_2D);
      return tex;
    }
    const location = name => gl.getUniformLocation(program, name);
    const orientation = location('orientation'), frame = location('frame'), region = location('region');
    const base = texture(0, color), relief = texture(1, height);
    gl.uniform1i(location('colorMap'), 0);
    gl.uniform1i(location('heights'), 1);
    gl.uniform1i(location('detailMap'), 2);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, base);

    const neighbors = location('neighbors');
    const limit = navigator.deviceMemory <= 4 ? 8 : 14;
    const largeMap = gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096;
    let fineRelief = null, pending = null;
    const layer = tileLayer(limit, image => texture(2, image), tex => gl.deleteTexture(tex), wake, () => {
      if (!largeMap || pending) return;
      const request = pending = loadMap('relief', 'low');
      request.then(image => {
        if (pending !== request || gl.isContextLost()) return;
        fineRelief = texture(1, image);
        wake();
      }).catch(() => {});
    });
    function leave() {
      layer.clear();
      pending = null;
      if (fineRelief) gl.deleteTexture(fineRelief);
      fineRelief = null;
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, relief);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, base);
    }

    function draw(m, view, now) {
      const {w,h,cx,cy,r,full,zoom} = view;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix3fv(orientation, false, m);
      gl.uniform4f(frame, 2*r/w, 2*r/h, 2*cx/w-1, 1-2*cy/h);
      gl.uniform3f(region, 0, 0, 0);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
      if (!full) return false;

      // 缩放时只改变投影范围，画布尺寸不随放大倍数增加。
      const ready = layer.update(m, view);
      if (zoom <= 1.35) return false;
      let fading = false;
      gl.activeTexture(gl.TEXTURE2);
      const blend = Math.min(1, (zoom - 1.35) / .45);
      for (let id=0; id<128; id++) {
        const tile = ready[id];
        if (!tile) continue;
        const amount = Math.max(0, Math.min(1, (now-tile.start)/250));
        if (amount < 1) fading = true;
        gl.bindTexture(gl.TEXTURE_2D, tile.data);
        const row = id & ~15;
        gl.uniform4f(neighbors, +!!ready[row + ((id-1)&15)], +!!ready[id-16],
          +!!ready[row + ((id+1)&15)], +!!ready[id+16]);
        gl.uniform3f(region, id % 16, id >> 4, amount * blend);
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, id*count*2);
      }
      return fading;
    }
    return {draw, leave};
  }
  return gl ? buildRenderer() : softwareRenderer(canvas, color, wake);
}

// 两种渲染路径共用加载队列。限制并发和驻留数量，拖动经过的区域不排队下载。
function tileLayer(limit, upload, discard, wake, onDetail) {
  const cache = new Map(), inflight = new Set(), failed = new Set();
  const ready = Array(128);
  const parallel = navigator.connection?.saveData ? 2 : 4;
  let wanted = [], timer = 0;
  function fetchVisible() {
    timer = 0;
    if (!wanted.length) return;
    onDetail?.();
    for (const key of wanted) {
      if (inflight.size >= parallel) break;
      if (inflight.has(key) || cache.has(key) || failed.has(key)) continue;
      inflight.add(key);
      loadMap('tiles/' + key, key === wanted[0] ? 'high' : 'auto').then(image => {
        if (!wanted.includes(key)) return;
        if (cache.size >= limit) {
          const victim = [...cache.keys()].find(id => !wanted.includes(id));
          if (victim === undefined) return;
          discard(cache.get(victim).data);
          cache.delete(victim);
        }
        const entry = {data:upload(image), start:performance.now()};
        cache.set(key, entry);
        ready[key] = entry;
        wake();
      }).catch(() => failed.add(key)).finally(() => {
        inflight.delete(key);
        if (!timer) fetchVisible();
      });
    }
  }
  function update(m, view) {
    // 选地名时立刻按终点视角请求，沿途不下载。自由拖动时等待视角稳定。
    const target = view.destination;
    const camera = target ? {...view, r:view.r*target.zoom/view.zoom, zoom:target.zoom} : view;
    const keys = camera.zoom > 1.35 ? visibleTiles(target?.m ?? m, camera, limit) : [];
    if (keys.join() !== wanted.join()) {
      clearTimeout(timer);
      for (const id of failed) if (!keys.includes(id)) failed.delete(id);
      wanted = keys;
      ready.fill(null);
      for (const id of keys) ready[id] = cache.get(id);
      timer = keys.length ? setTimeout(fetchVisible, target ? 0 : 130) : 0;
    }
    return ready;
  }
  function clear() {
    clearTimeout(timer);
    timer = 0;
    wanted = [];
    ready.fill(null);
    failed.clear();
    for (const entry of cache.values()) discard(entry.data);
    cache.clear();
  }
  return {update,clear};
}

// 从屏幕反投影到火星局部坐标。取样覆盖画面中心、边缘和极区，优先下载中心位置。
function visibleTiles(m, {w,h,cx,cy,r}, limit) {
  const scores = new Map();
  // 偶数网格不一定穿过视口中心，先保证中心所在的图块排在第一位。
  const midX = Math.floor(8 + Math.atan2(m[2],m[8])*8/Math.PI) & 15;
  const midY = Math.min(7, Math.floor(4 - Math.asin(Math.min(1,Math.max(-1,m[5])))*8/Math.PI));
  scores.set(midY*16 + midX, -1);
  for (let j = 0; j <= 12; j++) {
    const y = (cy - h*j/12)/r;
    for (let i = 0; i <= 18; i++) {
      const x = (w*i/18 - cx)/r;
      const d = x*x + y*y;
      if (d >= 1) continue;
      const z = Math.sqrt(1-d);
      const lon = Math.atan2(m[0]*x+m[1]*y+m[2]*z, m[6]*x+m[7]*y+m[8]*z);
      const lat = Math.asin(Math.min(1, Math.max(-1, m[3]*x+m[4]*y+m[5]*z)));
      const key = (Math.floor(8 + lon*8/Math.PI) & 15) + 16*Math.min(7, Math.floor(4 - lat*8/Math.PI));
      scores.set(key, Math.min(d, scores.get(key) ?? Infinity));
    }
  }
  return [...scores.keys()].sort((a,b) => scores.get(a) - scores.get(b)).slice(0, limit);
}

// 禁用 WebGL 时，用正交射线与单位球的交点反查经纬度。光照只在尺寸变化时计算。
function softwareRenderer(canvas, image, wake) {
  const pi = Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const ctx = canvas.getContext('2d');
  const source = document.createElement('canvas');
  source.width = 2048;
  source.height = 1024;
  const map = source.getContext('2d',{willReadFrequently:true});
  map.drawImage(image, 0, 0, 2048, 1024);
  const texture = map.getImageData(0, 0, 2048, 1024).data;
  const layer = tileLayer(8, detail => {
    map.drawImage(detail, 0, 0);
    return map.getImageData(0, 0, 1024, 1024).data;
  }, () => {}, wake);
  let frame, normals, previous = '';
  function prepare({w,h,cx,cy,r}) {
    const width = canvas.width, height = canvas.height;
    const radius = r*width/w;
    frame = ctx.createImageData(width, height);
    normals = new Float32Array(width * height * 4);
    for (let i = 0; i < width*height; i++) {
      const x = ((i%width + .5)*w/width - cx)/r;
      const y = (cy - (Math.floor(i/width)+.5)*h/height)/r;
      const d = x*x + y*y;
      if (d > 1) continue;
      const z = Math.sqrt(1-d), light = (-.64*x + .57*y + .63*z) / 1.064;
      const shade = .04 + .96 * Math.pow(Math.max(0, light), .7);
      normals[i*4]=x; normals[i*4+1]=y; normals[i*4+2]=z; normals[i*4+3]=shade;
      frame.data[i*4+3] = Math.min(255, (1-d)*radius*128);
    }
  }
  function draw(m, view) {
    const ready = view.full ? layer.update(m, view) : null;
    const key = [canvas.width, canvas.height, view.r, view.cy].join();
    if (previous !== key) { prepare(view); previous = key; }
    const pixels = frame.data;
    for (let i = 0; i < pixels.length; i += 4) {
      if (!pixels[i+3]) continue;
      const x = normals[i], y = normals[i+1], z = normals[i+2], light = normals[i+3];
      const lon = Math.atan2(m[0]*x+m[1]*y+m[2]*z, m[6]*x+m[7]*y+m[8]*z);
      const lat = Math.asin(clamp(m[3]*x+m[4]*y+m[5]*z, -1, 1));
      const col = 8 + lon*8/pi, row = 4 - lat*8/pi;
      const ix = Math.min(15, Math.floor(col)), iy = Math.min(7, Math.floor(row));
      const tile = view.zoom > 1.35 && ready?.[iy*16 + ix];
      const data = tile ? tile.data : texture;
      const stride = tile ? 1024 : 2048;
      const u = tile ? 7.5 + (col-ix)*1008 : col*128 - .5;
      const v = tile ? 7.5 + (row-iy)*1008 : clamp(row*128 - .5,0,1022.999);
      const left = Math.floor(u), top = Math.floor(v), a = u - left, b = v - top;
      const j = 4*(stride*top + (left & (stride-1))), k = 4*(stride*top + ((left+1) & (stride-1)));
      const frost = Math.abs(lat) > 1.23 && data[j+2] > 142;
      for (let c = 0; c < 3; c++) {
        const row = data[j+c]*(1-a) + data[k+c]*a;
        const next = data[j+c+stride*4]*(1-a) + data[k+c+stride*4]*a;
        const tone = frost ? 1.19 : c === 0 ? 1.85 : c === 1 ? 1.4 : .96;
        pixels[i+c] = (row*(1-b) + next*b) * light * tone + 8 + c*4*(1-light);
      }
    }
    ctx.putImageData(frame, 0, 0);
  }
  return {draw, leave:layer.clear};
}
