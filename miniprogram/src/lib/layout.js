let cachedNavTop = 0;
let cachedNavHeight = 0;

function navMetrics() {
  try {
    const capsule = wx.getMenuButtonBoundingClientRect && wx.getMenuButtonBoundingClientRect();
    if (capsule && Number.isFinite(capsule.top) && capsule.top >= 20 && capsule.top <= 120) {
      cachedNavTop = capsule.top;
    }
    if (capsule && Number.isFinite(capsule.height) && capsule.height >= 24 && capsule.height <= 48) {
      cachedNavHeight = capsule.height;
    }
  } catch (_) {}
  return {
    top: cachedNavTop || 32,
    height: cachedNavHeight || 32
  };
}

function navTop() {
  return navMetrics().top;
}

module.exports = { navTop, navMetrics };
