import { readFileSync, writeFileSync, existsSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
const root = fileURLToPath(new URL('../', import.meta.url));
execFileSync(process.execPath,['scripts/build-crypto.mjs'],{cwd:root,stdio:'inherit'});
const app = resolve(root, 'src');
const config = JSON.parse(readFileSync(app + '/app.json'));
for (const page of config.pages) {
  for (const ext of ['js', 'json', 'wxml']) if (!existsSync(app + '/' + page + '.' + ext)) throw Error('Missing page: ' + page);
  execFileSync(process.execPath, ['--check', app + '/' + page + '.js']);
}
execFileSync(process.execPath, ['--check', app + '/lib/devices.js']);
const out = resolve(root, 'dist/miniprogram');
rmSync(out,{recursive:true,force:true});
mkdirSync(out, {recursive:true});
cpSync(app, resolve(out,'src'), {recursive:true, filter: p => !p.endsWith('project.private.config.json')});
const project = JSON.parse(readFileSync(resolve(root, 'project.config.json'), 'utf8'));
const localId = resolve(root, 'data/wechat-appid.txt');
const appid = process.env.NEOTALKIE_WECHAT_APPID || (existsSync(localId) && readFileSync(localId, 'utf8').trim());
if (appid) {
  if (!/^wx[a-f0-9]{16}$/i.test(appid)) throw Error('Invalid NEOTALKIE_WECHAT_APPID');
  project.appid = appid;
}
writeFileSync(resolve(out, 'project.config.json'), JSON.stringify(project, null, 2) + '\n');
console.log('Validated and packaged: ' + out + '\nWeChat compilation runs during scripts/publish-preview.mjs.');
