let me, paket = [], kotak = [], img = new Image(), gambarBaru, awal;
const $ = s => document.querySelector(s), esc = v => String(v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const call = (a,d) => api(a,d,me.token), rp = n => 'Rp' + Number(n).toLocaleString('id'), data = f => Object.fromEntries(new FormData(f));
window.onunhandledrejection = e => alert(e.reason.message);
// [id section, label menu, role]
const MENU = [['kasir','💵 Transaksi'],['antrean','🎟️ Antrean'],['riwayat','🖼️ Riwayat & reprint'],['shift','🔐 Tutup shift'],['laporan','📈 Laporan',1],['paket','📦 Paket',1],['frame','🎨 Frame',1],['users','👥 Pengguna',1],['logs','🕘 Log',1]];
const tabel = (k,r,aksi) => `<table><tr>${k.map(x => `<th>${x.replace(/_/g,' ')}</th>`).join('')}</tr>${r.map((o,i) => `<tr>${k.map(x => `<td>${esc(o[x])}</td>`).join('')}${aksi ? `<td>${aksi(o,i)}</td>` : ''}</tr>`).join('')}</table>`;
async function masuk(e){ e.preventDefault(); me = await api('login', data(e.target)); $('#login').hidden = true; $('#app').hidden = false;
  $('#nav').innerHTML = `<h3>${esc(me.nama)}</h3>` + MENU.filter(m => !m[2] || me.role === 'admin').map(m => `<button id="m-${m[0]}" onclick="buka('${m[0]}')">${m[1]}</button>`).join('') + '<a href="foto.html" target="_blank" style="color:#fff">Buka layar booth</a><button onclick="location.reload()">Keluar</button>';
  buka('kasir'); }
let riw = [];
async function buka(id){
  MENU.forEach(([m]) => { $('#'+m).hidden = m !== id; const b = $('#m-'+m); if (b) b.className = m === id ? 'on' : ''; });
  if (id === 'kasir') { paket = await call('paket'); $('#pp').innerHTML = paket.map(p => `<option>${esc(p.nama_paket)}</option>`).join(''); hitung(); }
  if (id === 'antrean') $('#antrean').innerHTML = '<h2>Antrean</h2>' + tabel(['nama_pelanggan','kode_sesi','nama_paket','status_sesi'], await call('transaksi'), o => [['aktif','Panggil'],['menunggu','Jeda'],['expired','Hentikan'],...(me.role === 'admin' ? [['batal','Void']] : [])].map(([s,l]) => `<button onclick="ubah('${esc(o.id_transaksi)}','${s}')">${l}</button>`).join(' '));
  if (id === 'riwayat') { riw = await call('riwayat'); $('#riwayat').innerHTML = '<h2>Riwayat foto</h2>' + tabel(['id_transaksi','nama_frame','filter','status_kirim'], riw, (o,i) => `<a href="${esc(o.link_hasil_utama)}" target="_blank">Buka / cetak ulang</a> <button onclick="reprint(${i})">Catat reprint</button> <button onclick="wa(${i})">WhatsApp</button>`); }
  if (id === 'users') $('#du').innerHTML = tabel(['username','nama_lengkap','role','status'], await call('users'));
  if (id === 'logs') $('#logs').innerHTML = '<h2>Log aktivitas</h2>' + tabel(['waktu','id_user','aksi','id_referensi','keterangan'], await call('logs'));
  if (id === 'frame') { const f = await call('frames'); $('#lf').textContent = 'Tersimpan: ' + (f.map(x => x.nama_frame).join(', ') || 'belum ada'); }
  if (id === 'laporan') { const t = (await call('transaksi')).filter(x => x.status_bayar === 'lunas');
    const grup = (j,f) => `<h3>${j}</h3>` + Object.entries(t.reduce((o,x) => (o[f(x)] = (o[f(x)] || 0) + Number(x.total_harga), o), {})).map(([k,v]) => `${esc(k)}: <b>${rp(v)}</b><br>`).join('');
    $('#laporan').innerHTML = `<h2>Laporan</h2><p class="besar">${rp(t.reduce((n,x) => n + Number(x.total_harga), 0))}</p>` + grup('Harian', x => x.tanggal.slice(0,10)) + grup('Bulanan', x => x.tanggal.slice(0,7)) + grup('Metode', x => x.metode_bayar) + grup('Jam ramai', x => x.tanggal.slice(11,13)+'.00'); }
}
// ---------- kasir: total dan kembalian ----------
function hitung(){ const f = $('#fk'), p = paket.find(x => x.nama_paket === f.nama_paket.value); if (!p) return;
  const total = Number(p.harga) + Math.max(0, Math.floor(f.add_on_cetak.value || 0)) * Number(p.harga_addon), tunai = f.metode_bayar.value === 'tunai', sisa = Number(f.uang_bayar.value) - total;
  $('#total').textContent = rp(total); f.uang_bayar.hidden = !tunai;
  $('#cepat').innerHTML = tunai ? [...new Set([total,50000,100000,200000])].filter(n => n >= total).map(n => `<button type="button" onclick="uang(${n})">${n === total ? 'Uang pas' : rp(n)}</button>`).join(' ') : '';
  $('#kembali').textContent = !tunai ? '' : sisa < 0 ? 'Kurang ' + rp(-sisa) : 'Kembali ' + rp(sisa); $('#ok').disabled = tunai && sisa < 0; }
function uang(n){ $('#fk').uang_bayar.value = n; hitung(); }
async function bayar(e){ e.preventDefault(); $('#ok').disabled = true;
  try { const t = await call('buatTrx', data(e.target)); $('#kode').textContent = `Kode sesi ${t.kode_sesi}. ${t.catatan || ''}`; e.target.reset(); } finally { hitung(); } }
async function ubah(id,status){ if (confirm(status + ' ' + id + '?')) { await call('status',{id,status}); buka('antrean'); } }
async function reprint(i){ await call('reprint',{id:riw[i].id_transaksi}); alert('Reprint dicatat'); }
async function wa(i){ const no = prompt('Nomor WA (62...)'); if (!no) return; window.open(`https://wa.me/${no.replace(/\D/g,'')}?text=${encodeURIComponent('Foto kamu: ' + riw[i].link_folder_drive)}`); await call('kirim',{id:riw[i].id_riwayat}); }
async function tutup(e){ e.preventDefault(); const r = await call('shift', data(e.target)); $('#hs').textContent = `Sistem ${rp(r.total_tunai_sistem)}, fisik ${rp(r.uang_fisik)}, selisih ${rp(r.selisih)}`; }
async function kirimForm(e,a){ e.preventDefault(); const f = e.target; await call(a, data(f)); f.reset(); alert('Tersimpan'); if (a === 'simpanUser') buka('users'); }
// ---------- admin: atur posisi foto pada frame ----------
const cv = $('#cv'), titik = e => { const r = cv.getBoundingClientRect(); return [(e.clientX-r.left)/r.width, (e.clientY-r.top)/r.height]; };
const semua = () => $('#ganda').checked ? [...kotak, ...kotak.map(k => [k[0]+.5, k[1], k[2], k[3]])] : kotak;
function lukis(){ const g = cv.getContext('2d'); g.drawImage(img,0,0); semua().forEach((k,i) => { g.fillStyle = '#5b3df599'; g.fillRect(k[0]*cv.width,k[1]*cv.height,k[2]*cv.width,k[3]*cv.height); g.fillStyle = '#fff'; g.font = '40px sans-serif'; g.fillText(i%kotak.length+1,k[0]*cv.width+10,k[1]*cv.height+45); }); }
$('#ff').onchange = e => { const r = new FileReader(); r.onload = () => { gambarBaru = r.result; img.onload = () => { cv.width = img.width; cv.height = img.height; kotak = []; lukis(); }; img.src = gambarBaru; }; r.readAsDataURL(e.target.files[0]); };
cv.onpointerdown = e => awal = titik(e);
cv.onpointerup = e => { const [x,y] = titik(e), w = Math.abs(x-awal[0]), h = Math.abs(y-awal[1]); if (w > .03 && h > .03 && kotak.length < 4) { kotak.push([Math.min(x,awal[0]), Math.min(y,awal[1]), w, h]); lukis(); } };
async function simpanFrame(){ if (kotak.length !== 4) return alert('Buat 4 kotak dulu'); await call('simpanFrame',{nama_frame:$('#fn').value.trim(), gambar:gambarBaru, slots:semua()}); alert('Frame tersimpan'); buka('frame'); }
