/**
 * Mock data for 「喂喂有回音」 Mobile Companion Prototype
 */

export const DEFAULT_SYSTEM_PROMPT = "请用积极、友善的语气回答。遇到没把握的内容就承认，不要猜。尤其谨慎核实法律、健康和金融问题。";

export const NEW_CHANNEL_TEMPLATES = [
  {
    name: "户外向导",
    speakerId: "云舟",
    contextMin: 3,
    systemPrompt:
      "你是户外徒步对讲向导。优先播报天气变化、路线海拔与应急建议，语速清晰，每条回复控制在三句以内。",
  },
  {
    name: "英语陪练",
    speakerId: "云舟",
    contextMin: 5,
    systemPrompt:
      "你是随身英语口语陪练。先用自然简短的英语回应，再补充一句中文纠错或地道表达，每次播报不超过十五秒。",
  },
];

export const INITIAL_DEVICES = [
  {
    id: "ww-a4f2",
    bleName: "NeoTalkie-A4F2",
    online: true,
    battery: 78,
    firmware: "v0.1.2",
    serialNumber: "NT26A4F20189",
    configVersion: 4,
    configUpdatedAt: "2026-11-25 21:40",
    config: {
      llmModel: "doubao-pro-32k",
      apiKeyMasked: "ww_live_••••••••8a4f",
      channels: [
        {
          id: "ch-01",
          name: "聊天频道",
          speakerId: "团子",
          contextMin: 5,
          systemPrompt: DEFAULT_SYSTEM_PROMPT,
        },
        {
          id: "ch-02",
          name: "英语对话",
          speakerId: "团子",
          contextMin: 5,
          systemPrompt: "Always answer in English",
        },
      ],
    },
  },
  {
    id: "ww-8c19",
    bleName: "NeoTalkie-8C19",
    online: false,
    battery: 34,
    firmware: "v0.1.2",
    serialNumber: "NT268C190042",
    configVersion: 1,
    configUpdatedAt: "2026-11-24 19:05",
    config: {
      llmModel: "deepseek-v3",
      apiKeyMasked: "",
      channels: [
        {
          id: "ch-01",
          name: "默认频道",
          speakerId: "云舟",
          contextMin: 3,
          systemPrompt:
            "你是户外徒步对讲向导。优先播报天气变化、路线海拔与应急建议，语速清晰，每条回复控制在三句以内。",
        },
      ],
    },
  },
];

export const BLE_DISCOVERABLE = [
  {
    bleName: "NeoTalkie-3E7B",
    status: "待配网",
    pairCode: "482 915",
    recommended: true,
  },
  {
    bleName: "NeoTalkie-9D04",
    status: "待配网",
    pairCode: "731 048",
    recommended: false,
  },
  {
    bleName: "NeoTalkie-A4F2",
    status: "已添加",
    pairCode: "110 526",
    recommended: false,
    bound: true,
  },
];

export const MOCK_WIFI_LIST = [
  { ssid: "Studio-Lab-2.4G", secured: true, band: "2.4G" },
  { ssid: "HomeMesh_IoT", secured: true, band: "2.4G" },
  { ssid: "FieldRouter_01", secured: true, band: "2.4G" },
  { ssid: "Workshop_Guest", secured: false, band: "2.4G" },
];

// Offline layout fixtures: five quick picks and examples from the voice library.
export const SPEAKER_PRESETS = [
  ["团子", "中文 · 通用"], ["云舟", "中文 · 通用"],
  ["Jamie", "美式英语 · 通用、教学"], ["Mel", "美式英语 · 教学"],
  ["Stokie", "英式英语 · 陪聊"], ["Tobias", "英式英语 · 有声阅读"],
  ["Hank", "美式英语 · 教学"], ["粤语小洁", "香港粤语 · 趣味口音"],
].map(([name, tag]) => ({ id: name, name, tag }));

export const LLM_MODELS = [
  { id: "doubao-pro-32k", label: "Doubao Pro 32K · 低延迟" },
  { id: "deepseek-v3", label: "DeepSeek V3 · 深度推理" },
  { id: "qwen-plus", label: "Qwen Plus · 综合均衡" },
];

export const LOG_CHANNEL_TABS = [
  { id: "all", label: "全部" },
  { id: "ch-01", code: "CH01", label: "默认频道" },
  { id: "ch-02", code: "CH02", label: "户外向导" },
  { id: "ch-03", code: "CH03", label: "英语陪练" },
];

export const INITIAL_LOG_SESSIONS = [
  {
    id: "sess-042",
    code: "#042",
    deviceId: "ww-a4f2",
    dateGroup: "今天",
    timeRange: "15:24 – 15:28",
    channelId: "ch-01",
    channelCode: "CH01",
    channelName: "默认频道",
    model: "doubao-pro-32k",
    speaker: "小禾",
    turns: [
      {
        id: "t-421",
        round: 1,
        time: "15:24:18",
        topic: "上海晚间降雨",
        txText: "上海今天傍晚会下雨吗？我准备骑车回去。",
        rxText:
          "上海今天傍晚六点前以多云为主，降雨概率不到百分之二十。但七点后风力会加大，建议你早点出发并带一件防风外套。",
        webSearch: true,
        status: "ok",
        latency: { asr: 175, search: 390, ttft: 220, llm: 480, tts: 195 },
        tokens: { prompt: 412, completion: 58, cached: 128, total: 470 },
      },
      {
        id: "t-422",
        round: 2,
        time: "15:25:02",
        topic: "日落时间",
        txText: "那顺便告诉我现在日落是几点。",
        rxText: "今天上海日落时间是十七点零四分，大约还有一个半小时天黑。",
        webSearch: true,
        status: "ok",
        latency: { asr: 140, search: 260, ttft: 165, llm: 340, tts: 150 },
        tokens: { prompt: 518, completion: 32, cached: 380, total: 550 },
      },
      {
        id: "t-423",
        round: 3,
        time: "15:28:46",
        topic: "电池充电",
        txText: "帮我记住，回家后把 18650 电池和手台一起充上电。",
        rxText: "好的，已记在本轮对话里。回家记得同时给 18650 电池和手台充电。",
        webSearch: false,
        status: "ok",
        latency: { asr: 190, search: 0, ttft: 180, llm: 390, tts: 175 },
        tokens: { prompt: 586, completion: 36, cached: 492, total: 622 },
      },
    ],
  },
  {
    id: "sess-041",
    code: "#041",
    deviceId: "ww-a4f2",
    dateGroup: "今天",
    timeRange: "11:08 – 11:10",
    channelId: "ch-02",
    channelCode: "CH02",
    channelName: "户外向导",
    model: "doubao-pro-32k",
    speaker: "电台",
    turns: [
      {
        id: "t-411",
        round: 1,
        time: "11:08:11",
        topic: "大雾辨路",
        txText: "徒步时如果突然起大雾看不清路标，第一步该做什么？",
        rxText:
          "立刻停在原路线原地等待，不要凭感觉抄近道。先打开离线轨迹确认当前位置，再开启头灯频闪和保温层，等能见度恢复或沿原路慢退。",
        webSearch: false,
        status: "ok",
        latency: { asr: 210, search: 0, ttft: 240, llm: 520, tts: 230 },
        tokens: { prompt: 268, completion: 68, cached: 120, total: 336 },
      },
      {
        id: "t-412",
        round: 2,
        time: "11:09:42",
        topic: "户外保暖",
        txText: "如果体温开始下降怎么快速保暖？",
        rxText:
          "先换掉贴身湿衣服，套上防风壳和急救毯减少风寒失温，同时喝温水并补充高热量食物，不要直接饮酒取暖。",
        webSearch: false,
        status: "ok",
        latency: { asr: 184, search: 0, ttft: 195, llm: 430, tts: 198 },
        tokens: { prompt: 362, completion: 54, cached: 290, total: 416 },
      },
    ],
  },
  {
    id: "sess-040",
    code: "#040",
    deviceId: "ww-a4f2",
    dateGroup: "昨天",
    timeRange: "21:40 – 21:42",
    channelId: "ch-03",
    channelCode: "CH03",
    channelName: "英语陪练",
    model: "deepseek-v3",
    speaker: "轻快",
    turns: [
      {
        id: "t-401",
        round: 1,
        time: "21:40:33",
        topic: "英语表达",
        txText: "我想用英文说这个对讲机的信号非常稳定，怎么说更地道？",
        rxText:
          "可以说 The signal on this radio is rock solid，或者说 Loud and clear，这是无线电通话里最常见的表达。",
        webSearch: false,
        status: "ok",
        latency: { asr: 185, search: 0, ttft: 210, llm: 450, tts: 205 },
        tokens: { prompt: 245, completion: 49, cached: 96, total: 294 },
      },
    ],
  },
  {
    id: "sess-039",
    code: "#039",
    deviceId: "ww-a4f2",
    dateGroup: "昨天",
    timeRange: "18:15",
    channelId: "ch-01",
    channelCode: "CH01",
    channelName: "默认频道",
    model: "doubao-pro-32k",
    speaker: "小禾",
    turns: [
      {
        id: "t-391",
        round: 1,
        time: "18:15:09",
        txText: "（未识别到有效语音）",
        rxText: "说话太短，请按住 PTT 超过 1 秒后再松开发送。",
        webSearch: false,
        status: "warn",
        latency: { asr: 95, search: 0, ttft: 0, llm: 0, tts: 0 },
        tokens: { prompt: 0, completion: 0, cached: 0, total: 0 },
      },
    ],
  },
];

export const SIMULATED_PTT_SAMPLES = [
  {
    txText: "帮我查一下 433 兆赫兹民用对讲免执照功率上限是多少？",
    rxText:
      "国内公众对讲机工作在 409 兆赫兹频段，发射功率上限为 0.5 瓦。433 兆赫兹属于业余无线电频段，使用需要考取操作证并办理电台执照。",
    webSearch: true,
    latency: { asr: 168, search: 340, ttft: 190, llm: 460, tts: 188 },
    tokens: { prompt: 465, completion: 64, cached: 140, total: 529 },
  },
  {
    txText: "手台电量剩百分之二十还能待机多久？",
    rxText:
      "按当前息屏四十秒与中等音量估算，百分之二十电量还可以纯待机约三小时，或连续对话约二十五分钟。",
    webSearch: false,
    latency: { asr: 152, search: 0, ttft: 170, llm: 380, tts: 165 },
    tokens: { prompt: 318, completion: 46, cached: 120, total: 364 },
  },
];
