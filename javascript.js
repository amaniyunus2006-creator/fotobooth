// ===== JavaScript untuk index.html =====
let me; // data login (hilang saat refresh)
const $ = s => document.querySelector(s); // pintasan selector
const esc = v => String(v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'); // cegah XSS
const call = (a,d) => api(a,d,me && me.token); // request dengan token
window.onunhandledrejection = e => alert(e.reason.message); // tampilkan error
const menu = {kasir:'Transaksi',antrean:'Antrean',shift:'Tutup shift',laporan:'Laporan',paket:'Paket',users:'Pengguna'}; // isi navbar
const data = f => Object.fromEntries(new FormData(f)); // form -> objek

async function masuk(e){ // login
  e.preventDefault(); me = await api('login', data(e.target));
  $('#login').hidden = true; $('#nav').hidden = false;
  $('#nav').innerHTML = Object.keys(menu).filter(id => $('#'+id).dataset.role.includes(me.role)).map(id => `<button onclick="buka('${id}')">${menu[id]}</button>`).join('') + '<button onclick="location.reload()">Keluar</button>';
  buka('kasir');
}
async function buka(id){ // pindah section
  document.querySelectorAll('section').forEach(s => s.hidden = s.id !== id);
  if (id === 'kasir') $('#pilihPaket').innerHTML = (await call('paket')).map(p => `<option value="${esc(p.nama_paket)}">${esc(p.nama_paket)} (Rp${esc(p.harga)})</option>`).join('');
  if (id === 'antrean') antre();
  if (id === 'users') $('#daftarUser').innerHTML = tabel(['username','nama_lengkap','role','status'], await call('users'));
  if (id === 'laporan') { const t = (await call('transaksi')).filter(x => x.status_bayar === 'lunas'); // hitung rekap
    const jumlah = f => t.reduce((o,x) => (o[f(x)] = (o[f(x)] || 0) + Number(x.total_harga), o), {});
    const list = (judul,o) => `<b>${judul}</b><br>` + Object.entries(o).map(([k,v]) => `${esc(k)}: Rp${v.toLocaleString('id')}`).join('<br>') + '<br>';
    $('#rekap').innerHTML = list('Harian', jumlah(x => x.tanggal.slice(0,10))) + list('Bulanan', jumlah(x => x.tanggal.slice(0,7))) + list('Metode bayar', jumlah(x => x.metode_bayar)) + list('Per jam', jumlah(x => x.tanggal.slice(11,13) + '.00')); }
}
const tabel = (k,r,aksi) => `<table><tr>${k.map(x => `<th>${x}</th>`).join('')}</tr>${r.map(o => `<tr>${k.map(x => `<td>${esc(o[x])}</td>`).join('')}${aksi ? aksi(o) : ''}</tr>`).join('')}</table>`;
async function antre(){ // daftar antrean
  $('#tabel').innerHTML = tabel(['id_transaksi','nama_pelanggan','kode_sesi','status_sesi','total_harga'], await call('transaksi'), o =>
    `<td>${['aktif','menunggu','expired'].map(s => `<button onclick="ubah('${esc(o.id_transaksi)}','${s}')">${{aktif:'Panggil',menunggu:'Jeda',expired:'Hentikan'}[s]}</button>`).join(' ')}${me.role === 'admin' ? ` <button onclick="ubah('${esc(o.id_transaksi)}','batal')">Void</button>` : ''}</td>`);
}
async function ubah(id,status){ if (confirm(status + ' ' + id + '?')) { await call('status',{id,status}); antre(); } }
async function bayar(e){ e.preventDefault(); const t = await call('buatTrx', data(e.target)); $('#kode').textContent = `Kode sesi ${t.kode_sesi}, total Rp${t.total_harga}`; e.target.reset(); }
async function tutup(e){ e.preventDefault(); const r = await call('shift', data(e.target)); $('#hasilShift').textContent = `Sistem Rp${r.total_tunai_sistem}, fisik Rp${r.uang_fisik}, selisih Rp${r.selisih}`; }
async function kirim(e,aksi){ e.preventDefault(); const f = e.target; await call(aksi, data(f)); f.reset(); alert('Tersimpan'); if (aksi === 'simpanUser') buka('users'); }
