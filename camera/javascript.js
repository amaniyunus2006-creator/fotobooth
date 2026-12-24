const $ = s => document.querySelector(s), tunggu = ms => new Promise(r => setTimeout(r,ms));
const FILTER = {normal:'none',bw:'grayscale(1)',warm:'sepia(.35) saturate(1.3)',cool:'hue-rotate(15deg) saturate(.9)',soft:'brightness(1.08) contrast(.9)'};
const BAWAAN = [61,472].flatMap(x => [221,429,637,845].map((y,pose) => ({pose,x:x/832,y:y/1247,w:297/832,h:193/1247})));
const PAKET_DEFAULT = {
  'Strip 4 Pose': { nama_paket: 'Strip 4 Pose', harga: 35000, qty_cetak: 2, harga_addon: 10000, durasi_detik: 300 },
  '#frame': { nama_paket: '#frame', harga: 250000, qty_cetak: 2, harga_addon: 5000, durasi_detik: 120 }
};
const FONT_MAP = {
  fraunces: "'Fraunces', serif",
  playfair: "'Playfair Display', serif",
  'playfair display': "'Playfair Display', serif",
  jakarta: "'Plus Jakarta Sans', sans-serif",
  'plus jakarta sans': "'Plus Jakarta Sans', sans-serif",
  georgia: "Georgia, serif",
  courier: "'Courier New', monospace",
  'courier new': "'Courier New', monospace",
  arial: "Arial, sans-serif"
};

let kode, sesi, paketAktif, frame, frameIdx = 0, img = new Image(), filter = 'normal';
let foto = [];
let slotMap = [];
let textBoxesByFrame = {};
let aktifTextIdByFrame = {};
let frameChecklist = [];
let frameCache = {};
let pilihFotoIdx = 0;
let pilihSlotIdx = 0;
let retakeTarget = null;
let dragFotoIdx = null;
let modeTukar = false;
let swapAnchorSlot = null;
let sibuk = false, sisa = 0, jam, audio, seret, seretModal, dragTextState = null, lastAlarmDetik = -1;

window.onunhandledrejection = e => {
  sibuk = false;
  const r = e.reason;
  const msg =
    r instanceof Error ? r.message :
    r?.message ? r.message :
    r?.target?.src ? `Gagal memuat gambar: ${r.target.src}` :
    r instanceof Event ? `Terjadi error (${r.type || 'event'})` :
    String(r ?? 'Terjadi kesalahan');
  console.error('Unhandled rejection:', r);
  alert(msg);
};

const layar = n => {
  $('#s1').hidden = n !== 1;
  $('#s2').hidden = n !== 2;
  $('#s4').hidden = n !== 4;
  document.body.classList.toggle('login-mode', n === 1);
};

$('#kode').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase(); });

document.querySelectorAll('.fl').forEach(p => {
  p.innerHTML = Object.keys(FILTER).map(f => `<button type="button" class="${f===filter?'on':''}" onclick="setFilter('${f}')">${f}</button>`).join('');
});

function setFilter(f) {
  filter = f;
  $('#video').style.filter = FILTER[f];
  document.querySelectorAll('.fl button').forEach(b => b.classList.toggle('on', b.textContent === f));
  gambar();
}

function beep(f, dur = 0.12, vol = 0.18) {
  if (!audio) return;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.type = 'sine';
  o.frequency.value = f;
  g.gain.value = vol;
  o.connect(g);
  g.connect(audio.destination);
  o.start();
  o.stop(audio.currentTime + dur);
}

const daftarSlot = (fr = frame) => {
  const raw = typeof fr?.slots === 'string' ? JSON.parse(fr.slots || '[]') : fr?.slots;
  if (Array.isArray(raw) && raw.length) {
    return typeof aturPose === 'function' ? aturPose(raw) : raw.map((s, i) => ({ ...s, pose: s.pose ?? i }));
  }
  return BAWAAN;
};
function totalPose(fr = frame) {
  const slots = daftarSlot(fr);
  return Math.max(...slots.map(s => s.pose ?? 0), 0) + 1;
}

function kunciFontFrame(rawFont) {
  if (!rawFont) return "'Fraunces', serif";
  const cleaned = String(rawFont).trim();
  const key = cleaned.replace(/['"]/g, '').toLowerCase();
  if (FONT_MAP[key]) return FONT_MAP[key];
  if (cleaned.includes(',')) return cleaned;
  return `'${cleaned.replace(/['"]/g, '')}', sans-serif`;
}

async function muatFontFrame(fontFamily) {
  if (!document.fonts || !fontFamily) return;
  const namaFont = fontFamily.split(',')[0].replace(/['"]/g, '').trim();
  if (!namaFont) return;
  try {
    await document.fonts.load(`700 42px "${namaFont}"`);
  } catch (_) {}
}

function ekstrakTeksBawaanFrame(fr, idx) {
  const out = [];
  const frameFont = kunciFontFrame(fr?.fontFamily || fr?.font?.family || fr?.font);
  const rawBoxes = typeof fr?.textBoxes === 'string'
    ? JSON.parse(fr.textBoxes || '[]')
    : (fr?.textBoxes || fr?.texts || []);

  if (Array.isArray(rawBoxes)) {
    rawBoxes.forEach((b, i) => {
      if (!b) return;
      const teks = String(b.text ?? b.caption ?? '').trim();
      const fmt = b.dateFmt || 'none';
      if (!teks && fmt === 'none') return;
      out.push({
        id: b.id || `tb_${idx}_base_${i}`,
        text: teks,
        x: Number(b.x ?? 0.16),
        y: Number(b.y ?? 0.08),
        w: Number(b.w ?? 0.68),
        h: Number(b.h ?? 0.09),
        size: Number(b.size ?? b.font?.size ?? 42),
        color: b.color || b.font?.color || '#ffffff',
        align: b.align || b.font?.align || 'center',
        dateFmt: fmt,
        showBorder: b.showBorder !== false,
        fontFamily: kunciFontFrame(b.fontFamily || b.font?.family || frameFont)
      });
    });
  }

  const slots = daftarSlot(fr);
  slots.forEach((s, i) => {
    const fn = s?.font;
    if (!fn) return;
    const teks = String(fn.caption ?? '').trim();
    const fmt = fn.dateFmt || 'none';
    if (!teks && fmt === 'none') return;
    const pos = fn.pos || 'bottom';
    const yBox = pos === 'top' ? s.y + 0.01 : pos === 'center' ? s.y + s.h * 0.35 : s.y + s.h * 0.72;
    out.push({
      id: `tb_${idx}_slot_${s.pose ?? i}`,
      text: teks,
      x: Number(s.x ?? 0.1),
      y: Math.max(0, Math.min(0.9, yBox)),
      w: Math.max(0.15, Number(s.w ?? 0.6)),
      h: Math.max(0.06, Math.min(0.3, (s.h || 0.2) * 0.22)),
      size: Number(fn.size || 28),
      color: fn.color || '#ffffff',
      align: fn.align || 'center',
      dateFmt: fmt,
      showBorder: true,
      fontFamily: kunciFontFrame(fn.family || fn.fontFamily || frameFont)
    });
  });

  return out;
}

function getTextBoxes(idx = frameIdx) {
  if (!Object.prototype.hasOwnProperty.call(textBoxesByFrame, idx)) {
    const fr = sesi?.frames?.[idx];
    textBoxesByFrame[idx] = ekstrakTeksBawaanFrame(fr, idx);
    if (textBoxesByFrame[idx].length) {
      aktifTextIdByFrame[idx] = textBoxesByFrame[idx][0].id;
    }
  }
  return textBoxesByFrame[idx] || [];
}

function getAktifTextBox(idx = frameIdx) {
  const list = getTextBoxes(idx);
  if (!list.length) return null;
  let found = list.find(t => t.id === aktifTextIdByFrame[idx]);
  if (!found) {
    found = list[0];
    aktifTextIdByFrame[idx] = found.id;
  }
  return found;
}

function renderTextBoxList() {
  const wrap = $('#textBoxList');
  const emptyNote = $('#emptyTextNote');
  const form = $('#textEditorForm');
  if (!wrap || !emptyNote || !form) return;

  const list = getTextBoxes(frameIdx);
  const aktif = getAktifTextBox(frameIdx);

  wrap.innerHTML = list.map((t, i) => `
    <button type="button" class="text-pill ${aktif && t.id === aktif.id ? 'on' : ''}" onclick="pilihKotakTeks('${t.id}')">
      Teks #${i + 1}
    </button>
  `).join('');

  emptyNote.hidden = list.length > 0;
  form.hidden = list.length === 0;
}

function pilihKotakTeks(id) {
  aktifTextIdByFrame[frameIdx] = id;
  syncKotakTeksUIFromBox();
  gambar();
}

function tambahKotakTeks() {
  const list = getTextBoxes(frameIdx);
  const n = list.length;
  const frameFont = kunciFontFrame(
    frame?.fontFamily ||
    frame?.font?.family ||
    list[0]?.fontFamily
  );
  const box = {
    id: `tb_${frameIdx}_${Date.now()}`,
    text: 'Teks baru',
    x: 0.16,
    y: Math.min(0.82, 0.08 + n * 0.12),
    w: 0.68,
    h: 0.09,
    size: 42,
    color: '#ffffff',
    align: 'center',
    dateFmt: 'none',
    showBorder: true,
    fontFamily: frameFont
  };
  list.push(box);
  aktifTextIdByFrame[frameIdx] = box.id;
  muatFontFrame(frameFont).then(() => {
    syncKotakTeksUIFromBox();
    gambar();
  });
}

function hapusKotakTeksAktif() {
  const list = getTextBoxes(frameIdx);
  const aktif = getAktifTextBox(frameIdx);
  if (!aktif) return;
  textBoxesByFrame[frameIdx] = list.filter(t => t.id !== aktif.id);
  aktifTextIdByFrame[frameIdx] = textBoxesByFrame[frameIdx][0]?.id || null;
  syncKotakTeksUIFromBox();
  gambar();
}

function toggleBorderKotakTeks() {
  const box = getAktifTextBox(frameIdx);
  if (!box) return;
  box.showBorder = !box.showBorder;
  gambar();
}

function syncKotakTeksUIFromBox() {
  renderTextBoxList();
  const box = getAktifTextBox(frameIdx);
  if (!box) return;
  $('#txtCaption').value = box.text ?? '';
  $('#txtSize').value = Math.min(160, Math.max(12, Number(box.size || 42)));
  $('#txtSizeNum').value = Number(box.size || 42);
  $('#txtColor').value = box.color || '#ffffff';
  $('#txtX').value = (box.x * 100).toFixed(1);
  $('#txtY').value = (box.y * 100).toFixed(1);
  $('#txtW').value = (box.w * 100).toFixed(1);
  $('#txtH').value = (box.h * 100).toFixed(1);
  $('#txtAlign').value = box.align || 'center';
  $('#txtDateFmt').value = box.dateFmt || 'none';
}

function syncKotakTeksDariUI(fromRange = false) {
  const box = getAktifTextBox(frameIdx);
  if (!box) return;
  box.text = $('#txtCaption')?.value ?? '';
  const rawSize = fromRange ? Number($('#txtSize')?.value || 42) : Number($('#txtSizeNum')?.value || $('#txtSize')?.value || 42);
  box.size = Math.max(12, Math.min(220, rawSize));
  box.color = $('#txtColor')?.value || '#ffffff';
  box.w = Math.max(0.1, Math.min(0.95, Number($('#txtW')?.value || 68) / 100));
  box.h = Math.max(0.04, Math.min(0.45, Number($('#txtH')?.value || 9) / 100));
  box.x = Math.max(0, Math.min(1 - box.w, Number($('#txtX')?.value || 0) / 100));
  box.y = Math.max(0, Math.min(1 - box.h, Number($('#txtY')?.value || 0) / 100));
  box.align = $('#txtAlign')?.value || 'center';
  box.dateFmt = $('#txtDateFmt')?.value || 'none';

  if ($('#txtSize')) $('#txtSize').value = Math.min(160, box.size);
  if ($('#txtSizeNum')) $('#txtSizeNum').value = box.size;
  gambar();
}

function syncKotakTeksDariNum() {
  const numEl = $('#txtSizeNum');
  if (!numEl) return;
  const v = Math.max(12, Math.min(220, Number(numEl.value) || 42));
  numEl.value = v;
  if ($('#txtSize')) $('#txtSize').value = Math.min(160, v);
  syncKotakTeksDariUI(false);
}

function resolvePaket(dataSesi) {
  const p = dataSesi?.paket || {};
  const nama = p.nama_paket || dataSesi?.nama_paket || 'Strip 4 Pose';
  const ref = PAKET_DEFAULT[nama] || {};
  return {
    nama_paket: nama,
    harga: Number(p.harga ?? ref.harga ?? 35000),
    qty_cetak: Math.max(1, Number(p.qty_cetak ?? ref.qty_cetak ?? 2)),
    harga_addon: Number(p.harga_addon ?? ref.harga_addon ?? 10000),
    durasi_detik: Number(p.durasi_detik ?? dataSesi?.durasi ?? ref.durasi_detik ?? 300)
  };
}

function tglFmt(fmt) {
  const d = new Date(), p = n => String(n).padStart(2,'0');
  const tgl = `${p(d.getDate())}/${p(d.getMonth()+1)}/${d.getFullYear()}`, jamStr = `${p(d.getHours())}:${p(d.getMinutes())}`;
  if (fmt === 'date') return tgl;
  if (fmt === 'datetime') return `${tgl} ${jamStr}`;
  return '';
}

function normalisasiFrames(rawSes) {
  const arr = Array.isArray(rawSes?.frames)
    ? rawSes.frames
    : Array.isArray(rawSes?.data?.frames)
      ? rawSes.data.frames
      : [];

  return arr
    .map((f, idx) => ({
      nama: f?.nama || f?.name || `Frame ${idx + 1}`,
      gambar: f?.gambar || f?.image || f?.url || f?.src || '',
      slots: f?.slots ?? f?.rects ?? null,
      textBoxes: f?.textBoxes ?? f?.texts ?? null,
      fontFamily: f?.fontFamily || f?.font || ''
    }))
    .filter(f => Boolean(f.gambar));
}

async function bukaKameraAman() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Browser tidak mendukung akses kamera (gunakan HTTPS atau localhost).');
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 960 }, facingMode: 'user' },
      audio: false
    });
  } catch {
    return await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
  }
}

const ADMIN_CODES = ['ADMIN-PB', 'ADMINSESI']; // ganti sesuai kode admin kamu
let modeAdminTanpaTimer = false;

async function mulai(e) {
  e.preventDefault();
  const form = e.currentTarget || e.target;
  const tombol = form.querySelector('button[type="submit"]');
  if (tombol) tombol.disabled = true;

  try {
    if (typeof api !== 'function') {
      throw new Error('Fungsi api() tidak ditemukan. Cek path ../config.js.');
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx && !audio) audio = new AudioCtx();
    if (audio?.state === 'suspended') await audio.resume().catch(() => {});

    kode = $('#kode').value.trim().toUpperCase();
    if (!kode) throw new Error('Kode sesi wajib diisi.');

    const rawSesi = await api('sesi', { kode });
    const kodeUpper = kode.toUpperCase();
modeAdminTanpaTimer = Boolean(
  sesi?.is_admin ||
  sesi?.unlimited_time ||
  sesi?.paket?.tanpa_timer ||
  ADMIN_CODES.includes(kodeUpper)
);

renderDaftarFrame();
await pakai(frameChecklist[0] ?? 0);
layar(2);

if (modeAdminTanpaTimer) {
  clearInterval(jam);
  sisa = 0;
  $('#timerBox').classList.remove('warn');
  $('#waktu').textContent = '∞ (Admin)';
  $('#paketInfo').textContent = `Mode Admin • ${paketAktif.nama_paket} (Qty: ${paketAktif.qty_cetak})`;
} else {
  sisa = paketAktif.durasi_detik;
  tik();
  jam = setInterval(tik, 1000);
}
    if (!rawSesi || rawSesi.ok === false || rawSesi.error) {
      throw new Error(rawSesi?.error || rawSesi?.message || `Sesi "${kode}" tidak valid atau belum aktif.`);
    }

    const frames = normalisasiFrames(rawSesi);
    if (!frames.length) {
      throw new Error('Data frame untuk sesi ini kosong.');
    }

    sesi = { ...(rawSesi.data || rawSesi), frames };
    paketAktif = resolvePaket(sesi);
    $('#paketInfo').textContent = `Paket: ${paketAktif.nama_paket} (Qty: ${paketAktif.qty_cetak})`;

    frameChecklist = frames.slice(0, paketAktif.qty_cetak).map((_, i) => i);
    if (!frameChecklist.length) frameChecklist = [0];

    const stream = await bukaKameraAman();
    const videoEl = $('#video');
    videoEl.srcObject = stream;
    await videoEl.play().catch(() => {});

    renderDaftarFrame();
    await pakai(frameChecklist[0] ?? 0);

    layar(2);
    clearInterval(jam);
    sisa = paketAktif.durasi_detik;
    lastAlarmDetik = -1;
    tik();
    jam = setInterval(tik, 1000);
  } catch (err) {
    $('#video').srcObject?.getTracks().forEach(t => t.stop());
    $('#video').srcObject = null;
    if (tombol) tombol.disabled = false;
    console.error('Gagal mulai sesi:', err);
    alert(err?.message || 'Gagal memulai sesi.');
  }
}

async function muatGambarFrame(idx) {
  if (frameCache[idx]) return frameCache[idx];
  const src = sesi?.frames?.[idx]?.gambar;
  if (!src) throw new Error('URL gambar frame kosong');

  const im = new Image();
  im.crossOrigin = 'anonymous';
  im.src = src;
  try {
    await im.decode();
  } catch {
    await new Promise((resolve, reject) => {
      const f = new Image();
      f.onload = () => {
        im.src = f.src;
        resolve();
      };
      f.onerror = () => reject(new Error(`Gagal memuat frame: ${src}`));
      f.src = src;
    });
  }
  frameCache[idx] = im;
  return im;
}

function renderDaftarFrame() {
  const maks = paketAktif?.qty_cetak || 1;
  $('#frameCheckInfo').textContent = `Dipilih ${frameChecklist.length} / ${maks}`;
  $('#frameList').innerHTML = sesi.frames.map((f, i) => {
    const checked = frameChecklist.includes(i);
    return `
      <div class="frame-card ${i === frameIdx ? 'on' : ''} ${checked ? 'checked' : ''}" onclick="pakai(${i})">
        <input type="checkbox" class="frame-check" ${checked ? 'checked' : ''} onclick="event.stopPropagation();toggleCeklisFrame(${i}, this.checked)">
        <img src="${f.gambar}" alt="${f.nama}">
        <span>${f.nama}</span>
      </div>
    `;
  }).join('');
}

function toggleCeklisFrame(idx, isChecked) {
  const maks = paketAktif?.qty_cetak || 1;
  if (isChecked) {
    if (!frameChecklist.includes(idx)) {
      if (frameChecklist.length >= maks) frameChecklist.shift();
      frameChecklist.push(idx);
    }
  } else {
    frameChecklist = frameChecklist.filter(i => i !== idx);
    if (!frameChecklist.length) frameChecklist = [idx];
  }
  renderDaftarFrame();
}

async function pakai(i) {
  if (sibuk) return;
  frameIdx = i;
  frame = sesi.frames[i];
  img = await muatGambarFrame(i);
  const boxes = getTextBoxes(i);
  const frameFont = kunciFontFrame(frame?.fontFamily || frame?.font?.family || boxes[0]?.fontFamily);
  await muatFontFrame(frameFont);
  renderDaftarFrame();
  syncKotakTeksUIFromBox();
  isiOtomatis();
}

function isiOtomatis() {
  const n = totalPose();
  slotMap = Array.from({length: n}, (_, p) => foto[p] ? p : (foto.length ? p % foto.length : -1));
  pilihSlotIdx = 0;
  updateInfoSlot();
  renderDaftarFoto();
  gambar();
}

function tik() {
  $('#waktu').textContent = `${String(Math.floor(sisa/60)).padStart(2,'0')}:${String(sisa%60).padStart(2,'0')}`;
  const isWarn = sisa <= 15 && sisa > 0;
  $('#timerBox').classList.toggle('warn', isWarn);
  if (isWarn && sisa !== lastAlarmDetik) {
    lastAlarmDetik = sisa;
    beep(sisa <= 5 ? 1050 : 820, 0.16, 0.25);
  }
  if (sisa <= 0) {
    clearInterval(jam);
    $('#timerBox').classList.remove('warn');
    $('#shot').disabled = true;
    $('#shot').textContent = '⏱ Waktu Habis';
    if (foto.length > 0) simpan();
    else if (!sibuk) alert('Waktu sesi habis dan belum ada foto yang diambil.');
  } else {
    sisa--;
  }
}

function retakeFotoTerpilih() {
  if (!foto.length || pilihFotoIdx < 0 || sibuk) return;
  retakeTarget = { fotoIdx: pilihFotoIdx, slotIdx: pilihSlotIdx };
  jepret();
}

async function jepret() {
  if (sibuk || sisa <= 0) return;
  sibuk = true;
  $('#shot').disabled = true;
  const detik = Math.max(1, Number($('#countdownSec')?.value || 3));
  try {
    for (let n = detik; n; n--) {
      $('#hitung').textContent = n;
      beep(600);
      await tunggu(1000);
    }
    $('#flash').style.opacity = 1;
    beep(1200);
    await tunggu(150);

    const v = $('#video');
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const g = c.getContext('2d');
    g.translate(c.width, 0);
    g.scale(-1, 1);
    g.drawImage(v, 0, 0);

    const dataBaru = { c, thumb: c.toDataURL('image/jpeg', .35), z: 1, x: 0, y: 0 };

    if (retakeTarget && foto[retakeTarget.fotoIdx]) {
      const targetIdx = retakeTarget.fotoIdx;
      foto[targetIdx] = dataBaru;
      pilihFotoIdx = targetIdx;
      pilihSlotIdx = retakeTarget.slotIdx;
      slotMap[pilihSlotIdx] = targetIdx;
      retakeTarget = null;
    } else {
      const idxBaru = foto.length;
      foto.push(dataBaru);

      const kosong = slotMap.indexOf(-1);
      if (kosong !== -1) {
        slotMap[kosong] = idxBaru;
        pilihSlotIdx = kosong;
      } else {
        slotMap[pilihSlotIdx % slotMap.length] = idxBaru;
        pilihSlotIdx = (pilihSlotIdx + 1) % slotMap.length;
      }
      pilihFotoIdx = idxBaru;
    }

    syncZoomUI(1);
    $('#lanjut').disabled = false;

    renderDaftarFoto();
    updateInfoSlot();
    gambar();
  } finally {
    retakeTarget = null;
    $('#flash').style.opacity = 0;
    $('#hitung').textContent = '';
    sibuk = false;
    if (sisa > 0) $('#shot').disabled = false;
    else if (foto.length) simpan();
  }
}

function toggleSwapMode() {
  modeTukar = !modeTukar;
  swapAnchorSlot = null;
  $('#btnSwapMode').classList.toggle('swap-on', modeTukar);
  renderDaftarFoto();
}

function tukarSlot(slotA, slotB) {
  if (slotA === slotB || slotA < 0 || slotB < 0) return;
  const tmp = slotMap[slotA];
  slotMap[slotA] = slotMap[slotB];
  slotMap[slotB] = tmp;
  pilihSlotIdx = slotB;
  if (slotMap[pilihSlotIdx] >= 0) pilihFotoIdx = slotMap[pilihSlotIdx];
  updateInfoSlot();
  renderDaftarFoto();
  gambar();
}

function tukarFotoDenganSlotAktif() {
  if (!foto.length || !slotMap.length) return;
  const currentFoto = slotMap[pilihSlotIdx];
  if (currentFoto === pilihFotoIdx) {
    const nextIdx = (pilihFotoIdx + 1) % foto.length;
    slotMap[pilihSlotIdx] = nextIdx;
    pilihFotoIdx = nextIdx;
  } else {
    const slotLain = slotMap.findIndex(fi => fi === pilihFotoIdx);
    slotMap[pilihSlotIdx] = pilihFotoIdx;
    if (slotLain !== -1) slotMap[slotLain] = currentFoto;
  }
  renderDaftarFoto();
  gambar();
}

function renderDaftarFoto() {
  $('#jmlFoto').textContent = foto.length;
  if (!foto.length) {
    $('#photoList').innerHTML = `<div class="empty-hint">Belum ada foto.<br>Klik tombol <b>Ambil Foto</b> di bawah untuk mulai!</div>`;
    return;
  }
  $('#photoList').innerHTML = foto.map((f, i) => {
    const dipakai = slotMap.map((fi, si) => fi === i ? si + 1 : null).filter(Boolean);
    const isSwapPick = modeTukar && swapAnchorSlot !== null && slotMap[swapAnchorSlot] === i;
    return `
      <div class="photo-item ${i === pilihFotoIdx ? 'on' : ''} ${isSwapPick ? 'swap-pick' : ''}"
           draggable="true"
           ondragstart="onDragFotoStart(${i})"
           ondragover="event.preventDefault();this.classList.add('drag-over')"
           ondragleave="this.classList.remove('drag-over')"
           ondrop="event.preventDefault();this.classList.remove('drag-over');onDropFoto(${i})"
           onclick="pilihFoto(${i})">
        <span class="badge">#${i + 1}</span>
        ${dipakai.length ? `<span class="slot-tag">Slot ${dipakai.join(',')}</span>` : ''}
        <img src="${f.thumb}" alt="Foto ${i+1}">
      </div>
    `;
  }).join('');
}

function onDragFotoStart(idx) { dragFotoIdx = idx; }

function onDropFoto(targetFotoIdx) {
  if (dragFotoIdx === null || dragFotoIdx === targetFotoIdx || !slotMap.length) return;
  const slotA = slotMap.findIndex(fi => fi === dragFotoIdx);
  const slotB = slotMap.findIndex(fi => fi === targetFotoIdx);
  if (slotA !== -1 && slotB !== -1) {
    tukarSlot(slotA, slotB);
  } else if (slotA !== -1) {
    slotMap[slotA] = targetFotoIdx;
    pilihFotoIdx = targetFotoIdx;
    renderDaftarFoto();
    gambar();
  } else if (slotB !== -1) {
    slotMap[slotB] = dragFotoIdx;
    pilihFotoIdx = dragFotoIdx;
    renderDaftarFoto();
    gambar();
  }
  dragFotoIdx = null;
}

function pilihFoto(i) {
  if (modeTukar && slotMap.length) {
    const slotTarget = slotMap.findIndex(fi => fi === i);
    if (swapAnchorSlot === null) {
      swapAnchorSlot = slotTarget !== -1 ? slotTarget : pilihSlotIdx;
      pilihFotoIdx = i;
      renderDaftarFoto();
      return;
    } else {
      const targetB = slotTarget !== -1 ? slotTarget : pilihSlotIdx;
      tukarSlot(swapAnchorSlot, targetB);
      swapAnchorSlot = null;
      return;
    }
  }
  pilihFotoIdx = i;
  if (slotMap.length) {
    slotMap[pilihSlotIdx] = i;
    syncZoomUI(foto[i].z);
  }
  renderDaftarFoto();
  gambar();
}

function hapusFotoTerpilih() {
  if (!foto.length || pilihFotoIdx < 0) return;
  foto.splice(pilihFotoIdx, 1);
  slotMap = slotMap.map(fi => {
    if (fi === pilihFotoIdx) return -1;
    return fi > pilihFotoIdx ? fi - 1 : fi;
  });
  pilihFotoIdx = Math.max(0, Math.min(pilihFotoIdx, foto.length - 1));
  $('#lanjut').disabled = foto.length === 0;
  renderDaftarFoto();
  gambar();
}

function updateInfoSlot() {
  const txt = `Slot ${pilihSlotIdx + 1} / ${totalPose()}`;
  $('#slotInfo').textContent = txt;
  $('#modalSlotInfo').textContent = txt;
}

function gambarCanvas(canvas, targetFrameIdx = frameIdx, targetImg = img, forPrint = false) {
  if (!canvas || !sesi?.frames?.[targetFrameIdx] || !targetImg?.width) return;
  const ctx = canvas.getContext('2d');
  const fr = sesi.frames[targetFrameIdx];
  const slots = daftarSlot(fr);

  canvas.width = targetImg.naturalWidth || targetImg.width || 1080;
  canvas.height = targetImg.naturalHeight || targetImg.height || 1440;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  slots.forEach((s, i) => {
    const poseIdx = s.pose ?? i;
    const fIdx = slotMap[poseIdx] ?? -1;
    const item = fIdx >= 0 ? foto[fIdx] : null;
    const x = s.x * canvas.width;
    const y = s.y * canvas.height;
    const w = s.w * canvas.width;
    const h = s.h * canvas.height;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    if (item?.c) {
      ctx.filter = FILTER[filter] || 'none';
      const baseScale = Math.max(w / item.c.width, h / item.c.height);
      const z = item.z || 1;
      const dw = item.c.width * baseScale * z;
      const dh = item.c.height * baseScale * z;
      const dx = x + (w - dw) / 2 + (item.x || 0) * w;
      const dy = y + (h - dh) / 2 + (item.y || 0) * h;
      ctx.drawImage(item.c, dx, dy, dw, dh);
      ctx.filter = 'none';
    } else {
      ctx.fillStyle = '#eef4ff';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#5a6b8c';
      ctx.font = `600 ${Math.max(14, Math.round(Math.min(w, h) * 0.14))}px 'Plus Jakarta Sans', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Slot ${poseIdx + 1}`, x + w / 2, y + h / 2);
    }
    ctx.restore();
  });

  ctx.drawImage(targetImg, 0, 0, canvas.width, canvas.height);

  const boxes = getTextBoxes(targetFrameIdx);
  const aktif = getAktifTextBox(targetFrameIdx);
  const frameFont = kunciFontFrame(fr?.fontFamily || fr?.font?.family || fr?.font);

  boxes.forEach(box => {
    const x = box.x * canvas.width;
    const y = box.y * canvas.height;
    const w = box.w * canvas.width;
    const h = box.h * canvas.height;
    const isSel = !forPrint && aktif && box.id === aktif.id;

    if (!forPrint && (box.showBorder || isSel)) {
      ctx.save();
      ctx.strokeStyle = isSel ? '#1d5fe0' : 'rgba(29,95,224,.55)';
      ctx.lineWidth = isSel ? Math.max(3, Math.round(canvas.width * 0.004)) : 2;
      ctx.strokeRect(x, y, w, h);
      if (isSel) {
        const hs = Math.max(10, Math.round(canvas.width * 0.014));
        ctx.fillStyle = '#1d5fe0';
        ctx.fillRect(x + w - hs, y + h - hs, hs, hs);
      }
      ctx.restore();
    }

    const tgl = tglFmt(box.dateFmt);
    const teks = [box.text, tgl].filter(Boolean).join(' • ');
    if (!teks) return;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    const fontSize = Number(box.size || 42);
    const fontFamily = kunciFontFrame(box.fontFamily || frameFont);
    ctx.font = `700 ${fontSize}px ${fontFamily}`;
    ctx.fillStyle = box.color || '#ffffff';
    ctx.textAlign = box.align || 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,.45)';
    ctx.shadowBlur = 6;

    const tx = box.align === 'left' ? x + 12 : box.align === 'right' ? x + w - 12 : x + w / 2;
    const ty = y + h / 2;
    ctx.fillText(teks, tx, ty, Math.max(24, w - 16));
    ctx.restore();
  });
}

function gambar() {
  if (!frame || !img?.width) return;
  gambarCanvas($('#hasil'), frameIdx, img, false);
  if (!$('#previewModal').hidden) gambarCanvas($('#modalCanvas'), frameIdx, img, false);
}

function syncZoomUI(val) {
  const clamped = Math.max(0.4, Math.min(3, +val || 1));
  $('#zoom').value = clamped;
  $('#modalZoom').value = clamped;
  $('#zoomVal').textContent = `${Math.round(clamped * 100)}%`;
}

function setZoomSlot(val) {
  const z = Math.max(0.4, Math.min(3, +val));
  syncZoomUI(z);
  const fi = slotMap[pilihSlotIdx];
  if (fi >= 0 && foto[fi]) { foto[fi].z = z; gambar(); }
}

function stepZoom(delta) {
  const cur = Number($('#zoom').value || 1);
  setZoomSlot(cur + delta);
}

function resetPosisiSlot() {
  const fi = slotMap[pilihSlotIdx];
  if (fi >= 0 && foto[fi]) {
    foto[fi].z = 1;
    foto[fi].x = 0;
    foto[fi].y = 0;
    syncZoomUI(1);
    gambar();
  }
}

async function bukaPopupPreview() {
  $('#previewModal').hidden = false;
  await muatGambarFrame(frameIdx);
  updateInfoSlot();
  syncKotakTeksUIFromBox();
  const fi = slotMap[pilihSlotIdx];
  syncZoomUI(fi >= 0 && foto[fi] ? foto[fi].z : 1);
  gambar();
}

function tutupPopupPreview() { $('#previewModal').hidden = true; }

$('#zoom').oninput = e => setZoomSlot(e.target.value);
$('#modalZoom').oninput = e => setZoomSlot(e.target.value);

const batas = v => Math.max(-.5, Math.min(.5, v));

function bindCanvasPointer(canvasEl, getDragState, setDragState) {
  canvasEl.onpointerdown = e => {
    const rect = e.target.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;

    const boxes = getTextBoxes(frameIdx);
    const hitBox = [...boxes].reverse().find(b => nx >= b.x && nx <= b.x + b.w && ny >= b.y && ny <= b.y + b.h);
    if (hitBox) {
      aktifTextIdByFrame[frameIdx] = hitBox.id;
      syncKotakTeksUIFromBox();
      const nearCorner = Math.abs(nx - (hitBox.x + hitBox.w)) < 0.05 && Math.abs(ny - (hitBox.y + hitBox.h)) < 0.04;
      dragTextState = {
        mode: nearCorner ? 'resize' : 'move',
        boxId: hitBox.id,
        startNx: nx,
        startNy: ny,
        orig: { ...hitBox }
      };
      e.target.setPointerCapture(e.pointerId);
      gambar();
      return;
    }

    const hit = daftarSlot().find(k => nx >= k.x && nx <= k.x + k.w && ny >= k.y && ny <= k.y + k.h);
    if (hit) {
      if (modeTukar && swapAnchorSlot !== null && swapAnchorSlot !== hit.pose) {
        tukarSlot(swapAnchorSlot, hit.pose);
        swapAnchorSlot = null;
      } else if (modeTukar) {
        swapAnchorSlot = hit.pose;
        pilihSlotIdx = hit.pose;
        updateInfoSlot();
        renderDaftarFoto();
      } else {
        pilihSlotIdx = hit.pose;
        updateInfoSlot();
        const fi = slotMap[pilihSlotIdx];
        if (fi >= 0 && foto[fi]) {
          pilihFotoIdx = fi;
          syncZoomUI(foto[fi].z);
          renderDaftarFoto();
        }
      }
    }
    setDragState([e.clientX, e.clientY]);
    e.target.setPointerCapture(e.pointerId);
  };

  canvasEl.onpointerup = () => {
    setDragState(null);
    dragTextState = null;
  };

  canvasEl.onpointermove = e => {
    if (dragTextState) {
      const rect = e.target.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      const box = getTextBoxes(frameIdx).find(b => b.id === dragTextState.boxId);
      if (!box) return;
      const dx = nx - dragTextState.startNx;
      const dy = ny - dragTextState.startNy;
      if (dragTextState.mode === 'resize') {
        box.w = Math.max(0.1, Math.min(1 - box.x, dragTextState.orig.w + dx));
        box.h = Math.max(0.04, Math.min(1 - box.y, dragTextState.orig.h + dy));
      } else {
        box.x = Math.max(0, Math.min(1 - box.w, dragTextState.orig.x + dx));
        box.y = Math.max(0, Math.min(1 - box.h, dragTextState.orig.y + dy));
      }
      syncKotakTeksUIFromBox();
      gambar();
      return;
    }

    const st = getDragState();
    if (!st) return;
    const fi = slotMap[pilihSlotIdx];
    if (fi >= 0 && foto[fi]) {
      const f = foto[fi];
      f.x = batas(f.x + (e.clientX - st[0]) / 150);
      f.y = batas(f.y + (e.clientY - st[1]) / 150);
      setDragState([e.clientX, e.clientY]);
      gambar();
    }
  };
}

bindCanvasPointer($('#hasil'), () => seret, v => seret = v);
bindCanvasPointer($('#modalCanvas'), () => seretModal, v => seretModal = v);

async function operator() {
  const pin = prompt('PIN operator');
  if (!pin) return;
  try { await api('operator', {pin}); } catch (err) { return alert(err.message); }
  if (confirm('Hentikan sesi? Transaksi tetap aman.')) location.reload();
}

async function bangunAntreanCetak() {
  const maks = paketAktif?.qty_cetak || 1;
  const targets = (frameChecklist.length ? frameChecklist : [frameIdx]).slice(0, maks);
  const wrap = $('#cetakWrap');
  wrap.innerHTML = '';
  const items = [];
  for (let i = 0; i < targets.length; i++) {
    const idx = targets[i];
    const frImg = await muatGambarFrame(idx);
    const tmp = document.createElement('canvas');
    gambarCanvas(tmp, idx, frImg, true);
    const url = tmp.toDataURL('image/jpeg', .92);
    items.push({ key: `hasil${i + 1}`, frame: sesi.frames[idx].nama, url });
    const im = document.createElement('img');
    im.src = url;
    im.alt = sesi.frames[idx].nama;
    wrap.appendChild(im);
  }
  return items;
}

function cetakSemuaFrame() {
  if (!$('#cetakWrap').children.length) return;
  window.print();
}

async function renderQR(url) {
  const canvas = $('#qrCanvas');
  const fallback = $('#qrFallback');
  if (!url) return;
  try {
    if (window.QRCode && typeof QRCode.toCanvas === 'function') {
      canvas.hidden = false;
      fallback.hidden = true;
      await QRCode.toCanvas(canvas, url, { width: 164, margin: 1 });
      return;
    }
  } catch (_) {}
  canvas.hidden = true;
  fallback.hidden = false;
  fallback.src = `https://api.qrserver.com/v1/create-qr-code/?size=176x176&margin=6&data=${encodeURIComponent(url)}`;
}

async function simpan() {
  if (sibuk || !foto.length) return;
  sibuk = true;
  clearInterval(jam);
  $('#timerBox').classList.remove('warn');
  $('#lanjut').disabled = true;
  $('#shot').disabled = true;
  try {
    const cetakan = await bangunAntreanCetak();
    const hasilMap = Object.fromEntries(cetakan.map(c => [c.key, c.url]));
    const hasilUtama = cetakan[0]?.url || $('#hasil').toDataURL('image/jpeg', .92);
    const r = await api('simpan', {
      kode,
      paket: paketAktif?.nama_paket,
      qty_cetak: paketAktif?.qty_cetak,
      frames_terpilih: cetakan.map(c => c.frame),
      filter,
      retake: Math.max(0, foto.length - totalPose()),
      frame: frame.nama,
      hasil: hasilUtama,
      hasil_list: hasilMap,
      cetakan: cetakan.map(c => c.url),
      raw: foto.map(f => f.c.toDataURL('image/jpeg', .9))
    });
    $('#link').href = r.link;
    $('#link').textContent = 'Buka hasil foto';
    await renderQR(r.link);
    $('#video').srcObject?.getTracks().forEach(t => t.stop());
    layar(4);
    setTimeout(() => window.print(), 350);
  } finally {
    sibuk = false;
    $('#lanjut').disabled = false;
  }
}
