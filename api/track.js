// Receives page views and actions from /analytics.js and adds them to per-day counters in Supabase.
// No cookies and no IP stored: unique visitors are counted with a hash that changes every day/month.
const { supabaseConfig, rpc, dayKey, monthKey, hash, readJson } = require('./_lib');

const TYPES = new Set(['pv', 'nf', 'wa', 'cat', 'add', 'cart', 'order', 'search']);
const BOT = /bot|crawl|spider|slurp|headless|preview|facebookexternalhit|whatsapp|lighthouse|monitor/i;

const clean = (value, max) => String(value ?? '').replace(/[\r\n\t]/g, ' ').trim().slice(0, max);

module.exports = async function track(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    return res.end();
  }
  const userAgent = req.headers['user-agent'] || '';
  if (BOT.test(userAgent) || !supabaseConfig()) {
    res.statusCode = 204;
    return res.end();
  }

  let event;
  try {
    event = await readJson(req);
  } catch (error) {
    res.statusCode = 400;
    return res.end();
  }
  const type = clean(event.t, 10);
  const page = clean(event.p, 120);
  if (!TYPES.has(type) || !page.startsWith('/')) {
    res.statusCode = 400;
    return res.end();
  }
  const source = clean(event.s, 40) || 'Direto';
  const label = clean(event.k, 80);
  const now = new Date();
  const day = dayKey(now);
  const month = monthKey(now);
  const counts = new Map();
  const periods = [];
  const visitors = [];
  const add = (field, amount = 1) => counts.set(field, (counts.get(field) || 0) + amount);

  if (type === 'pv' || type === 'nf') {
    const ip = String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket?.remoteAddress || '').split(',')[0].trim();
    const salt = process.env.ANALYTICS_SALT || supabaseConfig().key;
    periods.push(`d:${day}`, `m:${month}`);
    visitors.push(hash(salt, day, ip, userAgent), hash(salt, month, ip, userAgent));
    add('pv');
    add(type === 'nf' ? `nf:${page}` : `page:${page}`);
    if (event.l) {
      add('visits');
      add(`src:${source}`);
      add(`dev:${event.m ? 'Celular' : 'Computador'}`);
      const city = clean(decodeURIComponent(req.headers['x-vercel-ip-city'] || ''), 40);
      const region = clean(req.headers['x-vercel-ip-country-region'] || '', 10);
      if (city) add(`city:${city}${region ? ` (${region})` : ''}`);
      if (event.u && event.u.source) {
        add(`utm:${clean(event.u.source, 40)} | ${clean(event.u.medium, 40) || '-'} | ${clean(event.u.campaign, 60) || '-'}`);
      }
    }
  } else if (type === 'wa') {
    add('ev:wa');
    add(`wa:${label || 'Outro'}`);
    add(`wasrc:${source}`);
    add(`wapage:${page}`);
  } else if (type === 'cat' && label) {
    add(`cat:${label}`);
  } else if (type === 'add' && label) {
    add('ev:add');
    add(`add:${label}`);
  } else if (type === 'cart') {
    add('ev:cart');
  } else if (type === 'order') {
    add('ev:order');
    add(`ordersrc:${source}`);
    const units = Math.max(0, Math.min(999, Number(event.n) || 0));
    if (units) add('units', units);
  } else if (type === 'search' && label.length >= 3) {
    add(`search:${label.toLowerCase()}`);
  }

  if ((type === 'wa' || type === 'order') && event.c) add('ev:conv');
  if ((type === 'add' || type === 'cart' || type === 'order') && event.f) add(`ev:${type}1`);

  if (counts.size || visitors.length) {
    try {
      await rpc('track_metrics', {
        p_day: day,
        p_fields: [...counts.keys()],
        p_amounts: [...counts.values()],
        p_periods: periods,
        p_visitors: visitors,
      });
    } catch (error) {
      console.error('track failed', error.message);
    }
  }
  res.statusCode = 204;
  return res.end();
};
