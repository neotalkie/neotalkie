const { voices } = require('./voices');

// Each page owns at most one player. Ignore late callbacks from a previous clip.
function stopPreview(page) {
  const player = page.previewPlayer;
  if (!player) return;
  page.previewPlayer = null;
  clearTimeout(page.previewTimeout);
  player.destroy();
  page.setData({ playingId: '', loadingId: '' });
}

function preview(e) {
  const id = e.currentTarget.dataset.id;
  const same = this.data.playingId === id || this.data.loadingId === id;
  stopPreview(this);
  const voice = voices.find(v => v.id === id);
  if (same || !voice) return;
  const fail = () => {
    stopPreview(this);
    wx.showToast({ title: '试听加载失败，请稍后重试', icon: 'none' });
  };
  try {
    const player = this.previewPlayer = wx.createInnerAudioContext();
    this.setData({ loadingId: id });
    const active = fn => () => { if (this.previewPlayer === player) fn(); };
    this.previewTimeout = setTimeout(active(fail), 12000);
    player.onPlay(active(() => {
      clearTimeout(this.previewTimeout);
      this.setData({ loadingId: '', playingId: id });
    }));
    player.onEnded(active(() => stopPreview(this)));
    player.onStop(active(() => stopPreview(this)));
    player.onError(active(fail));
    player.src = voice.sample;
    player.play();
  } catch (_) { fail(); }
}

module.exports = { preview, stopPreview };
