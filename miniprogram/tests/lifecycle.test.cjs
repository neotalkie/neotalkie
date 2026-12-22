const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const devices = require('../src/lib/devices.js');
const proto = require('../src/lib/ble-sync-protocol.js');

function page() {
  let spec, open, scan, listener, timer, navigatedBack = false;
  const app = {};
  const calls = { stopped: 0, closed: 0, removed: 0 };
  const wx = {
    openBluetoothAdapter(value) { open = value; },
    startBluetoothDevicesDiscovery(value) { scan = value; },
    onBluetoothDeviceFound(value) { listener = value; },
    offBluetoothDeviceFound() { calls.removed++; },
    stopBluetoothDevicesDiscovery() { calls.stopped++; },
    closeBluetoothAdapter() { calls.closed++; },
    navigateBack() { navigatedBack = true; }
  };
  vm.runInNewContext(fs.readFileSync('src/pages/bluetooth/index.js', 'utf8'), {
    wx,
    getApp: () => app,
    Page(value) { spec = value; },
    require(name) {
      if (name.endsWith('operation-log')) return require('../src/lib/operation-log');
      if (name.endsWith('devices')) return devices;
      if (name.endsWith('ble-sync-protocol')) return proto;
      return { navTop: () => 32 };
    },
    setTimeout(fn) { timer = fn; return 1; },
    clearTimeout() {}
  });
  const instance = { ...spec, data: { ...spec.data }, setData(values) { Object.assign(this.data, values); } };
  instance.onLoad();
  return {
    instance, calls, app,
    navigatedBack: () => navigatedBack,
    open: () => open,
    scan: () => scan,
    found: data => listener({ devices: data }),
    tick: () => timer()
  };
}

test('leaving during permission request prevents a late scan', () => {
  const p = page();
  p.instance.start();
  p.instance.onHide();
  p.open().success();
  assert.equal(p.scan(), undefined);
  assert.equal(p.instance.data.scanning, false);
  assert.ok(p.calls.closed > 0);
});

test('scan timeout unregisters listeners and lists nearby radios', () => {
  const p = page();
  p.instance.start();
  p.open().success();
  p.scan().success();
  p.found([{ deviceId: 'a', name: 'NeoTalkie-CAFE', RSSI: -60 }]);
  p.tick();
  assert.equal(p.instance.data.scanning, false);
  assert.equal(p.instance.data.devices.length, 1);
  assert.match(p.instance.data.status, /编号相同/);
  assert.equal(p.calls.removed, 1);
  assert.equal(p.calls.stopped, 1);
});

test('permission failure stops scanning with an actionable error', () => {
  const p = page();
  p.instance.start();
  p.open().fail({ errCode: 10001 });
  assert.equal(p.instance.data.scanning, false);
  assert.match(p.instance.data.status, /10001/);
});

test('picking a radio saves it on app and navigates back immediately', () => {
  const p = page();
  p.instance.pick({ currentTarget: { dataset: { id: 'dev-1', name: 'NeoTalkie-A4F2' } } });
  assert.equal(p.app.selectedBleDevice.id, 'dev-1');
  assert.equal(p.app.selectedBleDevice.name, 'NeoTalkie-A4F2');
  assert.equal(p.navigatedBack(), true);
});
