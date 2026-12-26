/* Movement definitions. s runs 0 (start position) to 1 (end position).
   pose(s) -> pelvis position + pitch, spine flexion, foot and grip targets; kit(k) builds equipment; move(...) updates it each frame.
   Units are metres. +z is where the figure faces when standing, +x is its left. Arm and leg values are for the left side and mirrored. */
const Moves = (() => {
  const T = THREE, D = Math.PI / 180, sin = a => Math.sin(a * D), cos = a => Math.cos(a * D);
  const L = (a, b, s) => Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * s) : a + (b - a) * s;
  const rx = (v, a) => [v[0], v[1] * cos(a) - v[2] * sin(a), v[1] * sin(a) + v[2] * cos(a)], add = (a, b) => a.map((v, i) => v + b[i]), sub = (a, b) => a.map((v, i) => v - b[i]);
  const PEL = [0, .97235, .00399], SP = [0, 1.17854, -.02926], S1 = [0, 1.05807, -.02904], S2 = [0, 1.11888, -.01995], FT = [.004, -.0656, .1302];
  // world position of a rest-pose point carried by the upper torso
  const chest = (p, r) => { const a = p.pit || 0, l = p.lum || 0, t = p.tho || 0; let q = add(p.pel, rx(sub(S1, PEL), a)); q = add(q, rx(sub(S2, S1), a + l * .4)); q = add(q, rx(sub(SP, S2), a + l * .8)); return add(q, rx(sub(r, SP), a + l + t)); };
  const SH = [.213, 1.432, .019];
  const ballOf = (ankle, pitch) => add(ankle, rx(FT, pitch));
  const stand = { ball: [.13, .0086, .13], yaw: 9 };
  const sitLeg = z => ({ ball: [.17, .0086, z], yaw: 10, pole: [.2, 1, .6] });
  // circle in the y-z plane through A and B with radius r; up=1 puts the pivot above
  const arc = (A, B, r, up = 1) => { const dy = B[1] - A[1], dz = B[2] - A[2], c = Math.hypot(dy, dz), h = Math.sqrt(r * r - c * c / 4), P = [A[0], (A[1] + B[1]) / 2 + up * dz / c * h, (A[2] + B[2]) / 2 - up * dy / c * h];
    const a0 = Math.atan2(A[2] - P[2], A[1] - P[1]); let da = Math.atan2(B[2] - P[2], B[1] - P[1]) - a0; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    return { P, at: s => { const a = a0 + da * s; return [L(A[0], B[0], s), P[1] + r * Math.cos(a), P[2] + r * Math.sin(a)]; } }; };
  const fore = (E, a, x, neutral, r = .362) => ({ grip: [x, E[1] + r * sin(a), E[2] + r * cos(a)], k: neutral ? [0, cos(a), -sin(a)] : null });
  const mirror = v => [-v[0], v[1], v[2]];

  const M = {};
  // ---------- chest
  { const top = [.40, 1.185, -.44], bot = [.40, .735, -.34];
    M.bench = { cam: [48, 24, 3.1, .62, -.15], more: [[.86, 1.2, -.44], [-.80, 1.2, -.44]], tempo: [2, 1.3], cap: ['Start: arms locked, bar over shoulders', 'Lower to mid-chest', 'End: bar touches chest lightly', 'Press up and slightly back'],
      pose: s => ({ pel: [0, .575, 0], pit: -90, tho: -5, head: 4, leg: { ball: [.27, .0086, .58], yaw: 20, pole: [.3, 1, .3] }, arm: { grip: [top[0], L(top[1], bot[1], s), L(top[2], bot[2], Math.pow(s, .8))], k: [-1, 0, 0], pole: [1, -1.1, .55] } }),
      kit: k => { k.bench(0, .45, -.28, 1.15); k.post(.62, .98, -.62); k.post(-.62, .98, -.62); k.box(1.3, .05, .06, 0, .05, -.62, 'steel'); return { bar: k.barbell(2) }; }, move: (e, b) => e.bar.at(b.grip) }; }
  { const pel = [0, .56, 0], pit = -60;
    M.inclineDB = { cam: [52, 14, 2.9, .72, -.15], tempo: [2.2, 1.3], cap: ['Start: arms extended over upper chest', 'Lower beside the upper chest', 'End: deep, controlled stretch', 'Press up and together'],
      pose: s => ({ pel, pit, tho: -4, head: 6, leg: sitLeg(.5), arm: { grip: L([.20, 1.40, -.33], [.37, .96, -.27], s), k: L([-1, 0, 0], [-1, 0, .45], s), pole: [1, -1, .35] } }),
      kit: k => { k.seat(0, .43, .03); k.pad(.3, .8, [0, .82, -.52], -60); return { d: k.dumbbells() }; }, move: (e, b) => e.d.at(b) }; }
  { const pel = [0, .60, 0], pit = -20, A = arc([.34, 1.03, .10], [.27, 1.38, .37], .75);
    M.inclineMachine = { cam: [58, 10, 3.2, .95, .02], tempo: [1.2, 2.2], cap: ['Start: handles at upper chest', 'Press up and forward', 'End: arms long, shoulders down', 'Return slowly'],
      pose: s => ({ pel, pit, tho: -4, head: 12, leg: sitLeg(.5), arm: { grip: A.at(s), k: [-1, 0, 0], pole: [1, -.75, -.2] } }),
      kit: k => { k.seat(0, .47, .02); k.pad(.34, .78, [0, 1.0, -.31], -20); k.frame(1.72, -.52); return { l: k.levers(.5, 1.70, -.35, .05) }; }, move: (e, b) => e.l.to(b.grip) }; }
  { const A = arc([.34, .99, .13], [.28, 1.03, .54], .85);
    M.chestPress = { cam: [58, 10, 3.2, .92, .05], tempo: [1.2, 2.2], cap: ['Start: handles level with mid-chest', 'Press straight forward', 'End: arms long, chest tall', 'Return slowly'],
      pose: s => ({ pel: [0, .60, 0], pit: -6, tho: -4, head: 4, leg: sitLeg(.5), arm: { grip: A.at(s), k: [-1, 0, 0], pole: [1, -.45, -.3] } }),
      kit: k => { k.seat(0, .47, .02); k.pad(.34, .78, [0, 1.02, -.2], -6); k.frame(1.86, -.3); return { l: k.levers(.5, A.P[1], A.P[2], .05) }; }, move: (e, b) => e.l.to(b.grip) }; }
  M.cableFly = { cam: [28, 10, 3.6, 1.05, .1], tempo: [1.4, 2.2], cap: ['Start: arms wide, soft elbows', 'Sweep the hands together', 'End: hands meet in front of the chest', 'Open slowly to a stretch'],
    pose: s => { const a = L(78, -14, s); return { pel: [0, .93, .02], pit: 9, head: -4, legl: { ball: [.12, .0086, .36], yaw: 6 }, legr: { ball: [-.13, .0086, -.18], yaw: -8, pitch: 14 }, arm: { grip: [.2 + .56 * sin(a), L(1.30, 1.14, s), .16 + .56 * cos(a) * L(.75, .88, s)], k: [0, 1, .25], pole: [1, -.35, -.6] } }; },
    kit: k => { k.tower(1.35, -.25); k.tower(-1.35, -.25); return { c: k.cable('main', 1), d: k.cable('main', 1), h: k.handles() }; }, move: (e, b) => { e.c.to([1.3, 1.62, -.2], b.grip.l); e.d.to([-1.3, 1.62, -.2], b.grip.r); e.h.at(b); } };
  // ---------- back
  M.latPulldown = { cam: [140, 12, 3.3, 1.2, .05], tempo: [1.3, 2.3], cap: ['Start: arms long, shoulders lifted', 'Drive the elbows down', 'End: bar to upper chest', 'Let it rise under control'],
    pose: s => ({ pel: [0, .60, 0], pit: L(-3, -14, s), tho: L(0, -6, s), head: 4, leg: sitLeg(.46), arm: { grip: L([.40, 1.66, .10], [.40, 1.185, .16], s), k: [-1, 0, 0], pole: L([1, -.6, -.1], [.55, -1, -.35], s) } }),
    kit: k => { k.seat(0, .47, 0); k.roller([0, .755, .30], .27); k.frame(2.2, .62, 1); return { bar: k.barbell(0, .62), c: k.cable() }; }, move: (e, b) => { e.bar.at(b.grip); const m = mid(b); e.c.to([0, 2.16, .2], [0, m.y, m.z]); } };
  M.seatedRow = { cam: [118, 12, 3.2, .75, .25], tempo: [1.2, 2.2], cap: ['Start: arms long, chest tall', 'Pull the elbows back', 'End: handle to the stomach', 'Reach forward slowly'],
    pose: s => ({ pel: [0, .52, -.05], pit: L(13, -5, s), tho: L(6, -5, s), head: -4, leg: { ball: [.13, .40, .74], pitch: -52, yaw: 5, pole: [.25, 1, .1] }, arm: { grip: L([.05, .93, .665], [.07, .82, .17], s), k: L([0, 1, .1], [0, 1, .35], s), pole: [.3, -.5, -1] } }),
    kit: k => { k.box(.34, .07, .95, 0, .36, -.02, 'pad'); k.box(.08, .34, .7, 0, .17, 0, 'frame'); k.box(.55, .40, .03, 0, .38, .84, 'steel', 38); k.frame(1.5, 1.25, 1); return { h: k.handles(.12), c: k.cable() }; }, move: (e, b) => { e.h.at(b); const m = mid(b); e.c.to([0, .84, 1.2], [0, m.y, m.z + .03]); } };
  { const base = { pel: [0, .80, -.25], pit: 48, head: -18 };
    M.chestRow = { cam: [128, 14, 3.0, .7, -.05], tempo: [1.2, 2.2], cap: ['Start: chest on pad, arms hanging', 'Row the elbows back', 'End: squeeze the shoulder blades', 'Lower to a full stretch'],
      pose: s => ({ ...base, tho: L(4, -4, s), leg: { ball: [.17, .02, -.52], pitch: 38, yaw: 6, pole: [.1, -.2, 1] }, arm: { grip: L([.24, .50, .13], [.33, .845, -.04], s), k: L([-.5, 0, 1], [-.35, 0, 1], s), pole: L([1, .3, -.8], [.7, .9, -.75], s), pro: L(8, -14, s) } }),
      kit: k => { k.pad(.28, .78, [0, .885, .10], 48, .07); k.strut([0, .82, .16], [0, .04, .32]); k.strut([0, .55, -.1], [0, .04, -.2]); k.box(.5, .05, .06, 0, .03, .34, 'frame'); k.box(.4, .05, .06, 0, .03, -.2, 'frame'); return { d: k.dumbbells() }; }, move: (e, b) => e.d.at(b) }; }
  M.pullUp = { track: 'shoulderl', cam: [160, 4, 4.0, 1.5, 0], tempo: [1.4, 2.4], cap: ['Start: dead hang', 'Pull the elbows to your ribs', 'End: chin over the bar', 'Lower all the way'],
    pose: s => ({ pel: [0, L(1.155, 1.60, s), L(0, -.10, s)], pit: L(0, 8, s), tho: L(0, -14, s), head: L(0, -6, s), leg: { ball: ballOf([.09, L(1.155, 1.60, s) - .74, L(-.30, -.42, s)], 55), pitch: 55, yaw: 0, pole: [.1, 0, 1] }, arm: { grip: [.36, 2.25, 0], k: [-1, 0, 0], pole: L([1, 0, -.1], [.8, -1, -.1], s) } }),
    kit: k => { k.cyl([-.75, 2.25, 0], [.75, 2.25, 0], .017, 'chrome'); for (const x of [.78, -.78]) { k.box(.07, 2.35, .07, x, 1.175, 0, 'frame'); k.box(.07, .05, .8, x, .025, 0, 'frame'); } return {}; }, move() { } };
  // ---------- shoulders
  M.shoulderPress = { cam: [35, 8, 3.2, 1.08, -.05], tempo: [1.3, 2.2], cap: ['Start: dumbbells at ear height', 'Press overhead', 'End: arms long, ribs down', 'Lower to ear height'],
    pose: s => ({ pel: [0, .60, 0], pit: -8, head: 4, leg: sitLeg(.48), arm: { grip: L([.39, 1.22, .0], [.21, 1.70, -.03], s), k: [-1, 0, L(.25, 0, s)], pole: [1, -1, .25] } }),
    kit: k => { k.seat(0, .47, .02); k.pad(.3, .74, [0, .99, -.22], -8); return { d: k.dumbbells() }; }, move: (e, b) => e.d.at(b) };
  { const at = s => { const a = L(5, 86, s); return [.225 + .575 * sin(a), 1.425 - .60 * cos(a), .05 + .10 * sin(a)]; };
    M.lateralRaise = { cam: [18, 8, 3.5, 1.0, 0], tempo: [1.2, 2.4], cap: ['Start: dumbbells at your sides', 'Raise out to the sides', 'End: hands at shoulder height', 'Lower slowly'],
      pose: s => ({ pel: [0, .963, 0], pit: 4, head: -3, leg: stand, arm: { grip: at(s), k: [0, L(0, -.12, s), 1], pole: [.25, .2, -1] } }), kit: k => ({ d: k.dumbbells() }), move: (e, b) => e.d.at(b) };
    M.cableLateral = { cam: [20, 8, 3.6, .98, 0], tempo: [1.2, 2.4], cap: ['Start: handle across your thigh', 'Raise out to the side', 'End: hand at shoulder height', 'Lower slowly across'],
      pose: s => { const a = L(-8, 86, s); return { pel: [0, .963, 0], pit: 4, head: -3, leg: stand, arml: { grip: [.225 + .585 * sin(a), 1.425 - .60 * cos(a), .13 + .04 * sin(a)], k: [0, 0, 1], pole: [.25, .2, -1] }, armr: { grip: [-.60, 1.16, .14], k: [0, 1, .1], pole: [-1, -.6, -.4] } }; },
      kit: k => { k.tower(-.72, .14); return { c: k.cable(), h: k.handles(0, 'l') }; }, move: (e, b) => { e.h.at(b); e.c.to([-.66, .16, .14], b.grip.l); } }; }
  M.rearDelt = { cam: [150, 16, 3.2, .98, .1], tempo: [1.3, 2.3], cap: ['Start: arms forward, chest on pad', 'Open the arms wide', 'End: arms in line with shoulders', 'Return slowly'],
    pose: s => { const a = L(-6, 84, s); return { pel: [0, .60, -.02], pit: 4, head: -4, leg: { ball: [.24, .0086, .34], yaw: 22, pole: [.5, 1, .6] }, arm: { grip: [.22 + .585 * sin(a), 1.065, .03 + .585 * cos(a)], k: [0, 1, 0], pole: [cos(a) * .8 + .1, -.35, -sin(a)] } }; },
    kit: k => { k.seat(0, .47, -.02); k.pad(.24, .42, [0, .99, .20], 4, .07); k.strut([0, .9, .26], [0, .9, .60]); k.frame(1.72, .62, 1); return { p: k.pec(.22, 1.68, .03) }; }, move: (e, b) => e.p.to(b.grip) };
  M.facePull = { cam: [140, 10, 3.4, 1.15, .1], tempo: [1.3, 2.2], cap: ['Start: arms long at face height', 'Pull apart towards your ears', 'End: knuckles beside your ears', 'Reach forward slowly'],
    pose: s => ({ pel: [0, .945, L(0, -.02, s)], pit: L(0, -5, s), head: 2, legl: { ball: [.12, .0086, .30], yaw: 6 }, legr: { ball: [-.13, .0086, -.08], yaw: -10 }, arm: { grip: L([.06, 1.50, .60], [.29, 1.60, .13], s), k: L([0, .6, -.5], [-.1, .35, -1], s), pole: [1, L(-.3, .02, s), -.35] } }),
    kit: k => { k.tower(0, 1.5); return { r: k.rope() }; }, move: (e, b) => e.r.to([0, 1.72, 1.42], b.grip) };
  // ---------- arms
  { const E = [.25, 1.165, -.005], curl = neutral => s => { const f = fore(E, L(-84, 52, s), L(.285, .25, s), neutral); return { pel: [0, .963, 0], pit: 1, head: -2, leg: stand, arm: { grip: f.grip, k: neutral ? f.k : [1, 0, .12], pole: [.12, -.6, -1] } }; };
    const o = { cam: [38, 8, 3.3, 1.0, .05], tempo: [1.3, 2.3], cap: ['Start: arms long, elbows by your sides', 'Curl up, elbows still', 'End: full squeeze at the top', 'Lower all the way'], kit: k => ({ d: k.dumbbells() }), move: (e, b) => e.d.at(b) };
    M.dbCurl = { ...o, pose: curl(false) }; M.hammerCurl = { ...o, pose: curl(true) }; }
  { const E = [.24, 1.15, .075];
    M.pushdown = { cam: [52, 8, 3.3, 1.1, .15], tempo: [1.1, 2.2], cap: ['Start: elbows bent, tucked in', 'Push down, elbows still', 'End: arms locked straight', 'Return to just above 90°'],
      pose: s => { const f = fore(E, L(28, -76, s), .17); return { pel: [0, .955, -.02], pit: 9, head: -4, leg: stand, arm: { grip: f.grip, k: [-1, 0, 0], pole: [.35, -.5, -1] } }; },
      kit: k => { k.tower(0, .82); return { bar: k.barbell(0, .26), c: k.cable() }; }, move: (e, b) => { e.bar.at(b.grip); const m = mid(b); e.c.to([0, 2.06, .42], [0, m.y, m.z]); } }; }
  { const p0 = { pel: [0, .93, .04], pit: 14 }, S = chest(p0, SH), E = add(S, [-.02, .235, .14]);
    M.overheadExt = { cam: [68, 6, 3.7, 1.15, .0], tempo: [1.2, 2.4], cap: ['Start: hands behind your head', 'Extend up, elbows still', 'End: arms straight overhead', 'Lower to a deep stretch'],
      pose: s => { const f = fore(E, L(172, 66, s), L(.13, .12, s), true, .35); return { ...p0, tho: -4, head: 8, legl: { ball: [.12, .0086, .42], yaw: 5 }, legr: { ball: [-.12, .0086, -.18], yaw: -6, pitch: 22 }, arm: { grip: f.grip, k: [0, f.k[1], f.k[2]], pole: [.35, 1, .9] } }; },
      kit: k => { k.tower(0, -1.15); return { r: k.rope() }; }, move: (e, b) => e.r.to([0, 1.05, -1.05], b.grip) }; }
  M.wristCurl = { cam: [48, 18, 2.5, .72, .25], tempo: [1.1, 1.8], cap: ['Start: wrists dropped back', 'Curl the knuckles up', 'End: wrists fully flexed', 'Lower into a stretch'],
    pose: s => { const a = L(-52, 48, s); return { pel: [0, .60, 0], pit: 30, tho: 12, head: -14, leg: { ball: [.20, .0086, .47], yaw: 8, pole: [.15, 1, .4] }, arm: { wrist: [.20, .665, .53], grip: [.2, .665, .61], f: [0, sin(a), cos(a)], k: [1, 0, 0], pole: [.4, -.5, -1] } }; },
    kit: k => { k.bench(0, .47, -.1, .9); return { bar: k.barbell(1) }; }, move: (e, b) => e.bar.at(b.grip) };
  // ---------- legs
  M.squat = { cam: [52, 10, 3.9, .88, -.05], tempo: [2.2, 1.4], cap: ['Start: tall, bar on upper back', 'Sit down between your hips', 'End: thighs at least parallel', 'Drive up through mid-foot'],
    pose: s => { const p = { pel: [0, L(.955, .47, s), L(.03, -.20, Math.pow(s, .8))], pit: L(4, 40, s), tho: L(-2, -6, s), head: L(-2, -22, s) }, b = chest(p, [0, 1.455, -.125]); return { ...p, leg: { ball: [.23, .0086, .15], yaw: 20, pole: [.55, 0, 1] }, arm: { grip: [.42, b[1], b[2]], k: [-1, 0, 0], pole: [.15, -1, -.45], f: [0, 1, .25] } }; },
    kit: k => { k.rack(-.62); return { bar: k.barbell(2) }; }, move: (e, b) => e.bar.at(b.grip) };
  { const hip = [.11, .43, 0], u = [0, .707, .707], pose = s => { const d = L(.868, .47, s), an = [.17, hip[1] + u[1] * d - .03, hip[2] + u[2] * d + .03]; return { pel: [0, .44, 0], pit: -52, lum: 6, head: 14, leg: { ball: ballOf(an, -135), pitch: -135, yaw: 0, pole: [.42, .7, -.7] }, arm: { grip: [.37, .43, .06], k: [0, .3, 1], pole: [1, .1, -1] } }; };
    M.legPress = { track: 'anklel', cam: [58, 20, 4.0, .80, .25], wide: 1.03, more: [[.55, 1.35, 1.0], [-.55, 1.35, 1.0], [.5, .1, .8]], tempo: [2.3, 1.4], cap: ['Start: legs long, knees soft', 'Lower the sled with control', 'End: thighs near your ribs, hips down', 'Press through the whole foot'], pose,
      kit: k => { k.pad(.42, .9, [0, .70, -.43], -52, .09); k.box(.42, .08, .34, 0, .325, .02, 'pad', -12); k.strut([0, .55, -.45], [0, .03, -.45]); k.box(.7, .05, 1.1, 0, .025, -.05, 'frame');
        for (const x of [.38, -.38]) { k.cyl([x, .22, .28], [x, 1.42, 1.48], .028, 'chrome'); k.cyl([x, 1.40, 1.46], [x, .02, 1.46], .03, 'frame'); k.cyl([x, .30, .06], [x, .52, .06], .016, 'chrome'); } k.cyl([.38, .03, 1.46], [-.38, .03, 1.46], .03, 'frame'); k.cyl([.38, .22, .28], [-.38, .22, .28], .025, 'frame'); return { sled: k.sled() }; },
      move: (e, b) => { const a = b.J.anklel; e.sled.at([0, a.y + .075 * .707 + .05, a.z + .075 * .707 - .05 + .0]); } }; }
  M.splitSquat = { track: 'hipl', cam: [72, 8, 3.7, .8, -.08], tempo: [2.2, 1.4], cap: ['Start: tall, rear foot on bench', 'Drop the back knee straight down', 'End: front thigh parallel', 'Drive through the front foot'],
    pose: s => { const p = { pel: [0, L(.925, .58, s), L(.03, -.03, s)], pit: L(6, 17, s), head: -5 }, h = chest(p, [.25, 1.425, .03]); return { ...p, legl: { ball: [.11, .0086, .42], yaw: 3, pole: [.1, 0, 1] }, legr: { ball: [-.11, .475, -.66], pitch: 128, yaw: 0, toe: 128, pole: [-.05, -.5, 1] }, arm: { grip: [.29, h[1] - .612, h[2] + .01], k: [0, 0, 1], pole: [.4, 0, -1] } }; },
    kit: k => { k.bench(0, .45, -.68, .36, .62); return { d: k.dumbbells() }; }, move: (e, b) => e.d.at(b) };
  { const hang = (p, z) => { const h = chest(p, SH); return { grip: [.27, h[1] - .612, z], k: [-1, 0, 0], pole: [1, 0, -.3] }; };
    M.rdl = { cam: [118, 8, 3.8, .82, -.05], tempo: [2.4, 1.4], cap: ['Start: tall, bar against your thighs', 'Push the hips back, flat back', 'End: bar below knees, hamstrings tight', 'Drive the hips forward'],
      pose: s => { const p = { pel: [0, L(.958, .875, s), L(.0, -.27, s)], pit: L(2, 68, s), tho: L(-2, -4, s), head: L(-2, -26, s) }; return { ...p, leg: { ball: [.14, .0086, .13], yaw: 7, pole: [.1, 0, 1] }, arm: hang(p, L(.15, .135, s)) }; }, kit: k => ({ bar: k.barbell(2) }), move: (e, b) => e.bar.at(b.grip) };
    M.deadlift = { cam: [112, 10, 3.9, .78, -.05], tempo: [1.6, 2.2], cap: ['Start: flat back, bar over mid-foot', 'Push the floor away', 'End: stand tall, hips locked', 'Hinge back, bar close'],
      pose: s => { const t = s < .5 ? s * 1.1 : s * .9 + .1, p = { pel: [0, L(.575, .958, t), L(-.30, 0, t)], pit: L(54, 2, Math.pow(s, 1.5)), tho: -4, head: L(-24, -2, s) }, a = hang(p, .15); a.grip[1] = Math.max(.225, a.grip[1]); a.grip[2] = L(.13, .15, s); return { ...p, leg: { ball: [.13, .0086, .13], yaw: 9, pole: [.18, 0, 1] }, arm: a }; }, kit: k => ({ bar: k.barbell(2) }), move: (e, b) => e.bar.at(b.grip) }; }
  { const kn = [.13, .585, .425], leg = (a) => { const an = [.13, kn[1] - .46 * cos(a), kn[2] + .46 * sin(a)]; return { ball: ballOf(an, -a), pitch: -a, toe: -a, yaw: 0, pole: [.02, 1, .15 + a / 200] }; }, base = { pel: [0, .60, 0], pit: -14, head: 8, arm: { grip: [.30, .52, .06], k: [0, .1, 1], pole: [1, .2, -1] } };
    const kit = (k, back) => { k.box(.42, .09, back ? .24 : .46, 0, .455, back ? .01 : .12, 'pad'); k.box(back ? .16 : .34, .4, back ? .2 : .4, 0, .2, back ? -.02 : .05, 'frame'); k.pad(.38, .72, [0, .97, -.27], -14); k.strut([0, .8, -.3], [0, .1, -.35]); for (const x of [.30, -.30]) k.cyl([x, .52, -.06], [x, .52, .16], .015, 'chrome'); if (back) { k.roller([0, .735, .27], .24); } return { l: k.shin(.31, kn[1], kn[2], back) }; };
    M.legExtension = { track: 'anklel', cam: [62, 10, 3.1, .66, .22], tempo: [1.2, 2.4], cap: ['Start: knees bent, back on pad', 'Straighten the knees', 'End: legs straight, squeeze', 'Lower slowly'], pose: s => ({ ...base, leg: leg(L(-8, 82, s)) }), kit: k => kit(k, 0), move: (e, b) => e.l.to(b.J) };
    M.seatedLegCurl = { track: 'anklel', cam: [58, -7, 3.1, .66, .22], tempo: [1.2, 2.4], cap: ['Start: legs almost straight', 'Pull the heels under you', 'End: heels fully back', 'Straighten slowly'], pose: s => ({ ...base, leg: leg(L(78, -18, s)) }), kit: k => kit(k, 1), move: (e, b) => e.l.to(b.J) }; }
  M.lyingLegCurl = { track: 'anklel', cam: [62, 16, 3.3, .62, -.05], tempo: [1.2, 2.4], cap: ['Start: legs long, hips on pad', 'Curl the heels up', 'End: heels near your glutes', 'Lower slowly'],
    pose: s => { const a = L(6, 118, s), kn = [.12, .575, -.435]; return { pel: [0, .605, 0], pit: 90, tho: -6, head: -22, leg: { ball: ballOf([.12, kn[1] + .46 * sin(a), kn[2] - .46 * cos(a)], 90 + a), pitch: 90 + a, toe: 90 + a, yaw: 0, pole: [.02, -1, -a / 300] }, arm: { grip: [.24, .40, .74], k: [-1, 0, 0], pole: [1, -.2, .1] } }; },
    kit: k => { k.box(.42, .08, 1.0, 0, .435, .22, 'pad'); k.box(.09, .40, .8, 0, .2, .2, 'frame'); k.box(.5, .05, .07, 0, .025, .6, 'frame'); k.box(.5, .05, .07, 0, .025, -.25, 'frame'); k.cyl([-.32, .40, .74], [.32, .40, .74], .015, 'chrome'); return { l: k.shin(.30, .575, -.435, 1) }; }, move: (e, b) => e.l.to(b.J) };
  { const C = [0, .555, -.42]; M.hipThrust = { cam: [40, 5, 3.5, .5, .0], wide: 1.02, more: [[.82, .72, .05], [-.82, .72, .05]], tempo: [1.3, 2.2], cap: ['Start: hips low, shoulders on bench', 'Drive the hips up', 'End: hips level, glutes squeezed', 'Lower with control'],
      pose: s => { const pit = L(-52, -92, s), pel = sub(C, rx([0, .39, 0], pit)), p = { pel, pit, tho: L(6, 4, s), head: L(18, 28, s) }, b = add(pel, rx([0, .035, .165], pit)); return { ...p, leg: { ball: [.17, .0086, .50], yaw: 10, pole: [.2, 1, .3] }, arm: { grip: [.36, b[1], b[2]], k: [-1, 0, 0], pole: [1, .3, -.6] } }; },
      kit: k => { k.bench(0, .43, -.56, .42, 1.1); return { bar: k.barbell(2), r: k.barPad() }; }, move: (e, b) => { e.bar.at(b.grip); e.r.at(b.grip); } }; }
  { const pose = s => { const pitch = L(-16, 36, s), ball = [.11, .145, .10], an = sub(ball, rx(FT, pitch)); return { pel: [0, an[1] + .885, an[2] + .0], pit: 1, head: -2, leg: { ball, pitch, toe: Math.min(pitch, 0), yaw: 0 }, arm: { grip: [.30, an[1] + 1.33, an[2] + .16], k: [0, 1, 0], pole: [1, -1, 0] } }; };
    M.calfRaise = { track: 'anklel', cam: [118, 6, 3.7, .95, .0], tempo: [1.1, 2.4], cap: ['Start: heels below the step', 'Rise onto the balls of your feet', 'End: heels as high as possible', 'Lower into a full stretch'], pose, kit: k => { k.box(.6, .13, .26, 0, .065, .19, 'frame'); k.frame(2.05, .72, 1); return { y: k.yoke() }; }, move: (e, b) => e.y.at(b.J.shoulderl.y, b.J.shoulderl.z, b.grip) }; }
  M.seatedCalf = { track: 'anklel', cam: [66, 10, 3.0, .62, .2], tempo: [1.1, 2.4], cap: ['Start: heels dropped, calves stretched', 'Push up onto your toes', 'End: heels as high as possible', 'Lower into a full stretch'],
    pose: s => { const pitch = L(-20, 34, s); return { pel: [0, .60, -.02], pit: 4, head: -4, leg: { ball: [.12, .135, .50], pitch, toe: Math.min(pitch, 0), yaw: 0, pole: [0, 1, .4] }, arm: { grip: [.09, .80 + s * .075, .47], k: [-1, 0, 0], pole: [1, -.4, -.4] } }; },
    kit: k => { k.seat(0, .47, -.04); k.box(.5, .12, .16, 0, .06, .55, 'frame'); return { r: k.kneePad() }; }, move: (e, b) => e.r.at(b.J.kneel, b.grip) };
  // ---------- core
  M.cableCrunch = { cam: [72, 8, 3.1, .72, .05], tempo: [1.3, 2.2], cap: ['Start: tall on your knees, hips fixed', 'Curl the ribs to the hips', 'End: rounded, abs squeezed', 'Uncurl slowly'],
    pose: s => { const p = { pel: [0, .50, -.10], pit: L(8, 22, s), lum: L(-2, 38, s), tho: L(0, 24, s), head: L(-2, 12, s) }, h = chest(p, [.12, 1.60, .17]); return { ...p, leg: { ball: ballOf([.12, .085, -.50], 84), pitch: 84, toe: 20, yaw: 0, pole: [0, -.2, 1] }, arm: { grip: h, k: [.1, .8, -.5], pole: [.5, -1, .5] } }; },
    kit: k => { k.tower(0, .78); k.box(.7, .03, .8, 0, .012, -.22, 'pad'); return { r: k.rope() }; }, move: (e, b) => e.r.to([0, 2.02, .42], b.grip) };
  M.legRaise = { track: 'anklel', cam: [62, 4, 4.1, 1.35, .1], tempo: [1.4, 2.4], cap: ['Start: hang still, legs long', 'Curl the pelvis and lift', 'End: legs at hip height or above', 'Lower without swinging'],
    pose: s => { const a = L(4, 98, s), pel = [0, 1.155, L(0, -.07, s)], h = [.1, pel[1], pel[2]], an = [.09, h[1] - .86 * cos(a), h[2] + .86 * sin(a)]; return { pel, pit: L(0, -30, s), lum: L(0, 24, s), tho: L(0, 8, s), leg: { ball: ballOf(an, 28 - a), pitch: 28 - a, toe: 28 - a, yaw: 0, pole: [0, a / 90, 1] }, arm: { grip: [.25, 2.25, 0], k: [-1, 0, 0], pole: [1, 0, -.3] } }; },
    kit: k => M.pullUp.kit(k), move() { } };

  const mid = b => b.grip.l.clone().add(b.grip.r).multiplyScalar(.5);

  /* ---------- equipment ---------- */
  function Kit(root, mats) {
    const G = [], v = a => a.isVector3 ? a : new T.Vector3(...a), UP = new T.Vector3(0, 1, 0);
    const add = (g, m, o = root) => { G.push(g); const x = new T.Mesh(g, mats[m] || mats.steel); x.castShadow = x.receiveShadow = true; o.add(x); return x; };
    const rbox = (w, h, d, r) => { r = Math.min(r, w / 2 - .001, h / 2 - .001); const s = new T.Shape(), x = w / 2 - r, y = h / 2 - r; s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI); s.absarc(-x, -y, r, Math.PI, 1.5 * Math.PI); s.absarc(x, -y, r, 1.5 * Math.PI, 2 * Math.PI); const b = Math.min(.012, d / 3), g = new T.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b * .8, bevelThickness: b, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -(d - 2 * b) / 2); return g; };
    const span = (m, a, b) => { a = v(a); b = v(b); const d = b.clone().sub(a); m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(UP, d.clone().normalize()); m.scale.y = d.length(); };
    const k = {
      box(w, h, d, x, y, z, m = 'steel', tilt = 0) { const o = add(rbox(w, h, d, m === 'pad' ? .03 : .008), m); o.position.set(x, y, z); o.rotation.x = tilt * D; return o; },
      cyl(a, b, r = .015, m = 'chrome', o = root) { const c = add(new T.CylinderGeometry(r, r, 1, 16), m, o); span(c, a, b); return c; },
      strut(a, b) { return k.cyl(a, b, .026, 'frame'); },
      // padded board of length h whose long side leans by `pit` like the torso
      pad(w, h, c, pit, t = .08) { const o = add(rbox(w, h, t, .05), 'pad'); o.position.set(...c); o.rotation.x = pit * D; return o; },
      seat(x, y, z) { k.box(.36, .08, .38, x, y - .04, z, 'pad'); k.box(.09, y - .1, .09, x, (y - .1) / 2, z, 'frame'); k.box(.5, .04, .07, x, .02, z + .16, 'frame'); k.box(.5, .04, .07, x, .02, z - .22, 'frame'); },
      bench(x, y, z, len, w = .30) { k.box(w, .08, len, x, y - .04, z, 'pad'); for (const e of [.36, -.36]) { if (len < .6 && e > 0) continue; const zz = len < .6 ? z : z + e * len; k.box(.07, y - .1, .07, x, (y - .1) / 2, zz, 'frame'); k.box(Math.max(.46, w * .8), .04, .07, x, .02, zz, 'frame'); } },
      post(x, h, z) { k.box(.06, h, .06, x, h / 2, z, 'frame'); k.box(.06, .05, .5, x, .025, z, 'frame'); k.box(.06, .03, .09, x, h, z + .06, 'steel'); k.box(.06, .08, .025, x, h + .04, z + .1, 'steel'); },
      rack(z) { for (const x of [.58, -.58]) { k.box(.07, 2.15, .07, x, 1.075, z, 'frame'); k.box(.07, .05, .9, x, .025, z + .1, 'frame'); k.box(.06, .03, .12, x, 1.36, z + .09, 'steel'); } k.box(1.2, .07, .06, 0, 2.12, z, 'frame'); },
      stack(x, z, ry = 0) { const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g); for (let i = 0; i < 11; i++) { const b = add(rbox(.26, .052, .13, .008), i < 5 ? 'steel' : 'plate', g); b.position.y = .72 - i * .06; } for (const e of [.08, -.08]) k.cyl([e, .05, 0], [e, 1.5, 0], .008, 'chrome', g); k.cyl([0, .7, 0], [0, 1.5, 0], .01, 'chrome', g); const t = add(rbox(.27, .035, .14, .008), 'accent', g); t.position.y = .775; k.cyl([.0, .54, .05], [.0, .54, .12], .012, 'accent', g); },
      frame(h, z, st) { for (const x of [.24, -.24]) k.box(.06, h, .06, x, h / 2, z, 'frame'); k.box(.54, .06, .08, 0, h, z, 'frame'); k.box(.7, .05, .5, 0, .025, z, 'frame'); k.stack(0, z); if (st) k.box(.07, .06, Math.max(.1, Math.abs(z - .16)), 0, h, (z + .16) / 2, 'frame'); },
      tower(x, z) { for (const e of [.15, -.15]) k.box(.05, 2.2, .05, x + e, 1.1, z, 'frame'); k.box(.38, .06, .1, x, 2.2, z, 'frame'); k.box(.5, .05, .5, x, .025, z, 'frame'); k.stack(x, z); },
      roller(c, half) { k.cyl([c[0] - half, c[1], c[2]], [c[0] + half, c[1], c[2]], .055, 'pad'); k.cyl([c[0] - half - .04, c[1], c[2]], [c[0] + half + .04, c[1], c[2]], .016, 'chrome'); },
      barbell(plates, half) { const g = new T.Group(); root.add(g); const h = plates ? (plates > 1 ? 1.02 : .62) : half; k.cyl([-h, 0, 0], [h, 0, 0], .0135, 'chrome', g);
        const disc = (x, r, w, m) => { const h = w / 2, V2 = (a, b) => new T.Vector2(a, b), rim = r > .1 && m !== 'plateIn' && m !== 'steel'; // big plates get a raised rim, a dished face and a hub
          const a = add(rim ? new T.LatheGeometry([V2(.001, -h * .6), V2(r * .34, -h * .6), V2(r * .37, -h * .25), V2(r * .78, -h * .25), V2(r * .83, -h), V2(r * .97, -h), V2(r, -h * .7), V2(r, h * .7), V2(r * .97, h), V2(r * .83, h), V2(r * .78, h * .25), V2(r * .37, h * .25), V2(r * .34, h * .6), V2(.001, h * .6)], 56) : new T.CylinderGeometry(r, r, w, 48), m, g); a.rotation.z = Math.PI / 2; a.position.x = x; };
        for (const s of [1, -1]) if (plates) { const x = plates > 1 ? .66 : .42, R = plates > 1 ? .225 : .115; k.cyl([s * (x - .02), 0, 0], [s * h, 0, 0], .025, 'chrome', g); disc(s * x, R, .04, 'plate'); disc(s * x, R * .28, .056, 'steel'); if (plates > 1) { disc(s * (x + .045), R * .72, .035, 'accent'); disc(s * (x + .045), R * .3, .045, 'steel'); } }
        return { at(gr) { g.position.copy(gr.l).add(gr.r).multiplyScalar(.5); } }; },
      barPad() { const g = new T.Group(); root.add(g); k.cyl([-.19, 0, 0], [.19, 0, 0], .045, 'pad', g); return { at(gr) { g.position.copy(gr.l).add(gr.r).multiplyScalar(.5); } }; },
      dumbbells() { const o = {}; for (const s of ['l', 'r']) { const g = new T.Group(); root.add(g); o[s] = g; k.cyl([0, -.07, 0], [0, .07, 0], .015, 'chrome', g); for (const e of [1, -1]) { const a = add(new T.CylinderGeometry(.06, .06, .075, 6), 'plate', g); a.position.y = e * .102; const b = add(new T.CylinderGeometry(.045, .058, .018, 6), 'plateIn', g); b.position.y = e * .148; if (e < 0) b.rotation.x = Math.PI; } } return { at(b) { for (const s of ['l', 'r']) { o[s].position.copy(b.grip[s]); o[s].quaternion.setFromUnitVectors(UP, b.J['K' + s]); } } }; },
      handles(len = .13, only) { const o = {}; for (const s of only ? [only] : ['l', 'r']) { const g = new T.Group(); root.add(g); o[s] = g; k.cyl([0, -(len || .13) / 2, 0], [0, (len || .13) / 2, 0], .016, 'plate', g); } return { at(b) { for (const s in o) { o[s].position.copy(b.grip[s]); o[s].quaternion.setFromUnitVectors(UP, b.J['K' + s]); } } }; },
      cable() { const c = add(new T.CylinderGeometry(.005, .005, 1, 8), 'cable'), p = add(new T.CylinderGeometry(.05, .05, .03, 24), 'steel'); p.rotation.z = Math.PI / 2; return { to(a, b) { span(c, a, b); p.position.copy(v(a)); } }; },
      rope() { const c = k.cable(), a = k.cyl([0, 0, 0], [0, 1, 0], .012, 'plate'), b = k.cyl([0, 0, 0], [0, 1, 0], .012, 'plate'); return { to(p, gr) { const m = gr.l.clone().add(gr.r).multiplyScalar(.5), d = v(p).sub(m).normalize(); m.addScaledVector(d, .16); c.to(p, m); for (const [r, g] of [[a, gr.l], [b, gr.r]]) { const e = g.clone().addScaledVector(g.clone().sub(m).normalize(), .06); span(r, m, e); } } }; },
      // press levers swinging from a pivot
      levers(x, y, z, len) { const o = []; for (const s of [1, -1]) { k.cyl([s * (x - .3), y, z], [s * (x + .04), y, z], .03, 'steel'); o.push([s, k.cyl([0, 0, 0], [0, 1, 0], .024, 'frame'), k.cyl([0, 0, 0], [0, 1, 0], .017, 'plate')]); } return { to(gr) { for (const [s, a, h] of o) { const g = s > 0 ? gr.l : gr.r, e = [s * x, g.y, g.z]; span(a, [s * x, y, z], e); span(h, [g.x - s * .07, g.y, g.z], e); } } }; },
      pec(x, y, z) { const o = [1, -1].map(s => [s, k.cyl([0, 0, 0], [0, 1, 0], .022, 'frame'), k.cyl([0, 0, 0], [0, 1, 0], .017, 'plate')]); k.box(.6, .07, .1, 0, y + .04, z, 'frame'); k.box(.08, .07, .6, 0, y + .04, z + .3, 'frame'); return { to(gr) { for (const [s, a, h] of o) { const g = s > 0 ? gr.l : gr.r; span(a, [s * x, y, z], [g.x, y, g.z]); span(h, [g.x, y, g.z], [g.x, g.y - .08, g.z]); } } }; },
      // shin lever for leg extension / curl. behind: roller sits on the calf side
      shin(x, y, z, behind) { const a = k.cyl([0, 0, 0], [0, 1, 0], .02, 'frame'), r = k.cyl([0, 0, 0], [0, 1, 0], .05, 'pad'), t = k.cyl([0, 0, 0], [0, 1, 0], .014, 'chrome'), h = add(new T.CylinderGeometry(.06, .06, .05, 32), 'steel'); h.rotation.z = Math.PI / 2; h.position.set(x, y, z);
        return { to(J) { const n = J.anklel.clone().sub(J.kneel).normalize(), f = new T.Vector3(0, -n.z, n.y).multiplyScalar(behind ? 1 : -1), c = J.anklel.clone().addScaledVector(n, -.075).addScaledVector(f, .10); c.x = 0; const A = c.clone().setX(-.22), B = c.clone().setX(.22), E = c.clone().setX(x); span(r, A, B); span(t, B, E); span(a, [x, y, z], E); } }; },
      sled() { const g = new T.Group(); root.add(g); g.rotation.x = -45 * D; const p = add(rbox(.62, .56, .05, .02), 'steel', g); p.position.set(0, .06, .03); for (let i = 0; i < 5; i++) { const l = add(rbox(.56, .012, .012, .004), 'plate', g); l.position.set(0, -.14 + i * .1, .002); }
        for (const s of [1, -1]) { k.cyl([s * .30, -.1, .08], [s * .66, -.1, .08], .024, 'chrome', g); for (let i = 0; i < 2; i++) { const d = add(new T.CylinderGeometry(.16, .16, .045, 40), i ? 'accent' : 'plate', g); d.rotation.z = Math.PI / 2; d.position.set(s * (.46 + i * .055), -.1, .08); const e = add(new T.CylinderGeometry(.06, .06, .055, 24), 'steel', g); e.rotation.z = Math.PI / 2; e.position.copy(d.position); } }
        return { at(p) { g.position.set(...p); } }; },
      yoke() { const g = new T.Group(); root.add(g); for (const s of [1, -1]) { const p = add(rbox(.13, .07, .26, .03), 'pad', g); p.position.set(s * .165, .105, .02); k.cyl([s * .165, .13, .12], [s * .165, .13, .68], .026, 'frame', g); } k.cyl([-.24, .13, .68], [.24, .13, .68], .03, 'frame', g); const h = [1, -1].map(() => k.cyl([0, 0, 0], [0, 1, 0], .015, 'plate')); return { at(y, z, gr) { g.position.set(0, y - .02, z); [gr.l, gr.r].forEach((p, i) => span(h[i], [p.x, p.y - .08, p.z], [p.x * .55 + .0, y + .1, p.z + .06])); } }; },
      kneePad() { const r = k.cyl([0, 0, 0], [0, 1, 0], .055, 'pad'), a = k.cyl([0, 0, 0], [0, 1, 0], .022, 'frame'), h = k.cyl([0, 0, 0], [0, 1, 0], .015, 'chrome'), up = k.cyl([0, 0, 0], [0, 1, 0], .018, 'frame'), d = add(new T.CylinderGeometry(.17, .17, .045, 40), 'accent'); d.rotation.z = Math.PI / 2; k.strut([0, .02, .98], [0, .55, .98]); k.box(.5, .04, .08, 0, .02, .98, 'frame'); return { at(K, gr) { const y = K.y + .125, z = K.z - .06; span(r, [-.24, y, z], [.24, y, z]); span(a, [0, y, z], [0, .55, .98]); span(h, [-.16, gr.l.y, gr.l.z], [.16, gr.l.y, gr.l.z]); span(up, [0, y, z], [0, gr.l.y, gr.l.z]); d.position.set(0, (y + .55) / 2 + .02, (z + .98) / 2 + .04); } }; },
      dispose() { G.forEach(g => g.dispose()); root.clear(); }
    };
    return k;
  }
  return { M, Kit };
})();
