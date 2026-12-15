const { getDevices, saveDevices, setJSON, shortCode } = require('../lib/store');
const { isAdmin } = require('../lib/auth');

// Admin API for Muse (Haag asks in chat; Muse calls this with ADMIN_TOKEN).
// GET    -> list devices (pending first), without secret hashes
// POST   { deviceId, action: 'approve'|'deny'|'revoke' }
// PUT    { state: {...} } -> replace panel state shown to approved devices
function authorized(req) { return isAdmin(req); }

module.exports = async (req, res) => {
  if (!authorized(req)) return res.status(401).json({ error: 'unauthorized' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});

  if (req.method === 'GET') {
    const devices = await getDevices();
    const list = Object.keys(devices).map((id) => {
      const d = devices[id];
      return { deviceId: id, code: shortCode(id), status: d.status, name: d.name,
               userAgent: d.userAgent, ip: d.ip, firstSeen: d.firstSeen, lastSeen: d.lastSeen };
    }).sort((a, b) => (a.status === 'pending' ? -1 : 1) - (b.status === 'pending' ? -1 : 1));
    return res.status(200).json({ devices: list });
  }

  if (req.method === 'POST') {
    const devices = await getDevices();
    const device = devices[body.deviceId];
    if (!device) return res.status(404).json({ error: 'device not found' });
    if (body.action === 'approve') device.status = 'approved';
    else if (body.action === 'deny') device.status = 'denied';
    else if (body.action === 'revoke') device.status = 'denied';
    else return res.status(400).json({ error: 'action' });
    devices[body.deviceId] = device;
    await saveDevices(devices);
    return res.status(200).json({ deviceId: body.deviceId, status: device.status });
  }

  if (req.method === 'PUT') {
    if (body.photo && typeof body.photo === 'object' && body.photo.dataBase64) {
      const photo = {
        contentType: body.photo.contentType || 'image/jpeg',
        dataBase64: body.photo.dataBase64,
        caption: body.photo.caption || '',
        updatedAt: new Date().toISOString(),
      };
      await setJSON('painel:photo', photo);
      return res.status(200).json({ photo: true, updatedAt: photo.updatedAt });
    }
    if (!body.state || typeof body.state !== 'object') return res.status(400).json({ error: 'state' });
    const state = Object.assign({}, body.state, { updatedAt: new Date().toISOString() });
    await setJSON('painel:state', state);
    return res.status(200).json(state);
  }

  return res.status(405).json({ error: 'method' });
};
