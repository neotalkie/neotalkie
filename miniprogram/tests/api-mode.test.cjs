const { test } = require('node:test');
const assert = require('node:assert/strict');

const loadHomePage = require('./home-page.cjs');

test('only PAYG is enabled and Agent Plan credentials are never used', t => {
  const page = loadHomePage(t);
  assert.equal(page.data.cfg.apiMode, 'payg');
  assert.equal(page.pickApiMode, undefined);
  assert.throws(() => page.applyInfo({ ...page.data.cfg, apiMode: 'agent_plan' }), /apiMode/);
  page.applyInfo({ ...page.data.cfg, agentPlanApiKey: 'fixture', apiKey: 'old' });
  assert.equal(page.data.arkApiKey, '');
  assert.equal(page.data.speechApiKey, '');
  assert.equal(page.data.cfg.hasApiKey, false);
  assert.equal(page.data.cfg.agentPlanApiKey, undefined);
  assert.deepEqual(page.data.retentionOptions.map(o => o.min), [0, 3, 5]);
});

test('home page throws when apiMode is missing or invalid', t => {
  const page = loadHomePage(t);
  const channel = { id: 'ch-01', name: '默认', speaker: 'multi_female_tuanzi_v3_uranus_bigtts', contextMin: 5, replySeconds: 30, systemPrompt: '' };
  assert.throws(
    () => page.applyInfo({ version: 1, model: 'doubao-seed-2-1-lite-260915', activeChannelId: 'ch-01', channels: [channel] }),
    /apiMode/
  );
  assert.throws(
    () => page.applyInfo({ version: 1, apiMode: 'invalid', model: 'doubao-seed-2-1-lite-260915', activeChannelId: 'ch-01', channels: [channel] }),
    /apiMode/
  );
});

test('first setup offers two default channels with editable prompts and respects a saved empty prompt', t => {
  const page = loadHomePage(t);
  assert.equal(page.data.channelCount, 2);
  assert.deepEqual(
    page.data.cfg.channels.map(ch => ({ name: ch.name, systemPrompt: ch.systemPrompt })),
    [
      {
        name: '聊天频道',
        systemPrompt: '请用积极、友善的语气回答。遇到没把握的内容就承认，不要猜。尤其谨慎核实法律、健康和金融问题。'
      },
      {
        name: '英语对话',
        systemPrompt: 'Always answer in English'
      }
    ]
  );

  const cfg = { version: 0, apiMode: 'payg', channels: [{ id: 'ch-01', name: '默认频道', systemPrompt: '' }] };
  page.applyInfo(cfg);
  assert.equal(page.data.channelCount, 2);
  assert.equal(page.data.cfg.channels[0].name, '聊天频道');
  assert.equal(
    page.data.cfg.channels[0].systemPrompt,
    '请用积极、友善的语气回答。遇到没把握的内容就承认，不要猜。尤其谨慎核实法律、健康和金融问题。'
  );
  assert.equal(page.data.cfg.channels[1].name, '英语对话');
  assert.equal(page.data.cfg.channels[1].systemPrompt, 'Always answer in English');

  page.applyInfo({ ...cfg, version: 1 });
  assert.equal(page.data.channelCount, 1);
  assert.equal(page.data.cfg.channels[0].systemPrompt, '');

  page.applyInfo({ ...cfg, channels: [{ id: 'ch-01', systemPrompt: '用英语回答' }] });
  assert.equal(page.data.channelCount, 1);
  assert.equal(page.data.cfg.channels[0].systemPrompt, '用英语回答');
});

test('new channels use indexed names and duplicate or empty channel names are renamed by index', t => {
  const page = loadHomePage(t);

  // Adding a 3rd channel gets "频道3" instead of "默认频道"
  page.add();
  assert.equal(page.data.channelCount, 3);
  assert.deepEqual(page.data.cfg.channels.map(ch => ch.name), ['聊天频道', '英语对话', '频道3']);

  // Editing channel 1 to duplicate channel 2 renames channel 1 to "频道1" on blur
  page.channel({ currentTarget: { dataset: { i: '0' } } });
  page.edit({ currentTarget: { dataset: { field: 'name' } }, detail: { value: '英语对话' } });
  page.blurChannelName();
  assert.deepEqual(page.data.cfg.channels.map(ch => ch.name), ['频道1', '英语对话', '频道3']);

  // Editing channel 3 to duplicate channel 2 renames channel 3 to "频道3" on blur
  page.channel({ currentTarget: { dataset: { i: '2' } } });
  page.edit({ currentTarget: { dataset: { field: 'name' } }, detail: { value: '英语对话' } });
  page.blurChannelName();
  assert.deepEqual(page.data.cfg.channels.map(ch => ch.name), ['频道1', '英语对话', '频道3']);

  // Clearing channel 2 name falls back to "频道2" on blur
  page.channel({ currentTarget: { dataset: { i: '1' } } });
  page.edit({ currentTarget: { dataset: { field: 'name' } }, detail: { value: '   ' } });
  page.blurChannelName();
  assert.deepEqual(page.data.cfg.channels.map(ch => ch.name), ['频道1', '频道2', '频道3']);

  // Applying a config with duplicate channel names deduplicates them by index
  page.applyInfo({
    version: 2,
    apiMode: 'payg',
    activeChannelId: 'ch-01',
    channels: [
      { id: 'ch-01', name: '聊天频道', systemPrompt: '' },
      { id: 'ch-02', name: '聊天频道', systemPrompt: '' },
      { id: 'ch-03', name: '聊天频道', systemPrompt: '' }
    ]
  });
  assert.deepEqual(page.data.cfg.channels.map(ch => ch.name), ['聊天频道', '频道2', '频道3']);
});

test('BLE key echo stays in memory and old drafts lose credentials on first load', t => {
  const page = loadHomePage(t);
  const storageKey = 'neotalkie-draft-v1';
  const keys = { apiKey: 'fixture-old', agentPlanApiKey: 'fixture-plan',
    arkApiKey: 'fixture-ark', speechApiKey: 'fixture-speech' };
  const cfg = { ...page.data.cfg, ...keys, model: 'custom-model' };
  page.applyInfo(cfg);
  page.saveDraft();
  assert.equal(page.data.arkApiKey, keys.arkApiKey);
  assert.doesNotMatch(JSON.stringify(wx.getStorageSync(storageKey)), /fixture-/);
  wx.setStorageSync(storageKey, { ...keys, cfg, wifiSsid: 'demo', wifiPassword: 'fixture-password' });
  page.onLoad();
  assert.equal(page.data.agentPlanApiKey, undefined);
  assert.equal(page.data.arkApiKey, '');
  assert.equal(page.data.speechApiKey, '');
  assert.equal(page.data.cfg.model, 'custom-model');
  assert.equal(page.data.wifiSsid, 'demo');
  assert.doesNotMatch(JSON.stringify(wx.getStorageSync(storageKey)), /fixture-/);
});
