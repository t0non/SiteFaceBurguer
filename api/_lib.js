// Shared helpers for the analytics functions (files starting with "_" are not exposed as endpoints).
// Data lives in Supabase (tables + functions from supabase/metricas.sql); only the server key can reach them.
const crypto = require('crypto');

const TIME_ZONE = 'America/Sao_Paulo';

function supabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url: url.replace(/\/$/, ''), key } : null;
}

// Calls a Postgres function through the Supabase REST API.
async function rpc(name, args) {
  const config = supabaseConfig();
  if (!config) throw new Error('supabase-not-configured');
  const response = await fetch(`${config.url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  if (!response.ok) throw new Error(`supabase-http-${response.status}: ${(await response.text()).slice(0, 200)}`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

// Calendar day / month in Brasília time, e.g. "2026-12-02" and "2026-12".
function dayKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
function monthKey(date = new Date()) {
  return dayKey(date).slice(0, 7);
}

function hash(...parts) {
  return crypto.createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 20);
}

async function readJson(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  let raw = typeof req.body === 'string' ? req.body : Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  if (!raw) {
    raw = await new Promise((resolve, reject) => {
      let data = '';
      req.on('data', (chunk) => {
        data += chunk;
        if (data.length > 4000) req.destroy();
      });
      req.on('end', () => resolve(data));
      req.on('error', reject);
    });
  }
  return JSON.parse(raw || '{}');
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

module.exports = { supabaseConfig, rpc, dayKey, monthKey, hash, readJson, sendJson };
