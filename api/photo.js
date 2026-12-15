const { getJSON } = require('../lib/store');
const { approvedDevice } = require('../lib/auth');

// GET with x-device-id + x-device-secret headers. Only approved devices
// receive the couple photo shown full-screen on the last slide.
module.exports = async (req, res) => {
  const device = await approvedDevice(req);
  if (!device) return res.status(403).json({ status: 'not-approved' });
  const photo = await getJSON('painel:photo', null);
  if (!photo || !photo.dataBase64) return res.status(404).json({ status: 'no-photo' });
  const buffer = Buffer.from(photo.dataBase64, 'base64');
  res.setHeader('Content-Type', photo.contentType || 'image/jpeg');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  return res.status(200).send(buffer);
};
