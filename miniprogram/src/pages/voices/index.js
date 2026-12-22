const { voices, voiceLabel, validVoice } = require('../../lib/voices');
const { preview, stopPreview } = require('../../lib/voice-preview');

Page({
  data: {
    groups: ['全部', '中文', '美式英语', '英式英语', '方言'],
    group: '全部', query: '', rows: voices, selected: '', label: '',
    playingId: '', loadingId: '', custom: ''
  },
  onLoad({ selected = '' }) {
    if (validVoice(selected)) this.setData({
      selected, label: voiceLabel(selected),
      custom: voices.some(v => v.id === selected) ? '' : selected
    });
  },
  preview,
  onHide() { stopPreview(this); },
  onUnload() { stopPreview(this); },
  search(e) { this.filter(this.data.group, e.detail.value); },
  pickGroup(e) { this.filter(e.currentTarget.dataset.group, this.data.query); },
  filter(group, query) {
    stopPreview(this);
    const q = query.trim().toLowerCase();
    const rows = voices.filter(v => (group === '全部' || v.group === group)
      && (v.name + ' ' + v.tag).toLowerCase().includes(q));
    this.setData({ group, query, rows });
  },
  choose(e) {
    const selected = e.currentTarget.dataset.id;
    this.setData({ selected, label: voiceLabel(selected), custom: '' });
  },
  inputId(e) {
    const custom = e.detail.value.trim();
    this.setData({ custom, selected: custom, label: voiceLabel(custom) });
  },
  confirm() {
    if (!validVoice(this.data.selected)) {
      wx.showToast({ title: '请选择音色或检查音色 ID', icon: 'none' });
      return;
    }
    stopPreview(this);
    this.getOpenerEventChannel().emit('voiceChosen', this.data.selected);
    wx.navigateBack();
  }
});
