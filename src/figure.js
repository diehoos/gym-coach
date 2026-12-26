/* 3D figure: mesh loading, anatomical surface, inverse-kinematics posing. Needs THREE (r160). */
const Figure = (() => {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z), Q = () => new T.Quaternion();
  const D2R = Math.PI / 180, X = V(1, 0, 0), Y = V(0, 1, 0);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const MUSCLES = ['chestU', 'chestM', 'deltF', 'deltS', 'deltR', 'lats', 'upperBack', 'lowerBack', 'biceps', 'triceps', 'forearms', 'abs', 'quads', 'hams', 'glutes', 'calves'];
  let G = null;

  function parse(buf) {
    const dv = new DataView(buf), hl = dv.getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
    let o = 4 + hl; const cut = n => buf.slice(o, o += n);
    const xi = new Uint32Array(cut(h.nx * 4)), pq = new Uint16Array(cut(h.nv * 6)), quads = new Uint16Array(cut(h.nq * 8)), si = new Uint8Array(cut(h.nv * 4)), sw = new Uint8Array(cut(h.nv * 4)), uv = new Uint16Array(cut(h.nv * 4)), xu = new Uint16Array(cut(h.nx * 4));
    const P = new Float32Array(h.nv * 3), U = new Float32Array(h.nq * 8);
    for (let i = 0; i < h.nv; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = h.min[k] + pq[i * 3 + k] / 65535 * (h.max[k] - h.min[k]);
    for (let i = 0; i < h.nq * 4; i++) for (let k = 0; k < 2; k++) U[i * 2 + k] = uv[quads[i] * 2 + k] / 65535; // texture position of every quad corner
    xi.forEach((c, i) => { U[c * 2] = xu[i * 2] / 65535; U[c * 2 + 1] = xu[i * 2 + 1] / 65535; });
    return { P, quads, si, sw, U, bones: h.bones, nv: h.nv, nq: h.nq };
  }

  // One Catmull-Clark step. Smooths the silhouette and gives the muscle paint enough vertices.
  function subdivide(m) {
    const { P, quads, nv, nq } = m, em = new Map(), eA = [], eB = [], eF = [];
    const fp = new Float32Array(nq * 3), qe = new Uint32Array(nq * 4);
    const nB = m.bones.length;
    for (let f = 0; f < nq; f++) {
      const q = [0, 1, 2, 3].map(k => quads[f * 4 + k]);
      for (let k = 0; k < 3; k++) fp[f * 3 + k] = (P[q[0] * 3 + k] + P[q[1] * 3 + k] + P[q[2] * 3 + k] + P[q[3] * 3 + k]) / 4;
      for (let e = 0; e < 4; e++) {
        const a = q[e], b = q[(e + 1) % 4], key = a < b ? a * 65536 + b : b * 65536 + a;
        let id = em.get(key); if (id === undefined) { id = eA.length; em.set(key, id); eA.push(a); eB.push(b); eF.push([]); }
        eF[id].push(f); qe[f * 4 + e] = id;
      }
    }
    const ne = eA.length, N = nv + ne + nq, R = new Float32Array(N * 3), W = new Float32Array(N * nB);
    const val = new Uint16Array(nv), fs = new Float32Array(nv * 3), fc = new Uint16Array(nv), es = new Float32Array(nv * 3), bnd = new Uint8Array(nv);
    for (let v = 0; v < nv; v++) for (let k = 0; k < 4; k++) W[v * nB + m.si[v * 4 + k]] += m.sw[v * 4 + k] / 255;
    for (let f = 0; f < nq; f++) for (let e = 0; e < 4; e++) { const v = quads[f * 4 + e]; fc[v]++; for (let k = 0; k < 3; k++) fs[v * 3 + k] += fp[f * 3 + k]; for (let b = 0; b < nB; b++) W[(nv + ne + f) * nB + b] += W[v * nB + b] / 4; }
    for (let e = 0; e < ne; e++) {
      const a = eA[e], b = eB[e], F = eF[e], i = nv + e;
      for (let k = 0; k < 3; k++) {
        const mid = (P[a * 3 + k] + P[b * 3 + k]) / 2;
        R[i * 3 + k] = F.length === 2 ? (mid * 2 + fp[F[0] * 3 + k] + fp[F[1] * 3 + k]) / 4 : mid;
        es[a * 3 + k] += mid; es[b * 3 + k] += mid;
      }
      val[a]++; val[b]++; if (F.length !== 2) bnd[a] = bnd[b] = 1;
      for (let j = 0; j < nB; j++) W[i * nB + j] = (W[a * nB + j] + W[b * nB + j]) / 2;
    }
    for (let v = 0; v < nv; v++) for (let k = 0; k < 3; k++) {
      const n = val[v], p = P[v * 3 + k];
      R[v * 3 + k] = bnd[v] || !n ? p : (fs[v * 3 + k] / fc[v] + 2 * es[v * 3 + k] / n + (n - 3) * p) / n;
    }
    for (let i = 0; i < nq * 3; i++) R[(nv + ne) * 3 + i] = fp[i];
    const idx = new Uint32Array(nq * 24), iu = new Float32Array(nq * 48); let o = 0;
    for (let f = 0; f < nq; f++) for (let e = 0; e < 4; e++) {
      const v = quads[f * 4 + e], e1 = nv + qe[f * 4 + e], c = nv + ne + f, e0 = nv + qe[f * 4 + (e + 3) % 4];
      const u = k => [m.U[(f * 4 + k) * 2], m.U[(f * 4 + k) * 2 + 1]], a = u(e), n = u((e + 1) % 4), z = u((e + 3) % 4), d = u((e + 2) % 4), av = (...x) => [0, 1].map(k => x.reduce((t, y) => t + y[k], 0) / x.length), un = av(a, n), uc = av(a, n, z, d), uz = av(a, z);
      idx.set([v, e1, c, v, c, e0], o); iu.set([a, un, uc, a, uc, uz].flat(), o * 2); o += 6;
    }
    const si = new Uint16Array(N * 4), sw = new Float32Array(N * 4);
    for (let v = 0; v < N; v++) {
      const top = []; for (let b = 0; b < nB; b++) { const w = W[v * nB + b]; if (w > .002) top.push([w, b]); }
      top.sort((a, b) => b[0] - a[0]); top.length = Math.min(4, top.length); const s = top.reduce((a, t) => a + t[0], 0) || 1;
      top.forEach((t, k) => { si[v * 4 + k] = t[1]; sw[v * 4 + k] = t[0] / s; });
    }
    // smooth normals first, then split the vertices that sit on a texture seam
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(R, 3)); g.setIndex(new T.BufferAttribute(idx, 1)); g.computeVertexNormals(); const nr = g.attributes.normal.array;
    const uvs = [], from = [], seen = new Map(); for (let i = 0; i < idx.length; i++) { const key = idx[i] + ':' + Math.round(iu[i * 2] * 8192) + ':' + Math.round(iu[i * 2 + 1] * 8192); let id = seen.get(key); if (id === undefined) { id = from.length; seen.set(key, id); from.push(idx[i]); uvs.push(iu[i * 2], iu[i * 2 + 1]); } idx[i] = id; }
    const M = from.length, pick = (a, k) => { const x = new a.constructor(M * k); from.forEach((v, i) => { for (let j = 0; j < k; j++) x[i * k + j] = a[v * k + j]; }); return x; };
    return { from, R: pick(R, 3), Nr: pick(nr, 3), uv: new Float32Array(uvs), idx, si: pick(si, 4), sw: pick(sw, 4), N: M };
  }

  // id in muscles.png (value / 14) -> muscle. 0 is bare surface, 17 the obliques, which follow the abs.
  const pixels = (img, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
  const grey = (d, w, h, f) => { const a = new Uint8Array(w * h * f); for (let i = 0; i < w * h; i++) a[i] = d[i * 4]; return a; };
  function init(buf, relief, muscles) {
    const m = parse(buf), s = subdivide(m), geo = new T.BufferGeometry(), W = relief.width, Hh = relief.width, mw = muscles.width;
    // relief.webp: muscle height on top, groove shading below at half height
    const all = pixels(relief, W, relief.height), rg = new Uint8Array(W * Hh * 2); for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const i = y * W + x; rg[i * 2] = all[i * 4]; rg[i * 2 + 1] = all[((Hh + (y >> 1)) * W + x) * 4]; }
    const idp = grey(pixels(muscles, mw, mw), mw, mw, 1);
    const tr = new T.DataTexture(rg, W, Hh, T.RGFormat); tr.minFilter = T.LinearMipmapLinearFilter; tr.magFilter = T.LinearFilter; tr.generateMipmaps = true; tr.anisotropy = 4; tr.needsUpdate = true;
    const ti = new T.DataTexture(idp, mw, mw, T.RedFormat); ti.minFilter = ti.magFilter = T.NearestFilter; ti.needsUpdate = true;
    const lift = new Float32Array(s.N), seen = new Float32Array(s.N); // both sides of a texture seam must move together
    for (let i = 0; i < s.N; i++) { const x = Math.min(W - 1, s.uv[i * 2] * W | 0), y = Math.min(Hh - 1, (1 - s.uv[i * 2 + 1]) * Hh | 0); let h = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) h += rg[(Math.min(Hh - 1, Math.max(0, y + b * 4)) * W + Math.min(W - 1, Math.max(0, x + a * 4))) * 2] / 6375; lift[s.from[i]] += h - .4; seen[s.from[i]]++; s.uv[i * 2 + 1] = 1 - s.uv[i * 2 + 1]; } 
    for (let i = 0; i < s.N; i++) { const f = s.from[i]; for (let k = 0; k < 3; k++) s.R[i * 3 + k] += s.Nr[i * 3 + k] * lift[f] / seen[f] * .007; } // real relief, so the outline shows it too
    geo.setAttribute('position', new T.BufferAttribute(s.R, 3)); geo.setAttribute('normal', new T.BufferAttribute(s.Nr, 3)); geo.setAttribute('uv', new T.BufferAttribute(s.uv, 2)); geo.setIndex(new T.BufferAttribute(s.idx, 1));
    geo.setAttribute('skinIndex', new T.BufferAttribute(s.si, 4)); geo.setAttribute('skinWeight', new T.BufferAttribute(s.sw, 4));
    G = { geo, bones: m.bones, N: s.N, idp, mw, tr, ti, pal: { value: Array.from({ length: 19 }, () => new T.Color('#999')) }, id: Object.fromEntries(m.bones.map((b, i) => [b.n, i])), H: m.bones.map(b => V(...b.h)) };
    return G;
  }

  // Skin material: relief from the height map, grooves darkened, one colour per muscle with clean edges.
  function skin(mat) {
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uRel: { value: G.tr }, uId: { value: G.ti }, uPal: G.pal });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vTx;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTx = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vTx; uniform sampler2D uRel, uId; uniform vec3 uPal[19];
vec3 mus(vec2 p) { return uPal[int(texture2D(uId, p).r * 255. / 14. + .5)]; }`)
        .replace('#include <color_fragment>', `vec2 px = max(fwidth(vTx) * .5, vec2(.55 / ${mw()})); vec3 mc = vec3(0.); for (int i = 0; i < 8; i++) { float a = float(i) * 2.4, r = sqrt((float(i) + .5) / 8.); mc += mus(vTx + px * r * vec2(cos(a), sin(a))); } mc /= 8.;
vec2 rel = texture2D(uRel, vTx).rg; float cav = rel.g * 1.25; diffuseColor.rgb = mc * mix(1., cav, .85);`)
        .replace('#include <normal_fragment_maps>', `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec2 tx = dFdx(vTx), ty = dFdy(vTx); float h0 = rel.r, hx = texture2D(uRel, vTx + tx).r - h0, hy = texture2D(uRel, vTx + ty).r - h0; if (abs(tx.x) + abs(tx.y) + abs(ty.x) + abs(ty.y) > .05) { hx = hy = 0.; }
vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection; normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2) * .0062); }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += mc * smoothstep(.2, .6, mc.r - mc.b) * .22;');
    };
    return mat;
  }
  const mw = () => G.mw.toFixed(1);

  /* act: {muscle: 0..1}. Colours: skin, hot (working hardest), warm (helping). Returns one colour per muscle id. */
  function colours(act, pal) { const base = new T.Color(pal.skin), hot = new T.Color(pal.hot), warm = new T.Color(pal.warm), c = m => act[m] >= .75 ? hot : act[m] ? warm : base; return [base, ...MUSCLES.map(c), act.abs >= .75 ? warm : base, base]; }
  // colours for the body map: a colour per muscle
  function mapColours(col, pal) { const base = new T.Color(pal.skin), c = m => col[m] ? new T.Color(col[m]) : base; return [base, ...MUSCLES.map(c), base.clone().lerp(c('abs'), .55), base]; }
  function muscleAt(uv) { // texture position from a raycast -> muscle under it, looking a little around the finger
    if (!uv) return null; const n = {}; for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { const i = Math.round(G.idp[Math.min(G.mw - 1, Math.max(0, (uv.y * G.mw | 0) + y)) * G.mw + Math.min(G.mw - 1, Math.max(0, (uv.x * G.mw | 0) + x))] / 14); if (i) n[i] = (n[i] || 0) + 1; }
    const b = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; return b ? MUSCLES[b[0] - 1] || 'abs' : null;
  }

  const frame = (d, a) => { // orthonormal basis as a quaternion: x=a (made perpendicular to d), y=d
    const y = d.clone().normalize(), x = a.clone().addScaledVector(y, -a.dot(y)).normalize(), z = x.clone().cross(y);
    return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
  };
  const swing = (d0, a0, d1, a1) => frame(d1, a1).multiply(frame(d0, a0).invert());

  class Body {
    constructor(mat) {
      this.root = new T.Group();
      this.bones = G.bones.map((b, i) => { const o = new T.Bone(); o.position.copy(G.H[i]); this.root.add(o); return o; });
      this.root.updateMatrixWorld(true);
      const inv = G.H.map(h => new T.Matrix4().makeTranslation(-h.x, -h.y, -h.z));
      this.geo = G.geo.clone(); // attributes are shared by reference below
      for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) this.geo.setAttribute(k, G.geo.attributes[k]); this.geo.setIndex(G.geo.index);
      this.mesh = new T.SkinnedMesh(this.geo, skin(mat)); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
      this.root.add(this.mesh); this.mesh.bind(new T.Skeleton(this.bones, inv), new T.Matrix4());
      this.P = G.H.map(h => h.clone()); this.R = G.H.map(() => Q());
      const h = n => G.H[G.id[n]], d = (a, b) => h(b).clone().sub(h(a));
      this.rest = {};
      for (const s of ['l', 'r']) {
        const u = d('upperarm_' + s, 'lowerarm_' + s), f = d('lowerarm_' + s, 'hand_' + s), F = d('hand_' + s, 'middle_01_' + s), K = d('pinky_01_' + s, 'index_01_' + s);
        const Kp = K.clone().addScaledVector(F, -K.dot(F) / F.lengthSq()).normalize();
        this.rest[s] = { u, f, uf: u.clone().cross(f).normalize(), F, K: Kp, N: F.clone().normalize().cross(Kp).multiplyScalar(s === 'l' ? 1 : -1), th: d('thigh_' + s, 'calf_' + s), ca: d('calf_' + s, 'foot_' + s), ft: d('foot_' + s, 'ball_' + s) };
      }
      this.grip = {}; this.J = {};
    }
    headTop() { const i = G.id.head; return V(0, .2, .02).applyQuaternion(this.R[i]).add(this.P[i]); }
    colour(list) { list.forEach((c, i) => G.pal.value[i].copy(c)); }
    set(n, q) { const i = G.id[n], p = G.bones[i].p; if (p >= 0 && n !== 'pelvis') this.P[i].copy(G.H[i]).sub(G.H[p]).applyQuaternion(this.R[p]).add(this.P[p]); this.R[i].copy(q); return this.P[i]; }
    /* pose: see poses.js for the vocabulary */
    pose(p) {
      const rx = a => Q().setFromAxisAngle(X, a * D2R), id = G.id;
      const yaw = Q().setFromAxisAngle(Y, (p.yaw || 0) * D2R), W = a => yaw.clone().multiply(rx(a));
      this.P[id.pelvis].set(...p.pel); const pit = p.pit || 0, lum = p.lum || 0, tho = p.tho || 0;
      this.set('pelvis', W(pit)); this.set('spine_01', W(pit + lum * .4)); this.set('spine_02', W(pit + lum * .8)); this.set('spine_03', W(pit + lum + tho));
      const chest = pit + lum + tho; this.set('neck_01', W(chest + (p.head || 0) * .5)); this.set('head', W(chest + (p.head || 0)));
      for (const s of ['l', 'r']) {
        const sg = s === 'l' ? 1 : -1, r = this.rest[s], mir = v => V(v[0] * sg, v[1], v[2]);
        const L = p['leg' + s] || p.leg, A = p['arm' + s] || p.arm, m = p['leg' + s] ? v => V(...v) : mir, ma = p['arm' + s] ? v => V(...v) : mir;
        // leg
        const hip = this.set('thigh_' + s, Q()), fq = Q().setFromAxisAngle(Y, (L.yaw ?? 8) * sg * D2R).multiply(rx(L.pitch || 0));
        const ball = m(L.ball), ank = ball.clone().sub(r.ft.clone().applyQuaternion(fq)), k = this.ik(hip, ank, r.th.length(), r.ca.length(), m(L.pole || [.15, 0, 1]));
        this.set('thigh_' + s, swing(r.th, X, k.u, k.a)); this.set('calf_' + s, swing(r.ca, X, k.f, k.a)); this.set('foot_' + s, fq); this.set('ball_' + s, Q().setFromAxisAngle(Y, (L.yaw ?? 8) * sg * D2R).multiply(rx(L.toe ?? Math.min(0, L.pitch || 0))));
        this.J['knee' + s] = this.P[id['calf_' + s]].clone(); this.J['ankle' + s] = this.P[id['foot_' + s]].clone(); this.J['hip' + s] = hip.clone();
        // arm
        const Rc = this.R[id.spine_03], Kt = ma(A.k).normalize(), g = ma(A.grip); let Fd = null, uD = null;
        const clav = this.P[id['clavicle_' + s]]; this.set('clavicle_' + s, Rc);
        const est = this.set('upperarm_' + s, Rc).clone(), loc = g.clone().sub(est).applyQuaternion(Rc.clone().invert()).normalize();
        const up = clamp(loc.y + .15) * 24 + (A.shrug || 0), pro = A.pro || 0;
        this.set('clavicle_' + s, Rc.clone().multiply(Q().setFromEuler(new T.Euler(0, -pro * sg * D2R, up * sg * D2R))));
        const sh = this.set('upperarm_' + s, Rc);
        let hq, kk, w = g.clone();
        for (let it = 0; it < 4; it++) { // wrist depends on forearm direction, so settle it in a few passes
          Fd = it ? kk.f.clone() : g.clone().sub(sh); if (A.f) Fd = ma(A.f); else if (A.cock) Fd.applyAxisAngle(Kt, A.cock * sg * D2R);
          hq = swing(r.F, r.K, Fd, Kt); w = g.clone().sub(r.F.clone().multiplyScalar(A.palm ?? .92).applyQuaternion(hq)).sub(r.N.clone().multiplyScalar(A.open ? 0 : .032).applyQuaternion(hq));
          if (A.wrist) { const w0 = ma(A.wrist); g.add(w0.clone().sub(w)); w = w0; }
          kk = this.ik(sh, w, r.u.length(), r.f.length(), ma(A.pole));
        }
        this.set('upperarm_' + s, swing(r.u, r.uf, kk.u, kk.a));
        const f0 = swing(r.f, r.uf, kk.f, kk.a), ref = r.K, k0 = ref.clone().applyQuaternion(f0), n = kk.f.clone().normalize();
        const pr = v => v.clone().addScaledVector(n, -v.dot(n)).normalize(), k1 = pr(ref.clone().applyQuaternion(hq)), k2 = pr(k0);
        const tw = Math.atan2(k2.clone().cross(k1).dot(n), k2.dot(k1)); // share the forearm twist so the wrist does not pinch
        this.set('lowerarm_' + s, Q().setFromAxisAngle(n, tw * .55).multiply(f0)); this.set('hand_' + s, hq);
        const c = A.open ? 4 : (A.curl ?? 1), axis = Kt.clone().multiplyScalar(-1 * sg);
        for (const f of ['index', 'middle', 'ring', 'pinky']) { let a = 0;[48, 78, 42].forEach((d, j) => { a += d * c * (A.open ? .03 : 1); this.set(`${f}_0${j + 1}_${s}`, Q().setFromAxisAngle(axis, a * D2R).multiply(hq)); }); }
        const Ft = r.F.clone().applyQuaternion(hq).normalize();
        [0, 22, 48].forEach((d, j) => this.set(`thumb_0${j + 1}_${s}`, Q().setFromAxisAngle(Ft, (A.open ? 0 : (d + 18)) * sg * D2R).multiply(hq)));
        this.grip[s] = g; this.J['elbow' + s] = this.P[id['lowerarm_' + s]].clone(); this.J['wrist' + s] = this.P[id['hand_' + s]].clone(); this.J['shoulder' + s] = this.P[id['upperarm_' + s]].clone();
        this.J['armErr' + s] = kk.err; this.J['legErr' + s] = k.err; this.J['K' + s] = Kt;
      }
      this.bones.forEach((b, i) => { b.position.copy(this.P[i]); b.quaternion.copy(this.R[i]); });
      this.root.updateMatrixWorld(true);
    }
    ik(root, tgt, a, b, pole) {
      const n = tgt.clone().sub(root), raw = n.length(), d = clamp(raw, Math.abs(a - b) + .02, (a + b) * .9995); n.normalize();
      const pp = pole.clone().addScaledVector(n, -pole.dot(n)).normalize(), c = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - c * c));
      const u = n.clone().multiplyScalar(c).addScaledVector(pp, h), f = n.clone().multiplyScalar(d).sub(u);
      return { u, f, a: pp.clone().cross(n), err: raw - d };
    }
  }
  return { init, Body, colours, mapColours, muscleAt, MUSCLES, get data() { return G; } };
})();
