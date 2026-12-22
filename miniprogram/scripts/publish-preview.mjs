import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const notes = process.argv.slice(2).join(' ').trim();
if (!notes || notes.length > 1000) throw Error('Usage: node scripts/publish-preview.mjs "version notes"');
const out = resolve(root, 'data/artifacts/wechat-preview');
mkdirSync(out,{recursive:true});
execFileSync(process.execPath,['scripts/build.mjs'],{cwd:root,stdio:'inherit'});
const project = resolve(root, 'dist/miniprogram');
if (JSON.parse(readFileSync(resolve(project, 'project.config.json'))).appid === 'touristappid') {
  throw Error('Set NEOTALKIE_WECHAT_APPID before running preview.');
}
let qr = resolve(out,'device-latest.png');
execFileSync('sh',['scripts/wechat-devtools.sh','preview','--project',project,'--qr-format','image','--qr-output',qr,'--info-output',resolve(out,'preview.json')],{cwd:root,stdio:'inherit'});
const bytes=readFileSync(qr);
const magic=bytes.subarray(0,8).toString('hex');
const format=magic === '89504e470d0a1a0a' ? 'png' : magic.startsWith('ffd8ff') ? 'jpeg' : null;
if(!format)throw Error('Invalid preview image');
if(format==='jpeg'){const renamed=resolve(out,'device-latest.jpg');renameSync(qr,renamed);qr=renamed;}
const manifest=resolve(out,'latest.json');
writeFileSync(manifest,JSON.stringify({publishedAt:new Date().toISOString(),notes,qr:{format,base64:bytes.toString('base64')}}),{mode:0o600});
console.log('Preview QR: '+qr);
// Optional existing admin-preview integration. No account identifiers/credentials in source.
if (process.env.NEOTALKIE_PREVIEW_OBJECT) {
 const args=['ossutil','cp',manifest,process.env.NEOTALKIE_PREVIEW_OBJECT,'--acl','private','--force'];
 if(process.env.NEOTALKIE_CLOUD_PROFILE)args.push('--profile',process.env.NEOTALKIE_CLOUD_PROFILE);
 if(process.env.NEOTALKIE_CLOUD_REGION)args.push('--region',process.env.NEOTALKIE_CLOUD_REGION);
 execFileSync('aliyun',args,{cwd:root,stdio:'inherit'});
 console.log('Preview metadata synchronized.');
}
