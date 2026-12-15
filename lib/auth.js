const crypto = require('crypto');
const { getDevices, hashSecret } = require('./store');

function timingSafeEqualStr(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  if (ba.length !== bb.length) {
    // Still do a comparison to avoid an obvious length oracle.
    crypto.timingSafeEqual(ba, ba);
    return false;
  }
  return crypto.timingSafeEqual(ba, bb);
}

function isAdmin(req) {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return false;
  return timingSafeEqualStr(req.headers.authorization || '', 'Bearer ' + token);
}

// Returns the approved device, or null. Sets res status via caller.
async function approvedDevice(req) {
  const deviceId = String(req.headers['x-device-id'] || '');
  const secret = String(req.headers['x-device-secret'] || '');
  if (!deviceId || !secret) return null;
  const devices = await getDevices();
  const device = devices[deviceId];
  if (!device) return null;
  if (!timingSafeEqualStr(device.secretHash, hashSecret(secret))) return null;
  if (device.status !== 'approved') return null;
  return device;
}

module.exports = { isAdmin, approvedDevice, timingSafeEqualStr };
