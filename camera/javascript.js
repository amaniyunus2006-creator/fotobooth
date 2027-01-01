/* ==================== 1. dialog.js ==================== */
// Pengganti alert/confirm/prompt: pop-up di dalam web, jadi layar penuh tidak keluar.
// Bedanya dengan bawaan browser: hasilnya Promise, jadi pakai "await" bila perlu menunggu.
(() => {
  document.head.insertAdjacentHTML('beforeend', `<style>
    .pop{width:min(360px,90vw);border:0;border-radius:16px;padding:22px;color:#10254d;background:#fff;font:500 14px 'Plus Jakarta Sans',system-ui,sans-serif;box-shadow:0 24px 60px rgba(0,0,0,.38)}
    .pop::backdrop{background:rgba(7,25,54,.7)}
    .pop p{margin:0 0 16px;line-height:1.5;overflow-wrap:anywhere;white-space:pre-line}
    .pop input{width:100%;box-sizing:border-box;margin-bottom:16px;padding:10px;border-radius:9px;border:1px solid #dbe6f6;font:inherit}
    .pop div{display:flex;justify-content:flex-end;gap:8px}
    .pop button{padding:10px 20px;border-radius:9px;border:1px solid #dbe6f6;background:#fff;color:#10254d;font:700 13px inherit;cursor:pointer}
    .pop button[value=ok]{background:#1d5fe0;border-color:#1d5fe0;color:#fff}
  </style>`);

  function popup(pesan, { batal = false, isian = false } = {}) {
    const d = document.createElement('dialog');
    d.className = 'pop';
    d.innerHTML = `<form method="dialog"><p></p>${isian ? '<input type="password" inputmode="numeric" autocomplete="off" aria-label="PIN">' : ''}
      <div><button value="ok">OK</button>${batal ? '<button value="batal" formnovalidate>Batal</button>' : ''}</div></form>`;
    d.querySelector('p').textContent = pesan;
    // OK ditulis dulu agar Enter = OK; tampilannya Batal di kiri
    d.querySelector('div').style.flexDirection = 'row-reverse';
    d.querySelector('div').style.justifyContent = 'flex-start';
    document.body.append(d);
    d.showModal();
    (d.querySelector('input') || d.querySelector('button')).focus();
    return new Promise(selesai => d.addEventListener('close', () => {
      const ok = d.returnValue === 'ok';
      selesai(isian ? (ok ? d.querySelector('input').value : null) : ok);
      d.remove();
    }));
  }

  window.alert = pesan => popup(pesan);
  window.tanya = pesan => popup(pesan, { batal: true });
  window.mintaPin = pesan => popup(pesan, { batal: true, isian: true });
})();
;

/* ==================== 2. javascript.js ==================== */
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
      if (!(await tanya(`Masih ada foto sesi ${lanjutan.kode} di perangkat ini. Hapus dan mulai sesi ${kode}?`))) {
        fase = 'siap'; tombol.disabled = false; return;
      }
      lanjutan = null;
    }
    if (!lanjutan) await bersihkanSesi();
    const isLocalAdmin = ADMIN_CODES.includes(kodeUpper);

    muat('Menyiapkan kamera dan sesi…', 5);
    const kamera = navigator.mediaDevices.getUserMedia({video:{width:{ideal:1920},height:{ideal:1440},facingMode:'user'}}).then(s => $('#video').srcObject = s);
    const server = api('sesi', {kode}).catch(err => { if (!isLocalAdmin) throw err; return { frames: [] }; });
    [, sesi] = await Promise.all([kamera, server]);
    frameCache = {};
    muat('Memuat bingkai…', 60);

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

    buatFolder();   // langsung saat Mulai sesi

    const frames = Array.isArray(sesi?.frames) ? sesi.frames : [];
    frameChecklist = [];   // tidak ada yang dicentang otomatis

    renderDaftarFrame();
    if (frames.length) {
      await pakai(frameChecklist[0] ?? 0);
    }
    if (lanjutan) await pulihkanFoto();
    await muatPenuh();
    layar(2);
    muat();
    (sesi.frames || []).forEach(f => ambilGambar(f).then(renderDaftarFrame).catch(console.error));

    // pelanggan memilih frame dulu; timer belum berjalan
    $('#shot').disabled = true;
    if (!frameChecklist.length) await pilihFrameAwal();

    if (modeAdminTanpaTimer) {
      $('#shot').disabled = false;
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

    // thumbnail hanya untuk kotak kecil di layar, jadi cukup lebar 360px
    const t = document.createElement('canvas');
    t.width = 360;
    t.height = Math.round(360 * c.height / c.width);
    t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
    const dataBaru = { c, jpg: c.toDataURL('image/jpeg', .95), thumb: t.toDataURL('image/jpeg', .7), z: 1, x: 0, y: 0 };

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
  return f ? f.jpg || f.c.toDataURL('image/jpeg', .92) : '';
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

  // ukuran dasar mengikuti frame; hasil cetak diperbesar agar foto tetap tajam
  const W = targetImg.naturalWidth || targetImg.width || 1080;
  const H = targetImg.naturalHeight || targetImg.height || 1440;
  const skala = forPrint === 'cetak' ? Math.max(1, 2400 / Math.max(W, H)) : 1;
  canvas.width = Math.round(W * skala);
  canvas.height = Math.round(H * skala);
  ctx.setTransform(skala, 0, 0, skala, 0, 0);
  ctx.imageSmoothingQuality = 'high';

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  slots.forEach((s, i) => {
    const poseIdx = s.pose ?? i;
    const fIdx = slotMap[poseIdx] ?? -1;
    const item = fIdx >= 0 ? foto[fIdx] : null;
    const x = s.x * W;
    const y = s.y * H;
    const w = s.w * W;
    const h = s.h * H;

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

  ctx.drawImage(targetImg, 0, 0, W, H);

  const boxes = getTextBoxes(targetFrameIdx);
  const aktif = getAktifTextBox(targetFrameIdx);
  const frameFont = kunciFontFrame(fr?.fontFamily || fr?.font?.family || fr?.font);

  boxes.forEach(box => {
    const j = box.jangkar;
    if (j) {
      const H = H, atas = j.y * H, tinggi = j.h * H;
      const dasar = j.pos === 'top' ? atas + box.size + 10 : j.pos === 'center' ? atas + tinggi / 2 : atas + tinggi - 10;
      box.h = Math.max(0.04, (box.size + 20) / H);
      box.y = (dasar + 10) / H - box.h;
      box.alas = true;
      delete box.jangkar;
    }
    const x = box.x * W;
    const y = box.y * H;
    const w = box.w * W;
    const h = box.h * H;
    const isSel = !forPrint && canvas.id === 'modalCanvas' && pilihan === 'teks' && aktif && box.id === aktif.id;

    if (!forPrint && canvas.id === 'modalCanvas' && (box.showBorder || isSel)) {
      ctx.save();
      ctx.strokeStyle = isSel ? '#1d5fe0' : 'rgba(29,95,224,.55)';
      ctx.lineWidth = isSel ? Math.max(3, Math.round(W * 0.004)) : 2;
      ctx.strokeRect(x, y, w, h);
      if (isSel) {
        const hs = Math.max(10, Math.round(W * 0.014));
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
  const pin = await mintaPin('PIN operator');
  if (!pin) return;
  try { await api('operator', {pin}); } catch (err) { return alert(err.message); }
  if (await tanya('Hentikan sesi? Transaksi tetap aman.')) location.reload();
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

// QR diarahkan ke halaman pratinjau; kalau link server bukan folder Drive, dipakai apa adanya
function linkPratinjau(link) {
  const id = String(link || '').match(/(?:folders\/|[?&]id=)([\w-]{10,})/)?.[1];
  if (!id) return link;
  const u = new URL('https://fotobooth-ten.vercel.app/hasil_foto/index.html');
  u.searchParams.set('id', id);
  return u.href;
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
  filter = f;
  filterDipilih = [f];
  $('#video').style.filter = FILTER[f];
  document.querySelectorAll('.fl button').forEach(b => b.classList.toggle('on', b.textContent.trim() === f));
  gambar();
}

/* Versi yang dicetak per frame: 'asli' atau 'filter' (bawaan: filter, bila ada) */
let versiCetak = {};
let potongFrame = {};   // idx frame -> true bila minta dipotong tengah
/* Intensitas filter 0-200%. Isi FILTER diubah langsung agar cetakan, video, dan GIF ikut */
const FILTER_DASAR = { ...FILTER }, NETRAL = { grayscale: 0, sepia: 0, saturate: 1, 'hue-rotate': 0, brightness: 1, contrast: 1 };
let intensitas = 100;
function aturIntensitas(persen) {
  intensitas = persen;
  for (const nama in FILTER_DASAR) FILTER[nama] = FILTER_DASAR[nama].replace(/([\w-]+)\((-?[\d.]+)(deg)?\)/g,
    (_, fn, v, deg = '') => `${fn}(${+(NETRAL[fn] + (v - NETRAL[fn]) * persen / 100).toFixed(3)}${deg})`);
  foto.forEach(f => { delete f.versi; });   // GIF lama dibuat ulang
}
const filterCetak = idx => versiCetak[idx] === 'asli' ? 'normal' : filter;
const namaVersi = f => f === 'normal' ? 'original' : `filter ${f}${intensitas === 100 ? '' : ` ${intensitas}%`}`;

let stripAsli = [];   // versi yang TIDAK dicetak, tetap disimpan
async function bangunAntreanCetak() {
  const targets = (frameChecklist.length ? frameChecklist : [frameIdx]).slice(0, paketAktif?.qty_cetak || 1);
  const wrap = $('#cetakWrap'), items = [], awal = filter;
  wrap.innerHTML = '';
  stripAsli = [];
  for (const idx of targets) {
    const frImg = await muatGambarFrame(idx);
    const dipilih = filterCetak(idx), nama = sesi.frames[idx].nama;
    const buat = f => {
      const c = document.createElement('canvas');
      denganFilter(f, () => gambarCanvas(c, idx, frImg, 'cetak'));
      return c.toDataURL('image/jpeg', .95);
    };
    const url = buat(dipilih);
    const potong = !!potongFrame[idx];
    items.push({ key: `hasil${items.length + 1}`, nama, url,
      versi: namaVersi(dipilih) + (potong ? ', POTONG TENGAH' : ''),
      frame: `${nama} (${namaVersi(dipilih)}) [CETAK]${potong ? ' [POTONG TENGAH]' : ''}` });
    const im = document.createElement('img'); im.src = url; wrap.appendChild(im);
    if (awal !== 'normal') {
      const lain = dipilih === 'normal' ? awal : 'normal';
      stripAsli.push({ versi: namaVersi(lain), frame: `${nama} (${namaVersi(lain)})`, url: buat(lain) });
    }
  }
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

/* Saat foto digeser / di-zoom, gambar ulang cukup sekali per frame layar */
const gambarLangsung = gambar;
let gambarDijadwalkan = false;
gambar = () => {
  if (gambarDijadwalkan) return;
  gambarDijadwalkan = true;
  requestAnimationFrame(() => { gambarDijadwalkan = false; gambarLangsung(); });
};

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
// bar loading oranye, dipakai semua layar loading
const htmlBar = id => `<div class="bp"${id ? ` id="${id}"` : ''} role="progressbar" aria-valuemin="0" aria-valuemax="100">
    <span class="bp-awan"></span><span class="bp-awan"></span><div class="bp-jalur"><i></i></div>
    <span class="bp-balon"><img src="../img/logo_1.png" alt=""></span><b>0%</b></div>`;
function isiBar(el, persen, label) {
  el.classList.remove('gagal');
  el.style.setProperty('--p', Math.round(persen));
  el.setAttribute('aria-valuenow', Math.round(persen));
  el.querySelector('b').textContent = label;
}

let muatTampil = 0, muatTarget = 0, muatBatas = 0, muatJam = null, muatSelesai = null;
function muat(teks, persen) {
  let el = $('#proses');
  if (!el) {
    document.body.insertAdjacentHTML('beforeend', `<div id="proses" role="status"><p class="judul"></p>${htmlBar()}</div>`);
    el = $('#proses');
  }
  el.hidden = !teks;
  if (!teks) {
    clearInterval(muatJam); muatJam = null;
    muatTampil = muatTarget = 0;
    return;
  }
  el.querySelector('.judul').textContent = teks;
  muatTarget = Math.max(muatTarget, persen);
  muatBatas = persen >= 100 ? 100 : Math.min(97, persen + 50);
  const lukis = () => {
    if (muatTarget < muatBatas) muatTarget += (muatBatas - muatTarget) * .012;
    const langkah = muatBatas === 100 ? 5 : 1.5;
    muatTampil = Math.min(muatTarget, muatTampil + Math.max(.15, Math.min(langkah, (muatTarget - muatTampil) * .15)));
    isiBar(el.querySelector('.bp'), Math.floor(muatTampil), `${Math.floor(muatTampil)}% Memuat`);
    if (muatTampil >= 100 && muatSelesai) { muatSelesai(); muatSelesai = null; }
  };
  if (!muatJam) { isiBar(el.querySelector('.bp'), 0, '0% Memuat'); muatJam = setInterval(lukis, 50); }
}
// jalankan bar sampai 100% sebelum layar loading ditutup
function muatPenuh() {
  return new Promise(ok => { muatSelesai = ok; muat($('#proses .judul').textContent, 100); });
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
  img.src = foto[posisi].jpg || foto[posisi].c.toDataURL('image/jpeg', .92);
  img.style.filter = FILTER[filter];
  el.querySelector('small').textContent = `Foto ${posisi + 1} / ${foto.length}`;
}

/* 2) Foto live ala iPhone: 3 detik (±1,5 dtk sebelum dan sesudah jepret) */
function rekamLive(tundaMs, hasil) {
  if (!window.MediaRecorder) return Promise.resolve(null);
  return new Promise((selesai, gagal) => setTimeout(() => {
    try {
      const v = $('#video'), c = document.createElement('canvas');
      c.width = Math.min(1280, v.videoWidth || 1280); c.height = Math.round(c.width * (v.videoHeight / v.videoWidth || .75) / 2) * 2;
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
      kecil.width = 960; kecil.height = Math.round(960 * c.height / c.width);
      const gk = kecil.getContext('2d');
      hasil.bingkai = [];
      hasil.asli = [];   // tanpa filter, untuk video foto live
      const polos = document.createElement('canvas');
      polos.width = kecil.width; polos.height = kecil.height;
      const gp = polos.getContext('2d');
      gp.translate(polos.width, 0); gp.scale(-1, 1);
      const potret = () => {
        const t = performance.now() - t0;
        if (t > 3000 || t < hasil.bingkai.length * 70) return;
        gk.drawImage(c, 0, 0, kecil.width, kecil.height);
        hasil.bingkai.push(kecil.toDataURL('image/jpeg', .9));
        if (t < 2600) { gp.drawImage(v, 0, 0, polos.width, polos.height); hasil.asli.push(polos.toDataURL('image/jpeg', .92)); }
      };
      lukis();
      const mime = ['video/mp4', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(c.captureStream(24), { mimeType: mime, videoBitsPerSecond: 6000000 });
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
  if (baru) { hasil.foto = baru; baru.live = live; baru.hasilLive = hasil; hasil.efek = filter;
    if (filter !== 'normal' && !modeAdminTanpaTimer) live.then(b => b && versiGif(baru, 'normal')).catch(console.warn);
  }
};

/* Video: foto berganti acak DI DALAM frame, satu video per frame terpilih */
async function buatVideoSemuaFrame() {
  if (!window.MediaRecorder || !foto.length) return [];
  const target = (frameChecklist.length ? frameChecklist : [frameIdx]).slice(0, paketAktif?.qty_cetak || 1);
  const mime = ['video/mp4', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
  const daftar = susunDaftar('video', target);
  const urut = foto.map((_, i) => i);   // sesuai urutan jepretan
  return perDua(daftar, async ({ idx, f, nama, label }) => {
    const bingkai = await muatGambarFrame(idx);
    const slot = totalPose(sesi.frames[idx]);
    const varian = await susunDulu(async () => {
      const ganti = new Map(foto.map(x => [x, saring(x.c, f)])), daftarGambar = [];
      for (let k = 0; k < urut.length; k++) {
        const peta = Array.from({ length: slot }, (_, p) => urut[(k + p) % urut.length]);
        daftarGambar.push(susunFrame(idx, bingkai, peta, ganti));
        await tunggu(0);
      }
      return daftarGambar;
    });
    const c = document.createElement('canvas');
    c.width = varian[0].width; c.height = varian[0].height;
    const g = c.getContext('2d');
    const lukis = lukisBergantian(g, varian);
    return { nama, label, blob: await rekamKanvas(c, lukis, 10000, mime, 5000000) };
  });
}

// filter yang disimpan: original selalu ikut, ditambah semua yang dipilih
const filterSimpan = () => [...new Set(['normal', ...filterDipilih])];
const labelFilter = f => f === 'normal' ? 'original' : f;
// original dapat nomor 1..n, versi filter melanjutkan nomornya (server hanya menerima nama_nomor)
const susunDaftar = (awalan, target) => filterSimpan().flatMap((f, k) => target.map((idx, i) => ({
  idx, f, nama: `${awalan}_${k * target.length + i + 1}`,
  label: `${awalan === 'video' ? 'Video Sesi' : 'GIF Foto Live'} ${i + 1} (${labelFilter(f)})`
})));
const versiGif = (x, f) => (x.versi ||= {})[f] ||= gifVersi(x, f).catch(err => { delete x.versi[f]; throw err; });
// GIF foto live dengan filter tertentu, dibuat dari bingkai asli (tanpa filter)
async function gifVersi(x, f) {
  const asli = x.hasilLive?.asli || [];
  if (!asli.length) return gifDari(x);
  const gerak = await Promise.all(asli.map(muatUrl));
  const c = document.createElement('canvas');
  c.width = 640; c.height = Math.round(640 * x.c.height / x.c.width);
  const g = c.getContext('2d');
  g.filter = FILTER[f];
  const potret = () => c.toDataURL('image/jpeg', .95);
  const bingkai = gerak.map(im => { g.drawImage(im, 0, 0, c.width, c.height); return potret(); });
  for (let t = 0; t <= 400; t += 80) {            // transisi seperti di preview
    const p = t / 400, z = 1.08 - .08 * p;
    g.globalAlpha = p < 1 ? .35 : 1;
    g.drawImage(x.c, c.width * (1 - z) / 2, c.height * (1 - z) / 2, c.width * z, c.height * z);
    bingkai.push(potret());
  }
  g.globalAlpha = 1;
  return buatGifLive(bingkai);
}
function denganFilter(f, aksi) {
  const awal = filter;
  filter = f;
  try { aksi(); } finally { filter = awal; }
}
async function perDua(daftar, kerja) {   // maks. 2 rekaman sekaligus agar tidak kosong
  const hasil = [];
  for (let i = 0; i < daftar.length; i += 2) hasil.push(...await Promise.all(daftar.slice(i, i + 2).map(kerja)));
  return hasil;
}
// penyusunan gambar tidak boleh berjalan bersamaan dengan perekaman (penyebab video macet)
let rekamAktif = 0, antreSusun = Promise.resolve();
function susunDulu(kerja) {
  const p = antreSusun.then(async () => { while (rekamAktif) await tunggu(100); return kerja(); });
  antreSusun = p.catch(() => {});
  return p;
}
// filter diterapkan sekali per foto, bukan di setiap bingkai video
function saring(sumber, f) {
  const c = document.createElement('canvas');
  c.width = sumber.width; c.height = sumber.height;
  const g = c.getContext('2d');
  g.filter = FILTER[f];
  g.drawImage(sumber, 0, 0);
  return c;
}
// gambar satu susunan frame memakai sumber foto pengganti, lalu dikecilkan
function susunFrame(idx, bingkai, peta, ganti) {
  const asal = new Map([...ganti.keys()].map(x => [x, x.c])), penuh = document.createElement('canvas');
  ganti.forEach((gbr, x) => { x.c = gbr; });
  try { denganFilter('normal', () => gambarCanvas(penuh, idx, bingkai, true, peta)); }
  finally { asal.forEach((gbr, x) => { x.c = gbr; }); }
  const sk = Math.min(1, 1280 / penuh.height), v = document.createElement('canvas');
  v.width = Math.round(penuh.width * sk / 2) * 2; v.height = Math.round(penuh.height * sk / 2) * 2;
  v.getContext('2d').drawImage(penuh, 0, 0, v.width, v.height);
  return v;
}
// tiap gambar tampil sama lama dalam 10 detik, berganti dengan pudar halus
function lukisBergantian(g, daftar) {
  const per = 10000 / daftar.length, pudar = Math.min(400, per * .4);
  return t => {
    const i = Math.min(daftar.length - 1, Math.floor(t / per)), u = t - i * per;
    g.globalAlpha = 1;
    g.drawImage(daftar[Math.max(0, u < pudar ? i - 1 : i)], 0, 0, g.canvas.width, g.canvas.height);
    if (i && u < pudar) { g.globalAlpha = u / pudar; g.drawImage(daftar[i], 0, 0, g.canvas.width, g.canvas.height); g.globalAlpha = 1; }
  };
}

// video direkam satu per satu supaya tidak patah-patah
let giliranRekam = Promise.resolve();
function rekamKanvas(...arg) {
  const hasil = giliranRekam.then(() => rekamSatu(...arg));
  giliranRekam = hasil.catch(() => {});
  return hasil;
}
async function rekamSatu(c, lukis, lama, mime, bitrate, ulang = true) {
  let q;
  do { q = antreSusun; await q; } while (q !== antreSusun);
  rekamAktif++;
  const data = [];
  try {
    lukis(0);
    const rec = new MediaRecorder(c.captureStream(24), { mimeType: mime, videoBitsPerSecond: bitrate });
    rec.ondataavailable = e => data.push(e.data);
    const mulai = new Promise(r => { rec.onstart = r; }), selesai = new Promise(r => { rec.onstop = r; });
    rec.start();
    await mulai;   // waktu dihitung setelah perekam benar-benar jalan
    const t0 = performance.now(), timer = setInterval(() => lukis(Math.min(lama - 1, performance.now() - t0)), 42);
    await tunggu(lama);
    rec.stop(); await selesai; clearInterval(timer);
  } finally { rekamAktif--; }
  const blob = new Blob(data, { type: mime });
  return !blob.size && ulang ? rekamKanvas(c, lukis, lama, mime, bitrate, false) : blob;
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
async function buatGifLive(bingkai, lebar = 640) {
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
  document.body.insertAdjacentHTML('beforeend', `<div id="selesai"><section class="proses-kiri" role="status"><p class="judul"></p>${htmlBar()}<ol>${TAHAP.map(t => `<li>${t}</li>`).join('')}</ol></section><section class="hasil-kanan" aria-label="Preview hasil"></section></div>`);
  const el = $('#selesai'), q = x => el.querySelector(x);
  // angka di layar selalu naik sedikit demi sedikit menuju target, tidak melompat
  let tampil = 0, target = 0, batas = 0, penuhOk;
  const sudahPenuh = new Promise(ok => { penuhOk = ok; });
  const jamBar = setInterval(() => {
    const bar = q('.bp');
    if (bar.classList.contains('gagal')) return;
    if (target < batas) target += (batas - target) * .008;   // tetap merayap selama menunggu server
    const akhir = batas === 100;
    tampil = Math.min(target, tampil + Math.max(.1, Math.min(akhir ? 5 : 1.5, (target - tampil) * .15)));
    isiBar(bar, Math.floor(tampil), tampil >= 100 ? '✓ 100% Selesai' : `${Math.floor(tampil)}% Menyimpan`);
    if (tampil >= 100) penuhOk();
  }, 50);
  return {
    penuh: () => sudahPenuh,
    tahap(n, persen) {
      q('.judul').textContent = n === 3 ? 'Foto kamu sudah siap' : `${TAHAP[n]}…`;
      q('.bp').classList.remove('gagal');
      target = Math.max(target, persen);
      batas = [29, 59, 97, 100][n];
      el.querySelectorAll('li').forEach((li, i) => { li.className = i < n || n === 3 ? 'beres' : i === n ? 'kini' : ''; });
    },
    preview(cetakan) {
      cetakan.forEach((c, i) => {
        const im = new Image(); im.src = c.url; im.alt = c.frame; im.style.animationDelay = `${i * .15}s`;
        q('.hasil-kanan').append(im);
      });
    },
    kiri: q('.proses-kiri'),
    tutup: () => { clearInterval(jamBar); el.remove(); }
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
  layarProses.tahap(0, 8);
  try {
    await tunggu(60);   // beri waktu layar tampil sebelum menyusun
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
    await catatAkhir();
    $('#link').removeAttribute('href');
    $('#link').textContent = 'Link sedang disiapkan…';
    $('#statusMedia').textContent = 'Foto sedang diunggah di latar belakang…';
    $('#video').srcObject?.getTracks().forEach(t => t.stop());
    layarProses.preview(cetakan);
    foto.forEach(antreFoto);
    const janjiVideo = buatVideoSemuaFrame().catch(err => { console.warn('Video gagal:', err); return []; });
    const mulaiRekam = performance.now();
    const targetLive = (frameChecklist.length ? frameChecklist : [frameIdx]).slice(0, paketAktif?.qty_cetak || 1);
    const daftarLive = susunDaftar('video_foto_live', targetLive);
    // direkam bersamaan dengan video foto (rekaman kosong otomatis diulang)
    const janjiLive = rekamSemuaLive(daftarLive);
    const pantauUnggah = () => {
      const naik = foto.filter(f => terunggah.has('raw:' + idFoto.get(f))).length;
      layarProses.tahap(1, 30 + 30 * naik / foto.length);
    };
    pantauUnggah();

    const admin = modeAdminTanpaTimer;
    // tampilkan QR lebih dulu, unggahan menyusul
    let qrDulu = false;
    {
      const folderDrive = await Promise.race([buatFolder(), tunggu(6000)]);
      if (folderDrive?.id) {
        qrDulu = true;
        await tampilTautan(linkPratinjau(`https://drive.google.com/drive/folders/${folderDrive.id}`));
        $('#statusMedia').textContent = 'QR sudah bisa di-scan.';
        tahapSimpan(0);
        pratinjauLive([]);
        layarProses.tutup();
        layar(4);
        history.pushState(null, '', location.href);
      }
    }
    let r;
    while (!r) {
      const denyutBar = setInterval(pantauUnggah, 300);
      try {
        await Promise.all(jalur.raw);
        lewatiLive = true;               // antrean GIF yang belum mulai dikirim belakangan
        await Promise.all(jalur.live);   // hanya menunggu yang sedang terkirim
        clearInterval(denyutBar);
        layarProses.tahap(2, 60);
        const rawIds = foto.map(f => idFoto.get(f));
        const rawFoto = foto.filter(f => !terunggah.has('raw:' + idFoto.get(f))).map(f => ({ id: idFoto.get(f), url: f.jpg || f.c.toDataURL('image/jpeg', .92) }));
        tahapSimpan(1);
                r = await api('simpan', {
          kode, paket: paketAktif?.nama_paket, qty_cetak: paketAktif?.qty_cetak,
          frames_terpilih: [...cetakan, ...stripAsli].map(c => c.frame), filter: filterDipilih.join(', '),
          versi_cetak: cetakan.map(c => `${c.nama}: ${c.versi}`).join(' | '),   // dibaca kasir/admin
          jumlah_cetak: cetakan.length,   // gambar pertama sebanyak ini = yang dicetak
          retake: Math.max(0, foto.length - totalPose()), frame: sesi.frames[frameChecklist[0] ?? frameIdx].nama,
          cetakan: [...cetakan, ...stripAsli].map(c => c.url), raw: rawFoto, raw_ids: rawIds
        });
      } catch (err) {
        clearInterval(denyutBar);
        const status = document.createElement('p'); status.textContent = `Gagal menyimpan: ${err.message}`;
        const ulang = document.createElement('button');
        ulang.type = 'button'; ulang.className = 'ay-btn-primary'; ulang.textContent = 'Kirim lagi';
        if (qrDulu) {   // layar proses sudah ditutup: tampilkan pesan di bawah layar
          const kotak = document.createElement('div');
          kotak.style.cssText = 'position:fixed;left:8px;right:8px;bottom:48px;z-index:99998;padding:8px;background:#fff;color:#111;text-align:center;border:2px solid #b91c1c;border-radius:8px';
          kotak.append(status, ulang);
          document.body.append(kotak);
        } else layarProses.kiri.append(status, ulang);
        layarProses.kiri.querySelector('.bp').classList.add('gagal');
        await new Promise(ok => {          // kirim lagi otomatis saat internet ada
          const lanjut = () => { clearInterval(cek); removeEventListener('online', lanjut); ok(); };
          const cek = setInterval(() => navigator.onLine && lanjut(), 15000);
          addEventListener('online', lanjut);
          ulang.onclick = lanjut;
        });
        const kotak = qrDulu && status.parentElement; status.remove(); ulang.remove(); if (kotak) kotak.remove();
        foto.forEach(antreFoto);
      }
    }
    fase = 'selesai';
    clearInterval(jamDenyut);
    localStorage.removeItem(KUNCI_SESI);
    // foto di perangkat BELUM dihapus: video masih harus disimpan
    await catatAkhir({ link: r.link, cetakan, stripAsli });
    const linkHasil = linkPratinjau(r.link);
    await tampilTautan(linkHasil);
    if (!qrDulu) {
      layarProses.tahap(3, 100);
      await layarProses.penuh();
      if (!admin) await tunggu(200);
      layarProses.tutup();
      layar(4);
      history.pushState(null, '', location.href);
    }
    folderSimpan = String(r?.link || '').match(/folders\/([\w-]+)/)?.[1] || '';
    tahapSimpan(2);
    await simpanSemuaMedia({ admin, janjiVideo, janjiLive, daftarLive, mulaiRekam });
  } finally {
    layarProses.tutup();
    window.onbeforeunload = localStorage.getItem(KUNCI_AKHIR) && fase === 'selesai' ? tahanHalaman : null;
    if (sesiBaru) sesiBaru.disabled = false;
    sibuk = false;
  }
}
$('#lanjut').onclick = () => simpan(true);

async function tampilTautan(linkHasil) {
  $('#link').href = linkHasil;
  $('#link').textContent = 'Buka hasil foto';
  $('#statusMedia').textContent = 'Video sedang disiapkan, mohon tunggu…';
  await renderQR(linkHasil);
}

// rekam video foto live (maks. 2 sekaligus)
const rekamSemuaLive = daftarLive => perDua(daftarLive, async ({ idx, f, nama, label }) => {
  try { return { nama, label, blob: await buatVideoLive(idx, f) }; }
  catch (err) { console.warn('Video foto live gagal:', err); return { nama, err }; }
});

/* Kirim video, GIF, dan foto ke Drive. File yang sudah terkirim tidak dikirim ulang */
async function simpanSemuaMedia({ admin, janjiVideo, janjiLive, daftarLive, mulaiRekam }) {
  const media = [], gagal = [];
  const segarkan = () => tampilPratinjau(media);
  pratinjauLive(media);
  let total = daftarLive.length * 2, beres = 0;
  const bar = barProses(() => 35 * Math.min(1, (performance.now() - mulaiRekam) / (8000 * Math.ceil(daftarLive.length / 2 || 1))) + 64 * beres / (total || 1));
  const kirim = async (nama, blob, label) => {
    try {
      if (!blob?.size) throw new Error('rekaman kosong');
      media.push({ nama, blob, label });
      segarkan();
      if (await ambil('up:media:' + nama).catch(() => false)) return;
      const data = await keBase64(blob);
      const unggah = n => api('simpanMedia', { kode, nama: n, folder: 'hasil_video_foto', mime: blob.type, data });
      try { await unggah(nama); }
      catch (err) {
        // server menolak GIF bernama video_*: kirim ulang sebagai foto live (nomor 51 dst. agar tidak menimpa)
        const no = nama.match(/^video_foto_live_(\d+)$/)?.[1];
        if (!no || blob.type !== 'image/gif' || !/tidak valid/i.test(err.message)) throw err;
        await unggah(`live_${50 + Number(no)}`);
      }
      await taruh('up:media:' + nama, true).catch(() => {});
    } catch (err) { gagal.push(`${nama}: ${err.message}`); }
    finally { beres++; }
  };
  // Foto satuan: ORIGINAL saja (filter hanya ada di hasil frame).
  // Dikirim paling dulu, tanpa menunggu video dan tanpa dikompres ulang.
  // foto asli TIDAK diunggah ulang: file raw_ di Drive sudah cukup
  const tugas = [];
  // video di balik layar, dipercepat jadi 10 detik
  total++;
  const janjiCepat = janjiVideo.then(buatVideoCepat)
    .then(blob => blob ? kirim('video_99', blob, 'Video sesi') : void beres++)
    .catch(err => { gagal.push(`video_99: ${err.message}`); beres++; });
  // video frame & video foto live: masing-masing dikirim begitu kelompoknya selesai
  await Promise.all([
    janjiVideo.then(video => { tugas.push(...video.map(v => kirim(v.nama, v.blob, v.label))); }),
    janjiLive.then(live => {
      tugas.push(...live.map(v => v.blob ? kirim(v.nama, v.blob, v.label)
        : v.err && gagal.push(`${v.nama}: ${v.err.message}`)));
    }),
    janjiCepat
  ]);
  // foto live: yang sudah terunggah saat sesi dipakai ulang, sisanya saja yang dikirim
  for (const [i, f] of foto.entries()) {
    try {
      if (!(await f.live)) continue;
      const nama = `live_${i + 1}`, label = `Live Foto ${i + 1} (original)`;
      const gif = await versiGif(f, 'normal');
      const id = idFoto.get(f);
      if ((terunggah.has('live:' + id) || await ambil('up:live:' + id).catch(() => false))) {
        media.push({ nama, label, blob: gif });
        continue;
      }
      total++;
      tugas.push(kirim(nama, gif, label));
    } catch (err) { gagal.push(`GIF ${i + 1}: ${err.message}`); }
  }
  await Promise.all(tugas);
  liveLokal.clear();
  // urutan galeri tetap: video sesi, video foto live, lalu GIF
  const urutan = n => n.startsWith('video_foto_live') ? 1 : n.startsWith('video') ? 0 : 2;
  media.sort((a, b) => urutan(a.nama) - urutan(b.nama) || a.nama.localeCompare(b.nama, undefined, { numeric: true }));
  tampilMedia(media);
  $('#statusMedia').textContent = gagal.length ? `Gagal ke Drive → ${gagal.join(' | ')}. Muat ulang halaman untuk mencoba lagi.` : 'Semua file sudah tersimpan.';
  // catatan baru dihapus saat "Sesi Baru", agar reload tetap di halaman QR
  if (!gagal.length) await taruh('media', media).catch(err => console.warn('Galeri tidak tercadang:', err));
  bar.selesai(!gagal.length);
  if (gagal.length) tahapSimpan(-1, `${gagal.length} file belum terunggah.`);
  else verifikasiSimpan();
  // file yang gagal dicoba lagi begitu internet kembali
  if (gagal.length) addEventListener('online', () => { window.onbeforeunload = null; location.reload(); }, { once: true });
}

/* Tahan pelanggan di halaman QR sampai menekan "Sesi Baru" */
const tahanHalaman = e => { e.preventDefault(); e.returnValue = ''; };
addEventListener('popstate', () => {            // tombol kembali browser
  if (localStorage.getItem(KUNCI_AKHIR)) history.pushState(null, '', location.href);
});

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
;

/* ==================== 3. sesi.js ==================== */
// Siklus sesi: siap → memulai → berjalan ⇄ jeda → menyimpan → selesai
// Dimuat SETELAH javascript.js
const KUNCI_SESI = 'ay_cam_sesi';
const KUNCI_AKHIR = 'ay_cam_akhir';   // ada selama hasil belum tersimpan semua
let fase = 'siap', dijeda = false, jamDenyut = null, sedangDenyut = false, infoSebelumJeda = '';
let jedaAwal = Promise.resolve(), sidikState = '';
const idFoto = new WeakMap(), liveTersimpan = new WeakSet();

const bacaSesi = () => { try { return JSON.parse(localStorage.getItem(KUNCI_SESI)); } catch { return null; } };
const simpanSisa = () => {
  if (fase === 'berjalan' || fase === 'jeda') localStorage.setItem(KUNCI_SESI, JSON.stringify({ kode, sisa: modeAdminTanpaTimer ? null : sisa }));
};

// ---------- IndexedDB: foto terlalu besar untuk localStorage ----------
const bukaDb = new Promise((ok, gagal) => {
  const r = indexedDB.open('ay_cam', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => gagal(r.error);
});
bukaDb.catch(err => console.warn('Penyimpanan foto tidak tersedia:', err));
async function idb(mode, aksi) {
  const db = await bukaDb;
  return new Promise((ok, gagal) => {
    const tx = db.transaction('kv', mode), r = aksi(tx.objectStore('kv'));
    tx.oncomplete = () => ok(r.result);
    tx.onerror = tx.onabort = () => gagal(tx.error);
  });
}
const taruh = (k, v) => idb('readwrite', s => s.put(v, k));
const ambil = k => idb('readonly', s => s.get(k));

// ---------- unggah bertahap: satu per satu di latar belakang ----------
// dua jalur: foto asli tidak perlu antre di belakang pembuatan GIF
// tiap jenis punya 2 jalur paralel
const jalur = { raw: [Promise.resolve(), Promise.resolve()], live: [Promise.resolve(), Promise.resolve()] };
const giliran = { raw: 0, live: 0 };
const semuaJalur = () => Promise.all(Object.values(jalur).flat());

// folder Drive dibuat sekali, secepatnya; unggahan menunggu folder ini agar tidak ganda
let folderSiap = null;
function buatFolder() {
  folderSiap ||= api('siapkanFolder', { kode }).catch(err => { folderSiap = null; console.warn('Folder dibuat nanti:', err.message); });
  return folderSiap;
}
const gifDari = f => f.gifJanji ||= buatGifLive(f.hasilLive.bingkai).then(g => (f.gif = g)).catch(err => { f.gifJanji = null; throw err; });
const diantre = new Set(), terunggah = new Set();
let lewatiLive = false;   // true saat menyimpan: GIF dikirim setelah QR tampil

function antre(kunci, kirim) {
  if (diantre.has(kunci)) return;
  diantre.add(kunci);
  const j = kunci.split(':')[0], n = giliran[j]++ % 2;
  jalur[j][n] = jalur[j][n].then(async () => {
    await buatFolder();
    if (!(await ambil('up:' + kunci).catch(() => false))) {
      if (await kirim() === false) return;
      await taruh('up:' + kunci, true).catch(() => {});
    }
    terunggah.add(kunci);
  }).catch(err => {
    console.warn('Unggah tertunda, dicoba lagi:', err.message);
    setTimeout(() => diantre.delete(kunci), 5000);
  });
}

function antreFoto(f) {
  const id = idFoto.get(f), k = kode;
  antre('raw:' + id, async () => {
    if (!foto.includes(f)) return false; // sudah di-retake / dihapus
    await api('unggah', { kode: k, jenis: 'raw', id, mime: 'image/jpeg', data: (f.jpg || f.c.toDataURL('image/jpeg', .92)).split(',')[1] });
  });
  // semua foto live langsung dikirim
  if (f.live) antre('live:' + id, async () => {
    if (lewatiLive || !foto.includes(f) || !(await f.live)) return false;
    await unggahLive(f, id, k);
  });
}

async function unggahLive(f, id, k) {
  const gif = await versiGif(f, 'normal');   // Live Foto disimpan original saja
  await api('unggah', { kode: k, jenis: 'live', id, mime: gif.type.split(';')[0], data: await keBase64(gif) });
}

// Tunggu antrean selesai, lalu coba sekali lagi yang gagal
async function tuntaskanUnggahan() {
  await semuaJalur();
  for (const k of diantre) if (!terunggah.has(k)) diantre.delete(k);
  foto.forEach(antreFoto);
  await semuaJalur();
}

function simpanSnapshot() {
  if (fase !== 'berjalan' && fase !== 'jeda') return;
  const gagal = err => console.warn('Gagal menyimpan cadangan foto:', err);
  foto.forEach(f => {
    if (!idFoto.has(f)) {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      idFoto.set(f, id);
      taruh('foto:' + id, { img: f.jpg || f.c.toDataURL('image/jpeg', .92), thumb: f.thumb }).catch(gagal);
    }
    if (f.live && !liveTersimpan.has(f)) {
      liveTersimpan.add(f);
      f.live.then(blob => blob && taruh('live:' + idFoto.get(f), { blob, bingkai: f.hasilLive.bingkai, asli: f.hasilLive.asli, efek: f.hasilLive.efek })).catch(gagal);
    }
  });
  foto.forEach(antreFoto);
  const state = { kode, ids: foto.map(f => idFoto.get(f)), atur: foto.map(f => ({ z: f.z, x: f.x, y: f.y })),
    slotMap, frameIdx, frameChecklist, filter, filterDipilih, versiCetak, potongFrame, intensitas, textBoxesByFrame, aktifTextIdByFrame, per: ringkasAtur() };
  const sidik = JSON.stringify(state);
  if (sidik !== sidikState) { sidikState = sidik; taruh('state', JSON.parse(sidik)).catch(err => { sidikState = ''; gagal(err); }); }
}

// Dipanggil mulai() setelah bingkai siap
async function pulihkanFoto() {
  const s = await ambil('state').catch(() => null);
  if (!s || s.kode !== kode) return;
  const hasil = [], posisiLama = new Map();
  for (let i = 0; i < s.ids.length; i++) {
    const rec = await ambil('foto:' + s.ids[i]);
    if (!rec) continue;
    const im = new Image(); im.src = rec.img; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    c.getContext('2d').drawImage(im, 0, 0);
    const f = { c, jpg: rec.img, thumb: rec.thumb, ...s.atur[i] };
    idFoto.set(f, s.ids[i]);
    const live = await ambil('live:' + s.ids[i]);
    if (live) { f.live = Promise.resolve(live.blob); f.hasilLive = { bingkai: live.bingkai, asli: live.asli, efek: live.efek, foto: f }; liveTersimpan.add(f); }
    posisiLama.set(i, hasil.push(f) - 1);
  }
  foto = hasil;
  textBoxesByFrame = s.textBoxesByFrame; aktifTextIdByFrame = s.aktifTextIdByFrame;
  versiCetak = s.versiCetak || {};
  potongFrame = s.potongFrame || {};
  aturIntensitas(s.intensitas ?? 100);
  if (s.filterDipilih?.length) {
    filter = s.filter; filterDipilih = [filter];
    $('#video').style.filter = FILTER[filter];
    document.querySelectorAll('.fl button').forEach(b => b.classList.toggle('on', filterDipilih.includes(b.textContent.trim())));
  }
  if (sesi.frames[s.frameIdx]) await pakai(s.frameIdx);
  frameChecklist = s.frameChecklist.filter(i => sesi.frames[i]);
  slotMap = s.slotMap.map(i => posisiLama.get(i) ?? -1);
  $('#lanjut').disabled = !foto.length;
  foto.forEach((f, i) => Object.assign(f, s.atur[i]));
  muatAtur(s.per);
  renderDaftarFrame();
  pilihSlot(0);
}

// catatan untuk melanjutkan penyimpanan setelah halaman dimuat ulang
async function catatAkhir(hasil) {
  try {
    const salinan = { ...sesi, frames: sesi.frames.map(({ p, ...f }) => f) };
    await taruh('akhir', JSON.parse(JSON.stringify({ kode, sesi: salinan, paketAktif, admin: modeAdminTanpaTimer, filterDipilih, hasil })));
    localStorage.setItem(KUNCI_AKHIR, kode);
  } catch (err) { console.warn('Gagal mencatat status simpan:', err); }
}

async function bersihkanSesi() {
  clearInterval(jamDenyut);
  localStorage.removeItem(KUNCI_SESI);
  localStorage.removeItem(KUNCI_AKHIR);
  sidikState = '';
  diantre.clear();   // 'terunggah' dipertahankan untuk kiriman yang masih jalan
  await idb('readwrite', s => s.clear()).catch(console.warn);
}

// unduh semua frame ke HP di latar belakang, satu per satu
async function siapkanSemuaFrame() {
  navigator.storage?.persist?.().catch(() => {});
  const antrean = [...(sesi?.frames || [])];
  const kerja = async () => {        // 3 frame diunduh bersamaan
    for (let f; (f = antrean.shift());) await ambilGambar(f).catch(err => console.warn('Frame belum tersimpan:', err.message));
  };
  await Promise.all([kerja(), kerja(), kerja()]);
}

function mulaiSinkron() {
  siapkanSemuaFrame();
  fase = 'berjalan';
  dijeda = false;
  simpanSisa();
  clearInterval(jamDenyut);
  buatFolder();   // tanpa await
  if (modeAdminTanpaTimer) return;
  jamDenyut = setInterval(denyut, 10000);
  denyut();
}

// Kirim sisa waktu ke antrean, sekaligus membaca perintah kasir
async function denyut() {
  if (sedangDenyut || modeAdminTanpaTimer || (fase !== 'berjalan' && fase !== 'jeda')) return;
  sedangDenyut = true;
  try {
    const { status } = await api('waktu', { kode, sisa });
    if (fase !== 'berjalan' && fase !== 'jeda') return;
    if (status === 'paused' && !dijeda) {
      dijeda = true; fase = 'jeda';
      clearInterval(jam);
      infoSebelumJeda = $('#paketInfo').textContent;
      $('#paketInfo').textContent = 'Sesi dijeda kasir';
      $('#shot').disabled = $('#lanjut').disabled = true;
    } else if (status === 'aktif' && dijeda) {
      dijeda = false; fase = 'berjalan';
      $('#paketInfo').textContent = infoSebelumJeda;
      $('#shot').disabled = false;
      $('#lanjut').disabled = !foto.length;
      tik(); jam = setInterval(tik, 1000);
    } else if (['expired', 'batal', 'dihapus'].includes(status)) {
      fase = 'selesai';
      clearInterval(jam);
      await bersihkanSesi();
      await alert('Sesi dihentikan oleh kasir.');
      location.reload();
    }
  } catch (err) {
    console.warn('Sinkron waktu gagal:', err.message);
  } finally {
    sedangDenyut = false;
  }
}

setInterval(simpanSnapshot, 1000);
window.addEventListener('pagehide', () => { simpanSisa(); simpanSnapshot(); });

// ---------- halaman dimuat ulang di tengah sesi → jeda, tunggu "Lanjutkan sesi" ----------
(() => {
  const lama = bacaSesi();
  if (!lama || localStorage.getItem(KUNCI_AKHIR)) return;
  const label = document.querySelector('#s1 .cta-btn span');
  const awal = label.textContent;
  $('#kode').value = lama.kode;
  const s = lama.sisa;
  label.textContent = 'Lanjutkan sesi' + (s === null ? '' : ` (${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')})`);
  if (s === null) return; // mode admin tidak tercatat di antrean
  jedaAwal = api('jeda', { kode: lama.kode, sisa: s }).then(async r => {
    if (['aktif', 'paused', 'menunggu'].includes(r.status)) return;
    await bersihkanSesi();
    $('#kode').value = ''; label.textContent = awal;
    alert(r.link ? `Sesi ini sudah tersimpan: ${r.link}` : 'Sesi sebelumnya sudah ditutup.');
  }).catch(err => console.warn('Status jeda belum terkirim:', err.message));
})();
;

/* ==================== 4. skrip dari index.html ==================== */
  /* Helper UI tambahan tanpa mengubah logika inti javascript.js */
  (function initAyStudioUI(){
    const slotModal = document.getElementById('slotPhotoModal');
    let modalCollageMode = false;
    let inspectedSlotIdx = 0;

    const camTime = document.getElementById('camTime');
    setInterval(() => {
      camTime.textContent = document.getElementById('waktu').textContent;
      camTime.classList.toggle('warn', document.getElementById('timerBox').classList.contains('warn'));
    }, 250);

    window.toggleFullscreenTimer = async function(){
      const on = document.body.classList.toggle('cam-full');
      document.getElementById('iconExpand').toggleAttribute('hidden', on);
      document.getElementById('iconCompress').toggleAttribute('hidden', !on);
      try{
        if(on) await document.documentElement.requestFullscreen();
        else if(document.fullscreenElement && !window.layarPenuhWeb) await document.exitFullscreen();
      }catch(_e){}
    };

    /* mode full: Spasi untuk jepret, Esc untuk kecilkan */
    document.addEventListener('keydown', (e) => {
      if(!document.body.classList.contains('cam-full')) return;
      if(e.code === 'Space' && !document.querySelector('dialog[open]')){ e.preventDefault(); if(!e.repeat) jepret(); }
      if(e.key === 'Escape') window.toggleFullscreenTimer();
    });

    document.addEventListener('fullscreenchange', () => {
      if(!document.fullscreenElement && document.body.classList.contains('cam-full')) window.toggleFullscreenTimer();
    });

    window.filterFrameKategori = function(cat, btn){
      document.querySelectorAll('#frameCats .cat-pill').forEach(el => el.classList.remove('on'));
      if(btn) btn.classList.add('on');
      document.querySelectorAll('#frameList .frame-card').forEach(card => {
        const label = (card.textContent || '').toLowerCase();
        let match = cat === 'all';
        if(cat === 'strip') match = label.includes('strip') || label.includes('1') || label.includes('2');
        if(cat === 'cute') match = label.includes('cute') || label.includes('pastel');
        if(cat === 'event') match = label.includes('event') || label.includes('wedding');
        if(cat === 'birthday') match = label.includes('birth') || label.includes('ultah');
        if(cat === 'retro') match = label.includes('retro') || label.includes('vintage');
        card.style.display = match ? '' : 'none';
      });
    };

    function getSlotImageData(slotIndex){
      return window.fotoUrlSlot(slotIndex);
    }

    function renderSlotModalContent(){
      const imgEl = document.getElementById('slotModalImg');
      const colCanvas = document.getElementById('slotModalCollageCanvas');
      const emptyEl = document.getElementById('slotModalEmpty');
      const titleEl = document.getElementById('slotModalTitle');
      const subEl = document.getElementById('slotModalSub');
      const btnCol = document.getElementById('btnModalCollage');

      titleEl.textContent = modalCollageMode
        ? 'Kolase Frame Aktif'
        : `Lihat Foto — Slot ${inspectedSlotIdx + 1}`;
      subEl.textContent = modalCollageMode ? 'Mode Kolase' : 'Mode Foto Slot';
      if(btnCol) btnCol.classList.toggle('is-active', modalCollageMode);

      if(modalCollageMode){
        imgEl.hidden = true;
        emptyEl.hidden = true;
        colCanvas.hidden = false;
        gambarCanvas(colCanvas);
        return;
      }

      colCanvas.hidden = true;
      const dataUrl = getSlotImageData(inspectedSlotIdx);

      if(!dataUrl){
        imgEl.removeAttribute('src');
        imgEl.hidden = true;
        emptyEl.hidden = false;
        return;
      }

      emptyEl.hidden = true;
      imgEl.hidden = false;
      imgEl.style.filter = FILTER[filter] || 'none';
      imgEl.onload = () => {
        emptyEl.hidden = imgEl.naturalWidth > 0;
        imgEl.hidden = imgEl.naturalWidth === 0;
      };
      imgEl.onerror = () => {
        imgEl.hidden = true;
        emptyEl.hidden = false;
      };
      imgEl.src = dataUrl;
      if(imgEl.complete && imgEl.naturalWidth > 0){
        emptyEl.hidden = true;
        imgEl.hidden = false;
      }
    }

    window.bukaSlotPhotoModal = function(slotIndex, forceCollage){
      inspectedSlotIdx = Math.max(0, Number(slotIndex) || 0);
      modalCollageMode = forceCollage !== false;
      if(typeof window.pilihSlot === 'function') window.pilihSlot(inspectedSlotIdx);
      slotModal.hidden = false;
      renderSlotModalContent();
    };

    window.tutupSlotPhotoModal = function(){
      slotModal.hidden = true;
    };

    window.toggleModalKolase = function(){
      modalCollageMode = !modalCollageMode;
      renderSlotModalContent();
    };

    window.retakeDariModalSlot = function(){
      if(!slotModal.hidden) window.pilihSlot(inspectedSlotIdx);
      else inspectedSlotIdx = pilihSlotIdx;
      tutupSlotPhotoModal();
      if(typeof window.tutupPopupPreview === 'function') window.tutupPopupPreview();
      if(typeof window.retakeFotoTerpilih === 'function'){
        window.retakeFotoTerpilih();
      }else if(typeof window.jepret === 'function'){
        window.jepret();
      }
    };

    /* Preview thumbnail mini di tiap tombol filter kamera */
    const flBar = document.querySelector('#s2 .filter-bar.fl');
    const vid = document.getElementById('video');
    if(flBar && vid){
      const syncThumbs = () => {
        // jangan membebani perangkat bila daftar filter tidak terlihat atau sedang memotret
        if(vid.readyState < 2 || sibuk || document.getElementById('s2').hidden ||
           document.querySelector('#s2 .stage-box')?.classList.contains('tanpa-filter')) return;
        flBar.querySelectorAll('button').forEach((btn) => {
          let c = btn.querySelector('canvas.flt-thumb');
          if(!c){
            c = document.createElement('canvas');
            c.className = 'flt-thumb';
            c.width = 76;
            c.height = 46;
            
            btn.prepend(c);
          }
          const ctx = c.getContext('2d');
          const f = FILTER[btn.textContent.trim()] || 'none';
          ctx.save();
          ctx.filter = f === 'none' ? 'none' : f;
          ctx.translate(c.width, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(vid, 0, 0, c.width, c.height);
          ctx.restore();
        });
      };
      setInterval(syncThumbs, 450);
    }
  })();
;

/* ==================== 5. fitur.js ==================== */
// Posisi slot per bingkai, daftar + pencarian bingkai, mode waktu habis. Dimuat SETELAH sesi.js
let petaFrame = {}, geserFrame = {};
const netral = { z: 1, x: 0, y: 0 };
const posisiDari = f => ({ z: f.z, x: f.x, y: f.y });
const keIndeks = peta => peta.map(f => f ? foto.indexOf(f) : -1);
const petaAwal = i => Array.from({ length: totalPose(sesi.frames[i]) }, (_, p) => p < foto.length ? p : -1);

// dipanggil pakai() tepat sebelum berpindah bingkai
function gantiAtur(baru) {
  if (!frame || baru === frameIdx) return;
  petaFrame[frameIdx] = slotMap.map(k => foto[k] || null);
  geserFrame[frameIdx] = new Map(foto.map(f => [f, posisiDari(f)]));
  slotMap = petaFrame[baru] ? keIndeks(petaFrame[baru]) : petaAwal(baru);
  foto.forEach(f => Object.assign(f, geserFrame[baru]?.get(f) || netral));
}

// bingkai yang tidak aktif digambar dengan susunannya sendiri
const gambarDasar = gambarCanvas;
gambarCanvas = (canvas, idx = frameIdx, im = img, cetak = false, petaPaksa) => {
  if (idx === frameIdx && !petaPaksa) return gambarDasar(canvas, idx, im, cetak);
  const peta = slotMap, posisi = foto.map(posisiDari);
  slotMap = petaPaksa || (petaFrame[idx] ? keIndeks(petaFrame[idx]) : petaAwal(idx));
  if (idx !== frameIdx) foto.forEach(f => Object.assign(f, geserFrame[idx]?.get(f) || netral));
  try { gambarDasar(canvas, idx, im, cetak); }
  finally { slotMap = peta; foto.forEach((f, i) => Object.assign(f, posisi[i])); }
};

// foto baru / retake ikut masuk ke susunan bingkai lain
const jepretDasar = jepret;
jepret = async () => {
  const lama = foto.slice();
  await jepretDasar();
  foto.forEach((f, i) => {
    if (lama.includes(f)) return;
    Object.values(petaFrame).forEach(p => {
      const k = lama[i] ? p.indexOf(lama[i]) : p.indexOf(null);
      if (k >= 0) p[k] = f;
    });
  });
};

const ringkasAtur = () => ({
  peta: Object.fromEntries(Object.entries(petaFrame).map(([i, p]) => [i, keIndeks(p)])),
  geser: Object.fromEntries(Object.entries(geserFrame).map(([i, m]) => [i, foto.map(f => m.get(f) || netral)]))
});
function muatAtur(s) {
  const obj = (o, ubah) => Object.fromEntries(Object.entries(o || {}).map(([i, v]) => [i, ubah(v)]));
  petaFrame = obj(s?.peta, p => p.map(k => foto[k] || null));
  geserFrame = obj(s?.geser, g => new Map(foto.map((f, k) => [f, g[k] || netral])));
}

/* ---------- daftar bingkai & pencarian ---------- */
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgFrame"><header><h3>Cari frame</h3><small></small></header>
  <input type="search" placeholder="Ketik nama frame…" aria-label="Cari nama frame"><div class="kartu-grid"></div>
  <button type="button" class="tutup">Selesai memilih</button></dialog>`);
const dlgFrame = $('#dlgFrame'), inputCari = dlgFrame.querySelector('input');
inputCari.oninput = () => isiCari();
dlgFrame.querySelector('.tutup').onclick = () => dlgFrame.close();

const kartuFrame = (f, i) => `<div class="frame-card ${i === frameIdx ? 'on' : ''} ${frameChecklist.includes(i) ? 'checked' : ''}" onclick="pilihFrame(${i})">
  <input type="checkbox" class="frame-check" aria-label="Cetak ${aman(f.nama)}" ${frameChecklist.includes(i) ? 'checked' : ''} onclick="event.stopPropagation();toggleCeklisFrame(${i},this.checked)">
  ${f.gambar ? `<img src="${aman(f.gambar)}" alt="">` : '<i class="muat"></i>'}
  <span><b>${aman(f.nama)}</b><small>${totalPose(f)} pose</small></span></div>`;

function isiCari() {
  const q = inputCari.value.trim().toLowerCase(), wadah = dlgFrame.querySelector('.kartu-grid'), y = wadah.scrollTop;
  wadah.innerHTML = (sesi?.frames || []).map((f, i) => String(f.nama).toLowerCase().includes(q) ? kartuFrame(f, i) : '').join('') || '<p>Frame tidak ditemukan.</p>';
  wadah.scrollTop = y;
  dlgFrame.querySelector('small').textContent = `Dipilih ${frameChecklist.length}/${paketAktif?.qty_cetak || 1}`;
}
function bukaCariFrame() { inputCari.value = ''; isiCari(); dlgFrame.showModal(); }
async function pilihFrame(i) { await pakai(i); renderDaftarFrame(); }

renderDaftarFrame = () => {
  const frames = sesi?.frames || [], maks = paketAktif?.qty_cetak || 1;
  const grup = [...new Set(frames.map(grupDari))], list = $('#frameList'), y = list.scrollTop, x = $('#frameCats').scrollLeft;
  $('#frameCheckInfo').textContent = `Dipilih ${frameChecklist.length}/${maks}`;
  $('#frameCats').innerHTML = ['semua', ...grup].map((g, i) => `<button type="button" class="cat-pill ${g === grupAktif ? 'on' : ''}" onclick="setGrup(${i - 1})">${aman(g)} (${g === 'semua' ? frames.length : frames.filter(f => grupDari(f) === g).length})</button>`).join('');
  list.classList.toggle('single', maks === 1);
  list.innerHTML = frames.map((f, i) => grupAktif === 'semua' || grupDari(f) === grupAktif ? kartuFrame(f, i) : '').join('');
  list.scrollTop = y; $('#frameCats').scrollLeft = x;
  if (dlgFrame.open) isiCari();
};
$('#frameCats').addEventListener('wheel', e => { e.preventDefault(); e.currentTarget.scrollLeft += e.deltaY || e.deltaX; }, { passive: false });

/* ---------- waktu habis: hanya atur bingkai & slot ---------- */
const habis = () => !modeAdminTanpaTimer && fase === 'berjalan' && sisa <= 0;
const retakeDasar = retakeFotoTerpilih, hapusDasar = hapusFotoTerpilih;
retakeFotoTerpilih = (...a) => habis() ? undefined : retakeDasar(...a);
hapusFotoTerpilih = (...a) => habis() ? undefined : hapusDasar(...a);
setInterval(() => $('#s2').classList.toggle('habis', habis()), 500);

/* ---------- pilih frame cetak: saat Selesai atau waktu habis ---------- */
document.head.insertAdjacentHTML('beforeend', '<style>#dlgCetak.konfirmasi .kartu-grid input{display:none}#dlgCetak.konfirmasi .kartu-grid>*{pointer-events:none}</style>');
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgCetak" class="dlg-frame"><header><h3>Lanjut cetak frame ini?</h3><small></small></header>
  <div class="kartu-grid"></div><footer><button type="button" data-a="kembali">Kembali</button><button type="button" data-a="atur">Ubah Frame</button>
  <button type="button" data-a="utama"></button></footer></dialog>`);
const dlgCetak = $('#dlgCetak'), tb = a => dlgCetak.querySelector(`[data-a="${a}"]`);
let tersimpan = '', modePilih = false, bukaLagi = false, sudahDitawarkan = false;
const butuh = () => Math.min(paketAktif?.qty_cetak || 1, sesi.frames.length);
const ikon = d => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="${d}"/></svg>`;

function isiPilihCetak() {
  const wadah = dlgCetak.querySelector('.kartu-grid'), y = wadah.scrollTop, n = frameChecklist.length;
  // hanya frame terpilih; semua ditampilkan hanya bila waktu habis dan belum ada pilihan
  dlgCetak.classList.toggle('konfirmasi', !modePilih);
  wadah.innerHTML = sesi.frames.map((f, i) => !modePilih && !frameChecklist.includes(i) ? ''
    : kartuFrame(f, i).replace(/onclick="pilihFrame\(\d+\)"/, modePilih ? `onclick="tandaiCetak(${i})"` : '')).join('');
  wadah.scrollTop = y;
  dlgCetak.querySelector('small').textContent = `Dipilih ${n} (maks. ${butuh()})`;
  tb('utama').disabled = n < 1 || n > butuh();
  tb('utama').textContent = 'Ya, Lanjut';
  tb('kembali').hidden = habis();
}
async function tandaiCetak(i) { toggleCeklisFrame(i, !frameChecklist.includes(i)); await pakai(i); renderDaftarFrame(); }
function bukaPilihCetak() {
  if (sibuk || dijeda || fase !== 'berjalan' || !foto.length) return;
  if (!dlgCetak.open) modePilih = habis() && !frameChecklist.length;
  isiPilihCetak();
  if (!dlgCetak.open) dlgCetak.showModal();
}
dlgCetak.addEventListener('cancel', e => { if (habis()) e.preventDefault(); });
tb('kembali').onclick = () => dlgCetak.close();
tb('utama').onclick = () => { dlgCetak.close(); bukaHasil(); };
tb('atur').onclick = () => { dlgCetak.close(); lanjutSetelahPilih = true; bukaCariFrame(); };

/* ---------- preview hasil: carousel frame terpilih, edit, upload ---------- */
const ikonHasil = d => `<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const IK = {
  gunting: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12',
  pena: 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3',
  palet: 'M12 3a9 9 0 1 0 0 18c3 0 0-4 3-4h3c2 0 3-1 3-3 0-6-4-11-9-11zM7.5 11h.01M10 7.5h.01M15 7.5h.01',
  kembali: 'M19 12H5M11 6l-6 6 6 6',
  unggah: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4'
};
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgHasil" aria-label="Preview hasil frame">
  <header><h3 tabindex="-1" autofocus></h3><span class="lencana"></span>
    <button type="button" data-a="kembali">${ikonHasil(IK.kembali)}Kembali</button><button type="button" class="bulat" data-a="bantuan" aria-label="Bantuan">?</button></header>
  <div class="isi">
    <section class="pratinjau">
      <p class="judul-pratinjau"></p>
      <div class="geser"><button type="button" data-a="-1" aria-label="Frame sebelumnya">‹</button>
        <div class="panggung"><div class="kertas">
          <div class="belah"><img alt="Hasil frame, sisi kiri"></div><div class="belah"><img alt="Hasil frame, sisi kanan"></div>
          <i class="garis"></i><i class="pisau">${ikonHasil(IK.gunting)}</i><span class="tag">${ikonHasil(IK.gunting)}Garis Potong (Bagi 2)</span>
        </div></div>
        <button type="button" data-a="1" aria-label="Frame berikutnya">›</button></div>
      <div class="alat"><span><button type="button" data-a="zoom-" aria-label="Perkecil">−</button><output class="skala">100%</output><button type="button" data-a="zoom+" aria-label="Perbesar">+</button></span><output class="nomor"></output></div>
    </section>
    <aside>
      <h4>${ikonHasil(IK.pena)}Edit Frame &amp; Filter</h4><p class="status"></p>
      <button type="button" data-a="edit">${ikonHasil(IK.pena)}Edit Frame</button>
      <button type="button" class="potong" data-a="potong" aria-pressed="false">${ikonHasil(IK.gunting)}<span><b>Potong Tengah (Bagi 2)</b><small></small></span></button>
      <h5>${ikonHasil(IK.palet)}Pilih Filter</h5>
      <div class="pil-filter" role="group" aria-label="Pilih filter"></div>
      <label class="intensitas"><span>Intensitas Filter<output></output></span><input type="range" min="0" max="200" step="5"></label>
      <fieldset><legend></legend><button type="button" data-versi="asli">Original</button><button type="button" data-versi="filter"></button></fieldset>
      <p class="info"></p>
      <footer><button type="button" data-a="kembali">${ikonHasil(IK.kembali)}Kembali</button><button type="button" data-a="upload">${ikonHasil(IK.unggah)}Upload &amp; Cetak</button></footer>
    </aside>
  </div></dialog>`);
const dlgHasil = $('#dlgHasil'), elHasil = q => dlgHasil.querySelector(q);
let daftarHasil = [], posHasil = 0, zoomHasil = 1;
function aturZoomHasil(z) {
  zoomHasil = Math.max(.5, Math.min(3, z));
  elHasil('.panggung').style.setProperty('--zoom', zoomHasil);
  elHasil('.panggung').classList.toggle('diperbesar', zoomHasil > 1);
  elHasil('.skala').textContent = `${Math.round(zoomHasil * 100)}%`;
}
// Frame "2 strip" = slot fotonya ada di kiri dan kanan garis tengah
const duaStrip = fr => { const s = daftarSlot(fr); return s.some(k => k.x + k.w <= .5) && s.some(k => k.x >= .5); };
function tampilHasil(i) {
  const n = daftarHasil.length;
  posHasil = (i + n) % n;
  const x = daftarHasil[posHasil], fr = sesi.frames[x.idx], dua = duaStrip(fr), potong = !!potongFrame[x.idx];
  elHasil('header h3').textContent = `${fr.nama}${dua ? ' • 2 Sisi' : ''} (${posHasil + 1}/${n})`;
  elHasil('.lencana').textContent = `✨ Pratinjau Cetak${dua ? ' (2 Strip)' : ''}`;
  elHasil('.judul-pratinjau').textContent = `Pratinjau Hasil Cetak${dua ? ' (2 Strip)' : ''}`;
  const kertas = elHasil('.kertas'), gambar2 = kertas.querySelectorAll('img');
  gambar2[0].onload = () => kertas.style.setProperty('--rasio', gambar2[0].naturalWidth / gambar2[0].naturalHeight);
  gambar2.forEach(im => { im.src = x.url; });
  kertas.classList.toggle('dipotong', potong);
  dlgHasil.querySelectorAll('.geser > button').forEach(b => { b.style.visibility = n < 2 ? 'hidden' : ''; });
  elHasil('.nomor').textContent = `${posHasil + 1} / ${n}`;
  elHasil('.status').textContent = `Sedang mengedit frame ${posHasil + 1}`;
  elHasil('.potong').setAttribute('aria-pressed', potong);
  elHasil('.potong small').textContent = potong ? 'Aktif: admin diberi tahu untuk memotong. Ketuk lagi untuk batal.' : 'Potong bagian tengah menjadi 2 strip terpisah';
  elHasil('.info').textContent = potong ? 'Frame ini akan dipotong tengah menjadi 2 bagian terpisah.' : 'Aktifkan “Potong Tengah” bila cetakan ingin dibagi menjadi 2 bagian terpisah.';

  const rel = elHasil('.pil-filter'), geserRel = rel.scrollLeft, contoh = foto[0]?.thumb || '';
  rel.innerHTML = Object.keys(FILTER).map(f => `<button type="button" data-filter="${f}" aria-pressed="${f === filter}"><img src="${contoh}" alt="" style="filter:${FILTER[f]}">${f}</button>`).join('');
  rel.scrollLeft = geserRel;
  elHasil('.intensitas input').value = intensitas;
  elHasil('.intensitas input').disabled = filter === 'normal';
  elHasil('.intensitas output').textContent = `${intensitas}%`;
  const pakaiFilter = filterCetak(x.idx) !== 'normal';
  elHasil('legend').textContent = n > 1 ? `Versi yang dicetak untuk frame ${posHasil + 1}` : 'Versi yang dicetak';
  const [asli, pakai_] = dlgHasil.querySelectorAll('[data-versi]');
  asli.setAttribute('aria-pressed', !pakaiFilter);
  pakai_.setAttribute('aria-pressed', pakaiFilter);
  pakai_.disabled = filter === 'normal';
  pakai_.textContent = filter === 'normal' ? 'Pilih filter dulu' : `Filter ${filter}`;
}
function gambarHasil(idx, gbr) {
  const c = document.createElement('canvas');
  denganFilter(filterCetak(idx), () => gambarCanvas(c, idx, gbr, 'cetak'));
  return c.toDataURL('image/jpeg', .95);
}
async function perbaruiHasil() {
  for (const x of daftarHasil) x.url = gambarHasil(x.idx, await muatGambarFrame(x.idx));
  tampilHasil(posHasil);
  simpanSnapshot();
}
elHasil('.intensitas input').oninput = e => { elHasil('.intensitas output').textContent = `${e.target.value}%`; };
elHasil('.intensitas input').onchange = e => { aturIntensitas(Number(e.target.value)); $('#video').style.filter = FILTER[filter]; perbaruiHasil(); };
async function bukaHasil() {
  if (sibuk || dijeda || fase !== 'berjalan' || !foto.length || !frameChecklist.length) return;
  const hasil = [];
  for (const idx of frameChecklist.slice(0, butuh())) {
    hasil.push({ idx, url: gambarHasil(idx, await muatGambarFrame(idx)) });
  }
  if (sibuk || fase !== 'berjalan') return;
  daftarHasil = hasil;
  dariEdit = false;
  aturZoomHasil(1);
  tampilHasil(Math.max(0, hasil.findIndex(x => x.idx === frameIdx)));
  if (!dlgHasil.open) dlgHasil.showModal();
}
let dariEdit = false;   // true bila dibuka lewat tombol Edit Frame
const tutupHasil = () => { dlgHasil.close(); if (!dariEdit) bukaPilihCetak(); };
dlgHasil.addEventListener('cancel', e => { e.preventDefault(); tutupHasil(); });
let sentuhX = null;
dlgHasil.addEventListener('pointerdown', e => { sentuhX = zoomHasil === 1 && e.target.closest('.panggung') ? e.clientX : null; });
dlgHasil.addEventListener('pointerup', e => {
  if (sentuhX !== null && Math.abs(e.clientX - sentuhX) > 40) tampilHasil(posHasil + (e.clientX < sentuhX ? 1 : -1));
  sentuhX = null;
});
dlgHasil.onclick = async e => {
  const f = e.target.closest('[data-filter]')?.dataset.filter, v = e.target.closest('[data-versi]')?.dataset.versi;
  if (f) { setFilter(f); versiCetak = {}; return perbaruiHasil(); }   // filter baru: semua frame ikut filter
  if (v) { versiCetak[daftarHasil[posHasil].idx] = v; return perbaruiHasil(); }
  const a = e.target.closest('[data-a]')?.dataset.a;
  if (a === '1' || a === '-1') tampilHasil(posHasil + Number(a));
  else if (a === 'zoom+' || a === 'zoom-') aturZoomHasil(zoomHasil + (a === 'zoom+' ? .25 : -.25));
  else if (a === 'potong') {
    const { idx } = daftarHasil[posHasil];
    potongFrame[idx] = !potongFrame[idx];
    aturZoomHasil(1); tampilHasil(posHasil); simpanSnapshot();
    elHasil('.pratinjau').scrollIntoView({ block: 'nearest', behavior: 'smooth' });   // di ponsel animasinya ada di atas
  }
  else if (a === 'bantuan') alert('Geser frame dengan tombol ‹ ›.\nPilih filter dan atur intensitasnya.\nPotong Tengah: cetakan dibagi 2.\nTekan Upload & Cetak bila sudah sesuai.');
  else if (a === 'kembali') tutupHasil();
  else if (a === 'upload') { tersimpan = String(frameChecklist); simpanSnapshot(); simpan(true); }
  else if (a === 'edit') {
    const { idx } = daftarHasil[posHasil];
    dlgHasil.close(); bukaLagi = true;
    await bukaEdit(idx);
  }
};
$('#lanjut').onclick = bukaPilihCetak;
const simpanAsli = simpan;
simpan = paksa => {
  if (paksa) { if (!frameChecklist.length) frameChecklist = [frameIdx]; bukaLagi = false; dlgCetak.close(); dlgHasil.close(); $('#previewModal').hidden = true; }
  return simpanAsli(paksa);
};
const renderFrameDasar = renderDaftarFrame;
renderDaftarFrame = () => { renderFrameDasar(); if (dlgCetak.open) isiPilihCetak(); };
setInterval(() => {
  document.body.classList.toggle('habis', habis());
    if (dlgCetak.open) dlgCetak.querySelector('h3').textContent = habis() ? $('#paketInfo').textContent : 'Lanjut cetak frame ini?';
  if (!habis()) sudahDitawarkan = false;
  else if (!sudahDitawarkan && !sibuk && foto.length) { sudahDitawarkan = true; bukaPilihCetak(); }
}, 500);
const retakeModalDasar = retakeDariModalSlot;
retakeDariModalSlot = (...a) => habis() ? undefined : retakeModalDasar(...a);

/* ---------- popup preview: carousel slot, tukar foto, font ---------- */
let pilihan = null; // null | nomor slot | 'teks'
const kanvas = $('#modalCanvas');
document.querySelector('#previewModal .modal-stage').insertAdjacentHTML('afterend',
  `<div class="geser-slot"><button type="button" aria-label="Slot sebelumnya">‹</button><div></div><button type="button" aria-label="Slot berikutnya">›</button></div>
   <p class="petunjuk">Ketuk satu slot, lalu ketuk slot lain untuk menukar. Seret foto untuk menggeser.</p>`);
const rel = document.querySelector('.geser-slot > div');
const [mundur, maju] = document.querySelectorAll('.geser-slot > button');

function isiRel() {
  rel.innerHTML = Array.from({ length: totalPose() }, (_, s) => {
    const f = foto[slotMap[s]];
    return `<button type="button" data-s="${s}" class="${pilihan === s ? 'on' : ''}">${f ? `<img src="${f.thumb}" alt="">` : '<i></i>'}Slot ${s + 1}</button>`;
  }).join('');
  rel.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function ketukSlot(s) {
  if (pilihan !== null && pilihan !== 'teks' && pilihan !== s) { tukarSlot(pilihan, s); pilihan = null; pilihSlot(s); }
  else { pilihan = pilihan === s ? null : s; pilihSlot(s); }
  gambar(); isiRel();
}
rel.onclick = e => { const b = e.target.closest('button'); if (b) ketukSlot(Number(b.dataset.s)); };
const langkah = d => { const n = totalPose(); pilihan = (pilihSlotIdx + d + n) % n; pilihSlot(pilihan); gambar(); isiRel(); };
mundur.onclick = () => langkah(-1);
maju.onclick = () => langkah(1);

const turun = kanvas.onpointerdown, naik = kanvas.onpointerup;
let awal = null;
kanvas.onpointerdown = e => {
  const r = kanvas.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width, ny = (e.clientY - r.top) / r.height;
  const di = k => nx >= k.x && nx <= k.x + k.w && ny >= k.y && ny <= k.y + k.h;
  const teks = getTextBoxes(frameIdx).some(di);
  if (teks) pilihan = 'teks';
  awal = teks ? null : { x: e.clientX, y: e.clientY, slot: daftarSlot().find(di)?.pose };
  turun(e);
  gambar();
};
kanvas.onpointerup = e => {
  naik(e);
  if (awal?.slot !== undefined && !modeTukar && Math.hypot(e.clientX - awal.x, e.clientY - awal.y) < 6) ketukSlot(awal.slot);
  awal = null;
};

// outline slot aktif (hanya di layar, tidak ikut tercetak)
const gambarSusunan = gambarCanvas;
gambarCanvas = (c, idx = frameIdx, im = img, cetak = false, peta) => {
  gambarSusunan(c, idx, im, cetak, peta);
  if (cetak || c !== kanvas) return;
  const x = c.getContext('2d');
  daftarSlot(sesi.frames[idx]).forEach(k => {
    const aktif = k.pose === pilihan;
    x.save();
    x.strokeStyle = aktif ? '#1d5fe0' : '#4d8dffaa';
    x.lineWidth = Math.max(2, c.width * (aktif ? .012 : .003));
    x.setLineDash(aktif ? [] : [c.width * .012, c.width * .008]);
    x.strokeRect(k.x * c.width, k.y * c.height, k.w * c.width, k.h * c.height);
    x.restore();
  });
};

const bukaPreviewDasar = bukaPopupPreview, tutupPreviewDasar = tutupPopupPreview;
const panggung = document.querySelector('#previewModal .modal-stage');
panggung.insertAdjacentHTML('beforeend', '<button type="button" class="panah-frame kiri" aria-label="Frame sebelumnya">‹</button><button type="button" class="panah-frame kanan" aria-label="Frame berikutnya">›</button><span class="nama-frame"></span>');
const daftarGeser = () => frameChecklist.length ? frameChecklist : sesi.frames.map((_, i) => i);
function labelFrame() {
  const d = daftarGeser(), p = d.indexOf(frameIdx);
  panggung.querySelector('.nama-frame').textContent = `${sesi.frames[frameIdx].nama}${p >= 0 ? ` • ${p + 1}/${d.length}` : ''}`;
  panggung.querySelectorAll('.panah-frame').forEach(b => { b.hidden = d.length < 2 && p >= 0; });
}
async function geserFrameCetak(arah) {
  const d = daftarGeser(), p = Math.max(0, d.indexOf(frameIdx));
  const tetap = frameChecklist.slice();
  pilihan = null;
  await pakai(d[(p + arah + d.length) % d.length]);
  frameChecklist = tetap; renderDaftarFrame();   // menggeser tidak mengubah centang
  updateInfoSlot(); syncKotakTeksUIFromBox(); gambar(); isiRel(); labelFrame();
}
panggung.querySelector('.kiri').onclick = () => geserFrameCetak(-1);
panggung.querySelector('.kanan').onclick = () => geserFrameCetak(1);
bukaPopupPreview = async () => { pilihan = null; await bukaPreviewDasar(); isiRel(); labelFrame(); };
tutupPopupPreview = () => {
  tutupPreviewDasar(); pilihan = null; gambar();
  if (bukaLagi) { bukaLagi = false; bukaHasil(); }
};

const FONT_PILIHAN = ['Plus Jakarta Sans', 'Fraunces', 'Playfair Display', 'Poppins', 'Bebas Neue', 'Dancing Script', 'Pacifico', 'Caveat', 'Lobster', 'Georgia', 'Courier New'];
$('#textEditorForm').insertAdjacentHTML('afterbegin', `<label class="text-field span-2"><span>Jenis Font</span><select id="txtFont">${FONT_PILIHAN.map(f => `<option>${f}</option>`).join('')}</select></label>
  <label class="cek"><input type="checkbox" id="txtBayang"> Bayangan</label><label class="cek"><input type="checkbox" id="txtGaris"> Garis tepi</label>`);
$('#txtFont').onchange = async e => {
  const box = getAktifTextBox(frameIdx);
  if (!box) return;
  box.fontFamily = kunciFontFrame(e.target.value);
  await muatFontFrame(box.fontFamily); gambar();
};
for (const [id, kunci] of [['#txtBayang', 'bayangan'], ['#txtGaris', 'garis']]) $(id).onchange = e => {
  const box = getAktifTextBox(frameIdx);
  if (box) { box[kunci] = e.target.checked; gambar(); }
};
const sinkronTeksDasar = syncKotakTeksUIFromBox;
syncKotakTeksUIFromBox = () => {
  sinkronTeksDasar();
  const box = getAktifTextBox(frameIdx);
  if (!box) return;
  const nama = String(box.fontFamily || '').split(',')[0].replace(/['"]/g, '');
  $('#txtFont').value = nama; $('#txtBayang').checked = !!box.bayangan; $('#txtGaris').checked = !!box.garis;
};
const tambahTeksDasar = tambahKotakTeks;
tambahKotakTeks = () => { pilihan = 'teks'; tambahTeksDasar(); };
const cetakDasar = bangunAntreanCetak;
bangunAntreanCetak = async (...a) => {
  await Promise.all(Object.values(textBoxesByFrame).flat().map(b => muatFontFrame(b.fontFamily)));
  return cetakDasar(...a);
};

/* ---------- ikon tombol popup ---------- */
const svg = d => `<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const popup = $('#previewModal');
[['[onclick^="bukaSlotPhotoModal"]', 'M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z', 'Kolase'],
 ['.btn-retake-modal', 'M3 8h4l2-3h6l2 3h4v12H3zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7', 'Retake'],
 ['[onclick="tutupPopupPreview()"]', 'M6 6l12 12M18 6L6 18', 'Tutup'],
 ['[onclick="tambahKotakTeks()"]', 'M12 5v14M5 12h14', 'Tambah'],
 ['[onclick="toggleBorderKotakTeks()"]', 'M4 4h4M10 4h4M16 4h4v4M20 10v4M20 16v4h-4M14 20h-4M8 20H4v-4M4 14v-4M4 8V4', 'Garis Kotak'],
 ['[onclick="hapusKotakTeksAktif()"]', 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', 'Hapus Kotak'],
 ['[onclick="stepZoom(-0.2)"]', 'M5 12h14', 'Foto'],
 ['[onclick="stepZoom(0.2)"]', 'M12 5v14M5 12h14', 'Foto'],
 ['[onclick="resetPosisiSlot()"]', 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5', 'Reset Foto']
].forEach(([sel, d, teks]) => popup.querySelectorAll(sel).forEach(b => { b.innerHTML = svg(d) + teks; b.classList.add('tb-ik'); }));

/* ---------- daftar slot bisa digeser + foto cadangan ---------- */
document.querySelector('.geser-slot').insertAdjacentHTML('afterend', '<div class="cadangan"><b>Foto &amp; cadangan</b><div></div></div>');
const stok = document.querySelector('.cadangan > div');
function isiStok() {
  const pakaiDi = i => slotMap.slice(0, totalPose()).indexOf(i);
  stok.innerHTML = foto.map((f, i) => ({ f, i, s: pakaiDi(i) })).sort((a, b) => (a.s >= 0) - (b.s >= 0))
    .map(({ f, i, s }) => `<button type="button" draggable="true" data-f="${i}" class="${s < 0 ? 'bebas' : ''}"><img src="${f.thumb}" alt="Foto ${i + 1}" draggable="false">${s < 0 ? 'Cadangan' : `Slot ${s + 1}`}</button>`).join('');
}
function pakaiFoto(i, s) {
  const lain = slotMap.indexOf(i);
  if (lain >= 0 && lain !== s) slotMap[lain] = slotMap[s] ?? -1;
  slotMap[s] = i;
  pilihan = s; pilihSlot(s); gambar(); isiRel();
}
const isiRelDasar = isiRel;
isiRel = () => { isiRelDasar(); isiStok(); };
stok.onclick = e => { const b = e.target.closest('button'); if (b) pakaiFoto(Number(b.dataset.f), pilihSlotIdx); };
stok.ondragstart = e => e.dataTransfer.setData('text/plain', e.target.closest('button').dataset.f);
kanvas.ondragover = e => e.preventDefault();
const titik = e => { const r = kanvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
const slotDi = p => daftarSlot().find(k => p.x >= k.x && p.x <= k.x + k.w && p.y >= k.y && p.y <= k.y + k.h)?.pose;
kanvas.ondrop = e => {
  e.preventDefault();
  const s = slotDi(titik(e)), i = parseInt(e.dataTransfer.getData('text/plain'), 10);
  if (s !== undefined && foto[i]) pakaiFoto(i, s);
};

// geser daftar dengan mouse / roda (layar sentuh sudah bisa diusap)
for (const el of [rel, stok]) {
  let x = null, gerak = false;
  el.addEventListener('pointerdown', e => { gerak = false; if (e.pointerType === 'mouse' && el === rel) x = e.clientX; });
  window.addEventListener('pointerup', () => { x = null; });
  el.addEventListener('pointermove', e => {
    if (x === null || (!gerak && Math.abs(e.clientX - x) < 5)) return;
    gerak = true; el.scrollLeft -= e.clientX - x; x = e.clientX;
  });
  el.addEventListener('click', e => { if (gerak) e.stopPropagation(); }, true);
  el.addEventListener('wheel', e => { e.preventDefault(); el.scrollLeft += e.deltaY || e.deltaX; }, { passive: false });
}

/* ---------- zoom tampilan preview ---------- */
const lihat = document.createElement('div');
lihat.className = 'lihat';
kanvas.replaceWith(lihat); lihat.append(kanvas);
panggung.insertAdjacentHTML('beforeend', '<div class="zoom-lihat"><button type="button" aria-label="Perkecil tampilan">−</button><span>100%</span><button type="button" aria-label="Perbesar tampilan">+</button></div>');
const [kecil, besar] = panggung.querySelectorAll('.zoom-lihat button');
let skala = 1, dasar = 0;
function aturSkala(z) {
  z = Math.max(1, Math.min(4, z));
  if (skala === 1) dasar = kanvas.getBoundingClientRect().height;
  skala = z;
  Object.assign(kanvas.style, z === 1 ? { height: '', maxHeight: '', maxWidth: '' } : { height: `${dasar * z}px`, maxHeight: 'none', maxWidth: 'none' });
  panggung.querySelector('.zoom-lihat span').textContent = `${Math.round(z * 100)}%`;
}
kecil.onclick = () => aturSkala(skala - .5);
besar.onclick = () => aturSkala(skala + .5);
lihat.addEventListener('wheel', e => { e.preventDefault(); aturSkala(skala + (e.deltaY < 0 ? .25 : -.25)); }, { passive: false });
let cubit = 0;
lihat.addEventListener('touchmove', e => {
  if (e.touches.length !== 2) return;
  e.preventDefault();
  const j = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  if (cubit) aturSkala(skala * j / cubit);
  cubit = j;
}, { passive: false });
lihat.addEventListener('touchend', () => { cubit = 0; });

// saat diperbesar: seret di luar slot aktif = menggeser tampilan
const tekan = kanvas.onpointerdown, pindah = kanvas.onpointermove, lepas = kanvas.onpointerup;
let jelajah = null;
kanvas.onpointerdown = e => {
  const s = slotDi(titik(e));
  if (skala > 1 && (s === undefined || s !== pilihan) && pilihan !== 'teks') {
    jelajah = { x: e.clientX, y: e.clientY, kiri: lihat.scrollLeft, atas: lihat.scrollTop, s };
    kanvas.setPointerCapture(e.pointerId);
  } else tekan(e);
};
kanvas.onpointermove = e => {
  if (!jelajah) return pindah(e);
  lihat.scrollLeft = jelajah.kiri - (e.clientX - jelajah.x);
  lihat.scrollTop = jelajah.atas - (e.clientY - jelajah.y);
};
kanvas.onpointerup = kanvas.onpointercancel = e => {
  if (!jelajah) return lepas(e);
  if (jelajah.s !== undefined && Math.hypot(e.clientX - jelajah.x, e.clientY - jelajah.y) < 6) ketukSlot(jelajah.s);
  jelajah = null;
};
const bukaZoomDasar = bukaPopupPreview;
bukaPopupPreview = async () => { aturSkala(1); await bukaZoomDasar(); };

/* ---------- rekomendasi, pratinjau di Cari Frame, tombol Edit Frame ---------- */
const KUNCI_PAKAI = 'ay_cam_frame_dipakai';
const hitungan = () => { try { return JSON.parse(localStorage.getItem(KUNCI_PAKAI)) || {}; } catch { return {}; } };
const waktuFrame = f => Date.parse(f.dibuat || f.created_at || f.createdAt || f.created || f.tanggal || '') || 0;

// dicatat tiap frame dicetak (tersimpan di perangkat booth ini)
const cetakTercatat = bangunAntreanCetak;
bangunAntreanCetak = async (...a) => {
  const hasil = await cetakTercatat(...a), n = hitungan();
  hasil.forEach(c => { n[c.nama] = (n[c.nama] || 0) + 1; });
  try { localStorage.setItem(KUNCI_PAKAI, JSON.stringify(n)); } catch {}
  return hasil;
};

function bagianFrame() {
  const n = hitungan(), semua = sesi.frames.map((_, i) => i), f = i => sesi.frames[i];
  const sering = semua.filter(i => n[f(i).nama]).sort((a, b) => n[f(b).nama] - n[f(a).nama]).slice(0, 2);
  // tanpa tanggal dari server, urutan terakhir dianggap paling baru
  const baru = [...semua].sort((a, b) => waktuFrame(f(b)) - waktuFrame(f(a)) || b - a).slice(0, 2);
  return [['★ Sering dipakai', sering], ['Frame terbaru', baru], ['Semua frame', semua]].filter(x => x[1].length);
}
const htmlBagian = () => bagianFrame().map(([judul, d]) => `<h4 class="judul-bagian">${judul}</h4>${d.map(i => kartuFrame(sesi.frames[i], i)).join('')}`).join('');

const renderSebelum = renderDaftarFrame;
renderDaftarFrame = () => {
  const list = $('#frameList'), y = list.scrollTop;
  renderSebelum();
  if (grupAktif === 'semua' && sesi?.frames?.length) list.innerHTML = htmlBagian();
  list.scrollTop = y;
};

// popup Cari Frame: daftar di kiri, pratinjau di kanan
dlgFrame.querySelector('header').insertAdjacentHTML('afterend', `<div class="isi"><div class="kiri"></div><div class="kanan">
  <div class="layar"><button type="button" aria-label="Frame sebelumnya">‹</button><canvas></canvas><button type="button" aria-label="Frame berikutnya">›</button></div>
  <b></b><button type="button" class="pilih"></button></div></div>`);
dlgFrame.querySelector('.kiri').append(inputCari, dlgFrame.querySelector('.kartu-grid'));
const layarCari = dlgFrame.querySelector('.layar canvas'), tombolPilih = dlgFrame.querySelector('.pilih');
const tombolTutup = dlgFrame.querySelector('.tutup');
let lihatIdx = 0, urutLihat = 0, untukEdit = false;
let katCari = null;
const baris = document.createElement('div');
baris.className = 'kategori';
dlgFrame.querySelector('.kiri').insertBefore(baris, dlgFrame.querySelector('.kartu-grid'));
function isiKategori() {
  const grup = [null, ...new Set((sesi?.frames || []).map(grupDari))], x = baris.scrollLeft;
  baris.replaceChildren(...grup.map(g => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = g === katCari ? 'on' : ''; b.textContent = g ?? 'Semua frame';
    b.onclick = () => { katCari = g; isiCari(); };
    return b;
  }));
  baris.scrollLeft = x;
}
const cocok = () => {
  const q = inputCari.value.trim().toLowerCase();
  return (sesi?.frames || []).map((_, i) => i).filter(i => String(sesi.frames[i].nama).toLowerCase().includes(q)
    && (katCari === null || grupDari(sesi.frames[i]) === katCari));
};

async function isiPratinjau() {
  const i = lihatIdx, urut = ++urutLihat, f = sesi?.frames?.[i];
  if (!f) return;
  dlgFrame.querySelector('.kanan b').textContent = `${f.nama} • ${totalPose(f)} pose`;
  tombolPilih.textContent = frameChecklist.includes(i) ? '✓ Terpilih (ketuk untuk batal)' : 'Pilih frame ini';
  try {
    const bingkai = await muatGambarFrame(i);
    if (urut !== urutLihat) return;
    gambarCanvas(layarCari, i, bingkai, true);
  } catch (err) { console.warn('Pratinjau frame gagal:', err.message); }
}
isiCari = () => {
  const wadah = dlgFrame.querySelector('.kartu-grid'), y = wadah.scrollTop, d = cocok();
  isiKategori();
  wadah.innerHTML = inputCari.value.trim() || katCari !== null
    ? d.map(i => kartuFrame(sesi.frames[i], i)).join('') || '<p>Frame tidak ditemukan.</p>'
    : htmlBagian();
  wadah.querySelectorAll('.frame-card').forEach(k => k.classList.toggle('on', k.getAttribute('onclick') === `pilihFrame(${lihatIdx})`));
  wadah.scrollTop = y;
  dlgFrame.querySelector('small').textContent = `Dipilih ${frameChecklist.length}/${paketAktif?.qty_cetak || 1}`;
  tombolTutup.textContent = untukEdit ? 'Edit frame ini' : 'Selesai memilih';
  isiPratinjau();
};
pilihFrame = async i => { lihatIdx = i; await pakai(i); renderDaftarFrame(); };
const geserPratinjau = arah => {
  const d = cocok();
  if (!d.length) return;
  lihatIdx = d[(Math.max(0, d.indexOf(lihatIdx)) + arah + d.length) % d.length];
  isiCari();
  dlgFrame.querySelector('.frame-card.on')?.scrollIntoView({ block: 'nearest' });
};
const [sebelum, sesudah] = dlgFrame.querySelectorAll('.layar button');
sebelum.onclick = () => geserPratinjau(-1);
sesudah.onclick = () => geserPratinjau(1);
tombolPilih.onclick = () => toggleCeklisFrame(lihatIdx, !frameChecklist.includes(lihatIdx));

bukaCariFrame = (edit = false) => {
  if (!sesi?.frames?.length) return;
  untukEdit = edit === true; lihatIdx = frameIdx; inputCari.value = ''; katCari = null;
  isiCari(); dlgFrame.showModal();
  dlgFrame.focus();   // keyboard baru muncul kalau kolom pencarian diketuk
};
async function bukaEdit(i) { if (i !== frameIdx) await pakai(i); await bukaPopupPreview(); }
tombolTutup.onclick = async () => {
  if (untukEdit && !frameChecklist.length) toggleCeklisFrame(lihatIdx, true);
  dlgFrame.close();
  if (untukEdit) await bukaEdit(frameChecklist.includes(lihatIdx) ? lihatIdx : frameChecklist[0]);
};
function editFrame() {
  if (sibuk) return;
  if (!frameChecklist.length) return bukaCariFrame(true);
  return bukaEdit(frameChecklist.includes(frameIdx) ? frameIdx : frameChecklist[0]);
}

/* ---------- editor tidak bisa dibuka sebelum ada frame dipilih ---------- */
const bukaEditorDasar = bukaPopupPreview;
bukaPopupPreview = async () => {
  if (sesi?.frames?.length && !frameChecklist.length) return bukaCariFrame(true);
  return bukaEditorDasar();
};
// tetap benar walau index.html di perangkat masih versi lama
document.querySelectorAll('[onclick="bukaPopupPreview()"]').forEach(b => b.setAttribute('onclick', 'editFrame()'));
document.querySelectorAll('[onclick="bukaCariFrame()"]').forEach(b => {
  b.innerHTML = `${svg('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4')}Cari / Lihat Semua Frame`;
});
dlgFrame.tabIndex = -1;
dlgFrame.setAttribute('autofocus', '');

/* ---------- Selesai tanpa frame terpilih → buka "Cari frame" dulu ---------- */
let lanjutSetelahPilih = false;
$('#lanjut').onclick = () => {
  if (sibuk || dijeda || fase !== 'berjalan' || !foto.length) return;
  if (!habis() && !frameChecklist.length && sesi?.frames?.length) {
    lanjutSetelahPilih = true;
    return bukaCariFrame();
  }
  bukaPilihCetak();
};
const tutupCariDasar = tombolTutup.onclick;
tombolTutup.onclick = async () => {
  const lanjutkan = lanjutSetelahPilih && frameChecklist.length;
  lanjutSetelahPilih = false;
  await tutupCariDasar();
  if (lanjutkan) bukaPilihCetak();
};
dlgFrame.addEventListener('cancel', () => { lanjutSetelahPilih = false; }); // ditutup pakai Esc


/* ---------- popup preview: Pilih Frame, Tutup/Simpan, nama frame di judul ---------- */
const namaFrame = popup.querySelector('.nama-frame');
$('#modalSlotInfo').after(namaFrame);
labelFrame = () => {
  const d = daftarGeser(), p = d.indexOf(frameIdx);
  namaFrame.textContent = `${sesi.frames[frameIdx].nama}${p >= 0 ? ` • ${p + 1}/${d.length}` : ''}`;
  panggung.querySelectorAll('.panah-frame').forEach(b => { b.hidden = d.length < 2 && p >= 0; });
};

const tombolFrame = popup.querySelector('[onclick^="bukaSlotPhotoModal"]');
tombolFrame.removeAttribute('onclick');
tombolFrame.innerHTML = svg('M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z') + 'Ubah Frame';
tombolFrame.onclick = () => bukaCariFrame();

dlgFrame.querySelector('header').insertAdjacentHTML('beforeend', '<button type="button" class="tutup-atas">✕ Tutup</button>');
dlgFrame.querySelector('.tutup-atas').onclick = () => { lanjutSetelahPilih = false; dlgFrame.close(); };
dlgFrame.addEventListener('close', () => {
  if (popup.hidden) return;
  updateInfoSlot(); syncKotakTeksUIFromBox(); gambar(); isiRel(); labelFrame();
});

// isi semua frame + centang, untuk tahu ada yang diubah atau tidak
const sidikEdit = () => JSON.stringify([frameChecklist, sesi.frames.map((f, i) => {
  const aktif = i === frameIdx;
  const peta = aktif ? slotMap : petaFrame[i] ? keIndeks(petaFrame[i]) : petaAwal(i);
  return [
    Array.from({ length: totalPose(f) }, (_, p) => peta[p] ?? -1),
    foto.map(x => aktif ? posisiDari(x) : geserFrame[i]?.get(x) || netral),
    getTextBoxes(i)
  ];
})]);
const tombolSelesaiEdit = popup.querySelector('[onclick="tutupPopupPreview()"]');
let sidikAwal = null, adaUbahan = false;
function cekUbahan() {
  if (popup.hidden) { sidikAwal = null; return; }
  if (sidikAwal === null) return;
  labelFrame();
  const ubah = sidikEdit() !== sidikAwal;
  if (ubah === adaUbahan) return;
  adaUbahan = ubah;
  tombolSelesaiEdit.innerHTML = ubah ? svg('M5 13l4 4L19 7') + 'Simpan' : svg('M6 6l12 12M18 6L6 18') + 'Tutup';
  tombolSelesaiEdit.classList.toggle('simpan', ubah);
}
setInterval(cekUbahan, 250);
const bukaSebelumSidik = bukaPopupPreview;
bukaPopupPreview = async () => {
  const baruDibuka = popup.hidden;
  if (baruDibuka) sidikAwal = null;
  await bukaSebelumSidik();
  if (!baruDibuka || popup.hidden) return;
  sidikAwal = sidikEdit();
  adaUbahan = true; cekUbahan();   // setel ulang tulisan tombol
};
tombolSelesaiEdit.addEventListener('click', () => { if (adaUbahan) simpanSnapshot(); });
;

/* ==================== 6. media.js ==================== */
/* Foto original, foto berfilter, dan video foto live (10 dtk). Dimuat SETELAH fitur.js */
const muatUrl = async url => { const im = new Image(); im.src = url; await im.decode(); return im; };

// isi frame = foto live yang benar-benar terpasang di slot; filter & posisi sama dengan hasil cetak
async function buatVideoLive(idx, f = 'normal') {
  const awal = (idx === frameIdx ? slotMap : petaFrame[idx] ? keIndeks(petaFrame[idx]) : petaAwal(idx)).slice(0, totalPose(sesi.frames[idx]));
  const jumlah = new Set(awal.filter(i => foto[i])).size;
  if (!jumlah) return null;
  // posisi foto persis seperti slot pada hasil cetak (tidak digilir)
  const susunan = awal.map(i => foto[i] ? i : -1);
  const dipakai = [...new Set(susunan)].map(i => foto[i]).filter(Boolean);
  const bingkai = await muatGambarFrame(idx);
  const gerak = new Map(await Promise.all(dipakai.map(async x => [x, await Promise.all((x.hasilLive?.asli || []).map(muatUrl))])));

  const N = 24;   // 3 detik gerak (8 gambar/detik) + 1 gambar diam 2 detik
  // disusun & di-encode saat tidak ada video yang direkam, agar video tidak tersendat
  return susunDulu(async () => {
    const saringan = new Map(dipakai.map(x => [x, (gerak.get(x) || []).map(im => saring(im, f))]));
    const diam = new Map(dipakai.map(x => [x, saring(x.c, f)])), daftarGambar = [];
    for (let k = 0; k <= N; k++) {
      const ganti = new Map(dipakai.map(x => {
        const a = saringan.get(x);
        return [x, k < N && a.length ? a[Math.floor(k / N * a.length)] : diam.get(x)];
      }));
      daftarGambar.push(susunFrame(idx, bingkai, susunan, ganti).toDataURL('image/jpeg', .9));
      await tunggu(0);
    }
    return buatGifLive(daftarGambar, 360);   // lebar 360 agar ukuran file kecil   // durasi diatur aturDurasiGif: 3 + 2 detik
  });
}

function fotoJpeg(sumber, efek) {
  const c = document.createElement('canvas');
  c.width = sumber.width; c.height = sumber.height;
  const g = c.getContext('2d');
  g.filter = efek;
  g.drawImage(sumber, 0, 0);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', .9));
}

// bar persen di layar selesai
function barProses(hitung) {
  const awalBar = Number($('#barProses')?.style.getPropertyValue('--p')) || 0;
  $('#barProses')?.remove();
  $('#statusMedia').insertAdjacentHTML('afterend', htmlBar('barProses'));
  const el = $('#barProses');
  let persen = 0, akhir = null;
  const set = n => {
    persen = Math.min(100, n);
    const p = Math.floor(persen);
    el.style.setProperty('--p', p);
    el.querySelector('b').textContent = `${p}% Menyimpan`;
    el.setAttribute('aria-valuenow', p);
  };
  set(awalBar);
  // naik bertahap dari 0; tidak pernah melompat ke angka target
  const jam = setInterval(() => {
    const target = akhir !== null ? 100 : Math.max(hitung(), Math.min(95, persen + .05));
    const batas = akhir !== null ? 4 : 1;
    if (target > persen) set(persen + Math.min(target - persen, batas, Math.max(.1, (target - persen) * .08)));
    if (akhir === null || persen < 100) return;
    clearInterval(jam);
    el.classList.add(akhir ? 'beres' : 'gagal');
    el.querySelector('b').textContent = akhir ? '✓ 100% Tersimpan' : '! Ada yang gagal';
  }, 100);
  return { selesai(ok) { akhir = ok; } };
}

;

/* ==================== 7. selesai.js ==================== */
/* Layar selesai: galeri, popup geser ‹ ›, konfirmasi sesi baru. Dimuat SETELAH fitur.js */
(() => {
  let daftar = [], posisi = 0, urlMedia = [];
  const galeri = $('#slGaleri');

  document.body.insertAdjacentHTML('beforeend', `<dialog id="slLihat" aria-label="Lihat hasil">
    <header><b></b><button type="button" data-a="tutup">✕ Tutup</button></header>
    <div class="sl-panggung"><button type="button" data-a="-1" aria-label="Sebelumnya">‹</button><div></div><button type="button" data-a="1" aria-label="Berikutnya">›</button></div>
    <footer><a download>⬇ Unduh</a><button type="button" data-a="cetak">🖨 Cetak Semua Frame</button></footer></dialog>`);
  const lihat = $('#slLihat'), isi = lihat.querySelector('.sl-panggung > div');

  function elemen(x, besar) {
    const el = document.createElement(x.video ? 'video' : 'img');
    if (x.video) Object.assign(el, { src: besar ? x.url : `${x.url}#t=0.1`, controls: besar, autoplay: besar || /Live/.test(x.nama), loop: besar || /Live/.test(x.nama), muted: true, playsInline: true, preload: 'metadata' });
    else Object.assign(el, { src: x.url, alt: x.nama });
    return el;
  }

  function tampil(i) {
    posisi = (i + daftar.length) % daftar.length;
    const x = daftar[posisi];
    lihat.querySelector('b').textContent = `${x.nama} • ${posisi + 1}/${daftar.length}`;
    isi.replaceChildren(elemen(x, true));
    Object.assign(lihat.querySelector('a'), { href: x.url, download: x.file });
    lihat.querySelector('[data-a="cetak"]').hidden = !x.cetak;
  }

  function susun(media = []) {
    urlMedia.forEach(u => URL.revokeObjectURL(u)); urlMedia = [];
    const cetak = [...document.querySelectorAll('#cetakWrap img')].map((im, i) => ({ url: im.src, nama: `Foto Strip ${i + 1}`, file: `foto_strip_${i + 1}.jpg`, cetak: true }));
    const asli = foto.map((f, i) => ({ url: f.jpg || f.c.toDataURL('image/jpeg', .9), nama: `Foto ${i + 1}`, file: `foto_${i + 1}.jpg` }));
    const gerak = media.filter(m => !m.nama.startsWith('foto_original')).map(({ nama, blob, label }) => {
      const url = URL.createObjectURL(blob), ext = blob.type.split('/')[1].split(';')[0], n = nama.split('_').pop();
      urlMedia.push(url);
      return { url, video: blob.type.startsWith('video'), lencana: ext === 'gif' ? 'GIF' : blob.type.startsWith('video') ? 'Video' : '',
        nama: label ? label : nama.startsWith('live') ? `Live Foto ${n}` : nama.startsWith('foto_filter') ? `Foto Filter ${n}`
          : nama.startsWith('video_foto_live') ? `GIF Foto Live ${n}` : `Video Sesi #${n}`, file: `${nama}.${ext}` };
    });
    const polos = stripAsli.map((x, i) => ({ url: x.url, nama: `Foto Strip ${i + 1} (${x.versi}, tidak dicetak)`, file: `foto_strip_simpan_${i + 1}.jpg` }));
    const live = gerak.filter(x => /Live/.test(x.nama));
    daftar = [...cetak, ...polos, ...live, ...asli, ...gerak.filter(x => !live.includes(x))];
    $('#slJumlah').textContent = `Hasil Foto & Video (${daftar.length})`;
    galeri.replaceChildren(...daftar.map((x, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.classList.toggle('strip', x.nama.startsWith('Foto Strip'));
      b.append(elemen(x), Object.assign(document.createElement('span'), { textContent: x.nama }));
      if (x.lencana) b.append(Object.assign(document.createElement('em'), { textContent: x.lencana }));
      b.onclick = () => { tampil(i); lihat.showModal(); };
      return b;
    }));
  }

  lihat.onclick = e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'tutup') lihat.close();
    else if (a === 'cetak') cetakSemuaFrame();
    else if (a) tampil(posisi + Number(a));
  };
  lihat.addEventListener('close', () => isi.replaceChildren()); // hentikan video
  lihat.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') tampil(posisi - 1);
    if (e.key === 'ArrowRight') tampil(posisi + 1);
  });
  let awalX = null; // usap kiri/kanan di layar sentuh
  isi.addEventListener('touchstart', e => { awalX = e.touches[0].clientX; }, { passive: true });
  isi.addEventListener('touchend', e => {
    const d = awalX === null ? 0 : e.changedTouches[0].clientX - awalX;
    if (Math.abs(d) > 50) tampil(posisi + (d < 0 ? 1 : -1));
    awalX = null;
  });

  $('#sesiBaru').onclick = async () => { if (await tanya('Lanjut sesi baru?')) { await bersihkanSesi(); window.onbeforeunload = null; location.reload(); } };

  // carousel: ../img/gambar_1 sampai gambar_5 (jpg, jpeg, png, atau webp)
  const rel = $('#slCarousel .sl-rel'), titik = $('#slCarousel .sl-titik'), AKHIRAN = ['jpg', 'jpeg', 'png', 'webp'];
  let urutan = 0;
  const geser = n => {
    const jumlah = rel.children.length;
    if (!jumlah) return;
    urutan = n % jumlah;
    rel.style.transform = `translateX(-${urutan * 100}%)`;
    titik.replaceChildren(...[...rel.children].map((_, i) => Object.assign(document.createElement('i'), { className: i === urutan ? 'on' : '' })));
  };
  for (let i = 1; i <= 5; i++) {
    const im = document.createElement('img');
    let coba = 0;
    im.alt = `Contoh foto ${i}`;
    im.onload = () => geser(urutan);
    im.onerror = () => { // coba akhiran berikutnya; kalau tidak ada, lewati
      if (++coba < AKHIRAN.length) im.src = `../img/gambar_${i}.${AKHIRAN[coba]}`;
      else { im.remove(); geser(urutan); }
    };
    im.src = `../img/gambar_${i}.${AKHIRAN[0]}`;
    rel.append(im);
  }
  setInterval(() => { if (!$('#s4').hidden) geser(urutan + 1); }, 3000);

  // foto tampil begitu layar selesai dibuka, GIF & video menyusul
  const s4 = $('#s4');
  new MutationObserver(() => { if (!s4.hidden) susun(); }).observe(s4, { attributes: true, attributeFilter: ['hidden'] });
  tampilMedia = susun;

})();
;

/* ==================== 8. layar-penuh.js ==================== */
// Tombol layar penuh untuk seluruh web (tanpa tab, alamat, dan title bar browser)
(() => {
  const akar = document.documentElement;
  if (!akar.requestFullscreen) return; // mis. Safari iPhone: tidak didukung

  const KUNCI = 'ay_layar_penuh';
  window.layarPenuhWeb = sessionStorage.getItem(KUNCI) === '1';
  const ingat = v => { window.layarPenuhWeb = v; sessionStorage.setItem(KUNCI, v ? '1' : '0'); };
  const masuk = () => akar.requestFullscreen().catch(() => {});

  const ikon = d => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const BESAR = ikon('M14 4h6v6M20 4l-6 6M10 20H4v-6M4 20l6-6');
  const KECIL = ikon('M20 10h-6V4M14 10l6-6M4 14h6v6M10 14l-6 6');

  document.head.insertAdjacentHTML('beforeend', `<style>
    #btnLayar{width:38px;height:38px;padding:0;flex:none;display:grid;place-items:center;border-radius:9px;border:1px solid #dbe6f6;background:#f1f6fe;color:#10254d;cursor:pointer}
    body>#btnLayar{position:fixed;top:14px;right:14px;z-index:2100}
    @media print{#btnLayar{display:none!important}}
  </style>`);

  const btn = document.createElement('button');
  btn.id = 'btnLayar';
  btn.type = 'button';

  const gambar = () => {
    const penuh = !!document.fullscreenElement;
    btn.innerHTML = penuh ? KECIL : BESAR;
    btn.title = penuh ? 'Keluar layar penuh' : 'Layar penuh';
    btn.setAttribute('aria-label', btn.title);
  };

  btn.onclick = () => {
    if (document.fullscreenElement) { ingat(false); document.exitFullscreen(); }
    else { ingat(true); masuk(); }
  };

  // di layar studio tombol ikut di bar atas, di layar lain mengambang di pojok
  const s2 = document.getElementById('s2');
  const tempatkan = () => (s2.hidden ? document.body : s2.querySelector('.top-actions')).append(btn);
  new MutationObserver(tempatkan).observe(s2, { attributes: true, attributeFilter: ['hidden'] });
  tempatkan();
  gambar();

  // halaman dimuat ulang (mis. "Sesi Baru") → kembali penuh pada klik pertama
  document.addEventListener('click', e => {
    if (window.layarPenuhWeb && !document.fullscreenElement && !btn.contains(e.target)) masuk();
  }, true);

  let pergi = false;
  addEventListener('beforeunload', () => { pergi = true; });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && !pergi) ingat(false); // keluar pakai Esc
    gambar();
  });
})();
;
/* tombol Filter di bawah tombol grid */
(() => {
  const panggung = $('#s2 .stage-box');
  if (!panggung) return;
  panggung.insertAdjacentHTML('beforeend', `<button type="button" id="btnFilter" title="Filter" aria-label="Tampilkan atau sembunyikan filter"><svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true"><g style="isolation:isolate"><circle cx="16" cy="11" r="8" fill="#f33"/><circle cx="11" cy="20" r="8" fill="#0d5" style="mix-blend-mode:screen"/><circle cx="21" cy="20" r="8" fill="#36f" style="mix-blend-mode:screen"/></g></svg></button>`);
  const b = $('#btnFilter');
  const atur = sembunyi => {
    panggung.classList.toggle('tanpa-filter', sembunyi);
    b.setAttribute('aria-expanded', !sembunyi);
  };
  b.onclick = () => atur(!panggung.classList.contains('tanpa-filter'));
  atur(true);
})();

/* ==================== lanjutkan penyimpanan setelah reload ==================== */
(async () => {
  if (!localStorage.getItem(KUNCI_AKHIR)) return;
  fase = 'memulai';                       // cegah sesi baru selama memulihkan
  $('#s1').hidden = true;
  muat('Melanjutkan penyimpanan…', 20);
  try {
    const a = await ambil('akhir');
    if (!a) { await bersihkanSesi(); fase = 'siap'; muat(); layar(1); return; }
    ({ kode, sesi, paketAktif, filterDipilih } = a);
    modeAdminTanpaTimer = a.admin;
    frameCache = {};
    let hasil = a.hasil;

    if (!hasil && !navigator.onLine) {     // dibuka ulang tanpa internet: tunggu dulu
      muat('Menunggu internet… foto tersimpan di HP', 20);
      await new Promise(ok => addEventListener('online', ok, { once: true }));
    }

    // reload saat unggah: cek dulu apakah server sudah menyimpannya
    if (!hasil && !a.admin) {
      const r = await api('jeda', { kode, sisa: bacaSesi()?.sisa ?? 0 });
      if (!['aktif', 'paused', 'menunggu'].includes(r.status)) {
        if (!r.link) { await bersihkanSesi(); location.reload(); return; }
        hasil = { link: r.link };
      }
    }

    await pulihkanFoto();
    for (const i of frameChecklist) {
      const f = sesi.frames[i];
      await muatFontFrame(kunciFontFrame(f?.fontFamily || f?.font?.family || getTextBoxes(i)[0]?.fontFamily));
    }

    if (!hasil) {                         // belum tersimpan: ulangi proses simpan
      fase = 'berjalan';
      layar(2);
      muat();
      await simpan(true);
      return;
    }

    fase = 'selesai';
    const cetakan = hasil.cetakan || await bangunAntreanCetak();
    stripAsli = hasil.stripAsli || stripAsli;
    $('#cetakWrap').replaceChildren(...cetakan.map(c => Object.assign(document.createElement('img'), { src: c.url })));
    await tampilTautan(linkPratinjau(hasil.link));
    muat();
    layar(4);
    history.pushState(null, '', location.href);

    const media = await ambil('media').catch(() => null);
    if (media) {                          // sudah tersimpan semua, tidak perlu rekam ulang
      await tunggu(50);                   // galeri foto disusun dulu
      tampilMedia(media);
      $('#statusMedia').textContent = 'Semua file sudah tersimpan.';
      window.onbeforeunload = tahanHalaman;
      return;
    }

    sibuk = true;
    $('#sesiBaru').disabled = true;
    window.onbeforeunload = e => { e.preventDefault(); e.returnValue = ''; };
    try {
      const mulaiRekam = performance.now();
      const target = (frameChecklist.length ? frameChecklist : [frameIdx]).slice(0, paketAktif?.qty_cetak || 1);
      const daftarLive = susunDaftar('video_foto_live', target);
      await simpanSemuaMedia({ admin: a.admin, daftarLive, mulaiRekam,
        janjiVideo: buatVideoSemuaFrame().catch(err => { console.warn('Video gagal:', err); return []; }),
        janjiLive: rekamSemuaLive(daftarLive) });
    } finally {
      window.onbeforeunload = tahanHalaman;
      $('#sesiBaru').disabled = false;
      sibuk = false;
    }
  } catch (err) {
    muat();
    console.error(err);
    await alert(`Penyimpanan belum bisa dilanjutkan: ${err.message}. Coba lagi.`);
    location.reload();
  }
})();

/* ==================== pilih frame di awal & tombol Ubah Frame ==================== */
let memilihAwal = false;
const isiCariDasar = isiCari;
isiCari = () => {
  isiCariDasar();
  dlgFrame.querySelector('h3').innerHTML = memilihAwal ? 'Pilih <em>frame</em> kamu' : 'Ubah <em>frame</em>';
  dlgFrame.querySelectorAll('.judul-bagian').forEach(h => {   // ikon judul bagian
    h.textContent = h.textContent.replace('★ ', '');
    h.dataset.ik = h.textContent.startsWith('Sering') ? 'bintang' : h.textContent.startsWith('Frame') ? 'baru' : 'semua';
  });
  if (memilihAwal) tombolTutup.textContent = 'Mulai foto';
};
// kepala popup: logo, judul, dan keterangan
dlgFrame.querySelector('header').insertAdjacentHTML('afterbegin',
  '<img class="logo-frame" src="../img/logo_1.png" alt=""><div class="judul-frame"><p class="ket-frame">Tenang, frame masih bisa diubah nanti.</p></div>');
dlgFrame.querySelector('.judul-frame').prepend(dlgFrame.querySelector('h3'));

function pilihFrameAwal() {
  if (!sesi?.frames?.length) return Promise.resolve();
  const ket = dlgFrame.querySelector('.ket-frame');
  return new Promise(ok => {
    memilihAwal = true;
    ket.hidden = false;
    dlgFrame.addEventListener('close', () => {
      // ditutup tanpa mencentang: pakai frame yang sedang dilihat
      if (!frameChecklist.length) toggleCeklisFrame(lihatIdx, true);
      memilihAwal = false;
      ket.hidden = true;
      ok();
    }, { once: true });
    bukaCariFrame();
  });
}
dlgFrame.querySelector('.ket-frame').hidden = true;

// satu tombol: sebelum ada foto = ubah frame; sesudahnya = ubah frame atau selesai
const lanjutDenganFoto = $('#lanjut').onclick;
$('#lanjut').onclick = () => {
  if (sibuk || dijeda || fase !== 'berjalan') return;
  return foto.length ? lanjutDenganFoto() : bukaCariFrame();
};
setInterval(() => {
  const tombol = $('#lanjut'), simpul = tombol.lastChild;
  const teks = foto.length ? 'Ubah Frame / Selesai' : 'Ubah Frame';
  if (simpul.textContent.trim() !== teks) simpul.textContent = teks;
  tombol.disabled = sibuk || dijeda || fase !== 'berjalan';
}, 200);
/* ==================== editor di layar pratinjau + popup upload ==================== */
(() => {
  const isi = elHasil('.isi'), aside = isi.querySelector('aside'), header = elHasil('header');
  elHasil('.potong').hidden = elHasil('aside fieldset').hidden = elHasil('aside .info').hidden = true;
  const tEdit = elHasil('[data-a="edit"]');
  tEdit.dataset.a = 'teks';
  isi.insertAdjacentHTML('afterbegin', '<nav class="alur"><h4>Alur Slot Foto</h4><ol></ol><h5>Foto Cadangan</h5><div class="cadangan"></div></nav>');
  tEdit.insertAdjacentHTML('afterend', '<div class="wadah-teks" hidden></div>');
  header.querySelector('[data-a="bantuan"]').insertAdjacentHTML('beforebegin',
    '<button type="button" data-a="ubah">Ubah Frame</button><button type="button" data-a="retake">↺ Retake</button><button type="button" data-a="selesai">✓ Selesai</button>');
  const wadah = aside.querySelector('.wadah-teks'), panel = document.querySelector('#previewModal .modal-side'), asal = panel.parentNode;
  let slot = 0, modeTeks = false;
  const aktif = () => daftarHasil[posHasil].idx;

  function isiAlur() {
    const n = totalPose(sesi.frames[aktif()]);
    slot = Math.min(slot, n - 1);
    elHasil('.alur ol').innerHTML = Array.from({ length: n }, (_, s) => {
      const f = foto[slotMap[s]];
      return `<li><button type="button" data-slot="${s}" aria-pressed="${s === slot}">${f ? `<img src="${f.thumb}" alt="">` : '<i>+</i>'}Slot ${s + 1}<em>⠿</em></button></li>`;
    }).join('');
    elHasil('.cadangan').innerHTML = foto.map((f, i) => `<button type="button" data-foto="${i}"><img src="${f.thumb}" alt="">Foto ${i + 1}</button>`).join('');
    tandai();
  }
  async function pasang(s, i) {
    if (i >= 0) { const lain = slotMap.slice(0, totalPose()).indexOf(i); if (lain >= 0 && lain !== s) slotMap[lain] = slotMap[s] ?? -1; }
    slotMap[s] = i; slot = s;
    gambar(); await perbaruiHasil();
  }
  async function tukarDua(a, b) {
    const x = slotMap[a] ?? -1;
    slotMap[a] = slotMap[b] ?? -1; slotMap[b] = x; slot = b;
    gambar(); await perbaruiHasil();
  }
  function tutupTeks() {
    modeTeks = false; wadah.hidden = true; asal.append(panel);
    dlgHasil.classList.remove('mode-teks');
    tEdit.innerHTML = ikonHasil(IK.pena) + 'Edit Teks';
  }
  async function bukaTeks() {
    await bukaPopupPreview(); $('#previewModal').hidden = true;   // siapkan isi panel teks
    modeTeks = true; wadah.append(panel); wadah.hidden = false;
    dlgHasil.classList.add('mode-teks');
    tEdit.innerHTML = '✓ Selesai Edit Teks';
  }
  tutupTeks();
  dlgHasil.addEventListener('close', tutupTeks);
  bukaEdit = async i => {
    if (sibuk || !sesi?.frames?.length) return;
    if (!frameChecklist.length) return bukaCariFrame(true);
    if (i !== frameIdx) await pakai(i);
    const hasil = [];
    for (const idx of frameChecklist.slice(0, butuh())) hasil.push({ idx, url: gambarHasil(idx, await muatGambarFrame(idx)) });
    daftarHasil = hasil; dariEdit = true; slot = 0;
    aturZoomHasil(1); tampilHasil(Math.max(0, hasil.findIndex(x => x.idx === i)));
    if (!dlgHasil.open) dlgHasil.showModal();
  };
  let jeda;
  ['input', 'change', 'click'].forEach(ev => wadah.addEventListener(ev, () => {
    if (modeTeks) teksPilih = getAktifTextBox(aktif())?.id ?? null;
    clearTimeout(jeda); jeda = setTimeout(() => { if (dlgHasil.open) perbaruiHasil(); }, 200);
  }));

  const tampilDasar = tampilHasil;
  tampilHasil = i => {
    tampilDasar(i);
    if (aktif() !== frameIdx) { tutupTeks(); Promise.resolve(pakai(aktif())).then(isiAlur); } else isiAlur();
  };

  /* popup upload: pratinjau + potong tengah + versi cetak */
  document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgUpload" aria-label="Konfirmasi upload dan cetak">
    <div class="du-lihat"><div class="du-bingkai"><img alt="Pratinjau frame"><s></s><s></s><i></i><span>✂</span></div><p><button type="button" data-u="-1">‹</button><output></output><button type="button" data-u="1">›</button></p></div>
    <div class="du-opsi"><h3>Upload &amp; Cetak</h3>
      <button type="button" data-u="potong">✂ Potong Tengah (Bagi 2)</button>
      <b>Versi yang dicetak</b><button type="button" data-u="asli">Original</button><button type="button" data-u="filter"></button>
      <button type="button" data-u="batal">← Kembali</button><button type="button" data-u="ya">Ya, Upload &amp; Cetak</button></div></dialog>`);
  const du = $('#dlgUpload'), q = s => du.querySelector(s);
  function isiUpload() {
    const idx = aktif(), pakaiFilter = filterCetak(idx) !== 'normal';
    q('img').src = daftarHasil[posHasil].url;
    q('.du-bingkai').style.setProperty('--gbr', `url("${daftarHasil[posHasil].url}")`);
    animasiPotong(!!potongFrame[idx]);
    q('output').textContent = `Frame ${posHasil + 1} / ${daftarHasil.length}`;
    q('[data-u="potong"]').setAttribute('aria-pressed', !!potongFrame[idx]);
    q('[data-u="asli"]').setAttribute('aria-pressed', !pakaiFilter);
    const f = q('[data-u="filter"]');
    f.setAttribute('aria-pressed', pakaiFilter);
    f.disabled = filter === 'normal';
    f.textContent = filter === 'normal' ? 'Pilih filter dulu' : `Filter ${filter}`;
  }
  function animasiPotong(aktifkan) {
    const b = q('.du-bingkai');
    b.classList.remove('potong');
    if (aktifkan) { void b.offsetWidth; b.classList.add('potong'); }   // ulang dari awal
  }
  let memotong = false;
  du.addEventListener('cancel', e => { if (memotong) e.preventDefault(); });
  du.onclick = async e => {
    if (memotong) return;
    const a = e.target.closest('[data-u]')?.dataset.u;
    if (!a) return;
    if (a === 'batal') return du.close();
    if (a === 'ya') {
      const n = daftarHasil.findIndex(x => potongFrame[x.idx]);
      if (n >= 0) {   // putar animasi potong dulu, baru upload
        memotong = true;
        if (n !== posHasil) tampilHasil(n);
        isiUpload();
        await tunggu(2200);
        memotong = false;
      }
      du.close(); tersimpan = String(frameChecklist); simpanSnapshot(); return simpan(true); }
    if (a === '1' || a === '-1') tampilHasil(posHasil + Number(a));
    else if (a === 'potong') { potongFrame[aktif()] = !potongFrame[aktif()]; tampilHasil(posHasil); simpanSnapshot(); }
    else { versiCetak[aktif()] = a; await perbaruiHasil(); }
    isiUpload();
  };

  /* geser foto & teks langsung di pratinjau; slot terpilih diberi border */
  const kertas = elHasil('.kertas');
  kertas.insertAdjacentHTML('beforeend', '<b class="sorot" hidden></b><b class="sorot-teks" hidden><i></i></b>');
  elHasil('.alat').insertAdjacentHTML('afterend', `<div class="atur-foto"><label>Zoom foto <input type="range" min="0.4" max="3" step="0.05"></label>
    <button type="button" data-a="tukar">⇄ Tukar</button><button type="button" data-a="reset">Reset</button><button type="button" data-a="hapus">Hapus</button></div>
    <p class="petunjuk-geser">Ketuk foto lalu geser untuk mengatur posisinya di frame.</p>`);
  const sorot = kertas.querySelector('.sorot'), zoomFoto = elHasil('.atur-foto input');
  let seret = null, gbrFrame = null, antre = false, tukar = false, teksPilih = null;
  const sorotTeks = kertas.querySelector('.sorot-teks');
  const kotak = (el, k) => Object.assign(el.style, { left: `${k.x * 100}%`, top: `${k.y * 100}%`, width: `${k.w * 100}%`, height: `${k.h * 100}%` });
  function tandaiTeks() {
    const b = getTextBoxes(aktif()).find(t => t.id === teksPilih);
    sorotTeks.hidden = !b;
    if (b) { kotak(sorotTeks, b); sorot.hidden = true; }
  }
  dlgHasil.addEventListener('close', () => { teksPilih = null; });
  const fotoSlot = () => foto[slotMap[slot]];
  function tandai() {
    const k = daftarSlot(sesi.frames[aktif()]).find(x => x.pose === slot);
    sorot.hidden = !k;
    if (k) Object.assign(sorot.style, { left: `${k.x * 100}%`, top: `${k.y * 100}%`, width: `${k.w * 100}%`, height: `${k.h * 100}%` });
    elHasil('.atur-foto').classList.toggle('kosong', !fotoSlot());
    zoomFoto.value = fotoSlot()?.z || 1;
    elHasil('[data-a="tukar"]').setAttribute('aria-pressed', tukar);
    tandaiTeks();
  }
  function lukisCepat() {
    if (antre || !gbrFrame) return;
    antre = true;
    requestAnimationFrame(() => {
      antre = false;
      const url = daftarHasil[posHasil].url = gambarHasil(aktif(), gbrFrame);
      kertas.querySelectorAll('img').forEach(im => { im.src = url; });
    });
  }
  const titik = e => { const r = kertas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const kena = (k, [x, y]) => x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h;
  kertas.addEventListener('dragstart', e => e.preventDefault());
  kertas.addEventListener('pointerdown', async e => {
    e.stopPropagation(); e.preventDefault();
    if (!e.isPrimary) return;
    kertas.setPointerCapture(e.pointerId);
    const p = titik(e), teks = [...getTextBoxes(aktif())].reverse().find(b => kena(b, p));
    if (teks) {
      aktifTextIdByFrame[aktif()] = teks.id;
      if (modeTeks) syncKotakTeksUIFromBox();
      seret = { teks, p, x: teks.x, y: teks.y, cx: e.clientX, cy: e.clientY };
      teksPilih = teks.id; tandaiTeks();
    } else {
      const hit = daftarSlot(sesi.frames[aktif()]).find(k => kena(k, p));
      teksPilih = null; sorotTeks.hidden = true;
      if (!hit) return tandai();
      if (tukar && hit.pose !== slot) {
        const a = slotMap[slot] ?? -1;
        slotMap[slot] = slotMap[hit.pose] ?? -1; slotMap[hit.pose] = a;
        tukar = false; slot = hit.pose; gambar(); return perbaruiHasil();
      }
      slot = hit.pose; isiAlur();
      if (fotoSlot()) seret = { f: fotoSlot(), x: e.clientX, y: e.clientY, ox: fotoSlot().x, oy: fotoSlot().y };
    }
    gbrFrame = await muatGambarFrame(aktif());
  });
  kertas.addEventListener('pointermove', e => {
    if (!seret) return;
    if (seret.teks) {
      const [x, y] = titik(e), b = seret.teks;
      b.x = Math.max(0, Math.min(1 - b.w, seret.x + x - seret.p[0]));
      b.y = Math.max(0, Math.min(1 - b.h, seret.y + y - seret.p[1]));
      tandaiTeks();
      if (modeTeks) syncKotakTeksUIFromBox();
    } else {
      const asal = daftarSlot(sesi.frames[aktif()]).find(k => k.pose === slot);
      if (tarik?.bayang || !kena(asal, titik(e))) {
        if (!tarik) {
          seret.f.x = seret.ox; seret.f.y = seret.oy; lukisCepat();
          tarik = { slot };
          mulaiBayang(seret.f.thumb);
        }
        return gerakTarik(e);
      }
      seret.f.x = batas(seret.f.x + (e.clientX - seret.x) / 150);
      seret.f.y = batas(seret.f.y + (e.clientY - seret.y) / 150);
      seret.x = e.clientX; seret.y = e.clientY;
    }
    lukisCepat();
  });
  const lepas = e => {
    e.stopPropagation(); if (!seret) return;
    const d = seret; seret = null;
    if (tarik?.bayang) { if (e.type === 'pointerup') jatuhkan(e); else buangTarik(); return; }
    if (d.teks && !modeTeks && e.type === 'pointerup' && Math.hypot(e.clientX - d.cx, e.clientY - d.cy) < 8) {
      return bukaTeks().then(() => {
        teksPilih = d.teks.id; aktifTextIdByFrame[aktif()] = teksPilih;
        syncKotakTeksUIFromBox(); tandaiTeks();
        wadah.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    }
    gambar(); perbaruiHasil();
  };
  kertas.addEventListener('pointerup', lepas);
  kertas.addEventListener('pointercancel', lepas);
  zoomFoto.oninput = async () => {
    const f = fotoSlot(); if (!f) return;
    f.z = Number(zoomFoto.value);
    gbrFrame = await muatGambarFrame(aktif()); lukisCepat();
  };
  zoomFoto.onchange = () => { gambar(); perbaruiHasil(); };

  /* seret slot: gambar ikut jari, lalu meluncur ke slot tujuan */
  let tarik = null;
  const alur = elHasil('.alur');
  const skalaLayar = () => Number(document.documentElement.style.zoom) || 1;
  const taruhBayang = (x, y) => Object.assign(tarik.bayang.style, { left: `${x / skalaLayar()}px`, top: `${y / skalaLayar()}px` });
  const buangTarik = () => {
    tarik?.bayang?.remove();
    dlgHasil.querySelectorAll('.tujuan,.asal').forEach(el => el.classList.remove('tujuan', 'asal'));
    sorotTujuan.hidden = true; tarik = null;
  };
  kertas.insertAdjacentHTML('beforeend', '<b class="sorot-tujuan" hidden></b>');
  const sorotTujuan = kertas.querySelector('.sorot-tujuan');
  function mulaiBayang(gbr) {
    tarik.bayang = Object.assign(document.createElement('img'), { src: gbr, className: 'bayang-seret', alt: '' });
    dlgHasil.append(tarik.bayang);
  }
  function tujuanDi(e) {   // slot di bawah jari: dari daftar atau dari pratinjau
    const tombol = document.elementFromPoint(e.clientX, e.clientY)?.closest('.alur [data-slot]');
    if (tombol) return { s: +tombol.dataset.slot, el: tombol };
    const k = daftarSlot(sesi.frames[aktif()]).find(x => kena(x, titik(e)));
    return k ? { s: k.pose, k } : null;
  }
  function gerakTarik(e) {
    taruhBayang(e.clientX, e.clientY);
    dlgHasil.querySelectorAll('.tujuan').forEach(el => el.classList.remove('tujuan'));
    const t = tujuanDi(e);
    t?.el?.classList.add('tujuan');
    sorotTujuan.hidden = !t?.k;
    if (t?.k) kotak(sorotTujuan, t.k);
  }
  async function jatuhkan(e) {
    const d = tarik, t = tujuanDi(e);
    if (!t || t.s === d.slot) return buangTarik();
    const r = (t.el || sorotTujuan).getBoundingClientRect();
    tarik = null;
    d.bayang.classList.add('meluncur');
    Object.assign(d.bayang.style, { left: `${(r.left + r.width / 2) / skalaLayar()}px`, top: `${(r.top + r.height / 2) / skalaLayar()}px` });
    await tunggu(260);
    tarik = d; buangTarik();
    if (d.foto !== undefined) await pasang(t.s, d.foto); else await tukarDua(d.slot, t.s);
    alur.querySelector(`[data-slot="${t.s}"] img`)?.animate([{ scale: .4 }, { scale: 1.2 }, { scale: 1 }], { duration: 350 });
  }
  alur.addEventListener('dragstart', e => e.preventDefault());
  alur.addEventListener('pointerdown', e => {
    const el = e.target.closest('[data-slot],[data-foto]');
    if (!el || !e.isPrimary) return;
    const slotAsal = el.dataset.slot !== undefined ? +el.dataset.slot : undefined;
    const fotoAsal = el.dataset.foto !== undefined ? +el.dataset.foto : undefined;
    if (!foto[fotoAsal ?? slotMap[slotAsal]]) return;
    tarik = { el, slot: slotAsal, foto: fotoAsal, x: e.clientX, y: e.clientY };
  });
  dlgHasil.addEventListener('pointermove', e => {
    if (!tarik || !e.isPrimary) return;
    if (!tarik.bayang) {
      if (Math.hypot(e.clientX - tarik.x, e.clientY - tarik.y) < 6) return;
      mulaiBayang(foto[tarik.foto ?? slotMap[tarik.slot]].thumb);
      tarik.el.classList.add('asal');
    }
    gerakTarik(e);
  });
  dlgHasil.addEventListener('pointerup', e => { if (tarik) tarik.bayang ? jatuhkan(e) : buangTarik(); });
  dlgHasil.addEventListener('pointercancel', buangTarik);
  dlgHasil.addEventListener('close', buangTarik);

  /* cubit dua jari di pratinjau = zoom */
  const area = elHasil('.panggung');
  let jarak = 0, zoomAwal = 1;
  const rentang = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  area.addEventListener('touchstart', e => {
    if (e.touches.length !== 2) return;
    if (seret?.f) { seret.f.x = seret.ox; seret.f.y = seret.oy; lukisCepat(); }
    seret = null; buangTarik();
    jarak = rentang(e.touches); zoomAwal = zoomHasil;
  }, { passive: true });
  area.addEventListener('touchmove', e => {
    if (e.touches.length !== 2 || !jarak) return;
    e.preventDefault();
    aturZoomHasil(zoomAwal * rentang(e.touches) / jarak);
  }, { passive: false });
  area.addEventListener('touchend', e => { if (e.touches.length < 2) jarak = 0; });
  area.addEventListener('wheel', e => {   // cubit di touchpad laptop
    if (!e.ctrlKey) return;
    e.preventDefault();
    aturZoomHasil(zoomHasil - e.deltaY / 200);
  }, { passive: false });

  /* panel teks: isi teks paling atas, Hapus Kotak di sebelah Tambah */
  $('#textEditorForm').prepend($('#txtCaption').closest('label'));
  const tambah = panel.querySelector('.text-box-head button'), grup = document.createElement('span');
  grup.className = 'grup-teks';
  tambah.before(grup);
  grup.append(tambah, panel.querySelector('[onclick="hapusKotakTeksAktif()"]'));

  const klikDasar = dlgHasil.onclick;
  dlgHasil.onclick = async e => {
    const t = e.target.closest('[data-a],[data-slot],[data-foto]');
    if (!t) return klikDasar(e);
    const d = t.dataset;
    if (d.slot) {
      if (tukar && +d.slot !== slot) { tukar = false; return tukarDua(slot, +d.slot); }
      teksPilih = null; slot = +d.slot; return isiAlur();
    }
    if (d.foto) return pasang(slot, +d.foto);
    if (d.a === 'teks' || d.a === 'selesai') teksPilih = null;
    if (d.a === 'teks') return modeTeks ? (tutupTeks(), perbaruiHasil()) : bukaTeks();
    if (d.a === 'selesai') { tutupTeks(); if (dariEdit) { dlgHasil.close(); return gambar(); } return perbaruiHasil(); }
    if (d.a === 'tukar') { tukar = !tukar; return tandai(); }
    if (d.a === 'hapus') return pasang(slot, -1);
    if (d.a === 'reset') { const f = fotoSlot(); if (f) Object.assign(f, netral); gambar(); return perbaruiHasil(); }
    if (d.a === 'ubah') { dlgHasil.close(); return bukaPilihCetak(); }
    if (d.a === 'retake') {
      pilihSlotIdx = slot; if (slotMap[slot] >= 0) pilihFotoIdx = slotMap[slot];
      dlgHasil.close(); return retakeFotoTerpilih();
    }
    if (d.a === 'upload') { isiUpload(); return du.showModal(); }
    return klikDasar(e);
  };
})();
/* ==================== zoom layar ==================== */
(() => {
  const KUNCI = 'ay_zoom_layar';
  let z = Number(localStorage.getItem(KUNCI)) || 1;
  const html = '<span class="zoom-layar" title="Zoom layar"><button type="button" data-z="-1" aria-label="Perkecil layar">−</button><button type="button" data-z="0" aria-label="Kembalikan ke 100%"></button><button type="button" data-z="1" aria-label="Perbesar layar">+</button></span>';
  document.querySelector('#s2 .top-actions').insertAdjacentHTML('afterbegin', html);
  document.querySelector('#dlgHasil header [data-a="ubah"]').insertAdjacentHTML('beforebegin', html);
  function atur(n) {
    z = Math.round(Math.max(.6, Math.min(1.5, n)) * 10) / 10;
    document.documentElement.style.zoom = z;
    document.documentElement.style.setProperty('--zl', z);
    document.querySelectorAll('[data-z="0"]').forEach(b => { b.textContent = `${Math.round(z * 100)}%`; });
    localStorage.setItem(KUNCI, z);
  }
  document.addEventListener('click', e => {
    const d = e.target.closest('[data-z]')?.dataset.z;
    if (d !== undefined) atur(d === '0' ? 1 : z + d * .1);
  }, true);
  atur(z);
})();
/* ==================== tanda tidak ada internet ==================== */
(() => {
  const tanda = document.createElement('div');
  tanda.textContent = 'Tidak ada internet. Foto disimpan di HP, jangan tutup aplikasi.';
  tanda.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;padding:8px;background:#b91c1c;color:#fff;text-align:center;font-size:14px;pointer-events:none';
  document.body.append(tanda);
  const cek = () => { tanda.hidden = navigator.onLine; };
  addEventListener('online', cek); addEventListener('offline', cek); cek();
})();

/* ==================== video sesi: semua foto bergantian, 10 detik ==================== */
let videoCepat = null;
function buatVideoCepat() {
  return videoCepat ||= (async () => {
    if (!window.MediaRecorder || !foto.length) return null;
    const c = document.createElement('canvas');
    c.width = 1280; c.height = Math.round(1280 * foto[0].c.height / foto[0].c.width / 2) * 2;
    const lukis = lukisBergantian(c.getContext('2d'), foto.map(f => f.c));
    lukis(0);
    const mime = ['video/mp4', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
    return rekamKanvas(c, lukis, 10000, mime, 6000000);
  })();
}

/* kirim ulang unggahan yang tertunda selama sesi (antre() sendiri mencegah dobel) */
const kirimTertunda = () => { if (navigator.onLine && kode && fase === 'berjalan') foto.forEach(antreFoto); };
setInterval(kirimTertunda, 10000);
addEventListener('online', () => setTimeout(kirimTertunda, 2000));

/* mode admin: tiap sesi punya nomor folder sendiri, tetap sama walau halaman dimuat ulang */
let janjiAdm = null;
const apiTanpaAdm = api;
api = async (action, data = {}, token = '') => {
  if (action === 'sesi') janjiAdm = null;
  if (modeAdminTanpaTimer && ['siapkanFolder', 'unggah', 'simpan'].includes(action)) {
    janjiAdm ||= (async () => {
      let v = await ambil('adm').catch(() => null);
      if (!v) {
        v = new Date(Date.now() + 7 * 3600000).toISOString().replace(/\D/g, '').slice(0, 17);   // jam WIB
        await taruh('adm', v).catch(() => {});
      }
      return v;
    })();
    data = { ...data, adm: await janjiAdm };
  }
  return apiTanpaAdm(action, data, token);
};

/* ==================== pratinjau lokal & animasi penyimpanan ==================== */
const liveLokal = new Map();
let folderSimpan = '';
function tampilPratinjau(media) {
  if (!$('#s4 .ay-footer')) return;
  const ada = new Set(media.map(m => m.nama));
  tampilMedia([...media, ...[...liveLokal.values()].filter(m => !ada.has(m.nama))]);
}
function pratinjauLive(media) {
  foto.forEach(async (f, i) => {
    try {
      if (!(await f.live)) return;
      const blob = await f.live, nama = `live_${i + 1}`;
      if (!blob) return;
      liveLokal.set(nama, { nama, label: `Live Foto ${i + 1}`, blob });
      tampilPratinjau(media);
    } catch (err) { console.warn('Pratinjau live gagal:', err.message); }
  });
}
// satu indikator saja: bar oranye + satu baris status
function tahapSimpan(n, pesan) {
  const status = $('#statusMedia');
  $('#cobaSimpan')?.remove();
  if (n >= 0 && n < 2) {
    if (!$('#barProses')) status.insertAdjacentHTML('afterend', htmlBar('barProses'));
    isiBar($('#barProses'), [5, 15][n], `${[5, 15][n]}% Menyimpan`);
  }
  status.textContent = ['QR siap di-scan. Menyiapkan foto…', 'Menyimpan hasil foto…', 'Mengunggah ke Google Drive…',
    'Memverifikasi penyimpanan…', '✅ Semua foto berhasil disimpan!'][n] || `⚠️ ${pesan}`;
  if (n === -1) {
    status.insertAdjacentHTML('afterend', '<button type="button" id="cobaSimpan">Coba lagi</button>');
    $('#cobaSimpan').onclick = () => { window.onbeforeunload = null; location.reload(); };
  }
}
async function verifikasiSimpan() {
  if (!folderSimpan) return tahapSimpan(4);
  tahapSimpan(3);
  try {
    const daftar = await api('galeri', { id: folderSimpan });
    if (daftar.filter(f => f.nama.startsWith('raw_')).length < foto.length) throw new Error('ada foto yang belum ada di Drive');
    tahapSimpan(4);
  } catch (err) { tahapSimpan(-1, `Belum terverifikasi: ${err.message}`); }
}

/* layar simpan: tanpa panel gelap, bar langsung di bagian gambar */
document.head.insertAdjacentHTML('beforeend', `<style>
#selesai .hasil-kanan{position:absolute!important;inset:0!important;width:auto!important;height:auto!important;box-sizing:border-box;padding-bottom:110px!important}
#selesai .proses-kiri{position:absolute!important;inset:auto 0 12px 0!important;margin:0 auto!important;width:min(440px,92vw)!important;height:auto!important;min-height:0!important;padding:10px 16px!important;border-radius:16px;background:#0b1530e6!important;z-index:2}
#selesai .proses-kiri .judul,#selesai .proses-kiri ol{display:none!important}
</style>`);