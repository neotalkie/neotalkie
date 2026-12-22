const { navTop } = require('../../lib/layout');
const { buildDetailView } = require('../../lib/detail');

Page({
  data: {
    navTop: 32,
    row: null,
    speakerLabel: '—',
    duration: '--',
    totalTokensText: '--',
    pipeline: []
  },
  onShow() {
    const app = getApp();
    const row = (app && app.detailRecord) || (app && app.session && app.session.detail);
    if (!row) {
      this.setData({ row: null, pipeline: [], duration: '--', totalTokensText: '--', speakerLabel: '—' });
      wx.navigateBack();
      return;
    }
    const view = buildDetailView(row);
    this.setData({
      navTop: navTop(),
      row,
      speakerLabel: view.speakerLabel,
      duration: view.duration,
      totalTokensText: view.totalTokensText,
      pipeline: view.pipeline
    });
  },
  back() {
    wx.navigateBack();
  }
});
