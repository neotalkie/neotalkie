// A single non-connectable advertisement carries the handset number and Wi-Fi IPv4.
// WeChat may expose a different deviceId on each platform. Only the LAN binding authenticates it.
const PREFIX = '7d92e3b1-6f41-4c10-8101-';
function addressOf(devices, name) {
  if (!/^NeoTalkie-[0-9a-f]{4}$/i.test(name)) return null;
  const marker = PREFIX + name.slice(-4).toLowerCase();
  for (const device of devices) {
    for (const uuid of device.advertisServiceUUIDs || []) {
      const value = String(uuid).toLowerCase();
      if (!value.startsWith(marker)) continue;
      const ip = value.slice(marker.length);
      if (!/^[0-9a-f]{8}$/.test(ip)) continue;
      const octets = ip.match(/../g).map(byte => parseInt(byte, 16));
      if (octets[0] > 0 && octets[0] < 224) return octets.join('.');
    }
  }
  return null;
}

// WeChat has one Bluetooth adapter per mini-program. Finish releasing the previous
// scan before a new automatic scan or the explicit provisioning page acquires it.
let pending = Promise.resolve();
function enqueue(action) {
  pending = pending.then(action).catch(() => {});
}
function call(method, options = {}) {
  return new Promise((resolve, reject) => wx[method]({...options, success:resolve, fail:reject}));
}
function scan(name) {
  let finished = false, opened = false, listening = false, started = false;
  let resolveAddress, rejectAddress;
  const result = new Promise((resolve, reject) => { resolveAddress = resolve; rejectAddress = reject; });
  const timer = setTimeout(() => finish(null, '请点亮手台，并确认手机与手台连接同一 Wi-Fi。'), 10000);
  const found = event => {
    const address = addressOf(event.devices || [], name);
    if (address) finish(address);
  };
  function finish(address, message) {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    if (listening) wx.offBluetoothDeviceFound(found);
    enqueue(async () => {
      try { if (started) await call('stopBluetoothDevicesDiscovery'); }
      finally { if (opened) await call('closeBluetoothAdapter'); }
    });
    if (address) resolveAddress(address);
    else rejectAddress(new Error(message));
  }
  enqueue(async () => {
    if (finished) return;
    try {
      await call('openBluetoothAdapter');
      opened = true;
      if (finished) return;
      wx.onBluetoothDeviceFound(found);
      listening = true;
      await call('startBluetoothDevicesDiscovery', {allowDuplicatesKey:true});
      started = true;
    } catch (e) {
      finish(null, '请开启手机蓝牙并允许微信发现设备后重试。');
    }
  });
  return {result, cancel:() => finish(null, '已停止查找')};
}
module.exports = {addressOf, scan, idle:() => pending};
