const $ = s => document.querySelector(s), id = new URLSearchParams(location.search).get('id') || '';
  const dlg = $('#dlgPreview'), isi = $('#dlgIsi');
  const KELOMPOK = [
    ['Foto strip', /^hasil_/], ['Foto', /^foto_/], ['Foto live', /^live_/], ['Video', /^video_/]
  ];
  const kecil = (f, lebar) => `https://drive.google.com/thumbnail?id=${f.id}&sz=w${lebar}`;
  const KEY = window.DRIVE_API_KEY || ''; // isi di config.js
  const isGif = f => /\.gif$/i.test(f.nama) || (f.nama.startsWith('live_') && !/\.(mp4|webm|mov)$/i.test(f.nama));
  const isVideo = f => !isGif(f) && /^(live|video)_/.test(f.nama);
  // lh3 mempertahankan animasi GIF; Drive API (butuh KEY) untuk video
  const urlAsli = f => KEY ? `https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&key=${KEY}`
    : `https://lh3.googleusercontent.com/d/${f.id}=s0`;
  const pilihan = new Set();
  let modePilih = false;
  let menunggu = null, langkah = 0, sisaTunggu = 180, sidik = '', sisaCek = 12, semuaFile = [], indeksAktif = 0;

  // Menampilkan tanggal hari ini pada subtitle
  try {
    $('#tanggal').textContent = new Intl.DateTimeFormat('en-GB', {
      weekday: 'long', day: 'numeric', month: 'short', year: 'numeric'
    }).format(new Date());
  } catch (_) {}

  function bingkai(f) {
    const el = document.createElement('iframe');
    el.src = `https://drive.google.com/file/d/${f.id}/preview`;
    el.allow = 'autoplay; fullscreen';
    el.allowFullscreen = true;
    return el;
  }

  function media(f, lebar) {
    const el = document.createElement(isVideo(f) ? 'video' : 'img');
    if (isVideo(f)) {
      if (!KEY) return bingkai(f);
      Object.assign(el, { controls: true, playsInline: true, preload: 'metadata', poster: kecil(f, 1200) });
    } else el.alt = f.nama;
    el.onerror = () => el.replaceWith(bingkai(f)); // cadangan: pemutar Drive
    el.src = isVideo(f) || isGif(f) ? urlAsli(f) : kecil(f, lebar);
    return el;
  }

  function tampilkanAktif() {
    if (!semuaFile.length) return;
    $('#viewerMedia').replaceChildren(media(semuaFile[indeksAktif], 1200));
    $('#counter').textContent = `${indeksAktif + 1}/${semuaFile.length}`;
    document.querySelectorAll('.thumb-btn').forEach((btn, i) => {
      btn.classList.toggle('active', i === indeksAktif);
      btn.classList.toggle('dipilih', pilihan.has(semuaFile[i].id));
      if (i === indeksAktif) btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    });
    $('#saveOne').textContent = pilihan.size ? `Save ${pilihan.size} file` : 'Save Photo';
  }

  const geser = n => {
    if (!semuaFile.length) return;
    indeksAktif = (indeksAktif + n + semuaFile.length) % semuaFile.length;
    tampilkanAktif();
  };
  $('#prevBtn').onclick = () => geser(-1);
  $('#nextBtn').onclick = () => geser(1);
  $('#viewerMedia').onclick = () => {
    const f = semuaFile[indeksAktif];
    if (!f || isVideo(f)) return; // jangan tutupi kontrol video
    isi.replaceChildren(media(f, 2000));
    dlg.showModal();
  };
  $('#unduh').onclick = e => { e.preventDefault(); simpan([semuaFile[indeksAktif]], e.currentTarget); };
  $('#tutupDlg').onclick = () => dlg.close();
  dlg.onclose = () => isi.replaceChildren();
  $('#shareBtn').onclick = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Hasil Foto — AY Studio', url: location.href });
      else { await navigator.clipboard.writeText(location.href); $('#pesan').textContent = 'Link galeri disalin.'; }
    } catch (_) {}
  };

  $('#pilihBtn').onclick = () => {
    modePilih = !modePilih;
    if (!modePilih) pilihan.clear();
    $('#pilihBtn').textContent = modePilih ? 'Batal pilih' : 'Pilih beberapa foto';
    tampilkanAktif();
  };

  // ---- unduh ----
  async function ambil(f) {
    const r = await fetch(urlAsli(f));
    if (!r.ok) throw new Error(r.status);
    return r.blob();
  }
  function namaFile(f, blob) {
    if (/\.\w{3,4}$/.test(f.nama)) return f.nama;
    return f.nama + '.' + blob.type.split('/')[1].replace('jpeg', 'jpg');
  }
  function unduhBlob(blob, nama) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nama;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  async function simpan(files, tombol, zip) {
    const teks = tombol.textContent, gagal = [], arsip = zip && new JSZip();
    tombol.disabled = true;
    for (const [i, f] of files.entries()) {
      tombol.textContent = `Mengunduh ${i + 1}/${files.length}`;
      try {
        const blob = await ambil(f);
        if (arsip) arsip.file(namaFile(f, blob), blob);
        else { unduhBlob(blob, namaFile(f, blob)); await new Promise(r => setTimeout(r, 600)); }
      } catch (_) { gagal.push(f.nama); }
    }
    if (arsip && gagal.length < files.length) {
      tombol.textContent = 'Membuat ZIP…';
      unduhBlob(await arsip.generateAsync({ type: 'blob' }), 'AY-Studio.zip');
    }
    $('#pesan').textContent = gagal.length ? `Gagal diunduh: ${gagal.join(', ')}` : '';
    tombol.disabled = false;
    tombol.textContent = teks;
  }
  $('#saveOne').onclick = e => simpan(pilihan.size ? semuaFile.filter(f => pilihan.has(f.id)) : [semuaFile[indeksAktif]], e.currentTarget);
  $('#saveAll').onclick = e => simpan(semuaFile, e.currentTarget, true);

  // ---- scan foto cetak (AR) ----
  let stream, pelacak, sesi = 0;
  const nomor = f => (f.nama.match(/\d+/g) || []).pop();
  const gambar = src => new Promise((ok, no) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => ok(im);
    im.onerror = () => no(new Error('gambar tidak bisa dibaca'));
    im.src = src;
  });

  function tutupScan() {
    sesi++;
    pelacak?.stopProcessVideo();
    stream?.getTracks().forEach(t => t.stop());
    $('#scanView').querySelectorAll('img').forEach(e => e.remove());
    $('#scan').hidden = true;
  }
  $('#tutupScan').onclick = tutupScan;

  $('#scanBtn').onclick = async () => {
    const ini = ++sesi, info = t => { $('#scanInfo').textContent = t; };
    $('#scan').hidden = false;
    info('Membuka kamera…');
    try {
      const live = semuaFile.filter(isGif);
      const pasangan = semuaFile.filter(f => f.nama.startsWith('foto_'))
        .map(f => [f, live.find(g => nomor(g) === nomor(f))]).filter(p => p[1]);
      if (!pasangan.length) throw new Error('belum ada pasangan foto_ dan live_ GIF dengan nomor sama');

      const video = $('#kamera');
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      if (ini !== sesi) return s.getTracks().forEach(t => t.stop());
      stream = video.srcObject = s;
      await video.play();
      const W = video.width = video.videoWidth, H = video.height = video.videoHeight;
      const skala = Math.max(innerWidth / W, innerHeight / H);
      $('#scanView').style.transform = `scale(${skala}) translate(${-W / 2}px,${-H / 2}px)`;

      await import('https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-image.prod.js');
      const { Compiler, Controller } = window.MINDAR.IMAGE;
      const target = await Promise.all(pasangan.map(p => gambar(`https://lh3.googleusercontent.com/d/${p[0].id}=w600`)));
      const compiler = new Compiler();
      await compiler.compileImageTargets(target, n => info(`Menyiapkan foto ${Math.round(n)}%`));
      const data = await compiler.exportData();
      if (ini !== sesi) return;

      const lapis = pasangan.map(p => {
        const im = document.createElement('img');
        im.src = urlAsli(p[1]);
        im.hidden = true;
        $('#scanView').append(im);
        return im;
      });
      let ukuran, P;
      pelacak = new Controller({ inputWidth: W, inputHeight: H, maxTrack: Math.min(pasangan.length, 4),
        onUpdate: ({ type, targetIndex, worldMatrix: M }) => {
          if (type !== 'updateMatrix' || ini !== sesi) return;
          const im = lapis[targetIndex];
          im.hidden = !M;
          if (!M) return;
          const [w, h] = ukuran[targetIndex];
          const titik = (x, y) => { // titik pada foto cetak -> piksel kamera
            const v = [0, 1, 2, 3].map(r => M[r] * x + M[r + 4] * y + M[r + 12]);
            const c = [0, 1, 3].map(r => P[r] * v[0] + P[r + 4] * v[1] + P[r + 8] * v[2] + P[r + 12] * v[3]);
            return [(c[0] / c[2] + 1) * W / 2, (1 - c[1] / c[2]) * H / 2];
          };
          const a = titik(0, h), b = titik(w, h), d = titik(0, 0);
          Object.assign(im.style, { width: w + 'px', height: h + 'px',
            transform: `matrix(${(b[0]-a[0])/w},${(b[1]-a[1])/w},${(d[0]-a[0])/h},${(d[1]-a[1])/h},${a[0]},${a[1]})` });
        } });
      ukuran = pelacak.addImageTargetsFromBuffer(data).dimensions;
      P = pelacak.getProjectionMatrix();
      await pelacak.dummyRun(video);
      if (ini !== sesi) return;
      pelacak.processVideo(video);
      info('Arahkan kamera ke foto cetak');
    } catch (err) {
      info(`Scan gagal: ${err.message}`);
    }
  };

  function susun(daftar) {
    // foto mentah hanya ditampilkan selama foto_original belum selesai terunggah
    if (!daftar.some(f => f.nama.startsWith('foto_'))) {
      daftar = daftar.map(f => f.nama.startsWith('raw_') ? { ...f, nama: 'foto_' + f.nama } : f);
    }

    semuaFile = KELOMPOK.flatMap(([judul, pola]) => {
      return daftar
        .filter(f => pola.test(f.nama))
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true }))
        .map((f, i) => ({ ...f, _judul: judul, _label: judul === 'Foto live' ? 'GIF' : (judul === 'Video' ? 'MP4' : String(i + 1)) }));
    });

    if (!semuaFile.length) {
      $('#galeri').hidden = true;
      return;
    }

    if (indeksAktif >= semuaFile.length) indeksAktif = 0;

    $('#thumbStrip').replaceChildren(...semuaFile.map((f, i) => {
      const b = document.createElement('button');
      const img = document.createElement('img');
      const label = document.createElement('span');
      b.type = 'button';
      b.className = 'thumb-btn' + (i === indeksAktif ? ' active' : '');
      b.onclick = () => {
        indeksAktif = i;
        if (modePilih && !pilihan.delete(f.id)) pilihan.add(f.id);
        tampilkanAktif();
      };
      img.src = kecil(f, 300);
      img.loading = 'lazy';
      img.alt = `${f._judul} ${i + 1}`;
      label.textContent = f._label;
      b.append(img, label);
      return b;
    }));

    $('#galeri').hidden = false;
    tampilkanAktif();
  }

  async function muat() {
    try {
      const daftar = await api('galeri', { id });
      clearInterval(menunggu); menunggu = null;
      const baru = daftar.map(f => f.id).join();
      if (baru !== sidik) { sidik = baru; susun(daftar); }
      $('#pesan').textContent = daftar.length ? '' : 'File masih diunggah, tunggu sebentar.';
      if (--sisaCek > 0) setTimeout(muat, 15000); // file menyusul muncul otomatis
    } catch (err) {
      // QR tampil sebelum unggahan selesai: tunggu dan cek lagi (maks. 30 menit)
      if (/tidak ditemukan/i.test(err.message) && --sisaTunggu > 0) {
        menunggu ||= setInterval(() => {
          const t = ['📸 Menyiapkan foto…', '💾 Menyimpan hasil foto…', '☁️ Mengunggah ke Google Drive…'];
          $('#pesan').textContent = t[langkah++ % t.length] + ' Foto muncul otomatis.';
        }, 1500);
        setTimeout(muat, 10000);
      } else { clearInterval(menunggu); menunggu = null; $('#pesan').textContent = `Gagal memuat: ${err.message}`; }
    }
    $('.muat').hidden = !menunggu;
  }

  $('#ulang').onclick = () => location.reload();
  muat();