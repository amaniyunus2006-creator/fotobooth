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