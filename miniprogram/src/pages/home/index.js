const journal = require('../../lib/operation-log');
const bleSync = require('../../lib/ble-sync-client');
const { validateWifiInput } = require('../../lib/ble-sync-protocol');
const management = require('../../lib/management');
const { navTop, navMetrics } = require('../../lib/layout');

const { voices, voiceLabel, validVoice } = require('../../lib/voices');
const { preview, stopPreview } = require('../../lib/voice-preview');
const defaultSpeaker = voices.find(v => v.name === '云舟').id;
const englishSpeaker = voices.find(v => v.name === 'Jamie').id;
const englishChannelName = '英语聊天';

function channelSpeaker({ speaker, name }) {
  if (validVoice(speaker)) return speaker;
  return [englishChannelName, '英语对话'].includes(name) ? englishSpeaker : defaultSpeaker;
}

const quickVoices = ['团子', '云舟', 'Jamie', 'Mel', 'Stokie'].map(name => voices.find(v => v.name === name));
const extraLabels = {};
for (const voice of voices) {
  if (!quickVoices.includes(voice)) extraLabels[voice.id] = voiceLabel(voice.id);
}

/* Agent Plan 暂停，待套餐支持 3.0 后再启用。
const apiModeOptions = [
  { id: 'agent_plan', label: 'Agent Plan' },
  { id: 'payg', label: '按量付费' }
];
*/
const paygModels = [
  { id: 'deepseek-v4-1-flash-261017', label: 'DeepSeek V4.1 Flash · 默认' },
  { id: 'deepseek-v4-pro-ga-260813', label: 'DeepSeek V4 Pro · 深度推理' },
  { id: 'doubao-seed-2-0-mini-260428', label: '豆包 2.0 Mini · 轻量低延迟' },
  { id: 'doubao-seed-2-1-lite-260915', label: '豆包 2.1 Lite · 均衡轻量' },
  { id: 'doubao-seed-2-1-pro-260915', label: '豆包 2.1 Pro · 综合能力' },
  { id: '__custom__', label: '自定义模型 ID…' }
];
/*
const planModels = [
  { id: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash · 默认' },
  { id: 'doubao-seed-2.1-lite', label: '豆包 2.1 Lite · 均衡轻量' },
  { id: 'doubao-seed-2.1-pro', label: '豆包 2.1 Pro · 综合能力' },
  paygModels[paygModels.length - 1]
];
*/
const retentionOptions = [
  { min: 0, label: '不保留' },
  { min: 3, label: '3 分钟' },
  { min: 5, label: '5 分钟' }
];
const kpis = (count = '--', delay = '--', queries = '--') => [
  { name: '对话轮次', value: String(count), unit: '轮', color: '#f04e1a' },
  { name: '平均响应', value: String(delay), unit: '秒', color: '#151618' },
  { name: '联网查询', value: String(queries), unit: '次', color: '#20518a' }
];

const NOTICE_VERSION = 2;
const NOTICE_STORAGE_KEY = 'neotalkie-notice-version';
const DEVICES_STORAGE_KEY = 'neotalkie-ble-devices';
const DRAFT_STORAGE_KEY = 'neotalkie-draft-v1';
const RECORDS_STORAGE_PREFIX = 'neotalkie-records-v1:';
const examplePrompt = '请用积极、友善的语气回答。遇到没把握的内容就承认，不要猜。尤其谨慎核实法律、健康和金融问题。';
const englishPrompt = 'Always answer in English';

function defaultIndexedChannelName(index, usedNames) {
  const primary = '频道' + (index + 1);
  if (!usedNames || !usedNames.has(primary)) return primary;
  for (let n = 1; n <= usedNames.size + 2; n++) {
    const candidate = '频道' + n;
    if (!usedNames.has(candidate)) return candidate;
  }
  return primary;
}

function dedupeChannelNames(channels, focusIndex = -1) {
  const renamed = [];
  const next = (channels || []).map(ch => ({ ...ch, name: String(ch.name || '').trim() }));

  if (focusIndex >= 0 && focusIndex < next.length) {
    const others = new Set();
    next.forEach((ch, i) => {
      if (i !== focusIndex && ch.name) others.add(ch.name);
    });
    const cur = next[focusIndex].name;
    if (!cur || others.has(cur)) {
      const fallback = defaultIndexedChannelName(focusIndex, others);
      next[focusIndex].name = fallback;
      renamed.push({ index: focusIndex, from: cur, to: fallback });
    }
  }

  const seen = new Set();
  for (let i = 0; i < next.length; i++) {
    const cur = next[i].name;
    if (!cur || seen.has(cur)) {
      const reserved = new Set(seen);
      for (let j = i + 1; j < next.length; j++) {
        if (next[j].name) reserved.add(next[j].name);
      }
      const fallback = defaultIndexedChannelName(i, reserved);
      next[i].name = fallback;
      if (!renamed.some(r => r.index === i)) renamed.push({ index: i, from: cur, to: fallback });
    }
    seen.add(next[i].name);
  }
  return { channels: next, renamed };
}

function initialChannel(id, overrides = {}) {
  return {
    id,
    name: '频道1',
    speaker: defaultSpeaker,
    contextMin: 5,
    replySeconds: 30,
    systemPrompt: examplePrompt,
    ...overrides
  };
}

function defaultChannels() {
  return [
    initialChannel('ch-01', { name: '闲聊', systemPrompt: examplePrompt }),
    initialChannel('ch-02', { name: englishChannelName, speaker: englishSpeaker, systemPrompt: englishPrompt })
  ];
}

function defaultConfig() {
  return {
    version: 0,
    apiMode: 'payg',
    model: paygModels[0].id,
    hasApiKey: false,
    hasArkApiKey: false,
    hasSpeechApiKey: false,
    activeChannelId: 'ch-01',
    channels: defaultChannels()
  };
}

// Keep credentials out of both legacy and current drafts, even after a BLE read.
function draftConfig(cfg) {
  const { version, updated, apiMode, model, activeChannelId, channels,
    hasApiKey, hasArkApiKey, hasSpeechApiKey } = cfg;
  return { version, updated, apiMode, model, activeChannelId, channels,
    hasApiKey, hasArkApiKey, hasSpeechApiKey };
}

function loadKnownDevices() {
  try {
    const raw = wx.getStorageSync(DEVICES_STORAGE_KEY);
    return Array.isArray(raw) ? raw : [];
  } catch (_) {
    return [];
  }
}

function inferDeviceProfile(profile, model) {
  if (profile === 'S1' || profile === 'M1') return profile;
  const m = String(model || '').trim().toLowerCase();
  if (m === 'ym_258') return 'S1';
  if (m === 'mx_b5') return 'M1';
  return profile || '';
}

function saveKnownDevice(dev) {
  const prev = loadKnownDevices();
  const existing = prev.find(d => d.id === dev.id) || {};
  const merged = {
    id: dev.id,
    name: dev.name || existing.name || '',
    lanKey: dev.lanKey !== undefined ? dev.lanKey : (existing.lanKey || ''),
    deviceProfile: dev.deviceProfile || existing.deviceProfile || '',
    deviceModel: dev.deviceModel || existing.deviceModel || ''
  };
  const list = prev.filter(d => d.id !== dev.id);
  list.unshift(merged);
  try { wx.setStorageSync(DEVICES_STORAGE_KEY, list.slice(0, 10)); } catch (_) {}
  return list.slice(0, 10);
}

function removeKnownDevice(id) {
  const list = loadKnownDevices().filter(d => d.id !== id);
  try { wx.setStorageSync(DEVICES_STORAGE_KEY, list); } catch (_) {}
  try { wx.removeStorageSync(RECORDS_STORAGE_PREFIX + id); } catch (_) {}
  return list;
}

function decorateRecords(rawRows) {
  const sorted = [...rawRows].sort((a, b) => (b.id || 0) - (a.id || 0));
  const seenConv = new Set();
  const followFlags = new Array(sorted.length);
  for (let i = sorted.length - 1; i >= 0; i--) {
    const r = sorted[i];
    if (typeof r.followUp === 'boolean') followFlags[i] = r.followUp;
    else followFlags[i] = !!(r.conversationId && seenConv.has(r.conversationId));
    if (r.conversationId) seenConv.add(r.conversationId);
  }
  const rows = sorted.map((r, i) => ({
    ...r,
    followUp: followFlags[i],
    time: typeof r.time === 'number' ? new Date(r.time).toLocaleString() : String(r.time || ''),
    cached: r.usage ? r.usage.cached_tokens : null,
    tokens: r.usage && r.usage.total_tokens != null ? r.usage.total_tokens : '未提供'
  }));
  const measured = rows.filter(r => r.responseMs > 0);
  const avg = measured.length ? (measured.reduce((n, r) => n + r.responseMs, 0) / measured.length / 1000).toFixed(1) : '--';
  const queries = rows.length && rows.every(r => Number.isFinite(r.searchCalls))
    ? rows.reduce((t, r) => t + r.searchCalls, 0) : '--';
  return {
    rows,
    kpis: rows.length ? kpis(rows.length, avg, queries) : kpis(),
    filterNames: ['全部', ...new Set(rows.map(r => r.channelName).filter(Boolean))]
  };
}

function miniProgramVersion() {
  try {
    const version = wx.getAccountInfoSync().miniProgram.version;
    if (version) return version;
  } catch (_) {}
  return require('../../generated/version');
}

Page({
  data: {
    tab: 'device', busy: false, connected: false, syncStatus: '', syncHint: '', syncError: '', syncErrorTitle: '', lastSyncAt: 0,
    cfg: defaultConfig(), channelCount: defaultChannels().length, selected: 0, dirty: false,
    quickVoices, extraLabels, playingId: '', loadingId: '',
    modelOptions: paygModels, modelIndex: 0, customModel: false,
    navTop: 32, navHeight: 32, menu: false, known: [], inlineScanning: false, nearbyDevices: [], inlineScanHint: '',
    radioName: '', deviceId: '', deviceProfile: '', device: null, deviceSnapshot: '', updated: '',
    wifiSsid: '', wifiPassword: '', wifiOpen: false, wifiHidden: false, wifiExpanded: false,
    arkApiKey: '', speechApiKey: '', supportsReplyLimit: true,
    tabs: [{ id: 'device', icon: 'radio', name: '配置' }, { id: 'logs', icon: 'logs', name: '记录' }],
    retentionOptions, replyLimits: [30, 60, 120],
    records: [], rawRecords: [], filtered: [], hasMoreOlder: false,
    query: '', channelFilter: '全部', filterNames: ['全部'], kpis: kpis(),
    message: '', scrollTop: 0, showNotice: false, noticeRequired: false, showGuideModal: false
  },

  onLoad() {
    const nav = navMetrics();
    this.setData({ miniProgramVersion: miniProgramVersion(), navTop: nav.top, navHeight: nav.height });
    this.loadDraft();
  },

  onShow() {
    this.visible = true;
    const nav = navMetrics();
    const accepted = Number(wx.getStorageSync(NOTICE_STORAGE_KEY) || 0) >= NOTICE_VERSION;
    if (!accepted) this.setData({ showNotice: true, noticeRequired: true });

    const app = getApp();
    let known = loadKnownDevices();
    if (app && app.selectedBleDevice) {
      const picked = app.selectedBleDevice;
      app.selectedBleDevice = null;
      known = saveKnownDevice(picked);
      this.setData({ known, navTop: nav.top, navHeight: nav.height, deviceId: picked.id, radioName: picked.name, deviceProfile: inferDeviceProfile(picked.deviceProfile, picked.deviceModel), syncHint: '已选择 ' + picked.name + '，点击上方按钮读取或同步' });
      this.loadRecordsCache(picked.id);
    } else {
      const currentId = this.data.deviceId || (known[0] && known[0].id) || '';
      const currentDev = known.find(d => d.id === currentId) || known[0] || null;
      this.setData({
        known,
        navTop: nav.top,
        navHeight: nav.height,
        deviceId: currentDev ? currentDev.id : '',
        radioName: currentDev ? currentDev.name : '',
        deviceProfile: currentDev ? inferDeviceProfile(currentDev.deviceProfile, currentDev.deviceModel) : ''
      });
      if (currentDev && !this.data.records.length) this.loadRecordsCache(currentDev.id);
    }
  },

  onHide() {
    stopPreview(this);
    this.visible = false;
    this.stopInlineScan();
    this.saveDraft();
  },
  onUnload() {
    stopPreview(this);
    this.visible = false;
    this.stopInlineScan();
  },

  openLog() {
    if (this.data.menu) this.dismissMenu();
    wx.navigateTo({ url: '/pages/log/index' });
  },
  openNotice() { this.dismissMenu(); this.setData({ showNotice: true, noticeRequired: false }); },
  openGuideModal() { this.dismissMenu(); this.setData({ showGuideModal: true }); },
  closeGuideModal() { this.setData({ showGuideModal: false }); },
  copyGuideUrl() {
    wx.setClipboardData({
      data: 'https://docs.neotalkie.com',
      success: () => {
        if (wx.showToast) wx.showToast({ title: '已复制链接', icon: 'success' });
      }
    });
  },
  tapVersion() {
    if (this._versionTapTimer) clearTimeout(this._versionTapTimer);
    this._versionTapCount = (this._versionTapCount || 0) + 1;
    if (this._versionTapCount >= 3) {
      this._versionTapCount = 0;
      this.openLog();
      return;
    }
    this._versionTapTimer = setTimeout(() => { this._versionTapCount = 0; }, 1500);
  },
  acceptNotice() { wx.setStorageSync(NOTICE_STORAGE_KEY, NOTICE_VERSION); this.setData({ showNotice: false, noticeRequired: false }); },
  closeNotice() { if (!this.data.noticeRequired) this.setData({ showNotice: false }); },
  declineNotice() {
    if (wx.exitMiniProgram) wx.exitMiniProgram({ fail: () => { if (wx.showToast) wx.showToast({ title: '需同意使用须知后方可使用', icon: 'none' }); } });
  },
  clearLocalCache() {
    if (this.data.busy) return;
    wx.showModal({
      title: '清理本地缓存',
      content: '将清除本机保存的历史蓝牙设备、草稿及本地记录，不会影响设备端已保存的数据。',
      confirmText: '确认清理',
      confirmColor: '#f04e1a',
      success: r => {
        if (!r.confirm) return;
        const prevDevices = loadKnownDevices();
        for (const d of prevDevices) {
          if (d && d.id) {
            try { wx.removeStorageSync(RECORDS_STORAGE_PREFIX + d.id); } catch (_) {}
          }
        }
        if (this.data.deviceId) {
          try { wx.removeStorageSync(RECORDS_STORAGE_PREFIX + this.data.deviceId); } catch (_) {}
        }
        try { wx.removeStorageSync(DEVICES_STORAGE_KEY); } catch (_) {}
        try { wx.removeStorageSync(DRAFT_STORAGE_KEY); } catch (_) {}
        this.recordAddress = null;
        const freshCfg = defaultConfig();
        this.setData({
          known: [],
          connected: false,
          deviceId: '',
          radioName: '',
          device: null,
          deviceSnapshot: '',
          lastSyncAt: 0,
          cfg: freshCfg,
          channelCount: freshCfg.channels.length,
          selected: 0,
          dirty: false,
          modelOptions: paygModels,
          modelIndex: 0,
          customModel: false,
          arkApiKey: '',
          speechApiKey: '',
          wifiSsid: '',
          wifiPassword: '',
          wifiOpen: false,
          wifiHidden: false,
          wifiExpanded: false,
          rawRecords: [],
          records: [],
          filtered: [],
          filterNames: ['全部'],
          kpis: kpis(),
          hasMoreOlder: false,
          query: '',
          channelFilter: '全部',
          syncHint: '',
          message: ''
        });
        if (wx.showToast) wx.showToast({ title: '已清理本地缓存', icon: 'success', duration: 1800 });
      }
    });
  },

  loadDraft() {
    try {
      const draft = wx.getStorageSync(DRAFT_STORAGE_KEY);
      if (!draft) return;
      if (!draft.cfg || draft.cfg.apiMode !== 'payg') {
        wx.removeStorageSync(DRAFT_STORAGE_KEY);
        return;
      }
      const { wifiSsid, wifiOpen, wifiHidden } = draft;
      const cfg = draftConfig(draft.cfg);
      try {
        wx.setStorageSync(DRAFT_STORAGE_KEY, { cfg, wifiSsid, wifiOpen, wifiHidden });
      } catch (_) {
        wx.removeStorageSync(DRAFT_STORAGE_KEY);
      }
      this.applyInfo(cfg);
      this.setData({
        wifiSsid: draft.wifiSsid || '',
        wifiOpen: !!draft.wifiOpen,
        wifiHidden: !!draft.wifiHidden,
        wifiExpanded: !!draft.wifiSsid
      });
    } catch (_) {}
  },

  toggleWifiCard() {
    this.setData({ wifiExpanded: !this.data.wifiExpanded });
  },

  cancelSync() {
    journal.add('本地取消同步');
    if (this.syncSignal) this.syncSignal.cancel();
    this.setData({ busy: false, syncStatus: '', syncError: '', syncErrorTitle: '' });
  },

  dismissSyncError() {
    this.setData({ syncError: '', syncErrorTitle: '' });
  },

  showSyncFailure(title, message) {
    journal.failure('小程序 · ' + title, message);
    this.setData({
      syncHint: message,
      syncErrorTitle: title,
      syncError: message
    });
  },

  formatSnapshot(device, version) {
    const parts = [];
    if (device && device.battery >= 0) parts.push('电量 ' + device.battery + '%');
    if (version > 0) parts.push('v' + version);
    if (device && device.firmware) parts.push('固件 ' + device.firmware);
    return parts.join(' · ');
  },

  saveDraft() {
    try {
      wx.setStorageSync(DRAFT_STORAGE_KEY, {
        cfg: draftConfig(this.data.cfg),
        wifiSsid: this.data.wifiSsid,
        wifiOpen: this.data.wifiOpen,
        wifiHidden: this.data.wifiHidden
      });
    } catch (_) {}
  },

  loadRecordsCache(deviceId) {
    if (!deviceId) {
      this.setData({ rawRecords: [], records: [], filtered: [], filterNames: ['全部'], kpis: kpis(), hasMoreOlder: false });
      return;
    }
    try {
      const cached = wx.getStorageSync(RECORDS_STORAGE_PREFIX + deviceId);
      if (cached && Array.isArray(cached.rows)) {
        const view = decorateRecords(cached.rows);
        this.setData({
          rawRecords: cached.rows,
          records: view.rows,
          kpis: view.kpis,
          filterNames: view.filterNames,
          hasMoreOlder: !!cached.hasMoreOlder,
          channelFilter: '全部'
        });
        this.filter();
        return;
      }
    } catch (_) {}
    this.setData({ rawRecords: [], records: [], filtered: [], filterNames: ['全部'], kpis: kpis(), hasMoreOlder: false });
  },

  saveRecordsCache(deviceId, rawRows, hasMoreOlder) {
    const byId = new Map();
    for (const r of rawRows) if (r && r.id != null) byId.set(r.id, r);
    const merged = Array.from(byId.values()).sort((a, b) => b.id - a.id).slice(0, 500);
    if (deviceId) {
      try { wx.setStorageSync(RECORDS_STORAGE_PREFIX + deviceId, { rows: merged, hasMoreOlder }); } catch (_) {}
    }
    const view = decorateRecords(merged);
    this.setData({
      rawRecords: merged,
      records: view.rows,
      kpis: view.kpis,
      filterNames: view.filterNames,
      hasMoreOlder,
      channelFilter: '全部'
    });
    this.filter();
  },

  applyInfo(cfg) {
    if (cfg.apiMode !== 'payg') throw Error('手台 apiMode 需为按量付费，请升级语音对讲应用');
    const rawChannels = cfg.channels || [];
    const isFactoryUnconfigured = cfg.version === 0
      && rawChannels.length === 1
      && !rawChannels[0].systemPrompt
      && (!rawChannels[0].name || rawChannels[0].name === '默认频道');
    const mappedChannels = isFactoryUnconfigured
      ? defaultChannels().map((ch, idx) => (idx === 0 ? {
        ...ch,
        speaker: channelSpeaker(rawChannels[0]),
        id: rawChannels[0].id || ch.id,
        contextMin: [15, 1440].includes(rawChannels[0].contextMin) ? 5 : (rawChannels[0].contextMin != null ? rawChannels[0].contextMin : ch.contextMin),
        replySeconds: rawChannels[0].replySeconds != null ? rawChannels[0].replySeconds : ch.replySeconds
      } : ch))
      : rawChannels.map(ch => ({
        ...ch,
        speaker: channelSpeaker(ch),
        contextMin: [15, 1440].includes(ch.contextMin) ? 5 : (ch.contextMin != null ? ch.contextMin : 5),
        replySeconds: ch.replySeconds != null ? ch.replySeconds : 30,
        systemPrompt: cfg.version === 0 && !ch.systemPrompt ? examplePrompt : (ch.systemPrompt || '')
      }));
    const { channels } = dedupeChannelNames(mappedChannels);
    const selected = Math.min(this.data.selected || 0, Math.max(0, channels.length - 1));
    const modelOptions = paygModels;
    const model = cfg.model || modelOptions[0].id;
    const idx = modelOptions.findIndex(m => m.id === model);
    const customModel = idx < 0 && !!model;
    const arkApiKey = cfg.arkApiKey || '';
    const speechApiKey = cfg.speechApiKey || '';
    const hasArkApiKey = !!(cfg.hasArkApiKey || arkApiKey);
    const hasSpeechApiKey = !!(cfg.hasSpeechApiKey || speechApiKey);
    const nextCfg = {
      ...draftConfig(cfg),
      model,
      channels,
      hasArkApiKey,
      hasSpeechApiKey,
      hasApiKey: hasArkApiKey && hasSpeechApiKey
    };
    this.setData({
      cfg: nextCfg,
      selected,
      modelOptions,
      modelIndex: idx >= 0 ? idx : modelOptions.length - 1,
      customModel,
      supportsReplyLimit: true,
      channelCount: channels.length,
      updated: cfg.updated ? new Date(cfg.updated).toLocaleString() : '离线编辑',
      dirty: false,
      arkApiKey,
      speechApiKey
    });
  },

  async resolveTargetDevice(signal = null) {
    this.setData({ syncStatus: '正在搜索附近手台…' });
    const list = await bleSync.scanNearby(wx, { preferredId: this.data.deviceId, timeoutMs: 4500, signal });
    if (!list.length) throw new Error('未找到附近手台，请先在手台桌面打开「网络及应用配置」页并靠近手机');
    if (this.data.deviceId) {
      const matched = list.find(d => d.deviceId === this.data.deviceId);
      if (matched) return { id: matched.deviceId, name: matched.name };
    }
    if (list.length === 1) return { id: list[0].deviceId, name: list[0].name };
    return new Promise((resolve, reject) => {
      wx.showActionSheet({
        itemList: list.slice(0, 6).map(d => d.name),
        success: r => {
          const picked = list[r.tapIndex];
          resolve({ id: picked.deviceId, name: picked.name });
        },
        fail: () => reject(new Error('已取消选择手台'))
      });
    });
  },

  async pullFromRadio(opts = {}) {
    if (this.data.busy) return;
    const skipConfirm = !!(opts && opts.skipConfirm);
    if (!skipConfirm && this.data.dirty && typeof wx.showModal === 'function') {
      const proceed = await new Promise(resolve => {
        wx.showModal({
          title: '覆盖当前未写入的修改？',
          content: '从手台读取配置将替换当前页面上尚未写入的编辑内容。',
          confirmText: '继续读取',
          confirmColor: '#f04e1a',
          success: r => resolve(!!r.confirm),
          fail: () => resolve(false)
        });
      });
      if (!proceed) return;
    }
    const signal = bleSync.createCancelSignal();
    this.syncSignal = signal;
    this.setData({ busy: true, message: '', syncHint: '', syncError: '', syncErrorTitle: '', syncStatus: '正在连接手台并读取配置…' });
    try {
      this.recordAddress = null;
      const target = (opts && opts.device) || await this.resolveTargetDevice(signal);
      if (signal.cancelled) return;
      const res = await bleSync.pullConfig(wx, target.id, s => { if (!signal.cancelled) this.setData({ syncStatus: s }); }, signal);
      if (signal.cancelled) return;
      const name = (res.device && res.device.name) || target.name;
      const deviceModel = (res.device && res.device.deviceModel) || '';
      const deviceProfile = inferDeviceProfile((res.device && res.device.deviceProfile) || target.deviceProfile || '', deviceModel);
      const ip = res.wifi && res.wifi.ip;
      this.recordAddress = management.validAddress(ip) ? { id: target.id, ip } : null;
      const lanKey = res.lanKey || '';
      const known = saveKnownDevice({ id: target.id, name, lanKey, deviceProfile, deviceModel });
      const version = res.talk && res.talk.available ? res.talk.version : 0;
      this.setData({
        known,
        connected: true,
        deviceId: target.id,
        radioName: name,
        deviceProfile,
        device: res.device || null,
        deviceSnapshot: this.formatSnapshot(res.device, version),
        lastSyncAt: Date.now(),
        wifiExpanded: !!this.data.wifiSsid,
        syncHint: ''
      });
      if (res.talk && res.talk.available) {
        this.applyInfo(res.talk);
      } else {
        this.setData({ message: '手台未安装对讲应用，仅读取到设备信息' });
      }
      this.saveDraft();
      this.loadRecordsCache(target.id);
      if (wx.showToast) wx.showToast({ title: '已读取 ' + name, icon: 'success', duration: 1800 });
    } catch (e) {
      if (!signal.cancelled) this.showSyncFailure('读取失败', e.message || '读取失败，请确认手台已打开「网络及应用配置」页');
    } finally {
      if (this.syncSignal === signal) this.syncSignal = null;
      this.setData({ busy: false, syncStatus: '' });
    }
  },

  async syncToRadio() {
    if (this.data.busy) return;
    const { cfg, arkApiKey, speechApiKey, wifiSsid, wifiPassword } = this.data;
    if (cfg.apiMode !== 'payg') {
      journal.failure('小程序', '请选择有效的接入模式');
      this.setData({ syncHint: '请选择有效的接入模式' }); return;
    }
    const trimmedArk = (arkApiKey || '').trim();
    const trimmedSpeech = (speechApiKey || '').trim();
    if (!trimmedArk && !cfg.hasArkApiKey) {
      this.showSyncFailure('无法写入', '请输入问答模型的 API Key 后再写入'); return;
    }
    if (!trimmedSpeech && !cfg.hasSpeechApiKey) {
      this.showSyncFailure('无法写入', '请输入语音服务 API Key 后再写入'); return;
    }
    let wifiPayload = null;
    const trimmedSsid = (wifiSsid || '').trim();
    if (trimmedSsid) {
      const isOpen = !wifiPassword;
      wifiPayload = { ssid: trimmedSsid, password: isOpen ? '' : wifiPassword, open: isOpen, hidden: false };
      try { validateWifiInput(wifiPayload); } catch (err) { this.showSyncFailure('Wi-Fi 参数有误', err.message); return; }
    }

    const normalized = dedupeChannelNames(cfg.channels, this.data.selected);
    const channelsToSync = normalized.channels.map(ch => ({ ...ch, speaker: channelSpeaker(ch) }));
    if (normalized.renamed.length || channelsToSync.some((ch, i) => ch.speaker !== cfg.channels[i].speaker)) {
      this.setData({ 'cfg.channels': channelsToSync });
    }

    const talkPayload = {
      apiMode: cfg.apiMode,
      model: cfg.model,
      activeChannelId: cfg.activeChannelId,
      channels: channelsToSync,
      ...(trimmedArk ? { arkApiKey: trimmedArk } : {}),
      ...(trimmedSpeech ? { speechApiKey: trimmedSpeech } : {})
    };

    const signal = bleSync.createCancelSignal();
    this.syncSignal = signal;
    this.setData({ busy: true, message: '', syncHint: '', syncError: '', syncErrorTitle: '', syncStatus: '正在搜索附近手台…' });
    try {
      const target = await this.resolveTargetDevice(signal);
      if (signal.cancelled) return;
      const res = await bleSync.pushConfig(wx, target.id, { wifi: wifiPayload, talk: talkPayload }, s => { if (!signal.cancelled) this.setData({ syncStatus: s }); }, signal);
      if (signal.cancelled) return;
      // 普通写入不返回网络状态。换网后必须重新读取，不能继续使用旧地址。
      if (wifiPayload || res.wifiStarted) this.recordAddress = null;
      const known = saveKnownDevice({ id: target.id, name: target.name, lanKey: res.lanKey || undefined });
      if (res.talk) this.applyInfo(res.talk);
      this.setData({
        known,
        deviceId: target.id,
        radioName: target.name,
        deviceSnapshot: this.formatSnapshot(this.data.device, res.talk ? res.talk.version : this.data.cfg.version),
        lastSyncAt: Date.now(),
        wifiSsid: '',
        wifiPassword: '',
        wifiExpanded: false,
        syncHint: '',
        message: ''
      });
      this.saveDraft();
      wx.showModal({ title: '配置信息已同步', showCancel: false, confirmText: '确定', confirmColor: '#f04e1a' });
    } catch (e) {
      if (!signal.cancelled) this.showSyncFailure('写入失败', e.message || '写入失败，请确认手台已打开「网络及应用配置」页');
    } finally {
      if (this.syncSignal === signal) this.syncSignal = null;
      this.setData({ busy: false, syncStatus: '' });
    }
  },

  promptRecordReconnect() {
    wx.showModal({
      title: '无法同步记录',
      content: '请确保手台亮屏并与手机连接同一 Wi-Fi。打开手台的「手机配置」，回到「传输」页点「连接」或「读取」，通过蓝牙重新获取配置。',
      confirmText: '前往传输',
      confirmColor: '#f04e1a',
      success: r => {
        if (r.confirm) this.setData({ tab: 'device', message: '' });
      }
    });
  },

  async pullNewRecords() {
    if (this.data.busy) return;
    const dev = this.data.known.find(d => d.id === this.data.deviceId);
    const address = this.recordAddress;
    if (!dev || !dev.lanKey || !address || address.id !== dev.id) {
      journal.failure('同步记录', '缺少本次读取的局域网地址或绑定信息');
      this.promptRecordReconnect();
      return;
    }
    this.setData({ busy: true, message: '', syncStatus: '正在通过局域网同步记录…' });
    let lan = null;
    try {
      journal.add('局域网同步记录', journal.device(this.data.deviceId));
      lan = await management.reconnect(address.ip, dev.lanKey, this.data.radioName || 'NeoTalkie');
      let rows = [], before = 0;
      do {
        const result = await lan.request('records', { before, limit: 50 });
        journal.add('← 局域网记录', journal.summary(result));
        rows = rows.concat(result.rows || []);
        before = result.next || 0;
      } while (before && rows.length < 100);
      this.saveRecordsCache(dev.id, rows.slice(0, 100), false);
      if (wx.showToast) wx.showToast({ title: rows.length ? ('已同步 ' + rows.length + ' 条记录') : '暂无对讲记录', icon: 'none', duration: 1800 });
    } catch (e) {
      journal.failure('局域网同步失败', e);
      if (!lan || e.connectionLost) this.promptRecordReconnect();
      else this.setData({ message: '手台读取记录失败，请稍后重试。' });
    } finally {
      if (lan) lan.close();
      this.setData({ busy: false, syncStatus: '' });
    }
  },

  async pullOlderRecords() {
    if (this.data.busy || !this.data.rawRecords.length) return;
    this.setData({ busy: true, message: '', syncStatus: '正在搜索附近手台…' });
    try {
      const target = await this.resolveTargetDevice();
      const minId = Math.min(...this.data.rawRecords.map(r => r.id || 0));
      const res = await bleSync.pullRecords(wx, target.id, { beforeId: minId, limit: 50 }, s => this.setData({ syncStatus: s }));
      const incoming = res.rows || [];
      this.saveRecordsCache(target.id, this.data.rawRecords.concat(incoming), !!res.hasMore);
      if (wx.showToast) wx.showToast({ title: incoming.length ? ('加载了 ' + incoming.length + ' 条更早记录') : '没有更早记录了', icon: 'none', duration: 1800 });
    } catch (e) {
      journal.failure('加载记录失败', e);
      this.setData({ message: e.message || '加载更早记录失败' });
    } finally {
      this.setData({ busy: false, syncStatus: '' });
    }
  },

  inputWifiSsid(e) { this.setData({ wifiSsid: e.detail.value, dirty: true }); },
  inputWifiPassword(e) { this.setData({ wifiPassword: e.detail.value, dirty: true }); },
  toggleWifiOpen(e) { this.setData({ wifiOpen: !!e.detail.value, wifiPassword: '', dirty: true }); },
  toggleWifiHidden(e) { this.setData({ wifiHidden: !!e.detail.value, dirty: true }); },

  /* Agent Plan 暂停。
  pickApiMode(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const opt = apiModeOptions[idx];
    if (!opt || opt.id === this.data.cfg.apiMode) return;
    const modelOptions = opt.id === 'agent_plan' ? planModels : paygModels;
    this.setData({ apiModeIndex: idx, modelOptions, modelIndex: 0, customModel: false, 'cfg.model': modelOptions[0].id, 'cfg.apiMode': opt.id, dirty: true });
  },
  */
  pickModel(e) {
    const idx = Number(e.detail.value);
    const opt = this.data.modelOptions[idx];
    if (!opt) return;
    if (opt.id === '__custom__') this.setData({ modelIndex: idx, customModel: true });
    else this.setData({ modelIndex: idx, customModel: false, 'cfg.model': opt.id, dirty: true });
  },
  noop() {},
  stopInlineScan(opts) {
    if (this.inlineScanHandle) {
      this.inlineScanHandle.stop(opts);
      this.inlineScanHandle = null;
    }
    if (this.data.inlineScanning) this.setData({ inlineScanning: false });
  },
  openDevicePicker() {
    this.setData({ menu: true });
    if (!this.data.inlineScanning) {
      this.scanNearbyInline();
    }
  },
  toggleMenu() {
    if (this.data.menu) this.dismissMenu();
    else this.openDevicePicker();
  },
  dismissMenu() {
    this.stopInlineScan();
    if (this.data.menu) this.setData({ menu: false });
  },
  scanNearbyInline() {
    if (this.data.busy) return;
    this.stopInlineScan();
    this.setData({ inlineScanning: true, nearbyDevices: [], inlineScanHint: '' });
    this.inlineScanHandle = bleSync.startContinuousScan(wx, {
      timeoutMs: 120000,
      onFound: found => this.setData({ nearbyDevices: found }),
      onDone: list => {
        this.inlineScanHandle = null;
        this.setData({
          inlineScanning: false,
          nearbyDevices: list,
          inlineScanHint: list.length ? '' : '未发现蓝牙设备，请确认设备已开启蓝牙并靠近手机'
        });
      },
      onError: err => {
        journal.failure('小程序 · 扫描失败', err);
        this.inlineScanHandle = null;
        this.setData({ inlineScanning: false, inlineScanHint: err.message || '蓝牙扫描失败，请检查蓝牙权限' });
      }
    });
  },
  pickNearbyDevice(e) {
    const id = e.currentTarget.dataset.id;
    const name = e.currentTarget.dataset.name;
    const deviceProfile = e.currentTarget.dataset.profile || '';
    if (!id) return;
    this.stopInlineScan({ keepAdapter: true });
    const known = saveKnownDevice({ id, name, deviceProfile });
    this.setData({ known, deviceId: id, radioName: name, deviceProfile, menu: false, syncHint: '' });
    this.loadRecordsCache(id);
    this.pullFromRadio({ skipConfirm: true, device: { id, name, deviceProfile } });
  },
  knownDevice(e) {
    this.dismissMenu();
    const dev = this.data.known.find(d => d.id === e.currentTarget.dataset.id);
    if (!dev) return;
    const deviceProfile = inferDeviceProfile(dev.deviceProfile, dev.deviceModel);
    this.setData({ connected: false, deviceId: dev.id, radioName: dev.name, deviceProfile, deviceSnapshot: '', syncHint: '' });
    this.loadRecordsCache(dev.id);
    this.pullFromRadio({ skipConfirm: true, device: { id: dev.id, name: dev.name, deviceProfile } });
  },
  removeDevice(e) {
    const id = e.currentTarget.dataset.id, name = e.currentTarget.dataset.name || '该设备';
    if (!id) return;
    wx.showModal({
      title: '删除历史设备',
      content: '确认从列表中删除「' + name + '」及本机缓存记录？',
      confirmText: '删除',
      confirmColor: '#f04e1a',
      success: r => {
        if (!r.confirm) return;
        const known = removeKnownDevice(id);
        const isCurrent = this.data.deviceId === id;
        if (this.recordAddress && this.recordAddress.id === id) this.recordAddress = null;
        const next = isCurrent ? (known[0] || null) : this.data.known.find(d => d.id === this.data.deviceId) || null;
        this.setData({
          known,
          connected: isCurrent ? false : this.data.connected,
          deviceId: next ? next.id : '',
          radioName: next ? next.name : '',
          deviceSnapshot: isCurrent ? '' : this.data.deviceSnapshot,
          syncHint: isCurrent ? '' : this.data.syncHint
        });
        if (isCurrent) this.loadRecordsCache(next ? next.id : '');
      }
    });
  },
  openBluetooth() { this.dismissMenu(); wx.navigateTo({ url: '/pages/bluetooth/index' }); },
  tab(e) { stopPreview(this); this.setData({ tab: e.currentTarget.dataset.tab }); },
  preview,
  moreVoices() {
    stopPreview(this);
    const channel = this.data.cfg.channels[this.data.selected];
    wx.navigateTo({
      url: '/pages/voices/index?selected=' + encodeURIComponent(channel.speaker || ''),
      events: { voiceChosen: id => this.selectVoice(channel.id, id) }
    });
  },
  speaker(e) {
    this.selectVoice(this.data.cfg.channels[this.data.selected].id, e.currentTarget.dataset.id);
  },
  selectVoice(channelId, id) {
    const index = this.data.cfg.channels.findIndex(ch => ch.id === channelId);
    if (index < 0 || !validVoice(id) || this.data.cfg.channels[index].speaker === id) return;
    this.setData({ ['cfg.channels[' + index + '].speaker']: id, dirty: true });
  },
  chooseFilter(e) { this.setData({ channelFilter: e.currentTarget.dataset.name }); this.filter(); },
  edit(e) {
    const field = e.currentTarget.dataset.field, value = e.detail.value;
    if (field === 'arkApiKey' || field === 'speechApiKey') {
      this.setData({ [field]: value, dirty: true });
    } else {
      this.setData({ [field === 'model' ? 'cfg.model' : 'cfg.channels[' + this.data.selected + '].' + field]: value, dirty: true });
    }
  },
  blurChannelName() {
    const { channels, renamed } = dedupeChannelNames(this.data.cfg.channels, this.data.selected);
    if (!renamed.length) return;
    const hit = renamed.find(r => r.index === this.data.selected) || renamed[0];
    this.setData({ 'cfg.channels': channels, dirty: true });
    if (wx.showToast) {
      wx.showToast({
        title: hit.from ? ('频道名不能重复，已改为' + hit.to) : ('已使用默认名称' + hit.to),
        icon: 'none',
        duration: 2000
      });
    }
  },
  channel(e) { stopPreview(this); this.setData({ selected: Number(e.currentTarget.dataset.i) }); },
  replyLimit(e) { this.setData({ ['cfg.channels[' + this.data.selected + '].replySeconds']: Number(e.currentTarget.dataset.seconds), dirty: true }); },
  pickRetention(e) { this.setData({ ['cfg.channels[' + this.data.selected + '].contextMin']: Number(e.currentTarget.dataset.min), dirty: true }); },
  add() {
    const channels = this.data.cfg.channels;
    if (channels.length >= 3) return;
    const used = new Set(channels.map(ch => String(ch.name || '').trim()).filter(Boolean));
    const name = defaultIndexedChannelName(channels.length, used);
    this.setData({ 'cfg.channels': channels.concat(initialChannel('ch-' + Date.now().toString(36), { name })), selected: channels.length, channelCount: channels.length + 1, dirty: true });
  },
  remove() {
    const cfg = this.data.cfg, rest = cfg.channels.filter((_, i) => i !== this.data.selected);
    if (!rest.length) return;
    wx.showModal({
      title: '删除这个频道？',
      content: '同步后将移除该频道，已有问答会保留。',
      success: r => {
        if (r.confirm) this.setData({ 'cfg.channels': rest, 'cfg.activeChannelId': rest.some(c => c.id === cfg.activeChannelId) ? cfg.activeChannelId : rest[0].id, selected: 0, channelCount: rest.length, dirty: true });
      }
    });
  },
  search(e) { this.setData({ query: e.detail.value }); this.filter(); },
  filter() {
    const q = this.data.query.trim().toLowerCase(), ch = this.data.channelFilter;
    this.setData({ filtered: this.data.records.filter(r => (ch === '全部' || ch === r.channelName) && ([r.topic, r.question, r.answer].join(' ')).toLowerCase().includes(q)) });
  },
  detail(e) {
    const record = this.data.records.find(r => r.id === e.currentTarget.dataset.id);
    if (!record) return;
    getApp().detailRecord = record;
    wx.navigateTo({ url: '/pages/detail/index' });
  }
});
