// Pengganti alert/confirm/prompt: pop-up di dalam web, jadi layar penuh tidak keluar.
// Bedanya dengan bawaan browser: hasilnya Promise, jadi pakai "await" bila perlu menunggu.
(() => {
  document.head.insertAdjacentHTML('beforeend', `<style>
    .pop{width:min(360px,90vw);border:0;border-radius:16px;padding:22px;color:#10254d;background:#fff;font:500 14px 'Plus Jakarta Sans',system-ui,sans-serif;box-shadow:0 24px 60px rgba(0,0,0,.38)}
    .pop::backdrop{background:rgba(7,25,54,.7)}
    .pop p{margin:0 0 16px;line-height:1.5;overflow-wrap:anywhere;white-space:pre-line}
    .pop input{width:100%;box-sizing:border-box;margin-bottom:16px;padding:10px;border-radius:9px;border:1px solid #dbe6f6;font:inherit}
    .pop div{display:flex;justify-content:flex-end;gap:8px}
    .pop button{padding:10px 20px;border-radius:9px;border:1px solid #dbe6f6;background:#fff;color:#10254d;font:700 13px inherit;cursor:pointer}
    .pop button[value=ok]{background:#1d5fe0;border-color:#1d5fe0;color:#fff}
  </style>`);

  function popup(pesan, { batal = false, isian = false } = {}) {
    const d = document.createElement('dialog');
    d.className = 'pop';
    d.innerHTML = `<form method="dialog"><p></p>${isian ? '<input type="password" inputmode="numeric" autocomplete="off" aria-label="PIN">' : ''}
      <div><button value="ok">OK</button>${batal ? '<button value="batal" formnovalidate>Batal</button>' : ''}</div></form>`;
    d.querySelector('p').textContent = pesan;
    // OK ditulis dulu agar Enter = OK; tampilannya Batal di kiri
    d.querySelector('div').style.flexDirection = 'row-reverse';
    d.querySelector('div').style.justifyContent = 'flex-start';
    document.body.append(d);
    d.showModal();
    (d.querySelector('input') || d.querySelector('button')).focus();
    return new Promise(selesai => d.addEventListener('close', () => {
      const ok = d.returnValue === 'ok';
      selesai(isian ? (ok ? d.querySelector('input').value : null) : ok);
      d.remove();
    }));
  }

  window.alert = pesan => popup(pesan);
  window.tanya = pesan => popup(pesan, { batal: true });
  window.mintaPin = pesan => popup(pesan, { batal: true, isian: true });
})();