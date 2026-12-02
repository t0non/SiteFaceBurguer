// Numbers for the /admin dashboard. Protected by the ADMIN_PASSWORD environment variable.
const crypto = require('crypto');
const { supabaseConfig, rpc, dayKey, monthKey, sendJson } = require('./_lib');

const PREFIXES = ['page', 'src', 'dev', 'city', 'utm', 'wa', 'wasrc', 'wapage', 'cat', 'add', 'search', 'nf', 'ordersrc'];

function authorized(req) {
  const expected = process.env.ADMIN_PASSWORD || '';
  const given = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!expected || !given) return false;
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function lastDays(count) {
  const days = [];
  const now = Date.now();
  for (let i = count - 1; i >= 0; i -= 1) days.push(dayKey(new Date(now - i * 86400000)));
  return [...new Set(days)];
}

module.exports = async function stats(req, res) {
  if (!process.env.ADMIN_PASSWORD) return sendJson(res, 503, { error: 'Configure a variável ADMIN_PASSWORD no Vercel.' });
  if (!authorized(req)) return sendJson(res, 401, { error: 'Senha incorreta.' });
  if (!supabaseConfig()) return sendJson(res, 503, { error: 'Banco de dados não conectado. Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no Vercel.' });

  const url = new URL(req.url, 'http://local');
  const range = Math.max(1, Math.min(180, Number(url.searchParams.get('dias')) || 30));
  const days = lastDays(range);
  const thisMonth = monthKey(new Date());
  const [year, month] = thisMonth.split('-').map(Number);
  const lastMonth = month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`;

  let report;
  try {
    report = await rpc('metrics_report', { p_from: days[0], p_to: days[days.length - 1], p_months: [thisMonth, lastMonth] });
  } catch (error) {
    console.error('stats failed', error.message);
    return sendJson(res, 502, { error: 'Não foi possível ler o banco de dados. Confira se o arquivo supabase/metricas.sql foi rodado no Supabase.' });
  }

  const byDay = {};
  (report.daily || []).forEach(({ day, field, total }) => {
    (byDay[day] = byDay[day] || {})[field] = Number(total) || 0;
  });
  const visitorsByDay = report.visitors_by_day || {};
  const visitorsByMonth = report.visitors_by_month || {};

  const totals = { pv: 0, visits: 0, uv: 0, wa: 0, add: 0, cart: 0, order: 0, units: 0, nf: 0, conv: 0, add1: 0, cart1: 0, order1: 0 };
  const series = days.map((day) => {
    const fields = byDay[day] || {};
    const uv = Number(visitorsByDay[day]) || 0;
    const row = {
      dia: day,
      visualizacoes: fields.pv || 0,
      visitantes: uv,
      visitas: fields.visits || 0,
      whatsapp: fields['ev:wa'] || 0,
      pedidos: fields['ev:order'] || 0,
    };
    totals.pv += row.visualizacoes;
    totals.visits += row.visitas;
    totals.uv += uv;
    totals.wa += row.whatsapp;
    totals.add += fields['ev:add'] || 0;
    totals.cart += fields['ev:cart'] || 0;
    totals.order += row.pedidos;
    totals.units += fields.units || 0;
    totals.conv += fields['ev:conv'] || 0;
    ['add1', 'cart1', 'order1'].forEach((key) => { totals[key] += fields[`ev:${key}`] || 0; });
    return row;
  });

  const breakdown = Object.fromEntries(PREFIXES.map((prefix) => [prefix, []]));
  (report.breakdown || []).forEach(({ field, total }) => {
    const cut = field.indexOf(':');
    const prefix = field.slice(0, cut);
    if (!breakdown[prefix]) return;
    const value = Number(total) || 0;
    breakdown[prefix].push({ nome: field.slice(cut + 1), total: value });
    if (prefix === 'nf') totals.nf += value;
  });
  const rankings = Object.fromEntries(Object.entries(breakdown).map(([prefix, list]) => [
    prefix,
    list.sort((a, b) => b.total - a.total).slice(0, 25),
  ]));

  return sendJson(res, 200, {
    periodo: { dias: range, de: days[0], ate: days[days.length - 1] },
    hoje: series[series.length - 1],
    mes: { atual: Number(visitorsByMonth[thisMonth]) || 0, anterior: Number(visitorsByMonth[lastMonth]) || 0, nomeAtual: thisMonth, nomeAnterior: lastMonth },
    totais: totals,
    serie: series,
    rankings,
  });
};
