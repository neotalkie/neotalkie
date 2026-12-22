const {java,firmwareFile}=require('./java.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {spawn,execFileSync}=require('node:child_process'),{createInterface}=require('node:readline'),{randomBytes}=require('node:crypto');
const crypto=require('../src/lib/wifi-crypto');
const {prepareWifi}=require('../src/lib/wifi-client');
const {SERVICE}=require('../src/lib/ble-protocol');
const out='data/tests/wifi-interop';fs.mkdirSync(out,{recursive:true});
execFileSync(java('javac'),['-encoding','UTF-8','-d',out,firmwareFile('android/launcher/src/com/neotalkie/device/WifiProvisionSession.java'),firmwareFile('android/launcher/tests/com/neotalkie/device/WifiSessionBridge.java')]);
async function bridge(t){
 const child=spawn(java('java'),['-cp',out,'com.neotalkie.device.WifiSessionBridge'],{stdio:['pipe','pipe','pipe']});
 t.after(()=>{child.stdin.end();child.kill();});
 const reader=createInterface({input:child.stdout}),queue=[],waiting=[];
 reader.on('line',line=>{if(waiting.length)waiting.shift()(line);else queue.push(line);});
 const next=()=>queue.length?Promise.resolve(queue.shift()):new Promise(resolve=>waiting.push(resolve));
 const pub=await next();assert.match(pub,/^PUB /);const info=crypto.publicInfo(Uint8Array.from(Buffer.from(pub.slice(4),'hex')));
 return {info,async command(line){child.stdin.write(line+'\n');return next();},async write(p){return this.command('W '+Buffer.from(p).toString('hex'));}};
}
async function boundRequest(b){const random=Uint8Array.from(randomBytes(64));const binding=crypto.bind(b.info,random.slice(0,32));for(const p of binding.packets)assert.equal(await b.write(p),'W true');return crypto.encrypt(b.info,settings,random);}
const settings={ssid:'测试网络_日本語_é',password:'local-test-only',security:'wpa',hidden:false};
test('Wi-Fi input boundaries include UTF-8 names and explicit open networks',()=>{
 assert.throws(()=>crypto.validate({...settings,ssid:'汉'.repeat(11)}));
 assert.throws(()=>crypto.validate({...settings,password:'短密码'}));
 assert.throws(()=>crypto.validate({...settings,password:'1234567'}));
 assert.equal(crypto.validate({...settings,security:'open',password:''}).password.length,0);
});
test('Java decrypts real mini-program RSA-OAEP packets only after physical approval and authenticates result',async t=>{
 const b=await bridge(t),request=await boundRequest(b);
 assert.ok(request.packets.every(p=>p.length<=20));assert.equal(await b.write(request.packets[0]),'W false');
 assert.equal(await b.command('A'),'A true');
 for(const p of request.packets)assert.equal(await b.write(p),'W true');
 assert.equal(await b.command('C'),'C OK');assert.equal(await b.write(request.packets[0]),'W false');
 await b.command('SUCCESS');await b.write(new Uint8Array([0x11,0,1]));
 const reply=Buffer.from((await b.command('READ')).slice(5),'hex');assert.deepEqual(crypto.status(reply,1,request.secret),{state:5,ip:'1.2.3.4'});
 assert.throws(()=>crypto.status(reply,2,request.secret),/STATUS_MISMATCH/);
 reply[4]^=1;assert.throws(()=>crypto.status(reply,1,request.secret),/STATUS_AUTH_FAILED/);
 await b.command('D');assert.equal(await b.write(new Uint8Array([0x10,0])),'W false');
});
test('BLE status reports authenticated Wi-Fi diagnostics during connect and failure',async t=>{
  const b=await bridge(t);let listener;const entropy=Uint8Array.from(randomBytes(64));
  const messages=[];let polls=0;
  // phase=3 (SCANNING), flags=0x80 (hasScanResults), rssi=0, extra=0x80 (fuzzyMatch) => 0x80008003
  const diagHex='80008003';
  const wx={
    createBLEConnection:a=>a.success({}),closeBLEConnection:()=>{},
    getBLEDeviceServices:a=>a.success({services:[{uuid:SERVICE}]}),
    getBLEDeviceCharacteristics:a=>a.success({characteristics:[{uuid:crypto.WIFI_VALUE,properties:{read:true,write:true}}]}),
    onBLECharacteristicValueChange:fn=>listener=fn,offBLECharacteristicValueChange:fn=>{if(listener===fn)listener=null;},
    writeBLECharacteristicValue:async a=>{
      const p=new Uint8Array(a.value);assert.equal(await b.write(p),'W true');
      if(p[0]===0x13 && p[1]===14){assert.equal(await b.command('C'),'C OK');await b.command('P '+diagHex);}
      if(p[0]===0x11 && ++polls===3){await b.command('FAIL 7 '+diagHex);}
      a.success({});
    },
    readBLECharacteristicValue:async a=>{const response=Buffer.from((await b.command('READ')).slice(5),'hex');a.success({});listener?.({...a,value:Uint8Array.from(response).buffer});},
    getRandomValues:a=>a.success({randomValues:entropy.buffer})
  };
  const session=await prepareWifi(wx,'phone',()=>true,m=>messages.push(m));
  await b.command('A');
  await assert.rejects(()=>session.submit(settings),/连接超时.*扫描热点.*相似名称热点/);
  assert.ok(messages.some(m=>/手台连网中：阶段：扫描热点/.test(m)));
});
test('wrong challenge and reordered ciphertext cannot produce network credentials',async t=>{
 const b=await bridge(t);b.info.bytes[271]^=1;const request=await boundRequest(b);
 await b.command('A');for(const p of request.packets)await b.write(p);assert.equal(await b.command('C'),'C NONE');
 const other=await bridge(t),r=await boundRequest(other);await other.command('A');await other.write(r.packets[0]);
 assert.equal(await other.write(r.packets[2]),'W false');assert.equal(await other.command('C'),'C NONE');
});
test('complete phone flow preserves discovered UUID case, checks device confirmation and authenticated DHCP result',async t=>{
 const b=await bridge(t);let listener,closed=0;const entropy=Uint8Array.from(randomBytes(64)),expectedCode=crypto.bind(b.info,entropy.slice(0,32)).code;
 const wx={
  createBLEConnection:a=>a.success({}),closeBLEConnection:()=>closed++,
  getBLEDeviceServices:a=>a.success({services:[{uuid:SERVICE.toUpperCase()}]}),
  getBLEDeviceCharacteristics:a=>{assert.equal(a.serviceId,SERVICE.toUpperCase());a.success({characteristics:[{uuid:crypto.WIFI_VALUE.toUpperCase(),properties:{read:true,write:true}}]});},
  onBLECharacteristicValueChange:fn=>listener=fn,offBLECharacteristicValueChange:fn=>{if(listener===fn)listener=null;},
  writeBLECharacteristicValue:async a=>{assert.equal(a.characteristicId,crypto.WIFI_VALUE.toUpperCase());const p=new Uint8Array(a.value);const ok=await b.write(p);assert.equal(ok,'W true');
    if(p[0]===0x13 && p[1]===14){assert.equal(await b.command('C'),'C OK');await b.command('SUCCESS');}a.success({});},
  readBLECharacteristicValue:async a=>{const response=Buffer.from((await b.command('READ')).slice(5),'hex');a.success({});listener?.({...a,value:Uint8Array.from(response).buffer});},
  getRandomValues:a=>a.success({randomValues:entropy.buffer})
 };
 const session=await prepareWifi(wx,'phone',()=>true,()=>{});assert.equal(session.code,expectedCode);
 await b.command('A');assert.deepEqual(await session.submit(settings),{state:5,ip:'1.2.3.4'});assert.equal(closed,1);assert.equal(listener,null);
});
test('physical approval binds the originating phone secret and rejects substituted credentials',async t=>{
 const b=await bridge(t);assert.equal(await b.command('A'),'A false');await boundRequest(b);await b.command('A');
 const substitute=crypto.encrypt(b.info,settings,Uint8Array.from(randomBytes(64)));
 for(const p of substitute.packets)await b.write(p);assert.equal(await b.command('C'),'C NONE');
});

test('management sessions use fresh entropy, optional Wi-Fi, and bilateral binding proof',async t=>{
 const {proof,bindingKey}=require('../src/lib/management');
 const original=await bridge(t), random=Uint8Array.from(randomBytes(64));
 const key=bindingKey(random.slice(0,32)), commitment=crypto.bind(original.info,random.slice(0,32));
 for(const packet of commitment.packets)assert.equal(await original.write(packet),'W true');
 assert.equal(await original.command('A'),'A true');
 const initial=crypto.encrypt(original.info,{...settings,management:true},random);
 for(const packet of initial.packets)assert.equal(await original.write(packet),'W true');
 assert.equal(await original.command('C'),'C OK');assert.equal(await original.command('M'),'M true false false');

 const returning=await bridge(t), fresh=Uint8Array.from(randomBytes(64));
 const rebind=crypto.bind(returning.info,fresh.slice(0,32));
 for(const packet of rebind.packets)assert.equal(await returning.write(packet),'W true');
 const hex=b=>Buffer.from(b).toString('hex');
 const oldTag=proof(key,'phone',original.info,commitment.commitment);
 assert.equal(await returning.command('R '+key+' 15'+hex(oldTag)),'R false');
 const currentTag=proof(key,'phone',returning.info,rebind.commitment);
 assert.equal(await returning.command('R '+key+' 15'+hex(currentTag)),'R true');
 assert.equal(await returning.command('READ'),'READ 15'+hex(proof(key,'radio',returning.info,rebind.commitment)));
 const request=crypto.encrypt(returning.info,{manageOnly:true},fresh);
 for(const packet of request.packets)assert.equal(await returning.write(packet),'W true');
 assert.equal(await returning.command('M'),'M true true true');
 await returning.command('SUCCESS');await returning.write(Uint8Array.of(0x11,0,1));
 const reply=Buffer.from((await returning.command('READ')).slice(5),'hex');
 assert.deepEqual(crypto.status(reply,1,request.secret),{state:5,ip:'1.2.3.4'});
 assert.throws(()=>crypto.status(reply,1,initial.secret));
});

test('LAN management envelopes interoperate with AES-256-GCM and bind direction and sequence',()=>{
 const {createCipheriv,createDecipheriv}=require('node:crypto'),{envelope}=require('../src/lib/management');
 const key=randomBytes(32), data={op:'info',data:{name:'频道'}};
 const wire=Buffer.from(envelope(key.toString('latin1'),9,data,false),'base64');
 const nonce=Buffer.alloc(12);nonce.writeUInt32BE(1,0);nonce.writeUInt32BE(9,8);
 const decipher=createDecipheriv('aes-256-gcm',key,nonce);decipher.setAuthTag(wire.subarray(-16));
 assert.deepEqual(JSON.parse(Buffer.concat([decipher.update(wire.subarray(0,-16)),decipher.final()]).toString()),data);
 nonce.writeUInt32BE(2,0);const cipher=createCipheriv('aes-256-gcm',key,nonce);
 const response=Buffer.concat([cipher.update(JSON.stringify(data),'utf8'),cipher.final(),cipher.getAuthTag()]).toString('base64');
 assert.deepEqual(envelope(key.toString('latin1'),9,response,true),data);
 assert.throws(()=>envelope(key.toString('latin1'),10,response,true));
 assert.throws(()=>envelope(key.toString('latin1'),9,wire.toString('base64'),true));
});
