/* Small SVG charts: single-hue, crosshair tooltip, table view. */
const Charts = (() => {
  const reg = new Map(); let n = 0; const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nice = (a, b, k = 4) => { if (a === b) { a -= 1; b += 1; } const r = (b - a) / k, m = 10 ** Math.floor(Math.log10(r)), s = [1, 2, 2.5, 5, 10].map(x => x * m).find(x => x >= r - 1e-9), t = []; for (let v = Math.floor(a / s) * s; v <= b + s * .999; v += s) t.push(+v.toFixed(6)); return t; };
  const md = d => { const x = Engine.dt(d); return x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
  // o: {pts:[{d,y,tip}], unit, h, ref:{y,label}, name, fmt}
  function line(o) { const id = 'ch' + (++n); reg.set(id, { ...o, kind: 'line' }); return wrap(id, o, `<tr><th scope="col">Date</th><th scope="col">${esc(o.name)}</th></tr>`, o.pts.map(p => `<tr><td>${md(p.d)}</td><td>${esc(p.tip || f(o, p.y))}</td></tr>`).join('')); }
  function bars(o) { const id = 'ch' + (++n); reg.set(id, { ...o, kind: 'bars' }); return wrap(id, o, `<tr><th scope="col">Period</th><th scope="col">${esc(o.name)}</th></tr>`, o.pts.map(p => `<tr><td>${esc(p.l)}</td><td>${esc(p.tip || f(o, p.y))}</td></tr>`).join('')); }
  const wrap = (id, o, h, b) => `<div class="chart" id="${id}" style="height:${o.h || 210}px" role="img" tabindex="0" aria-label="${esc(o.name)}. Values are in the table below."></div><details class="tbl"><summary>Table</summary><div class="scroll"><table><thead>${h}</thead><tbody>${b}</tbody></table></div></details>`;
  const f = (o, y) => o.fmt ? o.fmt(y) : `${(+y).toLocaleString('en-GB', { maximumFractionDigits: 1 })}${o.unit ? ' ' + o.unit : ''}`;
  function draw(el) {
    const o = reg.get(el.id); if (!o) return; const W = el.clientWidth, H = el.clientHeight, L = 46, Rr = 14, Tt = 14, B = 26, P = o.pts; if (!W || !P.length) return; const ys = P.map(p => p.y).concat(o.ref ? [o.ref.y] : []);
    const tk = o.kind === 'bars' ? nice(0, Math.max(...ys, 1) * (o.ref ? 1.15 : 1)) : nice(Math.min(...ys), Math.max(...ys)), lo = tk[0], hi = tk[tk.length - 1], Y = v => Tt + (H - Tt - B) * (1 - (v - lo) / (hi - lo));
    let X, s = tk.map(t => `<line class="gr" x1="${L}" x2="${W - Rr}" y1="${Y(t)}" y2="${Y(t)}"/><text class="ax" x="${L - 8}" y="${Y(t) + 4}" text-anchor="end">${t >= 1e4 ? t / 1e3 + 'K' : t.toLocaleString('en-GB')}</text>`).join('');
    if (o.kind === 'line') {
      const a = +Engine.dt(P[0].d), z = +Engine.dt(P[P.length - 1].d); X = i => P.length === 1 || a === z ? (L + W - Rr) / 2 : L + 8 + (W - L - Rr - 16) * (+Engine.dt(P[i].d) - a) / (z - a);
      const pt = P.map((p, i) => `${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`); if (P.length > 1) s += `<path class="ar" d="M${X(0)},${Y(lo)}L${pt.join('L')}L${X(P.length - 1)},${Y(lo)}Z"/><path class="ln" d="M${pt.join('L')}"/>`;
      if (o.ref) s += `<line class="rf" x1="${L}" x2="${W - Rr}" y1="${Y(o.ref.y)}" y2="${Y(o.ref.y)}"/><text class="ax" x="${L + 6}" y="${Y(o.ref.y) - 6}">${esc(o.ref.label)}</text>`;
      if (P.length < 16) s += P.map((p, i) => `<circle class="dt" cx="${X(i)}" cy="${Y(p.y)}" r="4"/>`).join(''); const e = P.length - 1; s += `<circle class="dt" cx="${X(e)}" cy="${Y(P[e].y)}" r="5"/><text class="en" x="${Math.min(X(e), W - Rr - 2)}" y="${Y(P[e].y) - 12 < 12 ? Y(P[e].y) + 22 : Y(P[e].y) - 12}" text-anchor="end">${esc(f(o, P[e].y))}</text>`;
      const lb = P.length === 1 ? [0] : W > 520 && P.length > 4 ? [0, Math.floor(e / 2), e] : [0, e]; s += lb.map((i, j) => `<text class="ax" x="${X(i)}" y="${H - 6}" text-anchor="${P.length === 1 ? 'middle' : j === 0 ? 'start' : i === e ? 'end' : 'middle'}">${md(P[i].d)}</text>`).join('');
    } else {
      const bw = (W - L - Rr) / P.length, w = Math.min(24, bw - 4), step = Math.ceil(P.length * 46 / (W - L)); X = i => L + bw * (i + .5);
      s += P.map((p, i) => { const y = Y(p.y), h = Y(0) - y, r = Math.min(4, h); return (h > 0 ? `<path class="br${i === P.length - 1 ? ' now' : ''}" data-i="${i}" d="M${X(i) - w / 2},${Y(0)}v${-(h - r)}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${h - r}z"/>` : '') + ((P.length - 1 - i) % step === 0 ? `<text class="ax" x="${X(i)}" y="${H - 6}" text-anchor="middle">${esc(p.l)}</text>` : ''); }).join(''); if (o.ref) s += `<line class="rf" x1="${L}" x2="${W - Rr}" y1="${Y(o.ref.y)}" y2="${Y(o.ref.y)}"/><text class="ax" x="${L + 6}" y="${Y(o.ref.y) - 6}">${esc(o.ref.label)}</text>`;
    }
    el.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true">${s}<line class="cr" y1="${Tt}" y2="${H - B}" hidden/></svg><div class="tip" hidden><b></b><span></span></div>`;
    const cr = el.querySelector('.cr'), tip = el.querySelector('.tip'); let cur = P.length - 1;
    const go = i => { cur = i; const x = X(i); cr.removeAttribute('hidden'); cr.setAttribute('x1', x); cr.setAttribute('x2', x); if (o.kind === 'bars') cr.setAttribute('hidden', ''); tip.hidden = false; tip.children[0].textContent = P[i].tip || f(o, P[i].y); tip.children[1].textContent = P[i].d ? md(P[i].d) : P[i].l; const tw = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(W - tw, x - tw / 2)) + 'px'; tip.style.top = Math.max(0, Y(P[i].y) - tip.offsetHeight - 14) + 'px'; el.querySelectorAll('.br').forEach(b => b.classList.toggle('hv', +b.dataset.i === i)); };
    const out = () => { tip.hidden = true; cr.setAttribute('hidden', ''); el.querySelectorAll('.hv').forEach(b => b.classList.remove('hv')); };
    el.onpointermove = el.onpointerdown = e => { const x = e.clientX - el.getBoundingClientRect().left; let b = 0; P.forEach((_, i) => { if (Math.abs(X(i) - x) < Math.abs(X(b) - x)) b = i; }); go(b); }; el.onpointerleave = el.onblur = out; el.onfocus = () => { if (el.matches(':focus-visible')) go(cur); }; el.onkeydown = e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); go(Math.max(0, Math.min(P.length - 1, cur + k))); } };
  }
  const ro = new ResizeObserver(es => es.forEach(e => draw(e.target)));
  const mount = root => root.querySelectorAll('.chart').forEach(e => ro.observe(e));
  const reset = () => { ro.disconnect(); reg.clear(); };
  return { line, bars, mount, reset, esc, md };
})();
