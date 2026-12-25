// Daftar font AY Studio, dipakai editor frame dan kamera.
// Tambah font: satu baris { nama, family, url }. url = CSS Google Fonts, kosongkan untuk font bawaan.
const AY_FONTS = [
  { nama: 'Plus Jakarta Sans', family: "'Plus Jakarta Sans', sans-serif", url: 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,700;1,400;1,700&display=swap' },
  { nama: 'Fraunces (Serif)', family: "'Fraunces', serif", url: 'https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@0,400;0,700;1,400;1,700&display=swap' },
  { nama: 'Monospace / Retro', family: "'Courier New', monospace" },
  { nama: 'Georgia Classic', family: 'Georgia, serif' },
  { nama: 'Arial Clean', family: 'Arial, sans-serif' },
];

AY_FONTS.filter(f => f.url).forEach(f => document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: f.url })));

function formatTanggalWaktu(fmt, d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  const tgl = `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
  if (fmt === 'date') return tgl;
  if (fmt === 'datetime') return `${tgl} ${p(d.getHours())}:${p(d.getMinutes())}`;
  if (fmt === 'iso') return d.toLocaleString('id-ID');
  return '';
}

// Gambar caption + tanggal satu slot. skala = lebar hasil / lebar asli frame.
function gambarTeksSlot(g, k, W, H, skala = 1) {
  const f = k.font;
  if (!f) return;
  const teks = [f.caption, formatTanggalWaktu(f.dateFmt)].filter(Boolean).join(' • ');
  if (!teks) return;
  const x = k.x * W, y = k.y * H, w = k.w * W, h = k.h * H, s = f.size * skala, m = 10 * skala;
  g.save();
  g.font = `${f.style} ${s}px ${f.family}`;
  g.fillStyle = f.color;
  g.textAlign = f.align;
  g.fillText(teks, f.align === 'left' ? x + m : f.align === 'right' ? x + w - m : x + w / 2,
    f.pos === 'top' ? y + s + m : f.pos === 'center' ? y + h / 2 : y + h - m, w - 2 * m);
  g.restore();
}