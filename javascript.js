let me, paket = [], kotak = [], terpilih = -1, modeDrag = null, offsetDrag = [0, 0];[cite: 1]
let img = new Image(), gambarBaru, awal, driveFrames = [], frameAktifId = null;[cite: 1]

const SESSION_KEY = 'ay_studio_session';[cite: 1]
const KASIR_HISTORY_KEY = 'ay_kasir_riwayat_v1'; // Kunci penyimpanan riwayat transaksi kasir[cite: 1]
const isAdminPage = location.pathname.includes('/admin/');[cite: 1]
const ADMIN_SECTIONS = [
  'kasir', 'antrean', 'riwayat', 'shift',
  'laporan', 'paket', 'frame', 'users', 'logs'
];[cite: 1]

const $ = s => document.querySelector(s);[cite: 1]
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');[cite: 1]
const call = (a, d) => api(a, d, me?.token).catch(err => {
  if (/Sesi login habis/.test(err.message)) {
    alert(err.message);
    sessionStorage.removeItem(SESSION_KEY);
    location.href = isAdminPage ? '../index.html' : 'index.html';
  }
  throw err;
});[cite: 1]
const rp = n => 'Rp' + Number(n || 0).toLocaleString('id');[cite: 1]
const data = f => Object.fromEntries(new FormData(f));[cite: 1]

function setHidden(elOrSelector, val) {
  const el = typeof elOrSelector === 'string' ? $(elOrSelector) : elOrSelector;
  if (el) el.hidden = val;
}[cite: 1]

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
};[cite: 1]

// [id section, label menu, role] (dipertahankan untuk referensi ID section & buka())[cite: 1]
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
];[cite: 1]

const tabel = (k, r, aksi) =>
  `<table><tr>${k.map(x => `<th>${x.replace(/_/g, ' ')}</th>`).join('')}${aksi ? '<th>Aksi</th>' : ''}</tr>` +
  r.map((o, i) => `<tr>${k.map(x => `<td>${esc(o[x])}</td>`).join('')}${aksi ? `<td>${aksi(o, i)}</td>` : ''}</tr>`).join('') +
  `</table>`;[cite: 1]

async function muatSidebar() {
  const nav = $('#nav');
  if (!nav) return;
  const path = isAdminPage ? 'sidebar.html' : 'admin/sidebar.html';
  const res = await fetch(path);
  if (!res.ok) throw new Error('Gagal memuat sidebar.html');
  nav.innerHTML = await res.text();
}

function renderNav() {
  const nav = $('#nav');
  if (!nav || !me) return;

  const userNameEl = $('#nav-user-name');
  if (userNameEl) userNameEl.textContent = me.nama;

  nav.querySelectorAll('[data-role="admin"]').forEach(el => {
    el.hidden = me.role !== 'admin';
  });

  const boothLink = $('#nav-booth-link');
  if (boothLink) {
    boothLink.href = isAdminPage ? '../foto.html' : 'foto.html';
  }
}

function keluar() {
  sessionStorage.removeItem(SESSION_KEY);[cite: 1]
  me = null;[cite: 1]
  if (isAdminPage) location.href = '../index.html';[cite: 1]
  else location.reload();[cite: 1]
}

async function muatSectionsAdmin() {
  const content = $('#content');[cite: 1]
  if (!content) return;[cite: 1]
  const htmls = await Promise.all(
    ADMIN_SECTIONS.map(async name => {
      const res = await fetch(`${name}.html`);
      if (!res.ok) throw new Error(`Gagal memuat ${name}.html`);
      return res.text();
    })
  );[cite: 1]
  content.innerHTML = htmls.join('\n');[cite: 1]
  bindFrameEvents();[cite: 1]
  const durEl = $('#fp-durasi');[cite: 1]
  if (durEl) durEl.addEventListener('input', updatePreviewDurasi);[cite: 1]
}

async function aktifkanApp(defaultSection = 'kasir') {
  setHidden('#login', true);[cite: 1]
  await muatSidebar();
  if (isAdminPage) {
    await muatSectionsAdmin();[cite: 1]
  }
  setHidden('#app', false);[cite: 1]
  renderNav();[cite: 1]
  await buka(defaultSection);[cite: 1]
}

async function masuk(e) {
  e.preventDefault();[cite: 1]
  const b = $('#btn-login'), err = $('#login-err');[cite: 1]
  if (b) b.disabled = true;[cite: 1]
  if (err) err.hidden = true;[cite: 1]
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
  }[cite: 1]

  sessionStorage.setItem(SESSION_KEY, JSON.stringify(me));[cite: 1]

  if (!isAdminPage && !$('#app')) {
    location.href = 'admin/index.html';[cite: 1]
    return;[cite: 1]
  }
  await aktifkanApp('kasir');[cite: 1]
}

let riw = [];[cite: 1]
async function buka(id) {
  MENU.forEach(([m]) => {
    const sec = $('#' + m);
    if (sec) sec.hidden = m !== id;
    const b = $('#m-' + m);
    if (b) b.className = m === id ? 'on' : '';
  });[cite: 1]
  if (id === 'kasir') {
    paket = await call('paket');[cite: 1]
    const pp = $('#pp');[cite: 1]
    if (pp) pp.innerHTML = paket.map(p => `<option>${esc(p.nama_paket)}</option>`).join('');[cite: 1]
    muatRekening();[cite: 1]
    toggleQrisPanel();[cite: 1]
    renderRiwayatKasir(); // Tampilkan riwayat transaksi tersimpan saat masuk ke tab kasir[cite: 1]
  }
  if (id === 'antrean') {
    const ant = $('#antrean');[cite: 1]
    if (ant) {
      ant.innerHTML = '<h2>Antrean</h2>' + tabel(
        ['nama_pelanggan', 'kode_sesi', 'nama_paket', 'status_sesi'],
        (await call('transaksi')).filter(t => t.status_sesi !== 'selesai' && t.status_bayar !== 'batal'),
        o => [['aktif', 'Panggil'], ['menunggu', 'Jeda'], ['expired', 'Hentikan'], ...(me.role === 'admin' ? [['batal', 'Void']] : [])]
          .map(([s, l]) => `<button onclick="ubah('${esc(o.id_transaksi)}','${s}')">${l}</button>`).join(' ')
      );
    }[cite: 1]
  }
  if (id === 'riwayat') {
    riw = await call('riwayat');[cite: 1]
    const rwy = $('#riwayat');[cite: 1]
    if (rwy) {
      rwy.innerHTML = '<h2>Riwayat foto</h2>' + tabel(
        ['id_transaksi', 'nama_frame', 'filter', 'status_kirim'],
        riw,
        (o, i) => `<a href="${esc(o.link_hasil_utama)}" target="_blank">Buka / cetak ulang</a> <button onclick="reprint(${i})">Catat reprint</button> <button onclick="wa(${i})">WhatsApp</button>`
      );
    }[cite: 1]
  }
  if (id === 'users') {
    const du = $('#du');[cite: 1]
    if (du) du.innerHTML = tabel(['username', 'nama_lengkap', 'role', 'status'], await call('users'));[cite: 1]
  }
  if (id === 'logs') {
    const logs = $('#logs');[cite: 1]
    if (logs) logs.innerHTML = '<h2>Log aktivitas</h2>' + tabel(['waktu', 'id_user', 'aksi', 'id_referensi', 'keterangan'], await call('logs'));[cite: 1]
  }
  if (id === 'paket') await muatPaket();[cite: 1]
  if (id === 'frame') await muatDaftarFrame();[cite: 1]
  if (id === 'laporan') {
    const lap = $('#laporan');[cite: 1]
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
    }[cite: 1]
  }
}

// ---------- kasir & riwayat transaksi ----------
let riwayatKasir = [];[cite: 1]

function getTotalKasir() {
  const f = $('#fk');[cite: 1]
  if (!f) return 0;[cite: 1]
  const p = paket.find(x => x.nama_paket === f.nama_paket.value);[cite: 1]
  if (!p) return 0;[cite: 1]
  const qtyAddon = Math.max(0, Math.floor(Number(f.add_on_cetak.value || 0)));[cite: 1]
  return Number(p.harga || 0) + qtyAddon * Number(p.harga_addon || 0);[cite: 1]
}

function toggleQrisPanel() {
  const metode = $('#f-metode')?.value || 'tunai';[cite: 1]
  const panel = $('#qris-panel');[cite: 1]
  const label = $('#qris-label');[cite: 1]
  const isNonTunai = metode !== 'tunai';[cite: 1]

  if (panel) panel.classList.toggle('qris-panel-muted', !isNonTunai);[cite: 1]
  if (label) {
    label.textContent =
      metode === 'qris' ? 'QRIS Aktif' :
      metode === 'transfer' ? 'Transfer Aktif' :
      metode === 'debit' ? 'Debit / EDC Aktif' :
      'Mode Tunai';
  }[cite: 1]
  hitung();[cite: 1]
}

function hitung() {
  const f = $('#fk');[cite: 1]
  if (!f) return;[cite: 1]
  const p = paket.find(x => x.nama_paket === f.nama_paket.value);[cite: 1]
  if (!p) return;[cite: 1]

  const total = getTotalKasir();[cite: 1]
  const tunai = f.metode_bayar.value === 'tunai';[cite: 1]
  const bayarVal = tunai ? Number(f.uang_bayar.value || 0) : total;[cite: 1]
  const sisa = bayarVal - total;[cite: 1]

  const totalEl = $('#total');[cite: 1]
  if (totalEl) totalEl.textContent = rp(total);[cite: 1]

  const rowUang = $('#row-uang-bayar');[cite: 1]
  if (rowUang) rowUang.classList.toggle('is-hidden', !tunai);[cite: 1]
  f.uang_bayar.required = tunai;[cite: 1]

  const cepatEl = $('#cepat');[cite: 1]
  if (cepatEl) {
    cepatEl.innerHTML = tunai
      ? [...new Set([total, 50000, 100000, 200000])]
          .filter(n => n >= total)
          .map(n => `<button type="button" onclick="uang(${n})">${n === total ? 'Uang pas' : rp(n)}</button>`)
          .join(' ')
      : '';
  }[cite: 1]

  const kembaliEl = $('#kembali');[cite: 1]
  if (kembaliEl) {
    kembaliEl.textContent = !tunai
      ? 'Rp0'
      : sisa < 0
        ? 'Kurang ' + rp(-sisa)
        : 'Kembali ' + rp(sisa);
  }[cite: 1]

  const okBtn = $('#ok');[cite: 1]
  if (okBtn) okBtn.disabled = tunai && sisa < 0;[cite: 1]
}

function uang(n) {
  const f = $('#fk');[cite: 1]
  if (f) {
    f.uang_bayar.value = n;
    hitung();
  }
}

function muatRiwayatKasir() {
  try {
    const raw = localStorage.getItem(KASIR_HISTORY_KEY);
    riwayatKasir = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(riwayatKasir)) riwayatKasir = [];
  } catch {
    riwayatKasir = [];
  }
}

function simpanRiwayatKasir(item) {
  muatRiwayatKasir();[cite: 1]
  riwayatKasir.unshift(item);[cite: 1]
  riwayatKasir = riwayatKasir.slice(0, 30); // Batasi 30 transaksi terakhir[cite: 1]
  localStorage.setItem(KASIR_HISTORY_KEY, JSON.stringify(riwayatKasir));[cite: 1]
  renderRiwayatKasir();[cite: 1]
}

function hapusRiwayatKasir() {
  if (!riwayatKasir.length) return;[cite: 1]
  if (!confirm('Hapus riwayat transaksi di panel kasir ini?')) return;[cite: 1]
  riwayatKasir = [];[cite: 1]
  localStorage.removeItem(KASIR_HISTORY_KEY);[cite: 1]
  renderRiwayatKasir();[cite: 1]
}

function cetakRiwayatKe(idx) {
  const item = riwayatKasir[idx];[cite: 1]
  if (!item) return;[cite: 1]
  lastTrx = {
    ...item,
    waktu: new Date(item.waktu || Date.now())
  };[cite: 1]
  bukaModalStruk();[cite: 1]
}

function salinKodeRiwayat(idx) {
  const item = riwayatKasir[idx];[cite: 1]
  if (!item?.kode) return;[cite: 1]
  navigator.clipboard.writeText(item.kode).then(() => {
    alert(`Kode sesi (${item.kode}) berhasil disalin!`);
  });[cite: 1]
}

function kirimWARiwayat(idx) {
  const item = riwayatKasir[idx];[cite: 1]
  if (!item) return;[cite: 1]
  lastTrx = {
    ...item,
    waktu: new Date(item.waktu || Date.now())
  };[cite: 1]
  bagikanStrukWA();[cite: 1]
}

function renderRiwayatKasir() {
  muatRiwayatKasir();[cite: 1]
  const panel = document.getElementById('sesi-panel');[cite: 1]
  const empty = document.getElementById('sesi-empty');[cite: 1]
  const active = document.getElementById('sesi-active');[cite: 1]
  if (!panel) return;[cite: 1]

  let wrap = document.getElementById('kasir-riwayat-wrap');[cite: 1]
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'kasir-riwayat-wrap';
    wrap.className = 'riwayat-sesi-wrap';
    panel.appendChild(wrap);
  }[cite: 1]

  if (!riwayatKasir.length) {
    if (empty) empty.hidden = false;
    if (active) active.hidden = true;
    wrap.innerHTML = '';
    return;
  }[cite: 1]

  const latest = riwayatKasir[0];[cite: 1]
  lastTrx = { ...latest, waktu: new Date(latest.waktu || Date.now()) };[cite: 1]
  const kodeDisp = document.getElementById('kode-display');[cite: 1]
  const kodeText = document.getElementById('kode');[cite: 1]
  const badge = document.getElementById('sesi-status-badge');[cite: 1]
  if (kodeDisp) kodeDisp.textContent = latest.kode;[cite: 1]
  if (kodeText) kodeText.textContent = `${latest.nama} • ${latest.metode} • ${rp(latest.total)}`;[cite: 1]
  if (badge) badge.textContent = `${riwayatKasir.length} Transaksi`;[cite: 1]
  if (empty) empty.hidden = true;[cite: 1]
  if (active) active.hidden = false;[cite: 1]

  wrap.innerHTML = `
    <div class="riwayat-sesi-head">
      <span>Riwayat Transaksi (Klik Struk untuk Cetak)</span>
      <button type="button" class="btn-edit-rek" onclick="hapusRiwayatKasir()">Bersihkan</button>
    </div>
    ${riwayatKasir.map((item, idx) => `
      <div class="riwayat-sesi-item">
        <div class="riwayat-sesi-meta">
          <strong>${esc(item.kode)} • ${rp(item.total)}</strong>
          <small>${esc(item.nama)} — ${esc(item.paket)} (${esc(item.metode)})</small>
        </div>
        <div class="riwayat-sesi-aksi">
          <button type="button" class="btn-mini primary" onclick="cetakRiwayatKe(${idx})">Struk</button>
          <button type="button" class="btn-mini" onclick="salinKodeRiwayat(${idx})">Salin</button>
          <button type="button" class="btn-mini" onclick="kirimWARiwayat(${idx})">WA</button>
        </div>
      </div>
    `).join('')}
  `;[cite: 1]
}

async function bayar(e) {
  e.preventDefault();[cite: 1]
  const f = e.target;[cite: 1]
  const ok = $('#ok');[cite: 1]
  if (ok) ok.disabled = true;[cite: 1]

  const total = getTotalKasir();[cite: 1]
  const tunai = f.metode_bayar.value === 'tunai';[cite: 1]
  const bayarAngka = tunai ? Number(f.uang_bayar.value || 0) : total;[cite: 1]
  const kembaliAngka = tunai ? Math.max(0, bayarAngka - total) : 0;[cite: 1]

  try {
    const payload = { ...data(f), uang_bayar: bayarAngka };
    const t = await call('buatTrx', payload);
    const kodeSesi = t.kode_sesi || t.id_transaksi || 'PB-BARU';

    tampilkanKodeSesi(kodeSesi, total, bayarAngka, kembaliAngka);

    simpanRiwayatKasir({
      ...lastTrx,
      waktu: new Date().toISOString()
    });

    const kodeEl = $('#kode');
    if (kodeEl && t.catatan) {
      kodeEl.textContent = `${kodeEl.textContent} • ${t.catatan}`;
    }
  } finally {
    hitung();
  }[cite: 1]
}

async function ubah(id, status) { if (confirm(status + ' ' + id + '?')) { await call('status', { id, status }); buka('antrean'); } }[cite: 1]
async function reprint(i) { await call('reprint', { id: riw[i].id_transaksi }); alert('Reprint dicatat'); }[cite: 1]
async function wa(i) {
  const no = prompt('Nomor WA (62...)');[cite: 1]
  if (!no) return;[cite: 1]
  window.open(`https://wa.me/${no.replace(/\D/g, '').replace(/^0/, '62')}?text=${encodeURIComponent('Foto kamu: ' + riw[i].link_folder_drive)}`);[cite: 1]
  await call('kirim', { id: riw[i].id_riwayat });[cite: 1]
}
async function tutup(e) {
  e.preventDefault();[cite: 1]
  const r = await call('shift', data(e.target));[cite: 1]
  const hs = $('#hs');[cite: 1]
  if (hs) hs.textContent = `Sistem ${rp(r.total_tunai_sistem)}, fisik ${rp(r.uang_fisik)}, selisih ${rp(r.selisih)}`;[cite: 1]
}
async function kirimForm(e, a) {
  e.preventDefault(); const f = e.target;[cite: 1]
  await call(a, data(f)); f.reset(); alert('Tersimpan');[cite: 1]
  if (a === 'simpanUser') buka('users');[cite: 1]
}

// ---------- FRAME STUDIO ----------
function getCanvas() { return $('#cv'); }[cite: 1]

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
}[cite: 1]

function buatSlot(x, y, w, h, font) {
  return { x, y, w, h, font: { ...fontDefault(), ...(font || {}) } };
}[cite: 1]

function formatTanggalWaktu(fmt) {
  const d = new Date();[cite: 1]
  const pad = n => String(n).padStart(2, '0');[cite: 1]
  const tgl = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;[cite: 1]
  const jam = `${pad(d.getHours())}:${pad(d.getMinutes())}`;[cite: 1]
  if (fmt === 'none') return '';[cite: 1]
  if (fmt === 'date') return tgl;[cite: 1]
  if (fmt === 'datetime') return `${tgl} ${jam}`;[cite: 1]
  if (fmt === 'iso') return d.toLocaleString('id-ID');[cite: 1]
  return '';[cite: 1]
}

function normalisasiSlots(rawSlots) {
  if (!Array.isArray(rawSlots)) return [];[cite: 1]
  const semuaSlot = aturPose(rawSlots);[cite: 1]
  const asli = semuaSlot.filter((s, i) => semuaSlot.findIndex(o => o.pose === s.pose) === i);[cite: 1]
  const ganda = $('#ganda');[cite: 1]
  if (ganda) ganda.checked = asli.length < semuaSlot.length;[cite: 1]
  return asli.map(s => buatSlot(s.x ?? 0.08, s.y ?? 0.08, s.w ?? 0.35, s.h ?? 0.25, s.font));[cite: 1]
}

async function muatDaftarFrame() {
  driveFrames = await call('frames');[cite: 1]
  tampilDaftarFrame();[cite: 1]
}

function tampilDaftarFrame() {
  const lf = $('#lf');[cite: 1]
  const grid = $('#drive-frames');[cite: 1]
  if (lf) lf.textContent = driveFrames.length ? `${driveFrames.length} frame di Drive` : 'Belum ada frame';[cite: 1]
  if (!grid) return;[cite: 1]
  grid.innerHTML = driveFrames.map((f, idx) => {
    const thumb = f.gambar;
    const active = (f.id_frame || f.nama_frame) === frameAktifId ? 'active' : '';
    return `<button type="button" class="drive-item ${active}" onclick="pilihFrameDrive(${idx})">
      <img src="${esc(thumb)}" alt="${esc(f.nama_frame)}" onerror="this.style.opacity='.25'">
      <div class="name">${esc(f.nama_frame)}</div>
    </button>`;
  }).join('') || '<p class="muted">Tidak ada frame tersimpan di Google Drive.</p>';[cite: 1]
}

function pilihFrameDrive(idx) {
  const f = driveFrames[idx];[cite: 1]
  const cv = getCanvas();[cite: 1]
  if (!f || !cv) return;[cite: 1]
  frameAktifId = f.id_frame || f.nama_frame;[cite: 1]
  $('#fn').value = f.nama_frame || '';[cite: 1]
  gambarBaru = null;[cite: 1]
  const src = f.gambar;[cite: 1]
  img = new Image();[cite: 1]
  img.onload = () => {
    cv.width = img.naturalWidth || 1080;
    cv.height = img.naturalHeight || 1920;
    kotak = normalisasiSlots(f.slots);
    terpilih = kotak.length ? 0 : -1;
    sinkUIFromSlot();
    lukis();
    renderDaftarSlot();
  };[cite: 1]
  img.src = src;[cite: 1]
  tampilDaftarFrame();[cite: 1]
}

function bindFrameEvents() {
  const ff = $('#ff');[cite: 1]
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
  }[cite: 1]

  const cv = getCanvas();[cite: 1]
  if (!cv) return;[cite: 1]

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
  };[cite: 1]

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
  };[cite: 1]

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
  };[cite: 1]
}

function titik(e) {
  const cv = getCanvas();[cite: 1]
  const r = cv.getBoundingClientRect();[cite: 1]
  const c = v => Math.max(0, Math.min(1, v));[cite: 1]
  return [c((e.clientX - r.left) / r.width), c((e.clientY - r.top) / r.height)];[cite: 1]
}

function semua() {
  const asli = kotak.map((k, pose) => ({ ...k, pose }));[cite: 1]
  if (!$('#ganda')?.checked) return asli;[cite: 1]
  return [...asli, ...asli.map(k => ({ ...k, x: k.x + 0.5, font: { ...k.font } }))];[cite: 1]
}

function lukis() {
  const cv = getCanvas();[cite: 1]
  if (!cv) return;[cite: 1]
  const g = cv.getContext('2d');[cite: 1]
  g.clearRect(0, 0, cv.width, cv.height);[cite: 1]
  g.fillStyle = '#efeaff';[cite: 1]
  g.fillRect(0, 0, cv.width, cv.height);[cite: 1]

  const list = semua();[cite: 1]
  list.forEach((k, i) => {
    const isOrig = i < kotak.length;
    const isSel = isOrig && i === terpilih;
    const x = k.x * cv.width, y = k.y * cv.height, w = k.w * cv.width, h = k.h * cv.height;
    g.save();
    g.fillStyle = isSel ? 'rgba(255, 61, 119, 0.14)' : 'rgba(91, 61, 245, 0.12)';
    g.fillRect(x, y, w, h);
    g.restore();
  });[cite: 1]

  if (img.complete && img.naturalWidth) {
    g.drawImage(img, 0, 0, cv.width, cv.height);
  }[cite: 1]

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
  });[cite: 1]

  const info = $('#info-kotak');[cite: 1]
  if (info) info.textContent = `Kotak: ${kotak.length} • Terpilih: ${terpilih >= 0 ? '#' + (terpilih + 1) : '-'}`;[cite: 1]
}

function renderDaftarSlot() {
  const el = $('#slot-list');[cite: 1]
  if (!el) return;[cite: 1]
  if (!kotak.length) {
    el.innerHTML = '<p class="muted">Belum ada kotak. Seret di atas frame atau klik "+ Tambah kotak".</p>';
    return;
  }[cite: 1]
  el.innerHTML = kotak.map((k, i) => `
    <div class="slot-row ${i === terpilih ? 'active' : ''}" onclick="pilihKotak(${i})">
      <div>
        <strong>Pose #${i + 1}</strong>
        <small>${Math.round(k.w * 100)}% × ${Math.round(k.h * 100)}% • ${k.font?.size || 22}px</small>
      </div>
      <button type="button" class="danger" onclick="event.stopPropagation();hapusKotak(${i})">Hapus</button>
    </div>
  `).join('');[cite: 1]
}

function pilihKotak(i) { terpilih = i; sinkUIFromSlot(); lukis(); renderDaftarSlot(); }[cite: 1]
function tambahKotakDefault() {
  const n = kotak.length;[cite: 1]
  kotak.push(buatSlot(Math.min(0.08 + (n % 2) * 0.46, 0.7), Math.min(0.08 + Math.floor(n / 2) * 0.22, 0.75), 0.36, 0.18));[cite: 1]
  terpilih = kotak.length - 1;[cite: 1]
  sinkUIFromSlot(); lukis(); renderDaftarSlot();[cite: 1]
}
function hapusKotak(i) {
  if (i < 0 || i >= kotak.length) return;[cite: 1]
  kotak.splice(i, 1);[cite: 1]
  terpilih = kotak.length ? Math.min(i, kotak.length - 1) : -1;[cite: 1]
  sinkUIFromSlot(); lukis(); renderDaftarSlot();[cite: 1]
}
function hapusKotakTerpilih() { if (terpilih < 0) return alert('Pilih kotak terlebih dahulu'); hapusKotak(terpilih); }[cite: 1]
function hapusSemuaKotak() { if (!kotak.length || !confirm('Hapus semua kotak?')) return; kotak = []; terpilih = -1; lukis(); renderDaftarSlot(); }[cite: 1]

function sinkUIFromSlot() {
  const k = kotak[terpilih];[cite: 1]
  if (!k?.font || !$('#f-family')) return;[cite: 1]
  $('#f-family').value = k.font.family; $('#f-size').value = k.font.size; $('#f-color').value = k.font.color;[cite: 1]
  $('#f-style').value = k.font.style; $('#f-align').value = k.font.align; $('#f-pos').value = k.font.pos;[cite: 1]
  $('#f-datefmt').value = k.font.dateFmt; $('#f-caption').value = k.font.caption;[cite: 1]
}
function syncFontDariUI() {
  const cfg = fontDefault();[cite: 1]
  if ($('#f-apply-all')?.checked) kotak.forEach(k => (k.font = { ...cfg }));[cite: 1]
  else if (terpilih >= 0 && kotak[terpilih]) kotak[terpilih].font = { ...cfg };[cite: 1]
  lukis(); renderDaftarSlot();[cite: 1]
}
function salinFontKeSemua() { const cfg = fontDefault(); kotak.forEach(k => (k.font = { ...cfg })); lukis(); renderDaftarSlot(); }[cite: 1]

window.addEventListener('keydown', e => {
  const frameSec = $('#frame');
  if ((e.key === 'Delete' || e.key === 'Backspace') && frameSec && !frameSec.hidden && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName) && terpilih >= 0) {
    hapusKotak(terpilih);
  }
});[cite: 1]

async function simpanFrame() {
  const nama = $('#fn').value.trim();[cite: 1]
  if (!nama) return alert('Isi nama frame dulu');[cite: 1]
  if (!kotak.length) return alert('Buat minimal 1 kotak dulu');[cite: 1]
  if ($('#ganda')?.checked && kotak.some(k => k.x + k.w > 0.5)) return alert('Strip ganda: semua kotak harus berada di setengah kiri frame');[cite: 1]
  const r = await call('simpanFrame', { id_frame: frameAktifId, nama_frame: nama, gambar: gambarBaru, slots: semua() });[cite: 1]
  frameAktifId = r.id_frame; gambarBaru = null; $('#ff').value = '';[cite: 1]
  alert('Frame tersimpan');[cite: 1]
  await muatDaftarFrame();[cite: 1]
}

window.addEventListener('DOMContentLoaded', async () => {
  muatRekening();[cite: 1]
  muatRiwayatKasir();[cite: 1]
  const saved = sessionStorage.getItem(SESSION_KEY);[cite: 1]
  if (saved) {
    try { me = JSON.parse(saved); } catch { me = null; }
  }[cite: 1]
  if (isAdminPage) {
    if (!me?.token) { location.href = '../index.html'; return; }
    await aktifkanApp('kasir');
  } else {
    bindFrameEvents();
  }[cite: 1]
});

// ---------- PAKET & HARGA ----------
let paketTerpilih = new Set();[cite: 1]
function formatDurasiLabel(detik) {
  const s = Number(detik || 0);[cite: 1]
  if (s >= 60 && s % 60 === 0) return `${s / 60} menit (${s} dtk)`;[cite: 1]
  if (s >= 60) return `${Math.floor(s / 60)} mnt ${s % 60} dtk (${s} dtk)`;[cite: 1]
  return `${s} detik`;[cite: 1]
}
function updatePreviewDurasi() {
  const val = Number($('#fp-durasi')?.value || 0);[cite: 1]
  const sat = $('#fp-satuan')?.value || 'menit';[cite: 1]
  const totalDetik = sat === 'menit' ? Math.round(val * 60) : Math.round(val);[cite: 1]
  const info = $('#fp-durasi-info');[cite: 1]
  if (info) info.innerHTML = `Disimpan ke database sebagai: <b>${totalDetik} detik</b>`;[cite: 1]
}
function bukaModalPaket() { const modal = $('#pkg-modal'); if (!modal) return; modal.hidden = false; document.body.style.overflow = 'hidden'; setTimeout(() => $('#fp-nama')?.focus(), 50); }[cite: 1]
function bukaModalTambahPaket() { resetFormPaket(); bukaModalPaket(); }[cite: 1]
function tutupModalPaket() { const modal = $('#pkg-modal'); if (!modal) return; modal.hidden = true; document.body.style.overflow = ''; }[cite: 1]
function handleBackdropClick(e) { if (e.target && e.target.id === 'pkg-modal') tutupModalPaket(); }[cite: 1]
window.addEventListener('keydown', e => { if (e.key === 'Escape') { const modal = $('#pkg-modal'); if (modal && !modal.hidden) tutupModalPaket(); } });[cite: 1]
async function muatPaket() { paket = await call('paket'); const validNames = new Set(paket.map(p => p.nama_paket)); paketTerpilih = new Set([...paketTerpilih].filter(n => validNames.has(n))); renderTabelPaket(); }[cite: 1]
function getPaketTersaring() {
  const q = ($('#pkg-search')?.value || '').trim().toLowerCase(), sort = $('#pkg-sort')?.value || 'az';[cite: 1]
  let list = [...paket];[cite: 1]
  if (q) list = list.filter(p => String(p.nama_paket || '').toLowerCase().includes(q));[cite: 1]
  if (sort === 'az') list.sort((a, b) => String(a.nama_paket).localeCompare(String(b.nama_paket), 'id'));[cite: 1]
  if (sort === 'za') list.sort((a, b) => String(b.nama_paket).localeCompare(String(a.nama_paket), 'id'));[cite: 1]
  if (sort === 'harga_asc') list.sort((a, b) => Number(a.harga) - Number(b.harga));[cite: 1]
  if (sort === 'harga_desc') list.sort((a, b) => Number(b.harga) - Number(a.harga));[cite: 1]
  return list;[cite: 1]
}
function renderTabelPaket() {
  const tbody = $('#pkg-tbody'); if (!tbody) return;[cite: 1]
  const list = getPaketTersaring(), countEl = $('#pkg-count');[cite: 1]
  if (countEl) countEl.textContent = paket.length;[cite: 1]
  if (!list.length) tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">Tidak ada paket ditemukan.</td></tr>';[cite: 1]
  else tbody.innerHTML = list.map(p => {
    const checked = paketTerpilih.has(p.nama_paket) ? 'checked' : '';
    const encodedName = encodeURIComponent(p.nama_paket);
    return `<tr class="${paketTerpilih.has(p.nama_paket) ? 'row-selected' : ''}">
      <td class="col-check"><input type="checkbox" ${checked} onchange="togglePilihPaket(decodeURIComponent('${encodedName}'), this.checked)"></td>
      <td class="pkg-name-cell">${esc(p.nama_paket)}</td>
      <td class="pkg-price-cell">${rp(p.harga)}</td>
      <td>${esc(p.qty_cetak)} lbr</td>
      <td>${rp(p.harga_addon || 0)}</td>
      <td><span class="dur-badge">${esc(formatDurasiLabel(p.durasi_detik))}</span></td>
      <td class="col-action"><div class="action-group">
        <button type="button" class="btn-sm btn-edit" onclick="editPaket(decodeURIComponent('${encodedName}'))">Edit</button>
        <button type="button" class="btn-sm btn-del" onclick="hapusSatuPaket(decodeURIComponent('${encodedName}'))">Hapus</button>
      </div></td>
    </tr>`;
  }).join('');[cite: 1]
  const checkAll = $('#pkg-check-all'); if (checkAll) checkAll.checked = list.length > 0 && list.every(p => paketTerpilih.has(p.nama_paket));[cite: 1]
  const jml = paketTerpilih.size, info = $('#pkg-selected-info'), btnDel = $('#btn-bulk-delete');[cite: 1]
  if (info) { info.hidden = jml === 0; info.textContent = `${jml} dipilih`; }[cite: 1]
  if (btnDel) btnDel.disabled = jml === 0;[cite: 1]
}
function togglePilihPaket(nama, checked) { if (checked) paketTerpilih.add(nama); else paketTerpilih.delete(nama); renderTabelPaket(); }[cite: 1]
function togglePilihSemuaPaket(checked) { getPaketTersaring().forEach(p => checked ? paketTerpilih.add(p.nama_paket) : paketTerpilih.delete(p.nama_paket)); renderTabelPaket(); }[cite: 1]
function editPaket(nama) {
  const p = paket.find(x => x.nama_paket === nama); if (!p) return;[cite: 1]
  $('#fp-orig').value = p.nama_paket; $('#fp-nama').value = p.nama_paket; $('#fp-harga').value = p.harga;[cite: 1]
  $('#fp-qty').value = p.qty_cetak; $('#fp-addon').value = p.harga_addon ?? 0;[cite: 1]
  const d = Number(p.durasi_detik || 0);[cite: 1]
  if (d >= 60 && d % 60 === 0) { $('#fp-satuan').value = 'menit'; $('#fp-durasi').value = d / 60; }[cite: 1]
  else { $('#fp-satuan').value = 'detik'; $('#fp-durasi').value = d; }[cite: 1]
  updatePreviewDurasi();[cite: 1]
  $('#fp-title').textContent = `Edit Paket: ${p.nama_paket}`; $('#fp-submit').textContent = 'Update Paket';[cite: 1]
  bukaModalPaket();[cite: 1]
}
function resetFormPaket() { const f = $('#fp'); if (f) f.reset(); $('#fp-orig').value = ''; $('#fp-satuan').value = 'menit'; $('#fp-title').textContent = 'Tambah Paket Baru'; $('#fp-submit').textContent = 'Simpan Paket'; updatePreviewDurasi(); }[cite: 1]
async function simpanPaketUI(e) {
  e.preventDefault(); const btn = $('#fp-submit'), origText = btn ? btn.textContent : 'Simpan Paket';[cite: 1]
  if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }[cite: 1]
  try {
    const durasiNilai = Number($('#fp-durasi').value || 0), durasiSatuan = $('#fp-satuan').value;
    await call('simpanPaket', {
      original_nama_paket: $('#fp-orig').value || undefined,
      nama_paket: $('#fp-nama').value.trim(),
      harga: Number($('#fp-harga').value || 0),
      qty_cetak: Number($('#fp-qty').value || 1),
      harga_addon: $('#fp-addon').value.trim() === '' ? 0 : Number($('#fp-addon').value),
      durasi_detik: durasiSatuan === 'menit' ? Math.round(durasiNilai * 60) : Math.round(durasiNilai)
    });
    tutupModalPaket(); resetFormPaket(); await muatPaket();
  } finally { if (btn) { btn.disabled = false; btn.textContent = origText; } }[cite: 1]
}
async function hapusSatuPaket(nama) { if (!confirm(`Hapus paket "${nama}"?`)) return; await call('hapusPaket', { nama_paket: nama }); paketTerpilih.delete(nama); await muatPaket(); }[cite: 1]
async function hapusPaketTerpilih() { const names = [...paketTerpilih]; if (!names.length || !confirm(`Hapus ${names.length} paket yang dipilih?`)) return; await call('hapusPaket', { names }); paketTerpilih.clear(); await muatPaket(); }[cite: 1]

// ---------- QRIS, REKENING & STRUK ----------
let lastTrx = {
  kode: 'PB-000000', nama: '-', paket: 'Frame 1', cetakEkstra: 0,
  metode: 'TUNAI', total: 0, bayar: 0, kembali: 0, waktu: new Date()
};[cite: 1]

function stepCetak(delta) {
  const el = document.getElementById('f-cetak');[cite: 1]
  if (!el) return;[cite: 1]
  el.value = Math.max(0, parseInt(el.value || '0', 10) + delta);[cite: 1]
  hitung();[cite: 1]
}

function salinTeks(id, label) {
  const teks = document.getElementById(id)?.textContent?.trim();[cite: 1]
  if (!teks) return;[cite: 1]
  navigator.clipboard.writeText(teks).then(() => alert(`${label} (${teks}) berhasil disalin!`));[cite: 1]
}

function editRekening() {
  const owner = prompt('Nama Pemilik / Merchant:', localStorage.getItem('ay_owner') || 'Ay Studio');[cite: 1]
  if (owner === null) return;[cite: 1]
  const bca = prompt('No. Rekening BCA:', localStorage.getItem('ay_bca') || '1234-5678-90');[cite: 1]
  const bni = prompt('No. Rekening BNI:', localStorage.getItem('ay_bni') || '9876-5432-10');[cite: 1]
  const dana = prompt('No. DANA:', localStorage.getItem('ay_dana') || '0812-3456-7890');[cite: 1]
  localStorage.setItem('ay_owner', owner || 'Ay Studio');[cite: 1]
  localStorage.setItem('ay_bca', bca || '-');[cite: 1]
  localStorage.setItem('ay_bni', bni || '-');[cite: 1]
  localStorage.setItem('ay_dana', dana || '-');[cite: 1]
  muatRekening();[cite: 1]
}

function muatRekening() {
  const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };[cite: 1]
  setText('qris-owner-name', localStorage.getItem('ay_owner') || 'Ay Studio');[cite: 1]
  setText('rek-bca', localStorage.getItem('ay_bca') || '1234-5678-90');[cite: 1]
  setText('rek-bni', localStorage.getItem('ay_bni') || '9876-5432-10');[cite: 1]
  setText('rek-dana', localStorage.getItem('ay_dana') || '0812-3456-7890');[cite: 1]
  const qrisImg = localStorage.getItem('ay_qris_img');[cite: 1]
  const qrisEl = document.getElementById('qris-img');[cite: 1]
  if (qrisEl && qrisImg) qrisEl.src = qrisImg;[cite: 1]
}

function gantiQris(e) {
  const file = e.target.files?.[0];[cite: 1]
  if (!file) return;[cite: 1]
  const reader = new FileReader();[cite: 1]
  reader.onload = () => {
    const qrisEl = document.getElementById('qris-img');
    if (qrisEl) qrisEl.src = reader.result;
    localStorage.setItem('ay_qris_img', reader.result);
  };[cite: 1]
  reader.readAsDataURL(file);[cite: 1]
}

function tampilkanKodeSesi(kodeSesi, totalAngka, bayarAngka, kembaliAngka) {
  const nama = document.getElementById('f-nama')?.value || '-';[cite: 1]
  const paketEl = document.getElementById('pp');[cite: 1]
  const paketNama = paketEl?.options[paketEl.selectedIndex]?.text || 'Frame';[cite: 1]
  const cetakEkstra = parseInt(document.getElementById('f-cetak')?.value || '0', 10);[cite: 1]
  const metode = document.getElementById('f-metode')?.value || 'tunai';[cite: 1]

  lastTrx = { kode: kodeSesi, nama, paket: paketNama, cetakEkstra, metode: metode.toUpperCase(), total: totalAngka, bayar: bayarAngka, kembali: kembaliAngka, waktu: new Date() };[cite: 1]
  document.getElementById('kode-display').textContent = kodeSesi;[cite: 1]
  document.getElementById('kode').textContent = `Bayar ${rp(bayarAngka)}, Kembali ${rp(kembaliAngka)}`;[cite: 1]
  document.getElementById('sesi-status-badge').textContent = 'Transaksi Selesai';[cite: 1]
  document.getElementById('sesi-empty').hidden = true;[cite: 1]
  document.getElementById('sesi-active').hidden = false;[cite: 1]
}

function resetKasirBaru() {
  document.getElementById('fk')?.reset();[cite: 1]
  renderRiwayatKasir();[cite: 1]
  toggleQrisPanel();[cite: 1]
}

function bukaModalStruk() { gambarStrukCanvas(); document.getElementById('struk-modal').hidden = false; }[cite: 1]
function tutupModalStruk() { document.getElementById('struk-modal').hidden = true; }[cite: 1]

function gambarStrukCanvas() {
  const c = document.getElementById('struk-canvas');[cite: 1]
  if (!c) return;[cite: 1]
  const ctx = c.getContext('2d'), w = c.width, h = c.height;[cite: 1]
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);[cite: 1]

  ctx.fillStyle = '#5b3df5'; ctx.fillRect(0, 0, w, 108);[cite: 1]
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';[cite: 1]
  ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif'; ctx.fillText('AY STUDIO', w / 2, 52);[cite: 1]
  ctx.font = '14px "Plus Jakarta Sans", sans-serif'; ctx.fillStyle = '#e5e0f5'; ctx.fillText('Photobooth & Self Photo Studio', w / 2, 78);[cite: 1]

  ctx.fillStyle = '#f2efff'; ctx.fillRect(30, 128, w - 60, 88);[cite: 1]
  ctx.fillStyle = '#645e82'; ctx.font = 'bold 12px sans-serif'; ctx.fillText('KODE SESI PELANGGAN', w / 2, 154);[cite: 1]
  ctx.fillStyle = '#5b3df5'; ctx.font = 'bold 34px sans-serif'; ctx.fillText(lastTrx.kode, w / 2, 196);[cite: 1]

  const drawDash = y => { ctx.setLineDash([6, 6]); ctx.strokeStyle = '#d9d3eb'; ctx.beginPath(); ctx.moveTo(30, y); ctx.lineTo(w - 30, y); ctx.stroke(); ctx.setLineDash([]); };[cite: 1]
  const row = (label, val, y, bold = false, color = '#191436') => {
    ctx.textAlign = 'left'; ctx.font = (bold ? 'bold ' : '') + '14px sans-serif'; ctx.fillStyle = '#645e82'; ctx.fillText(label, 34, y);
    ctx.textAlign = 'right'; ctx.fillStyle = color; ctx.fillText(val, w - 34, y);
  };[cite: 1]

  row('Tanggal', new Date(lastTrx.waktu).toLocaleString('id-ID'), 248);[cite: 1]
  row('Pelanggan', lastTrx.nama, 276); row('Metode', lastTrx.metode, 304); drawDash(324);[cite: 1]
  row('Paket / Frame', lastTrx.paket, 356, true); row('Cetak Ekstra', `${lastTrx.cetakEkstra} pcs`, 384); drawDash(404);[cite: 1]
  row('Total Tagihan', `Rp ${Number(lastTrx.total).toLocaleString('id-ID')}`, 438, true, '#e11d48');[cite: 1]
  row('Uang Diterima', `Rp ${Number(lastTrx.bayar).toLocaleString('id-ID')}`, 468);[cite: 1]
  row('Kembalian', `Rp ${Number(lastTrx.kembali).toLocaleString('id-ID')}`, 498, true, '#059669'); drawDash(524);[cite: 1]

  ctx.textAlign = 'center'; ctx.fillStyle = '#645e82'; ctx.font = '13px sans-serif'; ctx.fillText('Terima kasih telah berkunjung ke Ay Studio!', w / 2, 558);[cite: 1]
  ctx.font = 'bold 12px sans-serif'; ctx.fillStyle = '#5b3df5'; ctx.fillText('Simpan kode sesi ini untuk mulai berfoto.', w / 2, 582);[cite: 1]
}

function unduhStrukPNG() {
  const c = document.getElementById('struk-canvas'); if (!c) return;[cite: 1]
  const a = document.createElement('a'); a.download = `Struk-${lastTrx.kode}-AyStudio.png`; a.href = c.toDataURL('image/png'); a.click();[cite: 1]
}
function cetakStrukLangsung() {
  const c = document.getElementById('struk-canvas'); if (!c) return;[cite: 1]
  const win = window.open('', '_blank', 'width=420,height=640');[cite: 1]
  win.document.write(`<html><head><title>Struk ${lastTrx.kode}</title><style>body{margin:0;text-align:center;}img{max-width:100%;height:auto;}</style></head><body onload="window.print();window.close();"><img src="${c.toDataURL('image/png')}" /></body></html>`);[cite: 1]
  win.document.close();[cite: 1]
}
function bagikanStrukWA() {
  const pesan = `*STRUK AY STUDIO*%0AKode Sesi: *${lastTrx.kode}*%0APaket: ${lastTrx.paket}%0ACetak Ekstra: ${lastTrx.cetakEkstra}%0ATotal: Rp ${Number(lastTrx.total).toLocaleString('id-ID')}%0ABayar: Rp ${Number(lastTrx.bayar).toLocaleString('id-ID')}%0AKembali: Rp ${Number(lastTrx.kembali).toLocaleString('id-ID')}%0A%0ATerima kasih telah berkunjung ke Ay Studio!`;[cite: 1]
  window.open(`https://wa.me/?text=${pesan}`, '_blank');[cite: 1]
}
