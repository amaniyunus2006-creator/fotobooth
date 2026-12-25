// ===== PENGATURAN MENU: cukup edit bagian ini =====
// id    : nama file di folder admin (id.html) DAN id elemen utama di dalamnya
// role  : siapa saja yang boleh melihat
// muat  : (opsional) fungsi yang dijalankan saat menu dibuka
const ROLE_LABEL = { admin: 'Admin', kasir: 'Kasir' };

const MENU = [
  { id: 'kasir',   label: '💵 Transaksi',          role: ['admin', 'kasir'] },
  { id: 'antrean', label: '🎟️ Antrean',            role: ['admin', 'kasir'] },
  { id: 'riwayat', label: '🖼️ Riwayat & reprint', role: ['admin', 'kasir'] },
  { id: 'shift',   label: '🔐 Tutup shift',        role: ['admin', 'kasir'] },
  { id: 'laporan', label: '📈 Laporan',            role: ['admin'] },
  { id: 'paket',   label: '📦 Paket',              role: ['admin'] },
  { id: 'frame',   label: '🎨 Frame',              role: ['admin'] },
  { id: 'users',   label: '👥 Pengguna',           role: ['admin'] },
  { id: 'logs',    label: '🕘 Log',                role: ['admin'] }
];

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
  $('#nav-booth').href = isAdminPage ? '../foto.html' : 'foto.html';
  $('#nav-keluar').onclick = keluar;
  $('#nav-menu').innerHTML = menuUntukRole()
    .map(m => `<button id="m-${m.id}" onclick="buka('${m.id}')">${m.label}</button>`)
    .join('');
}