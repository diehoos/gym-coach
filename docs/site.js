// Runs first in the copy hosted outside Claude.
window.GYM_SITE = true;
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(r => { const look = () => { if (document.visibilityState === 'visible') r.update().catch(() => { }); }; document.addEventListener('visibilitychange', look); }).catch(() => { }));
navigator.storage?.persist?.().catch(() => { }); // ask the phone not to clear the log when space runs low
