'use strict';
const $ = id => document.getElementById(id);
const video = $('video'), overlay = $('overlay'), stage = $('stage'), frame = $('frame'), shutter = $('shutter');

/* ---------- Lưu trữ cục bộ ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('dauanh.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('dauanh.' + k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem('dauanh.' + k); } catch {} }
};

const DEFAULT_OPTS = {
  time: true,
  stampStyle: 'split',
  timeFmt: '24s',
  dateFmt: 'longvn',
  manualTimeOn: false,
  address: true,
  addrHouse: true,
  addrWard: true,
  addrProvince: true,
  addrMultiline: false,
  addrShort: true,
  coords: true,
  coordFmt: 'vn',
  logo: true,
  logoSize: 'md',
  stampScale: 100,
  stampPos: 'bl',
  stampBg: 'soft',
  accent: '#ffd60a',
  res: '1080',
  stampStyle: 'split',
  sharpness: 25,
  saveQuality: 'best',
  grid: false,
  mirror: true,
  autoSave: false,
  autofocus: true,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  warmth: 0,
  autoColor: true,
  stampMode: 'stamp',
  lockStampMode: true
};

const opts = Object.assign({}, DEFAULT_OPTS, store.get('opts', {}));
// v20: khóa Chế độ 1, bỏ tự lưu ra máy và dọn khóa cũ từ các bản trước.
['deviceName', 'deviceBrand', 'deviceSpec', 'aspect', 'jpegQ'].forEach(k => { delete opts[k]; });
if (!['best', 'balanced', 'small'].includes(opts.saveQuality)) opts.saveQuality = 'best';
opts.stampMode = 'stamp';
opts.lockStampMode = true;
opts.autoSave = false;
store.set('opts', opts);
let note = String(store.get('note', '') || '');
let addrOverride = String(store.get('addrOverride', '') || '');
let houseOverride = String(store.get('houseOverride', '') || '');
let manualTime = store.get('manualTime', null); // { base: ms, pickedAt: ms, input: 'YYYY-MM-DDTHH:mm:ss' }
const NOTE_PRESET_MAX = 12, ADDR_PRESET_MAX = 8;
let notePresets = sanitizeNotePresets(store.get('notePresets', []));
let addrPresets = sanitizeAddrPresets(store.get('addrPresets', []));
let logoImg = null, logoVersion = 0;

/* ---------- Trạng thái ---------- */
let mode = 'photo', facing = 'environment', stream = null, camToken = 0, ready = false, starting = false;
let recorder = null, recording = null, capturing = false, hasAudioTrack = false, audioWarned = false;
let digitalZoom = 1;
const ZOOM_MAX = 8;
let autoAdj = { bri: 1, con: 1, r: 1, g: 1, b: 1, luma: 0.5, ready: false };
let autoSampleCanvas = null;

/* ---------- Thông báo lỗi ---------- */
let retryAction = null, errorKind = '';
function permissionHelpMarkup(kind) {
  const camera = '<a href="https://support.apple.com/guide/iphone/control-access-to-hardware-features-iph168c4bbd5/ios" target="_blank" rel="noopener">Apple · Camera/Micrô</a><a href="https://support.google.com/chrome/answer/114662?hl=vi&amp;co=GENIE.Platform%3DAndroid" target="_blank" rel="noopener">Chrome Android · quyền trang web</a><a href="https://support.google.com/chrome/answer/114662?hl=vi&amp;co=GENIE.Platform%3DiOS" target="_blank" rel="noopener">Chrome iPhone/iPad · quyền trang web</a>';
  const location = '<a href="https://support.apple.com/en-us/102647" target="_blank" rel="noopener">Apple · Dịch vụ định vị</a><a href="https://support.google.com/chrome/answer/142065?hl=vi&amp;co=GENIE.Platform%3DAndroid" target="_blank" rel="noopener">Chrome Android · vị trí</a><a href="https://support.google.com/chrome/answer/142065?hl=vi&amp;co=GENIE.Platform%3DiOS" target="_blank" rel="noopener">Chrome iPhone/iPad · vị trí</a>';
  return kind === 'gps' ? location : camera;
}
function showError(kind, title, text, steps, retry) {
  errorKind = kind; retryAction = retry;
  $('errTitle').textContent = title;
  $('errText').textContent = text;
  $('errSteps').replaceChildren(...steps.map(s => Object.assign(document.createElement('li'), { textContent: s })));
  const links = $('errPermissionLinks');
  if (links) { links.innerHTML = permissionHelpMarkup(kind); links.hidden = false; }
  $('errorCard').hidden = false;
  $('loading').hidden = true;
  if ($('guide') && !$('guide').hidden) $('guide').hidden = true; // không che thẻ báo lỗi
}
function hideError(kind) { if (!kind || errorKind === kind) { $('errorCard').hidden = true; errorKind = ''; } }
$('errClose').onclick = () => {
  const wasCam = errorKind === 'cam'; hideError();
  if (wasCam && gpsBlocked) gpsDenied();
  else maybeAutoGuide();
  if ($('errorCard').hidden) announceUpdateOnce();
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
    showError('cam', 'Chưa được phép dùng ' + what, 'Bạn (hoặc điện thoại) đã từ chối quyền truy cập. Cách bật lại:', permissionSteps(what), startCamera);
  } else if (name === 'NotFoundError') {
    showError('cam', 'Không tìm thấy camera hoặc micro', 'Thiết bị không có camera/micro phù hợp.', [], startCamera);
  } else if (name === 'NotReadableError' || name === 'AbortError') {
    showError('cam', 'Camera đang bận', 'Hãy đóng ứng dụng khác đang dùng camera/micro (cuộc gọi, Zoom…) rồi thử lại.', [], startCamera);
  } else {
    showError('cam', 'Không mở được camera', (err && err.message) || 'Lỗi không xác định.', [], startCamera);
  }
}

/* ---------- Các ống kính & zoom ---------- */
let cams = [], camId = null, activeId = '', zoomRange = null, hwZoom = 1, activeCaps = {};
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
function mainCam(side) {
  const found = cams.filter(c => c.side === side && c.kind === 'wide');
  return found.length === 1 ? found[0] : null;
}
function pickCam(id) {
  if (!id) return;
  const c = cams.find(x => x.id === id);
  if (!c || recording) return;
  camId = id; hwZoom = 1; digitalZoom = 1;
  if (c.side) facing = c.side;
  startCamera();
}
let zoomSeq = 0;
async function setZoomLevel(z, { quiet = false } = {}) {
  if (recording) return;
  const target = Math.max(0.5, Math.min(ZOOM_MAX, Number(z) || 1));
  if (!Number.isFinite(target)) return;
  const seq = ++zoomSeq;
  const track = stream && stream.getVideoTracks()[0];
  let hw = 1, dig = 1;
  if (zoomRange && target >= zoomRange.min - 0.001 && target <= zoomRange.max + 0.001) {
    hw = target; dig = 1;
  } else if (zoomRange && target > zoomRange.max) {
    hw = zoomRange.max; dig = target / hw;
  } else if (target < 1) {
    if (!quiet) toast('Camera này không hỗ trợ góc siêu rộng 0.5×.');
    return;
  } else {
    hw = 1; dig = target;
  }
  if (track && zoomRange && Math.abs(hw - hwZoom) > 0.001) {
    try {
      await track.applyConstraints({ advanced: [{ zoom: hw }] });
    } catch {
      if (target < 1) { if (!quiet) toast('Camera này không hỗ trợ góc siêu rộng 0.5×.'); return; }
      hw = 1; dig = target;
      try { await track.applyConstraints({ advanced: [{ zoom: 1 }] }); } catch {}
    }
    if (seq !== zoomSeq || recording) return;
  }
  hwZoom = hw;
  digitalZoom = Math.max(1, dig);
  renderLenses();
  updateCamInfo();
  updateDeviceHint();
}
function currentZoom() {
  return hwZoom * digitalZoom;
}
function effectiveZoom() {
  const c = cams.find(x => x.id === activeId);
  if (c && hwZoom === 1 && digitalZoom === 1) {
    if (c.kind === 'ultra') return 0.5;
    if (c.kind === 'tele') return 2;
  }
  return currentZoom();
}
function renderLenses() {
  const mine = cams.filter(c => c.side === facing);
  const main = mainCam(facing), ultra = mine.find(c => c.kind === 'ultra');
  const teleCams = mine.filter(c => c.kind === 'tele');
  const items = [];
  const z = currentZoom();
  const add = (label, on, act) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label, className: on ? 'on' : '', disabled: starting || !!recording });
    b.onclick = () => { if (!on) act(); };
    items.push(b);
  };
  const onOtherLens = activeId === ultra?.id || teleCams.some(c => c.id === activeId);
  const on1x = !onOtherLens && Math.abs(z - 1) < 0.08;

  // Top: tele / 2x
  if (teleCams.length) {
    teleCams.forEach((c, i) => add(teleCams.length > 1 ? 'T' + (i + 1) : '2', activeId === c.id, () => pickCam(c.id)));
  } else {
    const on2x = !onOtherLens && Math.abs(z - 2) < 0.08;
    add(on2x ? '2x' : '2', on2x, () => setZoomLevel(2));
  }

  // Middle: 1x
  add(on1x ? '1x' : '1', on1x, () => {
    if (onOtherLens) {
      if (main) pickCam(main.id);
      else { camId = null; hwZoom = 1; digitalZoom = 1; startCamera(); }
    } else setZoomLevel(1);
  });

  // Bottom: 0.5 (only if camera supports ultra-wide / hardware zoom < 1)
  const hasUltraZoom = !ultra && zoomRange && zoomRange.min < 1;
  if (ultra) {
    const onU = activeId === ultra.id;
    add(facing === 'user' ? 'Rộng' : (onU ? '0.5x' : '0.5'), onU, () => pickCam(ultra.id));
  } else if (hasUltraZoom) {
    const uVal = Math.max(0.5, zoomRange.min);
    const onU = Math.abs(z - uVal) < 0.08;
    add(onU ? '0.5x' : '0.5', onU, () => setZoomLevel(uVal));
  }

  $('lenses').replaceChildren(...items);
  const sel = $('allCams');
  sel.hidden = cams.length < 2; sel.disabled = starting || !!recording;
  sel.replaceChildren(new Option(`Cam (${cams.length})`, ''), ...cams.map(c => new Option((c.id === activeId ? '✓ ' : '') + c.label, c.id)));
  const zoomEl = $('zoom'), zoomValEl = $('zoomVal');
  if (zoomEl) {
    const hwMin = zoomRange && zoomRange.min < 1 ? 0.5 : 1;
    zoomEl.min = String(hwMin);
    const zShow = Math.max(hwMin, Math.min(ZOOM_MAX, effectiveZoom()));
    zoomEl.value = String(Math.round(zShow * 10) / 10);
    if (zoomValEl) zoomValEl.textContent = zShow.toFixed(1) + '×';
  }
}
$('allCams').onchange = e => { if (e.target.value) pickCam(e.target.value); };

/* ---------- Áp dụng độ nét & lấy nét phần cứng ---------- */
async function applyCameraTuning(track) {
  if (!track || !track.getCapabilities) return;
  let caps = {};
  try { caps = track.getCapabilities() || {}; } catch { caps = {}; }
  activeCaps = caps;
  const adv = {};
  if (Array.isArray(caps.focusMode)) {
    if (opts.autofocus) {
      if (caps.focusMode.includes('continuous')) adv.focusMode = 'continuous';
      else if (caps.focusMode.includes('single-shot')) adv.focusMode = 'single-shot';
    } else if (caps.focusMode.includes('manual')) {
      adv.focusMode = 'manual';
    } else if (caps.focusMode.includes('single-shot')) {
      adv.focusMode = 'single-shot';
    }
  }
  if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes('continuous')) adv.exposureMode = 'continuous';
  if (Array.isArray(caps.whiteBalanceMode) && caps.whiteBalanceMode.includes('continuous')) adv.whiteBalanceMode = 'continuous';
  if (caps.sharpness && typeof caps.sharpness.min === 'number' && typeof caps.sharpness.max === 'number') {
    const t = Math.max(0, Math.min(1, Number(opts.sharpness) / 100));
    adv.sharpness = caps.sharpness.min + (caps.sharpness.max - caps.sharpness.min) * t;
  }
  if (Object.keys(adv).length) {
    try { await track.applyConstraints({ advanced: [adv] }); } catch {}
  }
}

/* ---------- Camera ---------- */
function resolutionConstraint() {
  const fps = { frameRate: { ideal: 30, max: 30 } };
  if (opts.res === '2160') return { width: { ideal: 3840 }, height: { ideal: 2160 }, ...fps };
  if (opts.res === '1440') return { width: { ideal: 2560 }, height: { ideal: 1440 }, ...fps };
  return { width: { ideal: 1920 }, height: { ideal: 1080 }, ...fps };
}
function stopStream() {
  if (stream) stream.getTracks().forEach(t => { t.onended = null; t.stop(); });
  stream = null; video.srcObject = null; hasAudioTrack = false;
}
function updateAfButton() {
  const b = $('afBtn'); if (!b) return;
  const on = !!opts.autofocus;
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
  b.title = on ? 'Lấy nét tự động (AF): BẬT' : 'Lấy nét tự động (AF): TẮT';
}
function updateShutter() {
  shutter.disabled = !(recording || (ready && !capturing));
  shutter.className = (mode === 'video' ? 'video' : '') + (recording ? ' recording' : '');
  $('flipBtn').disabled = starting || !!recording;
  $('hdBtn').disabled = !!recording || capturing;
  $('settingsBtn').disabled = !!recording;
  if ($('helpBtn')) $('helpBtn').disabled = !!recording;
  updateAfButton();
  renderLenses();
  document.querySelectorAll('#modes button').forEach(b => {
    b.classList.toggle('on', b.dataset.mode === mode);
    b.disabled = !!recording;
  });
}
async function openMedia(videoConstraints, withAudio) {
  return navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: withAudio });
}
async function startCamera(allowAudioFallback = true) {
  const token = ++camToken;
  ready = false; starting = true; padded = false; stopStream();
  frame.style.visibility = 'hidden'; hideError('cam'); $('loading').hidden = false; updateShutter();
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    starting = false; updateShutter();
    showError('cam', 'Trình duyệt không cho mở camera',
      'Hãy mở đường dẫn https:// bằng Safari hoặc Chrome (không mở trong Zalo, Facebook, Messenger).', [], () => location.reload());
    return;
  }
  const wantAudio = mode === 'video';
  const size = resolutionConstraint();
  const baseVideo = { ...(camId ? { deviceId: { exact: camId } } : { facingMode: { ideal: facing } }), ...size };
  let s = null;
  try {
    try {
      s = await openMedia(baseVideo, wantAudio);
    } catch (e) {
      if (wantAudio && allowAudioFallback && (e.name === 'NotAllowedError' || e.name === 'NotFoundError' || e.name === 'OverconstrainedError')) {
        s = await openMedia(baseVideo, false);
        if (!audioWarned) { audioWarned = true; toast('Không có quyền micro — đang quay video không tiếng.'); }
      } else throw e;
    }
    if (token !== camToken) { s.getTracks().forEach(t => t.stop()); return; }
    stream = s; video.srcObject = s; video.muted = true;
    hasAudioTrack = s.getAudioTracks().some(t => t.readyState === 'live');
    await video.play().catch(() => {});
    if (!video.videoWidth) await new Promise((ok, fail) => {
      const onMeta = () => { clearTimeout(t); ok(); };
      const t = setTimeout(() => { video.removeEventListener('loadedmetadata', onMeta); fail(new Error('Camera không trả về hình ảnh.')); }, 8000);
      video.addEventListener('loadedmetadata', onMeta, { once: true });
    });
    if (token !== camToken) return;
    await listCams();
    if (token !== camToken) return;
    const track = s.getVideoTracks()[0];
    activeId = track.getSettings().deviceId || camId || '';
    const main = mainCam(facing);
    if (!camId && main && activeId && main.id !== activeId) { camId = main.id; return startCamera(allowAudioFallback); }
    zoomRange = track.getCapabilities?.().zoom || null;
    let z0 = 1;
    try { z0 = Number(track.getSettings?.().zoom); } catch {}
    hwZoom = Number.isFinite(z0) && z0 > 0 ? z0 : 1;
    digitalZoom = 1;
    await applyCameraTuning(track);
    if (token !== camToken) return;
    s.getTracks().forEach(t => {
      t.onended = () => {
        if (!document.hidden && token === camToken && t.kind === 'video') { stopRecording(); startCamera(); }
      };
    });
    ready = true; starting = false; $('loading').hidden = true; frame.style.visibility = '';
    layout(); updateShutter();
    autoAdj.ready = false;
    updateAutoColor(false);
    updateDeviceHint();
    maybeAutoGuide();
    announceUpdateOnce();
  } catch (err) {
    if (token !== camToken) return;
    if (camId && err.name !== 'NotAllowedError') { camId = null; return startCamera(allowAudioFallback); }
    if (opts.res !== '1080' && err.name === 'OverconstrainedError') {
      opts.res = '1080'; store.set('opts', opts); syncControls();
      toast('Máy không hỗ trợ độ phân giải đó, đã chuyển về 1080p.');
      return startCamera(allowAudioFallback);
    }
    starting = false; stopStream(); $('loading').hidden = true; updateShutter();
    cameraError(err, wantAudio);
  }
}

/* ---------- Chạm để lấy nét + chụm 2 ngón để zoom ---------- */
let focusTimer = null, suppressClickUntil = 0;
frame.addEventListener('click', async e => {
  if (!ready || recording || performance.now() < suppressClickUntil || e.target.closest('#stageTopLeft, #stageRail')) return;
  const rect = frame.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const px = e.clientX - rect.left, py = e.clientY - rect.top;
  if (frameBarCss && py > rect.height - frameBarCss) return; // bấm vào thanh thiết bị thì bỏ qua
  const ring = $('focusRing');
  ring.style.left = px + 'px'; ring.style.top = py + 'px';
  ring.hidden = false;
  ring.style.animation = 'none'; void ring.offsetWidth; ring.style.animation = '';
  clearTimeout(focusTimer); focusTimer = setTimeout(() => { ring.hidden = true; }, 1100);
  const track = stream && stream.getVideoTracks()[0];
  if (!track || !activeCaps) return;
  const videoH = Math.max(1, rect.height - (frameBarCss || 0));
  const nx = Math.max(0, Math.min(1, px / rect.width));
  const ny = Math.max(0, Math.min(1, py / videoH));
  const adv = {};
  if (activeCaps.pointsOfInterest) adv.pointsOfInterest = [{ x: nx, y: ny }];
  if (Array.isArray(activeCaps.focusMode) && activeCaps.focusMode.includes('single-shot')) adv.focusMode = 'single-shot';
  if (Object.keys(adv).length) {
    try { await track.applyConstraints({ advanced: [adv] }); } catch {}
    if (opts.autofocus && Array.isArray(activeCaps.focusMode) && activeCaps.focusMode.includes('continuous')) {
      setTimeout(() => { if (opts.autofocus) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}); }, 900);
    }
  }
});

const pinchState = { active: false, startDist: 1, startZoom: 1, moved: false, lastSent: 0 };
const pinchPointers = new Map();
let zoomHudTimer = null;
function zoomHudText() { return effectiveZoom().toFixed(1) + '×'; }
function showZoomHud(z) {
  const hud = $('zoomHud'); if (!hud) return;
  hud.textContent = (Number.isFinite(z) ? z : effectiveZoom()).toFixed(1) + '×';
  hud.hidden = false;
  clearTimeout(zoomHudTimer);
  zoomHudTimer = setTimeout(() => { hud.hidden = true; }, 1100);
}
function pinchDist() {
  const p = [...pinchPointers.values()];
  return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
}
function pinchMinZoom() { return zoomRange && zoomRange.min < 1 ? 0.5 : 1; }
frame.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' || !ready || recording) return;
  pinchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinchPointers.size === 2) {
    pinchState.active = true;
    pinchState.moved = false;
    pinchState.startDist = Math.max(1, pinchDist());
    pinchState.startZoom = currentZoom();
    pinchState.lastSent = 0;
    try { frame.setPointerCapture(e.pointerId); } catch {}
  }
});
frame.addEventListener('pointermove', e => {
  if (!pinchPointers.has(e.pointerId)) return;
  pinchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!pinchState.active || pinchPointers.size < 2) return;
  const ratio = pinchDist() / pinchState.startDist;
  if (Math.abs(ratio - 1) > 0.035) pinchState.moved = true;
  if (!pinchState.moved) return;
  const target = Math.max(pinchMinZoom(), Math.min(ZOOM_MAX, pinchState.startZoom * ratio));
  const now = performance.now();
  if (now - pinchState.lastSent < 45) return;
  pinchState.lastSent = now;
  showZoomHud(target);
  setZoomLevel(target, { quiet: true }).then(showZoomHud);
});
function endPinchPointer(e) {
  if (!pinchPointers.has(e.pointerId)) return;
  pinchPointers.delete(e.pointerId);
  if (pinchState.active && pinchPointers.size < 2) {
    pinchState.active = false;
    if (pinchState.moved) suppressClickUntil = performance.now() + 380;
    if (pinchState.moved) showZoomHud();
  }
}
frame.addEventListener('pointerup', endPinchPointer);
frame.addEventListener('pointercancel', endPinchPointer);
frame.addEventListener('wheel', e => {
  if (!ready || recording) return;
  e.preventDefault();
  const cur = effectiveZoom();
  const step = cur < 2 ? 0.25 : cur < 4 ? 0.5 : 1;
  const target = Math.max(pinchMinZoom(), Math.min(ZOOM_MAX, cur + (e.deltaY < 0 ? step : -step)));
  showZoomHud(target);
  setZoomLevel(target, { quiet: true }).then(showZoomHud);
}, { passive: false });

/* ---------- GPS + địa chỉ (nhà, xã, tỉnh) ---------- */
let pos = null, watchId = null, gpsBlocked = false;
let addrObj = null, addressAt = null, geoBusy = false, geoNext = 0, geoFailed = false;
let geocoderUrl = 'https://nominatim.openstreetmap.org/reverse';
const geoCache = store.get('geocache_v2', {});
fetch('config.json', { cache: 'no-store' }).then(r => r.json()).then(c => { if (c.geocoderUrl) geocoderUrl = c.geocoderUrl; }).catch(() => {});

function distance(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos((a.lat + b.lat) / 2 * rad), y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * R;
}
function setGps(text, cls) { $('gpsText').textContent = text; $('gpsDot').className = cls || ''; }

let preciseTask = null;
function clearPreciseTimers(task) {
  if (!task) return;
  clearTimeout(task.timer);
  if (task.settle) clearTimeout(task.settle);
}
function setPreciseBusy(busy) {
  const b = $('preciseGpsBtn');
  if (!b) return;
  b.disabled = busy;
  b.textContent = busy ? 'Đang lấy vị trí chính xác…' : 'Lấy vị trí chính xác';
}
const GPS_TRUSTED_ACCURACY_M = 100;
function gpsAccuracyOk(fix = pos) { return !!fix && Number.isFinite(fix.acc) && fix.acc <= GPS_TRUSTED_ACCURACY_M; }
function gpsAccuracyLabel(fix = pos) { return fix ? `±${Math.round(fix.acc)}m` : ''; }
function applyGpsFix(fix) {
  pos = fix;
  gpsBlocked = false; hideError('gps');
  if (gpsAccuracyOk(fix)) {
    setGps('GPS ' + gpsAccuracyLabel(fix), 'ok');
    reverseGeocode();
  } else {
    addrObj = null; addressAt = null; geoFailed = false;
    setGps('GPS yếu ' + gpsAccuracyLabel(fix), 'bad');
    updateGpsParsedInfo(); lastKey = '';
  }
}
function finishPrecise() {
  if (!preciseTask) return;
  const task = preciseTask; preciseTask = null; clearPreciseTimers(task); setPreciseBusy(false);
  if (task.best) {
    pos = task.best; gpsBlocked = false; hideError('gps');
    geoNext = 0; geoFailed = false;
    if (gpsAccuracyOk(pos)) {
      setGps('GPS chính xác ' + gpsAccuracyLabel(pos), 'ok');
      addressAt = null;
      reverseGeocode(true);
      toast(`Đã lấy vị trí chính xác ${gpsAccuracyLabel(pos)}`);
    } else {
      addrObj = null; addressAt = null;
      setGps('GPS yếu ' + gpsAccuracyLabel(pos), 'bad');
      toast(`GPS còn sai số ${gpsAccuracyLabel(pos)}; đã ẩn địa chỉ để tránh ghi sai.`);
    }
    lastKey = '';
  } else {
    setGps(pos ? ('GPS ±' + Math.round(pos.acc) + 'm') : 'Chưa có tín hiệu GPS', pos ? 'ok' : 'bad');
    toast('Chưa lấy được vị trí chính xác. Hãy thử lại ở nơi thoáng hơn.');
  }
  updateGpsParsedInfo();
}
function finishPreciseTimeout() {
  if (!preciseTask) return;
  finishPrecise();
}
function preciseLocate() {
  if (!navigator.geolocation) { toast('Thiết bị không hỗ trợ định vị.'); return; }
  if (gpsBlocked) return gpsDenied();
  if (preciseTask) { toast('Đang lấy vị trí chính xác, chờ chút…'); return; }
  preciseTask = { best: null, samples: 0, timer: setTimeout(finishPreciseTimeout, 12000), settle: null };
  setPreciseBusy(true);
  geoNext = 0; geoFailed = false; addressAt = null;
  startGps(true);
  setGps('Đang định vị chính xác…', '');
  toast('Đang lấy vị trí chính xác (GPS độ chính xác cao)…');
}
function startGps(fresh = false) {
  if (!navigator.geolocation) { setGps('Không có GPS', 'bad'); return; }
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  setGps(preciseTask ? 'Đang định vị chính xác…' : 'Đang tìm GPS…');
  watchId = navigator.geolocation.watchPosition(p => {
    const fix = { lat: p.coords.latitude, lon: p.coords.longitude, acc: Math.max(0, Number(p.coords.accuracy) || 0), at: Date.now() };
    if (preciseTask) {
      const task = preciseTask;
      task.samples++;
      if (!task.best || fix.acc < task.best.acc) task.best = fix;
      const good = gpsAccuracyOk(task.best);
      setGps((good ? 'Định vị chính xác… ' : 'GPS yếu · đang thử… ') + gpsAccuracyLabel(task.best), good ? 'ok' : 'bad');
      // Chốt khi đã đủ tốt; nếu chưa tới 5m thì chờ thêm 1.8s xem có mẫu tốt hơn.
      if (task.best.acc <= 5 || (task.best.acc <= 20 && task.samples >= 2) || task.samples >= 6) { finishPrecise(); return; }
      if (task.best.acc <= 15 && !task.settle) task.settle = setTimeout(finishPrecise, 1800);
      return;
    }
    applyGpsFix(fix);
  }, err => {
    if (err.code === 1) {
      if (preciseTask) {
        const t = preciseTask; preciseTask = null; clearPreciseTimers(t); setPreciseBusy(false);
        if (t.best) pos = t.best;
      }
      gpsBlocked = true;
      if (!pos) { addrObj = null; addressAt = null; }
      setGps('GPS bị tắt', 'bad');
      updateGpsParsedInfo();
      gpsDenied();
    } else if (preciseTask) {
      if (preciseTask.best) finishPrecise();
      else {
        const t = preciseTask; preciseTask = null; clearPreciseTimers(t); setPreciseBusy(false);
        pos = null; updateGpsParsedInfo();
        setGps('Chưa lấy được vị trí chính xác', 'bad');
        toast('Chưa lấy được vị trí chính xác. Hãy bật GPS/định vị chính xác và thử lại ở nơi thoáng hơn.');
      }
    } else if (!pos) setGps('Chưa có tín hiệu', 'bad');
  }, { enableHighAccuracy: true, maximumAge: fresh ? 0 : 5000, timeout: 20000 });
}
function gpsDenied() {
  if (errorKind === 'cam') return;
  showError('gps', 'Chưa được phép dùng Vị trí', 'Ảnh vẫn chụp được nhưng sẽ không có địa chỉ và tọa độ. Cách bật lại:', permissionSteps('gps'), startGps);
}

function cleanPart(s) { return String(s || '').trim(); }
function parseAddress(data) {
  const a = (data && data.address) || {};
  const houseNo = cleanPart(a.house_number);
  const road = cleanPart(a.road || a.pedestrian || a.residential || a.footway || a.living_street || a.path || '');
  const localPlace = cleanPart(a.house_name || a.building || a.amenity || a.shop || a.office || '');
  const subLocal = cleanPart(a.neighbourhood || a.hamlet || a.isolated_dwelling || '');
  let house = '';
  if (houseNo && road) house = `${houseNo} ${road}`;
  else if (road) house = road;
  else if (localPlace) house = localPlace;
  else if (subLocal) house = subLocal;
  else if (houseNo) house = houseNo;

  if (house && subLocal && !house.toLowerCase().includes(subLocal.toLowerCase())) {
    if (/^(thôn|ấp|xóm|tổ|khu phố|kp)(?=\s|$|[.,])/i.test(subLocal)) house = `${house}, ${subLocal}`;
  }

  const wardCandidates = [a.village, a.commune, a.ward, a.suburb, a.quarter, a.town, a.city_district].map(cleanPart).filter(Boolean);
  let ward = wardCandidates.find(w => /^(xã|phường|thị trấn)(?=\s|$|[.,])/i.test(w)) || wardCandidates[0] || '';
  if (ward && house && ward.toLowerCase() === house.toLowerCase()) ward = '';

  let province = cleanPart(a.province || a.state || a.city || '');
  if (!province) province = cleanPart(a.county || '');
  if (province && ward && province.toLowerCase() === ward.toLowerCase()) {
    province = cleanPart(a.state || a.province || '');
  }

  const disp = String((data && data.display_name) || '').split(',').map(s => s.trim())
    .filter(s => s && !/^việt nam$/i.test(s) && !/^vietnam$/i.test(s) && !/^\d{5,6}$/.test(s));

  if (!house && !ward && !province && disp.length) {
    if (disp.length === 1) house = disp[0];
    else if (disp.length === 2) { house = disp[0]; province = disp[1]; }
    else {
      house = disp[0];
      ward = disp.find(s => /^(xã|phường|thị trấn)(?=\s|$|[.,])/i.test(s)) || disp[disp.length - 2];
      province = disp[disp.length - 1];
    }
  } else {
    if (!house && disp.length && disp[0] !== ward && disp[0] !== province) house = disp[0];
    if (!ward && disp.length >= 2) {
      ward = disp.find(s => /^(xã|phường|thị trấn)(?=\s|$|[.,])/i.test(s) && s !== house && s !== province) || '';
    }
    if (!province && disp.length) province = disp[disp.length - 1];
  }
  return { house, ward, province, raw: disp.join(', ') };
}
function fmtUnit(s, shorten) {
  if (!s || !shorten) return s;
  return s
    .replace(/^Thành phố\s+/i, 'TP. ')
    .replace(/^Tỉnh\s+/i, '')
    .replace(/^Phường\s+/i, 'P. ')
    .replace(/^Thị trấn\s+/i, 'TT. ')
    .replace(/^Xã\s+/i, 'X. ')
    .replace(/^Quận\s+/i, 'Q. ')
    .replace(/^Huyện\s+/i, 'H. ')
    .replace(/^Thị xã\s+/i, 'TX. ')
    .replace(/^Đường\s+/i, 'Đ. ');
}
function updateGpsParsedInfo() {
  const el = $('gpsParsedInfo');
  if (!el) return;
  const acc = pos ? ` (GPS ${gpsAccuracyLabel(pos)}${preciseTask ? ', đang lấy chính xác…' : ''})` : '';
  if (addrOverride.trim()) {
    el.textContent = 'Đang dùng địa chỉ tự nhập — cần tự kiểm tra: ' + addrOverride.trim() + acc;
  } else if (pos && !gpsAccuracyOk(pos)) {
    const custom = houseOverride.trim() ? `Số nhà / đường tự nhập: ${houseOverride.trim()} · ` : '';
    el.textContent = custom + `Sai số GPS ${gpsAccuracyLabel(pos)} vượt ngưỡng ${GPS_TRUSTED_ACCURACY_M}m; đã ẩn địa chỉ tự động. Hãy ra nơi thoáng, lấy GPS lại hoặc tự nhập và kiểm tra địa chỉ.`;
  } else if (addrObj) {
    const parts = [];
    if (houseOverride.trim()) parts.push('Nhà (tự nhập): ' + houseOverride.trim());
    else if (addrObj.house) parts.push('Nhà: ' + addrObj.house);
    if (addrObj.ward) parts.push('Xã/P: ' + addrObj.ward);
    if (addrObj.province) parts.push('Tỉnh/TP: ' + addrObj.province);
    el.textContent = (parts.length ? 'GPS nhận diện → ' + parts.join(' | ') : '') + acc;
  } else if (pos) {
    const custom = houseOverride.trim() ? 'Nhà (tự nhập): ' + houseOverride.trim() + ' · ' : '';
    el.textContent = (geoFailed ? custom + 'Chưa lấy được địa chỉ (kiểm tra mạng hoặc tự nhập ở trên).' : custom + 'Đang tra cứu địa chỉ từ GPS…') + acc;
  } else {
    el.textContent = 'Chưa có tín hiệu GPS.';
  }
}

// Chính sách Nominatim: tối đa 1 yêu cầu/giây, có cache, không gọi định kỳ.
async function reverseGeocode(force = false) {
  if (!pos || !opts.address || geoBusy) return;
  // Địa chỉ tự nhập đầy đủ: không gọi Nominatim (đỡ mạng, dùng được offline).
  if (addrOverride.trim()) { updateGpsParsedInfo(); return; }
  if (!gpsAccuracyOk(pos)) {
    addrObj = null; addressAt = null;
    updateGpsParsedInfo(); lastKey = '';
    return;
  }
  if (!force && addressAt && distance(addressAt, pos) < 40) return;
  const here = { lat: pos.lat, lon: pos.lon };
  const key = here.lat.toFixed(4) + ',' + here.lon.toFixed(4);
  if (!force && geoCache[key] && typeof geoCache[key] === 'object') {
    addrObj = geoCache[key]; addressAt = here; geoFailed = false;
    updateGpsParsedInfo(); lastKey = ''; return;
  }
  if (!force && Date.now() < geoNext) return;
  geoBusy = true; geoNext = Date.now() + 10000;
  try {
    const url = new URL(geocoderUrl);
    url.search = new URLSearchParams({
      format: 'jsonv2',
      addressdetails: '1',
      lat: here.lat.toFixed(6),
      lon: here.lon.toFixed(6),
      zoom: '18',
      'accept-language': 'vi'
    });
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 10000);
    const res = await fetch(url, { signal: ctl.signal }); clearTimeout(timer);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const parsed = parseAddress(await res.json());
    // Ignore reverse-geocode results for an old or inaccurate GPS sample.
    if (!pos || !gpsAccuracyOk(pos) || distance({lat: here.lat, lon: here.lon}, pos) > GPS_TRUSTED_ACCURACY_M) return;
    if (parsed.house || parsed.ward || parsed.province || parsed.raw) {
      addrObj = parsed; addressAt = here; geoFailed = false;
      geoCache[key] = parsed;
      const keys = Object.keys(geoCache); if (keys.length > 200) delete geoCache[keys[0]];
      store.set('geocache_v2', geoCache);
      updateGpsParsedInfo(); lastKey = '';
    }
  } catch {
    geoFailed = true;
    geoNext = Date.now() + 25000;
    updateGpsParsedInfo();
  } finally { geoBusy = false; }
}
setInterval(() => reverseGeocode(false), 6000);

function forceRefreshGps() {
  if (gpsBlocked) return gpsDenied();
  geoNext = 0; addressAt = null; geoFailed = false;
  toast('Đang làm mới GPS & địa chỉ…');
  startGps();
  if (pos) reverseGeocode(true);
}

/* ---------- Watermark ---------- */
const DAYS_FULL = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const DAYS_SHORT = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const pad = n => String(n).padStart(2, '0');

function nowDate() {
  if (opts.manualTimeOn && manualTime && typeof manualTime.base === 'number') {
    return new Date(manualTime.base + (Date.now() - manualTime.pickedAt));
  }
  return new Date();
}
function formatTimeStr(d) {
  const h24 = d.getHours(), m = pad(d.getMinutes()), s = pad(d.getSeconds());
  if (opts.timeFmt === '24m') return `${pad(h24)}:${m}`;
  if (opts.timeFmt === '12s' || opts.timeFmt === '12m') {
    const suffix = h24 >= 12 ? 'CH' : 'SA';
    const h12 = pad(h24 % 12 || 12);
    return opts.timeFmt === '12s' ? `${h12}:${m}:${s} ${suffix}` : `${h12}:${m} ${suffix}`;
  }
  return `${pad(h24)}:${m}:${s}`;
}
function formatDateParts(d) {
  const dmy = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const longVn = `${d.getDate()} Tháng ${d.getMonth() + 1}, ${d.getFullYear()}`;
  if (opts.dateFmt === 'longvn') return { day: DAYS_FULL[d.getDay()], date: longVn, line: `${longVn} (${DAYS_FULL[d.getDay()]})` };
  if (opts.dateFmt === 'short') return { day: DAYS_SHORT[d.getDay()], date: dmy, line: `${DAYS_SHORT[d.getDay()]}, ${dmy}` };
  if (opts.dateFmt === 'plain') return { day: '', date: dmy, line: dmy };
  if (opts.dateFmt === 'iso') return { day: '', date: iso, line: iso };
  return { day: DAYS_FULL[d.getDay()], date: dmy, line: `${DAYS_FULL[d.getDay()]}, ${dmy}` };
}
function formatAddrLines(live) {
  if (!opts.address) return { lines: [], osm: false };
  const manual = addrOverride.trim();
  if (manual) {
    return { lines: manual.split(/\n+/).map(s => s.trim()).filter(Boolean), osm: false, manual: true };
  }
  const customHouse = houseOverride.trim();
  if (pos && !gpsAccuracyOk(pos)) {
    return { lines: [], osm: false, manual: !!customHouse };
  }
  const fresh = pos && addrObj && addressAt && distance(addressAt, pos) < 150;
  if (!fresh) {
    if (customHouse && opts.addrHouse) return { lines: [fmtUnit(customHouse, opts.addrShort)], osm: false };
    if (live && pos) return { lines: [geoFailed ? 'Chưa lấy được địa chỉ (kiểm tra mạng)' : 'Đang xác định địa chỉ…'], osm: false };
    return { lines: [], osm: false };
  }
  const parsedHouse = opts.addrHouse ? fmtUnit(addrObj.house, opts.addrShort) : '';
  const house = opts.addrHouse ? (customHouse ? fmtUnit(customHouse, opts.addrShort) : parsedHouse) : '';
  const ward = opts.addrWard ? fmtUnit(addrObj.ward, opts.addrShort) : '';
  const province = opts.addrProvince ? fmtUnit(addrObj.province, opts.addrShort) : '';
  const lines = [];
  if (opts.addrMultiline) {
    if (house) lines.push(house);
    const tail = [ward, province].filter(Boolean).join(', ');
    if (tail) lines.push(tail);
  } else {
    const one = [house, ward, province].filter(Boolean).join(', ');
    if (one) lines.push(one);
  }
  const parsedAny = !!(addrObj.house || addrObj.ward || addrObj.province);
  if (!lines.length && !parsedAny && addrObj.raw && (opts.addrHouse || opts.addrWard || opts.addrProvince)) {
    lines.push(fmtUnit(addrObj.raw, opts.addrShort));
  }
  return { lines, osm: lines.length > 0 };
}
function formatCoords() {
  if (!opts.coords || !pos) return '';
  const coords = opts.coordFmt === 'dec'
    ? `${pos.lat.toFixed(6)}, ${pos.lon.toFixed(6)}`
    : `${Math.abs(pos.lat).toFixed(6)}°${pos.lat >= 0 ? 'B' : 'N'}, ${Math.abs(pos.lon).toFixed(6)}°${pos.lon >= 0 ? 'Đ' : 'T'}`;
  return `Tọa độ: ${coords} (sai số GPS ${gpsAccuracyLabel(pos)})`;
}

/* ---------- Thiết bị, thông số máy ảnh & thanh thiết bị/thời gian ---------- */
function clampNum(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function numOpt(v, d) { const n = Number(v); return Number.isFinite(n) ? n : d; }
function autoDeviceName() {
  if (resolvedDeviceModel) return resolvedDeviceModel;
  const ua = navigator.userAgent || '';
  const m = ua.match(/Android\s+[\d.]+;\s*([^;)]+?)(?:\s+Build\/|\))/i);
  if (m && m[1]) return m[1].replace(/\s+Build.*/i, '').trim();
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/Macintosh/i.test(ua)) return 'MacBook';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Thiết bị';
}
let resolvedDeviceModel = '';
function detectDeviceName() { return autoDeviceName(); }
function detectDeviceBrand() {
  const name = detectDeviceName();
  if (/^(iPhone|iPad|MacBook)/i.test(name)) return 'APPLE';
  if (/^Pixel\b/i.test(name)) return 'GOOGLE';
  if (/^SM[-_]/i.test(name)) return 'SAMSUNG';
  if (/Windows|Linux|Thiết bị/i.test(name)) return 'DEVICE';
  return (name.split(/[\s_-]+/)[0] || 'CAMERA').toUpperCase().slice(0, 20);
}
function updateDeviceHint() {
  const h = $('deviceDetectedHint');
  if (h) h.textContent = `Tự nhận diện: ${detectDeviceName()} · hãng: ${detectDeviceBrand()}`;
  const c = $('deviceCameraHint');
  if (c) c.textContent = 'Camera hiện tại: ' + cameraSpecText();
}
async function refineDeviceModel() {
  const uaData = navigator.userAgentData;
  if (!uaData || typeof uaData.getHighEntropyValues !== 'function') { updateDeviceHint(); return; }
  try {
    const info = await uaData.getHighEntropyValues(['model']);
    const model = String(info.model || '').trim();
    if (model && model !== resolvedDeviceModel) {
      resolvedDeviceModel = model;
      updateDeviceHint(); lastKey = ''; renderPreview();
    }
  } catch { updateDeviceHint(); }
}
function cameraSpecText() {
  const track = stream && stream.getVideoTracks()[0];
  let settings = {};
  try { settings = track?.getSettings?.() || {}; } catch {}
  const width = Number(settings.width) || video.videoWidth || 0;
  const height = Number(settings.height) || video.videoHeight || 0;
  const fps = Number(settings.frameRate) || 0;
  const side = (settings.facingMode || facing) === 'user' ? 'CAM TRƯỚC' : 'CAM SAU';
  const parts = [side];
  if (width > 0 && height > 0) parts.push(`${Math.round(width)}×${Math.round(height)}`);
  if (fps > 0) parts.push(`${Math.round(fps)} FPS`);
  parts.push(`ZOOM ${effectiveZoom().toFixed(1)}×`);
  return parts.join(' · ');
}

/* ---------- Ánh sáng & màu sắc (thủ công + tự động) ---------- */
function colorParams() {
  const b = clampNum(numOpt(opts.brightness, 100) / 100, 0.2, 2);
  const c = clampNum(numOpt(opts.contrast, 100) / 100, 0.2, 2);
  const s = clampNum(numOpt(opts.saturation, 100) / 100, 0, 2.5);
  const w = clampNum(numOpt(opts.warmth, 0) / 50, -1, 1);
  const a = opts.autoColor ? autoAdj : { bri: 1, con: 1, r: 1, g: 1, b: 1 };
  return {
    bri: b * a.bri,
    con: c * a.con,
    sat: s,
    r: (1 + w * 0.2) * a.r,
    g: a.g,
    b: (1 - w * 0.2) * a.b
  };
}
function previewFilterCSS() {
  const p = colorParams();
  const parts = [];
  if (Math.abs(p.bri - 1) > 0.003) parts.push(`brightness(${p.bri.toFixed(3)})`);
  if (Math.abs(p.con - 1) > 0.003) parts.push(`contrast(${p.con.toFixed(3)})`);
  if (Math.abs(p.sat - 1) > 0.003) parts.push(`saturate(${p.sat.toFixed(3)})`);
  return parts.length ? parts.join(' ') : 'none';
}
function tintInfo() {
  const p = colorParams();
  const balance = (p.r - p.b) / 2;
  return { color: balance > 0 ? 'rgb(255, 138, 36)' : 'rgb(56, 132, 255)', alpha: Math.min(0.6, Math.abs(balance) * 2.8) };
}
function updatePreviewLook() {
  if (view) view.style.filter = previewFilterCSS();
  const tint = $('tint');
  if (!tint) return;
  const t = tintInfo();
  if (t.alpha < 0.01) { tint.style.opacity = '0'; }
  else { tint.style.background = t.color; tint.style.opacity = t.alpha.toFixed(3); }
}
function computeAutoStats(source, sw, sh) {
  if (!source || !sw || !sh) return null;
  try {
    const W = 128, H = Math.max(1, Math.round(128 * sh / sw));
    if (!autoSampleCanvas) autoSampleCanvas = document.createElement('canvas');
    if (autoSampleCanvas.width !== W || autoSampleCanvas.height !== H) { autoSampleCanvas.width = W; autoSampleCanvas.height = H; }
    const c = autoSampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!c) return null;
    c.drawImage(source, 0, 0, sw, sh, 0, 0, W, H);
    const px = c.getImageData(0, 0, W, H).data;
    const total = W * H;
    const hist = new Uint32Array(256);
    let sumY = 0, sumR = 0, sumG = 0, sumB = 0, n = 0;
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i], g = px[i + 1], b = px[i + 2];
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      hist[Math.max(0, Math.min(255, Math.round(y)))]++;
      sumY += y;
      if (y > 24 && y < 232) { sumR += r; sumG += g; sumB += b; n++; }
    }
    const meanL = sumY / total / 255;
    let acc = 0, p2 = 0, p98 = 255, gotLo = false;
    const loNeed = total * 0.02, hiNeed = total * 0.98;
    for (let i = 0; i < 256; i++) {
      acc += hist[i];
      if (!gotLo && acc >= loNeed) { p2 = i; gotLo = true; }
      if (acc >= hiNeed) { p98 = i; break; }
    }
    const span = Math.max(0.08, (p98 - p2) / 255);
    const bri = clampNum(0.46 / Math.max(0.12, meanL), 0.86, 1.30);
    const con = clampNum(0.9 / Math.max(0.35, span), 0.9, 1.28);
    let r = 1, g = 1, b = 1;
    if (n > 0) {
      const mr = sumR / n, mg = sumG / n, mb = sumB / n;
      const gray = (mr + mg + mb) / 3;
      if (gray > 8) {
        r = clampNum(gray / Math.max(8, mr), 0.95, 1.05);
        g = clampNum(gray / Math.max(8, mg), 0.95, 1.05);
        b = clampNum(gray / Math.max(8, mb), 0.95, 1.05);
        const avg = (r + g + b) / 3;
        if (avg > 0) { r /= avg; g /= avg; b /= avg; }
      }
    }
    return { bri, con, r, g, b, luma: meanL };
  } catch { return null; }
}
function updateAutoColor(smooth = true) {
  if (!video.videoWidth) return;
  const st = computeAutoStats(video, video.videoWidth, video.videoHeight);
  if (!st) return;
  if (opts.autoColor) {
    if (smooth) {
      const k = 0.35;
      autoAdj = {
        bri: autoAdj.bri * (1 - k) + st.bri * k,
        con: autoAdj.con * (1 - k) + st.con * k,
        r: autoAdj.r * (1 - k) + st.r * k,
        g: autoAdj.g * (1 - k) + st.g * k,
        b: autoAdj.b * (1 - k) + st.b * k,
        luma: autoAdj.luma * (1 - k) + st.luma * k,
        ready: true
      };
    } else autoAdj = Object.assign({}, st, { ready: true });
  } else {
    autoAdj = Object.assign({}, autoAdj, { luma: smooth ? autoAdj.luma * 0.7 + st.luma * 0.3 : st.luma });
  }
  updatePreviewLook();
}
setInterval(() => updateAutoColor(true), 1000);

function applyColorToCanvas(ctx, w, h, params = colorParams()) {
  const p = params;
  if (Math.abs(p.bri - 1) < 0.003 && Math.abs(p.con - 1) < 0.003 && Math.abs(p.sat - 1) < 0.003 &&
      Math.abs(p.r - 1) < 0.003 && Math.abs(p.g - 1) < 0.003 && Math.abs(p.b - 1) < 0.003) return;
  if (w < 2 || h < 2) return;
  try {
    const img = ctx.getImageData(0, 0, w, h), d = img.data;
    const lutR = new Uint8ClampedArray(256), lutG = new Uint8ClampedArray(256), lutB = new Uint8ClampedArray(256);
    const br = p.bri, ct = p.con;
    for (let i = 0; i < 256; i++) {
      lutR[i] = ((i * p.r * br - 128) * ct + 128);
      lutG[i] = ((i * p.g * br - 128) * ct + 128);
      lutB[i] = ((i * p.b * br - 128) * ct + 128);
    }
    const sat = p.sat;
    if (Math.abs(sat - 1) < 0.003) {
      for (let i = 0; i < d.length; i += 4) {
        d[i] = lutR[d[i]]; d[i + 1] = lutG[d[i + 1]]; d[i + 2] = lutB[d[i + 2]];
      }
    } else {
      for (let i = 0; i < d.length; i += 4) {
        const r = lutR[d[i]], g = lutG[d[i + 1]], bl = lutB[d[i + 2]];
        const y = 0.299 * r + 0.587 * g + 0.114 * bl;
        d[i] = y + (r - y) * sat;
        d[i + 1] = y + (g - y) * sat;
        d[i + 2] = y + (bl - y) * sat;
      }
    }
    ctx.putImageData(img, 0, 0);
  } catch {}
}

function spacedCapsWidth(ctx, text, spacing) {
  let w = 0;
  for (const ch of text) w += ctx.measureText(ch).width + spacing;
  return Math.max(0, w - spacing);
}
function drawSpacedCaps(ctx, text, x, y, spacing) {
  let cx = x;
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
}
function drawDeviceBar(ctx, w, barH, y, data) {
  const bar = data && data.bar;
  if (!bar || !(barH > 6) || !(w > 20)) return;
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, y, w, barH);
  ctx.fillStyle = 'rgba(0,0,0,.07)';
  ctx.fillRect(0, y, w, Math.max(1, barH * 0.012));
  const padX = Math.max(barH * 0.5, w * 0.045);
  const leftX = padX, rightX = w - padX, rightW = w * 0.46;
  const leftW = Math.max(w * 0.28, w - padX * 2 - rightW - barH * 0.18);
  const sans = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  // Trái: tên thiết bị + giờ ngày
  const name = String(bar.name || '');
  const nameBase = barH * 0.25;
  let ns = nameBase;
  while (ns > nameBase * 0.55) {
    ctx.font = `700 ${ns}px ${sans}`;
    if (ctx.measureText(name).width <= leftW) break;
    ns -= nameBase * 0.04;
  }
  ctx.font = `700 ${ns}px ${sans}`;
  ctx.fillStyle = '#111111';
  ctx.fillText(name, leftX, y + barH * 0.46, leftW);
  const clock = [bar.time, bar.date].filter(Boolean).join('  ·  ');
  if (clock) {
    ctx.font = `500 ${barH * 0.145}px ${sans}`;
    ctx.fillStyle = '#444446';
    ctx.fillText(clock, leftX, y + barH * 0.78, leftW);
  }
  // Phải: thương hiệu + thông số (giống ảnh mẫu)
  const brand = String(bar.brand || '').trim();
  const spec = String(bar.spec || '').trim();
  if (brand) {
    const spaced = [...brand.toUpperCase()].join(' ');
    const bBase = barH * 0.215, spacingRatio = 0.055;
    const serif = 'Georgia, "Times New Roman", serif';
    let bs = bBase;
    while (bs > bBase * 0.55) {
      ctx.font = `italic 600 ${bs}px ${serif}`;
      if (spacedCapsWidth(ctx, spaced, bs * spacingRatio) <= rightW) break;
      bs -= bBase * 0.04;
    }
    ctx.font = `italic 600 ${bs}px ${serif}`;
    ctx.fillStyle = '#111111';
    const bWidth = spacedCapsWidth(ctx, spaced, bs * spacingRatio);
    drawSpacedCaps(ctx, spaced, rightX - bWidth, y + barH * 0.44, bs * spacingRatio);
  }
  if (spec) {
    const specBase = barH * 0.155;
    const dotR = Math.max(1.5, barH * 0.042), gap = barH * 0.055;
    const textMax = rightW - dotR * 2 - gap;
    let ss = specBase;
    while (ss > specBase * 0.6) {
      ctx.font = `600 ${ss}px ${sans}`;
      if (ctx.measureText(spec).width <= textMax) break;
      ss -= specBase * 0.04;
    }
    ctx.font = `600 ${ss}px ${sans}`;
    const sw = ctx.measureText(spec).width;
    const startX = rightX - (sw + dotR * 2 + gap);
    ctx.fillStyle = '#ff6a00';
    ctx.beginPath(); ctx.arc(startX + dotR, y + barH * 0.72, dotR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c1c1e';
    ctx.fillText(spec, startX + dotR * 2 + gap, y + barH * 0.76, textMax);
  }
  ctx.restore();
}

function stampData(live) {
  const d = nowDate();
  const dp = formatDateParts(d);
  const addr = formatAddrLines(live);
  return {
    time: opts.time ? formatTimeStr(d) : '',
    timeFmt: opts.timeFmt,
    day: opts.time ? dp.day : '',
    date: opts.time ? dp.date : '',
    dateLine: opts.time ? dp.line : '',
    note: note.trim(),
    addrLines: addr.lines,
    osm: addr.osm,
    sourceMarks: opts.stampMode === 'stamp' ? [
      (opts.manualTimeOn && manualTime ? 'GIỜ / NGÀY NHẬP TAY' : ''),
      ((addrOverride.trim() || houseOverride.trim()) ? 'ĐỊA CHỈ CÓ PHẦN NHẬP TAY' : ''),
      (pos && !gpsAccuracyOk(pos) ? `GPS YẾU ${gpsAccuracyLabel(pos)} · ĐỊA CHỈ TỰ ĐỘNG ĐÃ ẨN` : '')
    ].filter(Boolean) : [],
    coords: formatCoords(),
    style: opts.stampStyle,
    pos: opts.stampPos,
    bg: opts.stampBg,
    accent: opts.accent,
    scale: Number(opts.stampScale) || 100,
    logoSize: opts.logoSize,
    logo: opts.logo && logoImg ? logoVersion : 0,
  // Chế độ Chế độ 2 đã bị khóa; mọi ảnh/video đều dùng Dấu ảnh.
  bar: null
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

// Vẽ chữ số giờ có độ rộng cố định -> đồng hồ không bị giật ngang khi nhảy giây.
function measureTabularTime(ctx, str) {
  const dw = ctx.measureText('0').width;
  let w = 0;
  for (const ch of str) w += /\d/.test(ch) ? dw : ctx.measureText(ch).width;
  return w;
}
function drawTabularTime(ctx, str, x, y, alignRight) {
  const dw = ctx.measureText('0').width;
  const totalW = measureTabularTime(ctx, str);
  let cx = alignRight ? x - totalW : x;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (const ch of str) {
    if (/\d/.test(ch)) {
      const cw = ctx.measureText(ch).width;
      ctx.fillText(ch, cx + (dw - cw) / 2, y);
      cx += dw;
    } else {
      const cw = ctx.measureText(ch).width;
      ctx.fillText(ch, cx, y);
      cx += cw;
    }
  }
  ctx.textAlign = prevAlign;
  return totalW;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawStamp(ctx, w, h, data) {
  const baseU = Math.min(w, h) / 390;
  const sc = Math.max(0.7, Math.min(1.4, (data.scale || 100) / 100));
  const u = baseU * sc;
  const margin = 12 * baseU;
  const isRight = data.pos === 'br' || data.pos === 'tr';
  const isTop = data.pos === 'tl' || data.pos === 'tr';
  const isSplit = data.style === 'split';
  const isCard = data.bg === 'card';
  const isSoft = data.bg === 'soft';
  const padX = isCard ? 10 * u : 0;
  const padY = isCard ? 8 * u : 0;
  const barW = 3 * u, barGap = 8 * u;
  const railReserve = !isRight && !isTop ? 52 * baseU : 0;
  const innerMaxW = Math.max(120 * baseU, Math.min(w - margin * 2 - railReserve - padX * 2 - barW - barGap, 340 * baseU * Math.max(1, sc * 0.9)));
  const font = (size, weight) => `${weight} ${size * u}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  const accent = data.accent || '#ffd60a';

  let splitHeader = null;
  const rows = [];
  const addRow = (text, size, weight, color, kind = '') => {
    if (!text) return;
    ctx.font = font(size, weight);
    if (kind === 'time') {
      rows.push({ t: text, size, weight, color, kind, w: measureTabularTime(ctx, text) });
    } else if (kind === 'coords') {
      for (const t of wrap(ctx, text, innerMaxW - (isSoft ? 14 * u : 0))) {
        rows.push({ t, size, weight, color, kind, w: ctx.measureText(t).width });
      }
    } else {
      for (const t of wrap(ctx, text, innerMaxW)) {
        rows.push({ t, size, weight, color, kind, w: ctx.measureText(t).width });
      }
    }
  };

  if (data.time && isSplit) {
    const timeSize = data.timeFmt === '24m' ? 35 : data.timeFmt === '12m' ? 25 : data.timeFmt === '12s' ? 20 : 27;
    ctx.font = font(timeSize, 600);
    const tw = measureTabularTime(ctx, data.time);
    ctx.font = font(11.5, 500);
    const dateW = data.date ? ctx.measureText(data.date).width : 0;
    const dayW = data.day ? ctx.measureText(data.day).width : 0;
    const rightW = Math.max(dateW, dayW);
    const gap = 8 * u;
    const totalW = tw + (rightW ? gap + 2.3 * u + gap + rightW : 0);
    if (totalW <= innerMaxW + barW + barGap) {
      splitHeader = { time: data.time, timeSize, tw, day: data.day, date: data.date, rightW, gap, h: timeSize * 1.12 * u, w: totalW };
    } else {
      addRow(data.time, 23, 700, '#fff', 'time');
      addRow(data.dateLine, 12, 600, '#f2f2f7');
    }
  } else {
    addRow(data.time, 23, 700, '#fff', 'time');
    addRow(data.dateLine, 12, 600, '#f2f2f7');
  }

  addRow(data.note, 12.5, 700, accent);
  for (const mark of (data.sourceMarks || [])) addRow(mark, 9.5, 700, '#ffd60a');
  for (const line of (data.addrLines || [])) addRow(line, 11.5, 500, '#fff');
  addRow(data.coords, 10.5, 500, 'rgba(255,255,255,.95)', 'coords');
  if (data.osm) addRow('© OpenStreetMap', 8, 400, 'rgba(255,255,255,.72)');

  const hasContent = !!splitHeader || rows.length > 0;
  if (hasContent) {
    const coordPadX = isSoft ? 6 * u : 0;
    const coordPadY = isSoft ? 4 * u : 0;
    const rowH = r => r.size * 1.34 * u + (r.kind === 'coords' && isSoft ? coordPadY * 2 + 5 * u : 0);
    const headerH = splitHeader ? splitHeader.h + (rows.length ? 4 * u : 0) : 0;
    const rowsH = rows.reduce((s, r) => s + rowH(r), 0);
    const contentH = headerH + rowsH;
    const maxRowW = rows.reduce((m, r) => Math.max(m, r.w + (r.kind === 'coords' && isSoft ? coordPadX * 2 : 0)), 0);
    const useLeftBar = !isSplit || !splitHeader;
    const blockTextW = Math.max(splitHeader ? splitHeader.w : 0, maxRowW + (useLeftBar ? barW + barGap : 0));
    const boxW = Math.min(w - margin * 2 - railReserve, blockTextW + padX * 2);
    const boxH = contentH + padY * 2;
    const boxX = isRight ? w - margin - boxW : margin;
    const boxY = isTop ? margin : h - margin - boxH;

    ctx.save();
    if (isCard) {
      roundRect(ctx, boxX, boxY, boxW, boxH, 10 * u);
      ctx.fillStyle = 'rgba(0,0,0,.62)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.16)';
      ctx.lineWidth = Math.max(1, 0.8 * u);
      ctx.stroke();
    }

    ctx.textBaseline = 'top';
    ctx.shadowColor = isCard ? 'rgba(0,0,0,.45)' : 'rgba(0,0,0,.82)';
    ctx.shadowBlur = (isCard ? 2 : 4.5) * u;
    ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 1 * u;

    let y = boxY + padY;
    const textX = isRight ? boxX + boxW - padX : boxX + padX;
    if (splitHeader) {
      const startX = isRight ? textX - splitHeader.w : textX;
      ctx.font = font(splitHeader.timeSize, 600);
      ctx.fillStyle = '#fff';
      drawTabularTime(ctx, splitHeader.time, startX, y, false);
      if (splitHeader.rightW) {
        const divX = startX + splitHeader.tw + splitHeader.gap;
        const barH = Math.max(24 * u, splitHeader.h - 8 * u);
        const barY = y + (splitHeader.h - barH) / 2 - 1 * u;
        ctx.fillStyle = accent;
        ctx.fillRect(divX, barY, 2.3 * u, barH);
        const rx = divX + 2.3 * u + splitHeader.gap;
        ctx.textAlign = 'left';
        ctx.font = font(11.5, 500);
        ctx.fillStyle = '#fff';
        if (splitHeader.day) {
          const stackH = 11.5 * 1.45 * u + 11.5 * u;
          const sy = y + Math.max(0, (splitHeader.h - stackH) / 2) - 1 * u;
          ctx.fillText(splitHeader.date, rx, sy);
          ctx.fillText(splitHeader.day, rx, sy + 11.5 * 1.45 * u);
        } else {
          ctx.fillText(splitHeader.date, rx, y + (splitHeader.h - 11.5 * u) / 2);
        }
      }
      y += headerH;
    }

    if (useLeftBar && rows.length) {
      const barX = isRight ? boxX + boxW - padX - barW : boxX + padX;
      ctx.fillStyle = accent;
      ctx.fillRect(barX, y + 2 * u, barW, rowsH - 4 * u);
    }

    const rowX = useLeftBar
      ? (isRight ? boxX + boxW - padX - barW - barGap : boxX + padX + barW + barGap)
      : textX;
    for (const r of rows) {
      const rh = rowH(r);
      ctx.font = font(r.size, r.weight);
      if (r.kind === 'coords' && isSoft) {
        const pillW = Math.min(boxW - padX * 2, r.w + coordPadX * 2);
        const pillH = r.size * 1.25 * u + coordPadY * 2;
        const pillX = isRight ? rowX - pillW : rowX;
        const pillY = y + 1.5 * u;
        ctx.save();
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        roundRect(ctx, pillX, pillY, pillW, pillH, 6 * u);
        ctx.fillStyle = 'rgba(0,0,0,.44)';
        ctx.fill();
        ctx.restore();
        ctx.textAlign = isRight ? 'right' : 'left';
        ctx.fillStyle = r.color;
        ctx.fillText(r.t, isRight ? pillX + pillW - coordPadX : pillX + coordPadX, pillY + coordPadY + r.size * 0.08 * u, innerMaxW);
      } else {
        ctx.textAlign = isRight ? 'right' : 'left';
        ctx.fillStyle = r.color;
        if (r.kind === 'time') drawTabularTime(ctx, r.t, rowX, y + r.size * 0.1 * u, isRight);
        else ctx.fillText(r.t, rowX, y + r.size * 0.12 * u, innerMaxW);
      }
      y += rh;
    }
    ctx.restore();
  }

  // Logo ở góc đối diện để không bao giờ đè lên chữ dấu
  if (data.logo && logoImg && logoImg.naturalWidth && logoImg.naturalHeight) {
    const lk = data.logoSize === 'sm' ? 0.72 : data.logoSize === 'lg' ? 1.28 : 1;
    const k = Math.min((88 * baseU * lk) / logoImg.naturalWidth, (66 * baseU * lk) / logoImg.naturalHeight);
    const lw = logoImg.naturalWidth * k, lh = logoImg.naturalHeight * k;
    const lx = isRight ? margin : w - margin - lw;
    const ly = margin;
    ctx.save();
    ctx.drawImage(logoImg, lx, ly, lw, lh);
    ctx.restore();
  }
}

/* ---------- Xử lý khung hình & chống viền đen iPhone ---------- */
let padded = false;
const probe = document.createElement('canvas');
function detectPadding() {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!ready || !vw || vw === vh || document.hidden || recording) return;
  const s = Math.min(vw, vh) / Math.max(vw, vh);
  const pw = Math.round(vw * 160 / Math.max(vw, vh)), ph = Math.round(vh * 160 / Math.max(vw, vh));
  if (probe.width !== pw || probe.height !== ph) { probe.width = pw; probe.height = ph; }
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
  const next = outerLit ? false : innerLit > inner * 0.2 ? true : padded;
  if (next !== padded) { padded = next; layout(); }
}
setInterval(detectPadding, 700);

function contentRect() {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!padded) return { x: 0, y: 0, w: vw, h: vh };
  const s = Math.min(vw, vh) / Math.max(vw, vh);
  return { x: Math.ceil(vw * (1 - s) / 2) + 1, y: Math.ceil(vh * (1 - s) / 2) + 1, w: Math.floor(vw * s) - 3, h: Math.floor(vh * s) - 3 };
}
const BAR_K = 0.125;
let frameBarCss = 0, frameVideoCssH = 0, overlayVideoPxH = 0, overlayBarPx = 0;
function cropRect() {
  const r = contentRect();
  const fw = Math.max(1, frame.clientWidth || r.w);
  const fh = Math.max(1, frameVideoCssH || (frame.clientHeight - frameBarCss) || frame.clientHeight || r.h);
  const a = fw / fh;
  let w = r.w / r.h > a ? Math.round(r.h * a) : r.w;
  let h = r.w / r.h > a ? r.h : Math.round(r.w / a);
  if (digitalZoom > 1) { w = Math.max(16, Math.round(w / digitalZoom)); h = Math.max(16, Math.round(h / digitalZoom)); }
  return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h };
}
function drawVideo(ctx, w, h, mirror, quality = 'high') {
  if (!video.videoWidth) return null;
  const c = cropRect(), vw = c.w, vh = c.h;
  const k = Math.min(w / vw, h / vh), dw = vw * k, dh = vh * k, x = (w - dw) / 2, y = (h - dh) / 2;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = quality;
  if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.drawImage(video, c.x, c.y, c.w, c.h, x, y, dw, dh);
  ctx.restore();
  return { x, y, w: dw, h: dh };
}

/* ---------- Làm nét ảnh khi chụp (Unsharp / Sharpen nhẹ tự nhiên) ---------- */
function applySharpen(ctx, w, h, amountPct) {
  const amt = Math.max(0, Math.min(1, (Number(amountPct) || 0) / 100)) * 0.85;
  if (amt <= 0.01 || w < 4 || h < 4 || w * h > 16e6) return;
  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const src = new Uint8ClampedArray(imgData.data);
    const dst = imgData.data;
    const row = w * 4;
    const c = 1 + 4 * amt, n = -amt;
    for (let y = 1; y < h - 1; y++) {
      let idx = (y * w + 1) * 4;
      for (let x = 1; x < w - 1; x++, idx += 4) {
        for (let ch = 0; ch < 3; ch++) {
          const v = src[idx + ch] * c
            + (src[idx - 4 + ch] + src[idx + 4 + ch] + src[idx - row + ch] + src[idx + row + ch]) * n;
          dst[idx + ch] = v < 0 ? 0 : v > 255 ? 255 : v;
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {}
}

/* ---------- Khung xem trực tiếp ---------- */
let lastKey = '';
const view = $('view'), viewCtx = view.getContext('2d', { alpha: false });
function updateCamInfo() {
  if (!video.videoWidth) return;
  const r = contentRect(), c = cropRect();
  const focusInfo = Array.isArray(activeCaps.focusMode) && activeCaps.focusMode.length ? `, nét: ${activeCaps.focusMode[0]}` : '';
  $('camInfo').textContent = `Camera ${video.videoWidth}×${video.videoHeight} | vùng ảnh ${r.w}×${r.h} | ảnh chụp ${c.w}×${c.h} | zoom ${effectiveZoom().toFixed(1)}× | sharpen ${opts.sharpness}%${focusInfo}`;
}
function layout() {
  const sw = stage.clientWidth, sh = stage.clientHeight;
  if (!sw || !sh) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const withBar = false;
  let fw, fhVideo, barCss = 0;
  if (!withBar) { fw = sw; fhVideo = sh; }
  else if (sw <= sh) {
    fw = sw; barCss = Math.max(1, Math.round(sw * BAR_K)); fhVideo = Math.max(1, sh - barCss);
  } else {
    fhVideo = Math.max(1, Math.round(sh / (1 + BAR_K)));
    fw = sw; barCss = Math.max(1, sh - fhVideo);
  }
  frameBarCss = withBar ? barCss : 0;
  frameVideoCssH = fhVideo;
  const totalH = fhVideo + frameBarCss;
  frame.style.width = fw + 'px'; frame.style.height = totalH + 'px';
  overlay.width = Math.max(1, Math.round(fw * dpr));
  overlay.height = Math.max(1, Math.round(totalH * dpr));
  overlayBarPx = Math.round(frameBarCss * dpr);
  overlayVideoPxH = Math.max(1, overlay.height - overlayBarPx);
  view.width = overlay.width; view.height = overlay.height;
  const tintEl = $('tint');
  if (tintEl) tintEl.style.height = fhVideo + 'px';
  const gapX = Math.max(0, (sw - fw) / 2), gapY = Math.max(0, (sh - totalH) / 2);
  const tl = $('stageTopLeft'), rail = $('stageRail');
  if (tl) { tl.style.left = Math.round(gapX + 10) + 'px'; tl.style.top = Math.round(gapY + 10) + 'px'; }
  if (rail) { rail.style.right = Math.round(gapX + 10) + 'px'; rail.style.bottom = Math.round(gapY + frameBarCss + 12) + 'px'; }
  updateCamInfo();
  updatePreviewLook();
  lastKey = ''; renderPreview();
}
let lastVideoTime = -1, lastDrawCam = '', lastPaintAt = 0;
function paintView(now) {
  if (ready && view.width && !document.hidden) {
    const minInterval = recording ? 32 : 0;
    if (!minInterval || (now - lastPaintAt) >= minInterval) {
      const key = `${activeId}:${digitalZoom}:${opts.mirror}:${view.width}x${view.height}:${padded}`;
      if (video.currentTime !== lastVideoTime || key !== lastDrawCam) {
        lastVideoTime = video.currentTime;
        lastDrawCam = key;
        lastPaintAt = now || performance.now();
        drawVideo(viewCtx, view.width, overlayVideoPxH, facing === 'user' && opts.mirror, recording ? 'low' : 'medium');
      }
    }
  }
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
  if (!data.bar) drawStamp(ctx, overlay.width, overlayVideoPxH, data);
  if (overlayBarPx > 0 && data.bar) drawDeviceBar(ctx, overlay.width, overlayBarPx, overlayVideoPxH, data);
}
setInterval(renderPreview, 200);
new ResizeObserver(layout).observe(stage);
video.addEventListener('resize', layout);
window.addEventListener('orientationchange', () => setTimeout(layout, 200));

/* ---------- Chụp ảnh ---------- */
const MASTER_JPEG_Q = 0.96; // bản gốc trong IndexedDB: tối đa 16MP, JPEG 96% để giữ nét
const stampName = ext => {
  const d = nowDate();
  return `DauAnh_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.${ext}`;
};
function flashShutter() {
  const el = $('flash');
  el.hidden = false; el.style.opacity = '0.68';
  requestAnimationFrame(() => { el.style.opacity = '0'; setTimeout(() => { el.hidden = true; }, 170); });
}
function appendDeviceBar(photoCanvas, data) {
  if (!data || !data.bar) return photoCanvas;
  const W = photoCanvas.width, H = photoCanvas.height;
  const barH = Math.max(1, Math.round(Math.min(W, H) * BAR_K));
  const out = document.createElement('canvas');
  out.width = W; out.height = H + barH;
  const octx = out.getContext('2d');
  octx.fillStyle = '#ffffff'; octx.fillRect(0, 0, W, H + barH);
  octx.drawImage(photoCanvas, 0, 0);
  drawDeviceBar(octx, W, barH, H, data);
  return out;
}
function takePhoto() {
  if (!ready || capturing || !video.videoWidth) return;
  capturing = true; updateShutter(); flashShutter();
  const c = document.createElement('canvas');
  const crop = cropRect();
  // Đảm bảo không vượt giới hạn 16MP trên iOS Safari
  const k = Math.min(1, Math.sqrt(16e6 / (crop.w * crop.h)));
  c.width = Math.max(1, Math.round(crop.w * k));
  c.height = Math.max(1, Math.round(crop.h * k));
  const ctx = c.getContext('2d');
  drawVideo(ctx, c.width, c.height, facing === 'user' && opts.mirror);
  const st = computeAutoStats(c, c.width, c.height);
  if (st) autoAdj = Object.assign({}, st, { ready: true });
  applyColorToCanvas(ctx, c.width, c.height);
  if (Number(opts.sharpness) > 0) applySharpen(ctx, c.width, c.height, opts.sharpness);
  const data = stampData(false);
  if (!data.bar) drawStamp(ctx, c.width, c.height, data);
  const out = appendDeviceBar(c, data);
  const q = MASTER_JPEG_Q;
  const name = stampName('jpg');
  out.toBlob(blob => {
    c.width = c.height = 0;
    if (out !== c) out.width = out.height = 0;
    capturing = false; updateShutter();
    if (!blob || blob.size < 100) return toast('Không tạo được ảnh, hãy thử lại.');
    showResult(new File([blob], name, { type: 'image/jpeg' }));
  }, 'image/jpeg', q);
}

/* ---------- Chụp nét bằng camera gốc ---------- */
$('hdBtn').onclick = () => $('hdInput').click();
$('hdInput').onchange = async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  if (file.lastModified > 0 && Date.now() - file.lastModified > 180000) return toast('Chỉ đóng dấu ảnh vừa chụp.');
  const url = URL.createObjectURL(file);
  toast('Đang đóng dấu ảnh nét…');
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, Math.sqrt(16e6 / (img.naturalWidth * img.naturalHeight)));
    const c = document.createElement('canvas');
    c.width = Math.floor(img.naturalWidth * k); c.height = Math.floor(img.naturalHeight * k);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const st = computeAutoStats(c, c.width, c.height);
    if (st) autoAdj = Object.assign({}, st, { ready: true });
    applyColorToCanvas(ctx, c.width, c.height);
    if (Number(opts.sharpness) > 0) applySharpen(ctx, c.width, c.height, Math.min(50, opts.sharpness));
    const data = stampData(false);
    if (!data.bar) drawStamp(ctx, c.width, c.height, data);
    const out = appendDeviceBar(c, data);
    const q = MASTER_JPEG_Q;
    const blob = await new Promise(ok => out.toBlob(ok, 'image/jpeg', q));
    c.width = c.height = 0;
    if (out !== c) out.width = out.height = 0;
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
function applyVideoColorFallback(ctx, rect) {
  if (!rect) return true;
  const p = colorParams();
  // Tránh getImageData/putImageData mỗi khung hình (gây lag nặng 3–5fps trên iPhone).
  // Dùng lớp phủ GPU siêu nhẹ để giữ độ mượt 30fps khi trình duyệt không hỗ trợ ctx.filter.
  const briDelta = p.bri - 1;
  if (Math.abs(briDelta) > 0.02) {
    ctx.save();
    ctx.fillStyle = briDelta > 0 ? '#ffffff' : '#000000';
    ctx.globalAlpha = Math.min(0.35, Math.abs(briDelta) * 0.45);
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.restore();
  }
  return true;
}
function needsVideoColorFallback(ctx) {
  if (!('filter' in ctx)) return true;
  try {
    const prev = ctx.filter;
    ctx.filter = 'brightness(1)';
    const ok = ctx.filter === 'brightness(1)';
    ctx.filter = prev || 'none';
    return !ok;
  } catch { return true; }
}
function startRecording() {
  if (!ready || recording || !stream) return;
  const mime = pickMime();
  const canvas = document.createElement('canvas');
  if (mime === null || !canvas.captureStream) return toast('Phiên bản trình duyệt này chưa hỗ trợ quay video.');

  const crop = cropRect();
  const mobile = /iPad|iPhone|iPod|Android/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // Mức mặc định 1080p dùng cạnh tối đa 1280 trên điện thoại để quay mượt 30fps không giật/nóng máy.
  const maxEdge = (mobile && opts.res === '1080') ? 1280 : 1920;
  const k = Math.min(1, maxEdge / Math.max(crop.w, crop.h));
  const vidW = Math.max(2, Math.round(crop.w * k / 2) * 2);
  const vidH = Math.max(2, Math.round(crop.h * k / 2) * 2);
  const barH = 0;
  // KHÓA: mọi ảnh/video dùng Dấu ảnh; không thêm thanh thiết bị.
  canvas.width = vidW;
  canvas.height = vidH + barH;
  canvas.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d', { alpha: false });
  const layer = document.createElement('canvas');
  // Cấp phát layer 1 lần duy nhất thay vì đổi kích thước mỗi giây (tránh giật GC trên Safari).
  layer.width = canvas.width; layer.height = canvas.height;
  const lctx = layer.getContext('2d');
  const mirror = facing === 'user' && opts.mirror;
  const useFilter = !needsVideoColorFallback(ctx);
  const rec = {
    canvas, raf: 0, key: '', chunks: [], start: Date.now(), done: false,
    lastFrameAt: 0, lastVidTime: -1, lastStampCheck: 0, lastSec: -1,
    filterCss: previewFilterCSS(), tint: tintInfo(), stampReady: false
  };

  const draw = (now) => {
    const ts = now || performance.now();
    // Khóa nhịp 30fps và bỏ qua khung video trùng để giảm tải CPU/GPU.
    if (rec.lastFrameAt && (ts - rec.lastFrameAt) < 31 && video.currentTime === rec.lastVidTime) {
      rec.raf = requestAnimationFrame(draw);
      return;
    }
    const elapsedSec = Math.floor((Date.now() - rec.start) / 1000);
    if (elapsedSec !== rec.lastSec) {
      rec.lastSec = elapsedSec;
      $('recTime').textContent = pad(Math.floor(elapsedSec / 60)) + ':' + pad(elapsedSec % 60);
    }
    rec.lastFrameAt = ts;
    rec.lastVidTime = video.currentTime;

    if (!rec.stampReady || (ts - rec.lastStampCheck) >= 250) {
      rec.lastStampCheck = ts;
      rec.filterCss = previewFilterCSS();
      rec.tint = tintInfo();
      const data = stampData(false);
      const key = JSON.stringify(data) + canvas.width + 'x' + vidH + ':' + barH;
      if (key !== rec.key) {
        rec.key = key;
        lctx.clearRect(0, 0, layer.width, layer.height);
        if (!data.bar) drawStamp(lctx, layer.width, vidH, data);
        if (barH > 0 && data.bar) drawDeviceBar(lctx, layer.width, barH, vidH, data);
        rec.stampReady = true;
      }
    }

    const c = cropRect(), scale = Math.min(canvas.width / c.w, vidH / c.h);
    const dw = c.w * scale, dh = c.h * scale;
    if (dw < canvas.width - 1 || dh < vidH - 1 || barH > 0) {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (useFilter && rec.filterCss !== 'none') ctx.filter = rec.filterCss;
    const r = drawVideo(ctx, canvas.width, vidH, mirror, 'low');
    if (useFilter && rec.filterCss !== 'none') ctx.filter = 'none';
    else if (r && !useFilter) applyVideoColorFallback(ctx, r);

    if (r && rec.tint.alpha > 0.01) {
      ctx.save();
      // source-over tăng tốc phần cứng thay cho soft-light (tránh tụt fps trên điện thoại).
      ctx.globalAlpha = Math.min(0.3, rec.tint.alpha * 0.35);
      ctx.fillStyle = rec.tint.color;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.restore();
    }
    if (r && rec.stampReady) ctx.drawImage(layer, 0, 0);
    rec.raf = requestAnimationFrame(draw);
  };

  try {
    draw(performance.now());
    const out = canvas.captureStream(30);
    if (hasAudioTrack) stream.getAudioTracks().forEach(t => { if (t.readyState === 'live') out.addTrack(t); });
    rec.track = out.getVideoTracks()[0];
    const bps = maxEdge <= 1280 ? 5e6 : opts.res === '2160' ? 10e6 : 8e6;
    recorder = new MediaRecorder(out, { ...(mime && { mimeType: mime }), videoBitsPerSecond: bps, audioBitsPerSecond: 128e3 });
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
    // Chia gói mỗi 1 giây để tránh dồn RAM và khựng máy lúc bấm dừng quay.
    r.start(1000);
    recording = rec;
    $('recBadge').hidden = false; $('gpsChip').hidden = true; $('settingsBtn').hidden = true; $('hdBtn').disabled = true; $('gridBtn').hidden = true;
    $('stageTopLeft').hidden = true; $('stageRail').hidden = true;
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
  $('recBadge').hidden = true; $('gpsChip').hidden = false; $('settingsBtn').hidden = false; $('hdBtn').disabled = false; $('gridBtn').hidden = false;
  $('stageTopLeft').hidden = false; $('stageRail').hidden = false;
  wakeLock?.release().catch(() => {}); wakeLock = null;
  updateShutter();
}
function stopRecording() {
  if (!recording) return;
  const rec = recording; recording = null;
  cancelAnimationFrame(rec.raf);
  try {
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    else finishRecording(rec);
  } catch { finishRecording(rec); }
  updateShutter();
}

/* ---------- Thư viện trong app + Lưu / Chia sẻ ---------- */
let shots = [], current = 0, resultFile = null, resultUrl = '', thumbUrl = '', lastShotId = 0, exporting = false;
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
function fmtBytes(n) {
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1024) return Math.round(n) + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + ' MB';
  return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}
function saveQualityLabel(v = opts.saveQuality) {
  return v === 'small' ? 'Tiết kiệm (mục tiêu ≤ 4MB)' : v === 'balanced' ? 'Cân bằng (mục tiêu ≤ 8MB)' : 'Sắc nét nhất (giữ độ phân giải)';
}
let persistState = 'unknown', storageWarnShown = false;
function persistLabel() {
  return persistState === 'granted' ? 'Lưu bền: đã bật (trình duyệt hạn chế tự xóa).'
    : persistState === 'denied' ? 'Lưu bền: trình duyệt chưa cấp; ảnh vẫn nằm trên máy đến khi bạn xóa dữ liệu trang.'
    : persistState === 'unsupported' ? 'Lưu bền: trình duyệt không hỗ trợ xin cấp.'
    : 'Lưu bền: đang kiểm tra…';
}
async function ensurePersistentStorage() {
  try {
    if (navigator.storage && navigator.storage.persisted) {
      let ok = await navigator.storage.persisted();
      if (!ok && navigator.storage.persist) ok = await navigator.storage.persist();
      persistState = ok ? 'granted' : 'denied';
    } else persistState = 'unsupported';
  } catch { persistState = 'denied'; }
  await refreshStorageInfo();
}
async function refreshStorageInfo() {
  const el = $('storageInfo'); if (!el) return;
  let est = null;
  try { if (navigator.storage && navigator.storage.estimate) est = await navigator.storage.estimate(); } catch {}
  const used = est && Number.isFinite(est.usage) ? est.usage : null;
  const quota = est && Number.isFinite(est.quota) ? est.quota : null;
  let text, nearFull = false;
  if (used != null && quota != null && quota > 0) {
    const remain = Math.max(0, quota - used);
    nearFull = remain < 50 * 1024 * 1024 || used / quota >= 0.9;
    text = `Đã dùng ${fmtBytes(used)} / ${fmtBytes(quota)} · còn trống ${fmtBytes(remain)} · thư viện app: ${shots.length} mục. ${persistLabel()}`;
  } else {
    text = `Trình duyệt không báo dung lượng còn trống · thư viện app: ${shots.length} mục. ${persistLabel()}`;
  }
  el.textContent = text;
  el.classList.toggle('warn', nearFull);
  if (nearFull) {
    if (!storageWarnShown) { storageWarnShown = true; toast('Dung lượng thiết bị gần đầy: hãy lưu ảnh quan trọng ra máy rồi xóa bớt trong Thư viện app.'); }
  } else storageWarnShown = false;
}
const GALLERY_ICON_HTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="9.5" r="1.5"/><path d="M20.5 15.5l-4.5-4.5-7 7"/></svg>';
function updateThumb() {
  if (thumbUrl) URL.revokeObjectURL(thumbUrl);
  thumbUrl = '';
  const box = $('galleryThumb'), first = shots[0];
  if (!box) return;
  if (first && first.file.type.startsWith('image')) {
    thumbUrl = URL.createObjectURL(first.file);
    box.replaceChildren(Object.assign(new Image(), { src: thumbUrl, alt: '' }));
  } else if (first) {
    box.textContent = 'Video';
  } else {
    box.innerHTML = GALLERY_ICON_HTML;
  }
}
async function addShot(file) {
  lastShotId = Math.max(Date.now(), lastShotId + 1);
  const shot = { id: lastShotId, file, createdAt: Date.now() };
  shots.unshift(shot); updateThumb();
  showShot(0);
  const saved = await dbRun('readwrite', s => s.put({ id: shot.id, blob: file, name: file.name, type: file.type, createdAt: shot.createdAt }));
  if (!saved) toast('Không giữ được trong thư viện app (có thể hết dung lượng). Hãy bấm "Lưu vào máy" hoặc "Chia sẻ" ngay.');
  refreshStorageInfo();
}
function releasePreview() {
  $('preview').replaceChildren();
  if (resultUrl) URL.revokeObjectURL(resultUrl);
  resultUrl = ''; resultFile = null;
}
function showShot(i) {
  releasePreview();
  swipe = null;
  resetResultButtons();
  resetResultPrep();
  if (!shots.length) { $('result').hidden = true; $('navHint').hidden = true; return; }
  current = Math.max(0, Math.min(i, shots.length - 1));
  const file = resultFile = shots[current].file;
  resultUrl = URL.createObjectURL(file);
  const isVideo = file.type.startsWith('video');
  const el = document.createElement(isVideo ? 'video' : 'img');
  if (isVideo) { el.controls = true; el.playsInline = true; el.setAttribute('playsinline', ''); el.preload = 'metadata'; }
  el.src = resultUrl;
  $('preview').replaceChildren(el);
  const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
  const viaShare = saveViaShare(file);
  $('shareBtn').hidden = viaShare;
  $('downloadBtn').textContent = saveLabel(file);
  let info = 'Bấm "Lưu vào máy" để tải file trực tiếp về mục Tải xuống/Tệp.';
  if (canShare) info += ` Bấm "Chia sẻ" để mở bảng chia sẻ${isVideo ? ' (trên iPhone chọn "Lưu video" để đưa vào Thư viện Ảnh)' : ' (trên iPhone chọn "Lưu hình ảnh" để đưa vào Thư viện Ảnh)'}.`;
  else info += ' Máy này không hỗ trợ chia sẻ file, hãy dùng "Lưu vào máy".';
  if (file.type.includes('webm')) info += ' Video WebM không lưu được vào Ảnh; hãy lưu vào Tệp.';
  info += isVideo ? ' Video giữ nguyên bản ghi, không nén lại.' : ` Chất lượng khi lưu: ${saveQualityLabel()}.`;
  if (shots.length > 1) info += ' Thư viện còn mục khác: vuốt ngang qua lại trên ảnh để lướt nhanh.';
  if (viaShare) {
    info = file.type.includes('webm') ? 'Bấm "Lưu video" rồi chọn "Lưu vào Tệp" (WebM không vào được app Ảnh).'
      : `Bấm "${saveLabel(file)}" rồi chọn "${isVideo ? 'Lưu video' : 'Lưu hình ảnh'}" để đưa vào app Ảnh.`;
    if (shots.length > 1) info += ' Vuốt ngang trên ảnh để xem mục khác.';
  }
  $('resultInfo').textContent = info;
  refreshStorageInfo();
  $('shotPos').textContent = `${current + 1}/${shots.length}`;
  if ($('shotMeta')) $('shotMeta').textContent = `${fmtShotDate(shots[current].createdAt)} · ${fmtBytes(file.size)}`;
  $('navHint').hidden = shots.length < 2;
  $('prevBtn').disabled = current === 0; $('nextBtn').disabled = current === shots.length - 1;
  $('result').hidden = false;
  scheduleResultPrep();
}
const showResult = file => addShot(file);

/* Tạo file hoàn chỉnh đúng lúc người dùng bấm Lưu vào máy hoặc Chia sẻ.
   Bản gốc trong app là JPEG 96% tối đa 16MP; chế độ Cân bằng / Tiết kiệm chỉ
   nén lại khi file vượt mục tiêu 8MB / 4MB, ưu tiên giữ độ phân giải và độ nét. */
function loadImageFile(file) {
  return new Promise((ok, bad) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); bad(new Error('image decode')); };
    img.src = url;
  });
}
function canvasJpegBlob(canvas, q) {
  return new Promise(ok => canvas.toBlob(b => ok(b), 'image/jpeg', q));
}
function exportedName(file) {
  const base = (file.name || 'DauAnh').replace(/\.[^.]+$/, '');
  return base + '.jpg';
}
async function exportPhotoFile(file, modeOverride) {
  const reqMode = modeOverride === undefined ? opts.saveQuality : modeOverride;
  const mode = ['best', 'balanced', 'small'].includes(reqMode) ? reqMode : 'best';
  if (mode === 'best' || file.type.includes('webm') || !file.type.startsWith('image/')) return file;
  const target = mode === 'small' ? 4 * 1024 * 1024 : 8 * 1024 * 1024;
  if (file.size <= target) return file;
  const img = await loadImageFile(file);
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
  if (!W || !H) return file;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  const tryAt = async (w, h, qs) => {
    c.width = w; c.height = h;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    let last = null;
    for (const q of qs) {
      const blob = await canvasJpegBlob(c, q);
      if (!blob) continue;
      last = blob;
      if (blob.size <= target) return blob;
    }
    return last;
  };
  // Ưu tiên giữ nguyên độ phân giải, hạ chất lượng JPEG vừa đủ đạt mục tiêu.
  let blob = await tryAt(W, H, [0.95, 0.92, 0.9, 0.88, 0.85, 0.82]);
  if (blob && blob.size > target) {
    let scale = 0.86;
    while (scale >= 0.34) {
      const w = Math.max(1, Math.round(W * scale)), h = Math.max(1, Math.round(H * scale));
      blob = await tryAt(w, h, [0.9, 0.86, 0.82, 0.78]);
      if (blob && blob.size <= target) break;
      scale *= 0.86;
    }
  }
  c.width = c.height = 0;
  if (!blob) return file;
  return new File([blob], exportedName(file), { type: 'image/jpeg', lastModified: Date.now() });
}
async function exportForSave(file, modeOverride) {
  if (!file) return null;
  if (!file.type.startsWith('image')) return file;
  return await exportPhotoFile(file, modeOverride);
}
async function getExportFile() {
  if (!resultFile || exporting) return null;
  exporting = true;
  const isImage = resultFile.type.startsWith('image/');
  const mode = opts.saveQuality || 'best';
  if (isImage && mode !== 'best' && needsExport(resultFile, mode)) toast('Đang tối ưu file theo mức ' + saveQualityLabel(mode) + '…');
  try { return await exportForSave(resultFile, mode); }
  catch { toast('Không tạo được file lưu, hãy thử lại.'); return null; }
  finally { exporting = false; }
}
function modeTargetBytes(mode) { return mode === 'small' ? 4 * 1024 * 1024 : 8 * 1024 * 1024; }
function directFileForSave(file, mode = opts.saveQuality || 'best') {
  if (!file || !file.type.startsWith('image/')) return true;
  if (file.type.includes('webm')) return true;
  if (mode === 'best') return true;
  return file.size <= modeTargetBytes(mode);
}
function needsExport(file, mode = opts.saveQuality || 'best') {
  return !!file && file.type.startsWith('image/') && !file.type.includes('webm') && !directFileForSave(file, mode);
}
function isIOSDevice() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
function isStandaloneApp() {
  return navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
}
function safeDownloadName(f) {
  let name = String((f && f.name) || 'DauAnh').replace(/[\/\\:*?"<>|]+/g, '_').trim();
  const type = String((f && f.type) || '').toLowerCase();
  if (!/\.[a-z0-9]{2,5}$/i.test(name)) {
    if (type.includes('png')) name += '.png';
    else if (type.includes('mp4')) name += '.mp4';
    else if (type.includes('webm')) name += '.webm';
    else name += '.jpg';
  }
  return name;
}
function triggerDownload(f) {
  if (!f) return { ok: false, method: 'none', name: '' };
  const name = safeDownloadName(f);
  const blob = f instanceof Blob ? new Blob([f], { type: f.type || 'application/octet-stream' }) : f;
  if (!('download' in HTMLAnchorElement.prototype)) {
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [f] })) {
      callShare([f], false);
      return { ok: true, method: 'share', name };
    }
    try {
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      return { ok: true, method: 'open', name };
    } catch { return { ok: false, method: 'none', name }; }
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Giữ blob URL 60 giây để video/ảnh dung lượng lớn trên iOS không bị ngắt giữa chừng.
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return { ok: true, method: 'download', name };
  } catch {
    return { ok: false, method: 'none', name };
  }
}
function saveDoneToast(res, fileSize) {
  if (!res || !res.ok) return toast('Không tải được file, hãy thử bấm "Chia sẻ" hoặc nhấn giữ ảnh.');
  if (res.method === 'share') return;
  if (res.method === 'open') return toast('Đã mở file ở tab mới — nhấn giữ để lưu vào máy.');
  if (isIOSDevice()) {
    const tip = isStandaloneApp() ? ' (nếu không thấy mũi tên tải, dùng nút "Chia sẻ" → "Lưu hình ảnh/video")' : '';
    toast(`Đã gửi ${res.name} (${fmtBytes(fileSize)}) vào Tệp → Tải về. Muốn lưu vào app Ảnh: bấm "Chia sẻ" → "Lưu hình ảnh/video"${tip}.`);
  } else {
    toast(`Đã tải ${res.name} (${fmtBytes(fileSize)}) về thư mục Tải xuống.`);
  }
}
/* ---------- Chuẩn bị file xuất sẵn (giảm mất quyền thao tác trên iOS) ---------- */
const resultPrep = { key: '', files: null, promise: null };
function resetResultPrep() { resultPrep.key = ''; resultPrep.files = null; resultPrep.promise = null; }
function resultPrepKey(file, mode) {
  const shot = shots[current];
  return `${mode}|${shot ? shot.id : 0}|${file.name}|${file.size}|${file.lastModified || 0}`;
}
function startResultPrep() {
  const f = resultFile, mode = opts.saveQuality || 'best';
  if (!f || !needsExport(f, mode)) return null;
  const key = resultPrepKey(f, mode);
  if (resultPrep.key === key && (resultPrep.files || resultPrep.promise)) return resultPrep;
  resultPrep.key = key; resultPrep.files = null; resultPrep.promise = null;
  const st = resultPrep;
  const p = exportPhotoFile(f, mode).then(out => {
    if (st.key === key) { st.files = out; st.promise = null; }
    return out;
  }).catch(err => {
    if (st.key === key) { st.key = ''; st.files = null; st.promise = null; }
    throw err;
  });
  st.promise = p; p.catch(() => {});
  return st;
}
function scheduleResultPrep() {
  resetResultPrep();
  const f = resultFile, mode = opts.saveQuality || 'best';
  if (!f || $('result').hidden || !needsExport(f, mode)) return;
  // Chuẩn bị file nền ngay khi mở kết quả để nút Chia sẻ gọi navigator.share ngay trong thao tác người dùng.
  setTimeout(() => {
    if (resultFile === f && (opts.saveQuality || 'best') === mode && !$('result').hidden) startResultPrep();
  }, 80);
}
function saveViaShare(file) {
  return isIOSDevice() && !!(navigator.share && navigator.canShare && file && navigator.canShare({ files: [file] }));
}
const saveLabel = file => !saveViaShare(file) ? 'Lưu vào máy' : file.type.startsWith('video') ? 'Lưu video' : 'Lưu ảnh';
function resetResultButtons() {
  const d = $('downloadBtn'), s = $('shareBtn');
  if (d) { d.textContent = saveLabel(resultFile); d.disabled = false; d.removeAttribute('aria-busy'); delete d.dataset.idleLabel; }
  if (s) { s.textContent = 'Chia sẻ'; s.disabled = false; s.removeAttribute('aria-busy'); delete s.dataset.idleLabel; }
}
function setBtnBusy(btn, busyText) {
  if (!btn) return;
  if (busyText) {
    if (btn.dataset.idleLabel === undefined) btn.dataset.idleLabel = btn.textContent;
    btn.textContent = busyText; btn.disabled = true; btn.setAttribute('aria-busy', 'true');
  } else {
    if (btn.dataset.idleLabel !== undefined) { btn.textContent = btn.dataset.idleLabel; delete btn.dataset.idleLabel; }
    btn.disabled = false; btn.removeAttribute('aria-busy');
  }
}
function callShare(files, afterWait) {
  if (!files || !files.length) { toast('Không có file để chia sẻ.'); return; }
  if (!navigator.share || !navigator.canShare || !navigator.canShare({ files })) {
    toast('Máy này không hỗ trợ Chia sẻ file, hãy bấm "Lưu vào máy".'); return;
  }
  const again = files.length === 1 && saveViaShare(files[0]) ? saveLabel(files[0]) : 'Chia sẻ';
  const retryMsg = `File đã sẵn sàng — bấm "${again}" lần nữa.`;
  const failMsg = 'Không chia sẻ được, hãy bấm "Lưu vào máy".';
  const onErr = err => {
    if (err && err.name === 'AbortError') return;
    if (afterWait && err && (err.name === 'NotAllowedError' || err.name === 'InvalidStateError')) { toast(retryMsg); return; }
    toast(failMsg);
  };
  try {
    const p = navigator.share(isIOSDevice() ? { files } : { files, title: files.length === 1 ? files[0].name : `DA Stamp · ${files.length} mục` });
    if (p && p.catch) p.catch(onErr);
  } catch (err) { onErr(err); }
}

/* ---------- Kết quả: Lưu vào máy / Chia sẻ / Xóa ---------- */
$('prevBtn').onclick = () => showShot(current - 1);
$('nextBtn').onclick = () => showShot(current + 1);
$('deleteBtn').onclick = () => {
  if (!shots[current] || !confirm('Xóa mục này khỏi thư viện của app?')) return;
  const [old] = shots.splice(current, 1);
  thumbCache.delete(old.id);
  dbRun('readwrite', s => s.delete(old.id)); updateThumb(); showShot(current);
  refreshStorageInfo();
};
$('discardBtn').onclick = () => {
  $('result').hidden = true; releasePreview(); resetResultButtons(); resetResultPrep();
  refreshStorageInfo();
};
function shareResult(btn) {
  if (!resultFile) return;
  const f0 = resultFile, mode = opts.saveQuality || 'best';
  if (!navigator.share || !navigator.canShare) { toast('Máy này không hỗ trợ Chia sẻ file, hãy bấm "Lưu vào máy".'); return; }
  if (directFileForSave(f0, mode)) {
    if (!navigator.canShare({ files: [f0] })) { toast('Máy này không hỗ trợ Chia sẻ file, hãy bấm "Lưu vào máy".'); return; }
    callShare([f0], false); return;
  }
  const st = startResultPrep();
  if (!st) { callShare([f0], false); return; }
  if (st.files) { callShare([st.files], false); return; }
  // Chưa chuẩn bị xong: chờ rồi gọi chia sẻ (một số trình duyệt sẽ yêu cầu bấm lại — có thông báo).
  setBtnBusy(btn, 'Đang chuẩn bị…');
  st.promise.then(file => {
    if (resultFile === f0) setBtnBusy(btn, null);
    if (resultFile !== f0) return;
    callShare([file], true);
  }).catch(() => {
    if (resultFile === f0) { setBtnBusy(btn, null); toast('Không tạo được file lưu, hãy thử lại.'); }
  });
}
$('shareBtn').onclick = () => shareResult($('shareBtn'));
$('downloadBtn').onclick = () => {
  if (!resultFile) return;
  if (saveViaShare(resultFile)) return shareResult($('downloadBtn'));
  const f0 = resultFile, mode = opts.saveQuality || 'best', btn = $('downloadBtn');
  if (directFileForSave(f0, mode)) {
    saveDoneToast(triggerDownload(f0), f0.size);
    return;
  }
  const st = startResultPrep();
  if (!st) {
    saveDoneToast(triggerDownload(f0), f0.size);
    return;
  }
  if (st.files) {
    saveDoneToast(triggerDownload(st.files), st.files.size);
    return;
  }
  // File chưa chuẩn bị xong: chờ rồi kiểm tra thời gian để tránh mất quyền tải xuống trên iOS/Chrome.
  const t0 = performance.now();
  setBtnBusy(btn, 'Đang chuẩn bị…');
  st.promise.then(file => {
    if (resultFile === f0) setBtnBusy(btn, null);
    if (resultFile !== f0) return;
    if (performance.now() - t0 < 350) {
      saveDoneToast(triggerDownload(file), file.size);
    } else {
      btn.textContent = 'Sẵn sàng · Lưu lại';
      toast('File đã sẵn sàng — bấm "Lưu vào máy" lần nữa để tải xuống.');
    }
  }).catch(() => {
    if (resultFile === f0) { setBtnBusy(btn, null); toast('Không tạo được file lưu, hãy thử lại.'); }
  });
};
$('storageRefreshBtn').onclick = () => {
  ensurePersistentStorage().then(() => toast('Đã kiểm tra dung lượng và xin lưu bền.'));
};

/* ---------- Thư viện dạng lưới + chọn nhiều ---------- */
const thumbCache = new Map();
let libSelecting = false, libRenderToken = 0, libBusy = false;
const libSelected = new Set();
const libPrep = { key: '', files: null, promise: null, timer: 0 };

async function thumbForShot(shot) {
  if (!shot.file.type.startsWith('image/')) return '';
  if (thumbCache.has(shot.id)) return thumbCache.get(shot.id);
  const url = URL.createObjectURL(shot.file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, 220 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/jpeg', 0.72);
    if (thumbCache.size >= 400) thumbCache.delete(thumbCache.keys().next().value);
    thumbCache.set(shot.id, data);
    return data;
  } catch { return ''; }
  finally { URL.revokeObjectURL(url); }
}
function fmtShotDate(ts) {
  const d = new Date(Number(ts) || Date.now());
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function selectedShotsNewestFirst() { return shots.filter(s => libSelected.has(s.id)); }
function libSelKey(mode, list) { return mode + '|' + list.map(s => s.id + ':' + s.file.size).join(','); }
function resetLibPrep() {
  clearTimeout(libPrep.timer); libPrep.timer = 0;
  libPrep.key = ''; libPrep.files = null; libPrep.promise = null;
}
function needsLibPrep(list, mode) { return list.some(s => needsExport(s.file, mode)); }
function startLibPrep() {
  const list = selectedShotsNewestFirst(), mode = opts.saveQuality || 'best';
  if (!list.length) return null;
  if (!needsLibPrep(list, mode)) { resetLibPrep(); return null; }
  const key = libSelKey(mode, list);
  if (libPrep.key === key && (libPrep.files || libPrep.promise)) return libPrep;
  clearTimeout(libPrep.timer); libPrep.timer = 0;
  libPrep.key = key; libPrep.files = null; libPrep.promise = null;
  const st = libPrep, out = [];
  let chain = Promise.resolve();
  for (const sh of list) {
    chain = chain.then(async () => {
      if (st.key !== key) throw new Error('stale');
      const f = directFileForSave(sh.file, mode) ? sh.file : await exportPhotoFile(sh.file, mode);
      if (st.key !== key) throw new Error('stale');
      out.push(f);
      st.files = out.slice();
    });
  }
  const p = chain.then(() => { if (st.key === key) { st.files = out.slice(); st.promise = null; } return out.slice(); })
    .catch(err => {
      if (st.key === key) { st.key = ''; st.files = null; st.promise = null; }
      throw err;
    });
  st.promise = p; p.catch(() => {});
  return st;
}
function scheduleLibPrep(delay = 300) {
  clearTimeout(libPrep.timer); libPrep.timer = 0;
  const list = selectedShotsNewestFirst(), mode = opts.saveQuality || 'best';
  if (!list.length || !needsLibPrep(list, mode)) { resetLibPrep(); return; }
  const key = libSelKey(mode, list);
  if (libPrep.key === key && (libPrep.files || libPrep.promise)) return;
  libPrep.timer = setTimeout(() => {
    libPrep.timer = 0;
    if ($('library').hidden || !libSelecting) return;
    const cur = selectedShotsNewestFirst();
    if (libSelKey(opts.saveQuality || 'best', cur) !== key || libPrep.key === key) return;
    startLibPrep();
  }, delay);
}
function setLibBusy(busyId, busyText) {
  libBusy = !!busyId;
  $('libSelectBtn').disabled = libBusy; $('libCloseBtn').disabled = libBusy; $('libSelectAllBtn').disabled = libBusy;
  const ids = ['libShareBtn', 'libSaveBtn', 'libDeleteBtn'];
  for (const id of ids) {
    const b = $(id);
    if (libBusy) { b.disabled = true; }
    else {
      if (b.dataset.idleLabel !== undefined) { b.textContent = b.dataset.idleLabel; delete b.dataset.idleLabel; }
      b.removeAttribute('aria-busy');
    }
  }
  if (libBusy && busyId) {
    const b = $(busyId);
    if (b.dataset.idleLabel === undefined) b.dataset.idleLabel = b.textContent;
    b.textContent = busyText; b.setAttribute('aria-busy', 'true');
  }
  if (!libBusy) updateLibSelectionUI();
}
function updateLibSelectionUI() {
  const grid = $('libGrid'), total = shots.length, n = libSelected.size;
  grid.classList.toggle('selecting', libSelecting);
  grid.querySelectorAll('.libTile').forEach(t => {
    const on = libSelected.has(Number(t.dataset.id));
    t.classList.toggle('sel', on); t.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  $('libSelectBtn').textContent = libSelecting ? 'Hủy chọn' : 'Chọn';
  $('libSelectAllBtn').hidden = !libSelecting || !total;
  $('libSelectAllBtn').textContent = total && n === total ? 'Bỏ chọn tất cả' : 'Chọn tất cả';
  $('libCount').textContent = total === 0 ? '0 mục'
    : libSelecting ? (n ? `Đã chọn ${n}/${total} mục` : `Chạm vào từng mục để chọn (${total} mục)`)
    : `${total} mục · chạm ảnh để xem, vuốt ngang để lướt`;
  $('libActions').hidden = !libSelecting;
  for (const [id, label] of [['libShareBtn', 'Chia sẻ'], ['libSaveBtn', 'Lưu'], ['libDeleteBtn', 'Xóa']]) {
    const b = $(id);
    if (!libBusy) b.textContent = n ? `${label} (${n})` : label;
    b.disabled = libBusy || !n;
  }
}
async function fillLibThumbs(token) {
  const tiles = [...$('libGrid').querySelectorAll('.libTile')];
  let i = 0;
  const worker = async () => {
    while (i < tiles.length && token === libRenderToken) {
      const tile = tiles[i++], idx = Number(tile.dataset.idx), shot = shots[idx];
      if (!shot || shot.file.type.startsWith('video')) continue;
      const url = await thumbForShot(shot);
      if (token !== libRenderToken) return;
      const img = tile.querySelector('img');
      if (img && url && shot.id === Number(tile.dataset.id)) img.src = url;
    }
  };
  await Promise.all([worker(), worker()]);
}
function renderLibrary() {
  const grid = $('libGrid'), total = shots.length;
  const token = ++libRenderToken;
  if (libSelected.size) { for (const id of [...libSelected]) if (!shots.some(s => s.id === id)) libSelected.delete(id); }
  if (!total) { libSelecting = false; libSelected.clear(); resetLibPrep(); }
  $('libEmpty').hidden = total > 0;
  grid.hidden = total === 0;
  const frag = document.createDocumentFragment();
  shots.forEach((s, idx) => {
    const tile = document.createElement('button');
    const isVideo = s.file.type.startsWith('video');
    tile.type = 'button';
    tile.className = 'libTile';
    tile.dataset.id = String(s.id); tile.dataset.idx = String(idx);
    tile.setAttribute('aria-label', `${isVideo ? 'Video' : 'Ảnh'} ${idx + 1}, ${fmtShotDate(s.createdAt)}`);
    const check = Object.assign(document.createElement('span'), { className: 'tileCheck', textContent: '✓' });
    const ph = Object.assign(document.createElement('span'), { className: 'tilePh', textContent: isVideo ? 'Video' : 'Ảnh' });
    const meta = Object.assign(document.createElement('span'), { className: 'tileMeta', textContent: (isVideo ? '▶ ' : '') + fmtShotDate(s.createdAt) });
    tile.append(ph, meta, check);
    if (!isVideo) {
      const img = document.createElement('img'); img.alt = ''; img.decoding = 'async'; img.hidden = true;
      img.addEventListener('load', () => { if (tile.isConnected) { img.hidden = false; ph.hidden = true; } });
      tile.insertBefore(img, ph);
    }
    frag.appendChild(tile);
  });
  grid.replaceChildren(frag);
  updateLibSelectionUI();
  if (total) fillLibThumbs(token);
}
let libCols = Number(store.get('libCols', 3));
if (![2, 3, 4].includes(libCols)) libCols = 3;
function applyLibCols() {
  const grid = $('libGrid'), btn = $('libColsBtn');
  if (grid) {
    grid.classList.remove('cols-2', 'cols-3', 'cols-4');
    grid.classList.add('cols-' + libCols);
  }
  if (btn) btn.textContent = `${libCols} cột`;
}
function openLibrary(focusId) {
  if (!shots.length) { toast('Chưa có ảnh nào. Bấm nút tròn để chụp.'); return; }
  libSelecting = false; libSelected.clear(); libBusy = false; resetLibPrep();
  $('library').hidden = false;
  const p = $('library').querySelector('.panel'); if (p && !focusId) p.scrollTop = 0;
  applyLibCols();
  renderLibrary();
  if (focusId) {
    requestAnimationFrame(() => {
      const tile = $('libGrid').querySelector(`.libTile[data-id="${focusId}"]`);
      if (tile) {
        tile.scrollIntoView({ block: 'center', behavior: 'auto' });
        tile.classList.add('focusPulse');
        setTimeout(() => tile.classList.remove('focusPulse'), 1150);
      }
    });
  }
}
function closeLibrary() {
  $('library').hidden = true;
  libSelecting = false; libSelected.clear(); libRenderToken++; libBusy = false; resetLibPrep();
}
function shrinkToGrid() {
  const activeId = shots[current] ? shots[current].id : 0;
  $('result').hidden = true; releasePreview(); resetResultButtons(); resetResultPrep();
  refreshStorageInfo();
  openLibrary(activeId);
}
$('galleryBtn').onclick = () => openLibrary(0);
$('libCloseBtn').onclick = closeLibrary;
if ($('toGridBtn')) $('toGridBtn').onclick = shrinkToGrid;
if ($('libColsBtn')) $('libColsBtn').onclick = () => {
  libCols = libCols === 3 ? 4 : libCols === 4 ? 2 : 3;
  store.set('libCols', libCols);
  applyLibCols();
};
$('libSelectBtn').onclick = () => {
  if (libBusy) return;
  libSelecting = !libSelecting;
  if (!libSelecting) libSelected.clear();
  resetLibPrep();
  updateLibSelectionUI();
};
$('libSelectAllBtn').onclick = () => {
  if (libBusy) return;
  if (libSelected.size === shots.length) libSelected.clear(); else shots.forEach(s => libSelected.add(s.id));
  updateLibSelectionUI();
  scheduleLibPrep();
};
$('libGrid').addEventListener('click', e => {
  if (libBusy) return;
  const tile = e.target.closest('.libTile'); if (!tile) return;
  const idx = shots.findIndex(s => String(s.id) === tile.dataset.id);
  if (idx < 0) return;
  if (libSelecting) {
    const id = shots[idx].id;
    if (libSelected.has(id)) libSelected.delete(id); else libSelected.add(id);
    updateLibSelectionUI();
    scheduleLibPrep();
  } else {
    closeLibrary();
    showShot(idx);
  }
});
$('libDeleteBtn').onclick = async () => {
  if (libBusy) return;
  const ids = [...libSelected], n = ids.length; if (!n) return;
  if (!confirm(`Xóa ${n} mục đã chọn khỏi thư viện của app? Thao tác này không thể hoàn tác.`)) return;
  setLibBusy('libDeleteBtn', 'Đang xóa…');
  const ok = await dbRun('readwrite', s => { ids.forEach(id => s.delete(id)); return true; });
  shots = shots.filter(s => !ids.includes(s.id));
  ids.forEach(id => { libSelected.delete(id); thumbCache.delete(id); });
  resetLibPrep(); updateThumb(); refreshStorageInfo();
  if (!shots.length) libSelecting = false;
  setLibBusy(null);
  renderLibrary();
  toast(ok ? `Đã xóa ${n} mục khỏi thư viện app.` : `Đã xóa ${n} mục khỏi phiên này nhưng không ghi được vào bộ nhớ app.`);
};
$('libShareBtn').onclick = () => {
  if (libBusy) return;
  const list = selectedShotsNewestFirst(), mode = opts.saveQuality || 'best';
  if (!list.length) return;
  const key = libSelKey(mode, list);
  if (!needsLibPrep(list, mode)) { callShare(list.map(s => s.file), false); return; }
  if (libPrep.key === key && libPrep.files && libPrep.files.length === list.length) { callShare(libPrep.files.slice(), false); return; }
  setLibBusy('libShareBtn', 'Đang chuẩn bị…');
  const st = startLibPrep();
  if (!st || !st.promise) { setLibBusy(null); return; }
  st.promise.then(files => {
    setLibBusy(null);
    if ($('library').hidden) return;
    const cur = selectedShotsNewestFirst();
    if (libSelKey(opts.saveQuality || 'best', cur) !== key) return;
    callShare(files, true);
  }).catch(() => {
    setLibBusy(null);
    toast('Không tạo được file lưu cho một số mục, hãy thử lại.');
  });
};
$('libSaveBtn').onclick = () => {
  if (libBusy) return;
  const list = selectedShotsNewestFirst(), mode = opts.saveQuality || 'best';
  if (!list.length) return;
  const finishBatch = files => {
    let ok = 0, total = 0;
    for (const f of files) {
      const res = triggerDownload(f);
      if (res && res.ok) { ok++; total += f.size; }
    }
    if (!ok) { toast('Không tải được file, hãy thử bấm "Chia sẻ" để lưu.'); return; }
    if (files.length === 1) {
      saveDoneToast({ ok: true, method: 'download', name: safeDownloadName(files[0]) }, files[0].size);
      return;
    }
    let msg = `Đã gửi ${ok}/${files.length} file (${fmtBytes(total)}) tới ${isIOSDevice() ? 'Tệp → Tải về' : 'mục Tải xuống'}.`;
    msg += isIOSDevice()
      ? ' Trên iPhone nên bấm "Chia sẻ" → "Lưu hình ảnh" để lưu tất cả vào app Ảnh.'
      : ' Nếu trình duyệt chỉ lưu 1 file, hãy bấm "Chia sẻ" hoặc lưu từng mục.';
    toast(msg);
  };
  if (!needsLibPrep(list, mode)) { finishBatch(list.map(s => s.file)); return; }
  const key = libSelKey(mode, list);
  if (libPrep.key === key && libPrep.files && libPrep.files.length === list.length) {
    finishBatch(libPrep.files.slice()); return;
  }
  const t0 = performance.now();
  setLibBusy('libSaveBtn', 'Đang chuẩn bị…');
  const st = startLibPrep();
  if (!st || !st.promise) { setLibBusy(null); return; }
  st.promise.then(files => {
    setLibBusy(null);
    if ($('library').hidden) return;
    const cur = selectedShotsNewestFirst();
    if (libSelKey(opts.saveQuality || 'best', cur) !== key) return;
    if (performance.now() - t0 < 350) finishBatch(files);
    else toast('File đã sẵn sàng — bấm "Lưu" lần nữa để tải xuống.');
  }).catch(() => {
    setLibBusy(null);
    toast('Không tạo được file lưu cho một số mục, hãy thử lại.');
  });
};

/* ---------- Vuốt ngang trên ảnh để lướt mục ---------- */
let swipe = null;
const pv = $('preview');
pv.addEventListener('dragstart', e => e.preventDefault());
pv.addEventListener('pointerdown', e => {
  if (!e.isPrimary) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if ($('result').hidden || shots.length < 2 || swipe) return;
  swipe = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, t0: performance.now(), active: false, from: current };
});
pv.addEventListener('pointermove', e => {
  if (!swipe || e.pointerId !== swipe.id) return;
  const dx = e.clientX - swipe.x0, dy = e.clientY - swipe.y0;
  if (!swipe.active) {
    if (Math.abs(dx) < 9 && Math.abs(dy) < 9) return;
    if (Math.abs(dy) >= Math.abs(dx)) { swipe = null; return; }
    swipe.active = true;
    try { pv.setPointerCapture(e.pointerId); } catch {}
    const media = pv.firstElementChild; if (media) media.classList.add('swipeMove');
  }
  swipe.dx = dx;
  const atEdge = (dx > 0 && current === 0) || (dx < 0 && current === shots.length - 1);
  const media = pv.firstElementChild;
  if (media) media.style.transform = `translateX(${atEdge ? dx * 0.26 : dx}px)`;
  if (e.cancelable) e.preventDefault();
});
function finishSwipe(e, cancelled) {
  if (!swipe || (e && e.pointerId !== swipe.id)) return;
  const s = swipe; swipe = null;
  if (!s.active) return;
  const media = pv.firstElementChild;
  const dx = s.dx, dt = Math.max(1, performance.now() - s.t0), vx = dx / dt;
  const threshold = Math.max(40, Math.min(90, pv.clientWidth * 0.16));
  let dir = 0;
  if (!cancelled) {
    if (dx <= -threshold || (vx < -0.5 && dx <= -18)) dir = 1;   // vuốt sang trái → mục cũ hơn
    else if (dx >= threshold || (vx > 0.5 && dx >= 18)) dir = -1; // vuốt sang phải → mục mới hơn
  }
  const target = s.from + dir;
  if (media) media.classList.remove('swipeMove');
  if (dir && target >= 0 && target < shots.length) {
    if (media) {
      media.classList.add('swipeSnap');
      media.style.transform = `translateX(${dir > 0 ? -Math.max(pv.clientWidth, 240) : Math.max(pv.clientWidth, 240)}px)`;
    }
    setTimeout(() => {
      if (!$('result').hidden && shots[s.from] && current === s.from) showShot(target);
    }, 140);
  } else if (media) {
    media.classList.add('swipeSnap');
    media.style.transform = 'translateX(0)';
    setTimeout(() => { media.classList.remove('swipeSnap'); if (media.isConnected) media.style.transform = ''; }, 190);
  }
}
pv.addEventListener('pointerup', e => finishSwipe(e, false));
pv.addEventListener('pointercancel', e => finishSwipe(e, true));

/* Bàn phím: ← mới hơn, → cũ hơn, Esc đóng lớp đang mở */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (!$('library').hidden) { closeLibrary(); return; }
    if (!$('result').hidden && $('guide').hidden && $('settings').hidden) {
      $('result').hidden = true; releasePreview(); resetResultButtons(); resetResultPrep(); refreshStorageInfo();
    }
    return;
  }
  if ($('result').hidden || !$('library').hidden || !$('guide').hidden || !$('settings').hidden) return;
  if (e.key === 'ArrowLeft') { e.preventDefault(); if (current > 0) showShot(current - 1); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); if (current < shots.length - 1) showShot(current + 1); }
});
dbRun('readonly', s => s.getAll()).then(rows => {
  if (!Array.isArray(rows)) return;
  const old = rows.sort((a, b) => b.id - a.id).map(r => ({ id: r.id, file: new File([r.blob], r.name, { type: r.type }), createdAt: r.createdAt || r.id }));
  shots = shots.concat(old.filter(o => !shots.some(n => n.id === o.id)));
  if (shots.length) lastShotId = Math.max(lastShotId, ...shots.map(s => s.id));
  updateThumb();
  refreshStorageInfo();
});

/* ---------- Logo ---------- */
function setLogo(dataUrl) {
  return new Promise(ok => {
    const img = new Image();
    img.onload = () => { logoImg = img; logoVersion++; lastKey = ''; ok(true); };
    img.onerror = () => ok(false);
    img.src = dataUrl;
  });
}
$('pickLogo').onclick = () => $('logoInput').click();
$('logoInput').onchange = async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/png');
    await setLogo(data);
    opts.logo = true; syncControls(); store.set('opts', opts);
    toast(store.set('logo', data) ? 'Đã lưu logo.' : 'Bộ nhớ đầy: logo chỉ dùng được trong lần mở này.');
  } catch { toast('Không đọc được ảnh này.'); }
  finally { URL.revokeObjectURL(url); }
};
$('removeLogo').onclick = () => {
  logoImg = null; logoVersion++; store.del('logo'); lastKey = '';
  toast('Đã xóa logo.');
};

/* ---------- Hướng dẫn sử dụng ---------- */
const GUIDE_VERSION = 20;
const APP_VERSION = 25;
let onboardingPending = Number(store.get('guideVersion', 0)) < GUIDE_VERSION;
let updateNoticePending = !!store.get('guideSeen', false) && Number(store.get('updateNoticeVersion', 0)) < APP_VERSION;
function announceUpdateOnce() {
  if (!updateNoticePending || onboardingPending || !$('guide').hidden || !$('errorCard').hidden) return;
  updateNoticePending = false;
  store.set('updateNoticeVersion', APP_VERSION);
  toast('DA Stamp v25: Thêm nút "Thu nhỏ về lưới" ngay trong màn xem ảnh và đổi nhanh cỡ lưới 2 / 3 / 4 cột trong Thư viện.');
}
function openGuide() {
  const g = $('guide'); if (!g) return;
  g.hidden = false;
  const p = g.querySelector('.panel'); if (p) p.scrollTop = 0;
}
function closeGuide() {
  const g = $('guide'); if (!g) return;
  g.hidden = true;
  store.set('guideSeen', true);
  store.set('guideVersion', GUIDE_VERSION);
  if (onboardingPending) {
    onboardingPending = false;
    startCamera().finally(() => startGps());
  }
}
function maybeAutoGuide() {
  const g = $('guide'); if (!g) return;
  if (Number(store.get('guideVersion', 0)) >= GUIDE_VERSION || !ready || recording || !$('errorCard').hidden || !g.hidden) return;
  openGuide();
}
$('helpBtn').onclick = () => { if (!recording) openGuide(); };
if ($('guideSettingsBtn')) $('guideSettingsBtn').onclick = () => { if (!recording) openGuide(); };
$('guideCloseBtn').onclick = closeGuide;
$('guideStartBtn').onclick = closeGuide;
$('guide').addEventListener('click', e => { if (e.target === $('guide')) closeGuide(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('guide').hidden) closeGuide(); });

/* ---------- Giao diện & Đồng bộ tùy chỉnh ---------- */
let toastTimer;
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, Math.max(3200, 1800 + String(msg).length * 38));
}

function toLocalInputStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
function syncColorControls() {
  const rows = [
    ['brightness', 'brightnessVal', 100, v => v + '%'],
    ['contrast', 'contrastVal', 100, v => v + '%'],
    ['saturation', 'saturationVal', 100, v => v + '%'],
    ['warmth', 'warmthVal', 0, v => (v > 0 ? '+' : '') + v]
  ];
  for (const [id, lab, def, fmt] of rows) {
    const el = $(id), b = $(lab);
    const v = numOpt(opts[id], def);
    if (el) el.value = String(v);
    if (b) b.textContent = fmt(v);
  }
}
function refreshDevicePreview() {
  lastKey = '';
  renderPreview();
}
function applyStampModeUI() {
  const device = false;
  ['stampStyleGroup', 'logoGroup'].forEach(id => { const el = $(id); if (el) el.hidden = false; });
  const dg = $('deviceGroup'); if (dg) dg.hidden = true;
  const hint = $('stampModeHint'); if (hint) hint.textContent = 'Chế độ 1 · Dấu ảnh được khóa cố định; không thể chuyển sang Khung thiết bị.';
}
function syncControls() {
  document.querySelectorAll('[data-opt]').forEach(el => {
    const k = el.dataset.opt;
    if (el.type === 'checkbox') el.checked = !!opts[k];
    else el.value = opts[k];
  });
  $('stampScale').value = opts.stampScale;
  $('stampScaleVal').textContent = opts.stampScale + '%';
  $('sharpness').value = opts.sharpness;
  $('sharpnessVal').textContent = opts.sharpness + '%';
  syncColorControls();
  updateDeviceHint();
  $('grid').hidden = !opts.grid;
  $('gridBtn').classList.toggle('on', !!opts.grid);
  $('manualTimeWrap').hidden = !opts.manualTimeOn;
  applyStampModeUI();
  if (manualTime && manualTime.input) $('manualTime').value = manualTime.input;
  else $('manualTime').value = toLocalInputStr(new Date());
  $('note').value = note;
  $('addrOverride').value = addrOverride;
  $('houseOverride').value = houseOverride;
  document.querySelectorAll('#accentPick button').forEach(b => b.classList.toggle('on', b.dataset.color === opts.accent));
  updateAfButton();
  renderLenses();
  updatePreviewLook();
  updateGpsParsedInfo();
  renderPresets();
  backupStats();
}

/* ---------- Mẫu ghi chú / địa chỉ nhanh ---------- */
function sanitizeNotePresets(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) {
    if (typeof x !== 'string' && typeof x !== 'number') continue;
    const s = String(x).trim().slice(0, 80);
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= NOTE_PRESET_MAX) break;
  }
  return out;
}
function sanitizeAddrPresets(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) {
    if (!x || typeof x !== 'object') continue;
    const addr = String(x.addr == null ? '' : x.addr).trim().slice(0, 160);
    const house = String(x.house == null ? '' : x.house).trim().slice(0, 120);
    if (!addr && !house) continue;
    if (!out.some(p => p.addr === addr && p.house === house)) out.push({ addr, house });
    if (out.length >= ADDR_PRESET_MAX) break;
  }
  return out;
}
function renderPresets() {
  const nw = $('notePresets'), aw = $('addrPresets');
  if (nw) {
    nw.replaceChildren(...notePresets.map((text, i) => {
      const item = document.createElement('span'); item.className = 'presetItem';
      const use = Object.assign(document.createElement('button'), { type: 'button', className: 'presetUse', textContent: text, title: 'Điền ghi chú: ' + text });
      use.dataset.noteIdx = String(i);
      const del = Object.assign(document.createElement('button'), { type: 'button', className: 'presetDel', textContent: '×', title: 'Xóa mẫu ghi chú', 'aria-label': 'Xóa mẫu ghi chú ' + text });
      del.dataset.noteDel = String(i);
      item.append(use, del); return item;
    }));
  }
  if (aw) {
    aw.replaceChildren(...addrPresets.map((p, i) => {
      const label = p.addr || p.house;
      const item = document.createElement('span'); item.className = 'presetItem';
      const use = Object.assign(document.createElement('button'), { type: 'button', className: 'presetUse', textContent: label, title: 'Điền địa chỉ: ' + label });
      use.dataset.addrIdx = String(i);
      const del = Object.assign(document.createElement('button'), { type: 'button', className: 'presetDel', textContent: '×', title: 'Xóa mẫu địa chỉ', 'aria-label': 'Xóa mẫu địa chỉ ' + label });
      del.dataset.addrDel = String(i);
      item.append(use, del); return item;
    }));
  }
}
function saveNotePresetsStore() { notePresets = sanitizeNotePresets(notePresets); store.set('notePresets', notePresets); renderPresets(); backupStats(); }
function saveAddrPresetsStore() { addrPresets = sanitizeAddrPresets(addrPresets); store.set('addrPresets', addrPresets); renderPresets(); backupStats(); }
function applyNotePreset(i) {
  const text = notePresets[i]; if (text == null) return;
  note = text; store.set('note', note); $('note').value = note; lastKey = '';
  toast('Đã điền ghi chú: ' + text);
}
function applyAddrPreset(i) {
  const p = addrPresets[i]; if (!p) return;
  addrOverride = p.addr || ''; houseOverride = p.house || '';
  store.set('addrOverride', addrOverride); store.set('houseOverride', houseOverride);
  $('addrOverride').value = addrOverride; $('houseOverride').value = houseOverride;
  lastKey = ''; updateGpsParsedInfo();
  if (!addrOverride.trim() && pos) { geoNext = 0; reverseGeocode(false); }
  toast('Đã điền địa chỉ thường dùng' + (addrOverride.trim() ? ' (đánh dấu địa chỉ tự nhập trên ảnh).' : '.'));
}
$('notePresets').onclick = e => {
  const del = e.target.closest('[data-note-del]'), use = e.target.closest('[data-note-idx]');
  if (del) { const i = Number(del.dataset.noteDel); const t = notePresets[i]; notePresets.splice(i, 1); saveNotePresetsStore(); toast('Đã xóa mẫu ghi chú' + (t ? ': ' + t : '.')); return; }
  if (use) applyNotePreset(Number(use.dataset.noteIdx));
};
$('saveNotePresetBtn').onclick = () => {
  const t = note.trim();
  if (!t) { toast('Nhập ghi chú trước rồi bấm lưu làm mẫu.'); $('note').focus(); return; }
  if (notePresets.includes(t)) { toast('Ghi chú này đã có trong mẫu.'); return; }
  if (notePresets.length >= NOTE_PRESET_MAX) { toast(`Đã đủ ${NOTE_PRESET_MAX} mẫu ghi chú; xóa bớt một mẫu trước.`); return; }
  notePresets.push(t); saveNotePresetsStore(); toast('Đã lưu mẫu ghi chú: ' + t);
};
$('addrPresets').onclick = e => {
  const del = e.target.closest('[data-addr-del]'), use = e.target.closest('[data-addr-idx]');
  if (del) { const i = Number(del.dataset.addrDel); addrPresets.splice(i, 1); saveAddrPresetsStore(); toast('Đã xóa mẫu địa chỉ.'); return; }
  if (use) applyAddrPreset(Number(use.dataset.addrIdx));
};
$('saveAddrPresetBtn').onclick = () => {
  const addr = addrOverride.trim(), house = houseOverride.trim();
  if (!addr && !house) { toast('Nhập địa chỉ (hoặc số nhà/đường) trước rồi bấm lưu làm mẫu.'); $('addrOverride').focus(); return; }
  if (addrPresets.some(p => p.addr === addr && p.house === house)) { toast('Địa chỉ này đã có trong mẫu.'); return; }
  if (addrPresets.length >= ADDR_PRESET_MAX) { toast(`Đã đủ ${ADDR_PRESET_MAX} mẫu địa chỉ; xóa bớt một mẫu trước.`); return; }
  addrPresets.push({ addr, house }); saveAddrPresetsStore(); toast('Đã lưu mẫu địa chỉ.');
};

/* ---------- Sao lưu / Khôi phục cài đặt (.json) ---------- */
const ACCENT_CHOICES = ['#ffd60a', '#ffffff', '#64d2ff', '#ff9f0a', '#30d158'];
function pickOne(v, list, d) { return list.includes(v) ? v : d; }
function enforceLockedOpts(o) { o.stampMode = 'stamp'; o.lockStampMode = true; o.autoSave = false; return o; }
function sanitizeOptsForRestore(raw) {
  const d = DEFAULT_OPTS, out = Object.assign({}, d);
  if (!raw || typeof raw !== 'object') return enforceLockedOpts(out);
  for (const k of Object.keys(d)) {
    if (!(k in raw)) continue;
    const dv = d[k], v = raw[k];
    if (typeof dv === 'boolean') { if (typeof v === 'boolean') out[k] = v; }
    else if (typeof dv === 'number') { const n = Number(v); if (Number.isFinite(n)) out[k] = n; }
    else if (typeof dv === 'string') { if (typeof v === 'string') out[k] = v; }
  }
  out.stampStyle = pickOne(out.stampStyle, ['split', 'classic'], d.stampStyle);
  out.timeFmt = pickOne(out.timeFmt, ['24s', '24m', '12s', '12m'], d.timeFmt);
  out.dateFmt = pickOne(out.dateFmt, ['longvn', 'full', 'short', 'plain', 'iso'], d.dateFmt);
  out.coordFmt = pickOne(out.coordFmt, ['vn', 'dec'], d.coordFmt);
  out.logoSize = pickOne(out.logoSize, ['sm', 'md', 'lg'], d.logoSize);
  out.stampPos = pickOne(out.stampPos, ['bl', 'br', 'tl', 'tr'], d.stampPos);
  out.stampBg = pickOne(out.stampBg, ['soft', 'card', 'none'], d.stampBg);
  out.accent = pickOne(out.accent, ACCENT_CHOICES, d.accent);
  out.res = pickOne(out.res, ['1080', '1440', '2160'], d.res);
  out.saveQuality = pickOne(out.saveQuality, ['best', 'balanced', 'small'], 'best');
  out.stampScale = Math.round(Math.max(70, Math.min(140, numOpt(out.stampScale, 100))) / 5) * 5;
  out.sharpness = Math.round(Math.max(0, Math.min(100, numOpt(out.sharpness, 25))) / 5) * 5;
  out.brightness = Math.round(Math.max(50, Math.min(150, numOpt(out.brightness, 100))));
  out.contrast = Math.round(Math.max(50, Math.min(150, numOpt(out.contrast, 100))));
  out.saturation = Math.round(Math.max(0, Math.min(200, numOpt(out.saturation, 100))));
  out.warmth = Math.round(Math.max(-50, Math.min(50, numOpt(out.warmth, 0))));
  return enforceLockedOpts(out);
}
function buildBackup() {
  const logo = store.get('logo', null);
  const mp = {};
  for (const k of Object.keys(DEFAULT_OPTS)) mp[k] = opts[k];
  return {
    app: 'DA Stamp', kind: 'dauanh-settings', version: 1, exportedAt: new Date().toISOString(),
    opts: mp, note, addrOverride, houseOverride,
    manualTime: (manualTime && typeof manualTime.base === 'number' && typeof manualTime.pickedAt === 'number' && typeof manualTime.input === 'string') ? manualTime : null,
    notePresets: notePresets.slice(), addrPresets: addrPresets.map(p => ({ addr: p.addr, house: p.house })),
    logo: typeof logo === 'string' && /^data:image\//.test(logo) ? logo : null
  };
}
function backupFileName() {
  const d = new Date();
  return `dauanh-cai-dat-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
}
function backupStats() {
  const el = $('backupInfo'); if (!el) return;
  const b = buildBackup();
  let bytes = 0;
  try { bytes = new Blob([JSON.stringify(b)]).size; } catch {}
  el.textContent = `Bản sao lưu hiện tại: ${notePresets.length} mẫu ghi chú, ${addrPresets.length} mẫu địa chỉ, ghi chú ${note.trim() ? 'có' : 'trống'}, logo ${b.logo ? 'có' : 'không'} · khoảng ${fmtBytes(bytes)}.`;
}
function exportBackup() {
  const b = buildBackup();
  const json = JSON.stringify(b, null, 2);
  const f = new File([json], backupFileName(), { type: 'application/json' });
  triggerDownload(f);
  toast(`Đã xuất bản sao lưu ${f.name} (${fmtBytes(f.size)}). Tệp nằm trong mục Tải xuống/Tệp.`);
  backupStats();
}
function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  if (!data || typeof data !== 'object' || data.kind !== 'dauanh-settings' || !data.opts || typeof data.opts !== 'object' || Array.isArray(data.opts)) return null;
  if (data.version !== undefined && Number(data.version) > 1) return null;
  return data;
}
async function applyBackup(b) {
  Object.assign(opts, sanitizeOptsForRestore(b.opts));
  store.set('opts', opts);
  note = typeof b.note === 'string' ? b.note.slice(0, 80) : '';
  addrOverride = typeof b.addrOverride === 'string' ? b.addrOverride.slice(0, 160) : '';
  houseOverride = typeof b.houseOverride === 'string' ? b.houseOverride.slice(0, 120) : '';
  store.set('note', note); store.set('addrOverride', addrOverride); store.set('houseOverride', houseOverride);
  notePresets = sanitizeNotePresets(b.notePresets); store.set('notePresets', notePresets);
  addrPresets = sanitizeAddrPresets(b.addrPresets); store.set('addrPresets', addrPresets);
  const mt = b.manualTime;
  if (mt && typeof mt === 'object' && typeof mt.base === 'number' && Number.isFinite(mt.base) && typeof mt.input === 'string' && !isNaN(new Date(mt.input).getTime())) {
    manualTime = { base: mt.base, pickedAt: typeof mt.pickedAt === 'number' && Number.isFinite(mt.pickedAt) ? mt.pickedAt : Date.now(), input: mt.input };
    store.set('manualTime', manualTime);
  } else {
    manualTime = null; store.del('manualTime');
    if (opts.manualTimeOn) { opts.manualTimeOn = false; store.set('opts', opts); }
  }
  if (typeof b.logo === 'string' && /^data:image\//.test(b.logo) && b.logo.length <= 4000000) {
    const loaded = await setLogo(b.logo);
    if (loaded) store.set('logo', b.logo);
    else { store.del('logo'); logoImg = null; logoVersion++; }
  } else { logoImg = null; logoVersion++; store.del('logo'); }
  syncControls(); layout(); lastKey = '';
  if (opts.autoColor) updateAutoColor(false); else updatePreviewLook();
  const track = stream && stream.getVideoTracks()[0];
  if (track && !recording) applyCameraTuning(track);
  if (stream && !recording) startCamera();
  if (pos && !addrOverride.trim()) { geoNext = 0; reverseGeocode(false); }
  updateGpsParsedInfo(); backupStats();
}
$('backupExportBtn').onclick = exportBackup;
$('backupImportBtn').onclick = () => $('backupInput').click();
$('backupInput').onchange = async e => {
  const file = e.target.files && e.target.files[0]; e.target.value = '';
  if (!file) return;
  if (file.size > 6 * 1024 * 1024) { toast('Tệp sao lưu quá lớn (tối đa 6MB).'); return; }
  let text = '';
  try { text = await file.text(); } catch { toast('Không đọc được tệp.'); return; }
  const data = parseBackup(text);
  if (!data) { toast('Tệp không phải bản sao lưu DA Stamp hợp lệ (.json).'); return; }
  if (!confirm('Khôi phục cài đặt từ tệp sao lưu? Cài đặt hiện tại sẽ bị thay thế.')) return;
  try {
    await applyBackup(data);
    toast('Đã khôi phục cài đặt từ bản sao lưu.');
  } catch { toast('Không khôi phục được cài đặt từ tệp này.'); }
};

document.querySelectorAll('[data-opt]').forEach(el => el.onchange = () => {
  const k = el.dataset.opt;
  opts[k] = el.type === 'checkbox' ? el.checked : el.value;
  store.set('opts', opts);
  lastKey = '';
  if (k === 'grid') { $('grid').hidden = !opts.grid; $('gridBtn').classList.toggle('on', !!opts.grid); }
  if (k === 'manualTimeOn') {
    $('manualTimeWrap').hidden = !opts.manualTimeOn;
    if (opts.manualTimeOn && (!manualTime || typeof manualTime.base !== 'number')) {
      const d = new Date();
      manualTime = { base: d.getTime(), pickedAt: Date.now(), input: toLocalInputStr(d) };
      $('manualTime').value = manualTime.input;
      store.set('manualTime', manualTime);
    }
  }
  if (k === 'aspect') { renderLenses(); layout(); }
  if (k === 'stampMode') { opts.stampMode = 'stamp'; opts.lockStampMode = true; store.set('opts', opts); applyStampModeUI(); layout(); }
  if (k === 'res') startCamera();
  if (k === 'address') { reverseGeocode(false); updateGpsParsedInfo(); }
  if (k === 'autofocus') {
    updateAfButton();
    const track = stream && stream.getVideoTracks()[0];
    if (track && !recording) applyCameraTuning(track);
  }
  if (k === 'autoColor') {
    if (opts.autoColor) updateAutoColor(false); else updatePreviewLook();
  }
  if (k === 'saveQuality') {
    scheduleResultPrep();
    if (libSelecting) scheduleLibPrep(0);
  }
  backupStats();
});

/* Thanh trượt ánh sáng & màu sắc */
document.querySelectorAll('#brightness, #contrast, #saturation, #warmth').forEach(el => {
  el.oninput = () => {
    opts[el.id] = Number(el.value);
    store.set('opts', opts);
    syncColorControls();
    updatePreviewLook();
    lastKey = '';
    backupStats();
  };
});

/* Ô nhập ghi chú/address */

/* Nút AF trên khung hình */
$('afBtn').onclick = () => {
  if (recording) return;
  opts.autofocus = !opts.autofocus;
  store.set('opts', opts);
  syncControls();
  const track = stream && stream.getVideoTracks()[0];
  if (track) applyCameraTuning(track);
  toast(opts.autofocus ? 'Lấy nét tự động (AF): BẬT' : 'Lấy nét tự động (AF): TẮT');
};

/* Thanh trượt thu phóng */
$('zoom').oninput = e => {
  if (recording) return;
  const z = Number(e.target.value);
  showZoomHud(z);
  setZoomLevel(z, { quiet: true }).then(showZoomHud);
};

$('manualTime').onchange = e => {
  const val = e.target.value;
  if (!val) return;
  const d = new Date(val);
  if (isNaN(d.getTime())) return;
  manualTime = { base: d.getTime(), pickedAt: Date.now(), input: val };
  store.set('manualTime', manualTime);
  lastKey = ''; backupStats();
};
$('stampScale').oninput = e => {
  opts.stampScale = Number(e.target.value);
  $('stampScaleVal').textContent = opts.stampScale + '%';
  store.set('opts', opts); lastKey = ''; backupStats();
};
$('sharpness').oninput = e => {
  opts.sharpness = Number(e.target.value);
  $('sharpnessVal').textContent = opts.sharpness + '%';
  store.set('opts', opts); updateCamInfo(); backupStats();
};
$('sharpness').onchange = () => {
  const track = stream && stream.getVideoTracks()[0];
  if (track) applyCameraTuning(track);
};
document.querySelectorAll('#accentPick button').forEach(b => b.onclick = () => {
  opts.accent = b.dataset.color; store.set('opts', opts); lastKey = '';
  document.querySelectorAll('#accentPick button').forEach(x => x.classList.toggle('on', x === b));
  backupStats();
});

$('note').oninput = e => { note = e.target.value; store.set('note', note); lastKey = ''; backupStats(); };
$('note').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('houseOverride').oninput = e => { houseOverride = e.target.value; store.set('houseOverride', houseOverride); lastKey = ''; updateGpsParsedInfo(); backupStats(); };
$('houseOverride').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('addrOverride').oninput = e => { addrOverride = e.target.value; store.set('addrOverride', addrOverride); lastKey = ''; updateGpsParsedInfo(); backupStats(); };
$('addrOverride').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('clearAddrBtn').onclick = () => {
  addrOverride = ''; houseOverride = '';
  store.del('addrOverride'); store.del('houseOverride');
  $('addrOverride').value = ''; $('houseOverride').value = '';
  lastKey = ''; updateGpsParsedInfo(); backupStats();
  if (pos) { geoNext = 0; reverseGeocode(false); }
  toast('Đã xóa phần tự nhập, dùng địa chỉ GPS tự động.');
};
$('refreshGpsBtn').onclick = forceRefreshGps;
$('preciseGpsBtn').onclick = preciseLocate;
$('gridBtn').onclick = () => { opts.grid = !opts.grid; store.set('opts', opts); syncControls(); };
$('resetBtn').onclick = () => {
  if (!confirm('Khôi phục toàn bộ cài đặt dấu và camera về mặc định?')) return;
  Object.assign(opts, DEFAULT_OPTS);
  opts.stampMode = 'stamp'; opts.lockStampMode = true; opts.autoSave = false;
  manualTime = null; addrOverride = ''; houseOverride = '';
  store.set('opts', opts); store.del('manualTime'); store.del('addrOverride'); store.del('houseOverride');
  syncControls(); layout(); lastKey = '';
  toast('Đã khôi phục cài đặt mặc định.');
};

$('settingsBtn').onclick = () => { updateGpsParsedInfo(); updateCamInfo(); refreshStorageInfo(); renderPresets(); backupStats(); $('settings').hidden = false; };
$('noteQuickBtn').onclick = () => {
  if (recording) return;
  updateGpsParsedInfo(); updateCamInfo();
  $('settings').hidden = false;
  requestAnimationFrame(() => {
    const el = $('note');
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.focus(); }
  });
};
$('colorQuickBtn').onclick = () => {
  if (recording) return;
  updateGpsParsedInfo(); updateCamInfo();
  $('settings').hidden = false;
  requestAnimationFrame(() => {
    const el = $('colorGroup');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
};
$('gpsQuickBtn').onclick = preciseLocate;
$('settingsClose').onclick = () => {
  $('note').blur(); $('addrOverride').blur(); $('houseOverride').blur();
  $('settings').hidden = true; window.scrollTo(0, 0);
};
$('gpsChip').onclick = forceRefreshGps;
$('flipBtn').onclick = () => { facing = facing === 'environment' ? 'user' : 'environment'; camId = null; hwZoom = 1; digitalZoom = 1; startCamera(); };
document.querySelectorAll('#modes button').forEach(b => b.onclick = () => {
  if (b.dataset.mode === mode || recording) return;
  mode = b.dataset.mode; audioWarned = false; startCamera();
});
shutter.onclick = () => { if (mode === 'photo') takePhoto(); else recording ? stopRecording() : startRecording(); };

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopRecording(); camToken++; ready = false; starting = false; stopStream(); updateShutter(); }
  else if (!onboardingPending) { startCamera(); startGps(); }
});

syncControls();
ensurePersistentStorage();
const savedLogo = store.get('logo', null); if (savedLogo) setLogo(savedLogo);
if (onboardingPending) openGuide();
else { startCamera(); startGps(); }
refineDeviceModel();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
