/* Storage. Everything is written to this device first. Where the app is opened from claude.ai it also syncs to a private area only you can read.
   Documents: settings, programme, week-overrides, active, s-<id> workouts, m-<date> measurements, r-<month> notes, x-<id> own exercises. Photos stay in IndexedDB on this device. */
const Store = (() => {
  const PRE = 'gc:'; let D = {}, coll = null, subs = [], q = new Map(), busy = false, state = 'local', persist = true;
  const emit = k => subs.forEach(f => f(k));
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(PRE)) D[k.slice(PRE.length)] = JSON.parse(localStorage.getItem(k)); } } catch { persist = false; }
  const keep = (id, d) => { D[id] = d; try { localStorage.setItem(PRE + id, JSON.stringify(d)); } catch { persist = false; } };
  const set = s => { if (s !== state) { state = s; emit('state'); } };
  const get = id => D[id] && !D[id].del ? D[id] : null;
  function put(id, d) { keep(id, { ...d, t: Date.now() }); push(id); emit(id); }
  const del = id => { if (D[id]) put(id, { del: 1 }); };
  const list = pre => Object.keys(D).filter(k => k.startsWith(pre) && !D[k].del).map(k => ({ id: k, ...D[k] }));
  function push(id) { if (!coll) return; q.set(id, 1); clearTimeout(push.t); push.t = setTimeout(drain, 500); }
  async function drain() {
    if (busy || !coll) return; busy = true; set('saving');
    while (q.size) { const id = q.keys().next().value; q.delete(id); const d = D[id]; try { await coll.doc(id).set(JSON.parse(JSON.stringify(d))); } catch (e) { q.set(id, 1); set(['quota_exceeded', 'revoked', 'not_granted', 'invalid_argument'].includes(e.code) ? 'blocked' : 'offline'); busy = false; if (state === 'offline') setTimeout(drain, 15000 + Math.random() * 5000); return; } }
    busy = false; set('synced');
  }
  async function connect() {
    if (!window.claude?.use) return; let db, user; try { [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); const uid = user && await user.id(); if (!db || !uid) return; coll = db.collection('data/users/' + uid); } catch { return; }
    let first = true; const tm = setTimeout(() => first && set('offline'), 10000);
    coll.onSnapshot(sn => {
      const seen = {}; let ch = false; sn.docs.forEach(x => { seen[x.id] = 1; const r = x.data(); if (!D[x.id] || (r.t || 0) > (D[x.id].t || 0)) { keep(x.id, JSON.parse(JSON.stringify(r))); ch = true; } else if (!sn.metadata.fromCache && first && (D[x.id].t || 0) > (r.t || 0)) push(x.id); });
      const wipe = D.wipe?.t || 0; if (wipe) for (const k in D) if (k !== 'wipe' && (D[k].t || 0) < wipe) { drop(k); ch = true; if (seen[k]) coll.doc(k).delete().catch(() => { }); }
      if (!sn.metadata.fromCache && first) { first = false; clearTimeout(tm); for (const k in D) if (!seen[k]) push(k); if (!q.size) set('synced'); emit('sync'); }
      if (ch) emit('remote');
    }, () => { clearTimeout(tm); coll = null; set('blocked'); });
  }
  const drop = k => { delete D[k]; try { localStorage.removeItem(PRE + k); } catch { } };
  async function wipe() { const ids = Object.keys(D); let ok = true; if (coll) for (const id of ids) if (id !== 'wipe') try { await coll.doc(id).delete(); } catch { ok = false; } q.clear(); ids.forEach(drop); put('wipe', {}); await Photos.clear(); emit('remote'); return ok; }
  const dump = () => Object.fromEntries(Object.entries(D).filter(([k, d]) => !d.del && k !== 'wipe'));
  function restore(o) { let n = 0; for (const [k, d] of Object.entries(o)) if (/^(settings|programme|week|active|[smrx]-[\w-]+)$/.test(k) && d && typeof d === 'object') { put(k, d); n++; } return n; }
  return { get, put, del, list, wipe, dump, restore, connect, on: f => subs.push(f), get state() { return state; }, get persist() { return persist; }, get cloud() { return !!coll; } };
})();
const Photos = (() => {
  let p = null; const open = () => p ||= new Promise((ok, no) => { try { const r = indexedDB.open('gym-coach-photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } catch (e) { no(e); } });
  const run = (m, f) => open().then(d => new Promise((ok, no) => { const t = d.transaction('p', m), r = f(t.objectStore('p')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }));
  return { all: () => run('readonly', s => s.getAll()).then(a => a.sort((x, y) => x.date < y.date ? -1 : 1)), add: x => run('readwrite', s => s.put(x)), del: id => run('readwrite', s => s.delete(id)), clear: () => run('readwrite', s => s.clear()).catch(() => { }),
    async shrink(file) { const b = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1400 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/jpeg', .86)); } }; // re-encoding also strips location data
})();
