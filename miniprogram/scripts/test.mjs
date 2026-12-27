import {execFileSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const tests=fileURLToPath(new URL('../tests/',import.meta.url));
execFileSync(process.execPath,['--test',...readdirSync(tests).filter(x=>x.endsWith('.test.cjs')).map(x=>tests+x)],{cwd:root,stdio:'inherit'});
