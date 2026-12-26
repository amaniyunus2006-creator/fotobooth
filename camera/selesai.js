#s4:not([hidden]){position:fixed;inset:0;z-index:5;display:grid;width:100%;max-width:none;margin:0;padding:0;border:0;border-radius:0;box-shadow:none;grid-template-columns:minmax(0,1fr) clamp(280px,31%,420px);grid-template-rows:minmax(0,1fr);background:#f4f7fc;color:#10254d;font-family:'Plus Jakarta Sans',system-ui,sans-serif;text-align:left}
#s4 *{box-sizing:border-box}
#s4 h2,#s4 h3,#s4 h4,#s4 p{margin:0;font-family:inherit}
.sl-utama{display:flex;flex-direction:column;min-height:0;min-width:0}
.sl-kepala,.sl-judul{height:74px;flex:none;display:flex;align-items:center;gap:12px;padding:0 24px;background:#fff;border-bottom:1px solid #e3eaf6}
.sl-logo{width:46px;height:46px;object-fit:contain;border-radius:11px}
.sl-merek{display:flex;flex-direction:column;padding-right:14px;border-right:1px solid #e3eaf6}
.sl-merek strong{font-size:18px}.sl-merek span{font-size:12px;color:#64748b}
.sl-lencana{background:#e8f9f0;color:#0b8a52;border-radius:99px;padding:6px 14px;font-size:13px;font-weight:700}
.sl-lencana i,.sl-status i{display:inline-block;width:8px;height:8px;border-radius:50%;background:#10b981;margin-right:7px}
.sl-isi{flex:1;min-height:0;overflow-y:auto;padding:18px 24px;display:flex;flex-direction:column;gap:18px}
.sl-kartu{background:#fff;border:1px solid #e3eaf6;border-radius:16px;padding:20px}
.sl-kartu h2{font-size:28px;margin-bottom:6px!important}
.sl-kartu p{color:#526079;font-size:14px;line-height:1.5}
#s4 #statusMedia{color:#1d4ed8;font-weight:700;margin-top:6px}
.sl-dua{flex:1 0 auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}
.sl-dua .sl-kartu{display:flex;flex-direction:column;gap:14px}
.sl-tombol{border:0;border-radius:12px;padding:15px;background:linear-gradient(90deg,#2563eb,#4f46e5);color:#fff;font:700 16px inherit;cursor:pointer;box-shadow:0 8px 18px rgba(37,99,235,.3)}
.sl-tombol:disabled{opacity:.5;cursor:wait}
.sl-ringkas,.sl-qr{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#f4f7fc;border:1px solid #e3eaf6;border-radius:14px;padding:14px;text-align:center}
.sl-qr>div{background:#fff;border-radius:12px;padding:12px;width:100%;max-width:230px}
#s4 #qrCanvas,#s4 #qrFallback{width:100%!important;height:auto!important;image-rendering:pixelated;display:block}
#s4 [hidden]{display:none!important}
.sl-status{text-align:center}
.sl-samping{display:flex;flex-direction:column;min-height:0;background:#fff;border-left:1px solid #e3eaf6}
.sl-judul{font-size:17px;padding-right:62px}
.sl-gulir{flex:1;min-height:0;overflow-y:auto;padding:18px 20px;overscroll-behavior:contain}
.sl-gulir h4{font-size:17px}.sl-gulir>p{font-size:13px;color:#64748b;margin:2px 0 14px!important}
#slGaleri{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:start}
#slGaleri button{position:relative;padding:0;border:1px solid #dbe6f6;border-radius:12px;overflow:hidden;background:#fff;cursor:pointer;text-align:left;color:inherit}
#slGaleri img,#slGaleri video{display:block;width:100%;aspect-ratio:1;object-fit:cover;background:#eef3fc;pointer-events:none}
#slGaleri span{display:block;padding:8px 10px;font:600 12px 'Plus Jakarta Sans',sans-serif}
#slGaleri em{position:absolute;top:7px;right:7px;background:rgba(16,37,77,.75);color:#fff;border-radius:6px;padding:2px 7px;font:700 11px sans-serif}
#slLihat[open]{display:flex;flex-direction:column;gap:12px;width:min(900px,96vw);height:92dvh;max-height:92dvh;max-width:96vw;border:0;border-radius:18px;padding:14px;background:#fff;color:#10254d}
#slLihat::backdrop{background:rgba(7,25,54,.82)}
#slLihat header,#slLihat footer{display:flex;justify-content:space-between;align-items:center;gap:10px}
#slLihat footer{justify-content:center}
#slLihat button,#slLihat a{border:1px solid #dbe6f6;border-radius:10px;background:#fff;color:#10254d;padding:10px 16px;font:700 13px 'Plus Jakarta Sans',sans-serif;text-decoration:none;cursor:pointer}
#slLihat [hidden]{display:none}
.sl-panggung{flex:1;min-height:0;display:flex;align-items:center;gap:10px}
#slLihat .sl-panggung>button{font-size:24px;padding:12px 16px;flex:none}
.sl-panggung>div{flex:1;min-width:0;height:100%;background:#eef3fc;border-radius:12px}
.sl-panggung img,.sl-panggung video{width:100%;height:100%;object-fit:contain}

@media screen and (min-width:701px) and (max-height:760px){
  .sl-kepala,.sl-judul{height:60px}
  .sl-isi{padding:12px;gap:12px}.sl-dua{gap:12px}
  .sl-kartu{padding:14px}.sl-kartu h2{font-size:22px}
  .sl-qr>div{max-width:190px}
}
@media screen and (max-width:1000px){ .sl-merek span,.sl-lencana{display:none} .sl-judul{font-size:14px;padding-left:16px} }
@media screen and (max-width:700px){
  #s4:not([hidden]){display:block;overflow-y:auto}
  .sl-isi{overflow:visible;padding:12px}
  .sl-dua{grid-template-columns:minmax(0,1fr)}
  .sl-kepala{padding:0 14px}
  .sl-samping{border-left:0;border-top:1px solid #e3eaf6}
  .sl-gulir{overflow:visible}
  #slLihat .sl-panggung>button{padding:8px 10px}
}
@media print{#s4,#slLihat{display:none!important}}

/* carousel otomatis */
.sl-ringkas{padding:10px;gap:10px}
#slCarousel{position:relative;flex:1;width:100%;min-height:170px;overflow:hidden;border-radius:12px;background:linear-gradient(135deg,#dbe8ff,#ede9fe)}
.sl-rel{position:absolute;inset:0;display:flex;transition:transform .7s ease}
.sl-rel img{flex:0 0 100%;width:100%;height:100%;object-fit:cover}
.sl-titik{position:absolute;left:0;right:0;bottom:8px;display:flex;justify-content:center;gap:6px}
.sl-titik i{width:7px;height:7px;border-radius:99px;background:rgba(255,255,255,.65);box-shadow:0 0 4px rgba(0,0,0,.4);transition:width .3s}
.sl-titik i.on{width:20px;background:#fff}
.sl-info{display:grid;grid-template-columns:auto auto;justify-content:center;align-items:baseline;column-gap:6px}
.sl-info strong{color:#2563eb;font-size:18px}.sl-info small{font-weight:700}
.sl-info p{grid-column:1/-1;font-size:12px!important}
@media screen and (max-width:700px){#slCarousel{flex:none;aspect-ratio:4/3}}

/* kotak di bawah "Sesi Baru" diisi penuh oleh carousel */
.sl-ringkas{padding:0;gap:0;border:0;background:none;align-items:stretch}
#slCarousel{border-radius:14px;min-height:200px}