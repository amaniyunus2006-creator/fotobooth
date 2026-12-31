// ===== PENGATURAN MENU: cukup edit bagian ini =====
// id    : nama file di folder admin (id.html) DAN id elemen utama di dalamnya
// role  : siapa saja yang boleh melihat
// muat  : (opsional) fungsi yang dijalankan saat menu dibuka
const ROLE_LABEL = { admin: 'Admin', kasir: 'Kasir' };

const MENU = [
  { id: 'kasir',   label: 'Transaksi',          role: ['admin', 'kasir'] },
  { id: 'antrean', label: 'Antrean',            role: ['admin', 'kasir'] },
  { id: 'riwayat', label: 'Riwayat & reprint', role: ['admin', 'kasir'] },
  { id: 'shift',   label: 'Tutup shift',        role: ['admin', 'kasir'] },
  { id: 'laporan', label: 'Laporan',            role: ['admin'] },
  { id: 'paket',   label: 'Paket',              role: ['admin'] },
  { id: 'frame',   label: 'Frame',              role: ['admin'] },
  { id: 'users',   label: 'Pengguna',           role: ['admin'] },
  { id: 'logs',    label: 'Log',                role: ['admin'] }
];

// Ikon menu (nama = id menu)
const IKON = {
  kasir:   '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
  antrean: '<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z"/>',
  riwayat: '<path d="M6 3h9l4 4v14H6zM9 12h7M9 16h7"/>',
  shift:   '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  laporan: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  paket:   '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
  frame:   '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 16l-5-5L5 21"/>',
  users:   '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6"/>',
  logs:    '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  booth:   '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 21h8M12 16v5"/>',
  keluar:  '<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>'
};
const isi = (id, label) => `<svg viewBox="0 0 24 24">${IKON[id] || '<circle cx="12" cy="12" r="4"/>'}</svg><span>${label}</span>`;

// Role yang tidak dikenal diperlakukan sebagai kasir
const roleAktif = () => (ROLE_LABEL[me?.role] ? me.role : 'kasir');
const menuUntukRole = () => MENU.filter(m => m.role.includes(roleAktif()));

async function renderNav() {
  const nav = $('#nav');
  if (!nav || !me) return;
  const res = await fetch(isAdminPage ? 'navbar.html' : 'admin/navbar.html');
  if (!res.ok) throw new Error('Gagal memuat navbar.html');
  nav.innerHTML = await res.text();

  $('#nav-nama').textContent = me.nama;
  $('#nav-role').textContent = ROLE_LABEL[roleAktif()];
  $('#nav-booth').href = isAdminPage ? '../camera/index.html' : 'foto.html';
  $('#nav-keluar').onclick = keluar;
  $('#nav-menu').innerHTML = menuUntukRole()
    .map(m => `<button id="m-${m.id}" onclick="buka('${m.id}')">${isi(m.id, m.label)}</button>`)
    .join('');

  $('#nav-booth').innerHTML = isi('booth', 'Buka layar booth');
  $('#nav-keluar').innerHTML = isi('keluar', 'Keluar');

  // Menu geser di HP / tablet tegak
  const tutup = () => document.body.classList.remove('nav-open');
  $('#nav-toggle').onclick = () => document.body.classList.add('nav-open');
  $('#nav-backdrop').onclick = tutup;
  $('#nav-panel').addEventListener('click', e => { if (e.target.closest('button, a')) tutup(); });
}