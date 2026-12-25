// Editor frame AY Studio. Muat setelah fonts.js, sebelum javascript.js.
let kotak = [], terpilih = -1, drag = null, riwayat = [], maju = [];
let img = new Image(), gambarBaru, driveFrames = [], frameAktifId = null, pratinjau = false;

const getCanvas = () => $('#cv');
const batas = (v, a, b) => Math.max(a, Math.min(b, v));

function fontDefault() {
  const v = (id, d) => $(id)?.value ?? d;
  return { family: v('#f-family', AY_FONTS[0].family), size: Number(v('#f-size', 22)), color: v('#f-color', '#ffffff'),
    style: v('#f-style', 'normal'), align: v('#f-align', 'left'), pos: v('#f-pos', 'bottom'),
    dateFmt: v('#f-datefmt', 'datetime'), caption: v('#f-caption', '') };
}
const buatSlot = (x, y, w, h, font, r = 0) => ({ x, y, w, h, r, font: { ...fontDefault(), ...font } });

// Simpan keadaan sebelum diubah, untuk undo
function catat() { riwayat.push(JSON.stringify(kotak)); if (riwayat.length > 50) riwayat.shift(); maju = []; }
function pulihkan(dari, ke) {
  if (!dari.length) return;
  ke.push(JSON.stringify(kotak));
  kotak = JSON.parse(dari.pop());
  terpilih = Math.min(terpilih, kotak.length - 1);
  segarkan();
}
const undo = () => pulihkan(riwayat, maju), redo = () => pulihkan(maju, riwayat);

function segarkan() { sinkUIFromSlot(); lukis(); renderDaftarSlot(); }

function normalisasiSlots(raw) {
  if (!Array.isArray(raw)) return [];
  const semuaSlot = typeof aturPose === 'function' ? aturPose(raw) : raw.map((s, i) => ({ ...s, pose: s.pose ?? i }));
  const asli = semuaSlot.filter((s, i) => semuaSlot.findIndex(o => o.pose === s.pose) === i);
  $('#ganda').checked = asli.length < semuaSlot.length;
  return asli.map(s => buatSlot(s.x, s.y, s.w, s.h, s.font, s.r));
}

async function muatDaftarFrame() { driveFrames = await call('frames'); tampilDaftarFrame(); }
function tampilDaftarFrame() {
  const q = ($('#cari')?.value || '').toLowerCase();
  $('#lf').textContent = `${driveFrames.length} frame di Drive`;
  $('#drive-frames').innerHTML = driveFrames.map((f, i) => String(f.nama_frame).toLowerCase().includes(q) ?
    `<button type="button" class="thumb ${(f.id_frame || f.nama_frame) === frameAktifId ? 'on' : ''}" onclick="pilihFrameDrive(${i})"><img src="${esc(f.gambar)}" alt=""><span>${esc(f.nama_frame)}</span></button>` : '').join('');
}

function muatGambar(src, selesai) {
  img = new Image();
  img.onload = () => {
    const cv = getCanvas();
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    riwayat = []; maju = [];
    selesai(); segarkan();
  };
  img.src = src;
}
function pilihFrameDrive(i) {
  const f = driveFrames[i];
  frameAktifId = f.id_frame || f.nama_frame; gambarBaru = null;
  $('#fn').value = f.nama_frame || '';
  muatGambar(f.gambar, () => { kotak = normalisasiSlots(f.slots); terpilih = kotak.length ? 0 : -1; });
  tampilDaftarFrame();
}

function titik(e) {
  const r = getCanvas().getBoundingClientRect();
  let x = batas((e.clientX - r.left) / r.width, 0, 1), y = batas((e.clientY - r.top) / r.height, 0, 1);
  if ($('#snap').checked) { x = Math.round(x * 50) / 50; y = Math.round(y * 50) / 50; }
  return [x, y];
}

function bindFrameEvents() {
  const cv = getCanvas();
  if (!cv) return;
  $('#f-family').innerHTML = AY_FONTS.map(f => `<option value="${esc(f.family)}">${esc(f.nama)}</option>`).join('');
  document.fonts?.addEventListener('loadingdone', lukis);
  $('#ff').onchange = e => {
    const file = e.target.files[0];
    if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      frameAktifId = null; gambarBaru = r.result; $('#ganda').checked = false;
      muatGambar(r.result, () => { kotak = []; terpilih = -1; });
    };
    r.readAsDataURL(file);
  };
  cv.onpointerdown = e => {
    const [px, py] = titik(e), k = kotak[terpilih];
    cv.setPointerCapture(e.pointerId);
    catat();
    if (k) for (const cx of [k.x, k.x + k.w]) for (const cy of [k.y, k.y + k.h])
      if (Math.abs(px - cx) < .035 && Math.abs(py - cy) < .025) {
        drag = { mode: 'ubah', ax: cx === k.x ? k.x + k.w : k.x, ay: cy === k.y ? k.y + k.h : k.y };
        return;
      }
    const hit = kotak.findLastIndex(k => px >= k.x && px <= k.x + k.w && py >= k.y && py <= k.y + k.h);
    if (hit >= 0) { terpilih = hit; drag = { mode: 'geser', dx: px - kotak[hit].x, dy: py - kotak[hit].y }; segarkan(); }
    else drag = { mode: 'baru', ax: px, ay: py };
  };
  cv.onpointermove = e => {
    if (!drag || drag.mode === 'baru') return;
    const [px, py] = titik(e), k = kotak[terpilih];
    if (drag.mode === 'geser') { k.x = batas(px - drag.dx, 0, 1 - k.w); k.y = batas(py - drag.dy, 0, 1 - k.h); }
    else Object.assign(k, { x: Math.min(px, drag.ax), y: Math.min(py, drag.ay), w: Math.max(.05, Math.abs(px - drag.ax)), h: Math.max(.03, Math.abs(py - drag.ay)) });
    lukis();
  };
  cv.onpointerup = e => {
    if (drag?.mode === 'baru') {
      const [x, y] = titik(e), w = Math.abs(x - drag.ax), h = Math.abs(y - drag.ay);
      if (w > .03 && h > .03) { kotak.push(buatSlot(Math.min(x, drag.ax), Math.min(y, drag.ay), w, h)); terpilih = kotak.length - 1; }
    }
    if (riwayat.at(-1) === JSON.stringify(kotak)) riwayat.pop();
    drag = null; segarkan();
  };
  lukis(); renderDaftarSlot();
}

function semua() {
  const asli = kotak.map((k, pose) => ({ ...k, pose }));
  return $('#ganda').checked ? [...asli, ...asli.map(k => ({ ...k, x: k.x + .5 }))] : asli;
}

function lukis(bersih = pratinjau) {
  const cv = getCanvas();
  if (!cv) return;
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, list = semua();
  const kotakPath = k => { g.beginPath(); g.roundRect(k.x * W, k.y * H, k.w * W, k.h * H, k.r || 0); };
  g.clearRect(0, 0, W, H);
  list.forEach(k => { kotakPath(k); g.fillStyle = '#e4e4ee'; g.fill(); });
  if (img.complete && img.naturalWidth) g.drawImage(img, 0, 0, W, H);
  list.forEach((k, i) => {
    gambarTeksSlot(g, k, W, H);
    if (bersih) return;
    const sel = i === terpilih;
    g.save();
    g.strokeStyle = '#4f46e5'; g.lineWidth = W / (sel ? 220 : 500);
    kotakPath(k); g.stroke();
    g.fillStyle = '#4f46e5'; g.font = `bold ${W / 40}px sans-serif`;
    if ($('#nomor').checked) g.fillText(`Pose #${k.pose + 1}`, k.x * W + W / 80, k.y * H + W / 30);
    if (sel) for (const x of [k.x, k.x + k.w]) for (const y of [k.y, k.y + k.h]) g.fillRect(x * W - W / 100, y * H - W / 100, W / 50, W / 50);
    g.restore();
  });
  $('#info-kotak').textContent = `Kotak: ${kotak.length}, terpilih: ${terpilih >= 0 ? '#' + (terpilih + 1) : '-'}`;
}

function renderDaftarSlot() {
  const cv = getCanvas();
  $('#slot-list').innerHTML = kotak.map((k, i) => `<div class="row ${i === terpilih ? 'on' : ''}" onclick="pilihKotak(${i})"><span><b>Pose ${i + 1}</b><br><small>x ${Math.round(k.x * cv.width)}, y ${Math.round(k.y * cv.height)}, ${Math.round(k.w * cv.width)}×${Math.round(k.h * cv.height)}</small></span><button type="button" onclick="event.stopPropagation();hapusKotak(${i})">Hapus</button></div>`).join('') || '<p>Belum ada kotak. Seret di atas frame atau pilih preset.</p>';
}

function pilihKotak(i) { terpilih = i; segarkan(); }
function tambahKotakDefault() {
  catat();
  const k = kotak[terpilih];
  kotak.push(k ? buatSlot(k.x, Math.min(k.y + k.h + .02, 1 - k.h), k.w, k.h, k.font, k.r) : buatSlot(.1, .1, .8, .2));
  pilihKotak(kotak.length - 1);
}
function hapusKotak(i) { if (i < 0) return; catat(); kotak.splice(i, 1); terpilih = Math.min(i, kotak.length - 1); segarkan(); }
const hapusKotakTerpilih = () => hapusKotak(terpilih);
function hapusSemuaKotak() { if (!kotak.length || !confirm('Hapus semua kotak?')) return; catat(); kotak = []; terpilih = -1; segarkan(); }

function preset(kolom, baris, lebar = .8, tinggi = .82) {
  if (kotak.length && !confirm('Ganti semua kotak dengan preset?')) return;
  catat();
  const w = lebar / kolom - .02, h = tinggi / baris - .02;
  kotak = Array.from({ length: kolom * baris }, (_, i) => buatSlot((1 - lebar) / 2 + (i % kolom) * (w + .02), .05 + Math.floor(i / kolom) * (h + .02), w, h));
  pilihKotak(0);
}

function rapikan(mode) {
  const k = kotak[terpilih];
  if (!k) return alert('Pilih kotak dulu');
  catat();
  if (mode === 'kiri') kotak.forEach(o => (o.x = Math.min(k.x, 1 - o.w)));
  if (mode === 'tengah') kotak.forEach(o => (o.x = (($('#ganda').checked ? .5 : 1) - o.w) / 2));
  if (mode === 'sebar' && kotak.length > 2) {
    const urut = [...kotak].sort((a, b) => a.y - b.y), awal = urut[0].y, akhir = urut.at(-1).y + urut.at(-1).h;
    const jarak = (akhir - awal - urut.reduce((t, o) => t + o.h, 0)) / (urut.length - 1);
    let y = awal;
    urut.forEach(o => { o.y = y; y += o.h + jarak; });
  }
  if (mode === 'rasio') { const cv = getCanvas(); kotak.forEach(o => { o.h = o.w * cv.width * .75 / cv.height; o.y = Math.min(o.y, 1 - o.h); }); }
  segarkan();
}

function sinkUIFromSlot() {
  const k = kotak[terpilih];
  if (!k) return;
  for (const [id, key] of [['family', 'family'], ['size', 'size'], ['color', 'color'], ['style', 'style'], ['align', 'align'], ['pos', 'pos'], ['datefmt', 'dateFmt'], ['caption', 'caption']]) $('#f-' + id).value = k.font[key];
  $('#radius').value = k.r;
}
function terapkan(ubah) {
  catat();
  ($('#f-apply-all').checked ? kotak : kotak.filter((_, i) => i === terpilih)).forEach(ubah);
  lukis();
}
function syncFontDariUI() { const cfg = fontDefault(); terapkan(k => (k.font = { ...cfg })); }
function ubahRadius(v) { terapkan(k => (k.r = Number(v))); }
function salinFontKeSemua() { catat(); const cfg = fontDefault(); kotak.forEach(k => (k.font = { ...cfg })); lukis(); }

function zoom(v) { getCanvas().style.width = v + '%'; }
function togglePratinjau() { pratinjau = !pratinjau; lukis(); }
function eksporPNG() {
  lukis(true);
  try { Object.assign(document.createElement('a'), { href: getCanvas().toDataURL('image/png'), download: ($('#fn').value || 'frame') + '.png' }).click(); }
  catch { alert('Gambar dari Drive diblokir browser (CORS). Upload file frame untuk ekspor.'); }
  lukis();
}

window.addEventListener('keydown', e => {
  const sec = $('#frame');
  if (!sec || sec.hidden || ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
  if (e.key === 'Delete' || e.key === 'Backspace') hapusKotakTerpilih();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
});

async function simpanFrame() {
  const nama = $('#fn').value.trim();
  if (!nama) return alert('Isi nama frame dulu');
  if (!kotak.length) return alert('Buat minimal 1 kotak dulu');
  if ($('#ganda').checked && kotak.some(k => k.x + k.w > .5)) return alert('Strip ganda: semua kotak harus di setengah kiri frame');
  const r = await call('simpanFrame', { id_frame: frameAktifId, nama_frame: nama, gambar: gambarBaru, slots: semua() });
  frameAktifId = r.id_frame; gambarBaru = null; $('#ff').value = '';
  alert('Frame tersimpan');
  await muatDaftarFrame();
}