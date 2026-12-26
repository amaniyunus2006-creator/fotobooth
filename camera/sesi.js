// Siklus sesi: siap → memulai → berjalan ⇄ jeda → menyimpan → selesai
// Dimuat SETELAH javascript.js
const KUNCI_SESI = 'ay_cam_sesi';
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
  if (modeAdminTanpaTimer) {       // belum punya folder: siapkan GIF dulu supaya cepat saat selesai
    f.live?.then(b => b && gifDari(f)).catch(console.warn);
    return;
  }
  const id = idFoto.get(f), k = kode;
  antre('raw:' + id, async () => {
    if (!foto.includes(f)) return false; // sudah di-retake / dihapus
    await api('unggah', { kode: k, jenis: 'raw', id, mime: 'image/jpeg', data: f.c.toDataURL('image/jpeg', .9).split(',')[1] });
  });
  // semua foto live langsung dikirim
  if (f.live) antre('live:' + id, async () => {
    if (!foto.includes(f) || !(await f.live)) return false;
    await gifDari(f);
    await api('unggah', { kode: k, jenis: 'live', id, mime: f.gif.type.split(';')[0], data: await keBase64(f.gif) });
  });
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
      taruh('foto:' + id, { img: f.c.toDataURL('image/jpeg', .92), thumb: f.thumb }).catch(gagal);
    }
    if (f.live && !liveTersimpan.has(f)) {
      liveTersimpan.add(f);
      f.live.then(blob => blob && taruh('live:' + idFoto.get(f), { blob, bingkai: f.hasilLive.bingkai })).catch(gagal);
    }
  });
  foto.forEach(antreFoto);
  const state = { kode, ids: foto.map(f => idFoto.get(f)), atur: foto.map(f => ({ z: f.z, x: f.x, y: f.y })),
    slotMap, frameIdx, frameChecklist, filter, filterDipilih, textBoxesByFrame, aktifTextIdByFrame, per: ringkasAtur() };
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
    const f = { c, thumb: rec.thumb, ...s.atur[i] };
    idFoto.set(f, s.ids[i]);
    const live = await ambil('live:' + s.ids[i]);
    if (live) { f.live = Promise.resolve(live.blob); f.hasilLive = { bingkai: live.bingkai, foto: f }; liveTersimpan.add(f); }
    posisiLama.set(i, hasil.push(f) - 1);
  }
  foto = hasil;
  textBoxesByFrame = s.textBoxesByFrame; aktifTextIdByFrame = s.aktifTextIdByFrame;
  if (s.filterDipilih?.length) {
    filterDipilih = s.filterDipilih; filter = s.filter;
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

async function bersihkanSesi() {
  clearInterval(jamDenyut);
  localStorage.removeItem(KUNCI_SESI);
  sidikState = '';
  diantre.clear();   // 'terunggah' dipertahankan untuk kiriman yang masih jalan
  await idb('readwrite', s => s.clear()).catch(console.warn);
}

function mulaiSinkron() {
  fase = 'berjalan';
  dijeda = false;
  simpanSisa();
  clearInterval(jamDenyut);
  if (modeAdminTanpaTimer) return;
  buatFolder();   // tanpa await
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
  if (!lama) return;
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