/* Layar selesai: galeri, popup geser ‹ ›, konfirmasi sesi baru. Dimuat SETELAH fitur.js */
(() => {
  let daftar = [], posisi = 0, urlMedia = [];
  const galeri = $('#slGaleri');

  document.body.insertAdjacentHTML('beforeend', `<dialog id="slLihat" aria-label="Lihat hasil">
    <header><b></b><button type="button" data-a="tutup">✕ Tutup</button></header>
    <div class="sl-panggung"><button type="button" data-a="-1" aria-label="Sebelumnya">‹</button><div></div><button type="button" data-a="1" aria-label="Berikutnya">›</button></div>
    <footer><a download>⬇ Unduh</a><button type="button" data-a="cetak">🖨 Cetak Semua Frame</button></footer></dialog>`);
  const lihat = $('#slLihat'), isi = lihat.querySelector('.sl-panggung > div');

  function elemen(x, besar) {
    const el = document.createElement(x.video ? 'video' : 'img');
    if (x.video) Object.assign(el, { src: besar ? x.url : `${x.url}#t=0.1`, controls: besar, autoplay: besar, loop: besar, muted: true, playsInline: true, preload: 'metadata' });
    else Object.assign(el, { src: x.url, alt: x.nama });
    return el;
  }

  function tampil(i) {
    posisi = (i + daftar.length) % daftar.length;
    const x = daftar[posisi];
    lihat.querySelector('b').textContent = `${x.nama} • ${posisi + 1}/${daftar.length}`;
    isi.replaceChildren(elemen(x, true));
    Object.assign(lihat.querySelector('a'), { href: x.url, download: x.file });
    lihat.querySelector('[data-a="cetak"]').hidden = !x.cetak;
  }

  function susun(media = []) {
    urlMedia.forEach(u => URL.revokeObjectURL(u)); urlMedia = [];
    const cetak = [...document.querySelectorAll('#cetakWrap img')].map((im, i) => ({ url: im.src, nama: `Foto Strip ${i + 1}`, file: `foto_strip_${i + 1}.jpg`, cetak: true }));
    const asli = foto.map((f, i) => ({ url: f.c.toDataURL('image/jpeg', .9), nama: `Foto ${i + 1}`, file: `foto_${i + 1}.jpg` }));
    const gerak = media.map(({ nama, blob }) => {
      const url = URL.createObjectURL(blob), ext = blob.type.split('/')[1].split(';')[0], [jenis, n] = nama.split('_');
      urlMedia.push(url);
      return { url, video: blob.type.startsWith('video'), lencana: ext === 'gif' ? 'GIF' : 'Video',
        nama: jenis === 'live' ? `Live Foto ${n}` : `Video Sesi #${n}`, file: `hasil_${jenis}_${n}.${ext}` };
    });
    daftar = [...cetak, ...asli, ...gerak];
    $('#slJumlah').textContent = `Hasil Foto & Video (${daftar.length})`;
    galeri.replaceChildren(...daftar.map((x, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.append(elemen(x), Object.assign(document.createElement('span'), { textContent: x.nama }));
      if (x.lencana) b.append(Object.assign(document.createElement('em'), { textContent: x.lencana }));
      b.onclick = () => { tampil(i); lihat.showModal(); };
      return b;
    }));
  }

  lihat.onclick = e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'tutup') lihat.close();
    else if (a === 'cetak') cetakSemuaFrame();
    else if (a) tampil(posisi + Number(a));
  };
  lihat.addEventListener('close', () => isi.replaceChildren()); // hentikan video
  lihat.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') tampil(posisi - 1);
    if (e.key === 'ArrowRight') tampil(posisi + 1);
  });
  let awalX = null; // usap kiri/kanan di layar sentuh
  isi.addEventListener('touchstart', e => { awalX = e.touches[0].clientX; }, { passive: true });
  isi.addEventListener('touchend', e => {
    const d = awalX === null ? 0 : e.changedTouches[0].clientX - awalX;
    if (Math.abs(d) > 50) tampil(posisi + (d < 0 ? 1 : -1));
    awalX = null;
  });

  $('#sesiBaru').onclick = async () => { if (await tanya('Lanjut sesi baru?')) location.reload(); };

  // carousel: ../img/gambar_1 sampai gambar_5 (jpg, jpeg, png, atau webp)
  const rel = $('#slCarousel .sl-rel'), titik = $('#slCarousel .sl-titik'), AKHIRAN = ['jpg', 'jpeg', 'png', 'webp'];
  let urutan = 0;
  const geser = n => {
    const jumlah = rel.children.length;
    if (!jumlah) return;
    urutan = n % jumlah;
    rel.style.transform = `translateX(-${urutan * 100}%)`;
    titik.replaceChildren(...[...rel.children].map((_, i) => Object.assign(document.createElement('i'), { className: i === urutan ? 'on' : '' })));
  };
  for (let i = 1; i <= 5; i++) {
    const im = document.createElement('img');
    let coba = 0;
    im.alt = `Contoh foto ${i}`;
    im.onload = () => geser(urutan);
    im.onerror = () => { // coba akhiran berikutnya; kalau tidak ada, lewati
      if (++coba < AKHIRAN.length) im.src = `../img/gambar_${i}.${AKHIRAN[coba]}`;
      else { im.remove(); geser(urutan); }
    };
    im.src = `../img/gambar_${i}.${AKHIRAN[0]}`;
    rel.append(im);
  }
  setInterval(() => { if (!$('#s4').hidden) geser(urutan + 1); }, 3000);

  // foto tampil begitu layar selesai dibuka, GIF & video menyusul
  const s4 = $('#s4');
  new MutationObserver(() => { if (!s4.hidden) susun(); }).observe(s4, { attributes: true, attributeFilter: ['hidden'] });
  tampilMedia = susun;

  // lingkaran mengikuti status unggahan yang sebenarnya
  const status = $('#statusMedia');
  new MutationObserver(() => {
    const t = status.textContent, beres = t.startsWith('Semua'), gagal = t.startsWith('Gagal');
    $('#slPersen').textContent = beres ? '100%' : gagal ? '!' : '…';
    $('#slKet').textContent = beres ? 'Tersimpan' : gagal ? 'Ada gagal' : 'Menyimpan';
    $('#slPesan').textContent = beres ? 'Sesi selesai, semua file aman tersimpan. Siap untuk sesi berikutnya!'
      : gagal ? 'Sebagian file gagal dikirim. Hubungi operator.' : 'Mohon tunggu, file masih disimpan…';
  }).observe(status, { childList: true, characterData: true, subtree: true });
})();