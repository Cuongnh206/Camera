'use strict';
const $ = id => document.getElementById(id);
const video = $('video'), overlay = $('overlay'), stage = $('stage'), frame = $('frame'), shutter = $('shutter');

/* ---------- Lưu trữ cục bộ ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('dauanh.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('dauanh.' + k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem('dauanh.' + k); } catch {} }
};
const opts = Object.assign({ time: true, address: true, coords: true, logo: true, mirror: true, autoSave: true }, store.get('opts', {}));
let note = store.get('note', '');
let logoImg = null, logoVersion = 0;

/* ---------- Trạng thái ---------- */
let mode = 'photo', facing = 'environment', stream = null, camToken = 0, ready = false, starting = false;
let recorder = null, recording = null, capturing = false;

/* ---------- Thông báo lỗi ---------- */
const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
let retryAction = null, errorKind = '';
function showError(kind, title, text, steps, retry) {
  errorKind = kind; retryAction = retry;
  $('errTitle').textContent = title;
  $('errText').textContent = text;
  $('errSteps').replaceChildren(...steps.map(s => Object.assign(document.createElement('li'), { textContent: s })));
  $('errorCard').hidden = false;
  $('loading').hidden = true;
}
function hideError(kind) { if (!kind || errorKind === kind) { $('errorCard').hidden = true; errorKind = ''; } }
$('errClose').onclick = () => {
  const wasCam = errorKind === 'cam'; hideError();
  if (wasCam && gpsBlocked) gpsDenied();   // còn lỗi GPS thì hiện tiếp
};
$('errRetry').onclick = () => { const r = retryAction; hideError(); r && r(); };

function permissionSteps(what) {
  if (what === 'gps') return [
    'Mở Cài đặt → Quyền riêng tư & Bảo mật → Dịch vụ định vị và bật Dịch vụ định vị.',
    'Cũng trong màn hình đó, chọn "Trang web Safari" → "Khi dùng ứng dụng", bật "Vị trí chính xác".',
    'Nếu đang mở bằng Safari: bấm nút trang (aA) ở thanh địa chỉ → Cài đặt trang web → Vị trí → Cho phép.',
    'Quay lại đây và bấm "Thử lại". Nếu vẫn bị chặn, đóng hẳn ứng dụng rồi mở lại.'
  ];
  return [
    'Mở Cài đặt → Ứng dụng → Safari (iOS cũ: Cài đặt → Safari).',
    'Kéo xuống "Cài đặt cho trang web" → ' + what + ' → chọn "Hỏi" hoặc "Cho phép".',
    'Nếu đang mở bằng Safari: bấm nút trang (aA) ở thanh địa chỉ → Cài đặt trang web → ' + what + ' → Cho phép.',
    'Quay lại đây và bấm "Thử lại". Nếu vẫn bị chặn, đóng hẳn ứng dụng rồi mở lại.'
  ];
}

function cameraError(err, withAudio) {
  const name = err && err.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    const what = withAudio ? 'Camera và Micrô' : 'Camera';
    showError('cam', 'Chưa được phép dùng ' + what, 'Bạn (hoặc iPhone) đã từ chối quyền truy cập. Cách bật lại:', permissionSteps(what), startCamera);
  } else if (name === 'NotFoundError') {
    showError('cam', 'Không tìm thấy camera hoặc micro', 'Thiết bị không có camera/micro phù hợp.', [], startCamera);
  } else if (name === 'NotReadableError' || name === 'AbortError') {
    showError('cam', 'Camera đang bận', 'Hãy đóng ứng dụng khác đang dùng camera/micro (cuộc gọi, Zoom…) rồi thử lại.', [], startCamera);
  } else {
    showError('cam', 'Không mở được camera', (err && err.message) || 'Lỗi không xác định.', [], startCamera);
  }
}

/* ---------- Các ống kính ---------- */
let cams = [], camId = null, activeId = '', zoomRange = null, zoomHalf = false;
// Tên camera do iOS đặt theo ngôn ngữ máy, nên nhận diện cả tiếng Anh lẫn tiếng Việt.
function describeCam(d, i) {
  const label = d.label || 'Camera ' + (i + 1);
  let side = d.getCapabilities?.().facingMode?.[0];
  if (side !== 'user' && side !== 'environment') side = /front|trước/i.test(label) ? 'user' : /back|rear|sau/i.test(label) ? 'environment' : '';
  const kind = /desk|bàn/i.test(label) ? 'other'
    : /dual|triple|kép|bộ ba/i.test(label) ? 'combo'
    : /ultra|siêu rộng/i.test(label) ? 'ultra'
    : /tele|chụp xa/i.test(label) ? 'tele' : 'wide';
  return { id: d.deviceId, label, side, kind };
}
async function listCams() {
  try {
    const list = await navigator.mediaDevices.enumerateDevices();
    cams = list.filter(d => d.kind === 'videoinput' && d.deviceId).map(describeCam);
  } catch { cams = []; }
}
// Camera chính (1×): chỉ chọn khi nhận ra chắc chắn đúng một cái.
function mainCam(side) {
  const found = cams.filter(c => c.side === side && c.kind === 'wide');
  return found.length === 1 ? found[0] : null;
}
function pickCam(id) {
  const c = cams.find(x => x.id === id);
  if (!c || recording) return;
  camId = id; zoomHalf = false;
  if (c.side) facing = c.side;
  startCamera();
}
async function setZoom(half) {
  try {
    await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ zoom: half ? Math.max(0.5, zoomRange.min) : 1 }] });
    zoomHalf = half; renderLenses();
  } catch { toast('Camera này không đổi được mức zoom.'); }
}
function renderLenses() {
  const mine = cams.filter(c => c.side === facing);
  const main = mainCam(facing), ultra = mine.find(c => c.kind === 'ultra');
  const items = [];
  const add = (text, on, act) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text, className: on ? 'on' : '', disabled: starting || !!recording });
    b.onclick = () => { if (!on) act(); };
    items.push(b);
  };
  const byZoom = !ultra && zoomRange && zoomRange.min < 1;
  if (ultra) add(facing === 'user' ? 'Rộng' : '0.5×', activeId === ultra.id, () => pickCam(ultra.id));
  else if (byZoom) add('0.5×', zoomHalf, () => setZoom(true));
  const others = mine.filter(c => c.kind === 'tele');
  const onOther = activeId === ultra?.id || others.some(c => c.id === activeId);
  add('1×', byZoom ? !zoomHalf : main ? activeId === main.id : !onOther,
    () => byZoom ? setZoom(false) : main ? pickCam(main.id) : (camId = null, startCamera()));
  others.forEach((c, i) => add(others.length > 1 ? 'Tele ' + (i + 1) : 'Tele', activeId === c.id, () => pickCam(c.id)));
  $('lenses').replaceChildren(...items);
  // Danh sách đầy đủ: máy có camera nào thì hiện camera đó.
  const sel = $('allCams');
  sel.hidden = cams.length < 2; sel.disabled = starting || !!recording;
  sel.replaceChildren(new Option(`Tất cả (${cams.length})`, ''), ...cams.map(c => new Option((c.id === activeId ? '✓ ' : '') + c.label, c.id)));
}
$('allCams').onchange = e => pickCam(e.target.value);

/* ---------- Camera ---------- */
function stopStream() {
  if (stream) stream.getTracks().forEach(t => { t.onended = null; t.stop(); });
  stream = null; video.srcObject = null;
}
function updateShutter() {
  shutter.disabled = !(recording || (ready && !capturing));
  shutter.className = (mode === 'video' ? 'video' : '') + (recording ? ' recording' : '');
  $('flipBtn').disabled = starting || !!recording;
  renderLenses();
  document.querySelectorAll('#modes button').forEach(b => {
    b.classList.toggle('on', b.dataset.mode === mode);
    b.disabled = !!recording;
  });
}
async function startCamera() {
  const token = ++camToken;
  ready = false; starting = true; padded = false; stopStream(); frame.style.visibility = 'hidden'; hideError('cam'); $('loading').hidden = false; updateShutter();
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    starting = false; updateShutter();
    showError('cam', 'Trình duyệt không cho mở camera',
      'Hãy mở đường dẫn https:// bằng Safari (không mở trong Zalo, Facebook, Messenger).', [], () => location.reload());
    return;
  }
  const withAudio = mode === 'video';
  // 1080p cho cả ảnh và video: xin 4K làm khung hình trên iPhone thật bị thu nhỏ giữa viền đen.
  const size = { width: { ideal: 1920 }, height: { ideal: 1080 } };
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { ...(camId ? { deviceId: { exact: camId } } : { facingMode: { ideal: facing } }), ...size }, audio: withAudio });
    if (token !== camToken) { s.getTracks().forEach(t => t.stop()); return; }
    stream = s; video.srcObject = s;
    video.muted = true;
    await video.play().catch(() => {});
    if (!video.videoWidth) await new Promise((ok, fail) => {
      video.addEventListener('loadedmetadata', ok, { once: true });
      setTimeout(() => fail(new Error('Camera không trả về hình ảnh.')), 8000);
    });
    if (token !== camToken) return;
    await listCams();
    if (token !== camToken) return;
    const track = s.getVideoTracks()[0];
    activeId = track.getSettings().deviceId || camId || '';
    // Mặc định iPhone có thể mở camera ghép hoặc góc siêu rộng: chuyển về đúng camera chính.
    const main = mainCam(facing);
    if (!camId && main && activeId && main.id !== activeId) { camId = main.id; return startCamera(); }
    zoomRange = track.getCapabilities?.().zoom || null; zoomHalf = false;
    s.getTracks().forEach(t => { t.onended = () => { if (!document.hidden && token === camToken) { stopRecording(); startCamera(); } }; });
    
    ready = true; starting = false; $('loading').hidden = true; frame.style.visibility = '';
    layout(); updateShutter();
  } catch (err) {
    if (token !== camToken) return;
    if (camId && err.name !== 'NotAllowedError') { camId = null; return startCamera(); }
    starting = false; stopStream(); $('loading').hidden = true; updateShutter();
    cameraError(err, withAudio);
  }
}

/* ---------- GPS + địa chỉ ---------- */
let pos = null, watchId = null, gpsBlocked = false;
let address = '', addressAt = null, geoBusy = false, geoNext = 0, geocoderUrl = 'https://nominatim.openstreetmap.org/reverse';
const geoCache = store.get('geocache', {});
fetch('config.json', { cache: 'no-store' }).then(r => r.json()).then(c => { if (c.geocoderUrl) geocoderUrl = c.geocoderUrl; }).catch(() => {});

function distance(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos((a.lat + b.lat) / 2 * rad), y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * R;
}
function setGps(text, cls) { $('gpsText').textContent = text; $('gpsDot').className = cls || ''; }

function startGps() {
  if (!navigator.geolocation) { setGps('Không có GPS', 'bad'); return; }
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  setGps('Đang tìm GPS…');
  watchId = navigator.geolocation.watchPosition(p => {
    pos = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() };
    gpsBlocked = false; hideError('gps');
    setGps('GPS ±' + Math.round(pos.acc) + ' m', 'ok');
    reverseGeocode();
  }, err => {
    if (err.code === 1) {
      gpsBlocked = true;
      pos = null; address = ''; addressAt = null;
      setGps('GPS bị tắt – bấm để xem', 'bad');
      gpsDenied();
    } else if (!pos) setGps('Chưa có tín hiệu GPS', 'bad');
  }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
}
function gpsDenied() {
  if (errorKind === 'cam') return;   // lỗi camera quan trọng hơn
  showError('gps', 'Chưa được phép dùng Vị trí', 'Ảnh vẫn chụp được nhưng sẽ không có địa chỉ và tọa độ. Cách bật lại:', permissionSteps('gps'), startGps);
}

function shortAddress(data) {
  return String(data.display_name || '').split(',').map(s => s.trim())
    .filter(s => s && s !== 'Việt Nam' && !/^\d{5,6}$/.test(s)).join(', ');
}
// Chính sách Nominatim: tối đa 1 yêu cầu/giây, có cache, không gọi định kỳ.
// Ở đây chỉ gọi khi đã di chuyển > 40 m và cách lần gọi trước ít nhất 10 giây.
async function reverseGeocode() {
  if (!pos || !opts.address || geoBusy) return;
  if (addressAt && distance(addressAt, pos) < 40) return;
  const here = { lat: pos.lat, lon: pos.lon };
  const key = here.lat.toFixed(4) + ',' + here.lon.toFixed(4);
  if (geoCache[key]) { address = geoCache[key]; addressAt = here; return; }
  if (Date.now() < geoNext) return;
  geoBusy = true; geoNext = Date.now() + 10000;
  try {
    const url = new URL(geocoderUrl);
    url.search = new URLSearchParams({ format: 'jsonv2', lat: here.lat.toFixed(6), lon: here.lon.toFixed(6), zoom: '18', 'accept-language': 'vi' });
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 10000);
    const res = await fetch(url, { signal: ctl.signal }); clearTimeout(timer);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = shortAddress(await res.json());
    if (text) {
      address = text; addressAt = here; geoCache[key] = text;
      const keys = Object.keys(geoCache); if (keys.length > 200) delete geoCache[keys[0]];
      store.set('geocache', geoCache);
    }
  } catch { geoNext = Date.now() + 30000; }
  finally { geoBusy = false; }
}
setInterval(reverseGeocode, 5000);   // chỉ để thử lại khi lỗi; các điều kiện ở trên chặn gọi thừa

/* ---------- Watermark ---------- */
const DAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const pad = n => String(n).padStart(2, '0');

// Rút gọn cho vừa một, hai dòng: chi tiết nhất + xã/phường + tỉnh/thành, viết tắt đơn vị.
function compactAddress(text) {
  let p = text.split(', ');
  if (p.length > 3) p = [p[0], p[p.length - 2], p[p.length - 1]];
  return p.map(s => s.replace(/^Tỉnh /, '').replace(/^Thành phố /, 'TP. ').replace(/^Phường /, 'P. ').replace(/^Đường /, 'Đ. ')).join(', ');
}
function stampData(live) {
  const d = new Date();
  // Không đóng địa chỉ cũ nếu đã đi xa hơn 100 m so với nơi tra cứu.
  const fresh = pos && address && addressAt && distance(addressAt, pos) < 100;
  return {
    time: opts.time ? `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` : '',
    date: opts.time ? `${DAYS[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : '',
    note: note.trim(),
    address: !opts.address ? '' : fresh ? compactAddress(address) : (live && pos ? 'Đang xác định địa chỉ…' : ''),
    osm: !!(opts.address && fresh),
    coords: opts.coords && pos ? `${Math.abs(pos.lat).toFixed(5)}°${pos.lat >= 0 ? 'B' : 'N'}, ${Math.abs(pos.lon).toFixed(5)}°${pos.lon >= 0 ? 'Đ' : 'T'}` : '',
    logo: opts.logo && logoImg ? logoVersion : 0
  };
}

function wrap(ctx, text, maxW) {
  const lines = []; let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > maxW) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

// Mọi kích thước tính theo cạnh ngắn của khung -> giống nhau ở màn hình xem, ảnh và video, dọc hay ngang.
function drawStamp(ctx, w, h, data) {
  const u = Math.min(w, h) / 390, m = 14 * u;
  const maxW = Math.min(w - m * 2 - 12 * u, 340 * u);
  const font = (size, weight) => `${weight} ${size * u}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  const rows = [];
  const add = (text, size, weight, color) => {
    if (!text) return;
    ctx.font = font(size, weight);
    for (const t of wrap(ctx, text, maxW)) rows.push({ t, size, weight, color });
  };
  add(data.time, 22, 700, '#fff');
  add(data.date, 12, 600, '#fff');
  add(data.note, 13, 700, '#ffd60a');
  add(data.address, 11.5, 500, '#fff');
  add(data.coords, 10, 500, '#fff');
  if (data.osm) add('© OpenStreetMap', 8, 400, 'rgba(255,255,255,.8)');

  ctx.save();
  ctx.textBaseline = 'top'; ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(0,0,0,.85)'; ctx.shadowBlur = 4 * u; ctx.shadowOffsetX = ctx.shadowOffsetY = u;
  const total = rows.reduce((s, r) => s + r.size * 1.3 * u, 0);
  if (rows.length) {
    let y = h - m - total;
    ctx.fillStyle = '#ffd60a';
    ctx.fillRect(m, y + 2 * u, 3 * u, total - 4 * u);
    for (const r of rows) {
      ctx.font = font(r.size, r.weight); ctx.fillStyle = r.color;
      ctx.fillText(r.t, m + 11 * u, y + r.size * 0.12 * u, maxW);
      y += r.size * 1.3 * u;
    }
  }
  if (data.logo && logoImg) {
    const k = Math.min(96 * u / logoImg.naturalWidth, 72 * u / logoImg.naturalHeight);
    const lw = logoImg.naturalWidth * k, lh = logoImg.naturalHeight * k;
    ctx.drawImage(logoImg, w - m - lw, m, lw, lh);
  }
  ctx.restore();
}

// Vẽ khung hình vào canvas, giữ đúng tỷ lệ (không méo kể cả khi xoay máy giữa chừng).
// Một số iPhone trả khung hình có viền đen cả 4 phía: ảnh thật chỉ nằm giữa,
// mỗi chiều bằng (cạnh ngắn / cạnh dài) của khung. Nhận ra đúng mẫu đó thì cắt bỏ.
let padded = false;
const probe = document.createElement('canvas');
function detectPadding() {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!ready || !vw || vw === vh) return;
  const s = Math.min(vw, vh) / Math.max(vw, vh);
  const pw = probe.width = Math.round(vw * 160 / Math.max(vw, vh)), ph = probe.height = Math.round(vh * 160 / Math.max(vw, vh));
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(video, 0, 0, pw, ph);
  const px = ctx.getImageData(0, 0, pw, ph).data;
  const x0 = pw * (1 - s) / 2, y0 = ph * (1 - s) / 2;
  let outerLit = 0, innerLit = 0, inner = 0;
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const i = (y * pw + x) * 4, lit = Math.max(px[i], px[i + 1], px[i + 2]) > 5;
    if (x < x0 - 2 || x > pw - x0 + 1 || y < y0 - 2 || y > ph - y0 + 1) { if (lit) outerLit++; }
    else if (x > x0 + 1 && x < pw - x0 - 2 && y > y0 + 1 && y < ph - y0 - 2) { inner++; if (lit) innerLit++; }
  }
  // Cảnh tối đen thì giữ nguyên kết luận cũ.
  const next = outerLit ? false : innerLit > inner * 0.2 ? true : padded;
  if (next !== padded) { padded = next; layout(); }
}
setInterval(detectPadding, 500);
// Vùng ảnh thật trong khung hình camera.
function contentRect() {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!padded) return { x: 0, y: 0, w: vw, h: vh };
  const s = Math.min(vw, vh) / Math.max(vw, vh);
  return { x: Math.ceil(vw * (1 - s) / 2) + 1, y: Math.ceil(vh * (1 - s) / 2) + 1, w: Math.floor(vw * s) - 3, h: Math.floor(vh * s) - 3 };
}
// Phần đang hiện trên màn hình: cắt giữa vùng ảnh thật theo tỷ lệ khung xem.
function cropRect() {
  const r = contentRect(), a = (frame.clientWidth / frame.clientHeight) || r.w / r.h;
  const w = r.w / r.h > a ? Math.round(r.h * a) : r.w, h = r.w / r.h > a ? r.h : Math.round(r.w / a);
  return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h };
}
function drawVideo(ctx, w, h, mirror) {
  if (!video.videoWidth) return null;
  const c = cropRect(), vw = c.w, vh = c.h;
  const k = Math.min(w / vw, h / vh), dw = vw * k, dh = vh * k, x = (w - dw) / 2, y = (h - dh) / 2;
  ctx.save();
  if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.drawImage(video, c.x, c.y, c.w, c.h, x, y, dw, dh);
  ctx.restore();
  return { x, y, w: dw, h: dh };
}

/* ---------- Khung xem trực tiếp ---------- */
let lastKey = '';
function layout() {
  const w = stage.clientWidth, h = stage.clientHeight, dpr = window.devicePixelRatio || 1;
  frame.style.width = w + 'px'; frame.style.height = h + 'px';
  overlay.width = Math.round(w * dpr); overlay.height = Math.round(h * dpr);
  view.width = overlay.width; view.height = overlay.height;
  if (video.videoWidth) {
    const r = contentRect();
    $('camInfo').textContent = `Khung camera ${video.videoWidth}×${video.videoHeight}, vùng ảnh ${r.w}×${r.h}, xem ${w}×${h}`;
  }
  lastKey = ''; renderPreview();
}
const view = $('view'), viewCtx = view.getContext('2d', { alpha: false });
function paintView() {
  if (ready && view.width && !document.hidden) drawVideo(viewCtx, view.width, view.height, facing === 'user' && opts.mirror);
  requestAnimationFrame(paintView);
}
requestAnimationFrame(paintView);
function renderPreview() {
  if (!overlay.width) return;
  const data = stampData(true), key = JSON.stringify(data);
  if (key === lastKey) return;
  lastKey = key;
  const ctx = overlay.getContext('2d');
  ctx.clearRect(0, 0, overlay.width, overlay.height);
  drawStamp(ctx, overlay.width, overlay.height, data);
}
setInterval(renderPreview, 200);
new ResizeObserver(layout).observe(stage);
video.addEventListener('resize', layout);   // iOS đổi videoWidth/Height khi xoay

/* ---------- Chụp ảnh ---------- */
const stampName = ext => { const d = new Date(); return `DauAnh_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.${ext}`; };
function takePhoto() {
  if (!ready || capturing || !video.videoWidth) return;
  capturing = true; updateShutter();
  const c = document.createElement('canvas');
  const crop = cropRect();
  c.width = crop.w; c.height = crop.h;
  const ctx = c.getContext('2d');
  drawVideo(ctx, c.width, c.height, facing === 'user' && opts.mirror);
  drawStamp(ctx, c.width, c.height, stampData(false));
  const url = c.toDataURL('image/jpeg', 0.95);
  c.width = c.height = 0;   // trả bộ nhớ canvas cho iOS
  capturing = false; updateShutter();
  if (url.length < 100) return toast('Không tạo được ảnh, hãy thử lại.');
  const bytes = atob(url.slice(url.indexOf(',') + 1)), data = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) data[i] = bytes.charCodeAt(i);
  showResult(new File([data], stampName('jpg'), { type: 'image/jpeg' }));
}

/* ---------- Chụp nét bằng camera gốc của iPhone ---------- */
$('hdBtn').onclick = () => $('hdInput').click();
$('hdInput').onchange = async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  // Dấu ghi giờ và vị trí hiện tại, nên chỉ nhận ảnh vừa chụp.
  if (Date.now() - file.lastModified > 120000) return toast('Chỉ đóng dấu ảnh vừa chụp.');
  const data = stampData(false), url = URL.createObjectURL(file);
  toast('Đang đóng dấu ảnh…');
  try {
    const img = new Image(); img.src = url; await img.decode();
    // iOS giới hạn canvas khoảng 16 triệu điểm ảnh.
    const k = Math.min(1, Math.sqrt(16e6 / (img.naturalWidth * img.naturalHeight)));
    const c = document.createElement('canvas');
    c.width = Math.floor(img.naturalWidth * k); c.height = Math.floor(img.naturalHeight * k);
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, c.width, c.height);
    drawStamp(ctx, c.width, c.height, data);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.95));
    c.width = c.height = 0;
    if (!blob) throw new Error('empty');
    showResult(new File([blob], stampName('jpg'), { type: 'image/jpeg' }));
  } catch { toast('Không xử lý được ảnh này, hãy thử lại.'); }
  finally { URL.revokeObjectURL(url); }
};

/* ---------- Quay video ---------- */
function pickMime() {
  if (!window.MediaRecorder) return null;
  const ok = t => MediaRecorder.isTypeSupported(t);
  if (ok('video/mp4')) return ok('video/mp4;codecs=avc1,mp4a.40.2') ? 'video/mp4;codecs=avc1,mp4a.40.2' : 'video/mp4';
  return ['video/webm;codecs=vp8,opus', 'video/webm'].find(ok) ?? null;
}
let wakeLock = null;
function startRecording() {
  if (!ready || recording || !stream) return;
  if (!stream.getAudioTracks().some(t => t.readyState === 'live')) return startCamera();
  const mime = pickMime();
  const canvas = document.createElement('canvas');
  if (mime === null || !canvas.captureStream) return toast('Phiên bản iOS này chưa hỗ trợ quay video trong trình duyệt. Hãy cập nhật iOS.');

  // Cố định kích thước trong suốt lần quay (tối đa 1920 px, số chẵn cho bộ mã hóa).
  const crop = cropRect(), k = Math.min(1, 1920 / Math.max(crop.w, crop.h));
  canvas.width = Math.round(crop.w * k / 2) * 2;
  canvas.height = Math.round(crop.h * k / 2) * 2;
  // Safari cần canvas nằm trong trang thì captureStream mới cấp khung hình ổn định.
  canvas.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d', { alpha: false });
  const layer = document.createElement('canvas'); const lctx = layer.getContext('2d');
  const mirror = facing === 'user' && opts.mirror;
  const rec = { canvas, raf: 0, key: '', chunks: [], start: Date.now(), done: false };

  const draw = () => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const r = drawVideo(ctx, canvas.width, canvas.height, mirror);
    if (r) {
      // Lớp chữ chỉ vẽ lại khi nội dung đổi -> đỡ nóng máy.
      const data = stampData(false), key = JSON.stringify(data) + Math.round(r.w) + 'x' + Math.round(r.h);
      if (key !== rec.key) {
        rec.key = key; layer.width = Math.round(r.w); layer.height = Math.round(r.h);
        drawStamp(lctx, layer.width, layer.height, data);
      }
      ctx.drawImage(layer, r.x, r.y);
    }
    const s = Math.floor((Date.now() - rec.start) / 1000);
    $('recTime').textContent = pad(Math.floor(s / 60)) + ':' + pad(s % 60);
    rec.raf = requestAnimationFrame(draw);
  };

  try {
    draw();
    const out = canvas.captureStream(30);
    stream.getAudioTracks().forEach(t => out.addTrack(t));
    rec.track = out.getVideoTracks()[0];
    recorder = new MediaRecorder(out, { ...(mime && { mimeType: mime }), videoBitsPerSecond: 8e6, audioBitsPerSecond: 128e3 });
    const r = recorder;
    r.ondataavailable = e => { if (e.data && e.data.size) rec.chunks.push(e.data); };
    r.onerror = () => { toast('Lỗi khi quay video.'); stopRecording(); };
    r.onstop = () => {
      finishRecording(rec);
      const type = (r.mimeType || mime || 'video/mp4').split(';')[0];
      const blob = new Blob(rec.chunks, { type });
      if (!blob.size) return toast('Video trống, hãy quay lại.');
      const ext = type.includes('mp4') ? 'mp4' : 'webm';
      showResult(new File([blob], stampName(ext), { type }));
    };
    r.start();
    recording = rec;
    $('recBadge').hidden = false; $('settingsBtn').hidden = true; $('hdBtn').hidden = true;
    navigator.wakeLock?.request('screen').then(l => { if (recording) wakeLock = l; else l.release(); }).catch(() => {});
  } catch (err) {
    finishRecording(rec);
    toast('Không quay được: ' + err.message);
  }
  updateShutter();
}
function finishRecording(rec) {
  if (rec.done) return;
  rec.done = true;
  cancelAnimationFrame(rec.raf); rec.track?.stop(); rec.canvas.remove();
  if (recording === rec) recording = null;
  $('recBadge').hidden = true; $('settingsBtn').hidden = false; $('hdBtn').hidden = false;
  wakeLock?.release().catch(() => {}); wakeLock = null;
  updateShutter();
}
function stopRecording() {
  if (!recording) return;
  const rec = recording; recording = null;
  cancelAnimationFrame(rec.raf);
  if (recorder && recorder.state !== 'inactive') recorder.stop(); else finishRecording(rec);
  updateShutter();
}

/* ---------- Thư viện trong app + Lưu / Chia sẻ ---------- */
// Trang web không được tự ghi vào app Ảnh, nên giữ 20 mục gần nhất trong app để lưu lúc nào cũng được.
const MAX_SHOTS = 20;
let shots = [], current = 0, resultFile = null, resultUrl = '', thumbUrl = '';
const dbReady = new Promise(ok => {
  try {
    const req = indexedDB.open('dauanh', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('shots', { keyPath: 'id' });
    req.onsuccess = () => ok(req.result); req.onerror = () => ok(null);
  } catch { ok(null); }
});
async function dbRun(mode, run) {
  const db = await dbReady; if (!db) return false;
  return new Promise(ok => {
    try {
      const tx = db.transaction('shots', mode), req = run(tx.objectStore('shots'));
      tx.oncomplete = () => ok(req.result ?? true); tx.onerror = tx.onabort = () => ok(false);
    } catch { ok(false); }
  });
}
function updateThumb() {
  if (thumbUrl) URL.revokeObjectURL(thumbUrl);
  thumbUrl = '';
  const btn = $('galleryBtn'), first = shots[0];
  if (first && first.file.type.startsWith('image')) {
    thumbUrl = URL.createObjectURL(first.file);
    btn.replaceChildren(Object.assign(new Image(), { src: thumbUrl, alt: '' }));
  } else btn.textContent = first ? 'Video' : 'Thư viện';
}
async function addShot(file) {
  const shot = { id: Date.now(), file };
  shots.unshift(shot); updateThumb(); offerSave(file);
  const saved = await dbRun('readwrite', s => s.put({ id: shot.id, blob: file, name: file.name, type: file.type }));
  if (!saved) toast('Không giữ được trong thư viện app. Hãy bấm Lưu / Chia sẻ ngay.');
  while (shots.length > MAX_SHOTS) { const old = shots.pop(); dbRun('readwrite', s => s.delete(old.id)); }
}
function releasePreview() {
  $('preview').replaceChildren();
  if (resultUrl) URL.revokeObjectURL(resultUrl);
  resultUrl = ''; resultFile = null;
}
function showShot(i) {
  releasePreview();
  if (!shots.length) { $('result').hidden = true; return; }
  current = Math.max(0, Math.min(i, shots.length - 1));
  const file = resultFile = shots[current].file;
  resultUrl = URL.createObjectURL(file);
  const isVideo = file.type.startsWith('video');
  const el = document.createElement(isVideo ? 'video' : 'img');
  if (isVideo) { el.controls = true; el.playsInline = true; el.setAttribute('playsinline', ''); el.preload = 'metadata'; }
  el.src = resultUrl;
  $('preview').replaceChildren(el);
  const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
  $('shareBtn').hidden = !canShare;
  let info = canShare ? `Để đưa vào app Ảnh: bấm "Lưu / Chia sẻ" rồi chọn "${isVideo ? 'Lưu video' : 'Lưu hình ảnh'}".` : 'Máy không hỗ trợ bảng chia sẻ, hãy bấm "Tải xuống".';
  if (file.type.includes('webm')) info += ' Video WebM không lưu được vào Ảnh; hãy lưu vào Tệp.';
  $('resultInfo').textContent = info + ` App giữ ${MAX_SHOTS} mục gần nhất.`;
  $('shotPos').textContent = `${current + 1}/${shots.length}`;
  $('prevBtn').disabled = current === 0; $('nextBtn').disabled = current === shots.length - 1;
  $('downloadBtn').href = resultUrl; $('downloadBtn').download = file.name;
  $('result').hidden = false;
}
const showResult = file => addShot(file);
// Mở thẳng bảng chia sẻ. Nếu iOS không cho (đã qua lâu sau cú chạm) thì hiện màn hình có nút Lưu.
function offerSave(file) {
  if (!opts.autoSave || !(navigator.canShare && navigator.canShare({ files: [file] }))) return showShot(0);
  navigator.share({ files: [file] }).catch(e => {
    if (e.name === 'AbortError') toast('Chưa lưu vào Ảnh. Mục này vẫn nằm trong Thư viện của app.');
    else showShot(0);
  });
}
$('galleryBtn').onclick = () => shots.length ? showShot(0) : toast('Chưa có ảnh nào. Bấm nút tròn để chụp.');
$('prevBtn').onclick = () => showShot(current - 1);
$('nextBtn').onclick = () => showShot(current + 1);
$('deleteBtn').onclick = () => {
  if (!shots[current] || !confirm('Xóa mục này khỏi thư viện của app?')) return;
  const [old] = shots.splice(current, 1);
  dbRun('readwrite', s => s.delete(old.id)); updateThumb(); showShot(current);
};
$('discardBtn').onclick = () => { $('result').hidden = true; releasePreview(); };
// Gọi share ngay trong cú chạm (iOS bắt buộc), chỉ gửi file để hiện mục "Lưu hình ảnh/video".
$('shareBtn').onclick = () => {
  if (!resultFile) return;
  navigator.share({ files: [resultFile] }).catch(e => { if (e.name !== 'AbortError') toast('Không chia sẻ được, hãy bấm "Tải xuống".'); });
};
dbRun('readonly', s => s.getAll()).then(rows => {
  if (!Array.isArray(rows)) return;
  const old = rows.sort((a, b) => b.id - a.id).map(r => ({ id: r.id, file: new File([r.blob], r.name, { type: r.type }) }));
  shots = shots.concat(old.filter(o => !shots.some(n => n.id === o.id)));
  updateThumb();
});

/* ---------- Logo ---------- */
function setLogo(dataUrl) {
  return new Promise(ok => {
    const img = new Image();
    img.onload = () => {
      logoImg = img; logoVersion++;
      lastKey = ''; ok(true);
    };
    img.onerror = () => ok(false);
    img.src = dataUrl;
  });
}
const pickLogo = () => $('logoInput').click();
$('pickLogo').onclick = pickLogo;
$('logoInput').onchange = async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    // Thu nhỏ tối đa 512 px để vừa localStorage; PNG giữ nền trong suốt.
    const k = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/png');
    await setLogo(data);
    opts.logo = true; syncSwitches(); store.set('opts', opts);
    toast(store.set('logo', data) ? 'Đã lưu logo.' : 'Bộ nhớ đầy: logo chỉ dùng được trong lần mở này.');
  } catch { toast('Không đọc được ảnh này.'); }
  finally { URL.revokeObjectURL(url); }
};
$('removeLogo').onclick = () => {
  logoImg = null; store.del('logo'); lastKey = '';
};

/* ---------- Giao diện ---------- */
let toastTimer;
function toast(msg) { $('toast').textContent = msg; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').hidden = true, 3500); }
function syncSwitches() { document.querySelectorAll('[data-opt]').forEach(i => i.checked = !!opts[i.dataset.opt]); }
document.querySelectorAll('[data-opt]').forEach(i => i.onchange = () => {
  opts[i.dataset.opt] = i.checked; store.set('opts', opts); lastKey = '';
  
  reverseGeocode();
});
$('note').value = note;
$('note').oninput = e => { note = e.target.value; store.set('note', note); lastKey = ''; };
$('note').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('settingsBtn').onclick = () => $('settings').hidden = false;
$('settingsClose').onclick = () => { $('note').blur(); $('settings').hidden = true; window.scrollTo(0, 0); };
$('gpsChip').onclick = () => { if ($('gpsDot').className === 'bad') { gpsDenied(); } };
$('flipBtn').onclick = () => { facing = facing === 'environment' ? 'user' : 'environment'; camId = null; startCamera(); };
document.querySelectorAll('#modes button').forEach(b => b.onclick = () => {
  if (b.dataset.mode === mode || recording) return;
  mode = b.dataset.mode; startCamera();   // VIDEO: xin Camera + Micro cùng lúc
});
shutter.onclick = () => { if (mode === 'photo') takePhoto(); else recording ? stopRecording() : startRecording(); };

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopRecording(); camToken++; ready = false; starting = false; stopStream(); updateShutter(); }
  else { startCamera(); startGps(); }
});

syncSwitches();
const saved = store.get('logo', null); if (saved) setLogo(saved);
startCamera();
startGps();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
