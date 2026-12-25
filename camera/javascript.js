const $ = s => document.querySelector(s), tunggu = ms => new Promise(r => setTimeout(r,ms));
const FILTER = {normal:'none',bw:'grayscale(1)',warm:'sepia(.35) saturate(1.3)',cool:'hue-rotate(15deg) saturate(.9)',soft:'brightness(1.08) contrast(.9)',vintage:'sepia(.6) contrast(.9) brightness(1.05)',vivid:'saturate(1.7) contrast(1.1)',noir:'grayscale(1) contrast(1.5) brightness(.9)',pink:'sepia(.25) hue-rotate(-30deg) saturate(1.4)',fade:'saturate(.7) contrast(.8) brightness(1.15)'};
const BAWAAN = [61,472].flatMap(x => [221,429,637,845].map((y,pose) => ({pose,x:x/832,y:y/1247,w:297/832,h:193/1247})));
const PAKET_DEFAULT = {
  'Strip 4 Pose': { nama_paket: 'Strip 4 Pose', harga: 35000, qty_cetak: 2, harga_addon: 10000, durasi_detik: 300 },
  '#frame': { nama_paket: '#frame', harga: 250000, qty_cetak: 2, harga_addon: 5000, durasi_detik: 120 }
};
const ADMIN_CODES = ['ADMIN-PB', 'ADMINSESI'];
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
let modeAdminTanpaTimer = false;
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

// ---------- RECTANGLE TEKS BAWAAN PER FRAME (KUNCI FONT, TANPA DEFAULT HARDCODED) ----------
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
    const family = fn.family || kunciFontFrame(fn.fontFamily || frameFont);
    const style = fn.style || 'normal';
    document.fonts?.load(`${style} 42px ${family}`).catch(() => {});
    out.push({
      id: `tb_${idx}_slot_${i}`,
      text: teks,
      x: Number(s.x), y: Number(s.y), w: Number(s.w), h: 0.06,
      jangkar: { pos: fn.pos || 'bottom', y: Number(s.y), h: Number(s.h) }, // dihitung saat digambar
      size: Number(fn.size || 22),
      color: fn.color || '#ffffff',
      align: fn.align || 'left',
      dateFmt: fmt,
      showBorder: true,
      style,
      fontFamily: family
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

async function mulai(e) {
  e.preventDefault();
  if (fase !== 'siap') return;           // cegah klik ganda
  fase = 'memulai';
  const tombol = e.target.querySelector('button');
  tombol.disabled = true;
  clearInterval(jam);
  modeAdminTanpaTimer = false;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    kode = $('#kode').value.trim().toUpperCase();
    const kodeUpper = kode;
    await jedaAwal;                      // status jeda harus tercatat sebelum dilanjutkan
    let lanjutan = bacaSesi();
    if (lanjutan && lanjutan.kode !== kode) {
      if (!confirm(`Masih ada foto sesi ${lanjutan.kode} di perangkat ini. Hapus dan mulai sesi ${kode}?`)) {
        fase = 'siap'; tombol.disabled = false; return;
      }
      lanjutan = null;
    }
    if (!lanjutan) await bersihkanSesi();
    const isLocalAdmin = ADMIN_CODES.includes(kodeUpper);

    muat('Menyiapkan kamera dan sesi…', 30);
    const kamera = navigator.mediaDevices.getUserMedia({video:{width:1280,height:960,facingMode:'user'}}).then(s => $('#video').srcObject = s);
    const server = api('sesi', {kode}).catch(err => { if (!isLocalAdmin) throw err; return { frames: [] }; });
    [, sesi] = await Promise.all([kamera, server]);
    frameCache = {};
    muat('Memuat bingkai…', 75);

    paketAktif = resolvePaket(sesi);
    modeAdminTanpaTimer = Boolean(
      isLocalAdmin ||
      sesi?.is_admin ||
      sesi?.unlimited_time ||
      sesi?.paket?.tanpa_timer
    );

    if (modeAdminTanpaTimer) {
      $('#paketInfo').textContent = `Mode Admin • ${paketAktif.nama_paket} (Qty: ${paketAktif.qty_cetak})`;
    } else {
      $('#paketInfo').textContent = `Paket: ${paketAktif.nama_paket} (Qty: ${paketAktif.qty_cetak})`;
    }

    const frames = Array.isArray(sesi?.frames) ? sesi.frames : [];
    frameChecklist = frames.slice(0, paketAktif.qty_cetak).map((_, i) => i);
    if (!frameChecklist.length && frames.length) frameChecklist = [0];

    renderDaftarFrame();
    if (frames.length) {
      await pakai(frameChecklist[0] ?? 0);
    }
    if (lanjutan) await pulihkanFoto();
    layar(2);
    muat();
    (sesi.frames || []).forEach(f => ambilGambar(f).then(renderDaftarFrame).catch(console.error));

    if (modeAdminTanpaTimer) {
      sisa = 0;
      $('#timerBox').classList.remove('warn');
      $('#waktu').textContent = '∞';
      mulaiSinkron();
    } else {
      // urutan: catatan perangkat ini → catatan server → durasi paket
      sisa = lanjutan?.sisa ?? sesi.sisa_detik ?? paketAktif.durasi_detik;
      $('#shot').disabled = false;
      mulaiSinkron();
      tik();
      jam = setInterval(tik, 1000);
    }
  } catch (err) {
    muat();
    fase = 'siap';
    $('#video').srcObject?.getTracks().forEach(t => t.stop());
    tombol.disabled = false;
    alert(err.message);
  }
}

async function muatGambarFrame(idx) {
  if (frameCache[idx]) return frameCache[idx];
  const src = await ambilGambar(sesi.frames[idx]);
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
  const frames = Array.isArray(sesi?.frames) ? sesi.frames : [];
  $('#frameCheckInfo').textContent = `Dipilih ${frameChecklist.length} / ${maks}`;
  $('#frameList').classList.toggle('single', maks === 1);
  $('#frameList').innerHTML = frames.map((f, i) => {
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

let urutPakai = 0;
async function pakai(i) {
  if (sibuk) return;
  const urut = ++urutPakai;
  const gambarFrame = await muatGambarFrame(i);
  if (urut !== urutPakai) return;           // pelanggan sudah klik frame lain
  gantiAtur(i);
  frameIdx = i;
  frame = sesi.frames[i];
  img = gambarFrame;
  // paket 1 cetak: klik frame = frame itu yang dicetak
  if ((paketAktif?.qty_cetak || 1) === 1) frameChecklist = [i];
  await muatFontFrame(kunciFontFrame(frame?.fontFamily || frame?.font?.family || getTextBoxes(i)[0]?.fontFamily));
  if (urut !== urutPakai) return;
  renderDaftarFrame();
  syncKotakTeksUIFromBox();
  while (slotMap.length < totalPose()) slotMap.push(-1);
  pilihSlot(0);
}

function isiOtomatis() {
  const n = totalPose();
  slotMap = Array.from({length: n}, (_, p) => foto[p] ? p : (foto.length ? p % foto.length : -1));
  pilihSlotIdx = 0;
  updateInfoSlot();
  renderDaftarFoto();
  gambar();
}

const TENGGANG = 180;   // waktu mengatur bingkai setelah sesi habis
let teksPaket = null;

function tik() {
  if (modeAdminTanpaTimer) { $('#waktu').textContent = '∞'; return; }
  $('#waktu').textContent = `${String(Math.floor(sisa / 60)).padStart(2, '0')}:${String(sisa % 60).padStart(2, '0')}`;
  $('#timerBox').classList.toggle('warn', sisa <= 15);
  if (sisa > 0) {
    if (sisa <= 15) beep(sisa <= 5 ? 1050 : 820, 0.16, 0.25);
    sisa--;
    simpanSisa();
    return;
  }
  clearInterval(jam);
  $('#shot').disabled = true;
  teksPaket ??= $('#paketInfo').textContent;
  let tunggu_ = TENGGANG;
  jam = setInterval(() => {
    if ($('#dlgWaktu').open) return;          // jeda saat operator mengisi PIN
    $('#paketInfo').textContent = `Waktu habis • atur bingkai lalu tekan Selesai (${Math.max(0, --tunggu_)} dtk)`;
    if (tunggu_ <= 0 && !sibuk) {
      clearInterval(jam);
      if (foto.length) simpan(true);
      else $('#paketInfo').textContent = 'Waktu habis • panggil kasir';
    }
  }, 1000);
}

function retakeFotoTerpilih() {
  if (sibuk) return;
  pilihFotoIdx = slotMap[pilihSlotIdx] ?? -1;
  if (!foto[pilihFotoIdx]) return jepret();
  retakeTarget = { fotoIdx: pilihFotoIdx, slotIdx: pilihSlotIdx };
  jepret();
}

async function jepret() {
  if (sibuk || dijeda || (!modeAdminTanpaTimer && sisa <= 0)) return;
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
      retakeTarget = null;
    } else {
      const idxBaru = foto.length;
      foto.push(dataBaru);

      // isi slot aktif bila kosong, lalu slot kosong pertama; slot terisi tidak ditimpa
      const n = totalPose();
      while (slotMap.length < n) slotMap.push(-1);
      const kosong = slotMap[pilihSlotIdx] === -1 ? pilihSlotIdx : slotMap.slice(0, n).indexOf(-1);
      if (kosong !== -1) {
        slotMap[kosong] = idxBaru;
        pilihSlotIdx = kosong;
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
    if (modeAdminTanpaTimer || sisa > 0) $('#shot').disabled = false;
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
  if (!foto[pilihFotoIdx] || !slotMap.length) return;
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
  const n = sesi ? totalPose() : 4;
  const isi = Array.from({length: n}, (_, s) => foto[slotMap[s]]);
  $('#jmlFoto').textContent = `${isi.filter(Boolean).length}/${n}`;
  const seret = (tipe, i) => `draggable="true" ondragstart="onDragFotoStart('${tipe}',${i})"`;
  const kartuSlot = isi.map((f, s) => `
    <div class="photo-item ${f ? '' : 'kosong'} ${s === pilihSlotIdx ? 'on' : ''} ${modeTukar && swapAnchorSlot === s ? 'swap-pick' : ''}"
         data-slot="${s}" ${f ? seret('slot', s) : ''} onclick="klikSlot(${s})" style="cursor:pointer"
         ondragover="event.preventDefault()" ondrop="event.preventDefault();onDropSlot(${s})">
      <button type="button" class="slot-view-btn" title="Lihat Foto" aria-label="Lihat Foto slot ${s + 1}"
        onclick="event.stopPropagation();bukaCarousel(${s})">👁</button>
      ${f ? `<span class="badge">#${s + 1}</span><img src="${f.thumb}" alt="Foto slot ${s + 1}"><span class="slot-tag">Slot ${s + 1}</span>`
          : `<span>Slot ${s + 1}</span><b>+</b>`}
    </div>`).join('');
  const cadangan = foto.map((f, i) => slotMap.slice(0, n).includes(i) ? '' : `
    <div class="foto-cadangan ${i === pilihFotoIdx ? 'on' : ''}" ${seret('foto', i)} onclick="pilihFoto(${i})">
      <img src="${f.thumb}" alt="Foto cadangan"><span>Cadangan</span>
    </div>`).join('');
  $('#photoList').innerHTML = kartuSlot + cadangan;
}

function onDragFotoStart(tipe, i) { dragFotoIdx = { tipe, i }; }

function onDropSlot(s) {
  const d = dragFotoIdx;
  dragFotoIdx = null;
  if (!d) return;
  if (d.tipe === 'slot') return tukarSlot(d.i, s);
  slotMap[s] = d.i;
  pilihSlot(s);
}

function pilihSlot(s) {
  pilihSlotIdx = s;
  pilihFotoIdx = slotMap[s] ?? -1;
  if (foto[pilihFotoIdx]) syncZoomUI(foto[pilihFotoIdx].z);
  updateInfoSlot();
  renderDaftarFoto();
  gambar();
}

function klikSlot(s) {
  if (!modeTukar) return pilihSlot(s);
  if (swapAnchorSlot === null) {
    swapAnchorSlot = s;
    renderDaftarFoto();
  } else {
    const a = swapAnchorSlot;
    swapAnchorSlot = null;
    tukarSlot(a, s);
    renderDaftarFoto();
  }
}

function fotoUrlSlot(s) {
  const f = foto[slotMap[s]];
  return f ? f.c.toDataURL('image/jpeg', .92) : '';
}

function pilihFoto(i) {
  pilihFotoIdx = i;
  renderDaftarFoto();
}

function hapusFotoTerpilih() {
  if (!foto.length || pilihFotoIdx < 0) return;
  foto.splice(pilihFotoIdx, 1);
  slotMap = slotMap.map(fi => {
    if (fi === pilihFotoIdx) return -1;
    return fi > pilihFotoIdx ? fi - 1 : fi;
  });
  pilihFotoIdx = slotMap[pilihSlotIdx] ?? -1;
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
    ctx.roundRect(x, y, w, h, s.r || 0);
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
    const j = box.jangkar;
    if (j) {
      const H = canvas.height, atas = j.y * H, tinggi = j.h * H;
      const dasar = j.pos === 'top' ? atas + box.size + 10 : j.pos === 'center' ? atas + tinggi / 2 : atas + tinggi - 10;
      box.h = Math.max(0.04, (box.size + 20) / H);
      box.y = (dasar + 10) / H - box.h;
      box.alas = true;
      delete box.jangkar;
    }
    const x = box.x * canvas.width;
    const y = box.y * canvas.height;
    const w = box.w * canvas.width;
    const h = box.h * canvas.height;
    const isSel = !forPrint && canvas.id === 'modalCanvas' && pilihan === 'teks' && aktif && box.id === aktif.id;

    if (!forPrint && canvas.id === 'modalCanvas' && (box.showBorder || isSel)) {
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

    const tgl = box.alas ? formatTanggalWaktu(box.dateFmt) : tglFmt(box.dateFmt);
    const teks = [box.text, tgl].filter(Boolean).join(' • ');
    if (!teks) return;

    ctx.save();
    const fontSize = Number(box.size || 42);
    const fontFamily = kunciFontFrame(box.fontFamily || frameFont);
    ctx.font = `${box.style || 'bold'} ${fontSize}px ${fontFamily}`;
    ctx.fillStyle = box.color || '#ffffff';
    ctx.textAlign = box.align || 'center';
    ctx.textBaseline = box.alas ? 'alphabetic' : 'middle';
    if (box.bayangan) { ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 6; }

    const m = box.alas ? 10 : 12;
    const tx = box.align === 'left' ? x + m : box.align === 'right' ? x + w - m : x + w / 2;
    const ty = box.alas ? y + h - 10 : y + h / 2;
    if (box.garis) {
      ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(2, fontSize * .08); ctx.lineJoin = 'round';
      ctx.strokeText(teks, tx, ty, Math.max(24, w - 2 * m));
    }
    ctx.fillText(teks, tx, ty, Math.max(24, w - 2 * m));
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
        pilihSlot(hit.pose);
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


/* ===== FITUR TAMBAHAN ===== */
/* Multi filter: semua yang dicentang ikut disimpan & dicetak */
let filterDipilih = ['normal'];
function setFilter(f) {
  if (!filterDipilih.includes(f)) filterDipilih.push(f);
  else if (filterDipilih.length > 1) filterDipilih = filterDipilih.filter(x => x !== f);
  filter = filterDipilih.includes(f) ? f : filterDipilih.at(-1);
  $('#video').style.filter = FILTER[filter];
  document.querySelectorAll('.fl button').forEach(b => b.classList.toggle('on', filterDipilih.includes(b.textContent.trim())));
  gambar();
}

async function bangunAntreanCetak() {
  const targets = (frameChecklist.length ? frameChecklist : [frameIdx]).slice(0, paketAktif?.qty_cetak || 1);
  const wrap = $('#cetakWrap'), items = [], awal = filter;
  wrap.innerHTML = '';
  for (const idx of targets) {
    const frImg = await muatGambarFrame(idx);
    for (const f of filterDipilih) {
      filter = f;
      const c = document.createElement('canvas');
      gambarCanvas(c, idx, frImg, true);
      const url = c.toDataURL('image/jpeg', .92);
      items.push({ key: `hasil${items.length + 1}`, frame: `${sesi.frames[idx].nama} (${f})`, url });
      const im = document.createElement('img'); im.src = url; wrap.appendChild(im);
    }
  }
  filter = awal;
  return items;
}

/* Grup frame dari kata pertama nama */
let grupAktif = 'semua';
const grupDari = f => (String(f.nama || '').trim().split(/[\s_-]+/)[0] || 'lainnya').toLowerCase();
const aman = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
function setGrup(i) { grupAktif = i < 0 ? 'semua' : [...new Set(sesi.frames.map(grupDari))][i]; renderDaftarFrame(); }
function renderDaftarFrame() {
  const frames = sesi?.frames || [], maks = paketAktif?.qty_cetak || 1;
  const grup = [...new Set(frames.map(grupDari))];
  $('#frameCheckInfo').textContent = `Dipilih ${frameChecklist.length} / ${maks}`;
  $('#frameCats').innerHTML = ['semua', ...grup].map((g, i) => `<button type="button" class="cat-pill ${g === grupAktif ? 'on' : ''}" onclick="setGrup(${i - 1})">${aman(g)}</button>`).join('');
  $('#frameList').classList.toggle('single', maks === 1);
  $('#frameList').innerHTML = grup.filter(g => grupAktif === 'semua' || g === grupAktif).map(g => `<h4>${aman(g)}</h4><div class="grup-grid">${frames.map((f, i) => grupDari(f) !== g ? '' : `
    <div class="frame-card ${i === frameIdx ? 'on' : ''}" onclick="pakai(${i})">
      <input type="checkbox" class="frame-check" ${frameChecklist.includes(i) ? 'checked' : ''} onclick="event.stopPropagation();toggleCeklisFrame(${i},this.checked)">
      ${f.gambar ? `<img src="${aman(f.gambar)}" alt="${aman(f.nama)}">` : '<i class="muat"></i>'}<span>${aman(f.nama)}</span>
    </div>`).join('')}</div>`).join('');
}

/* Geser foto: presisi mengikuti ukuran slot, juga di pop-up kolase */
let seretKolase;
const kolase = $('#slotModalCollageCanvas');
bindCanvasPointer(kolase, () => seretKolase, v => seretKolase = v);
[[$('#hasil'), () => seret, v => seret = v], [$('#modalCanvas'), () => seretModal, v => seretModal = v], [kolase, () => seretKolase, v => seretKolase = v]].forEach(([el, get, set]) => {
  const asli = el.onpointermove;
  el.style.cursor = 'grab';
  el.onpointermove = e => {
    const st = get(), f = foto[slotMap[pilihSlotIdx]];
    if (dragTextState || !st || !f) return asli(e);
    const r = el.getBoundingClientRect(), s = daftarSlot().find((k, i) => (k.pose ?? i) === pilihSlotIdx);
    if (!s) return;
    f.x = batas(f.x + (e.clientX - st[0]) / (r.width * s.w));
    f.y = batas(f.y + (e.clientY - st[1]) / (r.height * s.h));
    set([e.clientX, e.clientY]); gambar();
  };
  el.onpointercancel = el.onpointerup;
});
const gambarAsli = gambar;
gambar = () => { gambarAsli(); if (!$('#slotPhotoModal').hidden && !kolase.hidden) gambarCanvas(kolase); };

/* Bingkai: diambil sekali, lalu disimpan di browser */
function ambilGambar(f) {
  if (f.gambar) return Promise.resolve(f.gambar);
  return f.p ||= (async () => {
    const kunci = `/frame/${f.file_id}`;
    let cache, url;
    try { cache = await caches.open('frame-v1'); url = await (await cache.match(kunci))?.text(); } catch (_) {}
    if (!url) {
      url = await api('gambarFrame', { kode, file_id: f.file_id });
      try { await cache.put(kunci, new Response(url)); } catch (_) {}
    }
    return f.gambar = url;
  })().catch(err => { f.p = null; throw err; });
}

/* Layar proses dengan bar */
function muat(teks, persen) {
  let el = $('#proses');
  if (!el) {
    document.body.insertAdjacentHTML('beforeend', '<div id="proses" role="status"><i class="putar"></i><b></b><div class="bar"><span></span></div><small></small></div>');
    el = $('#proses');
  }
  el.hidden = !teks;
  if (!teks) return;
  el.querySelector('b').textContent = teks;
  el.querySelector('span').style.width = `${persen}%`;
  el.querySelector('small').textContent = `${Math.round(persen)}%`;
}

/* Carousel foto satu per satu */
let posisi = 0;
function bukaCarousel(s) {
  if (!foto.length) return alert('Belum ada foto.');
  let el = $('#carousel');
  if (!el) {
    document.body.insertAdjacentHTML('beforeend', '<div id="carousel"><button type="button" class="tutup" aria-label="Tutup">✕</button><button type="button" aria-label="Sebelumnya">‹</button><img alt="Foto"><button type="button" aria-label="Berikutnya">›</button><small></small></div>');
    el = $('#carousel');
    const [x, kiri, kanan] = el.querySelectorAll('button');
    x.onclick = () => el.hidden = true;
    kiri.onclick = () => geser(-1);
    kanan.onclick = () => geser(1);
    let awal = 0;
    el.ontouchstart = e => awal = e.touches[0].clientX;
    el.ontouchend = e => { const d = e.changedTouches[0].clientX - awal; if (Math.abs(d) > 40) geser(d < 0 ? 1 : -1); };
    document.addEventListener('keydown', e => {
      if (el.hidden) return;
      if (e.key === 'Escape') el.hidden = true;
      if (e.key === 'ArrowLeft') geser(-1);
      if (e.key === 'ArrowRight') geser(1);
    });
  }
  posisi = Math.max(0, slotMap[s] ?? 0);
  el.hidden = false;
  geser(0);
}
function geser(d) {
  posisi = (posisi + d + foto.length) % foto.length;
  const el = $('#carousel'), img = el.querySelector('img');
  img.src = foto[posisi].c.toDataURL('image/jpeg', .92);
  img.style.filter = FILTER[filter];
  el.querySelector('small').textContent = `Foto ${posisi + 1} / ${foto.length}`;
}

/* 2) Foto live ala iPhone: 3 detik (±1,5 dtk sebelum dan sesudah jepret) */
function rekamLive(tundaMs, hasil) {
  if (!window.MediaRecorder) return Promise.resolve(null);
  return new Promise((selesai, gagal) => setTimeout(() => {
    try {
      const v = $('#video'), c = document.createElement('canvas');
      c.width = v.videoWidth || 1280; c.height = Math.round(c.width * (v.videoHeight / v.videoWidth || .75) / 2) * 2;
      const g = c.getContext('2d'), efek = FILTER[filter], t0 = performance.now();
      const lukis = () => {
        const t = performance.now() - t0;
        g.filter = efek;
        if (t < 2600 || !hasil.foto) {            // bagian bergerak
          g.save(); g.translate(c.width, 0); g.scale(-1, 1);
          g.drawImage(v, 0, 0, c.width, c.height); g.restore();
        } else {                                  // memudar + zoom ke foto diam
          const p = Math.min(1, (t - 2600) / 400), z = 1.08 - .08 * p;
          g.globalAlpha = p < 1 ? .2 : 1;
          g.drawImage(hasil.foto.c, c.width * (1 - z) / 2, c.height * (1 - z) / 2, c.width * z, c.height * z);
          g.globalAlpha = 1;
        }
      };
      const kecil = document.createElement('canvas');
      kecil.width = 560; kecil.height = Math.round(560 * c.height / c.width);
      const gk = kecil.getContext('2d');
      hasil.bingkai = [];
      const potret = () => {
        const t = performance.now() - t0;
        if (t > 3000 || t < hasil.bingkai.length * 70) return;
        gk.drawImage(c, 0, 0, kecil.width, kecil.height);
        hasil.bingkai.push(kecil.toDataURL('image/jpeg', .9));
      };
      lukis();
      const mime = ['video/mp4', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(c.captureStream(30), { mimeType: mime, videoBitsPerSecond: 6000000 });
      const data = [], timer = setInterval(() => { lukis(); potret(); }, 33);
      rec.ondataavailable = e => data.push(e.data);
      rec.onstop = () => {
        clearInterval(timer);
        gk.drawImage(c, 0, 0, kecil.width, kecil.height);   // bingkai terakhir = foto diam
        hasil.bingkai.push(kecil.toDataURL('image/jpeg', .9));
        selesai(new Blob(data, { type: mime })); };
      rec.start();
      setTimeout(() => rec.stop(), 5000);
    } catch (err) { gagal(err); }
  }, tundaMs));
}

const jepretAsli = jepret;
jepret = async () => {
  if (sibuk || dijeda || (!modeAdminTanpaTimer && sisa <= 0)) return;
  const detik = Math.max(1, Number($('#countdownSec')?.value || 3));
  const lama = new Set(foto);
  const hasil = {};
  const live = rekamLive(Math.max(0, detik * 1000 - 1350), hasil).catch(err => { console.error('Foto live gagal:', err); return null; });
  await jepretAsli();
  const baru = foto.find(f => !lama.has(f));
  if (baru) { hasil.foto = baru; baru.live = live; baru.hasilLive = hasil; }
};

/* Video: foto berganti acak DI DALAM frame, satu video per frame terpilih */
async function buatVideoSemuaFrame() {
  if (!window.MediaRecorder || !foto.length) return [];
  const target = (frameChecklist.length ? frameChecklist : [frameIdx]).slice(0, paketAktif?.qty_cetak || 1);
  const mime = ['video/mp4', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
  const hasil = [];
  for (let awal = 0; awal < target.length; awal += 3) {      // maks. 3 rekaman sekaligus
    const kelompok = target.slice(awal, awal + 3);
    const bingkai = await Promise.all(kelompok.map(muatGambarFrame));
    const rekaman = kelompok.map((idx, j) => {
      const total = 8, asli = slotMap.slice();
      const urut = foto.map((_, i) => i).sort(() => Math.random() - .5);
      const varian = Array.from({ length: total }, (_, k) => {
        slotMap = Array.from({ length: totalPose(sesi.frames[idx]) }, (_, s) => urut[(k + s) % urut.length]);
        const penuh = document.createElement('canvas');
        gambarCanvas(penuh, idx, bingkai[j], true, slotMap);
        const sk = Math.min(1, 1280 / penuh.height), v = document.createElement('canvas');
        v.width = Math.round(penuh.width * sk / 2) * 2; v.height = Math.round(penuh.height * sk / 2) * 2;
        v.getContext('2d').drawImage(penuh, 0, 0, v.width, v.height);
        return v;
      });
      slotMap = asli;
      return varian;
    });
    hasil.push(...await Promise.all(rekaman.map(async varian => {
      const total = varian.length, c = document.createElement('canvas');
      c.width = varian[0].width; c.height = varian[0].height;
      const g = c.getContext('2d'), t0 = performance.now();
      const lukis = () => {
        const t = (performance.now() - t0) / 1000, k = Math.min(total - 1, Math.floor(t));
        g.drawImage(varian[k], 0, 0);
        g.globalAlpha = Math.max(0, Math.min(1, (t - k - .75) / .25));
        g.drawImage(varian[Math.min(total - 1, k + 1)], 0, 0);
        g.globalAlpha = 1;
      };
      lukis();
      const rec = new MediaRecorder(c.captureStream(30), { mimeType: mime, videoBitsPerSecond: 3500000 });
      const data = [], timer = setInterval(lukis, 33);
      rec.ondataavailable = e => data.push(e.data);
      const selesai = new Promise(r => rec.onstop = r);
      rec.start();
      await tunggu(total * 1000);
      rec.stop(); await selesai; clearInterval(timer);
      return new Blob(data, { type: mime });
    })));
  }
  return hasil;
}

/* Bingkai gerak dibagi rata 3 dtk, bingkai terakhir ditahan 2 dtk */
function aturDurasiGif(b) {
  const posisiJeda = [];
  for (let i = 0; i < b.length - 7; i++)
    if (b[i] === 0x21 && b[i + 1] === 0xF9 && b[i + 2] === 4 && b[i + 7] === 0) posisiJeda.push(i + 4);
  const gerak = posisiJeda.length - 1;
  posisiJeda.forEach((p, k) => {
    const cs = k < gerak ? Math.round((k + 1) * 300 / gerak) - Math.round(k * 300 / gerak) : 200;
    b[p] = cs & 255; b[p + 1] = cs >> 8;
  });
  return new Blob([b], { type: 'image/gif' });
}

/* GIF foto live; otomatis diperkecil bila melewati batas server */
async function buatGifLive(bingkai, lebar = 560) {
  if (!window.gifshot) throw new Error('gifshot belum dimuat');
  const uji = new Image(); uji.src = bingkai[0]; await uji.decode();
  const url = await new Promise((ok, no) => gifshot.createGIF(
    { images: bingkai, gifWidth: lebar, gifHeight: Math.round(lebar * uji.height / uji.width),
      interval: .07, sampleInterval: 10, numWorkers: 4 },
    o => o.error ? no(new Error(o.errorMsg)) : ok(o.image)));
  if (url.length > 14e6 && lebar > 300) return buatGifLive(bingkai, Math.round(lebar * .75));
  return aturDurasiGif(new Uint8Array(await (await fetch(url)).arrayBuffer()));
}

const keBase64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });

/* Tambah waktu sesi */
function bukaTambahWaktu() {
  if (modeAdminTanpaTimer) return alert('Mode admin tidak memakai timer.');
  $('#pinWaktu').value = '';
  $('#dlgWaktu').showModal();
}

async function tambahWaktu() {
  const pin = $('#pinWaktu').value.trim();
  if (!pin) return;
  try { await api('operator', { pin }); }     // PIN dicek di server
  catch (err) { return alert(err.message); }
  if (sibuk) return alert('Tunggu proses selesai.');
  clearInterval(jam);
  sisa = Math.max(0, sisa) + Number($('#menitWaktu').value) * 60;
  if (teksPaket) $('#paketInfo').textContent = teksPaket;
  teksPaket = null;
  $('#shot').disabled = false;
  $('#lanjut').disabled = !foto.length;
  $('#dlgWaktu').close();
  tik();
  jam = setInterval(tik, 1000);
  simpanSisa();
  denyut();
}

const TAHAP = ['Menyusun hasil cetak', 'Mengunggah foto', 'Menyimpan ke Drive', 'Selesai'];
function layarSelesai() {
  document.body.insertAdjacentHTML('beforeend', `<div id="selesai"><section class="proses-kiri" role="status"><i class="putar"></i><b></b><div class="bar"><span></span></div><small></small><ol>${TAHAP.map(t => `<li>${t}</li>`).join('')}</ol></section><section class="hasil-kanan" aria-label="Preview hasil"></section></div>`);
  const el = $('#selesai'), q = x => el.querySelector(x);
  return {
    tahap(n, persen) {
      q('b').textContent = n === 3 ? 'Foto kamu sudah siap' : `${TAHAP[n]}…`;
      q('.bar span').style.width = `${persen}%`;
      q('small').textContent = `${Math.round(persen)}%`;
      el.querySelectorAll('li').forEach((li, i) => { li.className = i < n || n === 3 ? 'beres' : i === n ? 'kini' : ''; });
    },
    preview(cetakan) {
      cetakan.forEach((c, i) => {
        const im = new Image(); im.src = c.url; im.alt = c.frame; im.style.animationDelay = `${i * .15}s`;
        q('.hasil-kanan').append(im);
      });
    },
    kiri: q('.proses-kiri'),
    tutup: () => el.remove()
  };
}

async function simpan(paksa) {
  if (sibuk || dijeda || fase !== 'berjalan' || !foto.length) return;
  if (!modeAdminTanpaTimer && sisa <= 0 && !paksa) return;  // masih masa tenggang
  sibuk = true;
  simpanSnapshot();                      // foto terakhir ikut masuk antrean unggah
  fase = 'menyimpan';
  clearInterval(jam);
  $('#lanjut').disabled = $('#shot').disabled = true;
  let cetakan;
  const layarProses = layarSelesai();
  layarProses.tahap(0, 10);
  try {
    cetakan = await bangunAntreanCetak();   // lokal, tidak perlu menunggu unggahan
  } catch (err) {
    fase = 'berjalan'; sibuk = false;
    $('#lanjut').disabled = false;
    if (modeAdminTanpaTimer || sisa > 0) { $('#shot').disabled = false; if (!modeAdminTanpaTimer) jam = setInterval(tik, 1000); }
    layarProses.tutup();
    return alert(`Gagal menyusun cetakan: ${err.message}`);
  }
  const sesiBaru = document.querySelector('#s4 button[onclick="location.reload()"]');
  if (sesiBaru) sesiBaru.disabled = true;
  window.onbeforeunload = e => { e.preventDefault(); e.returnValue = ''; };
  try {
    $('#link').removeAttribute('href');
    $('#link').textContent = 'Link sedang disiapkan…';
    $('#statusMedia').textContent = 'Foto sedang diunggah di latar belakang…';
    $('#video').srcObject?.getTracks().forEach(t => t.stop());
    layarProses.preview(cetakan);
    let unggahan = tuntaskanUnggahan();
    const pantauUnggah = () => {
      const naik = foto.filter(f => terunggah.has('raw:' + idFoto.get(f))).length;
      layarProses.tahap(1, 30 + 40 * naik / foto.length);
    };
    pantauUnggah();
    await new Promise(ok => setTimeout(() => { ok(); }, 900));   // cetak lewat tombol di layar hasil

    const admin = modeAdminTanpaTimer;
    let r, liveGagal;
    while (!r) {
      const denyutBar = setInterval(pantauUnggah, 300);
      try {
        await unggahan;
        clearInterval(denyutBar);
        layarProses.tahap(2, 80);
        const rawIds = admin ? [] : foto.map(f => idFoto.get(f));
        const rawFoto = admin ? foto.map(f => f.c.toDataURL('image/jpeg', .9))
          : foto.filter(f => !terunggah.has('raw:' + idFoto.get(f))).map(f => ({ id: idFoto.get(f), url: f.c.toDataURL('image/jpeg', .9) }));
        liveGagal = admin ? 0 : foto.filter(f => f.live && !terunggah.has('live:' + idFoto.get(f))).length;
        r = await api('simpan', {
          kode, paket: paketAktif?.nama_paket, qty_cetak: paketAktif?.qty_cetak,
          frames_terpilih: cetakan.map(c => c.frame), filter: filterDipilih.join(', '),
          retake: Math.max(0, foto.length - totalPose()), frame: sesi.frames[frameChecklist[0] ?? frameIdx].nama,
          cetakan: cetakan.map(c => c.url), raw: rawFoto, raw_ids: rawIds
        });
      } catch (err) {
        clearInterval(denyutBar);
        const status = document.createElement('p'); status.textContent = `Gagal menyimpan: ${err.message}`;
        const ulang = document.createElement('button');
        ulang.type = 'button'; ulang.className = 'ay-btn-primary'; ulang.textContent = 'Kirim lagi';
        layarProses.kiri.append(status, ulang);
        await new Promise(ok => ulang.onclick = ok);
        status.remove(); ulang.remove();
        unggahan = tuntaskanUnggahan();
      }
    }
    fase = 'selesai';
    await bersihkanSesi();               // sudah aman di Drive
    $('#link').href = r.link;
    $('#link').textContent = 'Buka hasil foto';
    $('#statusMedia').textContent = 'Video sedang disiapkan, mohon tunggu…';
    await renderQR(r.link);
    layarProses.tahap(3, 100);
    await tunggu(1200);                  // beri waktu melihat hasil
    layarProses.tutup();
    layar(4);

      const media = [], gagal = liveGagal ? [`${liveGagal} foto live belum terunggah`] : [];
      const kirim = async (nama, blob) => {
        if (!blob?.size) return gagal.push(`${nama}: rekaman kosong`);
        media.push({ nama, blob });
        try { await api('simpanMedia', { kode, nama, folder: nama.startsWith('video_') ? 'hasil_video_foto' : '', mime: blob.type, data: await keBase64(blob) }); }
        catch (err) { gagal.push(`${nama}: ${err.message}`); }
      };
      for (let i = 0; i < foto.length; i++) {
        try {
          if (!(await foto[i].live)) continue;
          const gif = foto[i].gif ||= await buatGifLive(foto[i].hasilLive.bingkai);
          if (admin) await kirim(`live_${i + 1}`, gif);
          else media.push({ nama: `live_${i + 1}`, blob: gif }); // sudah ada di Drive
        } catch (err) { gagal.push(`GIF ${i + 1}: ${err.message}`); }
      }
      try {
        const video = await buatVideoSemuaFrame();
        await Promise.all(video.map((v, i) => kirim(`video_${i + 1}`, v)));
      } catch (err) { gagal.push(`video: ${err.message}`); }
      tampilMedia(media);
      $('#statusMedia').textContent = gagal.length ? `Gagal ke Drive → ${gagal.join(' | ')}` : 'Semua file sudah tersimpan.';
  } finally {
    layarProses.tutup();
    window.onbeforeunload = null;
    if (sesiBaru) sesiBaru.disabled = false;
    sibuk = false;
  }
}
$('#lanjut').onclick = () => simpan(true);

/* Foto live & video tampil di layar selesai, bisa diunduh */
function tampilMedia(media) {
  $('#galeriLive')?.remove();
  $('#s4 .ay-footer').insertAdjacentHTML('beforebegin', '<section id="galeriLive" class="ay-card"></section>');
  for (const { nama, blob } of media) {
    const url = URL.createObjectURL(blob), ext = blob.type.split('/')[1].split(';')[0];
    const label = `hasil_${nama.replace('live', 'live_foto').replace('video', 'video_foto')}.${ext}`;
    $('#galeriLive').insertAdjacentHTML('beforeend', `<figure>
      ${ext === 'gif' ? `<img src="${url}" alt="${label}">` : `<video src="${url}" autoplay muted loop playsinline></video>`}
      ${nama.startsWith('live') ? '<span>◉ Foto Live</span>' : ''}
      <a href="${url}" download="${label}">⬇ ${label}</a></figure>`);
  }
}

/* Animasi */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // angka hitung mundur membesar tiap detik
  new MutationObserver(() => {
    if ($('#hitung').textContent) $('#hitung').animate(
      [{ scale: 1.8, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 400, easing: 'ease-out' });
  }).observe($('#hitung'), { childList: true });

  // foto baru muncul dengan efek pop
  const jepretLive = jepret;
  jepret = async () => {
    const jumlah = foto.length;
    await jepretLive();
    if (foto.length > jumlah) $('#photoList .photo-item.on')?.animate(
      [{ scale: .6, rotate: '-6deg' }, { scale: 1.06 }, { scale: 1, rotate: '0deg' }], { duration: 500 });
  };
})();

/* Preview foto (tombol 👁) tampil sebagai foto live */
const geserFoto = geser;
geser = async d => {
  geserFoto(d);
  const el = $('#carousel'), diam = el.querySelector('img'), nomor = posisi;
  el.querySelector('.live-prev')?.remove();
  el.querySelector('.live-tag')?.remove();
  diam.hidden = false;
  const blob = await foto[nomor]?.live;
  if (!blob?.size || nomor !== posisi || el.querySelector('.live-prev')) return;
  const v = document.createElement('video');
  v.className = 'live-prev';
  Object.assign(v, { src: URL.createObjectURL(blob), autoplay: true, muted: true, loop: true, playsInline: true });
  diam.hidden = true;
  diam.after(v);
  v.insertAdjacentHTML('afterend', '<span class="live-tag">◉ Foto Live</span>');
};
// Gambar ulang begitu font selesai dimuat
document.fonts?.addEventListener('loadingdone', () => { if (sesi?.frames?.[frameIdx]) gambar(); });