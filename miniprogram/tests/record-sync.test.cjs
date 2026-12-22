const test = require('node:test');
const assert = require('node:assert/strict');
const loadHomePage = require('./home-page.cjs');
const ble = require('../src/lib/ble-sync-client');
const management = require('../src/lib/management');

function setup(t) {
  const page = loadHomePage(t);
  const device = { id: 'a', name: 'NeoTalkie-ABCD' };
  const dialogs = [];
  wx.showModal = options => dialogs.push(options);
  page.resolveTargetDevice = async () => device;
  const read = async ip => {
    t.mock.method(ble, 'pullConfig', async () => ({
      wifi: ip ? { ip } : undefined, lanKey: 'binding',
      talk: { ...page.data.cfg, available: true, hasArkApiKey: true, hasSpeechApiKey: true,
        channels: page.data.cfg.channels.map(ch => ({ ...ch, speaker: 'multi_male_jamie_v3_uranus_bigtts' })) }
    }));
    await page.pullFromRadio({ device, skipConfirm: true });
    assert.equal(page.data.connected, true);
    assert.equal(page.data.syncError, '');
  };
  return { page, dialogs, read };
}

test('records use only the current device address from the latest BLE read', async t => {
  const { page, dialogs, read } = setup(t);
  const reconnect = t.mock.method(management, 'reconnect', async () => ({
    request: async () => ({ rows: [], next: 0 }), close() {}
  }));
  await read('192.168.1.8');
  assert.equal(wx.getStorageSync('neotalkie-ble-devices')[0].ip, undefined);
  assert.equal(wx.getStorageSync('neotalkie-draft-v1').wifiIp, undefined);
  await page.pullNewRecords();
  assert.deepEqual(reconnect.mock.calls[0].arguments.slice(0, 2), ['192.168.1.8', 'binding']);
  assert.equal(dialogs.length, 0);
  await read('');
  assert.equal(dialogs.length, 0);
  page.data.tab = 'logs';
  page.data.known[0].ip = '192.168.1.8';
  page.data.records = [{ id: 5 }];
  await page.pullNewRecords();
  assert.equal(reconnect.mock.callCount(), 1);
  assert.match(dialogs[0].content, /同一 Wi-Fi.*蓝牙/);
  dialogs[0].success({ confirm: false });
  assert.equal(page.data.tab, 'logs');
  dialogs[0].success({ confirm: true });
  assert.equal(page.data.tab, 'device');
  assert.equal(page.data.records[0].id, 5);
});

test('Wi-Fi submission clears the old address and confirms only configuration delivery', async t => {
  const { page, dialogs, read } = setup(t);
  await read('192.168.1.9');
  t.mock.method(ble, 'pushConfig', async () => ({ ok: true, wifiStarted: !!page.data.wifiSsid }));
  await page.syncToRadio();
  assert.equal(page.recordAddress.ip, '192.168.1.9');
  page.data.wifiSsid = 'demo';
  await page.syncToRadio();
  assert.equal(dialogs.length, 2);
  assert.equal(dialogs[1].title, '配置信息已同步');
  assert.equal(dialogs[1].showCancel, false);
  assert.equal(dialogs[1].confirmText, '确定');
  assert.equal(page.data.busy, false);
  assert.equal(page.recordAddress, null);
  assert.equal(page.data.wifiSsid, '');
  await page.pullNewRecords();
  assert.equal(dialogs[2].confirmText, '前往传输');
});

test('unreachable LAN prompts to re-read without starting BLE automatically', async t => {
  const { page, dialogs, read } = setup(t);
  await read('192.168.1.10');
  t.mock.method(management, 'reconnect', async () => { throw Error('offline'); });
  await page.pullNewRecords();
  assert.equal(page.data.busy, false);
  assert.equal(dialogs[0].confirmText, '前往传输');
  dialogs[0].success({ confirm: true });
  assert.equal(ble.pullConfig.mock.callCount(), 1);
});

test('a previously saved IP cannot be used on startup or for a different radio', async t => {
  const { page, dialogs, read } = setup(t);
  const reconnect = t.mock.method(management, 'reconnect', async () => { throw Error('unexpected'); });
  const old = { id: 'b', name: 'NeoTalkie-0123', ip: '192.168.1.8', lanKey: 'other' };
  wx.setStorageSync('neotalkie-ble-devices', [old]);
  page.onShow();
  await page.pullNewRecords();
  await read('192.168.1.9');
  page.data.deviceId = old.id;
  await page.pullNewRecords();
  assert.equal(reconnect.mock.callCount(), 0);
  assert.equal(dialogs.length, 2);
});
