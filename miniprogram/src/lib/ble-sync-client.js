const journal = require('./operation-log');
const {
  SERVICE, RX_CHAR, TX_CHAR,
  MSG_HELLO_REQ, MSG_HELLO_RESP, MSG_REQ, MSG_RESP,
  MIN_CHUNK, MAX_CHUNK,
  frameMessage, MessageReassembler, createSyncCrypto
} = require('./ble-sync-protocol');
const { mergeDevices } = require('./devices');

let activeSession = null;

function createCancelSignal() {
  const listeners = new Set();
  return {
    cancelled: false,
    cancel() {
      if (this.cancelled) return;
      this.cancelled = true;
      for (const fn of Array.from(listeners)) {
        try { fn(); } catch (_) {}
      }
      listeners.clear();
    },
    onCancel(fn) {
      if (this.cancelled) {
        try { fn(); } catch (_) {}
        return () => {};
      }
      listeners.add(fn);
      return () => listeners.delete(fn);
    }
  };
}

function cancelledError() {
  const err = new Error('已取消');
  err.cancelled = true;
  return err;
}

function promisify(call, wx, method, opts = {}, { timeoutMs = 0, signal = null } = {}) {
  if (signal && signal.cancelled) return Promise.reject(cancelledError());
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer = null;
    let offCancel = null;
    const cleanup = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      if (offCancel) { offCancel(); offCancel = null; }
    };
    const done = (fn, val) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn(val);
    };
    if (signal && typeof signal.onCancel === 'function') {
      offCancel = signal.onCancel(() => done(reject, cancelledError()));
    }
    if (timeoutMs > 0) {
      timer = setTimeout(() => done(reject, new Error(method + ' 超时')), timeoutMs);
    }
    call(wx, method, {
      ...opts,
      success: res => done(resolve, res),
      fail: err => done(reject, new Error((err && err.errMsg) || '蓝牙操作失败'))
    });
  });
}

function delay(ms, signal = null) {
  if (signal && signal.cancelled) return Promise.reject(cancelledError());
  return new Promise((resolve, reject) => {
    let offCancel = null;
    const timer = setTimeout(() => {
      if (offCancel) offCancel();
      resolve();
    }, ms);
    if (signal && typeof signal.onCancel === 'function') {
      offCancel = signal.onCancel(() => {
        clearTimeout(timer);
        reject(cancelledError());
      });
    }
  });
}

function friendlyBleError(err) {
  const msg = String((err && err.message) || (err && err.errMsg) || err || '');
  if (/10001|not available|adapter/i.test(msg)) return '请先打开手机蓝牙并允许微信使用蓝牙';
  if (/10012|timeout|超时/i.test(msg)) return '连接超时，请确认手台已打开「手机配置」页';
  if (/10003|connect/i.test(msg)) return '蓝牙连接失败，请将手机靠近手台重试';
  if (/no service|10004/i.test(msg)) return '手台蓝牙服务刷新中，请重新点击连接（若刚用过蓝牙音箱请稍候重试）';
  if (/未找到/.test(msg)) return msg;
  return msg || '蓝牙同步失败，请重试';
}

function getRandomBytes(wx, len, call) {
  return new Promise((resolve, reject) => {
    if (typeof wx.getRandomValues === 'function') {
      call(wx, 'getRandomValues', {
        length: len,
        success: res => resolve(new Uint8Array(res.randomValues)),
        fail: err => reject(new Error((err && err.errMsg) || '随机数获取失败'))
      });
    } else if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint8Array(len);
      crypto.getRandomValues(buf);
      resolve(buf);
    } else {
      reject(new Error('当前环境不支持安全随机数'));
    }
  });
}

async function scanNearby(wx, { preferredId = '', timeoutMs = 4500, onFound, signal = null } = {}) {
  const { log, call } = journal.trace('扫描', timeoutMs + 'ms' + (preferredId ? ' 优先' + journal.device(preferredId) : ''));
  let found = [];
  let listener = null;
  try {
    await promisify(call, wx, 'openBluetoothAdapter', {}, { timeoutMs: 5000, signal });
  } catch (e) {
    if (e && e.cancelled) throw e;
    throw new Error(friendlyBleError(e));
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    let settleTimer = null;
    let offCancel = null;
    const finish = (list, err) => {
      if (settled) return;
      settled = true;
      if (offCancel) { offCancel(); offCancel = null; }
      const isCancelled = !!(err && err.cancelled);
      log(isCancelled ? '取消扫描' : '扫描结束', list.length + '台', !isCancelled && !list.length);
      clearTimeout(maxTimer);
      clearTimeout(settleTimer);
      if (listener) wx.offBluetoothDeviceFound(listener);
      call(wx, 'stopBluetoothDevicesDiscovery', { complete() {} });
      if (err) {
        call(wx, 'closeBluetoothAdapter', { complete() {} });
        reject(err);
      } else {
        resolve(list);
      }
    };

    if (signal && typeof signal.onCancel === 'function') {
      offCancel = signal.onCancel(() => finish([], cancelledError()));
    }
    if (signal && signal.cancelled) {
      finish([], cancelledError());
      return;
    }

    listener = ev => {
      found = mergeDevices(found, ev.devices || []);
      journal.found(found, (ev.devices || []).length, log);
      if (onFound) onFound(found);
      if (preferredId && found.some(d => d.deviceId === preferredId)) {
        finish(found);
        return;
      }
      if (found.length === 1 && !settleTimer) {
        settleTimer = setTimeout(() => finish(found), 900);
      }
    };
    const maxTimer = setTimeout(() => finish(found), timeoutMs);
    wx.onBluetoothDeviceFound(listener);
    call(wx, 'startBluetoothDevicesDiscovery', {
      services: [SERVICE],
      allowDuplicatesKey: false,
      fail: err => finish([], new Error(friendlyBleError(err)))
    });
  });
}

async function withBleSession(wx, deviceId, onStatus, action, fn, externalSignal = null) {
  if (activeSession) activeSession.cancel();
  const sessionSignal = createCancelSignal();
  const sessionToken = { cancel: () => sessionSignal.cancel() };
  activeSession = sessionToken;
  const offExternal = externalSignal && typeof externalSignal.onCancel === 'function'
    ? externalSignal.onCancel(() => sessionSignal.cancel())
    : null;
  if (externalSignal && externalSignal.cancelled) sessionSignal.cancel();

  const { log, call } = journal.trace(action, journal.device(deviceId));
  let connected = false;
  let valueListener = null;
  let cryptoSession = null;
  const reassembler = new MessageReassembler();
  let pendingResolve = null;
  let pendingReject = null;
  let pendingTimer = null;

  const clearPending = () => {
    clearTimeout(pendingTimer);
    pendingTimer = null;
    pendingResolve = null;
    pendingReject = null;
  };

  const offSessionCancel = sessionSignal.onCancel(() => {
    if (valueListener) {
      wx.offBLECharacteristicValueChange(valueListener);
      valueListener = null;
    }
    if (pendingReject) pendingReject(cancelledError());
  });

  const waitMessage = (expectedType, timeoutMs = 15000) => new Promise((resolve, reject) => {
    if (sessionSignal.cancelled) { reject(cancelledError()); return; }
    clearPending();
    log('等待响应', 'type=' + expectedType + ' ' + timeoutMs + 'ms', false, true);
    pendingResolve = msg => {
      clearPending();
      if (msg.type !== expectedType) reject(new Error('蓝牙响应类型不匹配'));
      else resolve(msg);
    };
    pendingReject = err => {
      clearPending();
      reject(err);
    };
    pendingTimer = setTimeout(() => {
      log('响应超时', '已收 ' + reassembler.offset + '/' + reassembler.expected + 'B', true);
      if (pendingReject) pendingReject(new Error('等待手台响应超时'));
    }, timeoutMs);
  });

  const callBle = (method, opts = {}, timeoutMs = 10000) => promisify(call, wx, method, opts, { timeoutMs, signal: sessionSignal });

  try {
    const randomSeed = await getRandomBytes(wx, 32, call);
    if (sessionSignal.cancelled) throw cancelledError();
    cryptoSession = createSyncCrypto(() => randomSeed);

    try { await callBle('openBluetoothAdapter', {}, 5000); } catch (e) { if (e && e.cancelled) throw e; }
    if (onStatus && !sessionSignal.cancelled) onStatus('正在连接手台…');
    await callBle('createBLEConnection', { deviceId, timeout: 10000 }, 12000);
    connected = true;

    let chunkLimit = MIN_CHUNK;
    if (typeof wx.setBLEMTU === 'function') {
      try {
        const res = await callBle('setBLEMTU', { deviceId, mtu: 240 }, 3000);
        if (res && res.mtu) chunkLimit = Math.max(MIN_CHUNK, Math.min(MAX_CHUNK, res.mtu - 3));
      } catch (e) { if (e && e.cancelled) throw e; }
    }

    // Discover service and characteristics preserving exact UUID casing (important on iOS).
    // When iOS previously bonded with the handset in Bluetooth Speaker mode (CTKD), CoreBluetooth
    // may initially return a stale empty GATT cache ("onBluetoothServicesDiscovered no service")
    // until the handset's GATT Service Changed (0x2A05) pulse flushes it. Retry and reconnect
    // automatically so users never need to manually forget the device in iOS Settings.
    let svc = null;
    let lastServiceErr = null;
    const retryDelays = [650, 300, 800];
    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
      try {
        const { services } = await callBle('getBLEDeviceServices', { deviceId }, 8000);
        svc = (services || []).find(s => String(s.uuid).toLowerCase() === SERVICE);
        if (svc) break;
        lastServiceErr = new Error('未找到手台蓝牙同步服务，请确认手台固件已升级');
      } catch (err) {
        if (err && err.cancelled) throw err;
        lastServiceErr = err;
        const msg = String((err && err.message) || (err && err.errMsg) || err || '');
        if (!/no service|10004/i.test(msg)) throw err;
      }
      if (attempt < retryDelays.length) {
        log('服务重试', (attempt + 1) + '/3 ' + retryDelays[attempt] + 'ms');
        if (onStatus && !sessionSignal.cancelled) onStatus('正在刷新蓝牙服务…');
        if (attempt === 1) {
          // Force a clean BLE reconnect after the handset's Service Changed pulse.
          await new Promise(resolve => call(wx, 'closeBLEConnection', { deviceId, complete: resolve }));
          connected = false;
          await delay(retryDelays[attempt], sessionSignal);
          await callBle('createBLEConnection', { deviceId, timeout: 10000 }, 12000);
          connected = true;
          await delay(500, sessionSignal);
        } else {
          await delay(retryDelays[attempt], sessionSignal);
        }
      }
    }
    if (!svc) throw lastServiceErr || new Error('未找到手台蓝牙同步服务，请确认手台固件已升级');

    const { characteristics } = await callBle('getBLEDeviceCharacteristics', { deviceId, serviceId: svc.uuid }, 8000);
    const rxChar = (characteristics || []).find(c => String(c.uuid).toLowerCase() === RX_CHAR);
    const txChar = (characteristics || []).find(c => String(c.uuid).toLowerCase() === TX_CHAR);
    if (!rxChar || !txChar) throw new Error('手台固件版本不匹配，请升级手台固件');

    // Query single-packet ATT payload limit after service discovery (when iOS MTU exchange has settled).
    // Use writeNoResponse because on iOS writeType:'write' returns 512 (long/prepared write max),
    // which exceeds ATT_MTU - 3 and causes CoreBluetooth to send Prepare Write requests rejected by the radio.
    if (typeof wx.getBLEMTU === 'function') {
      try {
        const res = await callBle('getBLEMTU', { deviceId, writeType: 'writeNoResponse' }, 3000);
        if (res && res.mtu) chunkLimit = Math.max(MIN_CHUNK, Math.min(MAX_CHUNK, res.mtu - 3));
      } catch (e) { if (e && e.cancelled) throw e; }
    }

    let received = 0;
    valueListener = ev => {
      if (sessionSignal.cancelled) return;
      if (ev.deviceId !== deviceId || String(ev.characteristicId).toLowerCase() !== TX_CHAR) return;
      try {
        received++;
        const msg = reassembler.feed(new Uint8Array(ev.value));
        if (msg) {
          log('← 手台', 'type=' + msg.type + ' flags=' + msg.flags + ' ' + msg.payload.length + 'B/' + received + '帧', false, true);
          received = 0;
          if (pendingResolve) pendingResolve(msg);
        }
      } catch (err) {
        log('组帧失败', '第' + received + '帧 ' + journal.errorText(err), true);
        if (pendingReject) pendingReject(err);
      }
    };
    wx.onBLECharacteristicValueChange(valueListener);
    await callBle('notifyBLECharacteristicValueChange', {
      deviceId,
      serviceId: svc.uuid,
      characteristicId: txChar.uuid,
      state: true
    }, 8000);
    await delay(80, sessionSignal);

    const writeFrames = async frames => {
      log('→ 写入 641f2010', frames.length + '帧 上限' + chunkLimit + 'B write', false, true);
      let sent = 0;
      for (const frame of frames) {
        const buf = frame.buffer.slice(frame.byteOffset, frame.byteOffset + frame.byteLength);
        await callBle('writeBLECharacteristicValue', {
          deviceId,
          serviceId: svc.uuid,
          characteristicId: rxChar.uuid,
          value: buf,
          writeType: 'write'
        }, 8000).catch(err => {
          if (!err || !err.cancelled) {
            log('写入失败', '第' + (sent + 1) + '/' + frames.length + '帧 ' + buf.byteLength + 'B', true);
          }
          throw err;
        });
        sent++;
      }
    };

    // 1-RTT zero-interaction X25519 handshake
    if (onStatus && !sessionSignal.cancelled) onStatus('正在建立加密通道…');
    const helloWait = waitMessage(MSG_HELLO_RESP, 8000);
    await writeFrames(frameMessage(MSG_HELLO_REQ, 0, cryptoSession.clientPublic(), chunkLimit));
    const helloResp = await helloWait;
    cryptoSession.finishHello(helloResp.payload);
    log('加密握手成功');

    const rpc = {
      async call(payload, timeoutMs = 20000) {
        log('→ ' + payload.op, journal.summary(payload), false, payload.op === 'wifi_status');
        const ct = cryptoSession.encryptRequest(payload);
        const respWait = waitMessage(MSG_RESP, timeoutMs);
        await writeFrames(frameMessage(MSG_REQ, 0, ct, chunkLimit));
        const respMsg = await respWait;
        const result = cryptoSession.decryptResponse(respMsg.payload, respMsg.flags);
        log('← ' + payload.op, journal.summary(result), result.ok === false || ['auth_failed','failed','timeout','cancelled'].includes(result.state));
        return result;
      }
    };

    const result = await fn(rpc);
    log(action + ' 完成');
    return result;
  } catch (err) {
    if (err && err.cancelled) {
      log(action + ' 已取消');
      throw err;
    }
    log(action + ' 失败', journal.errorText(err), true);
    throw new Error(friendlyBleError(err));
  } finally {
    offSessionCancel();
    if (offExternal) offExternal();
    clearPending();
    if (cryptoSession) cryptoSession.destroy();
    if (valueListener) wx.offBLECharacteristicValueChange(valueListener);
    if (activeSession === sessionToken) {
      activeSession = null;
      if (connected) {
        call(wx, 'closeBLEConnection', { deviceId, complete() {} });
      }
      call(wx, 'closeBluetoothAdapter', { complete() {} });
    }
  }
}

async function pullConfig(wx, deviceId, onStatus, signal = null) {
  return withBleSession(wx, deviceId, onStatus, 'pull_config', async rpc => {
    if (onStatus) onStatus('正在读取手台配置…');
    const res = await rpc.call({ op: 'pull_config' });
    if (!res.ok) throw new Error(res.error || '读取配置失败');
    return res;
  }, signal);
}

async function pushConfig(wx, deviceId, { wifi, talk }, onStatus, signal = null) {
  return withBleSession(wx, deviceId, onStatus, 'push_config', async rpc => {
    if (onStatus) onStatus('正在同步配置到手台…');
    const req = { op: 'push_config' };
    if (talk) req.talk = talk;
    if (wifi) req.wifi = wifi;
    const res = await rpc.call(req, 20000);
    if (!res.ok) throw new Error(res.error || '写入配置失败');

    return res;
  }, signal);
}

async function pullRecords(wx, deviceId, { afterId = 0, beforeId = 0, limit = 50 } = {}, onStatus, signal = null) {
  return withBleSession(wx, deviceId, onStatus, 'pull_records', async rpc => {
    if (onStatus) onStatus('正在拉取对讲记录…');
    const res = await rpc.call({ op: 'pull_records', afterId, beforeId, limit }, 30000);
    if (!res.ok) throw new Error(res.error || '拉取记录失败');
    return res;
  }, signal);
}

function startContinuousScan(wx, { timeoutMs = 120000, onFound, onDone, onError } = {}) {
  let found = [];
  let listener = null;
  let timer = null;
  const { log, call } = journal.trace('持续扫描', timeoutMs + 'ms');
  let stopped = false;
  let keptAdapter = false;

  const stop = (silent = false, { keepAdapter = false } = {}) => {
    if (stopped) return;
    log(silent ? '停止扫描' : '扫描到期', found.length + '台', !silent && !found.length);
    stopped = true;
    keptAdapter = keepAdapter;
    clearTimeout(timer);
    if (listener) wx.offBluetoothDeviceFound(listener);
    listener = null;
    call(wx, 'stopBluetoothDevicesDiscovery', { complete() {} });
    if (!keepAdapter) call(wx, 'closeBluetoothAdapter', { complete() {} });
    if (!silent && onDone) onDone(found);
  };

  call(wx, 'openBluetoothAdapter', {
    success: () => {
      if (stopped) { if (!keptAdapter) call(wx, 'closeBluetoothAdapter', { complete() {} }); return; }
      listener = ev => {
        if (stopped) return;
        found = mergeDevices(found, ev.devices || []);
        journal.found(found, (ev.devices || []).length, log);
        if (onFound) onFound(found);
      };
      wx.onBluetoothDeviceFound(listener);
      call(wx, 'startBluetoothDevicesDiscovery', {
        services: [SERVICE],
        allowDuplicatesKey: false,
        success: () => {
          if (stopped) { stop(true); return; }
          timer = setTimeout(() => stop(false), timeoutMs);
        },
        fail: err => {
          stop(true);
          if (onError) onError(new Error(friendlyBleError(err)));
        }
      });
    },
    fail: err => {
      stopped = true;
      if (onError) onError(new Error(friendlyBleError(err)));
    }
  });

  return { stop: opts => stop(true, opts) };
}

module.exports = { scanNearby, startContinuousScan, pullConfig, pushConfig, pullRecords, friendlyBleError, createCancelSignal };
