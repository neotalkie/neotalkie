const journal = require('../../lib/operation-log');

function environment() {
  const parts = [];
  try {
    const info = wx.getAccountInfoSync().miniProgram;
    parts.push(info.envVersion, info.version);
  } catch (_) {}
  try {
    const device = wx.getDeviceInfo();
    parts.push(device.model, device.system);
  } catch (_) {}
  try {
    const app = wx.getAppBaseInfo();
    parts.push('微信 ' + app.version, '基础库 ' + app.SDKVersion);
  } catch (_) {}
  return parts.filter(Boolean).join(' · ');
}

Page({
  data: { rows: [], all: false },
  onShow() { this.refresh(); },
  toggle() { this.render(!this.data.all); },
  refresh() {
    this.setData({ environment: environment(), date: new Date().toLocaleDateString() });
    this.render(this.data.all);
  },
  render(all) {
    this.setData({ rows: journal.snapshot(all), all });
  }
});
