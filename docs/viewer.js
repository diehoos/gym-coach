/* Draws the 3D figure. One WebGL renderer paints every view; each view is an ordinary 2D canvas. */
const Viewer = (() => {
  const T = THREE, PAL = { skin: '#a3a9ab', hot: '#ee2a1e', warm: '#e2958c' }, D = Math.PI / 180;
  let R = null, scene, cam, body, mats, floor, sun, ok = null, err = '', loading = null; const kits = new Map(), items = new Set(); let raf = 0, last = 0, turn = 0;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  async function init() {
    if (loading) return loading;
    return loading = (async () => {
      try {
        Figure.init(...await loadBody());
        R = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' }); R.setClearColor(0, 0); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.NoToneMapping;
        scene = new T.Scene(); cam = new T.PerspectiveCamera(28, 1, .1, 30);
        scene.add(new T.HemisphereLight(0xffffff, 0xa4a8a4, 1.55)); sun = new T.DirectionalLight(0xffffff, 2.2); sun.position.set(2.2, 4, 2.6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2.4, bottom: -1.6, near: .5, far: 9 }); sun.shadow.bias = -.0012; sun.shadow.normalBias = .02; sun.shadow.radius = 7; scene.add(sun);
        const rim = new T.DirectionalLight(0xffffff, .9); rim.position.set(-2.6, 2.2, -3); scene.add(rim); const fill = new T.DirectionalLight(0xffffff, .5); fill.position.set(-3, 1, 3); scene.add(fill);
        const m = (c, r = .55, me = 0) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: me });
        mats = { steel: m('#a3aaac', .45), frame: m('#98a0a2', .5), pad: m('#7f8789', .8), chrome: m('#b4babb', .3), plate: m('#7f8789', .55), plateIn: m('#828a8c', .5), accent: m('#7b8385', .55), cable: m('#5d6466') };
        body = new Figure.Body(m('#fff', .6)); body.mesh.receiveShadow = true; scene.add(body.root);
        floor = new T.Group(); const f2 = new T.Mesh(new T.PlaneGeometry(6, 6), new T.ShadowMaterial({ opacity: .2 })); f2.receiveShadow = true; f2.rotation.x = -Math.PI / 2; floor.add(f2); scene.add(floor);
        ok = true;
      } catch (e) { ok = false; err = e.message; console.warn('3D view unavailable:', e.message); }
      return ok;
    })();
  }

  // --- rep timeline
  const seg = M => [.55, M.tempo[0], .5, M.tempo[1]], total = M => seg(M).reduce((a, b) => a + b);
  const ease = t => (1 - Math.cos(Math.PI * t)) / 2;
  function at(M, t) { const g = seg(M); t = ((t % total(M)) + total(M)) % total(M); let i = 0; while (t > g[i]) t -= g[i++]; return { i, s: i === 0 ? 0 : i === 1 ? ease(t / g[1]) : i === 2 ? 1 : 1 - ease(t / g[3]) }; }

  function kitFor(id) {
    if (kits.has(id)) return kits.get(id); const g = new T.Group(), M = Moves.M[id], k = Moves.Kit(g, mats), e = M.kit(k); scene.add(g);
    // movement path with a travelling arrow head
    const pts = [], key = b => M.track ? b.J[M.track].clone() : b.grip.l.clone(); for (let i = 0; i <= 24; i++) { body.pose(M.pose(i / 24)); pts.push(key(body)); }
    const len = pts.reduce((a, p, i) => i ? a + p.distanceTo(pts[i - 1]) : 0, 0), path = new T.Group(), pm = new T.MeshBasicMaterial({ color: '#1f6b45', transparent: true, opacity: .8, depthTest: false }), am = new T.MeshBasicMaterial({ color: '#14532f', depthTest: false, transparent: true });
    const off = new T.Vector3(M.track ? .13 : .0, 0, 0); pts.forEach(p => p.add(off)); let cone = null;
    if (len > .04) { const c = new T.CatmullRomCurve3(pts), tb = new T.Mesh(new T.TubeGeometry(c, 40, .0055, 8), pm); tb.renderOrder = 5; cone = new T.Mesh(new T.ConeGeometry(.026, .075, 16), am); cone.renderOrder = 6; path.add(tb, cone); cone.userData.c = c; } g.add(path);
    // points the camera must keep in view: every joint, both hands and the top of the head
    const see = []; for (const q of [0, .5, 1]) { body.pose(M.pose(q)); see.push(...body.P.map(v => v.clone()), body.grip.l.clone(), body.grip.r.clone(), body.headTop()); }
    see.push(...(M.more || []).map(v => new T.Vector3(...v))); const o = { g, e, M, path, cone, see }; kits.set(id, o); return o;
  }
  const act = ex => Object.fromEntries([...ex.m2.map(m => [m, .5]), ...ex.m1.map(m => [m, 1])]);

  function paint(canvas, w, h, view, setup) {
    const S = R.getSize(new T.Vector2()); if (S.x < w || S.y < h) R.setSize(Math.max(S.x, w), Math.max(S.y, h), false); const H = R.getSize(S).y;
    setup(); const asp = w / h; cam.aspect = asp; const A = view.az * D, E = view.el * D, k = view.dist * Math.max(1, (view.fit || 1.05) / asp);
    cam.position.set((view.tx || 0) + Math.sin(A) * Math.cos(E) * k, view.ty + Math.sin(E) * k, view.tz + Math.cos(A) * Math.cos(E) * k); cam.lookAt(view.tx || 0, view.ty, view.tz); cam.updateProjectionMatrix();
    R.setViewport(0, H - h, w, h); R.setScissor(0, H - h, w, h); R.setScissorTest(true); R.clear(); R.render(scene, cam);
    const c = canvas.getContext('2d'); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } c.clearRect(0, 0, w, h); c.drawImage(R.domElement, 0, 0, w, h, 0, 0, w, h);
  }
  function show(id) { kits.forEach((k, i) => k.g.visible = i === id); }
  /* Move the camera so the whole body stays in the picture through the full rep, at this angle and canvas shape. */
  const TAN = Math.tan(14 * D);
  function frameUp(v, see, asp) {
    const A = v.az * D, E = v.el * D, f = new T.Vector3(-Math.sin(A) * Math.cos(E), -Math.sin(E), -Math.cos(A) * Math.cos(E)), r = new T.Vector3(Math.cos(A), 0, -Math.sin(A)), u = new T.Vector3().crossVectors(r, f), m = .11;
    const q = see.map(p => [p.dot(r), p.dot(u), p.dot(f)]); let x = 0, y = 0, z = 0, k = 3; z = q.reduce((a, b) => a + b[2], 0) / q.length;
    for (let i = 0; i < 6; i++) { let L = 9, Rr = -9, B = 9, U = -9; for (const [a, b, c] of q) { const d = k + c - z; L = Math.min(L, (a - m - x) / d); Rr = Math.max(Rr, (a + m - x) / d); B = Math.min(B, (b - m - y) / d); U = Math.max(U, (b + m - y) / d); } x += (L + Rr) / 2 * k; y += (B + U) / 2 * k; k *= Math.max((Rr - L) / 2 / (TAN * asp * .97), (U - B) / 2 / (TAN * .93)); }
    const c = new T.Vector3().addScaledVector(r, x).addScaledVector(u, y).addScaledVector(f, z); Object.assign(v, { tx: c.x, ty: c.y, tz: c.z, dist: k, fit: .001, asp });
  }
  function drawEx(it, w, h, t) {
    const k = kitFor(it.ex.move), p = at(k.M, t); show(it.ex.move); if (Math.abs((it.view.asp || 0) - w / h) > .02) { frameUp(it.view, k.see, w / h); it.view.dist *= k.M.wide || 1; }
    paint(it.cv, w, h, it.view, () => { body.colour(Figure.colours(act(it.ex), PAL)); body.pose(k.M.pose(p.s)); k.M.move(k.e, body); k.path.visible = !!it.arrow;
      if (k.cone) { const c = k.cone.userData.c, d = p.i === 1 ? 1 : -1, moving = p.i % 2 === 1; k.cone.visible = true; const u = Math.min(.999, Math.max(.001, p.s)); k.cone.position.copy(c.getPointAt(u)); const v = c.getTangentAt(u).multiplyScalar(moving ? d : p.i === 0 ? 1 : -1); k.cone.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v); } });
    return p;
  }
  const px = el => { const r = el.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); return [Math.max(2, Math.round(r.width * d)), Math.max(2, Math.round(r.height * d))]; };
  const viewOf = M => ({ az: M.cam[0], el: M.cam[1], asp: 0 });

  function loop(now) {
    raf = 0; if (now - last < 30) { raf = requestAnimationFrame(loop); return; } const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; // 30 frames a second is smooth and spares the battery
     let live = false; const cards = [];
    for (const it of items) { if (!it.cv.isConnected) { items.delete(it); it.off?.(); continue; } if (it.kind === 'card') { if (it.vis) cards.push(it); } else if (it.vis !== false) { live = true; it.frame(dt); } }
    if (cards.length && !document.hidden) { live = true; const n = Math.min(cards.length, 2); for (let i = 0; i < n; i++) { const c = cards[turn++ % cards.length]; const [w, h] = px(c.cv); drawEx(c, Math.min(w, 420), Math.round(h * Math.min(w, 420) / w), reduced() ? .8 : now / 1000 + c.ph); c.cv.dataset.on = 1; } }
    if (live) raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const io = new IntersectionObserver(es => { es.forEach(e => { if (e.target._it) { e.target._it.vis = e.isIntersecting; if (e.isIntersecting) e.target._it.dirty = 3; } }); kick(); }, { rootMargin: '60px' });
  const fail = el => { el.innerHTML = '<p class="nogl">This browser cannot show 3D graphics, so the animation cannot play here. Turn on hardware acceleration or open the app in another browser.</p>'; };

  function card(cv, ex) { init().then(o => { if (!o || !cv.isConnected) { if (!o) cv.replaceWith(Object.assign(document.createElement('div'), { className: 'nogl', textContent: 'Animation needs 3D graphics' })); return; } const it = { kind: 'card', cv, ex, view: viewOf(Moves.M[ex.move]), ph: Math.random() * 3 }; cv._it = it; items.add(it); io.observe(cv); }); }

  function drag(cv, v, touch) { // horizontal drag turns the figure, vertical drag still scrolls the page
    let d = null; cv.style.touchAction = 'pan-y'; cv.addEventListener('pointerdown', e => { d = [e.clientX, e.clientY, v.az, v.el, 0]; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (!d) return; d[4] += Math.abs(e.movementX || 0); v.az = d[2] - (e.clientX - d[0]) * .5; if (e.pointerType === 'mouse') v.el = Math.min(70, Math.max(-5, d[3] + (e.clientY - d[1]) * .3)); touch?.(); });
    const up = e => { const r = d && d[4] < 5 && Math.abs(e.clientX - d[0]) < 5; d = null; return r; }; cv.addEventListener('pointercancel', () => d = null); return up;
  }

  /* Full player: play/pause, replay, scrub, speed, angles. */
  function stage(el, ex, o = {}) {
    const M = Moves.M[ex.move], v = viewOf(M), st = { t: 0, play: !reduced(), sp: 1, n: 0 }, tot = total(M), ids = `st${Math.random().toString(36).slice(2, 7)}`;
    el.innerHTML = `<canvas role="img"></canvas><div class="scap" aria-live="off"><b></b><span></span></div><div class="sctl"><button data-s="play"></button><button data-s="replay">Replay</button><label class="scr" for="${ids}"><span class="vh">Position in the rep</span><input id="${ids}" type="range" min="0" max="1000" value="0"></label><button data-s="speed">1×</button></div><div class="sviews" role="group" aria-label="Camera angle">${['Best', 'Front', 'Side', 'Back'].map((n, i) => `<button data-v="${i}" aria-pressed="${!i}">${n}</button>`).join('')}</div>`;
    const cv = el.querySelector('canvas'), cap = el.querySelector('.scap'), rg = el.querySelector('input'), pb = el.querySelector('[data-s=play]'), PH = ['Start', 'Move', 'End', 'Return']; cv.setAttribute('aria-label', `${ex.name}, animated demonstration`);
    const it = { cv, ex, view: v, arrow: true, dirty: 3, frame(dt) { if (st.play) { const was = st.t; st.t = (st.t + dt * st.sp) % tot; if (st.t < was && o.loops && ++st.n >= o.loops) { st.n = 0; st.t = 0; st.play = false; ui(); } } else if (it.dirty <= 0) return; it.dirty--; const [w, h] = px(cv), p = drawEx(it, w, h, st.t); if (st.play) rg.value = st.t / tot * 1000; if (cap.dataset.i !== String(p.i)) { cap.dataset.i = p.i; cap.children[0].textContent = PH[p.i]; cap.children[1].textContent = M.cap[p.i].replace(/^(Start|End): /, '').replace(/^./, c => c.toUpperCase()); } } };
    const ui = () => { pb.textContent = st.play ? 'Pause' : 'Play'; it.dirty = 3; kick(); }; ui();
    el.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.s === 'play') st.play = !st.play; if (b.dataset.s === 'replay') { st.t = 0; st.play = true; } if (b.dataset.s === 'speed') { st.sp = { 1: .5, .5: .25, .25: 1 }[st.sp]; b.textContent = st.sp + '×'; } if (b.dataset.v) { const i = +b.dataset.v; Object.assign(v, viewOf(M)); if (i) { v.az = [0, 0, 90, 180][i]; v.el = 8; }  el.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); } ui(); };
    rg.oninput = () => { st.play = false; st.t = rg.value / 1000 * tot * .9999; ui(); };
    const up = drag(cv, v, () => { it.dirty = 3; el.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', false)); kick(); }); cv.addEventListener('pointerup', up);
    init().then(o2 => { if (!o2) return fail(el); cv._it = it; items.add(it); io.observe(cv); kick(); }); const ro = new ResizeObserver(() => { it.dirty = 3; kick(); }); ro.observe(cv); it.off = () => ro.disconnect();
    return { st, set(s) { st.t = s; st.play = false; ui(); }, at: () => at(M, st.t) };
  }

  /* Standing figure with a colour per muscle; tap a muscle to select it. */
  const STAND = { pel: [0, .963, 0], pit: 1, leg: { ball: [.15, .0086, .13], yaw: 10 }, arm: { grip: [.42, .84, .06], k: [.1, 0, 1], pole: [.6, 0, -1], curl: .45 } };
  function map(cv, get, o = {}) {
    const v = { az: o.az ?? 0, el: 3, dist: 4.35, ty: .92, tz: 0, fit: .52 }, it = { cv, dirty: 4, frame(dt) { if (o.spin && !reduced() && !it.held) { v.az += dt * 16; it.dirty = 2; } if (it.dirty <= 0) return; it.dirty--; const [w, h] = px(cv); show(null); paint(cv, w, h, v, () => { body.colour(it.col); body.pose(STAND); }); } };
    const re = () => { it.col = Figure.mapColours(get(), PAL); it.dirty = 3; kick(); };
    const up = drag(cv, v, () => { it.held = true; it.dirty = 3; kick(); });
    cv.addEventListener('pointerup', e => { if (!up(e) || !o.pick) return; const r = cv.getBoundingClientRect(); show(null); body.pose(STAND); cam.aspect = r.width / r.height; const k = v.dist * Math.max(1, v.fit / cam.aspect), A = v.az * D, E = v.el * D; cam.position.set(Math.sin(A) * Math.cos(E) * k, v.ty + Math.sin(E) * k, Math.cos(A) * Math.cos(E) * k); cam.lookAt(0, v.ty, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const rc = new T.Raycaster(); rc.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); body.mesh.boundingSphere = new T.Sphere(new T.Vector3(0, .9, 0), 2); body.mesh.boundingBox = null; const h = rc.intersectObject(body.mesh)[0]; const m = h && Figure.muscleAt(h.uv); if (m) o.pick(m); });
    init().then(x => { if (!x) { const d = document.createElement('div'); cv.replaceWith(d); return fail(d); } it.col = Figure.mapColours(get(), PAL); cv._it = it; items.add(it); io.observe(cv); kick(); }); const ro = new ResizeObserver(() => { it.dirty = 3; kick(); }); ro.observe(cv); it.off = () => ro.disconnect();
    return { refresh: () => ok && re(), az(a) { v.az = a; it.dirty = 3; kick(); } };
  }
  const clear = () => { for (const it of items) { it.off?.(); } items.clear(); };
  return { init, stage, card, map, clear, at, total, get ok() { return ok; }, get error() { return err; } };
})();
