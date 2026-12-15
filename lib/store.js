// Storage: Upstash Redis REST (Vercel KV / Upstash integration env vars).
// Falls back to in-memory for local dev only — NOT persistent on Vercel.
const crypto = require('crypto');

const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const memory = global.__painelMemory || (global.__painelMemory = {});

async function kv(command) {
  if (!KV_URL || !KV_TOKEN) {
    const [op, key, value] = command;
    if (op === 'GET') return memory[key] || null;
    if (op === 'SET') { memory[key] = value; return 'OK'; }
    throw new Error('unsupported op');
  }
  const res = await fetch(KV_URL, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + KV_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

async function getJSON(key, fallback) {
  const raw = await kv(['GET', key]);
  if (!raw) return fallback;
  try { return JSON.parse(raw); } catch (e) { return fallback; }
}
async function setJSON(key, value) { return kv(['SET', key, JSON.stringify(value)]); }

function hashSecret(secret) {
  return crypto.createHash('sha256').update(String(secret)).digest('hex');
}
function shortCode(deviceId) {
  return crypto.createHash('sha256').update(deviceId).digest('hex').slice(0, 6).toUpperCase();
}

async function getDevices() { return getJSON('painel:devices', {}); }
async function saveDevices(devices) { return setJSON('painel:devices', devices); }

module.exports = { getJSON, setJSON, getDevices, saveDevices, hashSecret, shortCode, hasKV: Boolean(KV_URL && KV_TOKEN) };
