// ===== PENGATURAN MENU: cukup edit bagian ini =====
const ROLE_LABEL = { admin: 'Admin', kasir: 'Kasir' };

// Kumpulan ikon SVG modern (line icon)
const ICONS = {
  kasir:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/></svg>`,
  antrean: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2M13 17v2M13 11v2"/></svg>`,
  riwayat: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
  shift:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
  laporan: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`,
  paket:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
  frame:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>`,
  users:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  logs:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`
};

const MENU = [
  { id: 'kasir',   label: 'Transaksi',          role: ['admin', 'kasir'] },
  { id: 'antrean', label: 'Antrean',            role: ['admin', 'kasir'] },
  { id: 'riwayat', label: 'Riwayat & reprint',  role: ['admin', 'kasir'] },
  { id: 'shift',   label: 'Tutup shift',        role: ['admin', 'kasir'] },
  { id: 'laporan', label: 'Laporan',            role: ['admin'] },
  { id: 'paket',   label: 'Paket',              role: ['admin'] },
  { id: 'frame',   label: 'Frame',              role: ['admin'] },
  { id: 'users',   label: 'Pengguna',           role: ['admin'] },
  { id: 'logs',    label: 'Log',                role: ['admin'] }
];

const roleAktif = () => (ROLE_LABEL[me?.role] ? me.role : 'kasir');
const menuUntukRole = () => MENU.filter(m => m.role.includes(roleAktif()));

// Menangani perpindahan status aktif + memanggil fungsi buka() bawaan Anda
function pilihMenu(id) {
  document.querySelectorAll('#nav-menu .nav-item').forEach(el => {
    el.classList.toggle('active', el.id === `m-${id}`);
  });
  if (typeof buka === 'function') buka(id);
}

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
    .map((m, idx) => `
      <button
        type="button"
        id="m-${m.id}"
        class="nav-item"
        style="--i: ${idx}"
        onclick="pilihMenu('${m.id}')"
      >
        <span class="nav-icon">${ICONS[m.id] || ''}</span>
        <span class="nav-label">${m.label}</span>
      </button>
    `)
    .join('');

  // Tandai item pertama sebagai aktif secara default saat pertama kali render
  const firstMenu = menuUntukRole()[0];
  if (firstMenu) {
    const el = $(`#m-${firstMenu.id}`);
    if (el) el.classList.add('active');
  }
}