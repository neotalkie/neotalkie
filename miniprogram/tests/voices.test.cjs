const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadHomePage = require('./home-page.cjs');
const { voices, validVoice, voiceLabel } = require('../src/lib/voices');
const yunzhou = 'multi_male_m191_v3_uranus_bigtts';
const jamie = 'multi_male_jamie_v3_uranus_bigtts';
const ble = require('../src/lib/ble-sync-client');

test('official 3.0 voices have unique IDs and language and scene labels', () => {
  assert.equal(new Set(voices.map(v => v.id)).size, 67);
  assert.equal(voices.length, 67);
  for (const v of voices) {
    assert.ok(validVoice(v.id) && v.name && v.language && v.scene);
    assert.ok(voiceLabel(v.id).includes(v.tag));
  }
  assert.ok(!validVoice('zh_female_vv_uranus_bigtts'));
  assert.ok(!validVoice('multi_female_test_v3_uranus_bigtts/../'));
});

test('default channels use Yunzhou and Jamie and allow independent overrides', async t => {
  const p = loadHomePage(t);
  p.add();
  assert.deepEqual(p.data.cfg.channels.map(ch => ch.speaker), [yunzhou, jamie, yunzhou]);
  p.channel({ currentTarget: { dataset: { i: 1 } } });
  assert.deepEqual(p.data.quickVoices.map(v => v.name), ['团子', '云舟', 'Jamie', 'Mel', 'Stokie']);
  const id = p.data.quickVoices[0].id;
  p.speaker({ currentTarget: { dataset: { id } } });
  assert.deepEqual(p.data.cfg.channels.map(ch => ch.speaker), [yunzhou, id, yunzhou]);
  p.applyInfo({ ...p.data.cfg, version: 1, hasArkApiKey: true, hasSpeechApiKey: true });
  assert.equal(p.data.cfg.channels[1].speaker, id);
  p.resolveTargetDevice = async () => ({ id: 'a', name: 'test' });
  wx.showModal = () => {};
  const push = t.mock.method(ble, 'pushConfig', async () => ({ ok: true }));
  await p.syncToRadio();
  const { talk } = push.mock.calls[0].arguments[2];
  assert.deepEqual(talk.channels.map(ch => ch.speaker), [yunzhou, id, yunzhou]);
});

test('factory setup and legacy drafts fill missing voices without replacing saved choices', t => {
  const p = loadHomePage(t);
  p.applyInfo({ ...p.data.cfg, version: 0, channels: [{ id: 'ch-01', name: '默认频道' }] });
  assert.deepEqual(p.data.cfg.channels.map(ch => ch.speaker), [yunzhou, jamie]);
  const saved = voices.find(v => v.name === 'Tobias').id;
  const channels = ['', 'zh_female_vv_uranus_bigtts', saved].map((speaker, i) => ({
    id: 'ch-' + i, name: '频道' + i, speaker
  }));
  wx.setStorageSync('neotalkie-draft-v1', { cfg: { ...p.data.cfg, version: 1, channels } });
  p.loadDraft();
  assert.deepEqual(p.data.cfg.channels.map(ch => ch.speaker), [yunzhou, yunzhou, saved]);
});

test('writing fills missing voices and sends two PAYG keys', async t => {
  const p = loadHomePage(t);
  p.resolveTargetDevice = async () => ({ id: 'a', name: 'test' });
  p.data.arkApiKey = 'fixture-ark';
  p.data.speechApiKey = 'fixture-speech';
  p.data.cfg.channels[0].speaker = '';
  p.data.cfg.channels[1].speaker = 'zh_female_vv_uranus_bigtts';
  wx.showModal = () => {};
  const push = t.mock.method(ble, 'pushConfig', async () => ({ ok: true }));
  await p.syncToRadio();
  const { talk } = push.mock.calls[0].arguments[2];
  assert.equal(talk.apiMode, 'payg');
  assert.equal(talk.arkApiKey, 'fixture-ark');
  assert.equal(talk.speechApiKey, 'fixture-speech');
  assert.ok(!('agentPlanApiKey' in talk));
  assert.deepEqual(talk.channels.map(ch => ch.speaker), [yunzhou, jamie]);
});

test('only More navigates, filtering and pending choices do not edit the channel', t => {
  const p = loadHomePage(t);
  let nav, spec, returned = false;
  wx.navigateTo = options => { nav = options; };
  wx.navigateBack = () => { returned = true; };
  p.speaker({ currentTarget: { dataset: { id: p.data.quickVoices[0].id } } });
  assert.equal(nav, undefined);
  p.moreVoices();
  assert.match(nav.url, /^\/pages\/voices\/index\?selected=/);
  global.Page = page => { spec = page; };
  require('../src/pages/voices/index');
  spec.setData = values => Object.assign(spec.data, values);
  spec.getOpenerEventChannel = () => ({ emit: (event, value) => nav.events[event](value) });
  spec.onLoad({ selected: p.data.quickVoices[0].id });
  spec.pickGroup({ currentTarget: { dataset: { group: '英式英语' } } });
  assert.deepEqual(spec.data.rows.map(v => v.name).sort(), ['Stokie', 'Tobias']);
  spec.search({ detail: { value: 'tobi' } });
  assert.equal(spec.data.rows.length, 1);
  const id = spec.data.rows[0].id;
  spec.choose({ currentTarget: { dataset: { id } } });
  assert.notEqual(p.data.cfg.channels[0].speaker, id);
  spec.confirm();
  assert.ok(returned);
  assert.equal(p.data.cfg.channels[0].speaker, id);
  assert.match(p.data.extraLabels[id], /Tobias/);
  assert.equal(p.data.cfg.channels[1].speaker, jamie);
});

test('samples use public media, never change selection and release old players', t => {
  const p = loadHomePage(t);
  assert.equal(new Set(voices.map(v => v.sample)).size, 67);
  for (const v of voices) assert.match(v.sample, /^https:\/\/portal\.volccdn\.com\/.*\.(mp3|wav)$/);
  const players = [];
  wx.createInnerAudioContext = () => {
    const player = {
      onPlay(fn) { this.start = fn; }, onError(fn) { this.error = fn; },
      onEnded(fn) { this.end = fn; }, onStop(fn) { this.stop = fn; },
      play() { this.start(); }, destroy() { this.destroyed = true; }
    };
    players.push(player);
    return player;
  };
  const play = i => p.preview({ currentTarget: { dataset: { id: voices[i].id } } });
  play(0);
  play(1);
  assert.ok(players[0].destroyed);
  players[0].end();
  assert.equal(p.data.playingId, voices[1].id);
  assert.equal(p.data.cfg.channels[0].speaker, yunzhou);
  play(1);
  assert.ok(players[1].destroyed);
  play(2);
  players[2].error();
  assert.equal(p.data.playingId, '');
  play(3);
  p.onHide();
  assert.ok(players[3].destroyed);
});
