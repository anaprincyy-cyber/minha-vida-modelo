'use strict';
/* ===== Estado ===== */
const KEY = 'minhaVidaModelo.v1', OLDKEY = 'minhaVida.v1'; // chave própria: no mesmo site, apps diferentes dividiam a mesma gaveta
const DEF = {
  cards: [], manualInv: [], fixed: [], checks: {}, expenses: [], incomes: [], saved: [],
  cats: ['Estudos','Medicamentos','Restaurante','Vestuário','Lazer','Mercado','Moradia','Transporte','Contas e boletos','Presentes','Saúde','Beleza','Assinaturas','Outros'],
  saveGoal: 0, giftBudgetYear: 0,
  wishes: [], trips: [], bdays: [], diary: {}, grat: {}, books: [], movies: [], tasks: [], taskDone: {}, guide: {}, ideas: [], guideSeen: false,
  workouts: [], meals: [], customFoods: [], weights: [], research: [],
  profile: { sex: '', age: 0, height: 0, goalKg: 0, goalDate: '' }, remindedOn: '',
  hide: false, lock: { cred: '', pin: '', salt: '' }
};
let S;
let RAW = localStorage.getItem(KEY);
if (!RAW && localStorage.getItem(OLDKEY)) { RAW = confirm('Achei dados de uma versão anterior deste app neste aparelho.\n\nOK = trazer esses dados para cá.\nCancelar = começar do zero (escolha Cancelar se esses dados são de outro app seu).') ? localStorage.getItem(OLDKEY) : '{}'; localStorage.setItem(KEY, RAW); }
try { S = Object.assign(JSON.parse(JSON.stringify(DEF)), JSON.parse(RAW || '{}')); } catch (e) { S = JSON.parse(JSON.stringify(DEF)); }
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const ui = { health: 'treino', page: 'home', day: null };

/* ===== Utilidades ===== */
const $ = s => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = v => S.hide ? 'R$ ••••' : Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = v => {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim();
  if (s.includes(',')) return parseFloat(s.replace(/\./g, '').replace(',', '.')) || 0;
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return parseFloat(s.replace(/\./g, '')) || 0;
  return parseFloat(s) || 0;
};
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const mkey = d => d.slice(0, 7);
const brDate = d => d ? d.split('-').reverse().join('/') : '';
const monthName = k => { const [y, m] = k.split('-'); return ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][m - 1] + '/' + y.slice(2); };
const sum = a => a.reduce((x, y) => x + y, 0);
const lastMonths = n => { const r = [], d = new Date(); d.setDate(1); for (let i = n - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); r.push(`${x.getFullYear()}-${pad(x.getMonth() + 1)}`); } return r; };
const monthsUntil = ds => { const d = new Date(ds + 'T00:00'), n = new Date(); return Math.max(1, (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth()); };

/* ===== Cálculos de dinheiro ===== */
function invIdx(card, date, k) { const [y, m, d] = date.split('-').map(Number); let i = y * 12 + (m - 1); if (d > card.close) i++; return i + k; }
function invoices(card) {
  const map = {};
  S.expenses.filter(e => e.method === 'Cartão' && e.card === card.id).forEach(e => {
    const n = e.inst || 1;
    for (let k = 0; k < n; k++) {
      const i = e.inv0 !== undefined ? e.inv0 + k : invIdx(card, e.date, k);
      const amt = e.plan ? (e.plan[k] ?? e.per) : (e.per ?? e.value / n);
      map[i] = (map[i] || 0) + amt;
    }
  });
  return map;
}
function invLabel(card, i) {
  const y = Math.floor(i / 12), m = i % 12; let dm = m, dy = y;
  if (card.due <= card.close) { dm++; if (dm > 11) { dm = 0; dy++; } }
  return `fecha dia ${card.close}, vence ${pad(card.due)}/${pad(dm + 1)}/${dy}`;
}
function monthTotals(k) {
  return { out: sum(S.expenses.filter(e => mkey(e.date) === k).map(e => e.value)), inc: sum(S.incomes.filter(e => mkey(e.date) === k).map(e => e.value)) };
}
function avgByCat(n = 3) {
  const ms = lastMonths(n), r = {};
  S.expenses.filter(e => ms.includes(mkey(e.date))).forEach(e => r[e.cat] = (r[e.cat] || 0) + e.value / n);
  return r;
}
const avgIncome = (n = 3) => sum(lastMonths(n).map(k => monthTotals(k).inc)) / n;
const avgExpense = (n = 3) => sum(lastMonths(n).map(k => monthTotals(k).out)) / n;
const totalSaved = () => sum(S.saved.map(s => s.value));
const tripSavedTotal = t => sum(S.saved.filter(s => s.trip === t.id).map(s => s.value));

/* ===== Saúde ===== */
const MET = { 'Musculação leve': 3.5, 'Musculação moderada': 5, 'Musculação intensa': 6, 'Esteira / caminhada': 4.3, 'Corrida': 9, 'Bicicleta / spinning': 7, 'Elíptico': 5, 'HIIT': 8.5, 'Natação': 7, 'Outro cardio': 5 };
const FOODS = { 'Arroz branco (4 col. sopa)': 160, 'Feijão (1 concha)': 100, 'Frango grelhado (100g)': 165, 'Carne bovina (100g)': 220, 'Ovo cozido (1)': 78, 'Ovo mexido (2)': 180, 'Pão francês (1)': 150, 'Pão de forma (2 fatias)': 130, 'Queijo (2 fatias)': 110, 'Presunto (2 fatias)': 50, 'Leite (1 copo)': 120, 'Iogurte natural (1)': 90, 'Café com açúcar': 30, 'Banana (1)': 90, 'Maçã (1)': 70, 'Mamão (1 fatia)': 45, 'Laranja (1)': 60, 'Salada (1 prato)': 40, 'Batata cozida (100g)': 85, 'Macarrão (1 prato)': 280, 'Pizza (1 fatia)': 285, 'Hambúrguer (1)': 450, 'Batata frita (porção)': 380, 'Refrigerante (lata)': 140, 'Suco natural (1 copo)': 110, 'Chocolate (30g)': 160, 'Bolo (1 fatia)': 300, 'Tapioca (1)': 170, 'Whey (1 dose)': 120, 'Castanhas (30g)': 190, 'Pasta de amendoim (1 col.)': 95, 'Aveia (2 col. sopa)': 70, 'Peixe grelhado (100g)': 130, 'Cerveja (lata)': 140, 'Vinho (taça)': 120 };
const allFoods = () => Object.assign({}, FOODS, Object.fromEntries(S.customFoods.map(f => [f.name, f.kcal])));
const curWeight = () => S.weights.length ? S.weights[S.weights.length - 1].kg : 0;
function ageNow() { const b = S.profile.birth; if (!b) return S.profile.age || 0; const d = new Date(b + 'T00:00'), n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--; return a; }
function bmr() { const p = S.profile, w = curWeight(), age = ageNow(); if (!age || !p.height || !w || !p.sex) return 0; return 10 * w + 6.25 * p.height - 5 * age + (p.sex === 'M' ? 5 : -161); }
const workoutKcal = w => Math.round((MET[w.type] || 5) * (curWeight() || 70) * (w.min / 60));

/* ===== Gráficos SVG ===== */
function barChart() {
  const ms = lastMonths(6), data = ms.map(k => monthTotals(k)), mx = Math.max(1, ...data.flatMap(d => [d.inc, d.out]));
  let s = '<svg viewBox="0 0 320 170">';
  data.forEach((d, i) => {
    const x = 10 + i * 51, h1 = d.inc / mx * 120, h2 = d.out / mx * 120;
    s += `<rect x="${x}" y="${130 - h1}" width="20" height="${h1}" fill="#2f9e44" rx="3"/><rect x="${x + 22}" y="${130 - h2}" width="20" height="${h2}" fill="#e03131" rx="3"/><text x="${x + 21}" y="148" font-size="10" text-anchor="middle" fill="#868e96">${monthName(ms[i])}</text>`;
  });
  return s + '</svg><div class="sm"><span class="ok">■</span> entrou &nbsp; <span style="color:#e03131">■</span> saiu</div>';
}
const COLORS = ['#1f6f8b', '#e8590c', '#7048e8', '#f59f00', '#1c7ed6', '#0ca678', '#74b816', '#e03131', '#868e96', '#12b886', '#5f3dc4', '#0b7285', '#fd7e14', '#495057'];
function pie(items, sel) {
  const tot = sum(items.map(i => i[1])); if (!tot) return '<p class="sm">Sem gastos neste mês ainda.</p>';
  let a = -Math.PI / 2, s = '<svg viewBox="-110 -110 220 220" width="220">';
  items.forEach((it, i) => {
    const f = it[1] / tot, b = a + f * 2 * Math.PI, big = f > 0.5 ? 1 : 0;
    if (f >= 0.999) s += `<circle r="100" fill="${COLORS[i % 14]}"/>`;
    else s += `<path d="M0 0 L${100 * Math.cos(a)} ${100 * Math.sin(a)} A100 100 0 ${big} 1 ${100 * Math.cos(b)} ${100 * Math.sin(b)}Z" fill="${COLORS[i % 14]}"/>`;
    a = b;
  });
  s += '<circle r="52" fill="#ffffff"/></svg>';
  return s + items.map((it, i) => `<div class="row" ${sel === undefined ? '' : `data-act="gcat" data-id="${esc(it[0])}" style="cursor:pointer;${sel === it[0] ? 'background:#e4f0f5;border-radius:8px;' : ''}"`}><span><span style="color:${COLORS[i % 14]}">●</span> ${esc(it[0])}${sel === undefined ? '' : (sel === it[0] ? ' ▾' : ' ▸')}</span><span>${money(it[1])} <span class="sm">${Math.round(it[1] / tot * 100)}%</span></span></div>`).join('');
}
function lineChart(pts, goal) {
  if (pts.length < 2) return '<p class="sm">Registre pelo menos 2 pesagens pra ver o gráfico.</p>';
  const ys = pts.map(p => p.y).concat(goal ? [goal] : []), mn = Math.min(...ys) - 1, mx = Math.max(...ys) + 1;
  const X = i => 15 + i / (pts.length - 1) * 290, Y = y => 130 - (y - mn) / (mx - mn) * 115;
  let s = '<svg viewBox="0 0 320 150">';
  if (goal) s += `<line x1="10" x2="310" y1="${Y(goal)}" y2="${Y(goal)}" stroke="#2f9e44" stroke-dasharray="4"/><text x="12" y="${Y(goal) - 3}" font-size="10" fill="#2f9e44">meta ${goal}kg</text>`;
  s += `<polyline fill="none" stroke="#e03131" stroke-width="2.5" points="${pts.map((p, i) => X(i) + ',' + Y(p.y)).join(' ')}"/>`;
  pts.forEach((p, i) => s += `<circle cx="${X(i)}" cy="${Y(p.y)}" r="3" fill="#e03131"/>`);
  return s + `<text x="12" y="146" font-size="10" fill="#868e96">${brDate(pts[0].x)}</text><text x="308" y="146" font-size="10" text-anchor="end" fill="#868e96">${brDate(pts[pts.length - 1].x)}</text></svg>`;
}

/* ===== Páginas ===== */
const NAV = [['home', '🏠', 'Início'], ['gastos', '💸', 'Gastos'], ['desejos', '🛍️', 'Desejos'], ['saude', '💪', 'Saúde'], ['diario', '📔', 'Diário'], ['mais', '☰', 'Mais']];
const TITLES = { guia: 'Guia do testador', planner: 'Planner da semana', livros: 'Livros e filmes', cartoes: 'Cartões', fatura: 'Detalhe da fatura', contas: 'Contas do mês', home: 'Minha Vida', gastos: 'Gastos e receitas', graficos: 'Pra onde vai o dinheiro', desejos: 'Lista de desejos', viagens: 'Viagens e cruzeiros', aniversarios: 'Aniversários e presentes', saude: 'Saúde', diario: 'Diário e gratidão', mais: 'Mais', config: 'Configurações', poupanca: 'Poupança' };

/* ===== Faturas dos cartões por mês de vencimento ===== */
function cardBills(k) {
  const out = [];
  S.cards.forEach(c => {
    const inv = invoices(c), manual = S.manualInv.filter(f => f.card === c.id && mkey(f.due) === k);
    const add = (idx, due, base, key, isManual) => {
      const ch = S.checks[key] || {}, closeDate = ymd(new Date(Math.floor(idx / 12), idx % 12, c.close));
      out.push({ card: c, idx, due, closeDate, closed: today() > closeDate, value: ch.value ?? Math.round(base * 100) / 100, key, done: !!ch.done, manual: isManual, name: 'Fatura ' + c.name, day: +due.slice(8), t: 'out', inv: true });
    };
    manual.forEach(f => { const dm = +f.due.slice(0, 4) * 12 + (+f.due.slice(5, 7) - 1), idx = dm - (c.due <= c.close ? 1 : 0); add(idx, f.due, f.value, 'f:' + f.id, true); });
    if (!manual.length) Object.entries(inv).forEach(([ix, v]) => {
      const idx = +ix, dm = idx + (c.due <= c.close ? 1 : 0), y = Math.floor(dm / 12), m = dm % 12 + 1, due = `${y}-${pad(m)}-${pad(c.due)}`;
      if (`${y}-${pad(m)}` !== k || due < today()) return;
      add(idx, due, v, 'c:' + c.id + ':' + idx, false);
    });
  });
  return out.sort((a, b) => a.due.localeCompare(b.due));
}
function invoiceLines(c, idx) {
  const r = [];
  S.expenses.filter(e => e.method === 'Cartão' && e.card === c.id).forEach(e => {
    const n = e.inst || 1;
    for (let k = 0; k < n; k++) {
      const i = e.inv0 !== undefined ? e.inv0 + k : invIdx(c, e.date, k);
      if (i !== idx) continue;
      r.push({ date: e.date, where: e.where, cat: e.cat, n, k: k + 1, amt: e.plan ? (e.plan[k] ?? e.per) : (e.per ?? e.value / n) });
    }
  });
  return r.sort((a, b) => b.date.localeCompare(a.date));
}
const monthNav = () => `<div class="seg"><button data-act="cmPrev">◀</button><button class="on" style="flex:3">${monthName(cm())}</button><button data-act="cmNext">▶</button></div>`;

/* ===== Início: só o resumo ===== */
function pageHome() {
  const t = today(), k = cm(), s = contasSummary(k), bills = cardBills(k), cardTot = sum(bills.map(b => b.value));
  const items = monthItems(k), contas = items.filter(x => x.t === 'out' && !x.inv && !x.avulso), contasTot = sum(contas.map(x => x.value)), avl = items.filter(x => x.t === 'out' && x.avulso), avlTot = sum(avl.map(x => x.value));
  const saldo = s.inAll - s.outAll;
  let h = '';
  if (!(S.grat[t] || []).some(x => x)) h += `<div class="banner">🌱 Você ainda não escreveu sua gratidão de hoje. <a href="#diario">Escrever agora</a></div>`;
  upcomingBdays(30).forEach(b => h += `<div class="banner">🎂 ${esc(b.name)} faz aniversário ${b.days === 0 ? 'HOJE' : 'em ' + b.days + ' dia(s)'}. <a href="#aniversarios">Planejar presente</a></div>`);
  const pend = weekTasks(wkStart(t)).filter(x => !x.done).length;
  if (pend) h += `<div class="banner">📅 Faltam ${pend} tarefa(s) na sua lista da semana. <a href="#planner">Abrir planner</a></div>`;
  if (!S.guideSeen) h += `<div class="banner">🎒 Você é uma pessoa testadora! Comece pelo <a href="#guia">Guia do testador</a>.</div>`;
  h += monthNav();
  h += `<div class="card"><div class="sm">Saldo previsto do mês</div><div class="big ${saldo < 0 ? 'bad' : 'ok'}">${money(saldo)}</div>
    <div class="grid" style="margin-top:12px"><div><div class="sm">Vou receber</div><div class="big ok" style="font-size:20px">${money(s.inAll)}</div><div class="sm">já recebi ${money(s.inDone)}</div></div>
    <div><div class="sm">Vou pagar</div><div class="big bad" style="font-size:20px">${money(s.outAll)}</div><div class="sm">já paguei ${money(s.outDone)}</div></div></div></div>`;
  h += `<h3 style="margin:14px 4px 6px">De onde vem o que vou pagar</h3>
    <a class="tile" href="#cartoes"><span>💳 Cartões<br><span class="sm">${bills.length} fatura(s) vencem neste mês</span></span><b class="bad">${money(cardTot)}</b></a>
    <a class="tile" href="#contas"><span>🧾 Contas fixas<br><span class="sm">${contas.length} conta(s)</span></span><b class="bad">${money(contasTot)}</b></a>
    <a class="tile" href="#contas"><span>💸 Gastos avulsos (Pix, dinheiro…)<br><span class="sm">${avl.length} gasto(s) já feitos</span></span><b class="bad">${money(avlTot)}</b></a>
    <h3 style="margin:14px 4px 6px">O que vou receber</h3>
    <a class="tile" href="#contas"><span>💰 Receitas<br><span class="sm">${items.filter(x => x.t === 'in').length} previsão(ões)</span></span><b class="ok">${money(s.inAll)}</b></a>`;
  return h;
}

/* ===== Cartões do mês ===== */
function pageCartoes() {
  const k = cm(), bills = cardBills(k), tot = sum(bills.map(b => b.value)), paid = sum(bills.filter(b => b.done).map(b => b.value));
  let h = monthNav() + `<div class="card"><h2>Faturas que vencem em ${monthName(k)}</h2><div class="big bad">${money(tot)}</div><div class="sm">já pago ${money(paid)} · falta ${money(tot - paid)}</div></div>`;
  h += bills.map(b => `<a class="tile" href="#fatura/${encodeURIComponent(b.key)}"><span>${esc(b.card.name)}<br><span class="sm">vence ${brDate(b.due)} · ${b.done ? '✅ paga' : b.closed ? 'fechada' : 'aberta, pode aumentar'}</span></span><b>${money(b.value)}</b></a>`).join('') || '<p class="sm">Nenhuma fatura vence neste mês.</p>';
  const man = S.manualInv.filter(f => mkey(f.due) === k);
  h += `<div class="card" style="margin-top:12px"><details><summary>➕ Cadastrar valor total de uma fatura</summary><form data-form="fatura"><select name="card">${S.cards.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select><input name="value" inputmode="decimal" placeholder="Valor total da fatura (R$)" required><label>Vencimento</label><input name="due" type="date" required><button>Salvar fatura</button></form></details>
    ${man.map(f => `<div class="row"><span class="sm">Total cadastrado: ${esc((S.cards.find(c => c.id === f.card) || {}).name || '')} · ${brDate(f.due)} · ${money(f.value)}</span><button class="del" data-act="delF" data-id="${f.id}">✕</button></div>`).join('')}</div>`;
  return h;
}

/* ===== Detalhe de uma fatura ===== */
function pageFatura() {
  const k = cm(), b = cardBills(k).find(x => x.key === ui.arg);
  if (!b) return '<a href="#cartoes">← Voltar aos cartões</a><p class="sm">Fatura não encontrada neste mês.</p>';
  const lines = invoiceLines(b.card, b.idx), soma = sum(lines.map(l => l.amt)), cats = {};
  lines.forEach(l => cats[l.cat] = (cats[l.cat] || 0) + l.amt);
  let h = `<a href="#cartoes">← Faturas do mês</a>
  <div class="card" style="margin-top:8px"><h2>${esc(b.card.name)}</h2><div class="big bad">${money(b.value)}</div>
    <div class="sm">vence ${brDate(b.due)} · fecha ${brDate(b.closeDate)} · ${b.done ? '✅ paga' : b.closed ? 'fechada' : 'aberta, pode aumentar até fechar'}</div>
    <button class="${b.done ? 'alt' : ''}" data-act="tg" data-id="${esc(b.key)}">${b.done ? '✅ Paga (toque pra desmarcar)' : 'Marcar como paga'}</button></div>`;
  if (Math.abs(soma - b.value) > 0.05) h += `<div class="banner">Soma dos lançamentos abaixo: ${money(soma)}. O total da fatura é ${money(b.value)}. A diferença pode ser compra que ainda não lancei.</div>`;
  h += `<div class="card"><h2>Por categoria</h2>${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div class="row"><span>${esc(c)}</span><b>${money(v)}</b></div>`).join('') || '<p class="sm">Sem lançamentos.</p>'}</div>`;
  h += `<div class="card"><h2>O que comprei (${lines.length})</h2>${lines.map(l => `<div class="row"><span>${esc(l.where)}<br><span class="sm">${brDate(l.date)} · ${esc(l.cat)}${l.n > 1 ? ' · parcela ' + l.k + ' de ' + l.n : ''}</span></span><b>${money(l.amt)}</b></div>`).join('') || '<p class="sm">Nenhum lançamento nesta fatura.</p>'}</div>`;
  return h;
}

function dayCalories(d) {
  const eaten = sum(S.meals.filter(m => m.date === d).map(m => m.kcal)), burned = sum(S.workouts.filter(w => w.date === d).map(workoutKcal)), b = Math.round(bmr());
  return `<div class="grid"><div><div class="sm">Comi</div><b>${Math.round(eaten)} kcal</b></div><div><div class="sm">Treino (aprox.)</div><b>${burned} kcal</b></div></div>` +
    (b ? `<div class="sm" style="margin-top:6px">Gasto basal estimado: ${b} kcal · saldo do dia: <b class="${eaten - burned - b > 0 ? 'bad' : 'ok'}">${Math.round(eaten - burned - b)} kcal</b></div>` : `<div class="sm">Preencha nascimento, altura e peso em Saúde pra ver o saldo.</div>`);
}

function pageGastos() {
  const opts = (a, v) => a.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const cardOpts = S.cards.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  let h = `<div class="card"><h2>Lançar gasto</h2><form data-form="expense">
    <input name="value" inputmode="decimal" placeholder="Valor TOTAL da compra (R$)" required>
    <input name="where" placeholder="Onde gastou?" required>
    <select name="cat">${opts(S.cats)}</select>
    <select name="method" id="method">${opts(['Cartão', 'Pix', 'Boleto', 'Dinheiro', 'Débito'])}</select>
    <div id="cardbox"><select name="card">${cardOpts || '<option value="">(cadastre um cartão em Configurações)</option>'}</select><label>Parcelas (1 = à vista). As parcelas seguintes entram sozinhas nas próximas faturas.</label><input name="inst" type="number" min="1" max="36" value="1" placeholder="Parcelas"><div class="sm" id="parcPrev"></div></div>
    <input name="date" type="date" value="${today()}">
    <select name="paid" id="paid"><option value="1">✅ Já paguei</option><option value="0">⬜ Ainda vou pagar</option></select>
    <button>Salvar gasto</button></form></div>`;
  h += `<div class="card"><h2>Lançar receita</h2><form data-form="income"><input name="value" inputmode="decimal" placeholder="Valor (R$)" required><input name="desc" placeholder="O que entrou? (salário, extra...)" required><input name="date" type="date" value="${today()}"><button class="alt">Salvar receita</button></form></div>`;
  const items = [...S.expenses.map(e => ({ ...e, t: 'e' })), ...S.incomes.map(e => ({ ...e, t: 'i' }))].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40);
  h += `<div class="card"><h2>Últimos lançamentos</h2>${items.map(e => e.t === 'e'
    ? `<div class="row"><span>${esc(e.where)}<br><span class="sm">${brDate(e.date)} · ${esc(e.cat)} · ${esc(e.method)}${e.method === 'Cartão' ? ' ' + esc((S.cards.find(c => c.id === e.card) || {}).name || '') + (e.inst > 1 ? ' · ' + e.inst + 'x de ' + money(e.per ?? e.value / e.inst) : '') : ''}</span></span><span class="bad">-${money(e.value)} <button class="del" data-act="delE" data-id="${e.id}">✕</button></span></div>`
    : `<div class="row"><span>${esc(e.desc)}<br><span class="sm">${brDate(e.date)} · receita</span></span><span class="ok">+${money(e.value)} <button class="del" data-act="delI" data-id="${e.id}">✕</button></span></div>`).join('') || '<p class="sm">Nada lançado ainda.</p>'}</div>`;
  return h;
}

function catDetail(k, real) {
  const by = {}, add = (c, name, sub, v) => (by[c] = by[c] || []).push({ name, sub, v });
  monthItems(k).filter(x => x.t === 'out' && (!real || x.done)).forEach(x => {
    if (x.inv) {
      const lines = invoiceLines(x.card, x.idx), got = sum(lines.map(l => l.amt)), r = got > 0.05 && x.value < got - 0.05 ? x.value / got : 1;
      lines.forEach(l => add(l.cat, l.where, `${x.card.name} · ${brDate(l.date)}${l.n > 1 ? ' · parcela ' + l.k + ' de ' + l.n : ''}`, l.amt * r));
      if (x.value - got > 0.05) add('Outros', 'Fatura ' + x.card.name + ' (sem detalhe das compras)', 'diferença do total da fatura', x.value - got);
    } else add(x.cat || 'Contas e boletos', x.name, `${x.avulso ? 'gasto avulso' : 'conta fixa'} · dia ${pad(x.day)}`, x.value);
  });
  return by;
}
function catsOfMonth(k, real) {
  const by = catDetail(k, real);
  return Object.entries(by).map(([c, a]) => [c, sum(a.map(i => i.v))]).filter(e => e[1] > 0.005).sort((a, b) => b[1] - a[1]);
}function barChart2(k) {
  const [y, m] = k.split('-').map(Number), ms = [-2, -1, 0, 1, 2].map(n => { const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; });
  const data = ms.map(x => contasSummary(x)), mx = Math.max(1, ...data.flatMap(d => [d.inAll, d.outAll]));
  let s = '<svg viewBox="0 0 320 170">';
  data.forEach((d, i) => {
    const x0 = 10 + i * 62, bars = [[d.inAll, '#a9e0b8'], [d.inDone, '#2f9e44'], [d.outAll, '#ffa8a8'], [d.outDone, '#e03131']];
    bars.forEach((b, j) => { const h = b[0] / mx * 120; s += `<rect x="${x0 + j * 12}" y="${130 - h}" width="11" height="${h}" fill="${b[1]}" rx="2"/>`; });
    s += `<text x="${x0 + 24}" y="148" font-size="10" text-anchor="middle" font-weight="${ms[i] === k ? 700 : 400}" fill="${ms[i] === k ? '#1f6f8b' : '#868e96'}">${monthName(ms[i])}</text>`;
  });
  return s + '</svg><div class="sm"><span style="color:#a9e0b8">■</span> vou receber <span class="ok">■</span> recebi &nbsp; <span style="color:#ffa8a8">■</span> vou pagar <span style="color:#e03131">■</span> paguei</div>';
}
function gcatCard(k, real) {
  const c = ui.gc, list = c ? (catDetail(k, real)[c] || []).slice().sort((a, b) => b.v - a.v) : [];
  if (!c || !list.length) return '';
  return `<div class="card"><h2>${esc(c)}: de onde vem</h2>${list.map(i => `<div class="row"><span>${esc(i.name)}<br><span class="sm">${esc(i.sub)}</span></span><b>${money(i.v)}</b></div>`).join('')}<div class="row"><span><b>Total</b></span><b>${money(sum(list.map(i => i.v)))}</b></div></div>`;
}
function pageGraficos() {
  const k = cm(), real = ui.gm === 'real', s = contasSummary(k), items = catsOfMonth(k, real);
  return monthNav() + `<div class="card"><h2>Previsto x real</h2>${barChart2(k)}</div>
  <div class="card"><h2>${monthName(k)}</h2>
    <div class="row"><span>Previsto receber / pagar</span><b><span class="ok">${money(s.inAll)}</span> / <span class="bad">${money(s.outAll)}</span></b></div>
    <div class="row"><span>Real: recebi / paguei</span><b><span class="ok">${money(s.inDone)}</span> / <span class="bad">${money(s.outDone)}</span></b></div>
    <div class="row"><span><b>Saldo previsto</b></span><b>${money(s.inAll - s.outAll)}</b></div>
    <div class="row"><span><b>Saldo real</b></span><b>${money(s.inDone - s.outDone)}</b></div>
    <div class="sm">O real é o que você marcou como pago ou recebido (✅). No fim do mês, confira se tudo foi marcado.</div></div>
  <div class="seg"><button class="${real ? '' : 'on'}" data-act="gmode" data-m="prev">Previsto</button><button class="${real ? 'on' : ''}" data-act="gmode" data-m="real">Real (já paguei)</button></div>
  <div class="card"><h2>Gastos por categoria em ${monthName(k)} (${real ? 'real' : 'previsto'})</h2>${pie(items, ui.gc || null)}<div class="sm">Toque numa categoria para ver de onde vem o valor.</div></div>${gcatCard(k, real)}`;
}
function pagePoupanca() {
  const k = mkey(today()), m = sum(S.saved.filter(s => mkey(s.date) === k).map(s => s.value));
  return `<div class="card"><h2>Meta mensal: ${money(S.saveGoal)}</h2><div class="bar"><i style="width:${S.saveGoal ? Math.min(100, m / S.saveGoal * 100) : 0}%"></i></div><div class="sm">Guardado este mês: ${money(m)} · total guardado: ${money(totalSaved())}</div>
    <h3>Guardar dinheiro</h3><form data-form="saved"><input name="value" inputmode="decimal" placeholder="Valor (R$)" required>
    <select name="trip"><option value="">Poupança geral</option>${S.trips.map(t => `<option value="${t.id}">Viagem: ${esc(t.name)}</option>`).join('')}</select><button>Guardar</button></form></div>
    <div class="card"><h2>Histórico</h2>${S.saved.slice().reverse().slice(0, 20).map(s => `<div class="row"><span>${brDate(s.date)} ${s.trip ? '· viagem' : ''}</span><b>${money(s.value)} <button class="del" data-act="delS" data-id="${s.id}">✕</button></b></div>`).join('') || '<p class="sm">Nada guardado ainda.</p>'}</div>`;
}

const QUESTIONS = ['Eu preciso disso ou eu quero isso?', 'Já tenho algo parecido que resolve?', 'Quantas vezes por semana eu vou usar?', 'Como eu estou me sentindo agora (triste, ansioso(a), comemorando)?', 'Daqui a 30 dias eu vou lembrar dessa compra?', 'Esse valor faria falta em quê (conta, viagem, meta)?', 'Eu aguento esperar 7 dias e, se ainda quiser, compro?'];
function researchFor(name) {
  const n = name.toLowerCase();
  return S.research.filter(r => r.for && (n.includes(r.for.toLowerCase()) || r.for.toLowerCase().includes(n)));
}
function researchHtml(name) {
  return researchFor(name).map(r => `<div class="card" style="background:#f6f9fb"><b>🔎 ${esc(r.title || r.for)}</b> <span class="sm">${esc(r.date || '')}</span>${(r.options || []).map(o => `<div class="row"><span>${esc(o.store || '')}<br><span class="sm">${esc(o.note || '')}</span></span><span><b>${o.price ? money(o.price) : ''}</b> ${o.link ? `<a href="${esc(o.link)}" target="_blank" rel="noopener">abrir</a>` : ''}</span></div>`).join('')}${r.best ? `<p><b>Melhor custo-benefício:</b> ${esc(r.best)}</p>` : ''}</div>`).join('');
}
function copyReq(kind, name, extra) {
  return `Claude, pesquisa na internet ${kind} "${name}" ${extra}. Me dê opções com preço, loja e link, compare o custo-benefício, diga qual é a melhor e grave no arquivo pesquisas.json do meu app (pasta meu-app-pessoal).`;
}
function pageDesejos() {
  let h = `<div class="card"><h2>Quero comprar...</h2><form data-form="wish"><input name="name" placeholder="O que você quer comprar?" required><input name="price" inputmode="decimal" placeholder="Preço que viu (R$)"><input name="link" placeholder="Link (opcional)"><select name="days"><option value="3">Esperar 3 dias</option><option value="7" selected>Esperar 7 dias</option><option value="15">Esperar 15 dias</option><option value="30">Esperar 30 dias</option></select><button>Adicionar à lista</button></form></div>`;
  const inc = avgIncome(), hourly = inc ? inc / 160 : 0;
  S.wishes.filter(w => w.status === 'esperando').forEach(w => {
    const left = Math.ceil((new Date(w.created + 'T00:00').getTime() + w.days * 864e5 - Date.now()) / 864e5), ready = left <= 0;
    h += `<div class="card"><h2>${esc(w.name)} <span class="tag">${money(w.price)}</span></h2>
      <div class="sm">${ready ? '✅ Quarentena terminou, já pode decidir.' : '⏳ Faltam ' + left + ' dia(s) de espera.'}${hourly && w.price ? ` · equivale a ~${Math.round(w.price / hourly)}h do seu trabalho` : ''}</div>
      <h3>Pare e reflita</h3>${QUESTIONS.map((q, i) => `<label>${esc(q)}</label><textarea style="min-height:48px" data-act="ans" data-id="${w.id}" data-i="${i}">${esc((w.answers || {})[i] || '')}</textarea>`).join('')}
      ${researchHtml(w.name)}
      <div><button class="alt" data-act="shop" data-id="${w.id}">🔎 Pesquisar preço nas lojas</button></div>
      ${w.link ? `<p class="sm"><a href="${esc(w.link)}" target="_blank" rel="noopener">link do produto</a></p>` : ''}
      <div class="grid"><button data-act="wBuy" data-id="${w.id}" ${ready ? '' : 'disabled style="opacity:.4"'}>Comprei</button><button class="alt" data-act="wDrop" data-id="${w.id}">Desisti 💪</button></div></div>`;
  });
  const dropped = sum(S.wishes.filter(w => w.status === 'desisti').map(w => w.price));
  h += `<div class="card"><h2>Economia por desistir</h2><div class="big ok">${money(dropped)}</div><div class="sm">${S.wishes.filter(w => w.status === 'desisti').length} compra(s) por impulso evitadas</div></div>`;
  return h;
}

function pageViagens() {
  let h = `<div class="card"><h2>Novo sonho de viagem</h2><form data-form="trip"><input name="name" placeholder="Destino ou cruzeiro" required><input name="date" type="date" required><input name="people" type="number" min="1" value="1" placeholder="Quantas pessoas"><input name="cost" inputmode="decimal" placeholder="Custo estimado total (R$) - pode deixar vazio"><button>Adicionar</button></form></div>`;
  S.trips.forEach(t => {
    const m = monthsUntil(t.date), saved = tripSavedTotal(t), need = Math.max(0, t.cost - saved), per = need / m;
    h += `<div class="card"><h2>${esc(t.name)} <span class="tag">${brDate(t.date)}</span></h2><div class="sm">${t.people} pessoa(s) · faltam ${m} mês(es)</div>`;
    if (!t.cost) h += `<p>Digite o custo total estimado (passagem, hotel, passeios).</p><form data-form="tripcost" data-id="${t.id}"><input name="cost" inputmode="decimal" placeholder="Custo total (R$)"><button class="alt">Salvar custo</button></form>`;
    else {
      h += `<div class="bar"><i style="width:${Math.min(100, saved / t.cost * 100)}%"></i></div><div class="sm">Guardado ${money(saved)} de ${money(t.cost)}</div><div class="big">${money(per)}<span class="sm"> por mês</span></div>`;
      const free = avgIncome() - avgExpense() - S.saveGoal, gap = per - free;
      if (!avgIncome()) h += `<p class="sm">Lance suas receitas e gastos pra eu calcular o que cabe no seu orçamento.</p>`;
      else if (gap <= 0) h += `<p class="ok">✅ Cabe no seu orçamento: sobra ${money(free)} por mês em média (depois da meta de poupança).</p>`;
      else {
        h += `<p class="bad">Faltam ${money(gap)} por mês pra caber. Sugestão de onde tirar:</p>`;
        const avg = avgByCat(), disc = ['Restaurante', 'Lazer', 'Vestuário', 'Assinaturas', 'Beleza', 'Presentes', 'Outros'].filter(c => avg[c] > 0);
        const cap = sum(disc.map(c => avg[c] * 0.5));
        let rest = gap;
        disc.forEach(c => { const cut = Math.min(rest, avg[c] * 0.5 * Math.min(1, gap / (cap || 1) * 1)); h += `<div class="row"><span>${esc(c)} <span class="sm">(média ${money(avg[c])})</span></span><b>-${money(cut)}</b></div>`; });
        if (cap < gap) { const mm = Math.ceil(need / Math.max(1, free > 0 ? free + cap : cap)); h += `<p class="sm">Só com esses cortes ainda não fecha. No ritmo possível (~${money(Math.max(0, free) + cap)}/mês) a viagem cabe em cerca de ${mm} meses: considere adiar a data ou escolher uma opção mais barata.</p>`; }
      }
    }
    h += researchHtml(t.name) + `<div class="grid"><button class="alt" data-act="delT" data-id="${t.id}">Excluir</button></div></div>`;
  });
  return h;
}

function upcomingBdays(win) {
  const n = new Date(), t0 = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  return S.bdays.map(b => { const [m, d] = b.date.split('-').slice(-2).map(Number); let x = new Date(n.getFullYear(), m - 1, d); if (x < t0) x = new Date(n.getFullYear() + 1, m - 1, d); return { ...b, days: Math.round((x - t0) / 864e5) }; }).filter(b => b.days <= win).sort((a, b) => a.days - b.days);
}
function giftSuggest(b) {
  const imp = b.imp || 3;
  let base = S.giftBudgetYear ? S.giftBudgetYear / Math.max(1, S.bdays.length) : avgIncome() * 0.01 * 3;
  return Math.round(base * imp / 3 / 5) * 5;
}
function pageAniversarios() {
  let h = `<div class="card"><h2>Novo aniversário</h2><form data-form="bday"><input name="name" placeholder="Nome" required><input name="date" type="date" required><label>Quanto essa pessoa é importante pra você? (1 a 5)</label><select name="imp"><option>1</option><option>2</option><option selected>3</option><option>4</option><option>5</option></select><button>Adicionar</button></form></div>`;
  const list = upcomingBdays(366);
  list.forEach(b => {
    h += `<div class="card"><h2>🎂 ${esc(b.name)} <span class="tag">${b.days === 0 ? 'hoje' : b.days + ' dias'}</span></h2><div class="sm">${b.date.slice(-5).split('-').reverse().join('/')} · importância ${b.imp}/5</div>
    <div class="row"><span>Valor sugerido pro presente</span><b>${money(giftSuggest(b))}</b></div>
    <label>Pense: quanto ${esc(b.name)} é importante na sua vida? O que essa pessoa já fez por você? Que presente mostraria isso sem estourar o orçamento?</label>
    <textarea data-act="idea" data-id="${b.id}" placeholder="Ideias de presente">${esc(b.idea || '')}</textarea>
    <form data-form="bgift" data-id="${b.id}"><input name="spent" inputmode="decimal" placeholder="Quanto gastou (R$)" value="${b.spent || ''}"><button class="alt">Registrar valor gasto</button></form>
    <button class="del" data-act="delB" data-id="${b.id}">Excluir</button></div>`;
  });
  return h;
}

function pageSaude() {
  const seg = ['treino', 'comida', 'peso'].map(t => `<button class="${ui.health === t ? 'on' : ''}" data-act="htab" data-t="${t}">${{ treino: '🏋️ Treino', comida: '🍽️ Comida', peso: '⚖️ Peso' }[t]}</button>`).join('');
  let h = `<div class="seg">${seg}</div>`;
  const d = ui.day || today();
  if (ui.health === 'treino') {
    h += `<div class="card"><h2>Registrar treino</h2><form data-form="workout"><input name="date" type="date" value="${today()}"><select name="type">${Object.keys(MET).map(k => `<option>${k}</option>`).join('')}</select><input name="name" placeholder="Exercício (ex.: agachamento, esteira)"><div class="grid"><input name="min" type="number" placeholder="Minutos" required><input name="load" placeholder="Carga/séries/reps (opcional)"></div><button>Salvar treino</button></form><p class="sm">Calorias são estimativa (MET × seu peso × tempo). Varia com o seu biotipo.</p></div>`;
    h += `<div class="card"><h2>Treinos recentes</h2>${S.workouts.slice().reverse().slice(0, 25).map(w => `<div class="row"><span>${esc(w.name || w.type)}<br><span class="sm">${brDate(w.date)} · ${esc(w.type)} · ${w.min}min ${esc(w.load || '')}</span></span><span><b>~${workoutKcal(w)} kcal</b> <button class="del" data-act="delW" data-id="${w.id}">✕</button></span></div>`).join('') || '<p class="sm">Nenhum treino ainda.</p>'}</div>`;
  } else if (ui.health === 'comida') {
    const foods = allFoods();
    h += `<div class="card"><h2>O que eu comi</h2><form data-form="meal"><input name="date" type="date" value="${today()}"><select name="meal"><option>Café da manhã</option><option>Lanche</option><option>Almoço</option><option>Lanche da tarde</option><option>Jantar</option><option>Ceia</option></select><select name="food">${Object.keys(foods).sort().map(f => `<option>${esc(f)}</option>`).join('')}</select><input name="qty" type="number" step="0.5" value="1" placeholder="Quantidade de porções"><button>Adicionar</button></form>
    <h3>Alimento que não está na lista</h3><form data-form="food"><div class="grid"><input name="name" placeholder="Nome (porção)" required><input name="kcal" type="number" placeholder="kcal" required></div><button class="alt">Cadastrar alimento</button></form></div>`;
    h += `<div class="card"><h2>Hoje</h2>${dayCalories(today())}${S.meals.filter(m => m.date === today()).map(m => `<div class="row"><span>${esc(m.meal)}: ${esc(m.food)} ×${m.qty}</span><span>${Math.round(m.kcal)} kcal <button class="del" data-act="delM" data-id="${m.id}">✕</button></span></div>`).join('')}</div>`;
  } else {
    const p = S.profile, w = curWeight();
    h += `<div class="card"><h2>Meus dados</h2><form data-form="profile"><div class="grid"><select name="sex"><option value="" ${!p.sex ? 'selected' : ''}>Escolha</option><option value="F" ${p.sex === 'F' ? 'selected' : ''}>Mulher</option><option value="M" ${p.sex === 'M' ? 'selected' : ''}>Homem</option></select><div><input name="birth" type="date" value="${p.birth || ''}" title="Data de nascimento"><div class="sm">Nascimento${ageNow() ? ' · ' + ageNow() + ' anos' : ''}</div></div></div><div class="grid"><input name="height" type="number" placeholder="Altura (cm)" value="${p.height || ''}"><input name="goalKg" inputmode="decimal" placeholder="Peso meta (kg)" value="${p.goalKg || ''}"></div><label>Prazo desejado pra meta (opcional)</label><input name="goalDate" type="date" value="${p.goalDate || ''}"><button class="alt">Salvar</button></form></div>
    <div class="card"><h2>Registrar pesagem / avaliação</h2><form data-form="weight"><input name="date" type="date" value="${today()}"><div class="grid"><input name="kg" inputmode="decimal" placeholder="Peso (kg)" required><input name="fat" inputmode="decimal" placeholder="% gordura (opcional)"></div><input name="note" placeholder="Medidas ou observação da avaliação (opcional)"><button>Salvar</button></form></div>`;
    h += `<div class="card"><h2>Evolução</h2>${lineChart(S.weights.map(x => ({ x: x.date, y: x.kg })), p.goalKg)}${goalText()}</div>`;
    h += `<div class="card"><h2>Histórico</h2>${S.weights.slice().reverse().map(x => `<div class="row"><span>${brDate(x.date)} <span class="sm">${x.fat ? x.fat + '% gord. ' : ''}${x.lean ? 'magra ' + x.lean + 'kg ' : ''}${esc(x.note || '')}</span>${x.m ? `<br><span class="sm">${Object.entries(x.m).map(([k, v]) => esc(k) + ' ' + esc(v)).join(' · ')}</span>` : ''}</span><span><b>${x.kg} kg</b> <button class="del" data-act="delK" data-id="${x.id}">✕</button></span></div>`).join('') || '<p class="sm">Sem pesagens.</p>'}</div>`;
  }
  return h;
}
function goalText() {
  const p = S.profile, ws = S.weights; if (!ws.length || !p.goalKg) return '<p class="sm">Defina o peso meta pra ver quanto falta.</p>';
  const cur = curWeight(), diff = cur - p.goalKg, dir = diff > 0 ? 'perder' : 'ganhar', ad = Math.abs(diff);
  if (ad < 0.1) return '<p class="ok">🎉 Você chegou na meta!</p>';
  let h = `<p>Faltam <b>${ad.toFixed(1)} kg</b> pra ${dir}.</p>`;
  const first = ws.filter(x => (new Date(today()) - new Date(x.date)) / 864e5 <= 42)[0] || ws[0], days = (new Date(ws[ws.length - 1].date) - new Date(first.date)) / 864e5;
  if (days >= 7) {
    const rate = (ws[ws.length - 1].kg - first.kg) / days * 7;
    if ((diff > 0 && rate < -0.05) || (diff < 0 && rate > 0.05)) { const wk = Math.ceil(ad / Math.abs(rate)), dt = new Date(Date.now() + wk * 7 * 864e5); h += `<p>No seu ritmo (${rate.toFixed(2)} kg/semana) você chega em ~<b>${wk} semanas</b> (${brDate(ymd(dt))}).</p>`; }
    else h += `<p class="sm">Pelo seu ritmo atual (${rate.toFixed(2)} kg/semana) ainda não está indo em direção à meta.</p>`;
  } else h += '<p class="sm">Registre pesagens por pelo menos 1 semana pra eu calcular o seu ritmo.</p>';
  if (p.goalDate) {
    const dl = Math.max(1, Math.round((new Date(p.goalDate) - new Date(today())) / 864e5)), perDay = ad * 7700 / dl, perWeek = ad / (dl / 7);
    h += `<p>Pra chegar em ${brDate(p.goalDate)}: ${dir} ${perWeek.toFixed(2)} kg/semana, ou seja, ${diff > 0 ? 'déficit' : 'superávit'} de ~<b>${Math.round(perDay)} kcal/dia</b> (treino + alimentação).</p>`;
    if (perWeek > 1) h += `<p class="bad">⚠️ Esse ritmo é agressivo (acima de 1 kg/semana). Vale ampliar o prazo e conversar com seu personal ou nutricionista.</p>`;
  }
  return h + '<p class="sm">Estimativas. Cada corpo responde de um jeito.</p>';
}

const MOODS = ['😢', '😕', '😐', '🙂', '😍'];
function pageDiario() {
  const t = ui.dday || today(), di = S.diary[t] || {}, g = S.grat[t] || ['', '', ''];
  let h = `<div class="card"><label>Dia que você está escrevendo</label><input type="date" data-act="pickDay" value="${t}" max="${today()}">${t !== today() ? '<button class="alt" data-act="toToday">↩ Voltar para hoje</button>' : '<div class="sm">Hoje. Amanhã o app abre uma folha nova sozinho.</div>'}</div>
  <div class="card"><h2>🙏 Caderninho da gratidão${t !== today() ? ' · ' + brDate(t) : ''}</h2><label>Hoje eu agradeço por...</label>${[0, 1, 2].map(i => `<input data-act="grat" data-i="${i}" value="${esc(g[i] || '')}" placeholder="${i + 1}.">`).join('')}<p class="sm savedmsg">✓ Salva automaticamente enquanto você digita</p></div>
  <div class="card"><h2>📔 Como foi meu dia</h2><div class="moods">${MOODS.map((m, i) => `<button class="${di.mood === i ? 'on' : ''}" data-act="mood" data-i="${i}">${m}</button>`).join('')}</div><textarea data-act="diary" style="min-height:140px" placeholder="Escreva sobre o seu dia...">${esc(di.text || '')}</textarea><button data-act="saveNow">💾 Salvar</button><p class="sm savedmsg">✓ Salvo automaticamente enquanto você digita</p></div>
  <div class="card"><h2>Dias anteriores</h2>`;
  const days = [...new Set([...Object.keys(S.diary), ...Object.keys(S.grat)])].filter(d => d !== t && ((S.diary[d] || {}).text || (S.diary[d] || {}).mood !== undefined || (S.grat[d] || []).some(Boolean))).sort().reverse();
  days.forEach(d => { const di2 = S.diary[d] || {}, gg = (S.grat[d] || []).filter(Boolean); h += `<div class="row" style="display:block"><b>${brDate(d)} ${di2.mood !== undefined ? MOODS[di2.mood] : ''}</b> <button class="mini alt" data-act="openDay" data-d="${d}">✏️ abrir</button>${gg.length ? `<div class="sm">🙏 ${gg.map(esc).join(' · ')}</div>` : ''}${di2.text ? `<div>${esc(di2.text)}</div>` : ''}</div>`; });
  return h + (days.length ? '' : '<p class="sm">Ainda não há dias anteriores.</p>') + '</div>';
}

/* ===== Contas do mês (a pagar / a receber, com check) ===== */
const START = '2000-01';
const cm = () => { const k = ui.cm || mkey(today()); return k < START ? START : k; };
function shiftMonth(n) { const [y, m] = cm().split('-').map(Number), d = new Date(y, m - 1 + n, 1); ui.cm = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; }
function dayOf(f, k) {
  if (!f.rule) return f.day;
  const [y, m] = k.split('-').map(Number), last = new Date(y, m, 0).getDate();
  return f.rule === 'last' ? last : last - 1;
}
function monthItems(k) {
  const items = []; if (k < START) return items;
  S.fixed.forEach(f => {
    if ((f.only && f.only !== k) || (f.from && k < f.from)) return;
    const key = f.id + '|' + k, c = S.checks[key] || {};
    const pm = f.prevMonth ? (() => { const [yy, mm] = k.split('-').map(Number), d = new Date(yy, mm - 1, 0); return ' ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1); })() : '';
    items.push({ key, t: f.type, name: f.name + pm, value: c.value ?? f.value, day: dayOf(f, k), done: !!c.done, cat: f.cat, fixed: f });
  });
  cardBills(k).forEach(b => items.push(b));
  // gastos e receitas avulsos (Pix, dinheiro, boleto, débito): já aconteceram, entram como pagos/recebidos
  const paidOf = e => e.paid ?? (e.date <= today()); // sem marca: pago se a data já chegou
  const inMonth = e => { const m = mkey(e.date); return m === k || (k === START && m < START); };
  const dayIn = e => mkey(e.date) === k ? +e.date.slice(8, 10) : 1;
  S.expenses.filter(e => e.method !== 'Cartão' && !String(e.id).startsWith('chk-') && inMonth(e))
    .forEach(e => items.push({ key: 'avl|' + e.id, t: 'out', name: e.where, value: e.value, day: dayIn(e), done: paidOf(e), cat: e.cat, avulso: 'delE', eid: e.id }));
  S.incomes.filter(e => !String(e.id).startsWith('chk-') && inMonth(e))
    .forEach(e => items.push({ key: 'avl|' + e.id, t: 'in', name: e.desc, value: e.value, day: dayIn(e), done: paidOf(e), avulso: 'delI', eid: e.id }));
  return items.sort((a, b) => a.day - b.day);
}
function contasSummary(k) {
  const it = monthItems(k), s = (t, d) => sum(it.filter(x => x.t === t && (d === undefined || x.done === d)).map(x => x.value));
  return { outAll: s('out'), outDone: s('out', true), inAll: s('in'), inDone: s('in', true) };
}
function toggleCheck(key) {
  const k = cm(), it = monthItems(k).find(x => x.key === key); if (!it) return;
  const c = S.checks[key] = S.checks[key] || {}; c.done = !c.done;
  if (it.avulso) { const e = (it.t === 'out' ? S.expenses : S.incomes).find(x => x.id === it.eid); if (e) e.paid = !it.done; delete S.checks[key]; return; }
  if (it.inv) return;
  const eid = 'chk-' + key, date = `${k}-${pad(Math.min(it.day, new Date(+k.slice(0, 4), +k.slice(5, 7), 0).getDate()))}`;
  del('expenses', eid); del('incomes', eid);
  if (c.done) {
    if (it.t === 'out') S.expenses.push({ id: eid, date, value: it.value, where: it.name, cat: it.cat || 'Contas e boletos', method: 'Conta', card: '', inst: 1 });
    else S.incomes.push({ id: eid, date, value: it.value, desc: it.name });
  }
}
function pageContas() {
  const k = cm(), items = monthItems(k), s = contasSummary(k);
  const row = x => x.avulso
    ? `<div class="row"><span><button class="mini ${x.done ? '' : 'alt'}" data-act="tg" data-id="${esc(x.key)}">${x.done ? '✅' : '⬜'}</button> ${esc(x.name)}<br><span class="sm">dia ${pad(x.day)} · ${x.t === 'in' ? (x.done ? 'recebido' : 'a receber') : (x.done ? 'pago' : 'a pagar')} (avulso)</span></span><span class="${x.t === 'in' ? 'ok' : 'bad'}"><b>${money(x.value)}</b> <button class="del" data-act="${x.avulso}" data-id="${esc(x.eid)}">✕</button></span></div>`
    : `<div class="row"><span><button class="mini ${x.done ? '' : 'alt'}" data-act="tg" data-id="${esc(x.key)}">${x.done ? '✅' : '⬜'}</button> ${esc(x.name)}<br><span class="sm">dia ${pad(x.day)} · ${x.t === 'in' ? (x.done ? 'recebido' : 'a receber') : (x.done ? 'pago' : 'a pagar')}</span></span><span class="${x.t === 'in' ? 'ok' : 'bad'}"><b>${money(x.value)}</b> <button class="del" data-act="editV" data-id="${esc(x.key)}">✏️</button></span></div>`;
  let h = `<div class="seg"><button data-act="cmPrev">◀</button><button class="on" style="flex:3">${monthName(k)}</button><button data-act="cmNext">▶</button></div>
  <div class="card"><h2>Previsão do mês</h2>
    <div class="row"><span>Vou receber</span><b class="ok">${money(s.inAll)}</b></div>
    <div class="row"><span>Preciso pagar</span><b class="bad">${money(s.outAll)}</b></div>
    <div class="row"><span><b>Saldo previsto</b></span><b class="${s.inAll - s.outAll < 0 ? 'bad' : 'ok'}">${money(s.inAll - s.outAll)}</b></div></div>
  <div class="card"><h2>Resultado até agora</h2>
    <div class="row"><span>Já recebi</span><b class="ok">${money(s.inDone)}</b></div>
    <div class="row"><span>Já paguei</span><b class="bad">${money(s.outDone)}</b></div>
    <div class="row"><span><b>Saldo real</b></span><b class="${s.inDone - s.outDone < 0 ? 'bad' : 'ok'}">${money(s.inDone - s.outDone)}</b></div>
    <div class="row"><span>Ainda falta pagar</span><b>${money(s.outAll - s.outDone)}</b></div>
    <div class="row"><span>Ainda falta receber</span><b>${money(s.inAll - s.inDone)}</b></div></div>
  <div class="card"><h2>A pagar</h2>${items.filter(x => x.t === 'out').map(row).join('') || '<p class="sm">Nenhuma conta neste mês.</p>'}</div>
  <div class="card"><h2>A receber</h2>${items.filter(x => x.t === 'in').map(row).join('') || '<p class="sm">Nenhuma receita prevista neste mês.</p>'}</div>
  <div class="card"><h2>Adicionar conta ou receita</h2><form data-form="fixed">
    <select name="type"><option value="out">Conta a pagar</option><option value="in">Receita (vou receber)</option></select>
    <input name="name" placeholder="Nome (escola, aluguel, salário...)" required>
    <input name="value" inputmode="decimal" placeholder="Valor (R$)" required>
    <label>Vencimento / dia que recebe</label><input name="due" type="date" required>
    <select name="freq"><option value="monthly">Repete todo mês</option><option value="once">Só neste mês</option></select>
    <select name="cat">${S.cats.map(c => `<option ${c === 'Contas e boletos' ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    <button>Adicionar</button></form>
    <p class="sm">Ao tocar no ⬜ a conta vira paga ✅ e entra nos seus gastos (ou receitas). Toque no ✏️ pra mudar o valor só daquele mês.</p></div>`;
  if (S.fixed.length) h += `<div class="card"><h2>Minhas contas fixas</h2>${S.fixed.map(f => `<div class="row"><span>${esc(f.name)} <span class="sm">${f.type === 'in' ? 'receita' : 'conta'} · ${f.rule ? (f.rule === 'last' ? 'último dia do mês' : 'penúltimo dia do mês') : 'dia ' + f.day} · ${f.only ? 'só ' + monthName(f.only) : 'todo mês'}</span></span><span>${money(f.value)} <button class="del" data-act="delX" data-id="${f.id}">✕</button></span></div>`).join('')}</div>`;
  return h;
}

/* ===== Planner semanal (lista da semana, sem dia) ===== */
const addDays = (d, n) => { const x = new Date(d + 'T00:00'); x.setDate(x.getDate() + n); return ymd(x); };
const wkStart = d => { const x = new Date(d + 'T00:00'); return addDays(d, -((x.getDay() + 6) % 7)); };
const weekOf = () => ui.wk || wkStart(today());
const weekTasks = w => S.tasks.filter(t => (t.week || wkStart(t.date || today())) === w);
function pagePlanner() {
  const wk = weekOf(), end = addDays(wk, 6), list = weekTasks(wk), done = list.filter(t => t.done).length, cur = wk === wkStart(today());
  const row = t => `<div class="row"><span><button class="mini ${t.done ? '' : 'alt'}" data-act="ptg" data-id="${t.id}">${t.done ? '✅' : '⬜'}</button> <span style="${t.done ? 'text-decoration:line-through;opacity:.55' : ''}">${esc(t.title)}</span></span><span>${t.done ? '' : `<button class="mini alt" title="Levar para a próxima semana" data-act="pnext" data-id="${t.id}">➡</button> `}<button class="del" data-act="delTask" data-id="${t.id}">✕</button></span></div>`;
  return `<div class="seg"><button data-act="wkPrev">◀</button><button class="on" style="flex:3" data-act="wkNow">${brDate(wk).slice(0, 5)} a ${brDate(end).slice(0, 5)}${cur ? ' (esta semana)' : ''}</button><button data-act="wkNext">▶</button></div>
  <div class="card"><h2>Minha lista da semana</h2><div class="bar"><i style="width:${list.length ? Math.round(done / list.length * 100) : 0}%"></i></div><div class="sm">${done} de ${list.length} concluída(s)${list.length && done === list.length ? ' 🎉' : ''}</div></div>
  <div class="card"><form data-form="task"><input name="title" placeholder="➕ O que quero fazer nesta semana?" required><button>Adicionar</button></form></div>
  <div class="card">${list.filter(t => !t.done).map(row).join('') + list.filter(t => t.done).map(row).join('') || '<p class="sm">Nada na lista ainda.</p>'}</div>
  <p class="sm">➡ leva a tarefa para a próxima semana.</p>`;
}
/* ===== Guia do testador ===== */
const MISSOES = [
  ['m1', '💳', 'Cadastre um cartão (ou pule se não usa)', '#config'],
  ['m2', '💸', 'Lance um gasto. Experimente parcelar!', '#gastos'],
  ['m3', '💰', 'Lance uma receita (salário, extra...)', '#gastos'],
  ['m4', '🧾', 'Cadastre uma conta fixa e marque como paga ✅', '#contas'],
  ['m5', '📊', 'Abra os Gráficos e toque numa categoria', '#graficos'],
  ['m6', '🛍️', 'Ponha algo na Lista de desejos e responda às perguntas', '#desejos'],
  ['m7', '💪', 'Registre um treino ou uma refeição', '#saude'],
  ['m8', '📔', 'Escreva no Diário e na Gratidão de hoje', '#diario'],
  ['m9', '📅', 'Monte sua lista da semana no Planner', '#planner'],
  ['m10', '📚', 'Cadastre o livro que você está lendo', '#livros'],
  ['m11', '🙈', 'Esconda os valores no botão 👁 do topo', '#home']
];
const IDEA_TYPES = ['💡 Ideia', '😍 Amei', '😕 Fiquei confuso(a)', '🐞 Deu problema', '🙏 Faltou isso'];
function ideasText() {
  const n = MISSOES.filter(m => S.guide[m[0]]).length;
  return `Minhas ideias sobre o Minha Vida (missões feitas: ${n} de ${MISSOES.length})\n\n` + (S.ideas.map(i => `${i.type}: ${i.text}`).join('\n\n') || '(ainda sem ideias)');
}
function pageGuia() {
  if (!S.guideSeen) { S.guideSeen = true; save(); }
  const done = MISSOES.filter(m => S.guide[m[0]]).length;
  return `<div class="card"><h2>🎉 Você foi escolhido(a)!</h2>
    <p>Entre muitas pessoas, você é uma das poucas convidadas para testar o <b>Minha Vida</b> antes de ele chegar a todo mundo.</p>
    <p>Sua missão é simples: <b>usar, bagunçar, estranhar</b> e me contar o que achou. Suas ideias vão decidir o que este app vai ser. Não existe resposta errada! 💚</p></div>
  <div class="card"><h2>🧰 Antes de começar</h2>
    <div class="row"><span>📲 <b>Deixe o app no celular:</b> no navegador, abra o menu e toque em "Adicionar à tela inicial".</span></div>
    <div class="row"><span>🔒 <b>Seus dados são só seus:</b> ficam guardados neste aparelho. Ninguém vê o que você escreve.</span></div>
    <div class="row"><span>💾 <b>Faça um backup de vez em quando:</b> em ⚙️ Configurações. Se trocar de celular ou limpar o navegador, sem backup tudo se perde.</span></div>
    <div class="row"><span>🧪 <b>Pode testar à vontade</b> com valores inventados.</span></div></div>
  <div class="card"><h2>🏆 Suas missões</h2><div class="bar"><i style="width:${Math.round(done / MISSOES.length * 100)}%"></i></div>
    <div class="sm">${done} de ${MISSOES.length} concluídas${done === MISSOES.length ? ' 🎉 Você completou tudo, obrigado!' : ''}</div>
    ${MISSOES.map(m => `<div class="row"><span><button class="mini ${S.guide[m[0]] ? '' : 'alt'}" data-act="gdone" data-id="${m[0]}">${S.guide[m[0]] ? '✅' : '⬜'}</button> ${m[1]} ${m[2]}</span><a href="${m[3]}">ir ▸</a></div>`).join('')}</div>
  <div class="card"><h2>🤔 Pense enquanto usa</h2>
    <div class="row"><span>Eu usaria isso todo dia? Por quê (ou por que não)?</span></div>
    <div class="row"><span>Qual parte foi mais fácil? Qual me deixou perdido(a)?</span></div>
    <div class="row"><span>O que eu tentei fazer e não achei?</span></div>
    <div class="row"><span>Eu pagaria por isso? Quanto seria justo por mês?</span></div>
    <div class="row"><span>As letras, as cores e os botões estão confortáveis?</span></div></div>
  <div class="card"><h2>💡 Meu caderno de ideias</h2>
    <p class="sm">Anote aqui na hora, antes de esquecer. Depois é só enviar tudo de uma vez.</p>
    <form data-form="idea"><select name="type">${IDEA_TYPES.map(x => `<option>${x}</option>`).join('')}</select><textarea name="text" placeholder="Escreva sua ideia, elogio ou problema..." required></textarea><button>Guardar no caderno</button></form>
    ${S.ideas.map(i => `<div class="row" style="align-items:flex-start"><span>${esc(i.type)}<br>${esc(i.text)}<br><span class="sm">${brDate(i.date)}</span></span><button class="del" data-act="delIdea" data-id="${i.id}">✕</button></div>`).join('')}
    <button class="alt" data-act="shareIdeas" style="margin-top:10px">📤 Enviar minhas ideias</button>
    <p class="sm">O botão abre o compartilhamento do celular: escolha o WhatsApp (ou outro app) e mande para quem te convidou. 💌</p></div>`;
}
/* ===== Livros e filmes ===== */
const stars = n => n ? '⭐'.repeat(n) : '';
function bookCard(b) {
  const pct = b.pages ? Math.min(100, Math.round((b.page || 0) / b.pages * 100)) : 0, qs = b.quotes || [];
  return `<div class="card"><h2>${esc(b.title)}</h2><div class="sm">${esc(b.author || '')} ${stars(b.rating)}</div>
  ${b.status === 'lendo' ? `<div class="bar"><i style="width:${pct}%"></i></div><div class="sm">página ${b.page || 0}${b.pages ? ' de ' + b.pages + ' (' + pct + '%)' : ''}</div>
    <form data-form="bookpage" data-id="${b.id}"><div class="grid"><input name="page" type="number" min="0" placeholder="Parei na página"><button class="alt">Atualizar</button></div></form>` : ''}
  <details ${b.status === 'lendo' ? 'open' : ''}><summary>✍️ Trechos importantes (${qs.length})</summary>
    ${qs.map(q => `<div class="row" style="align-items:flex-start"><span>“${esc(q.text)}”<br><span class="sm">${q.page ? 'pág. ' + esc(q.page) + ' · ' : ''}${brDate(q.date)}</span></span><button class="del" data-act="delQ" data-id="${b.id}" data-q="${q.id}">✕</button></div>`).join('')}
    <form data-form="quote" data-id="${b.id}"><textarea name="text" placeholder="Escreva aqui o trecho que você gostou..." required></textarea><input name="page" type="number" placeholder="Página (opcional)"><button>Salvar trecho</button></form></details>
  <div class="grid" style="margin-top:8px">${b.status === 'lendo' ? `<button class="alt" data-act="bstat" data-id="${b.id}" data-s="lido">Terminei ✅</button>` : b.status === 'lido' ? `<button class="alt" data-act="bstat" data-id="${b.id}" data-s="lendo">Reler</button>` : `<button class="alt" data-act="bstat" data-id="${b.id}" data-s="lendo">Começar a ler</button>`}<button class="alt" data-act="delBook" data-id="${b.id}">Excluir</button></div></div>`;
}
function pageLivros() {
  const tab = ui.lib || 'livros';
  let h = `<div class="seg"><button class="${tab === 'livros' ? 'on' : ''}" data-act="ltab" data-t="livros">📚 Livros</button><button class="${tab === 'filmes' ? 'on' : ''}" data-act="ltab" data-t="filmes">🎬 Filmes</button></div>`;
  if (tab === 'livros') {
    h += `<div class="card"><details><summary>➕ Adicionar livro</summary><form data-form="book"><input name="title" placeholder="Título do livro" required><input name="author" placeholder="Autor(a)">
      <select name="status"><option value="lendo">Estou lendo agora</option><option value="quero">Quero ler</option><option value="lido">Já li</option></select>
      <div class="grid"><input name="pages" type="number" placeholder="Total de páginas"><input name="page" type="number" placeholder="Página atual"></div><button>Adicionar</button></form></details></div>`;
    const sec = (t, s) => { const l = S.books.filter(b => b.status === s); return l.length ? `<h3 style="margin:14px 4px 6px">${t}</h3>` + l.map(bookCard).join('') : ''; };
    h += sec('📖 Lendo agora', 'lendo') + sec('📌 Quero ler', 'quero') + sec('✅ Já li', 'lido');
    if (!S.books.length) h += '<p class="sm">Nenhum livro ainda. Toque em "Adicionar livro".</p>';
  } else {
    h += `<div class="card"><details><summary>➕ Adicionar filme</summary><form data-form="movie"><input name="title" placeholder="Título do filme ou série" required>
      <select name="status"><option value="quero">Quero assistir</option><option value="assistido">Já assisti</option></select>
      <select name="rating"><option value="0">Sem nota</option><option value="5">⭐⭐⭐⭐⭐</option><option value="4">⭐⭐⭐⭐</option><option value="3">⭐⭐⭐</option><option value="2">⭐⭐</option><option value="1">⭐</option></select>
      <input name="note" placeholder="O que achou? (opcional)"><button>Adicionar</button></form></details></div>`;
    const row = m => `<div class="row"><span>${esc(m.title)} ${stars(m.rating)}<br><span class="sm">${esc(m.note || '')}${m.date ? ' · ' + brDate(m.date) : ''}</span></span><span>${m.status === 'quero' ? `<button class="mini alt" data-act="mstat" data-id="${m.id}">Assisti</button> ` : ''}<button class="del" data-act="delMovie" data-id="${m.id}">✕</button></span></div>`;
    const sec = (t, s) => { const l = S.movies.filter(m => m.status === s); return l.length ? `<div class="card"><h2>${t}</h2>${l.map(row).join('')}</div>` : ''; };
    h += sec('🍿 Quero assistir', 'quero') + sec('✅ Já assisti', 'assistido');
    if (!S.movies.length) h += '<p class="sm">Nenhum filme ainda.</p>';
  }
  return h;
}

function pageMais() {
  return `<div class="menu"><a href="#guia"><b>🎒</b>Guia do testador</a><a href="#planner"><b>📅</b>Planner da semana</a><a href="#contas"><b>🧾</b>Contas do mês</a><a href="#livros"><b>📚</b>Livros e filmes</a><a href="#graficos"><b>📊</b>Gráficos</a><a href="#poupanca"><b>🐷</b>Poupança</a><a href="#viagens"><b>✈️</b>Viagens</a><a href="#aniversarios"><b>🎂</b>Aniversários</a><a href="#config"><b>⚙️</b>Configurações</a></div>`;
}
function pageConfig() {
  let h = `<div class="card"><h2>Meus cartões</h2>${S.cards.map(c => `<div class="row"><span>${esc(c.name)} <span class="sm">fecha ${c.close} · vence ${c.due}</span></span><button class="del" data-act="delC" data-id="${c.id}">✕</button></div>`).join('')}
    <form data-form="card"><input name="name" placeholder="Nome do cartão" required><div class="grid"><div><label>Fecha em</label><input name="close" type="date" required></div><div><label>Vence em</label><input name="due" type="date" required></div></div><div class="sm">Escolha uma data qualquer com o dia certo (ex.: dia 9 de qualquer mês). O app usa só o dia, todo mês.</div><button class="alt">Adicionar cartão</button></form></div>
    <div class="card"><h2>Metas</h2><form data-form="goals"><label>Quanto quero guardar por mês (R$)</label><input name="save" inputmode="decimal" value="${S.saveGoal || ''}"><label>Orçamento de presentes no ano (R$)</label><input name="gift" inputmode="decimal" value="${S.giftBudgetYear || ''}"><button class="alt">Salvar</button></form></div>
    <div class="card"><h2>Categorias</h2>${S.cats.map(c => `<span class="tag">${esc(c)}</span> `).join('')}<form data-form="cat"><input name="name" placeholder="Nova categoria"><button class="alt">Adicionar</button></form></div>
    <div class="card"><h2>Lembretes</h2><button class="alt" data-act="notif">Ativar notificações do celular</button><p class="sm">O app também avisa dentro dele (faixa amarela no Início).</p></div>
    ${lockCard()}
    <div class="card"><h2>Backup</h2><div class="grid"><button data-act="export">Baixar backup</button><button class="alt" data-act="import">Restaurar backup</button></div><p class="sm">Seus dados ficam só neste aparelho. Baixe um backup de vez em quando.</p></div>`;
  return h;
}

/* ===== Roteador ===== */
const PAGES = { guia: pageGuia, planner: pagePlanner, livros: pageLivros, cartoes: pageCartoes, fatura: pageFatura, contas: pageContas, home: pageHome, gastos: pageGastos, graficos: pageGraficos, poupanca: pagePoupanca, desejos: pageDesejos, viagens: pageViagens, aniversarios: pageAniversarios, saude: pageSaude, diario: pageDiario, mais: pageMais, config: pageConfig };
function render() {
  const raw = (location.hash || '#home').slice(1), parts = raw.split('/'), p = parts[0]; ui.arg = decodeURIComponent(parts.slice(1).join('/')); ui.page = PAGES[p] ? p : 'home';
  if (ui.page !== 'diario') ui.dday = null;
  $('#title').textContent = TITLES[ui.page];
  $('#app').innerHTML = PAGES[ui.page]();
  const sub = { guia: 'mais', planner: 'mais', livros: 'mais', cartoes: 'home', fatura: 'home', contas: 'mais', graficos: 'mais', poupanca: 'mais', viagens: 'mais', aniversarios: 'mais', config: 'mais' }[ui.page] || ui.page;
  $('#nav').innerHTML = NAV.map(n => `<a href="#${n[0]}" class="${n[0] === sub ? 'on' : ''}"><b>${n[1]}</b>${n[2]}</a>`).join('');
  $('#eye').textContent = S.hide ? '🙈' : '👁'; $('#eye').title = S.hide ? 'Mostrar valores' : 'Ocultar valores';
  $('#lockbtn').style.display = lockOn() ? '' : 'none';
  const m = $('#method'); if (m) { const f = () => { $('#cardbox').style.display = m.value === 'Cartão' ? '' : 'none'; $('#paid').style.display = m.value === 'Cartão' ? 'none' : ''; }; m.onchange = f; f(); const dt = document.querySelector('[data-form="expense"] [name=date]'); if (dt) dt.onchange = () => { $('#paid').value = dt.value > today() ? '0' : '1'; }; }
}
window.addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

/* ===== Formulários ===== */
const FORMS = {
  expense: f => S.expenses.push({ id: uid(), date: f.date || today(), value: num(f.value), where: f.where, cat: f.cat, method: f.method, paid: f.method === 'Cartão' ? true : f.paid !== '0', card: f.method === 'Cartão' ? f.card : '', inst: Math.max(1, parseInt(f.inst) || 1) }),
  income: f => S.incomes.push({ id: uid(), date: f.date || today(), value: num(f.value), desc: f.desc }),
  saved: f => S.saved.push({ id: uid(), date: today(), value: num(f.value), trip: f.trip }),
  wish: f => S.wishes.push({ id: uid(), name: f.name, price: num(f.price), link: f.link, created: today(), days: +f.days, status: 'esperando', answers: {} }),
  trip: f => S.trips.push({ id: uid(), name: f.name, date: f.date, people: +f.people || 1, cost: num(f.cost) }),
  tripcost: (f, id) => { S.trips.find(t => t.id === id).cost = num(f.cost); },
  bday: f => S.bdays.push({ id: uid(), name: f.name, date: f.date, imp: +f.imp }),
  bgift: (f, id) => { S.bdays.find(b => b.id === id).spent = num(f.spent); },
  workout: f => S.workouts.push({ id: uid(), date: f.date || today(), type: f.type, name: f.name, min: +f.min, load: f.load }),
  meal: f => { const kc = allFoods()[f.food] || 0, q = parseFloat(f.qty) || 1; S.meals.push({ id: uid(), date: f.date || today(), meal: f.meal, food: f.food, qty: q, kcal: kc * q }); },
  food: f => S.customFoods.push({ name: f.name, kcal: +f.kcal }),
  profile: f => { S.profile = Object.assign(S.profile, { sex: f.sex, birth: f.birth, height: +f.height, goalKg: num(f.goalKg), goalDate: f.goalDate }); },
  weight: f => { S.weights.push({ id: uid(), date: f.date || today(), kg: num(f.kg), fat: num(f.fat) || '', note: f.note }); S.weights.sort((a, b) => a.date.localeCompare(b.date)); },
  task: f => {
    S.tasks.push({ id: uid(), title: f.title, week: weekOf(), done: false });
  },
  idea: f => S.ideas.unshift({ id: uid(), type: f.type, text: f.text, date: today() }),
  book: f => S.books.push({ id: uid(), title: f.title, author: f.author, pages: +f.pages || 0, page: +f.page || 0, status: f.status, rating: 0, quotes: [], started: f.status === 'lendo' ? today() : '' }),
  bookpage: (f, id) => { const b = S.books.find(x => x.id === id); b.page = +f.page || 0; },
  quote: (f, id) => { const b = S.books.find(x => x.id === id); (b.quotes = b.quotes || []).unshift({ id: uid(), text: f.text, page: f.page, date: today() }); },
  movie: f => S.movies.push({ id: uid(), title: f.title, status: f.status, rating: +f.rating || 0, note: f.note, date: f.status === 'assistido' ? today() : '' }),
  fixed: f => S.fixed.push({ id: uid(), type: f.type, name: f.name, value: num(f.value), day: new Date(f.due + 'T00:00').getDate(), cat: f.cat, from: mkey(f.due), only: f.freq === 'once' ? mkey(f.due) : '' }),
  fatura: f => S.manualInv.push({ id: uid(), card: f.card, value: num(f.value), due: f.due }),
  card: f => S.cards.push({ id: uid(), name: f.name, close: new Date(f.close + 'T00:00').getDate(), due: new Date(f.due + 'T00:00').getDate() }),
  goals: f => { S.saveGoal = num(f.save); S.giftBudgetYear = num(f.gift); },
  cat: f => { if (f.name) S.cats.push(f.name); }
};
document.addEventListener('submit', e => {
  const form = e.target.closest('[data-form]'); if (!form) return;
  e.preventDefault();
  FORMS[form.dataset.form](Object.fromEntries(new FormData(form)), form.dataset.id);
  save(); render();
});

/* ===== Ações ===== */
const del = (arr, id) => { const i = S[arr].findIndex(x => x.id === id); if (i >= 0) S[arr].splice(i, 1); };
const copy = t => { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => alert('Pedido copiado! Cole no Claude Code.'), () => prompt('Copie este pedido:', t)); };
const ACTS = {
  saveNow: () => { save(); stamp(); return true; },
  wkPrev: () => { ui.wk = addDays(weekOf(), -7); }, wkNext: () => { ui.wk = addDays(weekOf(), 7); }, wkNow: () => { ui.wk = null; },
  ptg: id => { const t = S.tasks.find(x => x.id === id); t.done = !t.done; },
  pnext: id => { const t = S.tasks.find(x => x.id === id); t.week = addDays(t.week || wkStart(today()), 7); },
  delTask: id => del('tasks', id),
  gdone: id => { S.guide[id] = !S.guide[id]; },
  delIdea: id => del('ideas', id),
  shareIdeas: () => { const x = ideasText(); if (navigator.share) navigator.share({ title: 'Minhas ideias', text: x }).catch(() => {}); else if (navigator.clipboard) navigator.clipboard.writeText(x).then(() => alert('Copiado! Cole numa mensagem e envie.')); else prompt('Copie e envie:', x); return true; },
  ltab: (id, el) => { ui.lib = el.dataset.t; },
  delBook: id => del('books', id), delMovie: id => del('movies', id),
  delQ: (id, el) => { const b = S.books.find(x => x.id === id); b.quotes = (b.quotes || []).filter(q => q.id !== el.dataset.q); },
  bstat: (id, el) => { const b = S.books.find(x => x.id === id); b.status = el.dataset.s; if (b.status === 'lido') { const n = parseInt(prompt('Que nota você dá pra este livro (1 a 5)?', '5')); if (n >= 1 && n <= 5) b.rating = n; b.finished = today(); if (b.pages) b.page = b.pages; } if (b.status === 'lendo' && !b.started) b.started = today(); },
  mstat: (id, el) => { const m = S.movies.find(x => x.id === id); m.status = 'assistido'; m.date = today(); const n = parseInt(prompt('Que nota você dá pra este filme (1 a 5)?', '5')); if (n >= 1 && n <= 5) m.rating = n; },
  delX: id => del('fixed', id),
  gcat: id => { ui.gc = ui.gc === id ? null : id; },
  gmode: (id, el) => { ui.gm = el.dataset.m; },
  cmPrev: () => { shiftMonth(-1); }, cmNext: () => { shiftMonth(1); },
  tg: id => toggleCheck(id),
  editV: id => { const it = monthItems(cm()).find(x => x.key === id); const v = prompt('Valor deste mês (R$):', String(it.value).replace('.', ',')); if (v === null) return true; const c = S.checks[id] = S.checks[id] || {}; c.value = num(v); const e = S.expenses.find(x => x.id === 'chk-' + id) || S.incomes.find(x => x.id === 'chk-' + id); if (e) e.value = c.value; },
  delF: id => del('manualInv', id), delE: id => del('expenses', id), delI: id => del('incomes', id), delS: id => del('saved', id), delW: id => del('workouts', id), delM: id => del('meals', id), delK: id => del('weights', id), delB: id => del('bdays', id), delC: id => del('cards', id), delT: id => del('trips', id),
  wBuy: id => { S.wishes.find(w => w.id === id).status = 'comprei'; },
  wDrop: id => { S.wishes.find(w => w.id === id).status = 'desisti'; },
  htab: (id, el) => { ui.health = el.dataset.t; },
  openDay: (id, el) => { ui.dday = el.dataset.d; scrollTo(0, 0); },
  toToday: () => { ui.dday = null; scrollTo(0, 0); },
  mood: (id, el) => { const t = ui.dday || today(); S.diary[t] = S.diary[t] || {}; S.diary[t].mood = +el.dataset.i; },
  copyW: id => { const w = S.wishes.find(x => x.id === id); copy(copyReq('os melhores preços e o melhor custo-benefício de', w.name, w.price ? `(vi por ${money(w.price)})` : '')); return true; },
  copyT: id => { const t = S.trips.find(x => x.id === id); copy(copyReq('passagens, hospedagem e/ou cruzeiro para', t.name, `em ${brDate(t.date)} para ${t.people} pessoa(s), saindo de onde moro`)); return true; },
  shop: id => { const w = S.wishes.find(x => x.id === id); window.open('https://www.google.com/search?tbm=shop&q=' + encodeURIComponent(w.name), '_blank'); return true; },
  notif: () => { if (!('Notification' in window)) return alert('Este navegador não suporta notificações.'); Notification.requestPermission().then(p => alert(p === 'granted' ? 'Notificações ativadas.' : 'Notificações não permitidas.')); return true; },
  export: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(Object.assign({}, S, { lock: DEF.lock }))], { type: 'application/json' })); a.download = 'backup-minha-vida-' + today() + '.json'; a.click(); return true; },
  import: () => { $('#fileBackup').click(); return true; },
  impPesq: () => { $('#filePesq').click(); return true; },
  impAval: () => { $('#fileAval').click(); return true; }
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || !ACTS[el.dataset.act] || ['TEXTAREA', 'INPUT'].includes(el.tagName)) return;
  if (el.dataset.act.startsWith('del') && !confirm('Excluir este item?')) return;
  const skip = ACTS[el.dataset.act](el.dataset.id, el);
  if (!skip) { save(); render(); }
});
document.addEventListener('input', e => {
  const el = e.target, a = el.dataset.act; if (!a) return;
  if (a === 'pickDay') { if (el.value && el.value <= today()) { ui.dday = el.value === today() ? null : el.value; render(); } return; }
  const t = ui.dday || today();
  if (a === 'diary') { S.diary[t] = S.diary[t] || {}; S.diary[t].text = el.value; }
  else if (a === 'grat') { S.grat[t] = S.grat[t] || ['', '', '']; S.grat[t][+el.dataset.i] = el.value; }
  else if (a === 'ans') { const w = S.wishes.find(x => x.id === el.dataset.id); w.answers = w.answers || {}; w.answers[el.dataset.i] = el.value; }
  else if (a === 'idea') S.bdays.find(b => b.id === el.dataset.id).idea = el.value;
  save(); stamp();
});
function stamp() { const t = '✓ Salvo às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); document.querySelectorAll('.savedmsg').forEach(m => m.textContent = t); }
$('#fileBackup').onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { try { const lk = S.lock; S = Object.assign(JSON.parse(JSON.stringify(DEF)), JSON.parse(t)); S.lock = lk; save(); render(); alert('Backup restaurado.'); } catch (x) { alert('Arquivo inválido.'); } }); };
$('#filePesq').onchange = e => {
  const f = e.target.files[0]; if (!f) return;
  f.text().then(t => { try { const j = JSON.parse(t), arr = j.researches || j.pesquisas || [].concat(j); arr.forEach(r => { S.research = S.research.filter(x => !(x.for === r.for && x.date === r.date)); S.research.push(r); }); save(); render(); alert(arr.length + ' pesquisa(s) importada(s).'); } catch (x) { alert('Arquivo inválido.'); } });
};

$('#fileAval').onchange = e => {
  const f = e.target.files[0]; if (!f) return;
  f.text().then(t => {
    try {
      const j = JSON.parse(t); let n = 0;
      if (j.profile) S.profile = Object.assign(S.profile, j.profile);
      (j.avaliacoes || []).forEach(a => {
        S.weights = S.weights.filter(w => w.date !== a.date);
        S.weights.push({ id: uid(), date: a.date, kg: num(a.kg), fat: a.fat || '', lean: a.lean || '', note: a.note || '', m: a.medidas });
        n++;
      });
      S.weights.sort((a, b) => a.date.localeCompare(b.date));
      save(); render(); alert(n + ' avaliação(ões) importada(s).');
    } catch (x) { alert('Arquivo inválido.'); }
  });
};

/* ===== Importação automática (arquivos publicados junto com o app) ===== */
function autoImport() {
  const get = f => fetch(f + '?v=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
  S.imported = S.imported || [];
  let changed = false;
  Promise.all([get('avaliacoes.json'), get('pesquisas.json'), get('faturas.json'), get('fixos.json')]).then(([av, pq, ft, fx]) => {
    if (fx) {
      (fx.fixed || []).forEach(f => { const id = 'fixo-' + f.id; if (S.imported.includes(id)) return; S.imported.push(id); S.fixed.push(f); changed = true; });
      (fx.updates || []).forEach((u, i) => { const id = 'fixo-upd-' + (u.n || i); if (S.imported.includes(id)) return; S.imported.push(id); if (u.del) S.fixed = S.fixed.filter(y => y.id !== u.id); else { const x = S.fixed.find(y => y.id === u.id); if (x) Object.assign(x, u.set); } changed = true; });
    }
    if (ft) {
      (ft.cats || []).forEach(c => { if (!S.cats.includes(c)) { S.cats.push(c); changed = true; } });
      S.cardAlias = S.cardAlias || {};
      const cid = id => S.cardAlias[id] || id;
      (ft.cards || []).forEach(c => {
        const id = 'card-' + c.id;
        const ex = S.cards.find(x => x.id !== c.id && x.name.trim().toLowerCase() === c.name.trim().toLowerCase());
        if (ex) { S.cardAlias[c.id] = ex.id; if (!S.imported.includes(id)) { ex.close = c.close; ex.due = c.due; S.imported.push(id); changed = true; } return; }
        if (S.imported.includes(id)) return; S.imported.push(id); S.cards.push({ id: c.id, name: c.name, close: c.close, due: c.due }); changed = true;
      });
      (ft.expenses || []).forEach(e => { const id = 'exp-' + e.id; if (S.imported.includes(id)) return; S.imported.push(id); S.expenses.push(Object.assign({ method: 'Cartão' }, e, { card: cid(e.card) })); changed = true; });
      (ft.updates || []).forEach(u => { const e = S.expenses.find(x => x.id === u.id); if (e && Object.keys(u).some(k => e[k] !== u[k])) { Object.assign(e, u); changed = true; } });
      (ft.faturas || []).forEach(f => { const id = 'fatura-' + f.id; if (S.imported.includes(id)) return; S.imported.push(id); S.manualInv.push({ id: f.id, card: cid(f.card), value: f.value, due: f.due }); changed = true; });
    }
    if (av) {
      if (av.profile && !S.profile.birth) { S.profile = Object.assign(S.profile, av.profile); changed = true; }
      (av.avaliacoes || []).forEach(a => {
        const id = 'aval-' + a.date; if (S.imported.includes(id)) return;
        S.imported.push(id); S.weights = S.weights.filter(w => w.date !== a.date);
        S.weights.push({ id: uid(), date: a.date, kg: num(a.kg), fat: a.fat || '', lean: a.lean || '', note: a.note || '', m: a.medidas }); changed = true;
      });
      S.weights.sort((a, b) => a.date.localeCompare(b.date));
    }
    if (pq) [].concat(pq.researches || pq.pesquisas || pq).forEach(r => {
      const id = 'pesq-' + r.for + '-' + r.date; if (S.imported.includes(id)) return;
      S.imported.push(id); S.research.push(r); changed = true;
    });
    if (changed) { save(); render(); }
  });
}
autoImport();

/* ===== Proteção: senha e digital ===== */
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const hexs = buf => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async (pin, salt) => hexs(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin)));
const lockOn = () => !!(S.lock && S.lock.pin);
let bioOK = false, wrong = 0, blockedUntil = 0, hiddenAt = 0;
if (window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().then(v => { bioOK = v; if (ui.page === 'config') render(); }).catch(() => {});

function lockCard() {
  const lk = lockOn();
  return `<div class="card"><h2>🔒 Proteção do app</h2>
    ${lk ? `<p class="ok">Senha ativada${S.lock.cred ? ' · digital ativada' : ''}</p>` : '<p class="sm">Sem proteção: qualquer pessoa que abrir o app vê tudo.</p>'}
    <form data-form="lockpin">${lk ? '<input name="cur" type="password" inputmode="numeric" placeholder="Senha atual" required>' : ''}
      <input name="pin" type="password" inputmode="numeric" maxlength="8" placeholder="${lk ? 'Nova senha' : 'Criar senha'} (4 a 8 números)" required>
      <input name="pin2" type="password" inputmode="numeric" maxlength="8" placeholder="Repita a senha" required>
      <button class="alt">${lk ? 'Trocar senha' : 'Ativar senha'}</button></form>
    ${lk && bioOK && !S.lock.cred ? '<button data-act="bioOn">👆 Ativar digital</button>' : ''}
    ${lk && !bioOK && !S.lock.cred ? '<p class="sm">A digital não está disponível neste navegador. A senha funciona normalmente.</p>' : ''}
    ${S.lock.cred ? '<button class="alt" data-act="bioOff">Desativar digital</button>' : ''}
    ${lk ? `<details><summary>Desativar proteção</summary><form data-form="lockoff"><input name="cur" type="password" inputmode="numeric" placeholder="Senha atual" required><button class="alt">Desativar</button></form></details>` : ''}
    <p class="sm">É uma trava de privacidade neste celular, para quem abrir o app. Esqueceu a senha? Só limpando os dados do app, por isso faça o backup antes. Para mostrar o app a alguém sem trava, use o 👁 no topo (oculta os valores).</p></div>`;
}
function showLock() {
  let el = document.getElementById('lock');
  if (!el) { el = document.createElement('div'); el.id = 'lock'; document.body.appendChild(el); }
  el.innerHTML = `<div class="lockbox"><div style="font-size:52px">🔒</div><h2>Minha Vida</h2><div id="lockmsg">Digite sua senha</div>
    <input id="lockpin" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="Senha"><button id="lockgo">Entrar</button>
    ${S.lock.cred ? '<button class="alt" id="lockbio">👆 Entrar com a digital</button>' : ''}</div>`;
  document.body.style.overflow = 'hidden';
  $('#lockgo').onclick = tryPin;
  $('#lockpin').onkeydown = e => { if (e.key === 'Enter') tryPin(); };
  if (S.lock.cred) { $('#lockbio').onclick = tryBio; setTimeout(tryBio, 400); }
}
function unlock() { const el = document.getElementById('lock'); if (el) el.remove(); document.body.style.overflow = ''; wrong = 0; }
async function tryPin() {
  const msg = $('#lockmsg'), pin = $('#lockpin').value;
  if (Date.now() < blockedUntil) { msg.textContent = 'Muitas tentativas. Espere um pouco e tente de novo.'; return; }
  if (await sha(pin, S.lock.salt) === S.lock.pin) return unlock();
  wrong++; $('#lockpin').value = '';
  if (wrong >= 5) { blockedUntil = Date.now() + 30000; wrong = 0; msg.textContent = 'Senha incorreta 5 vezes. Espere 30 segundos.'; } else msg.textContent = 'Senha incorreta. Tente de novo.';
}
async function tryBio() {
  try {
    await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: unb64(S.lock.cred), transports: ['internal'] }], userVerification: 'required', timeout: 60000 } });
    unlock();
  } catch (e) { const m = $('#lockmsg'); if (m) m.textContent = 'Use a senha, ou toque em "Entrar com a digital".'; }
}
async function enableBio() {
  try {
    const c = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'Minha Vida' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'minha-vida', displayName: 'Minha Vida' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60000, attestation: 'none' } });
    S.lock.cred = b64(c.rawId); save(); render(); alert('Digital ativada. Na próxima vez que abrir o app, ele pede a digital.');
  } catch (e) { alert('Não consegui ativar a digital neste celular. A senha continua funcionando.'); }
}
FORMS.lockpin = f => { (async () => {
  if (!/^\d{4,8}$/.test(f.pin)) return alert('A senha deve ter de 4 a 8 números.');
  if (f.pin !== f.pin2) return alert('As duas senhas não são iguais.');
  if (lockOn() && await sha(f.cur || '', S.lock.salt) !== S.lock.pin) return alert('Senha atual incorreta.');
  S.lock.salt = b64(crypto.getRandomValues(new Uint8Array(12))); S.lock.pin = await sha(f.pin, S.lock.salt);
  save(); render(); alert('Senha salva. Ela será pedida quando você abrir o app.');
})(); };
FORMS.lockoff = f => { (async () => {
  if (await sha(f.cur || '', S.lock.salt) !== S.lock.pin) return alert('Senha incorreta.');
  S.lock = { cred: '', pin: '', salt: '' }; save(); render(); alert('Proteção desativada.');
})(); };
ACTS.bioOn = () => { enableBio(); return true; };
ACTS.bioOff = () => { S.lock.cred = ''; };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (lockOn() && hiddenAt && Date.now() - hiddenAt > 60000 && !document.getElementById('lock')) showLock();
});
$('#eye').onclick = () => { S.hide = !S.hide; save(); render(); };
$('#lockbtn').onclick = () => { if (lockOn()) showLock(); };

/* ===== Prévia das parcelas ===== */
function parcPrev() {
  const f = document.querySelector('form[data-form=expense]'), box = document.getElementById('parcPrev'); if (!f || !box) return;
  const E = f.elements, v = num(E.value.value), n = Math.max(1, parseInt(E.inst.value) || 1), c = S.cards.find(x => x.id === E.card.value);
  if (E.method.value !== 'Cartão' || !c || !v) { box.textContent = ''; return; }
  const first = invIdx(c, E.date.value || today(), 0);
  box.textContent = n > 1 ? `${n}x de ${money(v / n)} · a 1ª parcela cai na fatura que ${invLabel(c, first).split(', ')[1]}, a última ${n - 1} mês(es) depois.` : `À vista na fatura que ${invLabel(c, first).split(', ')[1]}.`;
}
document.addEventListener('input', e => { if (e.target.closest && e.target.closest('form[data-form=expense]')) parcPrev(); });
document.addEventListener('change', e => { if (e.target.closest && e.target.closest('form[data-form=expense]')) parcPrev(); });

/* ===== Início ===== */
if (lockOn()) showLock();
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
if ('Notification' in window && Notification.permission === 'granted' && S.remindedOn !== today()) {
  const hint = !(S.grat[today()] || []).some(Boolean) ? 'Hora de escrever sua gratidão de hoje 🌱' : '';
  const b = upcomingBdays(7)[0];
  if (hint || b) { new Notification('Minha Vida', { body: hint || `Aniversário de ${b.name} em ${b.days} dia(s)` }); S.remindedOn = today(); save(); }
}
