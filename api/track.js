// Receives visits, time, scroll and clicks from /analytics.js and stores them in Supabase (function fb_track).
// No cookies and no IP stored: the visitor is a random code created on the device.
const { supabaseConfig, rpc, readJson } = require('./_lib');

const TYPES = new Set(['start', 'pv', 'nf', 'ping', 'wa', 'tel', 'click', 'cat', 'add', 'cart', 'order', 'search']);
const BOT = /bot|crawl|spider|slurp|headless|preview|facebookexternalhit|lighthouse|monitor|python|curl|wget/i;

const text = (value, max) => {
  if (value === undefined || value === null || value === '') return undefined;
  const cleaned = String(value).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  return cleaned || undefined;
};
const int = (value, min, max) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : undefined;
};

function cleanMeta(meta) {
  if (!meta || typeof meta !== 'object') return undefined;
  const out = {};
  if (meta.where) out.where = text(meta.where, 40);
  if (Array.isArray(meta.items)) {
    out.items = meta.items.slice(0, 60).map((item) => ({ n: text(item && item.n, 100) || '?', q: int(item && item.q, 0, 9999) || 0 }));
  }
  return Object.keys(out).length ? out : undefined;
}

module.exports = async function track(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    return res.end();
  }
  if (BOT.test(req.headers['user-agent'] || '') || !supabaseConfig()) {
    res.statusCode = 204;
    return res.end();
  }

  let body;
  try {
    body = await readJson(req);
  } catch (error) {
    res.statusCode = 400;
    return res.end();
  }
  const type = text(body.t, 10);
  const vid = text(body.vid, 12);
  const sid = text(body.sid, 24);
  const page = text(body.p, 160);
  if (!TYPES.has(type) || !/^[0-9A-F]{6}$/.test(vid || '') || !sid || !sid.startsWith(vid) || !page || !page.startsWith('/')) {
    res.statusCode = 400;
    return res.end();
  }

  let city;
  try { city = text(decodeURIComponent(req.headers['x-vercel-ip-city'] || ''), 60); } catch (error) { city = undefined; }

  const payload = {
    t: type,
    vid,
    sid,
    p: page,
    uid: text(body.uid, 40),
    src: text(body.src, 40) || 'Direto',
    test: body.test === true || undefined,
    k: text(body.k, 120),
    n: int(body.n, 0, 99999),
    sec: int(body.sec, 0, 60),
    scroll: int(body.scroll, 0, 100),
    pvid: text(body.pvid, 40),
    meta: cleanMeta(body.meta),
    city,
    region: text(req.headers['x-vercel-ip-country-region'], 10),
  };
  if (type === 'start') {
    Object.assign(payload, {
      us: text(body.us, 40), um: text(body.um, 40), uc: text(body.uc, 80), ut: text(body.ut, 80),
      ref: text(body.ref, 80), dev: text(body.dev, 20), br: text(body.br, 30), os: text(body.os, 20),
    });
  }
  Object.keys(payload).forEach((key) => payload[key] === undefined && delete payload[key]);

  try {
    await rpc('fb_track', { p: payload });
  } catch (error) {
    console.error('track failed', error.message);
  }
  res.statusCode = 204;
  return res.end();
};
