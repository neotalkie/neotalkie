import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const dest=new URL('../src/generated/',import.meta.url);
mkdirSync(dest,{recursive:true});
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
writeFileSync(new URL('version.js', dest), `module.exports = ${JSON.stringify(version)};\n`);
// Upstream UMD browser build; a module-local window avoids assuming a browser DOM in WeChat.
writeFileSync(new URL('forge.js',dest),'var window = {}; var navigator = {appName: "Netscape"};\n'+readFileSync(new URL('../node_modules/node-forge/dist/forge.min.js',import.meta.url),'utf8'));
writeFileSync(new URL('LICENSE.txt',dest),readFileSync(new URL('../node_modules/node-forge/LICENSE',import.meta.url)));
