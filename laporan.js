// ---------- LAPORAN (muat SETELAH javascript.js) ----------
const LAP = { data: [], tab: 'harian', hal: 1, cari: '' };
const LAP_URL_XLSX = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
const lapBln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const lapIso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const lapUtc = s => new Date(s + 'T00:00:00Z');
const lapGeser = (s, n) => { const d = lapUtc(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const lapJumlah = r => r.reduce((n, x) => n + x.total, 0);
const lapGrup = (r, f) => r.reduce((o, x) => (o[f(x)] = (o[f(x)] || 0) + x.total, o), {});
const lapUrut = o => Object.entries(o).sort((a, b) => b[1] - a[1]);
const lapJam = x => x.tgl.slice(11, 13) || '00';
const lapNilai = id => $('#' + id).value;

async function muatLaporan() {
  if (!$('#laporan')) return;
  LAP.data = (await call('transaksi')).map(x => ({
    id: x.id_transaksi, tgl: String(x.tanggal || '').replace('T', ' '),
    metode: x.metode_bayar || '-', status: x.status_bayar || '-', total: Number(x.total_harga) || 0
  }));
  const isi = (id, semua, k) => {
    const lama = lapNilai(id);
    $('#' + id).innerHTML = `<option value="">${semua}</option>` +
      [...new Set(LAP.data.map(x => x[k]))].map(v => `<option>${esc(v)}</option>`).join('');
    $('#' + id).value = lama;
  };
  isi('l-metode', 'Semua metode', 'metode');
  isi('l-status', 'Semua status', 'status');
  if (!$('#l-dari').value) { $('#l-status').value = 'lunas'; lapPreset('bulan'); }
  else lapRender();
}

function lapPreset(p) {
  const now = new Date(), hari = lapIso(now);
  const awalData = LAP.data.map(x => x.tgl.slice(0, 10)).filter(Boolean).sort()[0] || hari;
  const dari = { hari, bulan: hari.slice(0, 8) + '01', tahun: hari.slice(0, 5) + '01-01', semua: awalData }[p];
  if (!dari) return;
  $('#l-dari').value = dari;
  $('#l-sampai').value = hari;
  lapRender();
}

// filter metode + status (tanpa tanggal), dipakai untuk tren & pembanding
const lapDasar = () => LAP.data.filter(x =>
  (!lapNilai('l-metode') || x.metode === lapNilai('l-metode')) &&
  (!lapNilai('l-status') || x.status === lapNilai('l-status')));
const lapRentang = (r, a, b) => r.filter(x => x.tgl.slice(0, 10) >= a && x.tgl.slice(0, 10) <= b);
const lapTersaring = () => lapRentang(lapDasar(), lapNilai('l-dari'), lapNilai('l-sampai'))
  .sort((a, b) => b.tgl.localeCompare(a.tgl));

function lapRender() {
  LAP.hal = 1;
  const dari = lapNilai('l-dari'), sampai = lapNilai('l-sampai');
  const r = lapTersaring(), total = lapJumlah(r), hari = lapIso(new Date());
  const n = Math.round((lapUtc(sampai) - lapUtc(dari)) / 864e5) + 1;
  const lalu = lapJumlah(lapRentang(lapDasar(), lapGeser(dari, -n), lapGeser(dari, -1)));
  const persen = lalu ? (total - lalu) / lalu * 100 : null;
  const metode = lapUrut(lapGrup(r, x => x.metode))[0];
  const jam = lapUrut(lapGrup(r, lapJam))[0];
  const kartu = (judul, nilai, ket) => `<article><h4>${judul}</h4><strong>${nilai}</strong><small>${ket}</small></article>`;
  $('#l-kartu').innerHTML =
    kartu('Total pendapatan', `<span data-angka="${total}">${rp(total)}</span>`,
      persen === null ? 'Belum ada data pembanding' : `<em class="${persen < 0 ? 'turun' : ''}">${persen >= 0 ? '+' : ''}${persen.toFixed(1)}%</em> vs periode sebelumnya`) +
    kartu('Transaksi hari ini', `<span data-angka="${lapJumlah(lapRentang(lapDasar(), hari, hari))}">Rp0</span>`, hari) +
    kartu('Metode terbanyak', metode ? esc(metode[0]) : '-', metode ? `${rp(metode[1])} (${Math.round(metode[1] / (total || 1) * 100)}%)` : 'Tidak ada data') +
    kartu('Jam paling ramai', jam ? `${jam[0]}:00 – ${String((+jam[0] + 1) % 24).padStart(2, '0')}:00` : '-', jam ? rp(jam[1]) : 'Tidak ada data');
  lapAnimasiAngka();
  lapGrafik();
  lapSamping(r, total);
  lapTabel();
}

function lapAnimasiAngka() {
  const diam = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('#laporan [data-angka]').forEach(el => {
    const akhir = +el.dataset.angka, mulai = performance.now();
    if (diam) return (el.textContent = rp(akhir));
    const jalan = t => {
      const p = Math.max(0, Math.min(1, (t - mulai) / 800));
      el.textContent = rp(Math.round(akhir * (1 - (1 - p) ** 3)));
      if (p < 1) requestAnimationFrame(jalan);
    };
    requestAnimationFrame(jalan);
  });
}

// Data grafik: [label, nilai, pembanding]
function lapDataGrafik() {
  const dasar = lapDasar(), dari = lapNilai('l-dari'), sampai = lapNilai('l-sampai');
  if (LAP.tab === 'metode') return lapUrut(lapGrup(lapTersaring(), x => x.metode)).map(([k, v]) => [k, v]);
  if (LAP.tab === 'jam') return Object.entries(lapGrup(lapTersaring(), lapJam)).sort().map(([k, v]) => [k + ':00', v]);
  if (LAP.tab === 'harian') {
    const g = lapGrup(dasar, x => x.tgl.slice(0, 10)), out = [];
    for (let d = sampai; d >= dari && out.length < 14; d = lapGeser(d, -1)) {
      const p = lapUtc(d); p.setUTCMonth(p.getUTCMonth() - 1);
      out.unshift([`${+d.slice(8)} ${lapBln[+d.slice(5, 7) - 1]}`, g[d] || 0, g[p.toISOString().slice(0, 10)] || 0]);
    }
    return out;
  }
  const th = +sampai.slice(0, 4);
  if (LAP.tab === 'bulanan') {
    const g = lapGrup(dasar, x => x.tgl.slice(0, 7));
    return lapBln.map((b, i) => {
      const m = '-' + String(i + 1).padStart(2, '0');
      return [b, g[th + m] || 0, g[th - 1 + m] || 0];
    });
  }
  const g = lapGrup(dasar, x => x.tgl.slice(0, 4));
  return [4, 3, 2, 1, 0].map(i => [String(th - i), g[th - i] || 0]);
}

function lapGrafik() {
  const d = lapDataGrafik(), W = 640, H = 250, kiri = 76, bawah = 220;
  const maks = Math.max(1, ...d.flatMap(x => [x[1], x[2] || 0])) * 1.15;
  const lebar = (W - kiri) / (d.length || 1), y = v => bawah - v / maks * 200;
  const bar = Math.min(18, lebar * .32), tengah = i => kiri + lebar * (i + .5);
  let s = [0, .25, .5, .75, 1].map(f => `<line class="garis" x1="${kiri}" x2="${W}" y1="${y(maks * f)}" y2="${y(maks * f)}"/><text x="0" y="${y(maks * f) + 4}">${rp(Math.round(maks * f))}</text>`).join('');
  d.forEach(([label, v, p], i) => {
    const kotak = (x, val, kelas, ket) => `<rect class="${kelas}" x="${x}" y="${y(val)}" width="${bar}" height="${bawah - y(val)}" rx="3" style="animation-delay:${i * 35}ms"><title>${esc(ket)}: ${rp(val)}</title></rect>`;
    s += kotak(tengah(i) - (p === undefined ? bar / 2 : bar), v, 'b1', label);
    if (p !== undefined) s += kotak(tengah(i) + 1, p, 'b2', label + ' (periode lalu)');
    s += `<text text-anchor="middle" x="${tengah(i)}" y="${bawah + 18}">${esc(label)}</text>`;
  });
  if (d.length > 1 && LAP.tab !== 'metode')
    s += `<path class="tren" pathLength="1" d="M${d.map((x, i) => `${tengah(i)},${y(x[1])}`).join(' L')}"/>`;
  const top = d.reduce((m, x, i) => x[1] > (d[m]?.[1] || 0) ? i : m, 0);
  if (d[top]?.[1]) s += `<text class="puncak" text-anchor="middle" x="${Math.min(W - 40, tengah(top))}" y="${y(d[top][1]) - 8}">${rp(d[top][1])}</text>`;
  $('#l-grafik').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik pendapatan ${LAP.tab}">${s}</svg>`;
  document.querySelectorAll('#l-tab button').forEach(b => b.classList.toggle('on', b.dataset.tab === LAP.tab));
}

function lapSamping(r, total) {
  const warna = ['#6d3df0', '#b79cff', '#3b82f6', '#f59e0b', '#10b981'];
  const m = lapUrut(lapGrup(r, x => x.metode));
  let awal = 0;
  const irisan = m.map(([, v], i) => {
    const p = v / (total || 1) * 100;
    const c = `<circle r="40" cx="50" cy="50" pathLength="100" stroke="${warna[i % 5]}" stroke-dasharray="${p} ${100 - p}" stroke-dashoffset="${-awal}"/>`;
    awal += p;
    return c;
  }).join('');
  const jam = lapUrut(lapGrup(r, lapJam)).slice(0, 4);
  $('#l-donat').innerHTML = `<svg viewBox="0 0 100 100">${irisan || '<circle r="40" cx="50" cy="50" stroke="#eee"/>'}</svg>` +
    m.map(([k, v], i) => `<p><i style="background:${warna[i % 5]}"></i>${esc(k)} (${Math.round(v / total * 100 || 0)}%) ${rp(v)}</p>`).join('');
  $('#l-jam').innerHTML = jam.map(([j, v]) => `<div><small>${rp(v)}</small><b style="height:${v / (jam[0][1] || 1) * 110}px"></b><span>${j}:00</span></div>`).join('') || '<p>Belum ada data</p>';
}

function lapTabel() {
  const q = LAP.cari.toLowerCase();
  const r = lapTersaring().filter(x => `${x.tgl} ${x.id} ${x.metode} ${x.status}`.toLowerCase().includes(q));
  const hal = Math.max(1, Math.ceil(r.length / 6));
  LAP.hal = Math.min(Math.max(1, LAP.hal), hal);
  const awal = (LAP.hal - 1) * 6, potong = r.slice(awal, awal + 6);
  $('#l-baris').innerHTML = potong.map(x => `<tr><td>${esc(x.tgl.slice(0, 16))}</td><td>${esc(x.id)}</td><td>${esc(x.metode)}</td><td><em class="${x.status === 'lunas' ? '' : 'turun'}">${esc(x.status)}</em></td><td>${rp(x.total)}</td><td><button data-unduh="${esc(x.id)}" aria-label="Unduh ${esc(x.id)}">⭳</button></td></tr>`).join('')
    || '<tr><td colspan="6">Tidak ada transaksi. Ubah filter tanggal atau pencarian.</td></tr>';
  $('#l-hal').innerHTML = `<span>Menampilkan ${r.length ? awal + 1 : 0}–${awal + potong.length} dari ${r.length} data</span>
    <span><button data-hal="-1" ${LAP.hal === 1 ? 'disabled' : ''}>‹</button> ${LAP.hal} / ${hal} <button data-hal="1" ${LAP.hal === hal ? 'disabled' : ''}>›</button></span>`;
}

function lapMuatXlsx() {
  if (window.XLSX) return Promise.resolve();
  return new Promise((ok, gagal) => {
    const s = document.createElement('script');
    s.src = LAP_URL_XLSX;
    s.onload = ok;
    s.onerror = () => { s.remove(); gagal(new Error('Gagal memuat library Excel, cek koneksi internet')); };
    document.head.appendChild(s);
  });
}

async function lapExcel(id) {
  const r = id ? LAP.data.filter(x => String(x.id) === id) : lapTersaring();
  if (!r.length) return alert('Tidak ada data untuk diunduh');
  await lapMuatXlsx();
  const wb = XLSX.utils.book_new();
  const tambah = (nama, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), nama);
  tambah('Rincian', r.map(x => ({ Tanggal: x.tgl, 'ID Transaksi': x.id, Metode: x.metode, Status: x.status, 'Jumlah (Rp)': x.total })));
  if (!id) [['Harian', x => x.tgl.slice(0, 10)], ['Bulanan', x => x.tgl.slice(0, 7)], ['Tahunan', x => x.tgl.slice(0, 4)], ['Metode', x => x.metode], ['Jam Ramai', x => lapJam(x) + ':00']]
    .forEach(([nama, f]) => tambah(nama, Object.entries(lapGrup(r, f)).sort().map(([k, v]) => ({ [nama]: k, 'Total (Rp)': v }))));
  XLSX.writeFile(wb, `laporan_${id || lapNilai('l-dari') + '_sd_' + lapNilai('l-sampai')}.xlsx`);
}

// event delegation: tetap jalan walau laporan.html dimuat belakangan
document.addEventListener('click', e => {
  const b = e.target.closest('#laporan button');
  if (!b) return;
  const d = b.dataset;
  if (d.tab) { LAP.tab = d.tab; lapGrafik(); }
  if (d.hal) { LAP.hal += +d.hal; lapTabel(); }
  if (d.unduh) lapExcel(d.unduh);
  if (d.aksi === 'excel') lapExcel();
  if (d.aksi === 'pdf') window.print();
});
document.addEventListener('change', e => {
  if (e.target.id === 'l-preset') return lapPreset(e.target.value);
  if (!e.target.closest('#laporan .saring')) return;
  if (!lapNilai('l-dari') || !lapNilai('l-sampai')) return;
  if (lapNilai('l-dari') > lapNilai('l-sampai')) $('#l-sampai').value = lapNilai('l-dari');
  $('#l-preset').value = '';
  lapRender();
});
document.addEventListener('input', e => {
  if (e.target.id === 'l-cari') { LAP.cari = e.target.value; LAP.hal = 1; lapTabel(); }
});