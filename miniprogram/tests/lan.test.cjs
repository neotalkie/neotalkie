const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const readline=require('node:readline');
const crypto=require('node:crypto');
const fs=require('node:fs');
const {java,firmwareFile}=require('./java.cjs');
const management=require('../src/lib/management');

test('returning phone uses LAN only, verifies the Java proof, routes by app, and never replays a save',async t=>{
  const out='data/tests/lan-interop', root='android/launcher/';
  fs.mkdirSync(out,{recursive:true});
  execFileSync(java('javac'),['-d',out,...['src/com/neotalkie/device/WifiProvisionSession.java',
    'src/com/neotalkie/device/LanHandshake.java','tests/com/neotalkie/device/LanHandshakeTest.java']
    .map(path=>firmwareFile(root+path))]);
  const child=spawn(java('java'),['-cp',out,'com.neotalkie.device.LanHandshakeTest','bridge']);
  const reader=readline.createInterface({input:child.stdout});
  t.after(()=>{reader.close();child.stdin.end();child.kill();delete global.wx;});
  async function command(text){
    const answer=once(reader,'line');
    child.stdin.write(text+'\n');
    return (await answer)[0];
  }
  let sessionKey,serial=0,failNext=false,saves=0,handshakes=0;
  const apps=[{id:'com.neotalkie.talk',available:true,api:1}];
  global.wx={
    getRandomValues:r=>r.success({randomValues:crypto.randomBytes(32)}),
    async request(r){
      try{
        const path=new URL(r.url).pathname;
        assert.equal(new URL(r.url).port,'38672');
        if(path==='/hello'){
          handshakes++;
          return r.success({statusCode:200,data:await command('hello '+r.data)});
        }
        if(path==='/session'){
          const key=await command('finish '+r.data);
          assert.match(key,/^[0-9a-f]{64}$/);
          sessionKey=Buffer.from(key,'hex');serial=0;
          return r.success({statusCode:200,data:'OK'});
        }
        assert.equal(path,'/manage');
        const [seq,message]=r.data.split(' '),n=Number(seq);
        assert.ok(n>serial);serial=n;
        const iv=Buffer.alloc(12);
        iv.writeUInt32BE(1);iv.writeUInt32BE(n,8);
        const cipher=crypto.createDecipheriv('aes-256-gcm',sessionKey,iv);
        const raw=Buffer.from(message,'base64');
        cipher.setAuthTag(raw.subarray(-16));
        const req=JSON.parse(Buffer.concat([cipher.update(raw.subarray(0,-16)),cipher.final()]));
        assert.equal(req.api,1);
        let response;
        if(req.app==='device'){assert.equal(req.op,'info');response={apps,background:true,deviceName:'NeoTalkie-A4F2'};}
        else{
          assert.equal(req.app,'com.neotalkie.talk');
          if(req.op==='save')saves++;
          response=req.op==='records'?{rows:[{question:'测试',answer:'完成'}],next:0}:{version:1,channels:[]};
        }
        if(failNext){failNext=false;return r.fail({});}
        iv.writeUInt32BE(2);
        const enc=crypto.createCipheriv('aes-256-gcm',sessionKey,iv);
        r.success({statusCode:200,data:Buffer.concat([enc.update(JSON.stringify(response)),enc.final(),enc.getAuthTag()]).toString('base64')});
      }catch(error){r.fail(error);}
    }
  };
  const key='00'.repeat(32);
  await assert.rejects(management.reconnect('127.0.0.1','11'.repeat(32),'test'),/身份/);
  const lan=await management.reconnect('127.0.0.1',key,'test');
  await management.inspect(lan);
  assert.equal(lan.initial.version,1);
  assert.equal(lan.name,'NeoTalkie-A4F2');
  failNext=true;
  assert.equal((await lan.request('records')).rows[0].answer,'完成');
  assert.equal(handshakes,3);
  failNext=true;
  await assert.rejects(lan.request('save',{version:1}),/无法访问/);
  assert.equal(saves,1);
  lan.close();
  await assert.rejects(lan.request('info'),/已关闭/);
});

test('device remains available without a supported Talk provider',async()=>{
  for(const apps of [[],[{id:'com.neotalkie.talk',api:2,available:true}]]){
    const lan={request:async(op,data,app)=>{assert.equal(app,'device');return {apps,battery:70};}};
    await management.inspect(lan);
    assert.equal(lan.device.battery,70);
    assert.match(lan.appError,/对讲/);
    assert.equal(lan.initial,undefined);
  }
});

test('cancelling a pending discovery releases Bluetooth before the provisioning scan starts',async()=>{
  const discovery=require('../src/lib/radio-discovery');
  let open;
  const events=[];
  global.wx={openBluetoothAdapter:opts=>{open=opts;},closeBluetoothAdapter:r=>{events.push('closed');r.success();}};
  try{
    const attempt=discovery.scan('NeoTalkie-CAFE');
    await new Promise(resolve=>setImmediate(resolve));
    attempt.cancel();open.success();
    await assert.rejects(attempt.result,/停止/);
    await discovery.idle();
    assert.deepEqual(events,['closed']);
  }finally{delete global.wx;}
});
