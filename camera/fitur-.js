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
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgCetak" class="dlg-frame"><header><h3>Pilih frame yang dicetak</h3><small></small></header>
  <div class="kartu-grid"></div><footer><button type="button" data-a="kembali">Kembali</button><button type="button" data-a="atur">Atur isi frame</button>
  <button type="button" data-a="utama"></button></footer></dialog>`);
const dlgCetak = $('#dlgCetak'), tb = a => dlgCetak.querySelector(`[data-a="${a}"]`);
let tersimpan = '', bukaLagi = false, sudahDitawarkan = false;
const butuh = () => Math.min(paketAktif?.qty_cetak || 1, sesi.frames.length);
const ikon = d => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="${d}"/></svg>`;

function isiPilihCetak() {
  const wadah = dlgCetak.querySelector('.kartu-grid'), y = wadah.scrollTop, n = frameChecklist.length;
  wadah.innerHTML = sesi.frames.map((f, i) => kartuFrame(f, i).replace(/onclick="pilihFrame\(\d+\)"/, `onclick="tandaiCetak(${i})"`)).join('');
  wadah.scrollTop = y;
  const sama = tersimpan === String(frameChecklist);
  dlgCetak.querySelector('small').textContent = `Dipilih ${n} (maks. ${butuh()})${sama ? ' • tersimpan ✓' : ''}`;
  tb('utama').disabled = n < 1 || n > butuh();
  tb('utama').innerHTML = sama && n ? `Lanjut ${ikon('M5 12h14M13 6l6 6-6 6')}` : `${ikon('M5 3h11l3 3v15H5zM8 3v5h7M8 21v-7h8v7')} Simpan`;
  tb('kembali').hidden = habis();
}
async function tandaiCetak(i) { toggleCeklisFrame(i, !frameChecklist.includes(i)); await pakai(i); renderDaftarFrame(); }
function bukaPilihCetak() {
  if (sibuk || dijeda || fase !== 'berjalan' || !foto.length) return;
  isiPilihCetak();
  if (!dlgCetak.open) dlgCetak.showModal();
}
dlgCetak.addEventListener('cancel', e => { if (habis()) e.preventDefault(); });
tb('kembali').onclick = () => dlgCetak.close();
tb('utama').onclick = () => {
  if (tersimpan === String(frameChecklist)) return simpan(true);
  tersimpan = String(frameChecklist); simpanSnapshot(); isiPilihCetak();
};
tb('atur').onclick = async () => {
  dlgCetak.close(); bukaLagi = true;
  if (frameChecklist.length && !frameChecklist.includes(frameIdx)) await pakai(frameChecklist[0]);
  bukaPopupPreview();
};
$('#lanjut').onclick = bukaPilihCetak;
const simpanAsli = simpan;
simpan = paksa => {
  if (paksa) { if (!frameChecklist.length) frameChecklist = [frameIdx]; bukaLagi = false; dlgCetak.close(); $('#previewModal').hidden = true; }
  return simpanAsli(paksa);
};
const renderFrameDasar = renderDaftarFrame;
renderDaftarFrame = () => { renderFrameDasar(); if (dlgCetak.open) isiPilihCetak(); };
setInterval(() => {
  document.body.classList.toggle('habis', habis());
  if (dlgCetak.open) dlgCetak.querySelector('h3').textContent = habis() ? $('#paketInfo').textContent : 'Pilih frame yang dicetak';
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
  if (bukaLagi) { bukaLagi = false; bukaPilihCetak(); }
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
  hasil.forEach(c => { n[c.frame] = (n[c.frame] || 0) + 1; });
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
tombolFrame.innerHTML = svg('M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z') + 'Pilih Frame';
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