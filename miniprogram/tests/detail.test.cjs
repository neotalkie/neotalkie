const test = require('node:test');
const assert = require('node:assert/strict');
const { formatSpeakerLabel, buildDetailView } = require('../src/lib/detail.js');

test('formatSpeakerLabel hides raw speaker IDs for known voices', () => {
  assert.equal(formatSpeakerLabel('multi_female_tuanzi_v3_uranus_bigtts'), '团子（中文 · 通用）');
  assert.equal(formatSpeakerLabel('multi_male_jamie_v3_uranus_bigtts'), 'Jamie（美式英语 · 通用、教学）');
  assert.equal(formatSpeakerLabel('custom_voice_id'), 'custom_voice_id');
  assert.equal(formatSpeakerLabel(''), '—');
  assert.equal(formatSpeakerLabel(null), '—');
});

test('buildDetailView produces three-stage ASR/LLM/TTS latency and usage breakdown', () => {
  const view = buildDetailView({
    speaker: 'multi_female_tuanzi_v3_uranus_bigtts',
    elapsedMs: 30380,
    question: '儿童学游泳一般是从什么样的泳姿开始比较合适？',
    answer: '儿童学游泳，一般先从自由泳开始最合适。',
    asrAudioMs: 3240,
    ttsChars: 20,
    ttsAudioMs: 6500,
    searchCalls: 1,
    timings: {
      asrTailMs: 240,
      llmFirstTextMs: 931,
      textToAudioMs: 582
    },
    usage: {
      input_tokens: 690,
      output_tokens: 89,
      cached_tokens: 0,
      total_tokens: 779
    }
  });

  assert.equal(view.speakerLabel, '团子（中文 · 通用）');
  assert.equal(view.duration, '30.38');
  assert.equal(view.totalTokensText, '779');
  assert.equal(view.pipeline.length, 3);

  const [asr, llm, tts] = view.pipeline;
  assert.equal(asr.id, 'asr');
  assert.equal(asr.latencyValue, '240 ms');
  assert.deepEqual(asr.metrics, [
    { name: '录音时长', value: '3.2 s' },
    { name: '识别字数', value: '22 字' }
  ]);

  assert.equal(llm.id, 'llm');
  assert.equal(llm.latencyValue, '931 ms');
  assert.equal(llm.badge, '联网 1 次');
  assert.deepEqual(llm.metrics, [
    { name: '输入', value: '690' },
    { name: '输出', value: '89' },
    { name: '缓存', value: '0' },
    { name: '合计', value: '779' }
  ]);

  assert.equal(tts.id, 'tts');
  assert.equal(tts.latencyValue, '582 ms');
  assert.deepEqual(tts.metrics, [
    { name: '合成字数', value: '20 字' },
    { name: '播报时长', value: '6.5 s' }
  ]);
});

test('buildDetailView handles legacy records without ASR/TTS audio duration fields', () => {
  const view = buildDetailView({
    speaker: 'multi_female_stokie_v3_uranus_bigtts',
    elapsedMs: 12000,
    question: '你好',
    answer: '你好呀！',
    timings: { asrTailMs: 180 },
    usage: {}
  });

  assert.equal(view.speakerLabel, 'Stokie（英式英语 · 陪聊）');
  assert.equal(view.totalTokensText, '--');
  assert.deepEqual(view.pipeline[0].metrics, [
    { name: '录音时长', value: '—' },
    { name: '识别字数', value: '2 字' }
  ]);
  assert.equal(view.pipeline[1].badge, '');
  assert.deepEqual(view.pipeline[2].metrics, [
    { name: '合成字数', value: '4 字' },
    { name: '播报时长', value: '—' }
  ]);
});
