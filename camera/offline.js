/* Antrean offline: sesi yang gagal terkirim disimpan di HP lalu diupload otomatis.
   Dimuat SETELAH javascript.js */
(() => {
  const apiAsli = api;
  const baca = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const booth = baca('ay_booth', null) || Math.random().toString(36).slice(2, 10);
  localStorage.setItem('ay_booth', JSON.stringify(booth));

  const db = new Promise((ok, no) => {
    const r = indexedDB.open('ay_antrean', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('q', { keyPath: 'kode' });
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const q = async (mode, aksi) => {
    const d = await db;
    return new Promise((ok, no) => {
      const t = d.transaction('q', mode), r = aksi(t.objectStore('q'));
      t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error);
    });
  };

  const putus = e => !navigator.onLine || e instanceof TypeError;

  api = async (action, data = {}, token = '') => {
    if (action === 'sesi') {
      if (await q('readonly', s => s.get(data.kode))) throw new Error('Kode ini sudah dipakai, menunggu upload.');
      return apiAsli(action, data, token);
    }
    if (action !== 'simpan') return apiAsli(action, data, token);

    data = { ...data, sid: booth };
    try { return await apiAsli(action, data, token); }
    catch (e) {
      if (!putus(e) || modeAdminTanpaTimer) throw e;
      // simpan SEMUA foto di antrean, lalu booth bisa dipakai lagi
      const raw = foto.map(f => f.jpg || f.c.toDataURL('image/jpeg', .92));
      await q('readwrite', s => s.put({ kode: data.kode, data: { ...data, raw, raw_ids: [] } }));
      await alert('Foto tersimpan di HP dan akan diupload otomatis. Jika QR tampil, scan dulu, lalu tekan OK.');
      await bersihkanSesi();
      window.onbeforeunload = null;
      location.reload();
      return new Promise(() => {});
    }
  };

  const tanda = document.createElement('div');
  tanda.style.cssText = 'position:fixed;top:4px;left:4px;z-index:99999;padding:3px 8px;border-radius:8px;background:#111c;color:#fff;font-size:12px;pointer-events:none';
  document.body.append(tanda);
  let pesan = '';
  const tampil = async () => {
    const n = await q('readonly', s => s.count());
    tanda.hidden = !n; tanda.textContent = `Antrean upload: ${n}${pesan ? ' • ' + pesan : ''}`;
  };

  let sibukKirim = false;
  async function kirim() {
    if (sibukKirim || !navigator.onLine) return tampil();
    sibukKirim = true; pesan = '';
    try {
      for (const item of await q('readonly', s => s.getAll())) {
        try { await apiAsli('simpan', item.data); await q('readwrite', s => s.delete(item.kode)); }
        catch (e) { pesan = `${item.kode}: ${e.message}`; }
        await tampil();
      }
    } finally { sibukKirim = false; tampil(); }
  }

  addEventListener('online', kirim);
  setInterval(kirim, 20000);
  localStorage.removeItem('ay_kunci');
  localStorage.removeItem('ay_offline');
  kirim();
})();