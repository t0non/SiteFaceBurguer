// Data for the /admin dashboard (function fb_report in Supabase). Protected by ADMIN_PASSWORD.
const crypto = require('crypto');
const { supabaseConfig, rpc, dayKey, sendJson } = require('./_lib');

const DAY = 86400000;
const OFFSET = '-03:00'; // Brasília (sem horário de verão)

function authorized(req) {
  const expected = process.env.ADMIN_PASSWORD || '';
  const given = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!expected || !given) return false;
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

const startOf = (day) => new Date(`${day}T00:00:00${OFFSET}`);
const shiftDay = (day, n) => dayKey(new Date(startOf(day).getTime() + n * DAY + 12 * 3600000));

// Returns { from, to, prevFrom, label } for the requested period, in Brasília time.
function period(searchParams) {
  const today = dayKey(new Date());
  const month = searchParams.get('mes');
  if (/^\d{4}-\d{2}$/.test(month || '')) {
    const [y, m] = month.split('-').map(Number);
    const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
    const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
    return { from: startOf(`${month}-01`), to: startOf(`${next}-01`), prevFrom: startOf(`${prev}-01`), label: month };
  }
  const key = searchParams.get('periodo') || '7';
  if (key === 'hoje') return { from: startOf(today), to: startOf(shiftDay(today, 1)), prevFrom: startOf(shiftDay(today, -1)), label: 'Hoje' };
  if (key === 'ontem') {
    const yesterday = shiftDay(today, -1);
    return { from: startOf(yesterday), to: startOf(today), prevFrom: startOf(shiftDay(yesterday, -1)), label: 'Ontem' };
  }
  if (key === 'mes') {
    const first = `${today.slice(0, 7)}-01`;
    const days = Math.round((startOf(shiftDay(today, 1)) - startOf(first)) / DAY);
    return { from: startOf(first), to: startOf(shiftDay(today, 1)), prevFrom: startOf(shiftDay(first, -days)), label: 'Este mês' };
  }
  const n = Math.max(1, Math.min(365, Number(key) || 7));
  const from = shiftDay(today, -(n - 1));
  return { from: startOf(from), to: startOf(shiftDay(today, 1)), prevFrom: startOf(shiftDay(from, -n)), label: `${n} dias` };
}

module.exports = async function stats(req, res) {
  if (!process.env.ADMIN_PASSWORD) return sendJson(res, 503, { error: 'Configure a variável ADMIN_PASSWORD no Vercel.' });
  if (!authorized(req)) return sendJson(res, 401, { error: 'Senha incorreta.' });
  if (!supabaseConfig()) return sendJson(res, 503, { error: 'Banco de dados não conectado. Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no Vercel.' });

  const url = new URL(req.url, 'http://local');
  const range = period(url.searchParams);
  const tests = url.searchParams.get('testes') === '1';

  let report;
  try {
    report = await rpc('fb_report', {
      p_from: range.from.toISOString(),
      p_to: range.to.toISOString(),
      p_prev_from: range.prevFrom.toISOString(),
      p_tests: tests,
    });
  } catch (error) {
    console.error('stats failed', error.message);
    return sendJson(res, 502, { error: 'Não foi possível ler o banco de dados. Confira se o arquivo supabase/painel-v2.sql foi rodado no Supabase.' });
  }

  return sendJson(res, 200, {
    periodo: { nome: range.label, de: range.from.toISOString(), ate: range.to.toISOString(), testes: tests },
    ...report,
  });
};
