const test = require('node:test');
const assert = require('node:assert/strict');
const loadHomePage = require('./home-page.cjs');

test('the expanded notice requires fresh consent once and remains available for review', t => {
  const page = loadHomePage(t);
  wx.setStorageSync('neotalkie-notice-version', 1);
  page.onShow();
  page.closeNotice();
  assert.equal(page.data.showNotice, true);
  assert.equal(page.data.noticeRequired, true);
  page.acceptNotice();
  page.onShow();
  assert.equal(page.data.showNotice, false);
  page.openNotice();
  assert.equal(page.data.showNotice, true);
  assert.equal(page.data.noticeRequired, false);
  page.closeNotice();
  assert.equal(page.data.showNotice, false);
});
