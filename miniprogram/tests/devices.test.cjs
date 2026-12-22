const test = require('node:test');
const assert = require('node:assert/strict');
const { mergeDevices, parseDeviceProfile } = require('../src/lib/devices.js');

function makeAdvData(codeName, companyId = 0xffff) {
  const bytes = new Uint8Array(5 + codeName.length);
  bytes[0] = companyId & 0xff;
  bytes[1] = (companyId >>> 8) & 0xff;
  bytes[2] = 0x4e; // 'N'
  bytes[3] = 0x54; // 'T'
  bytes[4] = 0x01;
  for (let i = 0; i < codeName.length; i++) bytes[5 + i] = codeName.charCodeAt(i);
  return bytes.buffer;
}

test('filters unrelated devices, prefers advertised name, merges IDs and sorts signal', () => {
  const first = mergeDevices([], [
    { deviceId: 'a', name: 'NeoTalkie', RSSI: -80 },
    { deviceId: 'b', name: 'Headphones', RSSI: -10 },
    { deviceId: 'c', localName: 'Neo-Talkie test', RSSI: -40 },
    { name: 'NeoTalkie' }
  ]);
  assert.deepEqual(first.map(d => d.deviceId), ['c', 'a']);
  const next = mergeDevices(first, [{ deviceId: 'a', name: 'NeoTalkie', RSSI: -20 }]);
  assert.equal(next.length, 2);
  assert.equal(next[0].deviceId, 'a');
  assert.equal(mergeDevices([], [{ deviceId: 'x', name: 'neotalkie' }])[0].RSSI, null);
});

test('parses BLE manufacturer data deviceProfile for M1/S1 and preserves it across merges', () => {
  assert.equal(parseDeviceProfile(makeAdvData('M1')), 'M1');
  assert.equal(parseDeviceProfile(makeAdvData('S1')), 'S1');
  assert.equal(parseDeviceProfile(makeAdvData('S1', 0x004c)), '');
  assert.equal(parseDeviceProfile(new Uint8Array([0xff, 0xff, 0x00, 0x00, 0x01, 0x53]).buffer), '');

  const found = mergeDevices([], [
    { deviceId: 's1-1', name: 'NeoTalkie-A1B2', RSSI: -50, advertisData: makeAdvData('S1') }
  ]);
  assert.equal(found[0].deviceProfile, 'S1');

  // Subsequent scan packet without advertisData should not erase the known deviceProfile.
  const updated = mergeDevices(found, [
    { deviceId: 's1-1', name: 'NeoTalkie-A1B2', RSSI: -45 }
  ]);
  assert.equal(updated[0].deviceProfile, 'S1');
});
