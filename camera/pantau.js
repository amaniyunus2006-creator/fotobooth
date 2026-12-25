// Layar pantau: alur proses + kamera (kiri), hasil semua bingkai (kanan). Dimuat SETELAH sesi.js
(() => {
  const s2 = $('#s2');
  s2.classList.add('split');
  s2.querySelector('.studio-grid').insertAdjacentHTML('beforeend',
    '<aside class="panel pantau"><div class="panel-title"><span>Hasil semua bingkai</span></div><div class="pantau-grid"></div></aside>');
  s2.querySelector('.cam-wrap').insertAdjacentHTML('afterbegin',
    '<ol class="alur"><li>Ambil foto <b></b></li><li>Unggah <b></b></li><li>Pilih bingkai <b></b></li><li>Selesai &amp; cetak</li></ol>');
  s2.querySelector('.top-actions').insertAdjacentHTML('afterbegin', '<button type="button" class="operator-btn">Atur foto</button>');
  const tombol = s2.querySelector('.top-actions button'), grid = s2.querySelector('.pantau-grid');
  tombol.onclick = () => { tombol.textContent = s2.classList.toggle('split') ? 'Atur foto' : 'Layar pantau'; gambar(); };

  const nomor = new WeakMap(), sidik = [];
  let urut = 0, sedang = false, daftarSesi;

  function alur() {
    const n = totalPose(), isi = slotMap.slice(0, n).filter(i => foto[i]).length;
    const naik = foto.filter(f => terunggah.has('raw:' + idFoto.get(f))).length;
    const maks = paketAktif?.qty_cetak || 1;
    const data = [[`${isi}/${n}`, isi >= n], [modeAdminTanpaTimer ? '' : `${naik}/${foto.length}`, foto.length && naik === foto.length],
      [`${frameChecklist.length}/${maks}`, frameChecklist.length === maks], ['', false]];
    s2.querySelectorAll('.alur li').forEach((li, i) => {
      li.classList.toggle('beres', Boolean(data[i][1]));
      const b = li.querySelector('b'); if (b) b.textContent = data[i][0];
    });
  }

  function kartu(i) {
    let el = grid.querySelector(`[data-i="${i}"]`);
    if (el) return el;
    el = document.createElement('button');
    el.type = 'button'; el.dataset.i = i;
    el.innerHTML = '<div></div><span></span>';
    el.querySelector('span').textContent = sesi.frames[i].nama;
    el.onclick = async () => {
      if ((paketAktif?.qty_cetak || 1) > 1) toggleCeklisFrame(i, !frameChecklist.includes(i));
      await pakai(i);
    };
    grid.append(el);
    return el;
  }

  async function segarkan() {
    if (sedang || s2.hidden || !sesi?.frames?.length || !s2.classList.contains('split')) return;
    sedang = true;
    try {
      if (daftarSesi !== sesi) { daftarSesi = sesi; grid.innerHTML = ''; sidik.length = 0; }
      alur();
      for (let i = 0; i < sesi.frames.length; i++) {
        const el = kartu(i), dipilih = frameChecklist.includes(i);
        el.classList.toggle('dipilih', dipilih);
        el.style.order = dipilih ? frameChecklist.indexOf(i) : 100 + i;
        const kunci = JSON.stringify([filter, textBoxesByFrame[i], slotMap.map(k => {
          const f = foto[k];
          if (!f) return 0;
          if (!nomor.has(f.c)) nomor.set(f.c, ++urut);
          return [nomor.get(f.c), f.z, f.x, f.y];
        })]);
        if (sidik[i] === kunci || sibuk) continue; // tidak berubah, atau sedang memotret
        try {
          const bingkai = await muatGambarFrame(i), fr = sesi.frames[i];
          await muatFontFrame(kunciFontFrame(fr.fontFamily || fr.font?.family || getTextBoxes(i)[0]?.fontFamily));
          const penuh = document.createElement('canvas');
          gambarCanvas(penuh, i, bingkai, true);
          const kecil = document.createElement('canvas');
          kecil.width = 420; kecil.height = Math.round(420 * penuh.height / penuh.width);
          kecil.getContext('2d').drawImage(penuh, 0, 0, kecil.width, kecil.height);
          const wadah = el.firstChild;
          wadah.append(kecil);                 // memudar masuk di atas versi lama
          setTimeout(() => { while (wadah.children.length > 1 && wadah.contains(kecil)) wadah.firstChild.remove(); }, 500);
          sidik[i] = kunci;
          await new Promise(requestAnimationFrame); // beri napas ke kamera
        } catch (err) { console.warn('Preview bingkai gagal:', err.message); }
      }
    } finally { sedang = false; }
  }
  setInterval(segarkan, 400);
})();