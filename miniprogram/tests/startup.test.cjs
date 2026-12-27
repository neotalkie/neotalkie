const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
test('real pages and crypto bundle load in a WeChat-like runtime without navigator, window, process or Buffer',()=>{
 let page;const context=vm.createContext({setTimeout,clearTimeout,Page:p=>page=p});const cache=new Map();
 function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const module={exports:{}};cache.set(file,module);
  const code=fs.readFileSync(file,'utf8');const fn=vm.runInContext('(function(require,module,exports){'+code+'\n})',context,{filename:file});
  fn(name=>{assert.ok(name.startsWith('.'),'runtime dependencies must be packaged locally');return load(path.resolve(path.dirname(file),name+'.js'));},module,module.exports);return module.exports;
 }
 load('src/pages/bluetooth/index.js');assert.equal(typeof page.start,'function');assert.equal(typeof page.pick,'function');assert.equal(page.data.scanning,false);
 load('src/pages/home/index.js');assert.equal(typeof page.pullFromRadio,'function');assert.equal(typeof page.syncToRadio,'function');assert.equal(typeof page.pullNewRecords,'function');
 const syncProto=load('src/lib/ble-sync-protocol.js');assert.equal(typeof syncProto.createSyncCrypto,'function');
 const source=fs.readFileSync('src/generated/forge.js','utf8');assert.match(source,/var navigator/);
});
