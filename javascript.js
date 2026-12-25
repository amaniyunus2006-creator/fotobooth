let me, paket = [];

const SESSION_KEY = 'ay_studio_session';
const KASIR_HISTORY_KEY = 'ay_kasir_riwayat_v1'; // Kunci penyimpanan riwayat transaksi kasir
const isAdminPage = location.pathname.includes('/admin/');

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

const tabel = (k, r, aksi) =>
  `<table><tr>${k.map(x => `<th>${x.replace(/_/g, ' ')}</th>`).join('')}${aksi ? '<th>Aksi</th>' : ''}</tr>` +
  r.map((o, i) => `<tr>${k.map(x => `<td>${esc(o[x])}</td>`).join('')}${aksi ? `<td>${aksi(o, i)}</td>` : ''}</tr>`).join('') +
  `</table>`;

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
    menuUntukRole().map(async ({ id: name }) => {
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
  await renderNav();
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
  if (!menuUntukRole().some(x => x.id === id)) return;
  MENU.forEach(({ id: m }) => {
    const sec = $('#' + m);
    if (sec) sec.hidden = m !== id;
    const b = $('#m-' + m);
    if (b) b.className = m === id ? 'on' : '';
  });
  await MENU.find(x => x.id === id).muat?.();
  if (id === 'kasir') {
    paket = await call('paket');
    const pp = $('#pp');
    if (pp) pp.innerHTML = paket.map(p => `<option>${esc(p.nama_paket)}</option>`).join('');
    muatRekening();
    toggleQrisPanel();
    renderRiwayatKasir(); // Tampilkan riwayat transaksi tersimpan saat masuk ke tab kasir
  }
  if (id === 'antrean') await muatAntrean();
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
  if (id === 'laporan') await muatLaporan();
}

// ---------- kasir & riwayat transaksi ----------
let riwayatKasir = [];

// Nilai potongan dalam rupiah (tidak bisa melebihi total)
function getDiskon(kotor) {
  const nilai = Math.max(0, Number($('#f-diskon')?.value || 0));
  const rupiah = $('#f-diskon-jenis')?.value === 'persen' ? Math.round(kotor * nilai / 100) : nilai;
  return Math.min(kotor, Math.floor(rupiah));
}

function hargaKotor() {
  const f = $('#fk');
  const p = paket.find(x => x.nama_paket === f?.nama_paket.value);
  if (!p) return 0;
  return Number(p.harga || 0) + Math.max(0, Math.floor(Number(f.add_on_cetak.value || 0))) * Number(p.harga_addon || 0);
}

function getTotalKasir() {
  const f = $('#fk');
  if (!f) return 0;
  const p = paket.find(x => x.nama_paket === f.nama_paket.value);
  if (!p) return 0;
  const qtyAddon = Math.max(0, Math.floor(Number(f.add_on_cetak.value || 0)));
  const kotor = Number(p.harga || 0) + qtyAddon * Number(p.harga_addon || 0);
  return kotor - getDiskon(kotor);
}

function toggleQrisPanel() {
  const metode = $('#f-metode')?.value || 'tunai';
  const panel = $('#qris-panel');
  const label = $('#qris-label');
  const isNonTunai = metode !== 'tunai';

  if (panel) panel.classList.toggle('qris-panel-muted', !isNonTunai);
  if (label) {
    label.textContent =
      metode === 'qris' ? 'QRIS Aktif' :
      metode === 'transfer' ? 'Transfer Aktif' :
      metode === 'debit' ? 'Debit / EDC Aktif' :
      'Mode Tunai';
  }
  hitung();
}

function hitung() {
  const f = $('#fk');
  if (!f) return;
  const p = paket.find(x => x.nama_paket === f.nama_paket.value);
  if (!p) return;

  const total = getTotalKasir();
  const tunai = f.metode_bayar.value === 'tunai';
  const bayarVal = tunai ? Number(f.uang_bayar.value || 0) : total;
  const sisa = bayarVal - total;

  const totalEl = $('#total');
  if (totalEl) totalEl.textContent = rp(total);

  const rowUang = $('#row-uang-bayar');
  if (rowUang) rowUang.classList.toggle('is-hidden', !tunai);
  f.uang_bayar.required = tunai;

  const cepatEl = $('#cepat');
  if (cepatEl) {
    cepatEl.innerHTML = tunai
      ? [...new Set([total, 50000, 100000, 200000])]
          .filter(n => n >= total)
          .map(n => `<button type="button" onclick="uang(${n})">${n === total ? 'Uang pas' : rp(n)}</button>`)
          .join(' ')
      : '';
  }

  const kembaliEl = $('#kembali');
  if (kembaliEl) {
    kembaliEl.textContent = !tunai
      ? 'Rp0'
      : sisa < 0
        ? 'Kurang ' + rp(-sisa)
        : 'Kembali ' + rp(sisa);
  }

  const okBtn = $('#ok');
  if (okBtn) okBtn.disabled = tunai && sisa < 0;
}

function uang(n) {
  const f = $('#fk');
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
  muatRiwayatKasir();
  riwayatKasir.unshift(item);
  riwayatKasir = riwayatKasir.slice(0, 30); // Batasi 30 transaksi terakhir
  localStorage.setItem(KASIR_HISTORY_KEY, JSON.stringify(riwayatKasir));
  renderRiwayatKasir();
}

function hapusRiwayatKasir() {
  if (!riwayatKasir.length) return;
  if (!confirm('Hapus riwayat transaksi di panel kasir ini?')) return;
  riwayatKasir = [];
  localStorage.removeItem(KASIR_HISTORY_KEY);
  renderRiwayatKasir();
}

function cetakRiwayatKe(idx) {
  const item = riwayatKasir[idx];
  if (!item) return;
  lastTrx = {
    ...item,
    waktu: new Date(item.waktu || Date.now())
  };
  bukaModalStruk();
}

function salinKodeRiwayat(idx) {
  const item = riwayatKasir[idx];
  if (!item?.kode) return;
  navigator.clipboard.writeText(item.kode).then(() => {
    alert(`Kode sesi (${item.kode}) berhasil disalin!`);
  });
}

function kirimWARiwayat(idx) {
  const item = riwayatKasir[idx];
  if (!item) return;
  lastTrx = {
    ...item,
    waktu: new Date(item.waktu || Date.now())
  };
  bagikanStrukWA();
}

function renderRiwayatKasir() {
  muatRiwayatKasir();
  const panel = document.getElementById('sesi-panel');
  const empty = document.getElementById('sesi-empty');
  const active = document.getElementById('sesi-active');
  if (!panel) return;

  // Buat container daftar riwayat sekali saja di bawah panel kanan
  let wrap = document.getElementById('kasir-riwayat-wrap');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'kasir-riwayat-wrap';
    wrap.className = 'riwayat-sesi-wrap';
    panel.appendChild(wrap);
  }

  if (!riwayatKasir.length) {
    if (empty) empty.hidden = false;
    if (active) active.hidden = true;
    wrap.innerHTML = '';
    return;
  }

  // Sinkronkan transaksi terbaru ke panel aktif & lastTrx
  const latest = riwayatKasir[0];
  lastTrx = { ...latest, waktu: new Date(latest.waktu || Date.now()) };
  const kodeDisp = document.getElementById('kode-display');
  const kodeText = document.getElementById('kode');
  const badge = document.getElementById('sesi-status-badge');
  if (kodeDisp) kodeDisp.textContent = latest.kode;
  if (kodeText) kodeText.textContent = `${latest.nama} • ${latest.metode} • ${rp(latest.total)}`;
  if (badge) badge.textContent = `${riwayatKasir.length} Transaksi`;
  if (empty) empty.hidden = true;
  if (active) active.hidden = false;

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
  `;
}

async function bayar(e) {
  e.preventDefault();
  const f = e.target;
  const ok = $('#ok');
  if (ok) ok.disabled = true;

  const total = getTotalKasir();
  const tunai = f.metode_bayar.value === 'tunai';
  const bayarAngka = tunai ? Number(f.uang_bayar.value || 0) : total;
  const kembaliAngka = tunai ? Math.max(0, bayarAngka - total) : 0;

  try {
    const payload = { ...data(f), uang_bayar: bayarAngka, diskon: getDiskon(hargaKotor()) };
    const t = await call('buatTrx', payload);
    const kodeSesi = t.kode_sesi || t.id_transaksi || 'PB-BARU';

    tampilkanKodeSesi(kodeSesi, total, bayarAngka, kembaliAngka);
    tutupModalTrx();

    // Simpan ke riwayat transaksi agar mudah dicetak ulang kapan saja
    simpanRiwayatKasir({
      ...lastTrx,
      waktu: new Date().toISOString()
    });
    bukaModalStruk();

    const kodeEl = $('#kode');
    if (kodeEl && t.catatan) {
      kodeEl.textContent = `${kodeEl.textContent} • ${t.catatan}`;
    }
  } finally {
    hitung();
  }
}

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

window.addEventListener('DOMContentLoaded', async () => {
  muatRekening();
  muatRiwayatKasir();
  const saved = sessionStorage.getItem(SESSION_KEY);
  if (saved) {
    try { me = JSON.parse(saved); } catch { me = null; }
  }
  if (isAdminPage) {
    if (!me?.token) { location.href = '../index.html'; return; }
    await aktifkanApp('kasir');
  } else {
    bindFrameEvents();
  }
});

// ---------- ANTREAN ----------
let antrean = [], antreanFile = new Map(), antreanTab = 'semua', antreanPilih = new Set(), antreanJam = null, antreanDetikKe = 0, antreanSelesai = new Map();

// Hitung mundur 48 jam dari waktu selesai yang tersimpan di server (tetap jalan walau logout)
const AN_BATAS_48 = 48 * 3600 * 1000;
const anWaktuServer = v => anWaktu(String(v || '').replace(' ', 'T') + '+07:00'); // server memakai WIB
function anTeks48(id) {
  const selesai = antreanSelesai.get(id);
  if (!selesai) return '';
  const s = Math.max(0, Math.ceil((selesai.getTime() + AN_BATAS_48 - Date.now()) / 1000));
  if (!s) return '⏳ 48 jam habis';
  const dua = n => String(n).padStart(2, '0');
  return `⏳ ${dua(Math.floor(s / 3600))}:${dua(Math.floor(s / 60) % 60)}:${dua(s % 60)}`;
}

const anStatus = t => (t.status_bayar === 'batal' || t.status_sesi === 'batal') ? 'batal' : (t.status_sesi || 'menunggu');
const anWaktu = v => { const d = v ? new Date(v) : null; return d && !isNaN(d) ? d : null; };
const anJamMenit = d => d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '--:--';
const anTanggal = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const anDibuat = t => anWaktu(t.waktu_transaksi || t.tanggal || t.created_at || t.waktu || t.waktu_mulai);

// Sisa waktu (detik). Sesi aktif dihitung dari batas_waktu; selain itu memakai sisa_detik yang tersimpan.
function anSisa(t) {
  const s = anStatus(t);
  if (s === 'selesai' || s === 'expired') return 0;
  const batas = anWaktu(t.batas_waktu);
  if (s === 'aktif' && batas) return Math.max(0, Math.ceil((batas - Date.now()) / 1000));
  if (t.sisa_detik !== undefined && t.sisa_detik !== null && t.sisa_detik !== '') return Math.max(0, Number(t.sisa_detik));
  return Number(paket.find(p => p.nama_paket === t.nama_paket)?.durasi_detik || 0);
}
const anTimer = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const AN_IKON = {
  mata: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  cetak: '<path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-7h18v7a1 1 0 0 1-1 1h-2"/><path d="M6 14h12v7H6z"/>',
  telepon: '<path d="M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  jeda: '<path d="M8 5v14M16 5v14"/>',
  stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
  void: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>',
  sampah: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  jam: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  selesai: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
  paket: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>'
};
const anIkon = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${AN_IKON[n]}</svg>`;
const anCocokTab = (t, tab) => tab === 'semua' || anStatus(t) === tab || (tab === 'selesai' && anStatus(t) === 'expired') || (tab === 'menunggu' && anStatus(t) === 'paused');

function anDasar() {
  const dari = $('#an-dari')?.value, sampai = $('#an-sampai')?.value;
  const cari = ($('#an-cari')?.value || '').trim().toLowerCase();
  return antrean.filter(t => {
    if (cari && ![t.nama_pelanggan, t.kode_sesi, t.id_transaksi, t.nama_paket].some(v => String(v ?? '').toLowerCase().includes(cari))) return false;
    const d = anDibuat(t);
    return !d || ((!dari || anTanggal(d) >= dari) && (!sampai || anTanggal(d) <= sampai));
  });
}
const anTersaring = () => anDasar().filter(t => anCocokTab(t, antreanTab));

function anRender() {
  const body = $('#an-body');
  if (!body) return;
  const dasar = anDasar(), list = anTersaring();
  const label = { aktif: ['hijau', 'Aktif'], menunggu: ['kuning', 'Menunggu'], selesai: ['hijau', 'Selesai'], paused: ['kuning', 'Jeda'], expired: ['merah', 'Dihentikan'], batal: ['merah', 'Batal'] };

  document.querySelectorAll('#antrean [data-tab]').forEach(x =>
    x.querySelector('span').textContent = `(${dasar.filter(t => anCocokTab(t, x.dataset.tab)).length})`);
  const baris = localStorage.getItem('ay_antrean_view') === 'list';
  body.classList.toggle('baris', baris);
  document.querySelectorAll('#antrean [data-view]').forEach(x => x.classList.toggle('on', (x.dataset.view === 'list') === baris));

  body.innerHTML = list.map(t => {
    const id = String(t.id_transaksi), s = anStatus(t), [warna, teks] = label[s] || ['', s];
    const tutup = ['selesai', 'expired', 'batal'].includes(s);
    const tombol = (aksi, ikon, isi, kelas = '', mati = false) =>
      `<button type="button" class="${kelas}" data-an="${aksi}" data-id="${esc(id)}" ${mati ? 'disabled' : ''}>${anIkon(ikon)}${isi}</button>`;
    const admin = me.role === 'admin';
    return `<article class="an-kartu">
      <div class="an-atas">
        <input type="checkbox" data-pilih="${esc(id)}" aria-label="Pilih ${esc(t.nama_pelanggan)}" ${antreanPilih.has(id) ? 'checked' : ''}>
        <span class="an-pill">KODE SESI: ${esc(t.kode_sesi)}</span>
      </div>
      <div class="an-info">
        <h3>${esc(t.nama_pelanggan)}</h3>
        <span class="an-pill">ID Transaksi: ${esc(id)}</span>
        <span class="an-pill ungu">${anIkon('paket')}Paket: ${esc(t.nama_paket)}</span>
      </div>
      <div class="an-dua an-waktu">
        <div><small>${anIkon('jam')}Mulai</small><b>${anJamMenit(anWaktu(t.waktu_mulai))}</b></div>
        <div><small>${anIkon('selesai')}Selesai</small><b>${anJamMenit(antreanSelesai.get(id) || anWaktu(t.waktu_selesai || t.batas_waktu))}</b></div>
      </div>
      <div class="an-dua an-stat">
        <div><small>Status</small><span class="an-pill" data-timer="${esc(id)}">⌛ ${anTimer(anSisa(t))}</span></div>
        <div><span class="an-pill ${warna}">● ${esc(teks)}</span>${s === 'selesai' && antreanSelesai.has(id) ? `<span class="an-pill kuning" data-48="${esc(id)}" title="Hitung mundur 48 jam">${anTeks48(id)}</span>` : ''}</div>
      </div>
      <div class="an-aksi">
        ${tombol('file', 'mata', 'Buka File', '', !antreanFile.has(id))}
        ${tombol('struk', 'cetak', 'Cetak Struk')}
        ${tombol('aktif', 'telepon', 'Panggil', 'an-primary', tutup)}
        ${tombol('menunggu', 'jeda', 'Jeda', 'an-yellow', tutup)}
        ${tombol('expired', 'stop', 'Hentikan', 'an-red', tutup)}
        ${admin ? tombol('batal', 'void', 'Void', '', s === 'batal') : ''}
        ${admin ? tombol('hapus1', 'sampah', 'Hapus', 'an-outline-red an-lebar') : ''}
      </div>
    </article>`;
  }).join('') || '<p>Tidak ada antrean.</p>';
  anInfoPilih();
}

function anInfoPilih() {
  const list = anTersaring(), n = list.filter(t => antreanPilih.has(String(t.id_transaksi))).length;
  const semua = $('#an-semua'), hapus = $('#an-hapus');
  if (semua) semua.checked = list.length > 0 && n === list.length;
  if (hapus) hapus.hidden = me.role !== 'admin';
}

async function anAmbil() {
  const [trx, riwayat] = await Promise.all([call('transaksi'), call('riwayat')]);
  antrean = trx.filter(t => !t.dihapus); // yang dihapus tetap ada di laporan
  antreanFile = new Map(riwayat.map(r => [String(r.id_transaksi), r.link_folder_drive || r.link_hasil_utama]).filter(x => x[1]));
  antreanSelesai = new Map(riwayat.map(r => [String(r.id_transaksi), anWaktuServer(r.waktu_selesai)]).filter(x => x[1]));
  anRender();
}

async function anHapus(daftar) {
  if (!daftar.length) return;
  const siapa = daftar.length === 1 ? `${daftar[0].id_transaksi} (${daftar[0].nama_pelanggan})` : `${daftar.length} antrean`;
  const aktif = daftar.some(t => anStatus(t) === 'aktif') ? '\nPERHATIAN: ada sesi yang masih AKTIF.' : '';
  if (!confirm(`Hapus ${siapa}?\nHilang dari Antrean dan folder fotonya di Drive dipindah ke Sampah. Data laporan tetap ada.${aktif}`)) return;
  await call('hapusTrx', { ids: daftar.map(t => t.id_transaksi) });
  daftar.forEach(t => antreanPilih.delete(String(t.id_transaksi)));
  await anAmbil();
}

async function muatAntrean() {
  const ant = $('#antrean');
  if (!ant) return;
  if (!ant.dataset.siap) {
    ant.dataset.siap = '1';
    ant.addEventListener('click', anKlik);
    ant.addEventListener('change', anUbah);
    ant.addEventListener('input', e => {
      if (e.target.id !== 'an-cari') return;
      antreanPilih.clear();
      anRender();
    });
  }
  if (!paket.length) paket = await call('paket');
  await anAmbil();

  clearInterval(antreanJam);
  antreanDetikKe = 0;
  antreanJam = setInterval(() => {
    if (ant.hidden || !ant.isConnected) { clearInterval(antreanJam); return; }
    antrean.forEach(t => {
      const el = [...ant.querySelectorAll('[data-timer]')].find(x => x.dataset.timer === String(t.id_transaksi));
      if (el) el.textContent = '⌛ ' + anTimer(anSisa(t));
    });
    ant.querySelectorAll('[data-48]').forEach(el => el.textContent = anTeks48(el.getAttribute('data-48')));
    // muat ulang data tiap 10 detik agar perubahan dari layar booth ikut tampil
    if (++antreanDetikKe % 10 === 0) anAmbil().catch(err => console.warn('Gagal memuat antrean:', err));
  }, 1000);
}

function anUbah(e) {
  const el = e.target;
  if (el.dataset.pilih !== undefined) {
    el.checked ? antreanPilih.add(el.dataset.pilih) : antreanPilih.delete(el.dataset.pilih);
    anInfoPilih();
  } else if (el.id === 'an-semua') {
    anTersaring().forEach(t => el.checked ? antreanPilih.add(String(t.id_transaksi)) : antreanPilih.delete(String(t.id_transaksi)));
    anRender();
  } else if (el.id === 'an-dari' || el.id === 'an-sampai') {
    antreanPilih.clear();
    anRender();
  }
}

async function anKlik(e) {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  if (b.dataset.view) {
    localStorage.setItem('ay_antrean_view', b.dataset.view);
    anRender();
    return;
  }
  if (b.dataset.tab) {
    antreanTab = b.dataset.tab;
    antreanPilih.clear();
    document.querySelectorAll('#antrean [data-tab]').forEach(x => x.classList.toggle('on', x === b));
    anRender();
    return;
  }
  const aksi = b.dataset.an, id = b.dataset.id;
  const t = antrean.find(x => String(x.id_transaksi) === id);
  const dipilih = anTersaring().filter(x => antreanPilih.has(String(x.id_transaksi)));

  if ((aksi === 'hapus' || aksi === 'massal') && !dipilih.length) {
    alert('Centang antrean terlebih dahulu.');
  } else if (aksi === 'tambah') {
    await buka('kasir');
    bukaModalTrx();
  } else if (aksi === 'massal') {
    anCetakStruk(dipilih);
  } else if (aksi === 'struk') {
    anCetakStruk([t]);
  } else if (aksi === 'file') {
    window.open(antreanFile.get(id), '_blank', 'noopener');
  } else if (aksi === 'hapus' || aksi === 'hapus1') {
    b.disabled = true; // cegah klik ganda
    try { await anHapus(aksi === 'hapus' ? dipilih : [t]); }
    finally { b.disabled = false; }
  } else if (t) {
    const nama = { aktif: 'Panggil', menunggu: 'Jeda', expired: 'Hentikan', batal: 'Void' }[aksi];
    if (!confirm(`${nama} sesi ${t.kode_sesi} (${t.nama_pelanggan})?`)) return;
    const status = aksi === 'menunggu' && anStatus(t) !== 'menunggu' ? 'paused' : aksi;
    await call('status', { id: t.id_transaksi, status });
    await anAmbil();
  }
}

function anCetakStruk(daftar) {
  muatRiwayatKasir();
  const win = window.open('', '_blank', 'width=460,height=680');
  if (!win) { alert('Izinkan pop-up untuk mencetak struk.'); return; }
  const simpanTrx = lastTrx;
  const gambar = daftar.map(t => {
    const lokal = riwayatKasir.find(x => x.kode === t.kode_sesi);
    const c = document.createElement('canvas');
    c.width = 440; c.height = 610;
    lastTrx = lokal || {
      kode: t.kode_sesi, nama: t.nama_pelanggan, paket: t.nama_paket,
      cetakEkstra: Number(t.add_on_cetak || 0), metode: String(t.metode_bayar || '-').toUpperCase(),
      diskon: Number(t.diskon || 0), total: Number(t.total || t.total_bayar || 0),
      bayar: Number(t.uang_bayar || 0), kembali: Number(t.kembalian || 0),
      waktu: anDibuat(t) || new Date()
    };
    gambarStrukCanvas(c);
    return `<img src="${c.toDataURL('image/png')}">`;
  });
  lastTrx = simpanTrx;
  win.document.write(`<html><head><title>Struk</title><style>body{margin:0;text-align:center}img{max-width:100%;display:block;margin:auto;break-after:page}img:last-child{break-after:auto}</style></head><body onload="window.print();window.close()">${gambar.join('')}</body></html>`);
  win.document.close();
}

// ---------- PAKET & HARGA ----------
let paketTerpilih = new Set();
function formatDurasiLabel(detik) {
  const s = Number(detik || 0);
  if (s >= 60 && s % 60 === 0) return `${s / 60} menit (${s} dtk)`;
  if (s >= 60) return `${Math.floor(s / 60)} mnt ${s % 60} dtk (${s} dtk)`;
  return `${s} detik`;
}
function updatePreviewDurasi() {
  const val = Number($('#fp-durasi')?.value || 0);
  const sat = $('#fp-satuan')?.value || 'menit';
  const totalDetik = sat === 'menit' ? Math.round(val * 60) : Math.round(val);
  const info = $('#fp-durasi-info');
  if (info) info.innerHTML = `Disimpan ke database sebagai: <b>${totalDetik} detik</b>`;
}
function bukaModalPaket() { const modal = $('#pkg-modal'); if (!modal) return; modal.hidden = false; document.body.style.overflow = 'hidden'; setTimeout(() => $('#fp-nama')?.focus(), 50); }
function bukaModalTambahPaket() { resetFormPaket(); bukaModalPaket(); }
function tutupModalPaket() { const modal = $('#pkg-modal'); if (!modal) return; modal.hidden = true; document.body.style.overflow = ''; }
function handleBackdropClick(e) { if (e.target && e.target.id === 'pkg-modal') tutupModalPaket(); }
window.addEventListener('keydown', e => { if (e.key === 'Escape') { const modal = $('#pkg-modal'); if (modal && !modal.hidden) tutupModalPaket(); } });
async function muatPaket() { paket = await call('paket'); const validNames = new Set(paket.map(p => p.nama_paket)); paketTerpilih = new Set([...paketTerpilih].filter(n => validNames.has(n))); renderTabelPaket(); }
function getPaketTersaring() {
  const q = ($('#pkg-search')?.value || '').trim().toLowerCase(), sort = $('#pkg-sort')?.value || 'az';
  let list = [...paket];
  if (q) list = list.filter(p => String(p.nama_paket || '').toLowerCase().includes(q));
  if (sort === 'az') list.sort((a, b) => String(a.nama_paket).localeCompare(String(b.nama_paket), 'id'));
  if (sort === 'za') list.sort((a, b) => String(b.nama_paket).localeCompare(String(a.nama_paket), 'id'));
  if (sort === 'harga_asc') list.sort((a, b) => Number(a.harga) - Number(b.harga));
  if (sort === 'harga_desc') list.sort((a, b) => Number(b.harga) - Number(a.harga));
  return list;
}
function renderTabelPaket() {
  const tbody = $('#pkg-tbody'); if (!tbody) return;
  const list = getPaketTersaring(), countEl = $('#pkg-count');
  if (countEl) countEl.textContent = paket.length;
  if (!list.length) tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">Tidak ada paket ditemukan.</td></tr>';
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
  }).join('');
  const checkAll = $('#pkg-check-all'); if (checkAll) checkAll.checked = list.length > 0 && list.every(p => paketTerpilih.has(p.nama_paket));
  const jml = paketTerpilih.size, info = $('#pkg-selected-info'), btnDel = $('#btn-bulk-delete');
  if (info) { info.hidden = jml === 0; info.textContent = `${jml} dipilih`; }
  if (btnDel) btnDel.disabled = jml === 0;
}
function togglePilihPaket(nama, checked) { if (checked) paketTerpilih.add(nama); else paketTerpilih.delete(nama); renderTabelPaket(); }
function togglePilihSemuaPaket(checked) { getPaketTersaring().forEach(p => checked ? paketTerpilih.add(p.nama_paket) : paketTerpilih.delete(p.nama_paket)); renderTabelPaket(); }
function editPaket(nama) {
  const p = paket.find(x => x.nama_paket === nama); if (!p) return;
  $('#fp-orig').value = p.nama_paket; $('#fp-nama').value = p.nama_paket; $('#fp-harga').value = p.harga;
  $('#fp-qty').value = p.qty_cetak; $('#fp-addon').value = p.harga_addon ?? 0;
  const d = Number(p.durasi_detik || 0);
  if (d >= 60 && d % 60 === 0) { $('#fp-satuan').value = 'menit'; $('#fp-durasi').value = d / 60; }
  else { $('#fp-satuan').value = 'detik'; $('#fp-durasi').value = d; }
  updatePreviewDurasi();
  $('#fp-title').textContent = `Edit Paket: ${p.nama_paket}`; $('#fp-submit').textContent = 'Update Paket';
  bukaModalPaket();
}
function resetFormPaket() { const f = $('#fp'); if (f) f.reset(); $('#fp-orig').value = ''; $('#fp-satuan').value = 'menit'; $('#fp-title').textContent = 'Tambah Paket Baru'; $('#fp-submit').textContent = 'Simpan Paket'; updatePreviewDurasi(); }
async function simpanPaketUI(e) {
  e.preventDefault(); const btn = $('#fp-submit'), origText = btn ? btn.textContent : 'Simpan Paket';
  if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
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
  } finally { if (btn) { btn.disabled = false; btn.textContent = origText; } }
}
async function hapusSatuPaket(nama) { if (!confirm(`Hapus paket "${nama}"?`)) return; await call('hapusPaket', { nama_paket: nama }); paketTerpilih.delete(nama); await muatPaket(); }
async function hapusPaketTerpilih() { const names = [...paketTerpilih]; if (!names.length || !confirm(`Hapus ${names.length} paket yang dipilih?`)) return; await call('hapusPaket', { names }); paketTerpilih.clear(); await muatPaket(); }

// ---------- QRIS, REKENING & STRUK ----------
let lastTrx = {
  kode: 'PB-000000', nama: '-', paket: 'Frame 1', cetakEkstra: 0,
  metode: 'TUNAI', total: 0, bayar: 0, kembali: 0, waktu: new Date()
};

function stepCetak(delta) {
  const el = document.getElementById('f-cetak');
  if (!el) return;
  el.value = Math.max(0, parseInt(el.value || '0', 10) + delta);
  hitung();
}

function salinTeks(id, label) {
  const teks = document.getElementById(id)?.textContent?.trim();
  if (!teks) return;
  navigator.clipboard.writeText(teks).then(() => alert(`${label} (${teks}) berhasil disalin!`));
}

function editRekening() {
  const owner = prompt('Nama Pemilik / Merchant:', localStorage.getItem('ay_owner') || 'Ay Studio');
  if (owner === null) return;
  const bca = prompt('No. Rekening BCA:', localStorage.getItem('ay_bca') || '1234-5678-90');
  const bni = prompt('No. Rekening BNI:', localStorage.getItem('ay_bni') || '9876-5432-10');
  const dana = prompt('No. DANA:', localStorage.getItem('ay_dana') || '0812-3456-7890');
  localStorage.setItem('ay_owner', owner || 'Ay Studio');
  localStorage.setItem('ay_bca', bca || '-');
  localStorage.setItem('ay_bni', bni || '-');
  localStorage.setItem('ay_dana', dana || '-');
  muatRekening();
}

function muatRekening() {
  const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  setText('qris-owner-name', localStorage.getItem('ay_owner') || 'Ay Studio');
  setText('rek-bca', localStorage.getItem('ay_bca') || '1234-5678-90');
  setText('rek-bni', localStorage.getItem('ay_bni') || '9876-5432-10');
  setText('rek-dana', localStorage.getItem('ay_dana') || '0812-3456-7890');
  const qrisImg = localStorage.getItem('ay_qris_img');
  const qrisEl = document.getElementById('qris-img');
  if (qrisEl && qrisImg) qrisEl.src = qrisImg;
}

function gantiQris(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const qrisEl = document.getElementById('qris-img');
    if (qrisEl) qrisEl.src = reader.result;
    localStorage.setItem('ay_qris_img', reader.result);
  };
  reader.readAsDataURL(file);
}

function tampilkanKodeSesi(kodeSesi, totalAngka, bayarAngka, kembaliAngka) {
  const nama = document.getElementById('f-nama')?.value || '-';
  const paketEl = document.getElementById('pp');
  const paketNama = paketEl?.options[paketEl.selectedIndex]?.text || 'Frame';
  const cetakEkstra = parseInt(document.getElementById('f-cetak')?.value || '0', 10);
  const metode = document.getElementById('f-metode')?.value || 'tunai';

  lastTrx = { diskon: getDiskon(hargaKotor()), kode: kodeSesi, nama, paket: paketNama, cetakEkstra, metode: metode.toUpperCase(), total: totalAngka, bayar: bayarAngka, kembali: kembaliAngka, waktu: new Date() };
  document.getElementById('kode-display').textContent = kodeSesi;
  document.getElementById('kode').textContent = `Bayar ${rp(bayarAngka)}, Kembali ${rp(kembaliAngka)}`;
  document.getElementById('sesi-status-badge').textContent = 'Transaksi Selesai';
  document.getElementById('sesi-empty').hidden = true;
  document.getElementById('sesi-active').hidden = false;
}

function resetKasirBaru() {
  document.getElementById('fk')?.reset();
  renderRiwayatKasir();
  toggleQrisPanel();
}

function bukaModalStruk() { gambarStrukCanvas(); document.getElementById('struk-modal').hidden = false; }
function tutupModalStruk() { document.getElementById('struk-modal').hidden = true; }

function gambarStrukCanvas(c = document.getElementById('struk-canvas')) {
  if (!c) return;
  const ctx = c.getContext('2d'), w = c.width, h = c.height;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#5b3df5'; ctx.fillRect(0, 0, w, 108);
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif'; ctx.fillText('AY STUDIO', w / 2, 52);
  ctx.font = '14px "Plus Jakarta Sans", sans-serif'; ctx.fillStyle = '#e5e0f5'; ctx.fillText('Photobooth & Self Photo Studio', w / 2, 78);

  ctx.fillStyle = '#f2efff'; ctx.fillRect(30, 128, w - 60, 88);
  ctx.fillStyle = '#645e82'; ctx.font = 'bold 12px sans-serif'; ctx.fillText('KODE SESI PELANGGAN', w / 2, 154);
  ctx.fillStyle = '#5b3df5'; ctx.font = 'bold 34px sans-serif'; ctx.fillText(lastTrx.kode, w / 2, 196);

  const drawDash = y => { ctx.setLineDash([6, 6]); ctx.strokeStyle = '#d9d3eb'; ctx.beginPath(); ctx.moveTo(30, y); ctx.lineTo(w - 30, y); ctx.stroke(); ctx.setLineDash([]); };
  const row = (label, val, y, bold = false, color = '#191436') => {
    ctx.textAlign = 'left'; ctx.font = (bold ? 'bold ' : '') + '14px sans-serif'; ctx.fillStyle = '#645e82'; ctx.fillText(label, 34, y);
    ctx.textAlign = 'right'; ctx.fillStyle = color; ctx.fillText(val, w - 34, y);
  };

  row('Tanggal', new Date(lastTrx.waktu).toLocaleString('id-ID'), 248);
  row('Pelanggan', lastTrx.nama, 276); row('Metode', lastTrx.metode, 304); drawDash(324);
  row('Paket / Frame', lastTrx.paket, 356, true); row('Cetak Ekstra', `${lastTrx.cetakEkstra} pcs`, 384); drawDash(404);
  const uangRp = n => `Rp ${Number(n).toLocaleString('id-ID')}`;
  if (lastTrx.diskon) row('Potongan / Diskon', `- ${uangRp(lastTrx.diskon)}`, 426);
  row('Total Tagihan', uangRp(lastTrx.total), 450, true, '#e11d48');
  row('Uang Diterima', uangRp(lastTrx.bayar), 476);
  row('Kembalian', uangRp(lastTrx.kembali), 502, true, '#059669'); drawDash(524);

  ctx.textAlign = 'center'; ctx.fillStyle = '#645e82'; ctx.font = '13px sans-serif'; ctx.fillText('Terima kasih telah berkunjung ke Ay Studio!', w / 2, 558);
  ctx.font = 'bold 12px sans-serif'; ctx.fillStyle = '#5b3df5'; ctx.fillText('Simpan kode sesi ini untuk mulai berfoto.', w / 2, 582);
}

function unduhStrukPNG() {
  const c = document.getElementById('struk-canvas'); if (!c) return;
  const a = document.createElement('a'); a.download = `Struk-${lastTrx.kode}-AyStudio.png`; a.href = c.toDataURL('image/png'); a.click();
}
function cetakStrukLangsung() {
  const c = document.getElementById('struk-canvas'); if (!c) return;
  const win = window.open('', '_blank', 'width=420,height=640');
  win.document.write(`<html><head><title>Struk ${lastTrx.kode}</title><style>body{margin:0;text-align:center;}img{max-width:100%;height:auto;}</style></head><body onload="window.print();window.close();"><img src="${c.toDataURL('image/png')}" /></body></html>`);
  win.document.close();
}
function bagikanStrukWA() {
  const pesan = `*STRUK AY STUDIO*%0AKode Sesi: *${lastTrx.kode}*%0APaket: ${lastTrx.paket}%0ACetak Ekstra: ${lastTrx.cetakEkstra}%0ATotal: Rp ${Number(lastTrx.total).toLocaleString('id-ID')}%0ABayar: Rp ${Number(lastTrx.bayar).toLocaleString('id-ID')}%0AKembali: Rp ${Number(lastTrx.kembali).toLocaleString('id-ID')}%0A%0ATerima kasih telah berkunjung ke Ay Studio!`;
  window.open(`https://wa.me/?text=${pesan}`, '_blank');
}

// ---------- POPUP TAMBAH TRANSAKSI ----------
function bukaModalTrx() {
  $('#fk').reset();
  tampilDaftarPaket();
  toggleQrisPanel();
  hitung();
  $('#trx-modal').hidden = false;
  $('#f-nama').focus();
}

function tutupModalTrx() { $('#trx-modal').hidden = true; }

const URUTAN = [
  ['A-Z', (a, b) => a.nama_paket.localeCompare(b.nama_paket, 'id', { numeric: true })],
  ['Z-A', (a, b) => b.nama_paket.localeCompare(a.nama_paket, 'id', { numeric: true })],
  ['Termurah', (a, b) => a.harga - b.harga],
  ['Termahal', (a, b) => b.harga - a.harga]
];
let urutan = 0;

function gantiUrutan() {
  urutan = (urutan + 1) % URUTAN.length;
  tampilDaftarPaket();
}

function tampilDaftarPaket() {
  const dipilih = $('#pp').value;
  const cari = $('#f-cari').value.trim().toLowerCase();
  const angka = cari.replace(/^rp|[.\s]/g, '');
  $('#btn-urut').textContent = '⇅ ' + URUTAN[urutan][0];
  $('#trx-daftar').innerHTML = paket
    .filter(p => p.nama_paket.toLowerCase().includes(cari) || (/^\d+$/.test(angka) && String(p.harga).includes(angka)))
    .sort(URUTAN[urutan][1])
    .map(p => `<tr class="${p.nama_paket === dipilih ? 'on' : ''}" onclick="pilihPaket(${paket.indexOf(p)})">
      <td><button type="button">${esc(p.nama_paket)}</button><br><small>${esc(formatDurasiLabel(p.durasi_detik))}</small></td>
      <td>${rp(p.harga_addon)}</td>
      <td><b>${rp(p.harga)}</b></td>
    </tr>`).join('') || '<tr><td colspan="3">Paket tidak ditemukan.</td></tr>';
}

function pilihPaket(i) {
  $('#pp').value = paket[i].nama_paket;
  tampilDaftarPaket();
  hitung();
}