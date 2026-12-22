let cachedNavTop = 0;

function navTop() {
  try {
    const capsule = wx.getMenuButtonBoundingClientRect && wx.getMenuButtonBoundingClientRect();
    if (capsule && Number.isFinite(capsule.top) && capsule.top >= 20 && capsule.top <= 100) {
      cachedNavTop = capsule.top;
      return cachedNavTop;
    }
  } catch (_) {}
  return cachedNavTop || 32;
}

module.exports = { navTop };
