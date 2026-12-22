const { voiceLabel } = require('./voices');

function formatSpeakerLabel(speaker) {
  if (!speaker) return '—';
  return voiceLabel(speaker);
}

function formatMs(ms) {
  return typeof ms === 'number' && Number.isFinite(ms) && ms >= 0 ? `${Math.round(ms)} ms` : '—';
}

function formatSeconds(ms) {
  return typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? `${(ms / 1000).toFixed(1)} s` : '—';
}

function formatChars(count) {
  return typeof count === 'number' && Number.isFinite(count) && count > 0 ? `${Math.round(count)} 字` : '—';
}

function formatCount(val) {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? String(val) : '—';
}

function buildDetailView(row) {
  const stats = (row && row.timings) || {};
  const usage = (row && row.usage) || {};
  const questionText = typeof (row && row.question) === 'string' ? row.question.trim() : '';
  const answerText = typeof (row && row.answer) === 'string' ? row.answer.trim() : '';
  const ttsChars = typeof (row && row.ttsChars) === 'number' && row.ttsChars > 0
    ? row.ttsChars
    : answerText.length;
  const searchCalls = typeof (row && row.searchCalls) === 'number' && row.searchCalls > 0
    ? row.searchCalls
    : 0;

  return {
    speakerLabel: formatSpeakerLabel(row && row.speaker),
    duration: row && row.elapsedMs > 0 ? (row.elapsedMs / 1000).toFixed(2) : '--',
    totalTokensText: usage.total_tokens == null ? '--' : String(usage.total_tokens),
    pipeline: [
      {
        id: 'asr',
        title: '语音识别 ASR',
        color: '#42b49a',
        latencyLabel: '尾延迟',
        latencyValue: formatMs(stats.asrTailMs),
        columns: 2,
        badge: '',
        metrics: [
          { name: '录音时长', value: formatSeconds(row && row.asrAudioMs) },
          { name: '识别字数', value: formatChars(questionText.length) }
        ]
      },
      {
        id: 'llm',
        title: '模型问答 LLM',
        color: '#f04e1a',
        latencyLabel: '首字',
        latencyValue: formatMs(stats.llmFirstTextMs),
        columns: 4,
        badge: searchCalls > 0 ? `联网 ${searchCalls} 次` : '',
        metrics: [
          { name: '输入', value: formatCount(usage.input_tokens) },
          { name: '输出', value: formatCount(usage.output_tokens) },
          { name: '缓存', value: formatCount(usage.cached_tokens) },
          { name: '合计', value: formatCount(usage.total_tokens) }
        ]
      },
      {
        id: 'tts',
        title: '语音合成 TTS',
        color: '#18191c',
        latencyLabel: '首包',
        latencyValue: formatMs(stats.textToAudioMs),
        columns: 2,
        badge: '',
        metrics: [
          { name: '合成字数', value: formatChars(ttsChars) },
          { name: '播报时长', value: formatSeconds(row && row.ttsAudioMs) }
        ]
      }
    ]
  };
}

module.exports = {
  formatSpeakerLabel,
  buildDetailView
};
