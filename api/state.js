const { getJSON } = require('../lib/store');
const { approvedDevice } = require('../lib/auth');

// GET with x-device-id + x-device-secret headers. Only approved devices
// receive the panel state (saldo, VRs, reminders). Pending/denied get 403.
module.exports = async (req, res) => {
  const device = await approvedDevice(req);
  if (!device) return res.status(403).json({ status: 'not-approved' });
  const state = await getJSON('painel:state', {
    monthLabel: '', balance: null, spent: null, perDay: null, perNonWorkingDay: null, reminders: [],
    vrFelipe: null, vrKarla: null, note: '', updatedAt: null,
  });
  return res.status(200).json(state);
};
