// Count a visible visit once per browser-tab session; no cookies or cross-site requests.
(() => {
  const counter = document.querySelector('#visit-counter');
  const hosts = new Set(['sachchoixuan2027.vercel.app', 'sachchoixuan2027.nhanam.vn', 'localhost', '127.0.0.1']);
  if (!counter || counter.dataset.initialized || !hosts.has(location.hostname) || !globalThis.crypto?.randomUUID) return;
  counter.dataset.initialized = 'true';
  const storageKey = 'nha-tap-2027-visit-v1';
  const maxAge = 24 * 60 * 60 * 1000;
  let attempted = false;
  function sessionToken() {
    let value = {token: crypto.randomUUID(), at: Date.now()};
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey));
      if (saved && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(saved.token) && Number.isFinite(saved.at) && saved.at <= value.at && value.at - saved.at < maxAge) {
        value = saved;
      } else sessionStorage.setItem(storageKey, JSON.stringify(value));
    } catch { /* In restricted browsers, count this visible document once instead. */ }
    return value.token;
  }
  async function countVisit() {
    if (attempted || document.prerendering || document.visibilityState !== 'visible') return;
    attempted = true;
    document.removeEventListener('visibilitychange', countVisit);
    document.removeEventListener('prerenderingchange', countVisit);
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 5000);
    try {
      const response = await fetch('/api/visits', {
        method: 'POST', headers: {'Content-Type': 'application/json'}, cache: 'no-store',
        credentials: 'omit', referrerPolicy: 'no-referrer', signal: abort.signal,
        body: JSON.stringify({token: sessionToken()})
      });
      if (!response.ok) return;
      const {count} = await response.json();
      if (!Number.isSafeInteger(count) || count < 1) return;
      counter.textContent = 'Lượt truy cập: ' + new Intl.NumberFormat('vi-VN').format(count);
      counter.hidden = false;
    } catch { /* The counter stays hidden when storage/network is unavailable. */ }
    finally { clearTimeout(timeout); }
  }
  document.addEventListener('visibilitychange', countVisit);
  document.addEventListener('prerenderingchange', countVisit);
  countVisit();
})();
