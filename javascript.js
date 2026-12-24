let me, paket = [], kotak = [], terpilih = -1, modeDrag = null, offsetDrag = [0, 0];
let img = new Image(), gambarBaru, awal, driveFrames = [], frameAktifId = null;

const SESSION_KEY = 'ay_studio_session';
const isAdminPage = location.pathname.includes('/admin/');
const ADMIN_SECTIONS = [
  'kasir', 'antrean', 'riwayat', 'shift',
  'laporan', 'paket', 'frame', 'users', 'logs'
];

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const call = (a, d) => api(a, d, me?.token).catch(err => {
  if (/Sesi login habis/.test(err.message)) {
    alert(err.message);
    sessionStorage.removeItem(SESSION_KEY);
    location.href = isAdminPage ? '../index.html' : 'index.html';
  }
  throw err;
});
const rp = n => 'Rp' + Number(n || 0).toLocaleString('id');
const data = f => Object.fromEntries(new FormData(f));

function setHidden(elOrSelector, val) {
  const el = typeof elOrSelector === 'string' ? $(elOrSelector) : elOrSelector;
  if (el) el.hidden = val;
}

window.onunhandledrejection = e => {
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

// [id section, label menu, role]
const MENU = [
  ['kasir', '💵 Transaksi'],
  ['antrean', '🎟️ Antrean'],
  ['riwayat', '🖼️ Riwayat & reprint'],
  ['shift', '🔐 Tutup shift'],
  ['laporan', '📈 Laporan', 1],
  ['paket', '📦 Paket', 1],
  ['frame', '🎨 Frame', 1],
  ['users', '👥 Pengguna', 1],
  ['logs', '🕘 Log', 1]
];

const tabel = (k, r, aksi) =>
  `<table><tr>${k.map(x => `<th>${x.replace(/_/g, ' ')}</th>`).join('')}${aksi ? '<th>Aksi</th>' : ''}</tr>` +
  r.map((o, i) => `<tr>${k.map(x => `<td>${esc(o[x])}</td>`).join('')}${aksi ? `<td>${aksi(o, i)}</td>` : ''}</tr>`).join('') +
  `</table>`;

function renderNav() {
  const nav = $('#nav');
  if (!nav || !me) return;
  const boothHref = isAdminPage ? '../foto.html' : 'foto.html';
  nav.innerHTML =
    `<h3>${esc(me.nama)}</h3>` +
    MENU.filter(m => !m[2] || me.role === 'admin')
      .map(m => `<button id="m-${m[0]}" onclick="buka('${m[0]}')">${m[1]}</button>`).join('') +
    `<a href="${boothHref}" target="_blank">Buka layar booth</a>` +
    '<button onclick="keluar()">Keluar</button>';
}

function keluar() {
  sessionStorage.removeItem(SESSION_KEY);
  me = null;
  if (isAdminPage) location.href = '../index.html';
  else location.reload();
}

async function muatSectionsAdmin() {
  const content = $('#content');
  if (!content) return;
  const htmls = await Promise.all(
    ADMIN_SECTIONS.map(async name => {
      const res = await fetch(`${name}.html`);
      if (!res.ok) throw new Error(`Gagal memuat ${name}.html`);
      return res.text();
    })
  );
  content.innerHTML = htmls.join('\n');
  bindFrameEvents();
  const durEl = $('#fp-durasi');
  if (durEl) durEl.addEventListener('input', updatePreviewDurasi);
}

async function aktifkanApp(defaultSection = 'kasir') {
  setHidden('#login', true);
  if (isAdminPage) {
    await muatSectionsAdmin();
  }
  setHidden('#app', false);
  renderNav();
  await buka(defaultSection);
}

async function masuk(e) {
  e.preventDefault();
  const b = $('#btn-login'), err = $('#login-err');
  if (b) b.disabled = true;
  if (err) err.hidden = true;
  try {
    me = await api('login', data(e.target));
  } catch (x) {
    if (err) {
      err.textContent = x.message;
      err.hidden = false;
    }
    return;
  } finally {
    if (b) b.disabled = false;
  }

  sessionStorage.setItem(SESSION_KEY, JSON.stringify(me));

  if (!isAdminPage && !$('#app')) {
    location.href = 'admin/index.html';
    return;
  }
  await aktifkanApp('kasir');
}

let riw = [];
async function buka(id) {
  MENU.forEach(([m]) => {
    const sec = $('#' + m);
    if (sec) sec.hidden = m !== id;
    const b = $('#m-' + m);
    if (b) b.className = m === id ? 'on' : '';
  });
  if (id === 'kasir') {
    paket = await call('paket');
    const pp = $('#pp');
    if (pp) pp.innerHTML = paket.map(p => `<option>${esc(p.nama_paket)}</option>`).join('');
    hitung();
  }
  if (id === 'antrean') {
    const ant = $('#antrean');
    if (ant) {
      ant.innerHTML = '<h2>Antrean</h2>' + tabel(
        ['nama_pelanggan', 'kode_sesi', 'nama_paket', 'status_sesi'],
        (await call('transaksi')).filter(t => t.status_sesi !== 'selesai' && t.status_bayar !== 'batal'),
        o => [['aktif', 'Panggil'], ['menunggu', 'Jeda'], ['expired', 'Hentikan'], ...(me.role === 'admin' ? [['batal', 'Void']] : [])]
          .map(([s, l]) => `<button onclick="ubah('${esc(o.id_transaksi)}','${s}')">${l}</button>`).join(' ')
      );
    }
  }
  if (id === 'riwayat') {
    riw = await call('riwayat');
    const rwy = $('#riwayat');
    if (rwy) {
      rwy.innerHTML = '<h2>Riwayat foto</h2>' + tabel(
        ['id_transaksi', 'nama_frame', 'filter', 'status_kirim'],
        riw,
        (o, i) => `<a href="${esc(o.link_hasil_utama)}" target="_blank">Buka / cetak ulang</a> <button onclick="reprint(${i})">Catat reprint</button> <button onclick="wa(${i})">WhatsApp</button>`
      );
    }
  }
  if (id === 'users') {
    const du = $('#du');
    if (du) du.innerHTML = tabel(['username', 'nama_lengkap', 'role', 'status'], await call('users'));
  }
  if (id === 'logs') {
    const logs = $('#logs');
    if (logs) logs.innerHTML = '<h2>Log aktivitas</h2>' + tabel(['waktu', 'id_user', 'aksi', 'id_referensi', 'keterangan'], await call('logs'));
  }
  if (id === 'paket') await muatPaket();
  if (id === 'frame') await muatDaftarFrame();
  if (id === 'laporan') {
    const lap = $('#laporan');
    if (lap) {
      const t = (await call('transaksi')).filter(x => x.status_bayar === 'lunas');
      const grup = (j, f) => '<h3>' + j + '</h3>' + Object.entries(
        t.reduce((o, x) => (o[f(x)] = (o[f(x)] || 0) + Number(x.total_harga), o), {})
      ).map(([k, v]) => `${esc(k)}: <b>${rp(v)}</b><br>`).join('');
      lap.innerHTML =
        `<h2>Laporan</h2><p class="besar">${rp(t.reduce((n, x) => n + Number(x.total_harga), 0))}</p>` +
        grup('Harian', x => x.tanggal.slice(0, 10)) +
        grup('Bulanan', x => x.tanggal.slice(0, 7)) +
        grup('Metode', x => x.metode_bayar) +
        grup('Jam ramai', x => x.tanggal.slice(11, 13) + '.00');
    }
  }
}

// ---------- kasir ----------
function hitung() {
  const f = $('#fk');
  if (!f) return;
  const p = paket.find(x => x.nama_paket === f.nama_paket.value);
  if (!p) return;
  const total = Number(p.harga) + Math.max(0, Math.floor(f.add_on_cetak.value || 0)) * Number(p.harga_addon);
  const tunai = f.metode_bayar.value === 'tunai';
  const sisa = Number(f.uang_bayar.value) - total;
  $('#total').textContent = rp(total);
  f.uang_bayar.hidden = !tunai;
  $('#cepat').innerHTML = tunai
    ? [...new Set([total, 50000, 100000, 200000])].filter(n => n >= total)
        .map(n => `<button type="button" onclick="uang(${n})">${n === total ? 'Uang pas' : rp(n)}</button>`).join(' ')
    : '';
  $('#kembali').textContent = !tunai ? '' : sisa < 0 ? 'Kurang ' + rp(-sisa) : 'Kembali ' + rp(sisa);
  $('#ok').disabled = tunai && sisa < 0;
}
function uang(n) { const f = $('#fk'); if (f) { f.uang_bayar.value = n; hitung(); } }
async function bayar(e) {
  e.preventDefault();
  const ok = $('#ok');
  if (ok) ok.disabled = true;
  try {
    const t = await call('buatTrx', data(e.target));
    const kode = $('#kode');
    if (kode) kode.textContent = `Kode sesi ${t.kode_sesi}. ${t.catatan || ''}`;
    e.target.reset();
  } finally { hitung(); }
}
async function ubah(id, status) { if (confirm(status + ' ' + id + '?')) { await call('status', { id, status }); buka('antrean'); } }
async function reprint(i) { await call('reprint', { id: riw[i].id_transaksi }); alert('Reprint dicatat'); }
async function wa(i) {
  const no = prompt('Nomor WA (62...)');
  if (!no) return;
  window.open(`https://wa.me/${no.replace(/\D/g, '').replace(/^0/, '62')}?text=${encodeURIComponent('Foto kamu: ' + riw[i].link_folder_drive)}`);
  await call('kirim', { id: riw[i].id_riwayat });
}
async function tutup(e) {
  e.preventDefault();
  const r = await call('shift', data(e.target));
  const hs = $('#hs');
  if (hs) hs.textContent = `Sistem ${rp(r.total_tunai_sistem)}, fisik ${rp(r.uang_fisik)}, selisih ${rp(r.selisih)}`;
}
async function kirimForm(e, a) {
  e.preventDefault(); const f = e.target;
  await call(a, data(f)); f.reset(); alert('Tersimpan');
  if (a === 'simpanUser') buka('users');
}

// ---------- FRAME STUDIO: Google Drive, Multi-Slot, Drag/Resize/Delete, Font & Timestamp ----------
function getCanvas() { return $('#cv'); }

function fontDefault() {
  return {
    family: $('#f-family')?.value || "'Plus Jakarta Sans', sans-serif",
    size: Number($('#f-size')?.value || 22),
    color: $('#f-color')?.value || '#ffffff',
    style: $('#f-style')?.value || 'normal',
    align: $('#f-align')?.value || 'left',
    pos: $('#f-pos')?.value || 'bottom',
    dateFmt: $('#f-datefmt')?.value || 'datetime',
    caption: $('#f-caption')?.value || ''
  };
}

function buatSlot(x, y, w, h, font) {
  return { x, y, w, h, font: { ...fontDefault(), ...(font || {}) } };
}

function formatTanggalWaktu(fmt) {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  const tgl = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  const jam = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (fmt === 'none') return '';
  if (fmt === 'date') return tgl;
  if (fmt === 'datetime') return `${tgl} ${jam}`;
  if (fmt === 'iso') return d.toLocaleString('id-ID');
  return '';
}

function normalisasiSlots(rawSlots) {
  if (!Array.isArray(rawSlots)) return [];
  const semuaSlot = aturPose(rawSlots);
  const asli = semuaSlot.filter((s, i) => semuaSlot.findIndex(o => o.pose === s.pose) === i);
  const ganda = $('#ganda');
  if (ganda) ganda.checked = asli.length < semuaSlot.length;
  return asli.map(s => buatSlot(s.x ?? 0.08, s.y ?? 0.08, s.w ?? 0.35, s.h ?? 0.25, s.font));
}

async function muatDaftarFrame() {
  driveFrames = await call('frames');
  tampilDaftarFrame();
}

function tampilDaftarFrame() {
  const lf = $('#lf');
  const grid = $('#drive-frames');
  if (lf) lf.textContent = driveFrames.length ? `${driveFrames.length} frame di Drive` : 'Belum ada frame';
  if (!grid) return;
  grid.innerHTML = driveFrames.map((f, idx) => {
    const thumb = f.gambar;
    const active = (f.id_frame || f.nama_frame) === frameAktifId ? 'active' : '';
    return `<button type="button" class="drive-item ${active}" onclick="pilihFrameDrive(${idx})">
      <img src="${esc(thumb)}" alt="${esc(f.nama_frame)}" onerror="this.style.opacity='.25'">
      <div class="name">${esc(f.nama_frame)}</div>
    </button>`;
  }).join('') || '<p class="muted">Tidak ada frame tersimpan di Google Drive.</p>';
}

function pilihFrameDrive(idx) {
  const f = driveFrames[idx];
  const cv = getCanvas();
  if (!f || !cv) return;
  frameAktifId = f.id_frame || f.nama_frame;
  $('#fn').value = f.nama_frame || '';
  gambarBaru = null;
  const src = f.gambar;
  img = new Image();
  img.onload = () => {
    cv.width = img.naturalWidth || 1080;
    cv.height = img.naturalHeight || 1920;
    kotak = normalisasiSlots(f.slots);
    terpilih = kotak.length ? 0 : -1;
    sinkUIFromSlot();
    lukis();
    renderDaftarSlot();
  };
  img.src = src;
  tampilDaftarFrame();
}

function bindFrameEvents() {
  const ff = $('#ff');
  if (ff) {
    ff.onchange = e => {
      const file = e.target.files?.[0];
      const cv = getCanvas();
      if (!file || !cv) return;
      frameAktifId = null;
      const ganda = $('#ganda');
      if (ganda) ganda.checked = false;
      const r = new FileReader();
      r.onload = () => {
        gambarBaru = r.result;
        img = new Image();
        img.onload = () => {
          cv.width = img.naturalWidth || 1080;
          cv.height = img.naturalHeight || 1920;
          kotak = [];
          terpilih = -1;
          lukis();
          renderDaftarSlot();
        };
        img.src = gambarBaru;
      };
      r.readAsDataURL(file);
    };
  }

  const cv = getCanvas();
  if (!cv) return;

  cv.onpointerdown = e => {
    const [px, py] = titik(e);
    awal = [px, py];
    cv.setPointerCapture(e.pointerId);

    if (terpilih >= 0 && kotak[terpilih]) {
      const k = kotak[terpilih];
      if (Math.abs(px - (k.x + k.w)) < 0.035 && Math.abs(py - (k.y + k.h)) < 0.035) {
        modeDrag = 'resize';
        return;
      }
    }

    const hit = kotak.findIndex(k => px >= k.x && px <= k.x + k.w && py >= k.y && py <= k.y + k.h);
    if (hit >= 0) {
      terpilih = hit;
      modeDrag = 'move';
      offsetDrag = [px - kotak[hit].x, py - kotak[hit].y];
      sinkUIFromSlot();
      lukis();
      renderDaftarSlot();
      return;
    }

    modeDrag = 'create';
  };

  cv.onpointermove = e => {
    if (!modeDrag) return;
    const [px, py] = titik(e);
    if (modeDrag === 'move' && terpilih >= 0) {
      const k = kotak[terpilih];
      k.x = Math.max(0, Math.min(1 - k.w, px - offsetDrag[0]));
      k.y = Math.max(0, Math.min(1 - k.h, py - offsetDrag[1]));
      lukis();
    } else if (modeDrag === 'resize' && terpilih >= 0) {
      const k = kotak[terpilih];
      k.w = Math.max(0.05, Math.min(1 - k.x, px - k.x));
      k.h = Math.max(0.05, Math.min(1 - k.y, py - k.y));
      lukis();
    }
  };

  cv.onpointerup = e => {
    if (modeDrag === 'create' && awal) {
      const [x, y] = titik(e);
      const w = Math.abs(x - awal[0]), h = Math.abs(y - awal[1]);
      if (w > 0.03 && h > 0.03) {
        kotak.push(buatSlot(Math.min(x, awal[0]), Math.min(y, awal[1]), w, h));
        terpilih = kotak.length - 1;
        sinkUIFromSlot();
        renderDaftarSlot();
      }
    }
    modeDrag = null;
    lukis();
    renderDaftarSlot();
  };
}

function titik(e) {
  const cv = getCanvas();
  const r = cv.getBoundingClientRect();
  const c = v => Math.max(0, Math.min(1, v));
  return [c((e.clientX - r.left) / r.width), c((e.clientY - r.top) / r.height)];
}

function semua() {
  const asli = kotak.map((k, pose) => ({ ...k, pose }));
  if (!$('#ganda')?.checked) return asli;
  return [...asli, ...asli.map(k => ({ ...k, x: k.x + 0.5, font: { ...k.font } }))];
}

function lukis() {
  const cv = getCanvas();
  if (!cv) return;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, cv.width, cv.height);

  // 1. Background netral
  g.fillStyle = '#efeaff';
  g.fillRect(0, 0, cv.width, cv.height);

  const list = semua();

  // 2. Gambar kotak rectangle di bawah frame (semi-transparan)
  list.forEach((k, i) => {
    const isOrig = i < kotak.length;
    const isSel = isOrig && i === terpilih;
    const x = k.x * cv.width, y = k.y * cv.height, w = k.w * cv.width, h = k.h * cv.height;

    g.save();
    g.fillStyle = isSel ? 'rgba(255, 61, 119, 0.14)' : 'rgba(91, 61, 245, 0.12)';
    g.fillRect(x, y, w, h);
    g.restore();
  });

  // 3. Gambar FRAME di atas area kotak (pastikan PNG punya alpha transparan di lubang foto)
  if (img.complete && img.naturalWidth) {
    g.drawImage(img, 0, 0, cv.width, cv.height);
  }

  // 4. Gambar garis batas, handle, nomor pose, dan teks/timestamp di atas
  list.forEach((k, i) => {
    const isOrig = i < kotak.length;
    const isSel = isOrig && i === terpilih;
    const x = k.x * cv.width, y = k.y * cv.height, w = k.w * cv.width, h = k.h * cv.height;

    g.save();
    g.lineWidth = isSel ? 4 : 2;
    g.strokeStyle = isSel ? '#ff3d77' : '#5b3df5';
    g.strokeRect(x, y, w, h);

    if (isOrig) {
      g.fillStyle = '#ffffff';
      g.fillRect(x + w - 12, y + h - 12, 12, 12);
      g.strokeRect(x + w - 12, y + h - 12, 12, 12);
    }

    const poseNo = (i % Math.max(1, kotak.length)) + 1;
    g.fillStyle = isSel ? '#ff3d77' : '#5b3df5';
    g.fillRect(x + 6, y + 6, 36, 26);
    g.fillStyle = '#fff';
    g.font = 'bold 15px sans-serif';
    g.textAlign = 'left';
    g.fillText(`#${poseNo}`, x + 12, y + 24);

    const fn = k.font || fontDefault();
    const tglStr = formatTanggalWaktu(fn.dateFmt);
    const teks = [fn.caption, tglStr].filter(Boolean).join(' • ');
    if (teks) {
      g.font = `${fn.style} ${fn.size}px ${fn.family}`;
      g.fillStyle = fn.color;
      g.textAlign = fn.align;
      const tx = fn.align === 'left' ? x + 10 : fn.align === 'right' ? x + w - 10 : x + w / 2;
      const ty = fn.pos === 'top' ? y + fn.size + 10 : fn.pos === 'center' ? y + h / 2 : y + h - 12;
      g.fillText(teks, tx, ty, Math.max(20, w - 20));
    }
    g.restore();
  });

  const info = $('#info-kotak');
  if (info) info.textContent = `Kotak: ${kotak.length} • Terpilih: ${terpilih >= 0 ? '#' + (terpilih + 1) : '-'}`;
}

function renderDaftarSlot() {
  const el = $('#slot-list');
  if (!el) return;
  if (!kotak.length) {
    el.innerHTML = '<p class="muted">Belum ada kotak. Seret di atas frame atau klik "+ Tambah kotak".</p>';
    return;
  }
  el.innerHTML = kotak.map((k, i) => `
    <div class="slot-row ${i === terpilih ? 'active' : ''}" onclick="pilihKotak(${i})">
      <div>
        <strong>Pose #${i + 1}</strong>
        <small>${Math.round(k.w * 100)}% × ${Math.round(k.h * 100)}% • ${k.font?.size || 22}px</small>
      </div>
      <button type="button" class="danger" onclick="event.stopPropagation();hapusKotak(${i})">Hapus</button>
    </div>
  `).join('');
}

function pilihKotak(i) {
  terpilih = i;
  sinkUIFromSlot();
  lukis();
  renderDaftarSlot();
}

function tambahKotakDefault() {
  const n = kotak.length;
  const x = 0.08 + (n % 2) * 0.46;
  const y = 0.08 + Math.floor(n / 2) * 0.22;
  kotak.push(buatSlot(Math.min(x, 0.7), Math.min(y, 0.75), 0.36, 0.18));
  terpilih = kotak.length - 1;
  sinkUIFromSlot();
  lukis();
  renderDaftarSlot();
}

function hapusKotak(i) {
  if (i < 0 || i >= kotak.length) return;
  kotak.splice(i, 1);
  terpilih = kotak.length ? Math.min(i, kotak.length - 1) : -1;
  sinkUIFromSlot();
  lukis();
  renderDaftarSlot();
}

function hapusKotakTerpilih() {
  if (terpilih < 0) return alert('Pilih kotak terlebih dahulu');
  hapusKotak(terpilih);
}

function hapusSemuaKotak() {
  if (!kotak.length || !confirm('Hapus semua kotak?')) return;
  kotak = [];
  terpilih = -1;
  lukis();
  renderDaftarSlot();
}

function sinkUIFromSlot() {
  const k = kotak[terpilih];
  if (!k?.font || !$('#f-family')) return;
  $('#f-family').value = k.font.family;
  $('#f-size').value = k.font.size;
  $('#f-color').value = k.font.color;
  $('#f-style').value = k.font.style;
  $('#f-align').value = k.font.align;
  $('#f-pos').value = k.font.pos;
  $('#f-datefmt').value = k.font.dateFmt;
  $('#f-caption').value = k.font.caption;
}

function syncFontDariUI() {
  const cfg = fontDefault();
  if ($('#f-apply-all')?.checked) {
    kotak.forEach(k => (k.font = { ...cfg }));
  } else if (terpilih >= 0 && kotak[terpilih]) {
    kotak[terpilih].font = { ...cfg };
  }
  lukis();
  renderDaftarSlot();
}

function salinFontKeSemua() {
  const cfg = fontDefault();
  kotak.forEach(k => (k.font = { ...cfg }));
  lukis();
  renderDaftarSlot();
}

window.addEventListener('keydown', e => {
  const frameSec = $('#frame');
  if ((e.key === 'Delete' || e.key === 'Backspace') && frameSec && !frameSec.hidden && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName) && terpilih >= 0) {
    hapusKotak(terpilih);
  }
});

async function simpanFrame() {
  const nama = $('#fn').value.trim();
  if (!nama) return alert('Isi nama frame dulu');
  if (!kotak.length) return alert('Buat minimal 1 kotak dulu');
  if ($('#ganda')?.checked && kotak.some(k => k.x + k.w > 0.5)) return alert('Strip ganda: semua kotak harus berada di setengah kiri frame');
  const r = await call('simpanFrame', {
    id_frame: frameAktifId,
    nama_frame: nama,
    gambar: gambarBaru,
    slots: semua()
  });
  frameAktifId = r.id_frame;
  gambarBaru = null;
  $('#ff').value = '';
  alert('Frame tersimpan');
  await muatDaftarFrame();
}

window.addEventListener('DOMContentLoaded', async () => {
  const saved = sessionStorage.getItem(SESSION_KEY);
  if (saved) {
    try { me = JSON.parse(saved); } catch { me = null; }
  }

  if (isAdminPage) {
    if (!me?.token) {
      location.href = '../index.html';
      return;
    }
    await aktifkanApp('kasir');
  } else {
    bindFrameEvents();
  }
});

// ---------- PAKET & HARGA (CRUD, Filter A-Z, Konversi Menit->Detik, Bulk Delete) ----------
// ---------- PAKET & HARGA (CRUD, Modal Popup, Filter A-Z, Konversi Menit->Detik, Bulk Delete) ----------
let paketTerpilih = new Set();

function formatDurasiLabel(detik) {
  const s = Number(detik || 0);
  if (s >= 60 && s % 60 === 0) return `${s / 60} menit (${s} dtk)`;
  if (s >= 60) {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m} mnt ${rem} dtk (${s} dtk)`;
  }
  return `${s} detik`;
}

function updatePreviewDurasi() {
  const val = Number($('#fp-durasi')?.value || 0);
  const sat = $('#fp-satuan')?.value || 'menit';
  const totalDetik = sat === 'menit' ? Math.round(val * 60) : Math.round(val);
  const info = $('#fp-durasi-info');
  if (info) info.innerHTML = `Disimpan ke database sebagai: <b>${totalDetik} detik</b>`;
}

// --- Kontrol Modal Popup ---
function bukaModalPaket() {
  const modal = $('#pkg-modal');
  if (!modal) return;
  modal.hidden = false;
  document.body.style.overflow = 'hidden'; // cegah scroll background
  setTimeout(() => $('#fp-nama')?.focus(), 50);
}

function bukaModalTambahPaket() {
  resetFormPaket();
  bukaModalPaket();
}

function tutupModalPaket() {
  const modal = $('#pkg-modal');
  if (!modal) return;
  modal.hidden = true;
  document.body.style.overflow = '';
}

function handleBackdropClick(e) {
  if (e.target && e.target.id === 'pkg-modal') {
    tutupModalPaket();
  }
}

// Tutup modal dengan tombol Escape
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    const modal = $('#pkg-modal');
    if (modal && !modal.hidden) tutupModalPaket();
  }
});

// --- Load & Render Tabel ---
async function muatPaket() {
  paket = await call('paket');
  const validNames = new Set(paket.map(p => p.nama_paket));
  paketTerpilih = new Set([...paketTerpilih].filter(n => validNames.has(n)));
  renderTabelPaket();
}

function getPaketTersaring() {
  const q = ($('#pkg-search')?.value || '').trim().toLowerCase();
  const sort = $('#pkg-sort')?.value || 'az';
  let list = [...paket];

  if (q) list = list.filter(p => String(p.nama_paket || '').toLowerCase().includes(q));

  if (sort === 'az') list.sort((a, b) => String(a.nama_paket).localeCompare(String(b.nama_paket), 'id'));
  if (sort === 'za') list.sort((a, b) => String(b.nama_paket).localeCompare(String(a.nama_paket), 'id'));
  if (sort === 'harga_asc') list.sort((a, b) => Number(a.harga) - Number(b.harga));
  if (sort === 'harga_desc') list.sort((a, b) => Number(b.harga) - Number(a.harga));
  return list;
}

function renderTabelPaket() {
  const tbody = $('#pkg-tbody');
  if (!tbody) return;

  const list = getPaketTersaring();
  const countEl = $('#pkg-count');
  if (countEl) countEl.textContent = paket.length;

  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">Tidak ada paket ditemukan.</td></tr>';
  } else {
    tbody.innerHTML = list.map(p => {
      const checked = paketTerpilih.has(p.nama_paket) ? 'checked' : '';
      const rowCls = paketTerpilih.has(p.nama_paket) ? 'row-selected' : '';
      const encodedName = encodeURIComponent(p.nama_paket);
      return `<tr class="${rowCls}">
        <td class="col-check">
          <input type="checkbox" ${checked} onchange="togglePilihPaket(decodeURIComponent('${encodedName}'), this.checked)">
        </td>
        <td class="pkg-name-cell">${esc(p.nama_paket)}</td>
        <td class="pkg-price-cell">${rp(p.harga)}</td>
        <td>${esc(p.qty_cetak)} lbr</td>
        <td>${rp(p.harga_addon || 0)}</td>
        <td><span class="dur-badge">${esc(formatDurasiLabel(p.durasi_detik))}</span></td>
        <td class="col-action">
          <div class="action-group">
            <button type="button" class="btn-sm btn-edit" onclick="editPaket(decodeURIComponent('${encodedName}'))">Edit</button>
            <button type="button" class="btn-sm btn-del" onclick="hapusSatuPaket(decodeURIComponent('${encodedName}'))">Hapus</button>
          </div>
        </td>
      </tr>`;
    }).join('');
  }

  const checkAll = $('#pkg-check-all');
  if (checkAll) {
    checkAll.checked = list.length > 0 && list.every(p => paketTerpilih.has(p.nama_paket));
  }
  const jml = paketTerpilih.size;
  const info = $('#pkg-selected-info');
  const btnDel = $('#btn-bulk-delete');
  if (info) {
    info.hidden = jml === 0;
    info.textContent = `${jml} dipilih`;
  }
  if (btnDel) btnDel.disabled = jml === 0;
}

function togglePilihPaket(nama, checked) {
  if (checked) paketTerpilih.add(nama);
  else paketTerpilih.delete(nama);
  renderTabelPaket();
}

function togglePilihSemuaPaket(checked) {
  const list = getPaketTersaring();
  list.forEach(p => {
    if (checked) paketTerpilih.add(p.nama_paket);
    else paketTerpilih.delete(p.nama_paket);
  });
  renderTabelPaket();
}

// --- Edit, Reset & Simpan ---
function editPaket(nama) {
  const p = paket.find(x => x.nama_paket === nama);
  if (!p) return;

  $('#fp-orig').value = p.nama_paket;
  $('#fp-nama').value = p.nama_paket;
  $('#fp-harga').value = p.harga;
  $('#fp-qty').value = p.qty_cetak;
  $('#fp-addon').value = p.harga_addon ?? 0;

  const d = Number(p.durasi_detik || 0);
  if (d >= 60 && d % 60 === 0) {
    $('#fp-satuan').value = 'menit';
    $('#fp-durasi').value = d / 60;
  } else {
    $('#fp-satuan').value = 'detik';
    $('#fp-durasi').value = d;
  }
  updatePreviewDurasi();

  $('#fp-title').textContent = `Edit Paket: ${p.nama_paket}`;
  $('#fp-submit').textContent = 'Update Paket';
  bukaModalPaket(); // <--- ini yang memunculkan popup saat klik Edit
}

function resetFormPaket() {
  const f = $('#fp');
  if (f) f.reset();
  $('#fp-orig').value = '';
  $('#fp-satuan').value = 'menit';
  $('#fp-title').textContent = 'Tambah Paket Baru';
  $('#fp-submit').textContent = 'Simpan Paket';
  updatePreviewDurasi();
}

async function simpanPaketUI(e) {
  e.preventDefault();
  const btn = $('#fp-submit');
  const origText = btn ? btn.textContent : 'Simpan Paket';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';
  }

  try {
    const nama = $('#fp-nama').value.trim();
    const harga = Number($('#fp-harga').value || 0);
    const qty_cetak = Number($('#fp-qty').value || 1);
    const rawAddon = $('#fp-addon').value.trim();
    const harga_addon = rawAddon === '' ? 0 : Number(rawAddon);

    const durasiNilai = Number($('#fp-durasi').value || 0);
    const durasiSatuan = $('#fp-satuan').value;
    const durasi_detik = durasiSatuan === 'menit' ? Math.round(durasiNilai * 60) : Math.round(durasiNilai);

    const payload = {
      original_nama_paket: $('#fp-orig').value || undefined,
      nama_paket: nama,
      harga,
      qty_cetak,
      harga_addon,
      durasi_detik
    };

    await call('simpanPaket', payload);
    tutupModalPaket();
    resetFormPaket();
    await muatPaket();
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = origText;
    }
  }
}

async function hapusSatuPaket(nama) {
  if (!confirm(`Hapus paket "${nama}"?`)) return;
  await call('hapusPaket', { nama_paket: nama });
  paketTerpilih.delete(nama);
  await muatPaket();
}

async function hapusPaketTerpilih() {
  const names = [...paketTerpilih];
  if (!names.length) return;
  if (!confirm(`Hapus ${names.length} paket yang dipilih?`)) return;
  await call('hapusPaket', { names });
  paketTerpilih.clear();
  await muatPaket();
}



// Muat data rekening & QRIS tersimpan saat halaman dibuka
(function initKasirExtras() {
  const savedOwner = localStorage.getItem('qris_owner_name');
  const savedBank = localStorage.getItem('qris_bank_info');
  const savedQris = localStorage.getItem('qris_custom_img');

  if (savedOwner) document.getElementById('qris-owner-name').textContent = savedOwner;
  if (savedBank) document.getElementById('qris-bank-info').textContent = savedBank;
  if (savedQris) document.getElementById('qris-img').src = savedQris;

  // Tampilkan tombol struk otomatis jika #kode terisi oleh fungsi bayar() lama
  const kodeEl = document.getElementById('kode');
  const actionsEl = document.getElementById('struk-actions');
  if (kodeEl && actionsEl) {
    const obs = new MutationObserver(() => {
      actionsEl.hidden = !kodeEl.textContent.trim();
    });
    obs.observe(kodeEl, { childList: true, characterData: true, subtree: true });
  }
})();

// Stepper +/- untuk Cetak ekstra
function stepCetak(delta) {
  const input = document.querySelector('#fk input[name="add_on_cetak"]');
  input.value = Math.max(0, (Number(input.value) || 0) + delta);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

// Ganti / unggah gambar QRIS
function gantiQris(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    document.getElementById('qris-img').src = reader.result;
    localStorage.setItem('qris_custom_img', reader.result);
  };
  reader.readAsDataURL(file);
}

// Ubah nama pemilik rekening / info bank
function editRekening() {
  const ownerEl = document.getElementById('qris-owner-name');
  const bankEl = document.getElementById('qris-bank-info');

  const nama = prompt('Nama pemilik rekening / studio:', ownerEl.textContent.trim());
  if (nama === null) return;
  const rek = prompt('Info rekening / QRIS (contoh: QRIS · BCA 1234567890):', bankEl.textContent.trim());
  if (rek === null) return;

  ownerEl.textContent = nama.trim() || 'Ay Studio';
  bankEl.textContent = rek.trim() || 'QRIS';

  localStorage.setItem('qris_owner_name', ownerEl.textContent);
  localStorage.setItem('qris_bank_info', bankEl.textContent);
}

// Highlight panel QRIS sesuai metode bayar
function toggleQrisPanel() {
  const metode = document.querySelector('#fk select[name="metode_bayar"]').value;
  const panel = document.getElementById('qris-panel');
  if (panel) panel.style.opacity = metode === 'qris' ? '1' : '0.78';
}

// Generate struk ke <canvas> (PNG)
function renderStrukCanvas() {
  const canvas = document.getElementById('struk-canvas');
  const ctx = canvas.getContext('2d');

  const owner = document.getElementById('qris-owner-name').textContent.trim() || 'Ay Studio';
  const bank = document.getElementById('qris-bank-info').textContent.trim() || 'QRIS';
  const nama = document.querySelector('#fk input[name="nama_pelanggan"]').value.trim() || 'Pelanggan';
  const paket = document.getElementById('pp').selectedOptions?.[0]?.text || '-';
  const cetak = Number(document.querySelector('#fk input[name="add_on_cetak"]').value) || 0;
  const metode = document.querySelector('#fk select[name="metode_bayar"]').value.toUpperCase();
  const total = document.getElementById('total').textContent.trim() || 'Rp0';
  const bayarVal = Number(document.querySelector('#fk input[name="uang_bayar"]').value) || 0;
  const kembali = document.getElementById('kembali').textContent.trim() || 'Rp0';
  const kode = document.getElementById('kode').textContent.trim() || '-';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#5b3df5';
  ctx.font = '800 26px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(owner, canvas.width / 2, 52);

  ctx.fillStyle = '#645e82';
  ctx.font = '500 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(bank, canvas.width / 2, 76);
  ctx.fillText(new Date().toLocaleString('id-ID'), canvas.width / 2, 98);

  ctx.strokeStyle = '#e5e0f5';
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(28, 118);
  ctx.lineTo(canvas.width - 28, 118);
  ctx.stroke();
  ctx.setLineDash([]);

  const rows = [
    ['Pelanggan', nama],
    ['Paket / Frame', paket],
    ['Cetak ekstra', String(cetak)],
    ['Metode bayar', metode],
    ['Total Tagihan', total],
    ['Uang Diterima', 'Rp ' + bayarVal.toLocaleString('id-ID')],
    ['Kembalian', kembali],
  ];

  let y = 154;
  rows.forEach(([k, v]) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#645e82';
    ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(k, 28, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#191436';
    ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(v, canvas.width - 28, y);
    y += 34;
  });

  ctx.fillStyle = '#f2efff';
  ctx.fillRect(28, y + 10, canvas.width - 56, 74);
  ctx.fillStyle = '#5b3df5';
  ctx.textAlign = 'center';
  ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('KODE SESI / STRUK', canvas.width / 2, y + 36);
  ctx.font = '800 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(kode, canvas.width / 2, y + 64);

  ctx.fillStyle = '#645e82';
  ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Terima kasih telah berkunjung ke ' + owner, canvas.width / 2, canvas.height - 28);
}

function bukaModalStruk() {
  renderStrukCanvas();
  document.getElementById('struk-modal').hidden = false;
}

function tutupModalStruk() {
  document.getElementById('struk-modal').hidden = true;
}

function unduhStrukPNG() {
  renderStrukCanvas();
  const a = document.createElement('a');
  a.download = `struk-${Date.now()}.png`;
  a.href = document.getElementById('struk-canvas').toDataURL('image/png');
  a.click();
}

function cetakStrukLangsung() {
  window.print();
}

async function bagikanStrukWA() {
  renderStrukCanvas();
  const owner = document.getElementById('qris-owner-name').textContent.trim() || 'Ay Studio';
  const kode = document.getElementById('kode').textContent.trim();
  const total = document.getElementById('total').textContent.trim();
  const teks = `*${owner} - Struk Transaksi*\n${kode}\nTotal: ${total}`;

  // Jika browser mendukung share file gambar (mobile / modern browser)
  const canvas = document.getElementById('struk-canvas');
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  const file = blob ? new File([blob], 'struk.png', { type: 'image/png' }) : null;

  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ title: `Struk ${owner}`, text: teks, files: [file] });
    return;
  }

  // Fallback ke WhatsApp Web / Aplikasi WA dengan nomor jika ada
  const rawWa = document.querySelector('#fk input[name="nama_pelanggan"]').value.replace(/\D/g, '');
  const waNum = rawWa ? (rawWa.startsWith('0') ? '62' + rawWa.slice(1) : rawWa) : '';
  const url = waNum
    ? `https://wa.me/${waNum}?text=${encodeURIComponent(teks)}`
    : `https://wa.me/?text=${encodeURIComponent(teks)}`;
  window.open(url, '_blank', 'noopener');
}
