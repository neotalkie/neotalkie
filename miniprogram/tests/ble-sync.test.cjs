const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');
const { firmwareFile, java } = require('./java.cjs');
const x25519 = require('../src/lib/x25519');
const { inflateRaw } = require('../src/lib/inflate-raw');
const proto = require('../src/lib/ble-sync-protocol');
const bleSyncClient = require('../src/lib/ble-sync-client');

const hexToBytes = s => Uint8Array.from(Buffer.from(s, 'hex'));
const bytesToHex = b => Buffer.from(b).toString('hex');

test('X25519 matches RFC 7748 Section 6.1 test vectors', () => {
  const alicePriv = hexToBytes('77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a');
  const alicePub = x25519.publicFromPrivate(alicePriv);
  assert.equal(bytesToHex(alicePub), '8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a');

  const bobPriv = hexToBytes('5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb');
  const bobPub = x25519.publicFromPrivate(bobPriv);
  assert.equal(bytesToHex(bobPub), 'de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f');

  const ss1 = x25519.scalarmult(alicePriv, bobPub);
  const ss2 = x25519.scalarmult(bobPriv, alicePub);
  assert.equal(bytesToHex(ss1), '4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742');
  assert.equal(bytesToHex(ss1), bytesToHex(ss2));
});

test('JS <-> Java BleSyncSession full interop (MTU 23 & 185, Chinese config + 50 deflated records)', async () => {
  const cp = fs.mkdtempSync(path.join(os.tmpdir(), 'neotalkie-ble-sync-'));
  execFileSync(java('javac'), [
    '-encoding', 'UTF-8', '-d', cp,
    firmwareFile('android/launcher/src/com/neotalkie/device/X25519.java'),
    firmwareFile('android/launcher/src/com/neotalkie/device/BleSyncSession.java'),
    firmwareFile('android/launcher/tests/com/neotalkie/device/BleSyncSessionTest.java')
  ]);

  try {
    for (const mtu of [23, 185]) {
      const child = spawn(java('java'), ['-Dfile.encoding=UTF-8', '-cp', cp, 'com.neotalkie.device.BleSyncSessionTest', 'bridge'], {
      stdio: ['pipe', 'pipe', 'inherit']
    });
    const rl = readline.createInterface({ input: child.stdout });
    const lines = rl[Symbol.asyncIterator]();
    const ask = async cmd => {
      child.stdin.write(cmd + '\n');
      const { value } = await lines.next();
      return value;
    };

    try {
      assert.equal(await ask(`MTU ${mtu}`), 'OK');
      const chunkLimit = mtu - 3;
      const clientCrypto = proto.createSyncCrypto(n => new Uint8Array(crypto.randomBytes(n)));
      const reassembler = new proto.MessageReassembler();

      // 1-RTT X25519 Hello
      const helloFrames = proto.frameMessage(proto.MSG_HELLO_REQ, 0, clientCrypto.clientPublic(), chunkLimit);
      let respLine;
      for (const f of helloFrames) respLine = await ask(`RX ${bytesToHex(f)}`);
      assert.ok(respLine.startsWith('TX '), 'expected TX frames for HELLO_RESP');
      let helloResp = null;
      for (const hex of respLine.slice(3).split(' ')) helloResp = reassembler.feed(hexToBytes(hex));
      assert.equal(helloResp.type, proto.MSG_HELLO_RESP);
      clientCrypto.finishHello(helloResp.payload);

      // Push Chinese config + Wi-Fi + plaintext API key
      const reqObj = {
        op: 'push_config',
        wifi: { ssid: '我的中文WiFi_2.4G', password: 'password1234', open: false, hidden: false },
        talk: { apiMode: 'payg', model: 'deepseek-v4-1-flash-261017', arkApiKey: 'sk-plain-123456', speechApiKey: 'fixture-speech', channels: [{ id: 'ch-01', name: '助手', systemPrompt: '请简短回答。' }] }
      };
      const reqCt = clientCrypto.encryptRequest(reqObj);
      const reqFrames = proto.frameMessage(proto.MSG_REQ, 0, reqCt, chunkLimit);
      let reqResult;
      for (const f of reqFrames) reqResult = await ask(`RX ${bytesToHex(f)}`);
      assert.ok(reqResult.startsWith('REQ '));
      assert.deepEqual(JSON.parse(reqResult.slice(4)), reqObj);

      // Java responds with 50 Chinese Q&A records (compressed with raw Deflate!)
      const rows = [];
      for (let i = 1; i <= 50; i++) {
        rows.push({
          id: i,
          channelName: '默认频道',
          topic: '天气查询',
          question: `第${i}条提问：今天天气怎么样？`,
          answer: '今天天气晴朗，微风，气温二十度，适合出门散步和户外活动。',
          usage: { total_tokens: 120 }
        });
      }
      const bigResp = { ok: true, rows, hasMore: true, next: 1, maxId: 50 };
      const txLine = await ask(`RESP ${JSON.stringify(bigResp)}`);
      assert.ok(txLine.startsWith('TX '));
      let msg = null;
      for (const hex of txLine.slice(3).split(' ')) msg = reassembler.feed(hexToBytes(hex));
      assert.equal(msg.type, proto.MSG_RESP);
      assert.ok((msg.flags & proto.FLAG_DEFLATE) !== 0, '50 records should be compressed');
      const decoded = clientCrypto.decryptResponse(msg.payload, msg.flags);
      assert.deepEqual(decoded, bigResp);

      clientCrypto.destroy();
      child.stdin.write('QUIT\n');
      } finally {
        child.kill();
      }
    }
  } finally {
    fs.rmSync(cp, { recursive: true, force: true });
  }
});

test('ble-sync-client uses writeNoResponse MTU on iOS to avoid Prepare Write 10008 errors', async () => {
  const realAttPayloadMax = 182; // iOS typical ATT_MTU 185 - 3
  const serverPriv = new Uint8Array(crypto.randomBytes(32));
  const serverPub = x25519.publicFromPrivate(serverPriv);
  const rxReassembler = new proto.MessageReassembler();
  let valueListener = null;
  let servicesDiscovered = false;
  let getMtuCall = null;
  let maxWrittenLen = 0;
  let sessionKey = null;
  let rxSeq = 0;
  let txSeq = 0;
  let receivedReq = null;

  const forge = require('../src/generated/forge');
  const bytesToBin = b => Array.from(b, x => String.fromCharCode(x)).join('');
  const binToBytes = s => Uint8Array.from(s, c => c.charCodeAt(0) & 0xff);
  const makeNonce = (dir, seq) => new Uint8Array([dir, 0, 0, 0, (seq >>> 24) & 0xff, (seq >>> 16) & 0xff, (seq >>> 8) & 0xff, seq & 0xff, 0, 0, 0, 0]);
  const makeAad = (dir, seq) => new Uint8Array([dir, (seq >>> 24) & 0xff, (seq >>> 16) & 0xff, (seq >>> 8) & 0xff, seq & 0xff]);
  const emitTx = frames => {
    setImmediate(() => {
      for (const f of frames) {
        valueListener({
          deviceId: 'dev-ios-1',
          characteristicId: proto.TX_CHAR.toUpperCase(),
          value: f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength)
        });
      }
    });
  };

  const mockWx = {
    getRandomValues: ({ length, success }) => success({ randomValues: crypto.randomBytes(length).buffer }),
    openBluetoothAdapter: ({ success }) => success({}),
    closeBluetoothAdapter: ({ complete }) => complete?.(),
    createBLEConnection: ({ success }) => success({}),
    closeBLEConnection: ({ complete }) => complete?.(),
    setBLEMTU: ({ fail }) => fail({ errMsg: 'setBLEMTU:fail not supported on iOS' }),
    getBLEDeviceServices: ({ success }) => {
      servicesDiscovered = true;
      success({ services: [{ uuid: proto.SERVICE.toUpperCase(), isPrimary: true }] });
    },
    getBLEDeviceCharacteristics: ({ success }) => success({
      characteristics: [
        { uuid: proto.RX_CHAR.toUpperCase(), properties: { write: true, writeNoResponse: true } },
        { uuid: proto.TX_CHAR.toUpperCase(), properties: { notify: true } }
      ]
    }),
    getBLEMTU: ({ writeType, success }) => {
      assert.equal(servicesDiscovered, true, 'getBLEMTU should run after service discovery');
      getMtuCall = writeType;
      // iOS returns 512 for writeType:'write' (long write max), and ATT_MTU-3 for writeNoResponse
      success({ mtu: writeType === 'writeNoResponse' ? realAttPayloadMax : 512 });
    },
    onBLECharacteristicValueChange: fn => { valueListener = fn; },
    offBLECharacteristicValueChange: () => { valueListener = null; },
    notifyBLECharacteristicValueChange: ({ success }) => success({}),
    writeBLECharacteristicValue: ({ value, writeType, success, fail }) => {
      assert.equal(writeType, 'write');
      const chunk = new Uint8Array(value);
      maxWrittenLen = Math.max(maxWrittenLen, chunk.length);
      if (chunk.length > realAttPayloadMax) {
        fail({ errMsg: 'writeBLECharacteristicValue:fail write characteristics error. 10008, errMsg=The request is not supported.' });
        return;
      }
      const msg = rxReassembler.feed(chunk);
      success({});
      if (!msg) return;
      if (msg.type === proto.MSG_HELLO_REQ) {
        const shared = x25519.scalarmult(serverPriv, msg.payload);
        const md = forge.md.sha256.create();
        md.update('neotalkie-ble-v1', 'raw');
        md.update(bytesToBin(shared), 'raw');
        md.update(bytesToBin(msg.payload), 'raw');
        md.update(bytesToBin(serverPub), 'raw');
        sessionKey = binToBytes(md.digest().getBytes());
        emitTx(proto.frameMessage(proto.MSG_HELLO_RESP, 0, serverPub, realAttPayloadMax));
      } else if (msg.type === proto.MSG_REQ) {
        const seq = ++rxSeq;
        const ct = msg.payload.subarray(0, msg.payload.length - 16);
        const tag = msg.payload.subarray(msg.payload.length - 16);
        const dec = forge.cipher.createDecipher('AES-GCM', bytesToBin(sessionKey));
        dec.start({ iv: bytesToBin(makeNonce(1, seq)), additionalData: bytesToBin(makeAad(1, seq)), tagLength: 128, tag: forge.util.createBuffer(bytesToBin(tag), 'raw') });
        dec.update(forge.util.createBuffer(bytesToBin(ct), 'raw'));
        assert.equal(dec.finish(), true);
        receivedReq = JSON.parse(forge.util.decodeUtf8(dec.output.getBytes()));

        const rSeq = ++txSeq;
        const respBytes = proto.utf8Encode(JSON.stringify({ ok: true, wifiStarted: true }));
        const enc = forge.cipher.createCipher('AES-GCM', bytesToBin(sessionKey));
        enc.start({ iv: bytesToBin(makeNonce(2, rSeq)), additionalData: bytesToBin(makeAad(2, rSeq)), tagLength: 128 });
        enc.update(forge.util.createBuffer(bytesToBin(respBytes), 'raw'));
        enc.finish();
        const outCt = binToBytes(enc.output.getBytes());
        const outTag = binToBytes(enc.mode.tag.getBytes());
        const combined = new Uint8Array(outCt.length + outTag.length);
        combined.set(outCt, 0);
        combined.set(outTag, outCt.length);
        emitTx(proto.frameMessage(proto.MSG_RESP, 0, combined, realAttPayloadMax));
      }
    }
  };

  const talkPayload = {
    apiMode: 'payg',
    arkApiKey: 'ark-test-00000000-0000-0000-0000-000000000000',
    channels: [
      { id: 'ch-01', name: '讲英语', speaker: 'multi_female_tuanzi_v3_uranus_bigtts', systemPrompt: '请用简洁自然的英文和我对话，并纠正明显语法错误。' },
      { id: 'ch-02', name: '聊聊', speaker: 'multi_female_tuanzi_v3_uranus_bigtts', systemPrompt: '请用积极、友善的语气回答。遇到没把握的内容就坦率说明，尤其是法律、健康和金融问题。' }
    ]
  };
  const wifi = { ssid: 'demo', open: true };
  const res = await bleSyncClient.pushConfig(mockWx, 'dev-ios-1', { talk: talkPayload, wifi });
  assert.equal(res.wifiStarted, true);
  assert.equal(rxSeq, 1, 'push_config must not poll wifi_status');
  assert.deepEqual(receivedReq.wifi, wifi);
  assert.equal(res.ok, true);
  assert.equal(getMtuCall, 'writeNoResponse');
  assert.ok(maxWrittenLen <= realAttPayloadMax, `frame size ${maxWrittenLen} exceeded ATT limit ${realAttPayloadMax}`);
  assert.deepEqual(receivedReq.talk, talkPayload);
});

test('ble-sync-client automatically retries and reconnects on stale iOS GATT cache (no service)', async () => {
  const bleSyncClient = require('../src/lib/ble-sync-client');
  const forge = require('../src/generated/forge');
  const bytesToBin = b => Array.from(b, x => String.fromCharCode(x)).join('');
  const binToBytes = s => Uint8Array.from(s, c => c.charCodeAt(0) & 0xff);
  const makeNonce = (dir, seq) => new Uint8Array([dir, 0, 0, 0, (seq >>> 24) & 0xff, (seq >>> 16) & 0xff, (seq >>> 8) & 0xff, seq & 0xff, 0, 0, 0, 0]);
  const makeAad = (dir, seq) => new Uint8Array([dir, (seq >>> 24) & 0xff, (seq >>> 16) & 0xff, (seq >>> 8) & 0xff, seq & 0xff]);
  const serverPriv = crypto.randomBytes(32);
  const serverPub = x25519.publicFromPrivate(serverPriv);
  let sessionKey = null;
  let rxSeq = 0;
  let txSeq = 0;
  let valueListener = null;
  let connectCount = 0;
  let serviceCalls = 0;
  const rxReassembler = new proto.MessageReassembler();

  const emitTx = frames => {
    setImmediate(() => {
      for (const f of frames) {
        valueListener && valueListener({
          deviceId: 'dev-ios-stale',
          characteristicId: proto.TX_CHAR.toUpperCase(),
          value: f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength)
        });
      }
    });
  };

  const mockWx = {
    getRandomValues: ({ length, success }) => success({ randomValues: crypto.randomBytes(length).buffer }),
    openBluetoothAdapter: ({ success }) => success({}),
    closeBluetoothAdapter: ({ complete }) => complete?.(),
    createBLEConnection: ({ success }) => { connectCount++; success({}); },
    closeBLEConnection: ({ complete }) => complete?.(),
    setBLEMTU: ({ fail }) => fail({ errMsg: 'setBLEMTU:fail not supported on iOS' }),
    getBLEDeviceServices: ({ success, fail }) => {
      serviceCalls++;
      if (serviceCalls <= 2) {
        fail({ errMsg: 'getBLEDeviceServices:fail onBluetoothServicesDiscovered no service.' });
        return;
      }
      success({ services: [{ uuid: proto.SERVICE.toUpperCase(), isPrimary: true }] });
    },
    getBLEDeviceCharacteristics: ({ success }) => success({
      characteristics: [
        { uuid: proto.RX_CHAR.toUpperCase(), properties: { write: true, writeNoResponse: true } },
        { uuid: proto.TX_CHAR.toUpperCase(), properties: { notify: true } }
      ]
    }),
    getBLEMTU: ({ success }) => success({ mtu: 182 }),
    onBLECharacteristicValueChange: fn => { valueListener = fn; },
    offBLECharacteristicValueChange: () => { valueListener = null; },
    notifyBLECharacteristicValueChange: ({ success }) => success({}),
    writeBLECharacteristicValue: ({ value, success }) => {
      const msg = rxReassembler.feed(new Uint8Array(value));
      success({});
      if (!msg) return;
      if (msg.type === proto.MSG_HELLO_REQ) {
        const shared = x25519.scalarmult(serverPriv, msg.payload);
        const md = forge.md.sha256.create();
        md.update('neotalkie-ble-v1', 'raw');
        md.update(bytesToBin(shared), 'raw');
        md.update(bytesToBin(msg.payload), 'raw');
        md.update(bytesToBin(serverPub), 'raw');
        sessionKey = binToBytes(md.digest().getBytes());
        emitTx(proto.frameMessage(proto.MSG_HELLO_RESP, 0, serverPub, 182));
      } else if (msg.type === proto.MSG_REQ) {
        const seq = ++rxSeq;
        const ct = msg.payload.subarray(0, msg.payload.length - 16);
        const tag = msg.payload.subarray(msg.payload.length - 16);
        const dec = forge.cipher.createDecipher('AES-GCM', bytesToBin(sessionKey));
        dec.start({ iv: bytesToBin(makeNonce(1, seq)), additionalData: bytesToBin(makeAad(1, seq)), tagLength: 128, tag: forge.util.createBuffer(bytesToBin(tag), 'raw') });
        dec.update(forge.util.createBuffer(bytesToBin(ct), 'raw'));
        assert.equal(dec.finish(), true);
        const rSeq = ++txSeq;
        const respBytes = proto.utf8Encode(JSON.stringify({ ok: true }));
        const enc = forge.cipher.createCipher('AES-GCM', bytesToBin(sessionKey));
        enc.start({ iv: bytesToBin(makeNonce(2, rSeq)), additionalData: bytesToBin(makeAad(2, rSeq)), tagLength: 128 });
        enc.update(forge.util.createBuffer(bytesToBin(respBytes), 'raw'));
        enc.finish();
        const outCt = binToBytes(enc.output.getBytes());
        const outTag = binToBytes(enc.mode.tag.getBytes());
        const combined = new Uint8Array(outCt.length + outTag.length);
        combined.set(outCt, 0);
        combined.set(outTag, outCt.length);
        emitTx(proto.frameMessage(proto.MSG_RESP, 0, combined, 182));
      }
    }
  };

  const res = await bleSyncClient.pushConfig(mockWx, 'dev-ios-stale', { talk: { apiMode: 'payg' } });
  assert.equal(res.ok, true);
  assert.equal(serviceCalls, 3);
  assert.equal(connectCount, 2);
});

test('cancelled stuck BLE session does not race a subsequent session when iOS resolves late', async () => {
  const serverPriv = new Uint8Array(crypto.randomBytes(32));
  const serverPub = x25519.publicFromPrivate(serverPriv);
  const forge = require('node-forge');
  const bytesToBin = b => String.fromCharCode(...b);
  const binToBytes = s => Uint8Array.from(s, c => c.charCodeAt(0));
  const makeNonce = (dir, seq) => new Uint8Array([dir, 0, 0, 0, (seq >>> 24) & 0xff, (seq >>> 16) & 0xff, (seq >>> 8) & 0xff, seq & 0xff, 0, 0, 0, 0]);
  const makeAad = (dir, seq) => new Uint8Array([dir, (seq >>> 24) & 0xff, (seq >>> 16) & 0xff, (seq >>> 8) & 0xff, seq & 0xff]);

  const listeners = new Set();
  const rxReassembler = new proto.MessageReassembler();
  let sessionKey = null, rxSeq = 0, txSeq = 0;
  let notifyCount = 0;
  let helloCount = 0;
  const charCallbacks = [];

  const emitTx = frames => {
    queueMicrotask(() => {
      for (const f of frames) {
        const ev = {
          deviceId: 'dev-race',
          characteristicId: proto.TX_CHAR.toUpperCase(),
          value: f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength)
        };
        for (const fn of listeners) fn(ev);
      }
    });
  };

  const mockWx = {
    getRandomValues: ({ length, success }) => success({ randomValues: crypto.randomBytes(length).buffer }),
    openBluetoothAdapter: ({ success }) => success({}),
    closeBluetoothAdapter: ({ complete }) => complete?.(),
    createBLEConnection: ({ success }) => success({}),
    closeBLEConnection: ({ complete }) => complete?.(),
    setBLEMTU: ({ fail }) => fail({ errMsg: 'setBLEMTU:fail not support on this platform' }),
    getBLEDeviceServices: ({ success }) => success({ services: [{ uuid: proto.SERVICE.toUpperCase(), isPrimary: true }] }),
    getBLEDeviceCharacteristics: ({ success }) => {
      charCallbacks.push(success);
      if (charCallbacks.length === 2) {
        // Simulate iOS resolving BOTH the stale cancelled #1 callback and the new #2 callback together.
        const payload = {
          characteristics: [
            { uuid: proto.RX_CHAR.toUpperCase(), properties: { write: true, writeNoResponse: true } },
            { uuid: proto.TX_CHAR.toUpperCase(), properties: { notify: true } }
          ]
        };
        for (const cb of charCallbacks) cb(payload);
      }
    },
    getBLEMTU: ({ success }) => success({ mtu: 185 }),
    onBLECharacteristicValueChange: fn => listeners.add(fn),
    offBLECharacteristicValueChange: fn => listeners.delete(fn),
    notifyBLECharacteristicValueChange: ({ success }) => { notifyCount++; success({}); },
    writeBLECharacteristicValue: ({ value, success }) => {
      const msg = rxReassembler.feed(new Uint8Array(value));
      success({});
      if (!msg) return;
      if (msg.type === proto.MSG_HELLO_REQ) {
        helloCount++;
        const shared = x25519.scalarmult(serverPriv, msg.payload);
        const md = forge.md.sha256.create();
        md.update('neotalkie-ble-v1', 'raw');
        md.update(bytesToBin(shared), 'raw');
        md.update(bytesToBin(msg.payload), 'raw');
        md.update(bytesToBin(serverPub), 'raw');
        sessionKey = binToBytes(md.digest().getBytes());
        rxSeq = 0; txSeq = 0;
        emitTx(proto.frameMessage(proto.MSG_HELLO_RESP, 0, serverPub, 182));
      } else if (msg.type === proto.MSG_REQ) {
        const seq = ++rxSeq;
        const ct = msg.payload.subarray(0, msg.payload.length - 16);
        const tag = msg.payload.subarray(msg.payload.length - 16);
        const dec = forge.cipher.createDecipher('AES-GCM', bytesToBin(sessionKey));
        dec.start({ iv: bytesToBin(makeNonce(1, seq)), additionalData: bytesToBin(makeAad(1, seq)), tagLength: 128, tag: forge.util.createBuffer(bytesToBin(tag), 'raw') });
        dec.update(forge.util.createBuffer(bytesToBin(ct), 'raw'));
        assert.equal(dec.finish(), true);
        const rSeq = ++txSeq;
        const respBytes = proto.utf8Encode(JSON.stringify({ ok: true, device: { name: 'NeoTalkie-B453' }, talk: { available: true, apiMode: 'payg', channels: [] } }));
        const enc = forge.cipher.createCipher('AES-GCM', bytesToBin(sessionKey));
        enc.start({ iv: bytesToBin(makeNonce(2, rSeq)), additionalData: bytesToBin(makeAad(2, rSeq)), tagLength: 128 });
        enc.update(forge.util.createBuffer(bytesToBin(respBytes), 'raw'));
        enc.finish();
        const outCt = binToBytes(enc.output.getBytes());
        const outTag = binToBytes(enc.mode.tag.getBytes());
        const combined = new Uint8Array(outCt.length + outTag.length);
        combined.set(outCt, 0);
        combined.set(outTag, outCt.length);
        emitTx(proto.frameMessage(proto.MSG_RESP, 0, combined, 182));
      }
    }
  };

  const sig1 = bleSyncClient.createCancelSignal();
  const p1 = bleSyncClient.pullConfig(mockWx, 'dev-race', null, sig1);
  // Wait until session 1 is parked inside getBLEDeviceCharacteristics
  await new Promise(r => setTimeout(r, 15));
  assert.equal(charCallbacks.length, 1);

  sig1.cancel();
  await assert.rejects(p1, err => err && err.cancelled === true);

  const res = await bleSyncClient.pullConfig(mockWx, 'dev-race');
  assert.equal(res.ok, true);
  assert.equal(notifyCount, 1);
  assert.equal(helloCount, 1);
});

test('startContinuousScan stop({ keepAdapter: true }) does not close Bluetooth adapter before connecting', () => {
  let closed = 0;
  let stoppedDiscovery = 0;
  const mockWx = {
    openBluetoothAdapter: ({ success }) => success({}),
    closeBluetoothAdapter: ({ complete }) => { closed++; complete?.(); },
    onBluetoothDeviceFound() {},
    offBluetoothDeviceFound() {},
    startBluetoothDevicesDiscovery: ({ success }) => success({}),
    stopBluetoothDevicesDiscovery: ({ complete }) => { stoppedDiscovery++; complete?.(); }
  };
  const scan = bleSyncClient.startContinuousScan(mockWx, {});
  scan.stop({ keepAdapter: true });
  assert.equal(stoppedDiscovery, 1);
  assert.equal(closed, 0);
});
