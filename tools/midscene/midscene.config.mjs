import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { AndroidAgent, agentFromAdbDevice } from '@midscene/android';
import { defineNode, z } from '@midscene/test';
import { defineFileSetup, defineTestProject } from '@midscene/test/config';
import { createMidsceneNodes } from '@midscene/test/midscene';

const components = {
  launcher: 'com.neotalkie.launcher/com.neotalkie.device.HomeActivity',
  talk: 'com.neotalkie.talk/com.neotalkie.device.MainActivity',
  btspeaker: 'com.neotalkie.btspeaker/com.neotalkie.audiolink.AudioLinkActivity',
  lanlink: 'com.neotalkie.lanlink/.LanVoiceActivity',
  settings: 'com.android.settings/.Settings',
};
const run = promisify(execFile);
const talkPackage = components.talk.split('/')[0];
const talkPhaseLabels = {
  idle: '新对话',
  listening: '正在听',
  recognizing: '识别中',
  thinking: '思考中',
  searching: '联网查询',
  synthesizing: '合成中',
  speaking: '正在回答',
  finished: '回答结束',
  error: '连接失败',
  nospeech: '没听清',
  tooShort: '说话太短',
  unconfigured: '待配置',
  recordCheck: '录音检查',
  playbackCheck: '回放检查',
  checkDone: '检查完成',
  checkFailed: '检查失败',
  clearFailed: '清除失败',
  busy: '暂不可用',
  followup: '继续追问',
  offline: '网络未连接',
};
const deviceKeys = [
  'DPAD_UP',
  'DPAD_DOWN',
  'DPAD_CENTER',
  'ENTER',
  'MENU',
  'BACK',
  'F1',
  'F7',
  'F8',
  'VOLUME_DOWN',
];
const fileSetup = defineFileSetup({
  name: 'mx_b5',
  async setup({ env, onTeardown }) {
    const serial = env.ANDROID_DEVICE_ID;
    if (!serial) throw new Error('Set ANDROID_DEVICE_ID to the target ADB serial');
    const adb = (...args) => run('adb', ['-s', serial, ...args], {
      encoding: 'buffer', timeout: 8000,
    });
    const agent = await agentFromAdbDevice(serial);
    const context = { adb, agent };
    onTeardown(async () => {
      try {
        if (context.offlineTalk) {
          await adb('shell', 'am', 'force-stop', talkPackage);
          await adb('shell', 'run-as', talkPackage, 'rm', '-f',
            'files/offline-scenario.tmp', 'files/offline-scenario.json',
            'files/offline-snapshot.json', 'files/offline-snapshot.json.bak');
        }
      } finally {
        await agent.destroy();
      }
    });
    agent.interface.screenshotBase64 = async () => {
      if (!context.frame) throw new Error('Capture a verified foreground frame first');
      return context.frame;
    };
    return context;
  },
});

async function capture(context, app, expectActivity) {
  const component = components[app];
  const packageName = component.split('/')[0];
  const { stdout: activities } = await context.adb('shell', 'dumpsys', 'activity', 'activities');
  const resumed = activities.toString().split('\n').find(line => /mResumedActivity|topResumedActivity/.test(line));
  if (!resumed?.includes(packageName + '/')) {
    throw new Error(`Expected ${packageName} in foreground. Observed ${resumed?.trim() ?? 'no resumed Activity'}`);
  }
  if (expectActivity && !resumed.includes(expectActivity)) {
    throw new Error(`Expected Activity ${expectActivity} in foreground. Observed ${resumed.trim()}`);
  }
  const { stdout } = await context.adb('exec-out', 'screencap', '-p');
  const screenshot = sharp(stdout);
  const { width, height } = await screenshot.metadata();
  if (height > width) screenshot.rotate(270);
  context.frame = (await screenshot.png().toBuffer()).toString('base64');
}

const openApp = defineNode({
  name: 'radio.open',
  stringInputKey: 'app',
  inputSchema: z.strictObject({
    app: z.enum(Object.keys(components)),
    waitMs: z.number().int().min(0).max(5000).optional(),
  }),
  async execute({ context, input }) {
    context.frame = undefined;
    await context.adb('shell', 'input', 'keyevent', '224');
    const { stdout } = await context.adb('shell', 'am', 'start', '-W', '-n', components[input.app]);
    if (!stdout.toString().includes('Status: ok')) throw new Error(stdout.toString());
    await delay(input.waitMs ?? 400);
    await capture(context, input.app);
  },
});

const pressKey = defineNode({
  name: 'radio.key',
  inputSchema: z.strictObject({
    app: z.enum(Object.keys(components)),
    key: z.enum(deviceKeys),
    expectApp: z.enum(Object.keys(components)).optional(),
    expectActivity: z.string().optional(),
    waitMs: z.number().int().min(0).max(5000).optional(),
  }),
  async execute({ context, input }) {
    await context.adb('shell', 'input', 'keyevent', 'KEYCODE_' + input.key);
    await delay(input.waitMs ?? 450);
    await capture(context, input.expectApp ?? input.app, input.expectActivity);
  },
});

// Keep full screenshots in the local report. Only send the volume strip
// for pages that can display a live LAN confirmation code or device name.
const footerOnly = defineNode({
  name: 'radio.footerOnly',
  inputSchema: z.strictObject({}),
  async execute({ context }) {
    const screenshot = sharp(Buffer.from(context.frame, 'base64'));
    const { width, height } = await screenshot.metadata();
    const top = Math.ceil(height * 83 / 128);
    context.frame = (await screenshot.extract({
      left: 0, top, width, height: height - top,
    }).png().toBuffer()).toString('base64');
  },
});

async function requestTalk(context, action) {
  const id = randomUUID();
  const payload = JSON.stringify({ ...action, id });
  const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
  // This Android 5.1 shell has echo but no printf and does not close piped stdin.
  const script = `echo ${quote(payload)} > files/offline-scenario.tmp`
    + ' && mv files/offline-scenario.tmp files/offline-scenario.json';
  await context.adb('shell', `run-as ${talkPackage} sh -c ${quote(script)}`);
  if (action.action === 'setup') {
    await context.adb('shell', 'input', 'keyevent', '224');
    await context.adb('shell', 'am', 'start', '-W', '-n', components.talk);
  }
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const result = await context.adb('shell', 'run-as', talkPackage, 'cat', 'files/offline-snapshot.json')
      .catch(() => null);
    const raw = result?.stdout.toString().trim();
    if (raw?.startsWith('{')) {
      const snapshot = JSON.parse(raw);
      if (snapshot.id === id) {
        if (snapshot.error) throw new Error(snapshot.error);
        return snapshot;
      }
    }
    await delay(75);
  }
  throw new Error('Timed out waiting for the debug Talk scenario response');
}

const expectedTalk = z.strictObject({
  phase: z.enum(Object.keys(talkPhaseLabels)),
  channel: z.string().optional(),
  recording: z.boolean().optional(),
  hasContext: z.boolean().optional(),
  topic: z.string().optional(),
  contextTurns: z.number().int().optional(),
  continued: z.boolean().optional(),
  interruptedContext: z.boolean().optional(),
  captureLimited: z.boolean().optional(),
  playbackLimited: z.boolean().optional(),
  outputBytes: z.number().int().optional(),
  replySeconds: z.number().int().optional(),
  scrolled: z.boolean().optional(),
});

const talkStep = defineNode({
  name: 'talk.step',
  inputSchema: z.strictObject({
    action: z.discriminatedUnion('type', [
      z.strictObject({ type: z.literal('setup'), channels: z.number().int().min(1).max(3) }),
      z.strictObject({ type: z.literal('ptt'), down: z.boolean() }),
      z.strictObject({ type: z.literal('key'), key: z.enum(deviceKeys) }),
      z.strictObject({ type: z.literal('event'), event: z.string() }),
      z.strictObject({ type: z.literal('network'), online: z.boolean() }),
      z.strictObject({ type: z.literal('probe') }),
    ]),
    expect: expectedTalk,
  }),
  async execute({ context, input }) {
    const { action, expect } = input;
    context.frame = undefined;
    if (action.type === 'setup') {
      context.offlineTalk = true;
      await context.adb('shell', 'am', 'force-stop', talkPackage);
    } else if (!context.offlineTalk) {
      throw new Error('Run a Talk scenario setup before driving the app');
    }
    if (action.type === 'key') {
      await requestTalk(context, { action: 'probe' });
      await context.adb('shell', 'input', 'keyevent', 'KEYCODE_' + action.key);
    }
    const request = {
      action: action.type === 'key' ? 'probe' : action.type,
      channelCount: action.channels,
      down: action.down,
      event: action.event,
      online: action.online,
    };
    const snapshot = await requestTalk(context, request);
    await capture(context, 'talk');
    const { phase, scrolled, ...fields } = expect;
    assert.equal(snapshot.state, talkPhaseLabels[phase], 'Talk phase');
    if (scrolled !== undefined) assert.equal(snapshot.textOffset > 0, scrolled, 'Text scrolled');
    for (const [field, value] of Object.entries(fields)) {
      assert.equal(snapshot[field], value, field);
    }
    return { summary: `${snapshot.state} · ${snapshot.channel} · ${snapshot.contextTurns} context turns` };
  },
});

export default defineTestProject({
  projects: [{ name: 'mx-b5', fileSetup, files: { include: ['cases/*.yaml'] } }],
  nodes: [openApp, pressKey, footerOnly, talkStep, ...createMidsceneNodes({
    agentClass: AndroidAgent, getAgent: ({ context }) => context.agent,
  })],
  test: { maxConcurrentFiles: 1, testTimeout: 180000 },
});
