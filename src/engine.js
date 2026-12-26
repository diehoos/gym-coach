/* Training logic. Pure functions, no DOM, so they can be tested on their own. */
const Engine = (() => {
  const DAY = 864e5, p2 = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, dt = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const addD = (s, n) => { const d = dt(s); d.setDate(d.getDate() + n); return iso(d); }, diff = (a, b) => Math.round((dt(b) - dt(a)) / DAY);
  const monday = s => addD(s, -((dt(s).getDay() + 6) % 7)), wd = s => dt(s).getDay();
  const addM = (s, n) => { const d = dt(s), k = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(k, last)); return iso(d); };
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0, sum = a => a.reduce((x, y) => x + y, 0), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  let all = EXERCISES; const byId = id => all.find(e => e.id === id);
  const setCustom = list => { all = EXERCISES.concat(list.map(c => { const b = EXERCISES.find(e => e.id === c.base) || EXERCISES[0]; return { ...b, id: c.id, name: c.name, move: b.id, inc: +c.inc || b.inc, custom: 1, base: b.id }; })); };

  // ---- strength numbers
  const e1 = (w, r) => r > 0 ? w * (1 + r / 30) : 0; // Epley estimate
  const done = x => x.sets.filter(s => s.r > 0 && s.w != null);
  const load = (ex, w, bw) => ex.load === 'body' ? (bw || 0) + w : w;
  const best = (ex, x, bw) => Math.max(0, ...done(x).filter(s => s.r <= 20).map(s => e1(load(ex, s.w, bw), s.r)));
  // Strength for comparing sessions. When every session compared has reps-in-reserve logged, those reps count too,
  // so stopping a set early on purpose does not read as getting weaker.
  const hasRir = x => done(x).every(s => s.rir != null);
  const strength = (ex, xs, bw) => { const a = xs.every(hasRir); return xs.map(x => a ? Math.max(0, ...done(x).filter(s => s.r <= 20).map(s => e1(load(ex, s.w, bw), s.r + Math.min(4, s.rir)))) : best(ex, x, bw)); };
  const volume = s => sum(s.ex.flatMap(x => { const e = byId(x.ex), k = e && e.load === 'hand' ? 2 : 1; return done(x).map(t => t.w * t.r * k * (e?.uni && e.load !== 'hand' ? 2 : 1)); }));
  const sorted = ss => ss.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.start || 0) - (b.start || 0));
  const hist = (id, ss) => sorted(ss).flatMap(s => s.ex.filter(x => x.ex === id && done(x).length).map(x => ({ ...x, date: s.date, sid: s.id, deload: s.deload }))).reverse(); // newest first
  function working(x) { // most-used weight of the session, heavier one on a tie
    const c = {}; done(x).forEach(s => c[s.w] = (c[s.w] || 0) + 1); const w = +Object.keys(c).sort((a, b) => c[b] - c[a] || b - a)[0], sets = done(x).filter(s => s.w === w), rr = sets.map(s => s.rir).filter(v => v != null);
    return { w, reps: sets.map(s => s.r), rir: rr.length ? mean(rr) : null };
  }
  const roundW = (w, inc) => Math.max(0, Math.round(Math.round(w / inc) * inc * 100) / 100), floorW = (w, inc) => Math.max(inc, Math.round(Math.floor(w / inc + 1e-6) * inc * 100) / 100);
  const kg = w => `${+(+w).toFixed(2)} kg`;
  const isPoor = r => !!r && ([r.sleep, r.energy, r.sore].filter(v => v === 1).length >= 2 || r.energy === 1 && r.sleep !== 3);

  /* The coach. Returns {w, reps[], action, why}. Weight only rises when the log has earned it. */
  function prescribe(slot, ss, o = {}) {
    const ex = byId(slot.ex), inc = o.inc?.[ex.id] || ex.inc, n = slot.sets, { lo, hi } = slot, rirT = o.rir ?? 2, H = hist(ex.id, ss).filter(h => !h.deload || h.pain), poor = isPoor(o.ready), body = ex.load === 'body';
    const drop = r => Array.from({ length: n }, (_, i) => clamp(r - Math.floor(i / 2), Math.min(lo, r), hi + 5));
    const out = (w, reps, action, why) => ({ w, reps: Array.from({ length: n }, (_, i) => Math.max(1, Math.round(reps[i] ?? reps[reps.length - 1]))), action, why, rir: o.deload ? 4 : poor ? rirT + 1 : rirT });
    if (!H.length) {
      const b = o.baseline?.[ex.id];
      if (b) { // reps you could do with the reserve kept
        const r = b.r - rirT; let w = b.w; if (r < lo) w = floorW(e1(b.w, b.r) / (1 + (lo + rirT) / 30), inc);
        return out(w, drop(clamp(w === b.w ? r : lo, lo, hi)), 'baseline', `Built from the ${kg(b.w)} × ${b.r} you reported. Leave about ${rirT} reps in reserve and log what you really do.`);
      }
      return out(body ? 0 : null, drop(hi), 'find', body ? `Stop with about 3 clean reps left and log the number.` : `Start light, add weight each set, and settle on a load you could lift for about ${hi + 3} reps. Stop at ${hi}.`);
    }
    const last = H[0], L = working(last), gap = o.today ? diff(last.date, o.today) : 0, reps = L.reps.slice(0, n); while (reps.length < n) reps.push(Math.max(1, Math.min(...L.reps)));
    const lastTxt = `${body && !L.w ? '' : kg(L.w) + ' × '}${L.reps.join(', ')}`, down = f => body ? L.w : Math.min(L.w, floorW(L.w * f, inc));
    if (last.pain) return out(down(.8), drop(lo), 'pain', `You reported pain on this lift last time. Go about 20% lighter and pain-free only, or swap it. If the pain is sharp or keeps returning, stop and see a professional.`);
    if (o.deload) return out(down(.88), drop(lo), 'deload', `Recovery week: lighter and easy on purpose.`);
    if (gap > 21) return out(down(gap > 42 ? .85 : .9), drop(lo + 1), 'return', `${gap} days since your last session on this lift, so start a little lighter and build back.`);
    const E = strength(ex, H.slice(0, 5), o.bw), b1 = E[0], top = Math.min(...reps) >= hi && L.reps.length >= n;
    if (E.length >= 3 && E[0] < E[1] * .985 && E[1] < E[2] * .985) return out(down(.93), drop(Math.round((lo + hi) / 2)), 'reduce', `Your numbers have dropped two sessions in a row. Take a small step back and rebuild.`);
    if (poor) return out(L.w, reps.map(r => clamp(r, Math.min(lo, r), hi)), 'hold', `Recovery is low today, so repeat last time (${lastTxt}) and keep more in reserve.`);
    if (top) {
      const prev = H[1] && working(H[1]), twice = prev && prev.w === L.w && Math.min(...prev.reps) >= hi, big = !body && L.w > 0 && inc / L.w > .1;
      if (big && Math.min(...reps) < hi + 2) return out(L.w, reps.map(r => Math.min(r + 1, hi + 2)), 'add', `The next step up is ${Math.round(inc / L.w * 100)}% heavier, so first reach ${hi + 2} reps on every set.`);
      if (L.rir == null || L.rir >= 1 || twice) {
        const fast = L.rir >= 3 && 2 * inc / Math.max(1, L.w) <= .05, w = L.w + (fast ? 2 : 1) * inc, r = clamp(Math.floor(30 * (e1(load(ex, L.w, o.bw), reps[0] + (L.rir ?? 1)) / load(ex, w, o.bw) - 1) - rirT + 1), lo, hi);
        return out(w, drop(r), 'increase', `You hit ${hi} reps on every set at ${kg(L.w)}. Go up by ${kg(w - L.w)}.`);
      }
      return out(L.w, reps.map(() => hi), 'confirm', `You reached ${hi} on every set, but with nothing left in reserve. Repeat it once with more control, then the weight goes up.`);
    }
    if (reps[0] < lo) return out(down(.95), drop(Math.min(hi, lo + 1)), 'reduce', `Your first set was below ${lo} reps. Drop slightly and own the range.`);
    const same = H.slice(0, 4).map(working);
    if (same.length === 4 && same.every(s => s.w === L.w) && sum(same[0].reps.slice(0, n)) <= sum(same[3].reps.slice(0, n)) && b1 <= E[3] * 1.005) return out(down(.9), drop(hi), 'plateau', `No progress in four sessions at ${kg(L.w)}. Drop 10%, build back up, or swap the exercise.`);
    const hard = L.rir != null && L.rir < .5; let add = hard ? 1 : n;
    const goal = reps.map(r => Math.min(r, hi)); for (let i = 0; i < n && add > 0; i++) if (goal[i] < hi) { goal[i]++; add--; }
    return out(L.w, goal, 'add', hard ? `Last time was ${lastTxt} with nothing left. Aim for one more rep in total.` : `Last time was ${lastTxt}. Add a rep where you can.`);
  }
  const ACTION = { baseline: 'Starting point', find: 'First time', increase: 'Weight up', add: 'Add reps', confirm: 'Confirm', hold: 'Hold', reduce: 'Step back', plateau: 'Plateau', pain: 'Protect', deload: 'Recovery week', return: 'Ease back in' };

  // ---- time
  const setSec = s => { const e = byId(s.ex); return ((s.lo + s.hi) / 2 * e.tempo + 6) * (e.uni ? 2 : 1) + (e.uni ? 8 : 0); };
  const WARM = 420, MOVE = 75;
  function blocks(slots) { const b = []; slots.forEach((s, i) => { const l = b[b.length - 1]; if (s.ss && l && l[0].ss === s.ss) l.push(s); else b.push([s]); }); return b; }
  function blockSec(b) { const R = Math.max(...b.map(s => s.sets)); let t = 0; for (let r = 0; r < R; r++) { const a = b.filter(s => r < s.sets); t += sum(a.map(setSec)) + (a.length - 1) * 15; if (r < R - 1) t += Math.max(...a.map(s => s.rest)); } return t; }
  const estimate = slots => Math.round((WARM + sum(blocks(slots).map(b => blockSec(b) + MOVE + (b.length - 1) * 20))) / 60);
  // Tighten a session to the limit: pair small lifts, shorten their rests, then trim their sets.
  function fit(slots, max) {
    let s = slots.map(x => ({ ...x })); const log = [], iso_ = x => byId(x.ex).type === 'Isolation';
    if (estimate(s) > max) for (let i = 0; i < s.length - 1; i++) if (!s[i].ss && !s[i + 1].ss && iso_(s[i]) && iso_(s[i + 1]) && !byId(s[i].ex).m1.some(m => byId(s[i + 1].ex).m1.includes(m))) { const k = 'S' + i; s[i].ss = s[i + 1].ss = k; log.push(`Superset ${byId(s[i].ex).name} with ${byId(s[i + 1].ex).name}`); if (estimate(s) <= max) break; }
    if (estimate(s) > max) { let c = 0; s.forEach(x => { if (iso_(x) && x.rest > 60) { x.rest = 60; c = 1; } }); if (c) log.push('Rest 60 seconds on isolation lifts'); }
    for (let g = 0; g < 30 && estimate(s) > max; g++) { const c = s.filter(x => x.sets > 2).sort((a, b) => iso_(b) - iso_(a) || s.indexOf(b) - s.indexOf(a))[0]; if (c) { c.sets--; log.push(`One set fewer on ${byId(c.ex).name}`); } else if (s.length > 3) log.push(`Leave out ${byId(s.pop().ex).name}`); else break; }
    return { slots: s, log, min: estimate(s) };
  }

  // ---- choosing exercises
  const allowed = (e, S) => e.eq.every(q => S.equip.includes(q)) && !S.avoid.includes(e.id);
  const alternatives = (id, S) => { const e = byId(id); return all.filter(x => x.id !== id && allowed(x, S) && x.m1.some(m => e.m1.includes(m) || GROUPS[groupOf(m)].m.includes(e.m1[0]))).sort((a, b) => score(b, e) - score(a, e)); };
  const score = (x, e) => (x.m1.some(m => e.m1.includes(m)) ? 4 : 0) + (x.type === e.type ? 2 : 0) + (x.eq.some(q => e.eq.includes(q)) ? 0 : .5);
  const groupOf = m => Object.keys(GROUPS).find(g => GROUPS[g].m.includes(m));
  function resolve(slots, S) { const used = new Set(slots.map(s => s.ex)); return slots.flatMap(s => { const e = byId(s.ex); if (e && allowed(e, S)) return [s]; const a = e && alternatives(s.ex, S).find(x => !used.has(x.id)); if (a) used.add(a.id); return a ? [{ ...s, ex: a.id, was: s.ex }] : []; }); }

  // ---- muscles
  const credit = (ex, g) => { const e = byId(ex); if (!e) return 0; return e.m1.some(m => GROUPS[g].m.includes(m)) ? 1 : e.m2.some(m => GROUPS[g].m.includes(m)) ? .5 : 0; };
  const plannedSets = prog => Object.fromEntries(Object.keys(GROUPS).map(g => [g, sum(Object.values(prog).flatMap(d => d.slots.map(s => s.sets * credit(s.ex, g))))]));
  const setsDone = (ss, g) => sum(ss.flatMap(s => s.ex.map(x => done(x).length * credit(x.ex, g))));
  const freq = (ss, g) => new Set(ss.filter(s => s.ex.some(x => done(x).length && credit(x.ex, g) === 1)).map(s => s.date)).size;

  // ---- roadmap
  const roadStart = (S, ss) => S.roadStart || (ss.length ? sorted(ss)[0].date : null);
  function phase(S, ss, today) { const st = roadStart(S, ss); if (!st) return { i: 0, start: null, week: 0 }; let i = 0; while (i < 5 + (S.hold || 0) && addM(st, i + 1) <= today) i++; const from = addM(st, i), wk = Math.floor(diff(st, today) / 7); return { i: clamp(i - (S.hold || 0), 0, 5), raw: i, start: st, from, to: addD(addM(st, i + 1), -1), week: wk, over: addM(st, 6 + (S.hold || 0)) <= today }; }
  const rirFor = (S, ph) => ph.i === 0 && ph.week < 2 ? Math.max(3, S.rir) : S.rir;
  const NOTE = { 3: 'priority', 4: 'behind' };
  function applyPhase(day, id, ph, S, weak = []) {
    let s = day.slots.map(x => ({ ...x }));
    if (ph.i === 2 && day.focus === 'Strength') s.forEach(x => { if (byId(x.ex).type === 'Compound' && x.lo > 4) { x.lo--; x.hi--; } });
    if (ph.i === 3 || ph.i === 4) { const T = ph.i === 3 ? ['deltS', 'chestU', 'lats', 'upperBack'] : weak.flatMap(g => GROUPS[g].m); let c = 0; for (const x of s) if (c < 2 && x.sets < 5 && byId(x.ex).m1.some(m => T.includes(m))) { const t = s.map(y => y === x || (x.ss && y.ss === x.ss) ? { ...y, sets: y.sets + 1 } : y); if (estimate(t) <= S.maxMin) { s.forEach((y, i) => { if (t[i].sets > y.sets) { y.sets++; y.extra = NOTE[ph.i]; } }); c++; } } }
    return s;
  }

  // ---- calendar
  function week(prog, ss, ov, today, since) {
    const mon = monday(today), W = ov?.[mon] || {}, inW = ss.filter(s => s.date >= mon && s.date <= addD(mon, 6)), out = [];
    const plan = Object.entries(prog).map(([id, d]) => { const s = inW.find(x => x.day === id), at = W.moves?.[id] || addD(mon, (d.wd + 6) % 7); return { id, date: s ? s.date : at, planned: at, st: s ? 'done' : W.skip?.includes(id) ? 'skipped' : at < today ? (since && at < since ? 'before' : 'missed') : at === today ? 'today' : 'next', sid: s?.id }; });
    for (let i = 0; i < 7; i++) { const d = addD(mon, i); out.push({ date: d, items: plan.filter(p => p.date === d), extra: inW.filter(s => s.date === d && !prog[s.day]) }); }
    return { mon, days: out, plan };
  }
  // Find a day for a missed session that keeps like muscle groups apart and never runs four days in a row.
  function reschedule(prog, wk, today) {
    const missed = wk.plan.filter(p => p.st === 'missed'); if (!missed.length) return null; const end = addD(wk.mon, 6);
    for (const m of missed.slice().reverse()) {
      const busy = Object.fromEntries(wk.plan.filter(p => p !== m && ['done', 'today', 'next'].includes(p.st)).map(p => [p.date, p.id]));
      for (let d = today; d <= end; d = addD(d, 1)) {
        if (busy[d]) continue; const k = prog[m.id].kind, near = [-1, 1].some(n => busy[addD(d, n)] && prog[busy[addD(d, n)]].kind === k); if (near) continue;
        let run = 1, x = d; while (busy[x = addD(x, -1)]) run++; x = d; while (busy[x = addD(x, 1)]) run++; if (run > 3) continue; return { id: m.id, to: d, others: missed.length - 1 };
      }
    }
    return { id: missed[missed.length - 1].id, to: null, others: missed.length - 1 };
  }

  // ---- records. The first session on a lift sets the mark; later ones can break it.
  function records(ss, baseline = {}, bw) {
    const m = {}, out = []; for (const id in baseline) { const b = baseline[id]; m[id] = { w: b.w, e: e1(b.w, b.r), reps: { [b.w]: b.r } }; }
    for (const s of sorted(ss)) for (const x of s.ex) {
      const ex = byId(x.ex), D = done(x); if (!ex || !D.length) continue; const tw = Math.max(...D.map(t => t.w)), te = best(ex, x, bw), M = m[x.ex];
      if (M) { const at = D.find(t => t.w === tw); if (tw > M.w) out.push({ date: s.date, sid: s.id, ex: x.ex, kind: 'weight', w: tw, r: at.r, prev: M.w }); else if (te > M.e * 1.001) { const q = D.reduce((a, t) => e1(load(ex, t.w, bw), t.r) > e1(load(ex, a.w, bw), a.r) ? t : a); out.push({ date: s.date, sid: s.id, ex: x.ex, kind: (M.reps[q.w] || 0) && q.r > M.reps[q.w] ? 'reps' : 'e1', w: q.w, r: q.r, e: te, prev: M.reps[q.w] ? M.reps[q.w] : M.e }); } }
      const N = m[x.ex] = M || { w: 0, e: 0, reps: {} }; N.w = Math.max(N.w, tw); N.e = Math.max(N.e, te); D.forEach(t => N.reps[t.w] = Math.max(N.reps[t.w] || 0, t.r));
    }
    return { list: out.reverse(), best: m };
  }
  const recText = r => r.kind === 'weight' ? `${kg(r.w)} × ${r.r}, heaviest yet (was ${kg(r.prev)})` : r.kind === 'reps' ? `${r.r} reps at ${kg(r.w)} (was ${r.prev})` : `${kg(r.w)} × ${r.r}, best estimated strength`;

  // ---- fatigue: needs at least two independent signs from the log
  function fatigue(ss, today) {
    const R = sorted(ss).filter(s => diff(s.date, today) <= 14), sg = [], poor = R.filter(s => isPoor(s.ready)).length; if (poor >= 2) sg.push(`${poor} of your last ${R.length} check-ins showed poor recovery`);
    const ids = [...new Set(R.flatMap(s => s.ex.map(x => x.ex)))], dn = ids.filter(id => { const h = hist(id, ss).slice(0, 2), e = byId(id); return e && h.length === 2 && (q => q[0] < q[1] * .97)(strength(e, h)); }); if (dn.length >= 2) sg.push(`${dn.length} lifts dropped by more than 3% (${dn.slice(0, 3).map(i => byId(i).name).join(', ')})`);
    const rr = R.flatMap(s => s.ex.flatMap(x => done(x).map(t => t.rir))).filter(v => v != null); if (rr.length >= 12 && mean(rr) < .75) sg.push(`You are averaging ${mean(rr).toFixed(1)} reps in reserve, which is close to failure`);
    const pn = R.filter(s => s.ready?.pain || s.ex.some(x => x.pain)).length; if (pn) sg.push(`Pain reported in ${pn} session${pn > 1 ? 's' : ''}`);
    return { signs: sg, flag: sg.length >= 2, pain: pn > 0 };
  }

  /* ---- monthly report. Every statement below is computed from logged sets, check-ins and measurements. */
  function report(ym, ss, ms, S, prog, today) {
    const from = ym + '-01', to = addD(addM(from, 1), -1), cur = sorted(ss).filter(s => s.date >= from && s.date <= to), before = ss.filter(s => s.date < from), end = to < today ? to : today, bw = S.profile.weight;
    const first = sorted(ss)[0]?.date, act = first && first > from ? first : from, days = Math.max(1, diff(act, end) + 1), weeks = Math.max(1, days / 7);
    const lifts = [...new Set(cur.flatMap(s => s.ex.map(x => x.ex)))].map(id => {
      const ex = byId(id); if (!ex) return null; const h = hist(id, cur).filter(x => !x.deload).reverse(); if (!h.length) return null; const pp = hist(id, before).filter(x => !x.deload).slice(0, 2), pb = pp[0], b0 = S.baseline[id];
      const n = h.length, z = h[n - 1], now = h.slice(n > 2 || pb || b0 ? -2 : -1), old = pb ? pp : b0 ? [] : n > 1 ? [h[0]] : [], q = strength(ex, now.concat(old), bw); // two sessions each side, so one bad day is not a trend
      const plain = Math.max(...now.map(x => best(ex, x, bw))), E = b0 && !pb ? plain : Math.max(...q.slice(0, now.length));
      const ref = old.length ? { e: Math.max(...q.slice(now.length)), w: working(old[0]).w, from: pb ? 'last month' : 'your first session' } : b0 ? { e: e1(b0.w, b0.r), w: b0.w, from: 'your reported baseline' } : null, pct = ref && ref.e ? (E / ref.e - 1) * 100 : null;
      return { id, name: ex.name, n, w: working(z).w, reps: working(z).reps, e: E, ref, pct, status: pct == null ? 'new' : pct >= 1 ? 'up' : pct <= -2 ? 'down' : n >= 3 ? 'stalled' : 'flat', pain: h.some(x => x.pain) };
    }).filter(Boolean);
    const G = Object.keys(GROUPS), wk = Object.fromEntries(G.map(g => [g, setsDone(cur, g) / weeks])), fq = Object.fromEntries(G.map(g => [g, freq(cur, g) / weeks]));
    const wds = Object.values(prog).map(d => d.wd); let planned = 0; for (let d = act; d <= end; d = addD(d, 1)) if (wds.includes(wd(d))) planned++;
    const M = ms.filter(m => m.date >= from && m.date <= to).sort((a, b) => a.date < b.date ? -1 : 1), prevM = ms.filter(m => m.date < from).sort((a, b) => a.date < b.date ? 1 : -1);
    const body = Object.entries({ weight: 'Body weight', bf: 'Body fat', chest: 'Chest', waist: 'Waist', arm: 'Arm', shoulder: 'Shoulders', thigh: 'Thigh' }).map(([k, n]) => { const c = M.filter(m => m[k] != null), z = c[c.length - 1], a = prevM.find(m => m[k] != null) || (c.length > 1 ? c[0] : null); return z ? { k, n, v: z[k], d: a ? z[k] - a[k] : null, since: a?.date } : null; }).filter(Boolean);
    const prs = records(ss, S.baseline, bw).list.filter(r => r.date >= from && r.date <= to), F = fatigue(ss.filter(s => s.date <= end), end), cons = planned ? Math.min(1, cur.length / planned) : 0;
    const O = { baseline: S.baseline, rir: S.rir, inc: S.inc, today: end, bw }, slotOf = id => Object.values(prog).flatMap(d => d.slots).find(s => s.ex === id);
    const next = lifts.map(l => { const s = slotOf(l.id); return s ? { ...l, p: prescribe(s, ss.filter(x => x.date <= end), O) } : null; }).filter(Boolean);
    const low = G.filter(g => wk[g] < GROUPS[g].range[0] - .5), high = G.filter(g => wk[g] > GROUPS[g].range[1] + .5), enough = weeks >= 2 && cur.length >= 4;
    const up = lifts.filter(l => l.status === 'up'), stuck = lifts.filter(l => ['stalled', 'down'].includes(l.status)), names = a => a.map(l => l.name).join(', '), gn = a => a.map(g => GROUPS[g].n.toLowerCase()).join(', ');
    const pm = sorted(ss).filter(s => s.date >= addM(from, -1) && s.date < from), vol = sum(cur.map(volume)), pv = sum(pm.map(volume));
    const durs = cur.map(s => s.dur).filter(Boolean), slow = durs.length ? mean(durs) / 60 : null;
    const focus = [], act_ = [];
    if (F.flag) focus.push('Recovery first: take one lighter week, then resume normal progression'), act_.push({ t: 'deload' });
    if (cons < .75 && planned >= 4) focus.push(`Consistency: you trained ${cur.length} of ${planned} planned days. Hitting all four days matters more than any change to the plan`);
    if (enough && low.length && cons >= .75) { focus.push(`Volume for ${gn(low)}: below the useful weekly range`); low.slice(0, 2).forEach(g => act_.push({ t: 'set', g })); }
    stuck.filter(l => l.status === 'stalled').slice(0, 2).forEach(l => act_.push({ t: 'swap', id: l.id }));
    if (stuck.length) focus.push(`Unstick ${names(stuck.slice(0, 3))}: rebuild from a lighter weight or swap the exercise`);
    if (up.length) focus.push(`Keep earning reps on ${names(up.slice(0, 3))}`); if (!body.length) focus.push('Record body weight and tape measurements so next month can compare them');
    if (slow > S.maxMin) focus.push(`Sessions averaged ${Math.round(slow)} minutes, over your ${S.maxMin}-minute limit. Shorten rests on small lifts`);
    const qa = !cur.length ? [] : [
      ['What improved this month?', up.length ? up.sort((a, b) => b.pct - a.pct).slice(0, 5).map(l => `${l.name}: estimated strength up ${l.pct.toFixed(1)}% on ${l.ref.from}`) : ['No lift shows a clear strength gain yet.' + (enough ? '' : ' There is too little data so far to judge.')]],
      ['What did not improve?', stuck.length ? stuck.map(l => `${l.name}: ${l.status === 'down' ? `down ${Math.abs(l.pct).toFixed(1)}%` : 'level'} over ${l.n} sessions`) : ['No lift has stalled or dropped.']],
      ['Which exercises should increase in weight?', next.filter(l => l.p.action === 'increase').map(l => `${l.name}: ${kg(l.w)} to ${kg(l.p.w)}`)],
      ['Which exercises should keep their current weight?', next.filter(l => ['add', 'confirm', 'hold'].includes(l.p.action)).map(l => `${l.name}: stay at ${kg(l.w)}, aim for ${l.p.reps.join(', ')}`)],
      ['Which muscle groups need more attention?', !enough ? ['Too early to say. This needs at least two weeks and four workouts.'] : low.length ? low.map(g => `${GROUPS[g].n}: ${wk[g].toFixed(1)} sets a week, useful range ${GROUPS[g].range.join(' to ')}`) : ['Every muscle group reached its useful weekly range.']],
      ['Is my training volume appropriate?', [!enough ? 'Too early to say.' : low.length || high.length ? [low.length ? `Low for ${gn(low)}` : '', high.length ? `High for ${gn(high)}` : ''].filter(Boolean).join('. ') + '.' : 'Yes. Weekly sets are inside the useful range for every muscle group.']],
      ['Are there signs of insufficient recovery?', F.signs.length ? F.signs.concat(F.flag ? [] : ['One sign alone is not enough to change the plan.']) : ['No. Check-ins, reserve and performance show nothing worrying.']],
      ['What should I focus on next month?', focus.slice(0, 4)]
    ].map(([q, a]) => [q, a.length ? a : ['None right now.']]);
    return { ym, from, to, partial: to >= today, n: cur.length, planned, cons, lifts, wk, fq, weeks, body, prs, vol, pv, dur: slow, F, qa, focus, actions: act_, cur, low, high, enough };
  }
  const weakGroups = (ss, today) => { const R = ss.filter(s => diff(s.date, today) <= 28); return R.length < 6 ? [] : Object.keys(GROUPS).filter(g => g !== 'forearms').map(g => [g, setsDone(R, g) / 4 / GROUPS[g].range[0]]).sort((a, b) => a[1] - b[1]).slice(0, 3).map(x => x[0]); };
  const verdict = r => !r || !r.n ? null : r.F.flag ? { ok: false, t: 'Your log shows fatigue. Take a recovery week and stay in this phase.' } : r.cons < .6 ? { ok: false, t: `You completed ${Math.round(r.cons * 100)}% of planned workouts. Repeating this phase will serve you better than moving on.` } : { ok: true, t: `You completed ${Math.round(r.cons * 100)}% of planned workouts with no recovery warning. You are ready to move on.` };

  /* ---- fictional sample history: simulates a made-up lifter through the same coach. Never saved. */
  function sample(prog, today) {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, ss = [], ms = [], st = { bench: 62.5, inclineDB: 20, latPulldown: 52.5, chestRow: 18, lateralRaise: 8, pushdown: 22.5, legPress: 90, rdl: 60, legExtension: 40, lyingLegCurl: 32.5, calfRaise: 50, cableCrunch: 30, inclineMachine: 40, seatedRow: 47.5, shoulderPress: 16, rearDelt: 30, dbCurl: 11, overheadExt: 17.5, squat: 55, splitSquat: 10, seatedLegCurl: 35, hipThrust: 60, seatedCalf: 30, legRaise: 0 };
    const cap = {}; for (const k in st) cap[k] = e1((k === 'legRaise' ? 75 : 0) + st[k], byId(k).type === 'Compound' ? 12 : 15) * 1.0;
    const mon = addD(monday(today), -84);
    for (let w = 0; w < 12; w++) { for (const [id, d] of Object.entries(prog)) {
      const date = addD(mon, w * 7 + (d.wd + 6) % 7); if (date >= today || rnd() < .08) continue; const ready = { sleep: rnd() < .12 ? 1 : rnd() < .5 ? 2 : 3, energy: rnd() < .08 ? 1 : 2, sore: 2 };
      const ex = d.slots.filter(s => st[s.ex] != null).map(s => { const E = byId(s.ex), p = prescribe(s, ss, { baseline: { [s.ex]: { w: st[s.ex], r: s.lo + 3 } }, today: date, rir: 2, ready, bw: 75 }); const gain = s.ex === 'seatedRow' && w > 4 ? 0 : .006; cap[s.ex] *= 1 + gain * (.6 + rnd()); const cp = cap[s.ex] * (.992 + rnd() * .012), LW = load(E, p.w, 75);
        return { ex: s.ex, lo: s.lo, hi: s.hi, sets: p.reps.map((r, i) => { const mx = Math.floor(30 * (cp * (1 - i * .018) / LW - 1)), rr = clamp(Math.min(r, mx), 1, s.hi + 2); return { w: p.w, r: rr, rir: clamp(mx - rr, 0, 4) }; }) }; });
      ss.push({ id: 'demo' + date, demo: 1, date, day: id, start: +dt(date), dur: (46 + rnd() * 12) * 60, ready, ex });
    } if (w % 2 === 0) ms.push({ id: 'dm' + w, demo: 1, date: addD(mon, w * 7), weight: +(75 + w * .11 + rnd() * .3).toFixed(1), waist: +(81 - w * .06 + rnd() * .3).toFixed(1), chest: +(99 + w * .14 + rnd() * .3).toFixed(1), arm: +(35.2 + w * .05).toFixed(1), shoulder: +(118 + w * .15).toFixed(1), thigh: +(56 + w * .08).toFixed(1) }); }
    return { ss, ms };
  }
  return { iso, dt, addD, addM, diff, monday, wd, mean, sum, clamp, byId, setCustom, get all() { return all; }, e1, done, best, strength, volume, sorted, hist, working, roundW, kg, isPoor, prescribe, ACTION, blocks, estimate, setSec, fit, allowed, alternatives, resolve, groupOf, credit, plannedSets, setsDone, freq, phase, roadStart, rirFor, applyPhase, week, reschedule, records, recText, fatigue, report, weakGroups, verdict, sample };
})();
