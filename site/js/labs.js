// Small calculators that show one mechanism each. Every number on screen comes from the formula shown beside it.
import { h, $, $$, esc } from './ui.js';

const num = (n, d = 1) => n >= 1e12 ? (n / 1e12).toFixed(d) + ' T' : n >= 1e9 ? (n / 1e9).toFixed(d) + ' B' : n >= 1e6 ? (n / 1e6).toFixed(d) + ' M' : n >= 1e3 ? Math.round(n).toLocaleString('en-US') : String(+n.toFixed(d));
const usd = n => '$' + (!n ? '0' : n >= 100 ? Math.round(n).toLocaleString('en-US') : n >= 1 ? n.toFixed(2) : n.toPrecision(2));
const pct = n => (100 * n).toFixed(n > .995 || n < .1 ? 1 : 0) + '%';
const share = (n, step = .01) => (100 * n).toFixed([0, 1, 2].find(d => Math.abs(step * 100 - (step * 100).toFixed(d)) < 1e-9) ?? 2) + '%';
const gb = b => { const g = b / 1e9; return b && g < .1 ? (b / 1e6).toFixed(b < 1e7 ? 1 : 0) + ' MB' : (g >= 100 ? Math.round(g) : g.toFixed(1)) + ' GB' };

/* ---------- line chart: one or two series, crosshair, table ---------- */
function lines(box, { x, series, xl, yl, fy, fx = String }) {
  const top = Math.max(...series.flatMap(s => s.y)) || 1, step = [1, 2, 2.5, 5, 10].map(k => k * 10 ** Math.floor(Math.log10(top / 4))).find(k => k * 4 >= top * .999) || top / 4, max = step * 4, was = $('details', box)?.open;
  box.innerHTML = String(h`<div class="legend">${series.length > 1 ? series.map((s, i) => h`<span><i class="s${i}"></i>${s.name}</span>`) : ''}</div><div class="plot"><svg role="img" tabindex="0" aria-label="${yl} by ${xl}. Use the left and right arrow keys to read values."></svg><div class="tip" hidden></div></div>
    <details><summary>Show the numbers as a table</summary><div class="scroll"><table><thead><tr><th>${xl}</th>${series.map(s => h`<th>${s.name}</th>`)}</tr></thead><tbody>${x.filter((_, i) => i % Math.ceil(x.length / 12) === 0 || i === x.length - 1).map(v => { const i = x.indexOf(v); return h`<tr><td>${fx(v)}</td>${series.map(s => h`<td>${fy(s.y[i], step)}</td>`)}</tr>` })}</tbody></table></div></details>`);
  const svg = $('svg', box), tip = $('.tip', box); if (was) $('details', box).open = true;
  const draw = () => {
    const W = svg.clientWidth, H = svg.clientHeight, L = 56, R = 14, T = 12, B = 40; if (!W) return;
    const X = v => L + (W - L - R) * (v - x[0]) / ((x.at(-1) - x[0]) || 1), Y = v => T + (H - T - B) * (1 - v / max);
    const n = Math.min(x.length, W < 480 ? 4 : 6), xs = Array.from({ length: n }, (_, i) => x[Math.round(i * (x.length - 1) / (n - 1))]);
    svg.innerHTML = [0, 1, 2, 3, 4].map(i => `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(i * step)}" y2="${Y(i * step)}"/><text x="${L - 8}" y="${Y(i * step) + 4}" text-anchor="end">${esc(fy(i * step, step))}</text>`).join('')
      + xs.map((v, i) => `<text x="${X(v)}" y="${H - 22}" text-anchor="${i === n - 1 ? 'end' : i ? 'middle' : 'start'}">${esc(fx(v))}</text>`).join('') + `<text x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">${esc(xl)}</text>`
      + series.map((s, i) => `<polyline class="s${i}" points="${x.map((v, j) => `${X(v).toFixed(1)},${Y(s.y[j]).toFixed(1)}`).join(' ')}"/><circle class="s${i}" r="4.5" cx="${X(x.at(-1))}" cy="${Y(s.y.at(-1))}"/>`).join('') + `<line class="cross" y1="${T}" y2="${H - B}" hidden/>`;
    svg._at = i => { const c = $('.cross', svg), px = X(x[i]); c.removeAttribute('hidden'); c.setAttribute('x1', px); c.setAttribute('x2', px); tip.hidden = false; tip.innerHTML = String(h`<b>${xl}: ${fx(x[i])}</b>${series.map((s, k) => h`<span><i class="s${k}"></i>${s.name} <strong>${fy(s.y[i], step)}</strong></span>`)}`); tip.style.left = Math.min(Math.max(px - tip.offsetWidth / 2, 0), W - tip.offsetWidth) + 'px'; svg._i = i };
    svg._x = px => { let b = 0; x.forEach((v, i) => { if (Math.abs(X(v) - px) < Math.abs(X(x[b]) - px)) b = i }); return b };
  };
  const gone = () => { tip.hidden = true; $('.cross', svg)?.setAttribute('hidden', '') };
  svg.onpointermove = e => svg._at?.(svg._x(e.clientX - svg.getBoundingClientRect().left));
  svg.onpointerleave = svg.onblur = gone;
  svg.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); svg._at?.(Math.max(0, Math.min(x.length - 1, (svg._i ?? 0) + d))) } };
  draw(); box._ro?.disconnect(); box._ro = new ResizeObserver(draw); box._ro.observe(svg);
}

const stack = (parts, cap, unit) => h`<div class="stack-bar" role="img" aria-label="${parts.map(p => `${p.name} ${unit(p.v)}`).join(', ')}">${parts.map((p, i) => h`<i class="p${i}" style="width:${Math.max(0, 100 * p.v / cap)}%"></i>`)}</div><p class="legend">${parts.map((p, i) => h`<span><i class="p${i}"></i>${p.name} <b>${unit(p.v)}</b></span>`)}</p>`;

/* ---------- the labs ---------- */
const F = (id, name, v, min, max, step, unit = '') => ({ id, name, v, min, max, step, unit });
export const LABS = {
  train: {
    fields: [F('p', 'Parameters', 7, .1, 400, .1, 'billion'), F('d', 'Training tokens', 2, .01, 50, .01, 'trillion'), F('g', 'GPUs', 1024, 1, 32768, 1), F('f', 'Peak speed of one GPU', 1000, 50, 5000, 10, 'teraFLOP/s'), F('m', 'Share of peak you really get', 40, 5, 80, 1, '%'), F('c', 'Price of one GPU hour', 3, .5, 10, .1, '$')],
    formula: 'FLOPs = 6 × tokens × parameters\nseconds = FLOPs / (GPUs × peak speed × share of peak)\nmemory for weights, gradients and Adam = 2 + 2 + 8 = 12 bytes per parameter',
    run(v, out) {
      const flops = 6 * v.d * 1e12 * v.p * 1e9, sec = flops / (v.g * v.f * 1e12 * v.m / 100), hrs = sec / 3600 * v.g, days = sec / 86400;
      out.innerHTML = String(h`<div class="figs"><div><b>${flops.toExponential(1).split('e+')[0]} × 10<sup>${flops.toExponential(1).split('e+')[1]}</sup></b>FLOPs in total</div><div><b>${days < 1 ? (days * 24).toFixed(1) + ' h' : days.toFixed(days < 10 ? 1 : 0) + ' days'}</b>on ${v.g.toLocaleString('en-US')} GPUs</div><div><b>${usd(hrs * v.c)}</b>for ${num(hrs, 1)} GPU hours</div></div>
        <h3>Memory before any data arrives</h3>${stack([{ name: 'weights', v: v.p * 2e9 }, { name: 'gradients', v: v.p * 2e9 }, { name: 'optimizer (Adam)', v: v.p * 8e9 }], v.p * 12e9, gb)}<p>Double the parameters and keep the tokens: the bill doubles. The optimizer, not the model, takes most of this memory, because Adam keeps two extra 4-byte numbers for every parameter. Activations come on top.</p>`);
    },
  },
  kv: {
    fields: [F('l', 'Layers', 32, 1, 128, 1), F('h', 'Key-value heads', 8, 1, 128, 1), F('d', 'Size of one head', 128, 16, 256, 8), F('b', 'Bytes per number', 2, 1, 4, 1), F('n', 'Tokens per request', 8000, 100, 200000, 100), F('g', 'GPU memory', 48, 8, 288, 1, 'GB'), F('w', 'Model weights', 16, 1, 200, 1, 'GB')],
    formula: 'bytes per token = 2 (key and value) × layers × key-value heads × head size × bytes per number\nrequests that fit = (0.9 × GPU memory − weights) / (bytes per token × tokens per request)',
    run(v, out) {
      const per = 2 * v.l * v.h * v.d * v.b, req = per * v.n, free = Math.max(0, v.g * .9 - v.w) * 1e9, fit = Math.floor(free / req), used = fit * req;
      out.innerHTML = String(h`<div class="figs"><div><b>${per < 1024 ? per + ' bytes' : num(per / 1024, per < 10240 ? 1 : 0) + ' KiB'}</b>for each token</div><div><b>${gb(req)}</b>for each request</div><div><b>${fit.toLocaleString('en-US')}</b>${fit === 1 ? 'request fits' : 'requests fit'} at once</div></div>
        <h3>Where the GPU memory goes</h3>${stack([{ name: 'weights', v: Math.min(v.w, v.g) * 1e9 }, { name: 'KV cache in use', v: used }, { name: 'left over', v: Math.max(0, v.g * 1e9 - v.w * 1e9 - used) }], v.g * 1e9, gb)}
        <p>${v.w > v.g * .9 ? 'The weights alone do not fit. Use more GPUs or a smaller number format.' : fit ? `Make the requests twice as long and only about ${Math.floor(free / req / 2)} fit. This is why long agent runs lower the throughput of a whole server.` : 'Not even one request of this length fits.'} The calculator keeps 10% of the GPU free for other needs.</p>`);
    },
  },
  cache: {
    fields: [F('s', 'System prompt and tools', 10000, 0, 100000, 500, 'tokens'), F('a', 'New input each turn (tool result)', 1500, 0, 20000, 100, 'tokens'), F('o', 'Output each turn', 400, 0, 8000, 50, 'tokens'), F('n', 'Turns', 40, 2, 200, 1), F('i', 'Input price per 1M', 3, .05, 30, .05, '$'), F('c', 'Cached input price per 1M', .3, 0, 30, .05, '$'), F('u', 'Output price per 1M', 15, .1, 100, .1, '$')],
    formula: 'input at turn t = system + (t − 1) × (new input + output) + new input\nwithout cache: every input token at the full price, every turn\nwith cache: only the tokens that are new this turn at the full price, the rest at the cached price',
    run(v, out, chart) {
      let A = 0, B = 0; const x = [], a = [], b = [], w = 1e-6;
      for (let t = 1; t <= v.n; t++) {
        const old = t === 1 ? 0 : v.s + (t - 1) * (v.a + v.o), all = v.s + (t - 1) * (v.a + v.o) + v.a, fresh = all - old;
        A += (all * v.i + v.o * v.u) * w; B += (fresh * v.i + old * v.c + v.o * v.u) * w; x.push(t); a.push(A); b.push(B);
      }
      const last = v.s + (v.n - 1) * (v.a + v.o) + v.a, r = B > 0 ? A / B : 1;
      out.innerHTML = String(h`<div class="figs"><div><b>${usd(A)}</b>without cache</div><div><b>${usd(B)}</b>with cache</div><div><b>${(r < 1 ? 1 / r : r).toFixed(1)}×</b>${r < .995 ? 'more expensive with cache' : r > 1.005 ? 'cheaper with cache' : 'no difference'}</div></div><p>At turn ${v.n} the model reads ${last.toLocaleString('en-US')} tokens to write ${v.o}. The history is sent again every turn, so the cost without cache grows with the square of the number of turns. The calculator assumes that every earlier token is found in the cache and that writing to the cache is free; some providers charge for that.</p>`);
      lines(chart, { x, series: [{ name: 'Without cache', y: a }, { name: 'With cache', y: b }], xl: 'turn', yl: 'total cost', fy: n => n === 0 ? '$0' : usd(n) });
    },
  },
  grpo: {
    fields: [], formula: 'advantage of answer i = reward of answer i − average reward of the group\n(GRPO also divides by the standard deviation; Dr. GRPO leaves that out, as here)',
    custom(root, saved) {
      const r = saved.r ||= [1, 0, 0, 1, 0, 0, 0, 0];
      const draw = () => {
        const m = r.reduce((a, b) => a + b) / 8, same = m === 0 || m === 1;
        root.innerHTML = String(h`<p>Eight answers to the same task. Press an answer to change it between right and wrong.</p><div class="grpo">${r.map((x, i) => { const a = x - m; return h`<button id="g-${i}" data-g="${i}" aria-pressed="${String(!!x)}" aria-label="Answer ${i + 1}: ${x ? 'right' : 'wrong'}, advantage ${a.toFixed(2)}"><span class="up"><i class="${a > 0 ? 's0' : ''}" style="height:${Math.max(0, a) * 100}%"></i></span><span class="dn"><i class="${a < 0 ? 's1' : ''}" style="height:${Math.max(0, -a) * 100}%"></i></span><b>${a > 0 ? '+' : a < 0 ? '−' : ''}${Math.abs(a).toFixed(2)}</b><small>${x ? 'right' : 'wrong'}</small></button>` })}</div>
          <div class="figs"><div><b>${m.toFixed(2)}</b>average reward</div><div><b>${same ? 'none' : (1 - m).toFixed(2)}</b>push for each right answer</div><div><b>${same ? 'none' : '−' + m.toFixed(2)}</b>push for each wrong answer</div></div>
          <p>${same ? 'All rewards are equal, so every advantage is zero. This group teaches nothing, and the compute spent on it is lost. It is called a degenerate group. Tasks that are too easy or too hard produce many of them.' : m < .4 ? 'Few answers are right, so each right one gets a large push. A hard task gives a strong signal, if the model solves it at least once.' : m > .6 ? 'Most answers are right, so a right one gets only a small push, and the rare wrong one is pushed down hard.' : 'About half are right. This is where a group gives the most useful signal in total.'}</p>
          <p>Plain REINFORCE would use the reward itself: every right answer gets +1 and every wrong answer 0, whether the task is easy or hard.</p>`);
        $$('[data-g]', root).forEach(b => b.onclick = () => { r[b.dataset.g] ^= 1; draw(); $('#g-' + b.dataset.g).focus() });
      };
      draw();
    },
  },
  chain: {
    fields: [F('p', 'Chance that one step is right', 97, 50, 99.9, .1, '%'), F('n', 'Steps in the task', 40, 2, 200, 1), F('c', 'Share of errors that a check catches', 70, 0, 100, 1, '%')],
    formula: 'without checks: success = p^n\nwith a check and one retry per step: success = (p + (1 − p) × caught × p)^n',
    run(v, out, chart) {
      const p = v.p / 100, q = p + (1 - p) * v.c / 100 * p, x = Array.from({ length: v.n }, (_, i) => i + 1), a = x.map(n => p ** n), b = x.map(n => q ** n);
      out.innerHTML = String(h`<div class="figs"><div><b>${pct(a.at(-1))}</b>success without checks</div><div><b>${pct(b.at(-1))}</b>with checks</div><div><b>${(1 + (1 - p) * v.c / 100).toFixed(2)}×</b>steps you pay for</div></div><p>A step that is right ${v.p}% of the time sounds safe, but ${v.n} of them in a row succeed only ${pct(a.at(-1))} of the time. The check must be good: set the share of caught errors to 0 and the two lines meet. This simple model treats steps as independent and lets a check never reject a correct step; real agents break both rules.</p>`);
      lines(chart, { x, series: [{ name: 'With checks', y: b }, { name: 'Without checks', y: a }], xl: 'steps', yl: 'chance that the whole task succeeds', fy: share });
    },
  },
  passk: {
    fields: [F('p', 'Chance that one try succeeds', 75, 1, 99, 1, '%'), F('k', 'Number of tries', 8, 2, 20, 1)],
    formula: 'pass@k (at least one of k tries works) = 1 − (1 − p)^k\npass^k (all k tries work) = p^k',
    run(v, out, chart) {
      const p = v.p / 100, x = Array.from({ length: v.k }, (_, i) => i + 1), a = x.map(k => 1 - (1 - p) ** k), b = x.map(k => p ** k);
      out.innerHTML = String(h`<div class="figs"><div><b>${pct(a.at(-1))}</b>pass@${v.k}</div><div><b>${pct(b.at(-1))}</b>pass^${v.k}</div></div><p>The same agent can look excellent or unreliable. Use pass@k when somebody picks the best try, for example a developer who reads several patches. Use pass^k when every try reaches a user, for example a support agent.</p>`);
      lines(chart, { x, series: [{ name: 'pass@k', y: a }, { name: 'pass^k', y: b }], xl: 'k', yl: 'score', fy: share });
    },
  },
  size: {
    fields: [F('a', 'Success rate of agent A', 60, 1, 99, 1, '%'), F('d', 'Difference you want to see', 3, .5, 30, .5, 'points'), F('n', 'Tasks in your benchmark', 200, 10, 5000, 10)],
    formula: 'standard error of one score = √(p × (1 − p) / n)\n95% range of a score = p ± 1.96 × standard error\ntasks per agent to find a difference d (80% of the time) ≈ 2 × (1.96 + 0.84)² × p × (1 − p) / d²',
    run(v, out, chart) {
      const p = v.a / 100, d = v.d / 100, se = Math.sqrt(p * (1 - p) / v.n), need = Math.ceil(2 * 2.8 ** 2 * p * (1 - p) / d ** 2), x = Array.from({ length: 40 }, (_, i) => Math.max(10, Math.round((i + 1) * Math.max(1000, v.n) / 40)));
      out.innerHTML = String(h`<div class="figs"><div><b>± ${(196 * se).toFixed(1)}</b>points around your score</div><div><b>${need.toLocaleString('en-US')}</b>tasks per agent to see ${v.d} points</div></div><p>With ${v.n} tasks, a true ${v.a}% can easily show up as ${Math.max(0, v.a - 196 * se).toFixed(0)}% or ${Math.min(100, v.a + 196 * se).toFixed(0)}%. ${need > v.n ? `So a ${v.d}-point gain on this benchmark may be luck.` : `That is enough to trust a ${v.d}-point gain most of the time.`} Running both agents on the same tasks and comparing them task by task needs fewer tasks than this formula says.</p>`);
      lines(chart, { x, series: [{ name: 'Range (± points)', y: x.map(n => 196 * Math.sqrt(p * (1 - p) / n)) }], xl: 'tasks', yl: 'uncertainty in points', fy: n => +n.toFixed(1) + '', fx: n => n.toLocaleString('en-US') });
    },
  },
};

export function labForm(id) {
  const L = LABS[id];
  return h`<div class="lab" data-lab="${id}"><form class="knobs" ${L.fields.length ? '' : 'hidden'}>${L.fields.map(f => h`<label for="k-${id}-${f.id}"><span>${f.name}</span><input type="range" id="r-${id}-${f.id}" data-k="${f.id}" min="${f.min}" max="${f.max}" step="${f.step}" value="${f.v}" aria-label="${f.name}"><span class="v">${f.unit === '$' ? '$' : ''}<input type="number" id="k-${id}-${f.id}" data-k="${f.id}" min="${f.min}" max="${f.max}" step="any" value="${f.v}">${f.unit && f.unit !== '$' ? ' ' + f.unit : ''}</span></label>`)}</form>
    <div class="out" aria-live="polite"></div><div class="chart"></div><pre class="formula">${L.formula}</pre></div>`;
}
export function mountLab(root, saved = {}) {
  const id = root.dataset.lab, L = LABS[id], out = $('.out', root), chart = $('.chart', root);
  if (L.custom) return L.custom(out, saved);
  const v = Object.fromEntries(L.fields.map(f => [f.id, saved[f.id] ?? f.v]));
  const run = () => L.run(v, out, chart);
  $$('[data-k]', root).forEach(i => {
    const f = L.fields.find(f => f.id === i.dataset.k), use = (n, all) => { v[f.id] = saved[f.id] = n; $$(`[data-k="${f.id}"]`, root).forEach(o => { if (all || o !== i) o.value = n }); run() };
    i.value = v[f.id];
    i.oninput = () => { const n = parseFloat(i.value); if (n >= f.min && n <= f.max) use(n) };
    i.onchange = () => { const n = parseFloat(i.value); use(isFinite(n) ? Math.min(f.max, Math.max(f.min, n)) : v[f.id], true) };      // a value outside the range moves to its edge
  });
  $('form', root).onsubmit = e => e.preventDefault();
  run();
}
