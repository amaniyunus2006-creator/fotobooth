const API_URL = 'https://script.google.com/macros/s/AKfycbx1elR9WXZdcQa-WGeqlDlMY0aSttfxgkJRGxxsIZWCqwIv8f8vpzwLh_hvvmSpQllm/exec'; // URL deploy Apps Script
async function api(action, data = {}, token = '') {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, data, token })
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('Respon Apps Script bukan JSON. Cek akses Web App (Anyone) & deployment.');
  }
  if (!json.ok) throw new Error(json.error || 'Permintaan gagal');
  return json.data;
}
