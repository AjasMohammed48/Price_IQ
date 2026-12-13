const $ = s => document.querySelector(s);
const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const COL = {acc:'#4f46e5', red:'#e0586a', green:'#16a37a', amber:'#d99a1c', grey:'#94a3b8'};
const PAGES = {dashboard:'Dashboard', products:'All Products', update:'Update Prices', margins:'Profit Margins',
               alerts:'Alerts', history:'Price History', ml:'ML Pipeline'};
let D = [], META = {}, charts = [];
const F = {cat:'All', brand:'All', action:'All', health:'All', detail:'', edit:'', hist:'', days:7, mlp:''};

async function get(url, opts) {
  const r = await fetch(url, opts), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'The server did not respond. Refresh and try again.');
  return j;
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(t.timer); t.timer = setTimeout(() => t.hidden = true, 3500);
}
async function load() {
  const j = await get('/api/data'); D = j.products; META = j;
  F.detail ||= D[0].id; F.edit ||= D[0].id; F.hist ||= D[0].id; F.mlp ||= D[0].id;
  render();
}

/* ---------- building blocks ---------- */
const head = (t, s) => `<h1>${t}</h1><div class="sub">${s}</div>`;
const kpi = (v, l) => `<div class="card kpi"><b>${v}</b><span>${l}</span></div>`;
const pill = (text, tone = '') => `<span class="pill ${tone}">${text}</span>`;
const action = r => !r.has_market ? pill('No market data') : r.action === 'Lower price' ? pill('↓ Lower', 'red')
  : r.action === 'Raise price' ? pill('↑ Raise', 'green') : pill('Hold');
const marginPill = m => pill(m.toFixed(1) + '%', m >= 20 ? 'green' : m >= 10 ? 'amber' : 'red');
const gap = r => r.has_market ? (r.gap_pct > 0 ? '+' : '') + r.gap_pct.toFixed(1) + '%' : '—';
const table = (heads, rows) => `<div class="card scroll"><table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${
  rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${heads.length}">Nothing to show.</td></tr>`}</tbody></table></div>`;
const select = (key, label, opts) => `<label>${label} <select id="f-${key}" data-f="${key}">${opts.map(o => {
  const [v, t] = Array.isArray(o) ? o : [o, o];
  return `<option value="${esc(v)}"${String(F[key]) === String(v) ? ' selected' : ''}>${esc(t)}</option>`; }).join('')}</select></label>`;
const productSelect = key => select(key, 'Product', D.map(r => [r.id, r.name]));
const byId = id => D.find(r => r.id === id);
const urgent = () => D.filter(r => r.urgency === 'high' || r.urgency === 'medium').sort((a, b) => b.gap_pct - a.gap_pct);
const raises = () => D.filter(r => r.action === 'Raise price').sort((a, b) => a.gap_pct - b.gap_pct);
function alerts(list, empty, apply) {
  if (!list.length) return `<div class="card">${empty}</div>`;
  return list.map(r => `<div class="card alert"><div class="who"><b>${esc(r.name)}</b><br>
    <span class="mut">${r.category} · ${r.sellers_found} sellers · ${Math.abs(r.gap_pct).toFixed(1)}% ${r.gap_pct > 0 ? 'above' : 'below'} market</span></div>
    <dl><div><dt>Your price</dt><dd>${inr(r.your_price)}</dd></div><div><dt>Market avg</dt><dd>${inr(r.market_avg)}</dd></div>
    <div><dt>Suggested</dt><dd>${inr(r.suggested)}</dd></div><div><dt>Margin after</dt><dd>${r.margin_after.toFixed(1)}%</dd></div></dl>
    ${apply ? `<button class="pri" data-apply="${r.id}">Apply</button>` : ''}</div>`).join('');
}
function categoryStats() {
  const g = {};
  D.forEach(r => (g[r.category] ??= []).push(r));
  return Object.entries(g).map(([k, v]) => [k, v.reduce((s, r) => s + r.margin_pct, 0) / v.length,
    v.reduce((s, r) => s + r.profit, 0) / v.length]).sort((a, b) => b[1] - a[1]);
}
function chart(id, type, data, options = {}) {
  const el = document.getElementById(id);
  if (el) charts.push(new Chart(el, {type, data, options: {maintainAspectRatio:false, animation:false, ...options}}));
}
const box = id => `<div class="card"><div class="chart"><canvas id="${id}"></canvas></div></div>`;
const axes = (x, y, extra = {}) => ({scales: {x: {title: {display:!!x, text:x}}, y: {title: {display:!!y, text:y}}}, ...extra});
const hbar = (id, labels, values, color, unit) => chart(id, 'bar',
  {labels, datasets: [{data: values, backgroundColor: color, borderRadius: 4}]},
  {indexAxis:'y', plugins: {legend: {display:false}}, scales: {x: {title: {display:true, text:unit}}}});
const line = (label, data, color, dash) => ({label, data, borderColor:color, backgroundColor:color, borderDash:dash, pointRadius:2, borderWidth:2});

/* ---------- pages: each returns HTML and may return a function to draw charts ---------- */
const views = {
dashboard() {
  const cats = categoryStats(), avg = D.reduce((s, r) => s + r.margin_pct, 0) / D.length;
  const count = a => D.filter(r => r.action === a).length, thin = D.filter(r => r.margin_pct < 10).length;
  return [head('Dashboard', `${D.length} products tracked · market data from ${META.updated}`) +
    `<div class="grid">${kpi(D.length, `products in ${cats.length} categories`)}${kpi(count('Lower price'), 'need a lower price')}
    ${kpi(count('Raise price'), 'can raise price')}${kpi(avg.toFixed(1) + '%', 'average profit margin')}${kpi(thin, 'margins under 10%')}</div>
    <div class="two"><section><h2>Action breakdown</h2>${box('c1')}</section><section><h2>Margin by category</h2>${box('c2')}</section></div>
    <h2>Top urgent alerts</h2>${alerts(urgent().slice(0, 3), 'All prices are competitive.')}`,
  () => {
    chart('c1', 'doughnut', {labels:['Lower price', 'Raise price', 'Hold'], datasets:[{data:[count('Lower price'), count('Raise price'), count('Hold')],
      backgroundColor:[COL.red, COL.green, COL.grey]}]}, {cutout:'62%', plugins:{legend:{position:'bottom'}}});
    hbar('c2', cats.map(c => c[0]), cats.map(c => +c[1].toFixed(1)), COL.acc, 'Average margin %');
  }];
},
products() {
  const uniq = k => ['All', ...[...new Set(D.map(r => r[k]))].sort()];
  const list = D.filter(r => (F.cat === 'All' || r.category === F.cat) && (F.brand === 'All' || r.brand === F.brand) && (F.action === 'All' || r.action === F.action));
  const r = byId(F.detail);
  return [head('All Products', 'Your prices against the market') +
    `<div class="filters">${select('cat', 'Category', uniq('category'))}${select('brand', 'Brand', uniq('brand'))}
    ${select('action', 'Action', ['All', 'Lower price', 'Hold', 'Raise price'])}${pill(list.length + ' products')}</div>` +
    table(['Product', 'Category', 'Your price', 'Cost', 'Profit/unit', 'Margin', 'Market avg', 'Suggested', 'Action', 'Gap', 'Sellers'],
      list.map(r => [esc(r.name), r.category, inr(r.your_price), inr(r.cost_price), inr(r.profit), marginPill(r.margin_pct),
        r.has_market ? inr(r.market_avg) : '—', inr(r.suggested), action(r), gap(r), r.sellers_found])) +
    `<h2>Product deep dive</h2><div class="filters">${productSelect('detail')}</div>
    <div class="grid">${kpi(inr(r.your_price), 'your price')}${kpi(inr(r.cost_price), 'cost price')}${kpi(inr(r.profit), 'profit per unit')}
    ${kpi(r.margin_pct.toFixed(1) + '%', 'margin')}${kpi(r.has_market ? inr(r.market_avg) : '—', 'market average')}${kpi(r.sellers_found, 'sellers found')}</div>
    <p>${action(r)} Suggested price ${inr(r.suggested)}, margin ${r.margin_after.toFixed(1)}%.</p>
    <p class="mut">${r.sellers.length ? 'Sellers: ' + r.sellers.map(esc).join(' · ') : ''}</p>`];
},
update() {
  const r = byId(F.edit);
  return [head('Update Prices', 'Apply suggested prices or set your own') +
    `<h2>Lower these prices</h2>${alerts(urgent(), 'All prices are competitive.', true)}
    <h2>Raise these prices</h2>${alerts(raises(), 'No raise opportunities.', true)}
    <h2>Manual price editor</h2><div class="card"><form id="manual" class="filters">${productSelect('edit')}
    <label>New price ₹ <input id="np" type="number" step="1" required value="${r.your_price}"></label><button class="pri">Save price</button></form>
    <div id="preview" class="mut">Cost ${inr(r.cost_price)} · current margin ${r.margin_pct.toFixed(1)}%</div></div>
    <h2>Price change log</h2>` +
    table(['Product', 'Time', 'Old price', 'New price', 'Change'], META.changes.map(c =>
      [esc(byId(c.product_id)?.name ?? c.product_id), c.changed_at.slice(0, 16).replace('T', ' '), inr(c.old_price), inr(c.new_price),
       (c.change_amt > 0 ? '+' : '−') + inr(Math.abs(c.change_amt))]))];
},
margins() {
  const cats = categoryStats();
  const list = D.filter(r => F.health === 'All' || (F.health === 'h' ? r.margin_pct >= 20 : F.health === 'm' ? r.margin_pct >= 10 && r.margin_pct < 20 : r.margin_pct < 10))
    .sort((a, b) => a.margin_pct - b.margin_pct);
  return [head('Profit Margins', 'Margin health by category and product') +
    `<div class="two"><section><h2>Average margin</h2>${box('c1')}</section><section><h2>Average profit per unit</h2>${box('c2')}</section></div>
    <h2>Margin breakdown</h2><div class="filters">${select('health', 'Filter', [['All','All'], ['h','Healthy (20% or more)'], ['m','Moderate (10 to 20%)'], ['t','Thin (under 10%)']])}</div>` +
    table(['Product', 'Category', 'Your price', 'Cost', 'Profit/unit', 'Margin', 'Health'], list.map(r =>
      [esc(r.name), r.category, inr(r.your_price), inr(r.cost_price), inr(r.profit), marginPill(r.margin_pct), r.margin_label])) +
    `<h2>Margin against market gap</h2>${box('c3')}`,
  () => {
    hbar('c1', cats.map(c => c[0]), cats.map(c => +c[1].toFixed(1)), COL.acc, 'Margin %');
    hbar('c2', cats.map(c => c[0]), cats.map(c => Math.round(c[2])), COL.green, 'Profit per unit ₹');
    chart('c3', 'scatter', {datasets: [['Lower price', COL.red], ['Raise price', COL.green], ['Hold', COL.grey]].map(([a, c]) =>
      ({label:a, backgroundColor:c, pointRadius:6, data: D.filter(r => r.has_market && r.action === a).map(r => ({x:r.gap_pct, y:r.margin_pct, name:r.name}))}))},
      axes('Gap vs market %', 'Your margin %', {plugins:{tooltip:{callbacks:{label: c => `${c.raw.name}: gap ${c.raw.x}%, margin ${c.raw.y}%`}}}}));
  }];
},
alerts() {
  return [head('Alerts', 'Prices that need attention') +
    `<h2>Urgent price alerts (${urgent().length})</h2>${alerts(urgent(), 'All prices are competitive.')}
     <h2>Raise price opportunities (${raises().length})</h2>${alerts(raises(), 'No opportunities right now.')}`];
},
history() {
  return [head('Price History', 'Your price against the market over time') +
    `<div class="filters">${productSelect('hist')}<label>Days <input id="f-days" data-f="days" type="number" min="1" max="30" value="${F.days}"></label></div>
     ${box('c1')}<h2>Raw data</h2><div id="raw"></div>`,
  async () => {
    const id = F.hist, h = await get(`/api/history/${id}?days=${F.days}`);
    if (!document.getElementById('raw') || id !== F.hist) return;
    chart('c1', 'line', {labels: h.map(x => x.recorded_at.slice(5, 16).replace('T', ' ')), datasets: [
      line('Your price', h.map(x => x.your_price), COL.acc), line('Market avg', h.map(x => x.market_avg), COL.amber, [3,3]),
      line('Market min', h.map(x => x.market_min), COL.green, [8,4]), line('Suggested', h.map(x => x.suggested), COL.red, [8,3,2,3])]}, axes('Time', 'Price ₹'));
    $('#raw').innerHTML = table(['Time', 'Your price', 'Market min', 'Market avg', 'Suggested', 'Action', 'Sellers'], h.map(x =>
      [x.recorded_at.slice(0, 16).replace('T', ' '), inr(x.your_price), inr(x.market_min), inr(x.market_avg), inr(x.suggested), x.action, x.sellers]));
  }];
},
ml() {
  return [head('ML Pipeline', 'XGBoost demand model and DQN pricing agent, both trained on simulated data') +
    `<div class="card">Market snapshot → XGBoost demand model → DQN price agent → you review and apply. There are no real sales records yet, so the figures below describe a simulator, not real revenue.</div>
    <h2>Run the models on a product</h2><div class="filters">${productSelect('mlp')}</div><div id="live" class="grid"></div>
    <div class="two"><section><h2>Predicted profit by price</h2>${box('curve')}</section><section><h2>Demand forecast, next 24 hours</h2>${box('fc')}</section></div>
    <h2>Demand model (XGBoost)</h2><div id="dm" class="grid"></div>
    <div class="two"><section><h2>Feature importance</h2>${box('imp')}</section><section><h2>Predicted vs actual (test set)</h2>${box('pva')}</section></div>
    <h2>Pricing agent (DQN)</h2><div id="rl" class="grid"></div>
    <div class="two"><section><h2>Training loss</h2>${box('loss')}</section><section><h2>Network and reward</h2><pre>state   : price/market, cost/market, hour, day, weather, trend
network : 6 → 128 → 128 → 3   (ReLU)
actions : price −2%, hold, price +2%
reward  : (price − cost) × demand
          − 0.3 × (amount above 115% of market) × demand</pre></section></div>`,
  async () => {
    const id = F.mlp, [m, p] = await Promise.all([get('/api/metrics'), get('/api/ml/' + id)]);
    if (!document.getElementById('live') || id !== F.mlp) return;
    const rec = p.recommendation, r = byId(id);
    $('#live').innerHTML = kpi(inr(r.your_price), 'current price') + kpi(inr(rec.recommended_price), `DQN price (first move: ${rec.rl_action.toLowerCase()})`)
      + kpi(rec.predicted_demand, `predicted demand (now ${rec.current_demand})`) + kpi(inr(rec.predicted_profit), 'predicted profit') + kpi(p.window.best_hour, 'peak demand hour');
    $('#dm').innerHTML = kpi(m.demand.mae, 'mean absolute error, units') + kpi(m.demand.r2, 'R² on test set') + kpi(m.demand.samples.toLocaleString('en-IN'), 'simulated samples, 80/20 split');
    $('#rl').innerHTML = kpi('+' + m.rl.lift_pct + '%', 'simulated profit lift over starting price') + kpi(m.rl.of_best_pct + '%', 'of best achievable profit')
      + kpi(m.rl.above_115_pct + '%', 'ends above 115% of market') + kpi(m.rl.situations, 'unseen test situations');
    chart('curve', 'line', {labels: p.curve.map(x => inr(x.price)), datasets:[line('Predicted profit ₹', p.curve.map(x => x.profit), COL.acc)]}, axes('Price', 'Profit'));
    chart('fc', 'line', {labels: p.forecast.map(x => x.label), datasets:[line('Demand at current price', p.forecast.map(x => x.demand), COL.green)]}, axes('Hour', 'Units'));
    hbar('imp', Object.keys(m.demand.importance), Object.values(m.demand.importance), COL.acc, 'Share');
    chart('pva', 'scatter', {datasets:[{label:'Test rows', backgroundColor:COL.acc, data:m.demand.sample.map(([x, y]) => ({x, y}))}]}, axes('Actual', 'Predicted'));
    chart('loss', 'line', {labels:m.rl.loss_curve.map((_, i) => i * 250), datasets:[line('Loss', m.rl.loss_curve, COL.amber)]}, axes('Training step', 'Loss'));
  }];
}};

/* ---------- routing and events ---------- */
function render() {
  const page = views[location.hash.slice(1)] ? location.hash.slice(1) : 'dashboard';
  const focused = document.activeElement?.id;
  charts.forEach(c => c.destroy()); charts = [];
  $('#nav').innerHTML = Object.entries(PAGES).map(([k, t]) =>
    `<a href="#${k}" class="${k === page ? 'on' : ''}">${t}${k === 'alerts' ? ` (${urgent().length})` : ''}</a>`).join('');
  $('#updated').textContent = 'Data: ' + META.updated;
  const [html, draw] = views[page]();
  $('#view').innerHTML = html;
  if (focused) document.getElementById(focused)?.focus();
  Promise.resolve(draw?.()).catch(e => toast(e.message));
}
async function savePrice(id, price) {
  try {
    await get('/api/price', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id, price})});
    await load(); toast('Price saved');
  } catch (e) { toast(e.message); }
}
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
document.addEventListener('change', e => { const k = e.target.dataset.f; if (k) { F[k] = e.target.value; render(); } });
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.apply) savePrice(b.dataset.apply, byId(b.dataset.apply).suggested);
  if (b.id === 'refresh') load().then(() => toast('Data refreshed')).catch(x => toast(x.message));
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'manual') savePrice(F.edit, Number($('#np').value));
});
document.addEventListener('input', e => {
  if (e.target.id !== 'np') return;
  const r = byId(F.edit), v = Number(e.target.value);
  if (v > 0) $('#preview').textContent = `Profit ${inr(v - r.cost_price)} · margin ${((v - r.cost_price) / v * 100).toFixed(1)}%`;
});
load().catch(e => $('#view').textContent = e.message);
