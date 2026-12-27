const {java,firmwareFile}=require('./java.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const {SERVICE,VALUE,SAMPLE,utf8,frames}=require('../src/lib/ble-protocol');
const {runProbe}=require('../src/lib/ble-client');
function mock(options={}) {
 let listener,reads=0,closed=0,removed=0;const writes=[];
 const wx={
  createBLEConnection:a=>a.success({}),
  getBLEDeviceServices:a=>a.success({services:options.missing?[]:[{uuid:SERVICE.toUpperCase()}]}),
  getBLEDeviceCharacteristics:a=>{assert.equal(a.serviceId,SERVICE.toUpperCase());a.success({characteristics:[{uuid:VALUE.toUpperCase(),properties:{read:true,write:true}}]});},
  onBLECharacteristicValueChange:fn=>{listener=fn;},offBLECharacteristicValueChange:fn=>{if(fn===listener){listener=null;removed++;}},
  readBLECharacteristicValue:a=>{assert.equal(a.serviceId,SERVICE.toUpperCase());assert.equal(a.characteristicId,VALUE.toUpperCase());a.success({});setImmediate(()=>{const value=reads++===0?'NT1:READY':options.badReply?'NT1:OK:ffffffff:99':frames('12345678').expected;listener?.({...a,value:Uint8Array.from(Buffer.from(value)).buffer});});},
  writeBLECharacteristicValue:a=>{assert.equal(a.serviceId,SERVICE.toUpperCase());assert.equal(a.characteristicId,VALUE.toUpperCase());writes.push(new Uint8Array(a.value));a.success({});options.onWrite?.();},
  closeBLEConnection:()=>closed++
 };
 return {wx,writes,stats:()=>({closed,removed,listener})};
}
test('UTF-8 packets split on byte boundaries and interoperate with the Java receiver',()=>{
 const request=frames('12345678');assert.deepEqual(Buffer.from(utf8(SAMPLE)),Buffer.from(SAMPLE));
 assert.ok(request.packets.every(p=>p.length<=20));
 const out='data/tests/ble-interop';fs.mkdirSync(out,{recursive:true});
 execFileSync(java('javac'),['-encoding','UTF-8','-d',out,firmwareFile('android/launcher/src/com/neotalkie/device/BleProbeProtocol.java'),firmwareFile('android/launcher/tests/com/neotalkie/device/BleProbeProtocolTest.java')]);
 const reply=execFileSync(java('java'),['-cp',out,'com.neotalkie.device.BleProbeProtocolTest',...request.packets.map(p=>Buffer.from(p).toString('hex'))],{encoding:'utf8'}).trim();
 assert.equal(reply,request.expected);
 const uuid=execFileSync(java('java'),['-cp',out,'com.neotalkie.device.BleProbeProtocolTest','--discovery'],{encoding:'utf8'}).trim();
 const {addressOf}=require('../src/lib/radio-discovery');
 const devices=[{advertisServiceUUIDs:[SERVICE,uuid.toUpperCase()]}];
 assert.equal(addressOf(devices,'NeoTalkie-CAFE'),'192.168.1.9');
 assert.equal(addressOf(devices,'NeoTalkie-0001'),null);
});
test('phone verifies actual read events and closes connection after successful serial writes',async()=>{
 const m=mock();const result=await runProbe(m.wx,'phone',()=>true,()=>{},'12345678');
 assert.equal(result.reply,frames('12345678').expected);assert.deepEqual(m.writes,frames('12345678').packets);
 assert.equal(m.stats().closed,1);assert.equal(m.stats().removed,2);assert.equal(m.stats().listener,null);
});
test('a stale reply with a different request ID cannot pass',async()=>{
 const m=mock({badReply:true});await assert.rejects(runProbe(m.wx,'phone',()=>true,()=>{},'12345678'),/REPLY_MISMATCH/);assert.equal(m.stats().closed,1);
});
test('discovery alone never passes and missing service closes connection',async()=>{
 const m=mock({missing:true});await assert.rejects(runProbe(m.wx,'phone',()=>true,()=>{},'12345678'),/SERVICE_MISSING/);assert.equal(m.writes.length,0);assert.equal(m.stats().closed,1);
});
test('leaving the page stops subsequent writes',async()=>{
 let active=true;const m=mock({onWrite:()=>{active=false;}});
 await assert.rejects(runProbe(m.wx,'phone',()=>active,()=>{},'12345678'),/CANCELLED/);assert.equal(m.writes.length,1);assert.equal(m.stats().closed,1);
});
