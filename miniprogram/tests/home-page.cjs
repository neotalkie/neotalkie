function loadHomePage(t) {
  let spec;
  const storage = new Map();
  const app = {};
  global.wx = {
    getStorageSync: k => storage.get(k) ?? '',
    setStorageSync: (k, v) => storage.set(k, v),
    removeStorageSync: k => storage.delete(k),
    showToast() {},
    getMenuButtonBoundingClientRect: () => ({ top: 32 })
  };
  global.getApp = () => app;
  global.Page = p => { spec = p; };
  const pagePath = require.resolve('../src/pages/home/index.js');
  delete require.cache[pagePath];
  require(pagePath);
  t.after(() => {
    delete global.wx;
    delete global.getApp;
    delete global.Page;
    delete require.cache[pagePath];
  });
  const page = {
    ...spec,
    data: JSON.parse(JSON.stringify(spec.data)),
    setData(values, cb) {
      for (const [k, v] of Object.entries(values)) {
        const chMatch = k.match(/^cfg\.channels\[(\d+)\]\.(.+)$/);
        if (chMatch) {
          const idx = Number(chMatch[1]);
          const field = chMatch[2];
          const channels = this.data.cfg.channels.slice();
          channels[idx] = { ...channels[idx], [field]: v };
          this.data.cfg = { ...this.data.cfg, channels };
        } else if (k.startsWith('cfg.')) {
          const field = k.slice(4);
          this.data.cfg = { ...this.data.cfg, [field]: v };
        } else {
          this.data[k] = v;
        }
      }
      if (cb) cb();
    }
  };
  return page;
}

module.exports = loadHomePage;
