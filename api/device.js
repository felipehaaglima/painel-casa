const { getDevices, saveDevices, hashSecret, shortCode } = require('../lib/store');
const { timingSafeEqualStr } = require('../lib/auth');

// POST { deviceId, secret, name } -> { status: 'pending'|'approved'|'denied', code }
// First sight of a device creates a pending approval request for Haag.
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const deviceId = String(body.deviceId || '').slice(0, 64);
  const secret = String(body.secret || '');
  if (!deviceId || secret.length < 16) return res.status(400).json({ error: 'deviceId/secret' });

  const devices = await getDevices();
  const now = new Date().toISOString();
  let device = devices[deviceId];
  if (!device) {
    device = {
      status: 'pending',
      secretHash: hashSecret(secret),
      name: String(body.name || 'Aparelho sem nome').slice(0, 80),
      userAgent: String(req.headers['user-agent'] || '').slice(0, 160),
      ip: String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(),
      firstSeen: now,
      lastSeen: now,
    };
    devices[deviceId] = device;
    await saveDevices(devices);
  } else {
    if (!timingSafeEqualStr(device.secretHash, hashSecret(secret))) return res.status(403).json({ error: 'secret' });
    device.lastSeen = now;
    devices[deviceId] = device;
    await saveDevices(devices);
  }
  return res.status(200).json({ status: device.status, code: shortCode(deviceId) });
};
