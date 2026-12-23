const API_URL = 'https://script.google.com/macros/s/AKfycbx1elR9WXZdcQa-WGeqlDlMY0aSttfxgkJRGxxsIZWCqwIv8f8vpzwLh_hvvmSpQllm/exec'; // URL deploy Apps Script
async function api(action, data, token) { // satu fungsi untuk semua request
  const r = await fetch(API_URL, {method:'POST', body:JSON.stringify({action, data, token})}); // tanpa header agar lolos CORS
  const j = await r.json(); if (!j.ok) throw new Error(j.error); return j.data;
}
