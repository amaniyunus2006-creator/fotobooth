// Tombol layar penuh untuk seluruh web (tanpa tab, alamat, dan title bar browser)
(() => {
  const akar = document.documentElement;
  if (!akar.requestFullscreen) return; // mis. Safari iPhone: tidak didukung

  const KUNCI = 'ay_layar_penuh';
  window.layarPenuhWeb = sessionStorage.getItem(KUNCI) === '1';
  const ingat = v => { window.layarPenuhWeb = v; sessionStorage.setItem(KUNCI, v ? '1' : '0'); };
  const masuk = () => akar.requestFullscreen().catch(() => {});

  const ikon = d => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const BESAR = ikon('M14 4h6v6M20 4l-6 6M10 20H4v-6M4 20l6-6');
  const KECIL = ikon('M20 10h-6V4M14 10l6-6M4 14h6v6M10 14l-6 6');

  document.head.insertAdjacentHTML('beforeend', `<style>
    #btnLayar{width:38px;height:38px;padding:0;flex:none;display:grid;place-items:center;border-radius:9px;border:1px solid #dbe6f6;background:#f1f6fe;color:#10254d;cursor:pointer}
    body>#btnLayar{position:fixed;top:14px;right:14px;z-index:2100}
    @media print{#btnLayar{display:none!important}}
  </style>`);

  const btn = document.createElement('button');
  btn.id = 'btnLayar';
  btn.type = 'button';

  const gambar = () => {
    const penuh = !!document.fullscreenElement;
    btn.innerHTML = penuh ? KECIL : BESAR;
    btn.title = penuh ? 'Keluar layar penuh' : 'Layar penuh';
    btn.setAttribute('aria-label', btn.title);
  };

  btn.onclick = () => {
    if (document.fullscreenElement) { ingat(false); document.exitFullscreen(); }
    else { ingat(true); masuk(); }
  };

  // di layar studio tombol ikut di bar atas, di layar lain mengambang di pojok
  const s2 = document.getElementById('s2');
  const tempatkan = () => (s2.hidden ? document.body : s2.querySelector('.top-actions')).append(btn);
  new MutationObserver(tempatkan).observe(s2, { attributes: true, attributeFilter: ['hidden'] });
  tempatkan();
  gambar();

  // halaman dimuat ulang (mis. "Sesi Baru") → kembali penuh pada klik pertama
  document.addEventListener('click', e => {
    if (window.layarPenuhWeb && !document.fullscreenElement && !btn.contains(e.target)) masuk();
  }, true);

  let pergi = false;
  addEventListener('beforeunload', () => { pergi = true; });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && !pergi) ingat(false); // keluar pakai Esc
    gambar();
  });
})();