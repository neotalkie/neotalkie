// Module lifetime only. Store formatted diagnostics, never the BLE objects themselves.
const rows = [];
let serial = 0;
let run = 0;
function add(label, detail = '', failed = false, verbose = false) {
  const now = new Date();
  const pad = n => ('0' + n).slice(-2);
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map(pad).join(':')
    + '.' + ('00' + now.getMilliseconds()).slice(-3);
  rows.push({ id: ++serial, time, label, detail: String(detail).slice(0, 220), failed, verbose });
  if (rows.length > 500) rows.shift();
}

function errorText(err) {
  if (!err) return '未知错误';
  const code = [err.errCode, err.errno, err.code].filter(Number.isFinite).join('/');
  const msg = String(err.errMsg || err.message || err)
    .replace(/\s+/g, ' ')
    .replace(/(?:["']?(?:\w*key|password|ssid|token|prompt|question|answer|authorization|密码|密钥)["']?\s*[:=]|Bearer\s+|sk-).*/gi, '***')
    .replace(/(?:[a-f\d]{2}:){5}[a-f\d]{2}|[a-z\d_-]{32,}|\b(?:\d{1,3}\.){3}\d{1,3}\b/gi, '***')
    .trim();
  return (code + ' ' + msg).trim().slice(0, 160);
}

function failure(label, err) { add(label, errorText(err), true); }
function device(id) { return '#' + String(id || '').replace(/[^a-z0-9]/gi, '').slice(-4); }
function found(list, batch, log) {
  const items = list.slice(0, 5).map(d => device(d.deviceId) + ' ' + (d.RSSI == null ? '--' : d.RSSI) + 'dBm');
  log('收到广播', '本批' + batch + ' · 匹配' + list.length + ' ' + items.join(' / '));
}

// Only permit known metadata across the decrypted payload boundary.
function summary(data) {
  const parts = [];
  for (const key of ['ok','wifiStarted','afterId','beforeId','limit','next','hasMore']) {
    if (typeof data[key] === 'boolean' || Number.isFinite(data[key])) parts.push(key + '=' + data[key]);
  }
  if (/^(idle|pending|connecting|connected|auth_failed|timeout|failed|cancelled|starting|scanning|associating|obtaining_ip)$/.test(data.state)) parts.push(data.state);
  if (Number.isInteger(data.diag)) {
    const d = data.diag;
    const phase = ['', '开启Wi-Fi', '写入配置', '扫描热点', '关联热点', '认证', '获取IP', '等待网络', '未连接'][d & 255];
    const flags = (d >>> 8) & 255;
    const signal = (d >>> 16) & 255;
    parts.push('diag=' + d);
    if (phase) parts.push(phase);
    if (flags & 2) parts.push('2.4GHz');
    if (flags & 4) parts.push('5GHz');
    if (signal) parts.push('-' + signal + 'dBm');
    if (flags & 64) parts.push('认证被拒');
    if (!(flags & 1) && (flags & 128)) parts.push('未找到目标热点');
  }
  if (data.error) parts.push(errorText(data.error));
  const { device: radio, talk, wifi } = data;
  if (radio) {
    if (/^(S1|M1|B5|mx_b5)$/i.test(radio.deviceProfile)) parts.push(radio.deviceProfile);
    if (/^[\d.v-]{1,20}$/.test(radio.firmware)) parts.push('固件' + radio.firmware);
  }
  if (wifi && wifi.ssid && wifi.connected == null) parts.push('下发 Wi-Fi 设置');
  if (talk) {
    if (talk.available === false) parts.push('对讲不可用');
    if (talk.apiMode === 'payg') parts.push(talk.apiMode);
    if (Number.isFinite(talk.version)) parts.push('v' + talk.version);
    if (Array.isArray(talk.channels)) parts.push(talk.channels.length + '频道');
    const keys = ['arkApiKey','speechApiKey'].filter(k => talk[k]);
    if (keys.length) parts.push('含密钥 ' + keys.map(k => k.replace('ApiKey','')).join('/'));
  }
  if (Array.isArray(data.rows)) parts.push(data.rows.length + '条');
  return parts.join(' ');
}

function trace(action, args) {
  const prefix = '#' + (++run) + ' ';
  const log = (label, detail, failed, verbose) => add(prefix + label, detail, failed, verbose);
  log(action, args);
  function call(wx, name, options = {}) {
    const start = Date.now();
    const input = [];
    for (const k of ['timeout','mtu','writeType','state','length']) {
      if (options[k] != null) input.push(k + '=' + options[k]);
    }
    if (options.services) input.push('服务过滤 641f2000');
    if (options.characteristicId) input.push(options.characteristicId.slice(0, 8));
    const writing = name === 'writeBLECharacteristicValue';
    if (!writing) log('→ ' + name, input.join(' '), false, true);
    const fail = err => {
      log('× ' + name, errorText(err) + ' ' + (Date.now() - start) + 'ms', true);
      if (options.fail) options.fail(err);
    };
    try {
      wx[name]({ ...options, fail, success(result) {
        if (!writing) {
          const res = result || {};
          const list = res.services || res.characteristics;
          const output = list ? list.length + '项 ' + list.slice(0, 8).map(x => String(x.uuid).slice(0, 8)).join(' ')
            : res.mtu ? 'mtu=' + res.mtu : 'ok';
          const verbose = /^(close|stop|getRandomValues)/.test(name);
          log('← ' + name, output + ' ' + (Date.now() - start) + 'ms', false, verbose);
        }
        if (options.success) options.success(result);
      } });
    } catch (err) {
      log('× ' + name, errorText(err), true);
      throw err;
    }
  }
  return { log, call };
}

function snapshot(all = true) {
  const list = rows.slice().reverse();
  if (all) return list;
  // Collapse consecutive identical polls only in the screenshot view.
  const result = [];
  for (const row of list) {
    if (row.verbose) continue;
    const prev = result[result.length - 1];
    if (prev && prev.label === row.label && prev.detail === row.detail && row.label.endsWith('← wifi_status')) {
      prev.count = (prev.count || 1) + 1;
    } else {
      result.push({ ...row });
    }
  }
  return result;
}
module.exports = { add, failure, device, found, trace, summary, errorText, snapshot };
