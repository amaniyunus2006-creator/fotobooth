const API_URL = 'https://script.google.com/macros/s/AKfycbzMD1FzkIWAK4EMNI8fwk7n-PBSNpzchNSdZ0V0jlYCKw0ZKuxiMoqSmR0PbyUYOOMjcg/exec'; // URL deploy Apps Script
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
// Beri nomor pose pada tiap kotak. Frame lama "strip ganda" dikenali dari salinan di x+0.5
function aturPose(slots) {
  const l = (slots || []).map(s => Array.isArray(s) ? {x:s[0],y:s[1],w:s[2],h:s[3]} : {...s});
  if (l.every(s => Number.isInteger(s.pose))) return l;
  const n = l.length / 2, dekat = (a,b) => Math.abs(a-b) < .005;
  const ganda = Number.isInteger(n) && n > 0 && l.slice(0,n).every((a,i) => { const b = l[n+i]; return dekat(b.x,a.x+.5) && dekat(b.y,a.y) && dekat(b.w,a.w) && dekat(b.h,a.h); });
  return l.map((s,i) => ({...s, pose: ganda ? i % n : i}));
}

if ('serviceWorker' in navigator && location.pathname.startsWith('/camera/')) navigator.serviceWorker.register('/sw.js');