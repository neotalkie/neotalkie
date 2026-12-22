const test = require('node:test');
const assert = require('node:assert/strict');
const journal = require('../src/lib/operation-log');
const client = require('../src/lib/ble-sync-client');

test('scan captures WeChat code before friendly translation, even for immediate failure', async () => {
  const wx = {
    openBluetoothAdapter: o => o.success({}),
    onBluetoothDeviceFound() {}, offBluetoothDeviceFound() {},
    startBluetoothDevicesDiscovery: o => o.fail({errCode:10001, errno:103, errMsg:'adapter not available'}),
    stopBluetoothDevicesDiscovery: o => o.success({}),
    closeBluetoothAdapter: o => o.success({})
  };
  await assert.rejects(client.scanNearby(wx), /打开手机蓝牙/);
  const row = journal.snapshot(false).find(r => r.label.includes('× startBluetoothDevicesDiscovery'));
  assert.equal(row.failed, true);
  assert.match(row.detail, /10001\/103 adapter not available/);
  assert.match(row.time, /^\d\d:\d\d:\d\d\.\d{3}$/);
});

test('redacts secrets from requests, responses and local errors, retaining Wi-Fi diagnostics', () => {
  const detail = journal.summary({
    ok:true, state:'auth_failed', diag:5 + (67 << 8) + (58 << 16),
    lanKey:'sensitive', wifi:{ssid:'sensitive', password:'sensitive'},
    device:{serial:'sensitive', deviceProfile:'S1', firmware:'0.2.3'},
    talk:{apiMode:'payg',arkApiKey:'sensitive',speechApiKey:'sensitive',agentPlanApiKey:'sensitive',
      channels:[{systemPrompt:'sensitive'}]}, rows:[{question:'sensitive',answer:'sensitive'}]
  });
  assert.match(detail, /auth_failed.*认证.*2.4GHz.*-58dBm.*认证被拒.*S1.*payg.*1频道/);
  assert.doesNotMatch(detail, /sensitive/);
  assert.doesNotMatch(journal.errorText(new Error('fail {"password":"sensitive"}\nssid=sensitive')), /sensitive/);
  assert.doesNotMatch(journal.errorText('10.0.0.1 11:22:33:44:55:66 sk-sensitive'), /10\.0|11:22|sensitive/);
});

test('compact view groups repeated polls without mutating full history', () => {
  const { log } = journal.trace('push_config','');
  for (let i=0;i<3;i++) {
    log('→ wifi_status','',false,true);
    log('← wifi_status','connecting');
  }
  assert.equal(journal.snapshot(false)[0].count,3);
  assert.equal(journal.snapshot()[0].count,undefined);
  assert.equal(journal.snapshot().filter(r => r.label.endsWith('wifi_status')).length,6);
});

test('500 most recent events only, latest first', () => {
  for (let i=0;i<505;i++) journal.add('event',i);
  const rows = journal.snapshot();
  assert.equal(rows.length,500);
  assert.equal(rows[0].detail,'504');
  assert.equal(rows[499].detail,'5');
});
