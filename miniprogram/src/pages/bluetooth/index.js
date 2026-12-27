const journal = require('../../lib/operation-log');
const { mergeDevices } = require('../../lib/devices');
const { SERVICE } = require('../../lib/ble-sync-protocol');
const { navTop } = require('../../lib/layout');

Page({
  data: {
    navTop: 32,
    selectedId: '',
    scanning: false,
    status: '先在手台桌面打开「手机配置」，再点击下方扫描。',
    devices: [],
    result: ''
  },
  onLoad() {
    this.generation = 0;
    this.visible = true;
  },
  onShow() {
    this.visible = true;
    if (typeof wx.getMenuButtonBoundingClientRect === 'function') this.setData({ navTop: navTop() });
    this.start();
  },
  onHide() { this.visible = false; this.stop(); },
  onUnload() { this.visible = false; this.stop(); },
  back() { wx.navigateBack(); },
  stopScan() {
    clearTimeout(this.timer);
    if (this.listener) wx.offBluetoothDeviceFound(this.listener);
    this.listener = null;
    wx.stopBluetoothDevicesDiscovery({ complete() {} });
  },
  stop() {
    this.generation++;
    this.stopScan();
    wx.closeBluetoothAdapter({ complete() {} });
    this.setData({ scanning: false });
  },
  pick(e) {
    const id = e.currentTarget.dataset.id;
    const name = e.currentTarget.dataset.name;
    if (!id) return;
    const found = this.data.devices.find(d => d.deviceId === id);
    const deviceProfile = (found && found.deviceProfile) || '';
    this.stop();
    const app = getApp();
    if (app) app.selectedBleDevice = { id, name, deviceProfile };
    wx.navigateBack();
  },
  start() {
    if (this.data.scanning) return;
    const generation = ++this.generation;
    const active = () => this.visible && generation === this.generation;
    this.setData({ selectedId: '', scanning: true, devices: [], result: '', status: '正在检查手机蓝牙…' });
    const { call, log } = journal.trace('独立扫描', '10000ms');
    call(wx, 'openBluetoothAdapter', {
      success: () => {
        if (!active()) { wx.closeBluetoothAdapter({ complete() {} }); return; }
        this.listener = event => {
          if (!active()) return;
          const devices = mergeDevices(this.data.devices, event.devices || []);
          journal.found(devices, (event.devices || []).length, log);
          this.setData({ devices });
        };
        wx.onBluetoothDeviceFound(this.listener);
        call(wx, 'startBluetoothDevicesDiscovery', {
          services: [SERVICE],
          allowDuplicatesKey: false,
          success: () => {
            if (!active()) return;
            this.setData({ status: '正在查找附近的手台…' });
            this.timer = setTimeout(() => {
              if (!active()) return;
              log('扫描到期', this.data.devices.length + '台', !this.data.devices.length);
              this.stopScan();
              this.setData({
                scanning: false,
                status: this.data.devices.length ? '点击与手台编号相同的设备即可返回同步。' : '没有找到设备。请打开手台「手机配置」后重新扫描。'
              });
            }, 10000);
          },
          fail: error => this.fail(error, active)
        });
      },
      fail: error => this.fail(error, active)
    });
  },
  fail(error, active) {
    if (!active()) return;
    this.stop();
    journal.failure('小程序 · 扫描失败', error);
    const code = error && error.errCode ? ' (' + error.errCode + ')' : '';
    this.setData({ status: '无法开启蓝牙，请检查系统蓝牙与微信蓝牙权限' + code, result: '' });
  }
});
