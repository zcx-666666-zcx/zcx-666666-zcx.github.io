// USGS / IAU 行星地名表。编号、中文名、拉丁名、纬度、东经、中心点 MOLA 高程（米）、近看倍数、显示阈值。
export const places = [
  [6288, '水手谷', 'Valles Marineris', -14.0059, -58.5877, -4742, 3.2],
  [4453, '奥林帕斯山', 'Olympus Mons', 18.6528, -133.8025, 20046, 6],
  [5948, '塔尔西斯山群', 'Tharsis Montes', 1.5703, -112.5835, 12668, 3.3],
  [4324, '诺克提斯迷宫', 'Noctis Labyrinthus', -6.3625, -101.1889, 7183, 4.7],
  [2942, '卡塞谷', 'Kasei Valles', 25.1357, -62.8784, -2086, 3.4],
  [2432, '希腊平原', 'Hellas Planitia', -42.4301, 70.5025, -6072, 2.9],
  [1783, '埃律西昂山', 'Elysium Mons', 25.0232, 147.2138, 10317, 6.5],
  [6260, '乌托邦平原', 'Utopia Planitia', 46.7363, 117.5168, -4937, 2.6],
  [5796, '大瑟提斯高原', 'Syrtis Major Planum', 9.2007, 67.103, 397, 3.7],
  [2071, '盖尔陨石坑', 'Gale', -5.3672, 137.811, -449, 8],
  [14300, '杰泽罗陨石坑', 'Jezero', 18.4082, 77.6873, -2650, 8],
  [4754, '北极高原', 'Planum Boreum', 87.32, 54.96, -2545, 3.4],
  [4753, '南极高原', 'Planum Australe', -83.35, 157.7, 3241, 3.4],
  [371, '阿尔及尔平原', 'Argyre Planitia', -49.8406, -43.3098, -2701, 4.4],
  [336, '阿拉伯高地', 'Arabia Terra', 21.249, 5.7185, -1947, 2.5],
  [220, '亚马逊平原', 'Amazonis Planitia', 25.7461, -162.9128, -3841, 2.9],
  [4701, '弗勒格拉山脉', 'Phlegra Montes', 40.3967, 163.7142, -2745, 4.2],
  [394, '阿尔西亚山', 'Arsia Mons', -8.2571, -120.0925, 16324, 6.7, 1.6],
  [4620, '帕弗尼斯山', 'Pavonis Mons', 1.4801, -112.9624, 12845, 6.7, 1.6],
  [417, '艾斯克雷尔斯山', 'Ascraeus Mons', 11.9216, -104.0808, 17988, 6.7, 1.6],
  [2757, '伊乌斯峡谷', 'Ius Chasma', -7.2894, -84.3891, -592, 5.9, 1.8],
  [3812, '梅拉斯峡谷', 'Melas Chasma', -10.5178, -72.5387, -3144, 6.4, 1.8],
  [1000, '坎多尔峡谷', 'Candor Chasma', -6.5328, -70.7793, 1047, 6.4, 2.4],
  [2596, '惠更斯陨石坑', 'Huygens', -13.8819, 55.5817, 1282, 6.5, 1.4],
  [3091, '科罗廖夫陨石坑', 'Korolev', 72.7677, 164.584, -4514, 8, 1.6],
  [2289, '古谢夫陨石坑', 'Gusev', -14.5308, 175.5244, -1941, 8, 1.5],
  [2735, '伊希地平原', 'Isidis Planitia', 13.9357, 88.3772, -3794, 4.5, 1.7],
  [1109, '刻耳柏洛斯槽沟', 'Cerberus Fossae', 11.2766, 166.3738, -2737, 4.4, 1.6],
].map(([id, name, latin, lat, lon, height, zoom, minZoom = 1]) => {
  const a = lon*Math.PI/180, b = lat*Math.PI/180, r = 1 + height/3390000;
  const xyz = [Math.sin(a)*Math.cos(b)*r, Math.sin(b)*r, Math.cos(a)*Math.cos(b)*r];
  return {id, name, latin, lat, lon, zoom, minZoom, xyz};
});

const get = id => document.getElementById(id);
const degrees = (value,ends) => Math.abs(value).toFixed(1) + '°' + ends[value<0 ? 0 : 1];

export function makeAtlas(fly, wake) {
  const dialog = get('mars-viewer'), scale = get('mars-scale'), tags = get('mars-tags');
  const pins = get('mars-pins'), catalog = get('mars-catalog'), picker = get('mars-picker');
  const list = catalog.querySelector('.mars-list'), info = get('mars-readout');
  const zoomLabel = get('mars-whole'), plus = get('mars-in'), minus = get('mars-out');
  let current = null, cursor = -1;

  function showList(open) {
    catalog.hidden = !open;
    picker.setAttribute('aria-expanded', String(open));
    if (open) {
      const item = places[Math.max(0, cursor)].item;
      item.focus({preventScroll:true});
      item.scrollIntoView({block:'nearest'});
    } else if (catalog.contains(document.activeElement)) {
      picker.focus({preventScroll:true});
    }
  }
  function select(place) {
    showList(false);
    for (const p of places) {
      for (const el of [p.pin, p.item]) {
        if (p === place) el.setAttribute('aria-current','location');
        else el.removeAttribute('aria-current');
      }
    }
    current = place;
    cursor = places.indexOf(place);
    picker.querySelector('span').textContent = place ? place.name : '地貌目录';
    info.hidden = !place;
    get('mars-guide').hidden = !!place;
    info.textContent = place ? place.latin + ' · ' + degrees(place.lat,'SN') + '  ' + degrees(place.lon,'WE') : '';
  }
  for (const place of places) {
    const pin = document.createElement('button'), item = document.createElement('button');
    pin.type = item.type = 'button';
    pin.hidden = true;
    pin.title = place.latin;
    pin.appendChild(document.createElement('span')).textContent = place.name;
    item.textContent = place.name;
    item.appendChild(document.createElement('small')).textContent = place.latin;
    pin.onclick = item.onclick = () => fly(place);
    pins.append(pin);
    list.append(item);
    place.pin = pin;
    place.item = item;
  }

  function step(delta) {
    const start = cursor === -1 && delta < 0 ? 0 : cursor;
    fly(places[(start+delta+places.length)%places.length]);
  }
  get('mars-prev').onclick = () => step(-1);
  get('mars-next').onclick = () => step(1);
  picker.onclick = () => showList(catalog.hidden);
  tags.onclick = () => {
    pins.hidden = !pins.hidden;
    get('mars-guide').querySelector('.pin-hint').hidden = pins.hidden;
    tags.setAttribute('aria-pressed',String(!pins.hidden));
    wake();
  };
  dialog.addEventListener('pointerdown', event => {
    if (!catalog.hidden && !event.target.closest('#mars-catalog,#mars-picker')) showList(false);
  });
  dialog.addEventListener('cancel', event => {
    if (!catalog.hidden) { event.preventDefault(); showList(false); }
  });
  dialog.addEventListener('keydown', event => {
    if (catalog.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      showList(false);
    }
  });

  function render(m, {cx,cy,r,w,h,zoom}) {
    const zoomText = zoom.toFixed(1) + '×';
    if (zoomLabel.textContent !== zoomText) zoomLabel.textContent = zoomText;
    const first = zoom <= 1.00001, last = zoom >= 7.99999;
    if ((first && document.activeElement === minus) || (last && document.activeElement === plus)) {
      zoomLabel.focus({preventScroll:true});
    }
    if (minus.disabled !== first) minus.disabled = first;
    if (plus.disabled !== last) plus.disabled = last;
    const km = [2000,1000,500,200,100,50,20,10].find(d => d*r/3390 < (w < 500 ? 88 : 108)) || 10;
    const caption = km + ' km';
    if (scale.textContent !== caption) scale.textContent = caption;
    scale.style.width = (km*r/3390) + 'px';
    if (pins.hidden) return;
    const small = w <= 760, short = h <= 510;
    const top = short ? 76 : small ? 84 : 102;
    const bottom = h - (short ? 90 : small ? 156 : 136);
    const limit = small || short ? 4 : 7;
    const used = [], visible = new Set();
    const group = current?.id === 5948 && zoom >= 1.6;
    let order = current ? [current, ...places.filter(p => p !== current)] : places;
    if (group) {
      const peaks = [394,4620,417];
      order = [...places.filter(p => peaks.includes(p.id)), ...places.filter(p => !peaks.includes(p.id))];
    }
    // 将地名中心投到球面。剔除背面和边缘的点，优先保留正在查看的地点。
    for (const place of order) {
      if (used.length === limit) break;
      if (place !== current && place.minZoom > zoom) continue;
      if (place.id === 5948 && zoom >= 1.6) continue;
      const [x,y,z] = place.xyz;
      if (m[2]*x+m[5]*y+m[8]*z < .13) continue;
      const sx = Math.round(cx + r*(m[0]*x+m[3]*y+m[6]*z));
      const sy = Math.round(cy - r*(m[1]*x+m[4]*y+m[7]*z));
      if (sy < top || sy > bottom || sx < 14 || sx > w-14) continue;
      const width = place.name.length*(small ? 12 : 13) + 20;
      // 选中的标牌沿引线移开，火山口与谷底仍能完整看见。
      const focused = current === place && zoom > 1.4 && sy > top + 52;
      const space = Math.max(sx, w-sx) - width - 10;
      const offset = focused ? Math.max(22, Math.min(52, space)) : 18;
      const yLabel = sy - (focused ? 52 : 0);
      const preferLeft = focused ? sx > w-width-offset-10 : sx < cx-2;
      for (const left of [preferLeft, !preferLeft]) {
        const start = left ? sx-width-offset : sx+offset;
        const lo = Math.min(start, sx-8), hi = Math.max(start+width, sx+8);
        if (lo < 8 || hi > w-8 || used.some(b => sy+43>b.yLabel && yLabel-43<b.sy && b.hi+12>lo && b.lo-12<hi)) continue;
        const button = place.pin;
        button.style.transform = 'translate(' + start + 'px,' + (yLabel-20) + 'px)';
        button.style.width = width + 'px';
        button.classList.toggle('left', left);
        button.classList.toggle('focus-pin', focused);
        if (focused) button.style.setProperty('--lead', offset + 'px');
        used.push({lo,hi,sy,yLabel});
        visible.add(place);
        break;
      }
    }
    for (const p of places) p.pin.hidden = !visible.has(p);
  }
  return {render, select, get selected() { return current; }, get browsing() { return !catalog.hidden; }};
}
