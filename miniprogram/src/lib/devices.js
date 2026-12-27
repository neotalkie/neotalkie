const { SERVICE } = require('./ble-protocol');

const MANUFACTURER_ID_LO = 0xff;
const MANUFACTURER_ID_HI = 0xff;
const MAGIC_0 = 0x4e; // 'N'
const MAGIC_1 = 0x54; // 'T'
const ADV_VERSION = 0x01;

function parseDeviceProfile(advertisData) {
  if (!advertisData) return '';
  const bytes = advertisData instanceof Uint8Array
    ? advertisData
    : (advertisData instanceof ArrayBuffer ? new Uint8Array(advertisData) : null);
  if (!bytes || bytes.length < 6) return '';
  if (bytes[0] !== MANUFACTURER_ID_LO || bytes[1] !== MANUFACTURER_ID_HI) return '';
  if (bytes[2] !== MAGIC_0 || bytes[3] !== MAGIC_1 || bytes[4] !== ADV_VERSION) return '';
  let out = '';
  for (let i = 5; i < bytes.length; i++) {
    const c = bytes[i];
    if (c < 0x20 || c > 0x7e) return '';
    out += String.fromCharCode(c);
  }
  return out.trim();
}

function mergeDevices(previous, found) {
  const byId = new Map(previous.map(device => [device.deviceId, device]));
  for (const device of found) {
    const name = device.localName || device.name || '';
    const matchesService = (device.advertisServiceUUIDs || []).some(id => String(id).toLowerCase() === SERVICE);
    if (!device.deviceId || (!/^neo[- ]?talkie/i.test(name) && !matchesService)) continue;
    const prev = byId.get(device.deviceId);
    const parsedProfile = parseDeviceProfile(device.advertisData);
    byId.set(device.deviceId, {
      deviceId: device.deviceId,
      name: name || (prev && prev.name) || 'NeoTalkie（名称待刷新）',
      RSSI: Number.isFinite(device.RSSI) ? device.RSSI : null,
      deviceProfile: parsedProfile || (prev && prev.deviceProfile) || ''
    });
  }
  return Array.from(byId.values()).sort((a, b) => (b.RSSI ?? -999) - (a.RSSI ?? -999));
}

module.exports = { mergeDevices, parseDeviceProfile };
