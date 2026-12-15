// Storage, in order of preference:
// 1. Vercel Blob (private store connected to the project; BLOB_STORE_ID/OIDC
//    or BLOB_READ_WRITE_TOKEN injected by Vercel). Persistent.
// 2. Upstash Redis REST (KV_REST_API_* / UPSTASH_REDIS_REST_*). Persistent.
// 3. In-memory fallback for local dev only — NOT persistent on Vercel.
const crypto = require('crypto');

const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const HAS_BLOB = Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
const memory = global.__painelMemory || (global.__painelMemory = {});

function blobPath(key) {
  return 'painel/' + String(key).replace(/[^a-zA-Z0-9_-]/g, '_') + '.json';
}

async function blobGet(key) {
  const { get } = require('@vercel/blob');
  const result = await get(blobPath(key), { access: 'private', useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  const text = await new Response(result.stream).text();
  return text || null;
}

async function blobSet(key, value) {
  const { put } = require('@vercel/blob');
  await put(blobPath(key), value, {
    access: 'private',
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 0,
  });
  return 'OK';
}

async function kv(command) {
  if (HAS_BLOB) {
    const [op, key, value] = command;
    if (op === 'GET') {
      try { return await blobGet(key); } catch (e) {
        if (e && /not found/i.test(String(e.message || e))) return null;
        throw e;
      }
    }
    if (op === 'SET') return blobSet(key, value);
    throw new Error('unsupported op');
  }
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

module.exports = {
  getJSON, setJSON, getDevices, saveDevices, hashSecret, shortCode,
  hasKV: Boolean(KV_URL && KV_TOKEN), hasBlob: HAS_BLOB,
};
