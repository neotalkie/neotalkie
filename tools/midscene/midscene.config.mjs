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
  hfpmic: 'com.neotalkie.hfpmic/com.neotalkie.audiolink.AudioLinkActivity',
  lanlink: 'com.neotalkie.lanlink/.LanVoiceActivity',
};
const run = promisify(execFile);
const fileSetup = defineFileSetup({
  name: 'mx_b5',
  async setup({ env, onTeardown }) {
    const serial = env.ANDROID_DEVICE_ID;
    if (!serial) throw new Error('Set ANDROID_DEVICE_ID to the target ADB serial');
    const adb = (...args) => run('adb', ['-s', serial, ...args], {
      encoding: 'buffer', timeout: 8000,
    });
    const agent = await agentFromAdbDevice(serial);
    onTeardown(() => agent.destroy());
    const context = { adb, agent };
    agent.interface.screenshotBase64 = async () => {
      if (!context.frame) throw new Error('Capture a verified foreground frame first');
      return context.frame;
    };
    return context;
  },
});

async function capture(context, app) {
  const component = components[app];
  const packageName = component.split('/')[0];
  const { stdout: activities } = await context.adb('shell', 'dumpsys', 'activity', 'activities');
  const resumed = activities.toString().split('\n').find(line => /mResumedActivity|topResumedActivity/.test(line));
  if (!resumed?.includes(packageName + '/')) {
    throw new Error(`Expected ${packageName} in foreground. Observed ${resumed?.trim() ?? 'no resumed Activity'}`);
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
  inputSchema: z.strictObject({ app: z.enum(Object.keys(components)) }),
  async execute({ context, input }) {
    context.frame = undefined;
    await context.adb('shell', 'input', 'keyevent', '224');
    const { stdout } = await context.adb('shell', 'am', 'start', '-W', '-n', components[input.app]);
    if (!stdout.toString().includes('Status: ok')) throw new Error(stdout.toString());
    await capture(context, input.app);
  },
});

const pressKey = defineNode({
  name: 'radio.key',
  inputSchema: z.strictObject({
    app: z.enum(Object.keys(components)),
    key: z.enum(['DPAD_DOWN', 'VOLUME_UP']),
  }),
  async execute({ context, input }) {
    await context.adb('shell', 'input', 'keyevent', 'KEYCODE_' + input.key);
    await capture(context, input.app);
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

export default defineTestProject({
  projects: [{ name: 'mx-b5', fileSetup, files: { include: ['cases/*.yaml'] } }],
  nodes: [openApp, pressKey, footerOnly, ...createMidsceneNodes({
    agentClass: AndroidAgent, getAgent: ({ context }) => context.agent,
  })],
  test: { maxConcurrentFiles: 1, testTimeout: 60000 },
});
