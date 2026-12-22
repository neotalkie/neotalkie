const { SERVICE, VALUE, frames, ascii } = require('./ble-protocol');
function failure(code) { const error=new Error(code);error.code=code;return error; }
async function runProbe(wx, deviceId, isActive, progress, nonce) {
  let readListener, readReject;
  const close = () => wx.closeBLEConnection({deviceId,complete() {}});
  const check = () => { if(!isActive())throw failure('CANCELLED'); };
  const call = (name,args={},timeout=6000) => new Promise((resolve,reject)=>{
    if(!isActive()){reject(failure('CANCELLED'));return;}
    let done=false;
    const timer=setTimeout(()=>{done=true;reject(failure(name+'_TIMEOUT'));},timeout);
    wx[name]({...args,
      success:value=>{
        if(done || !isActive()) { if(name==='createBLEConnection')close(); if(!done){done=true;clearTimeout(timer);reject(failure('CANCELLED'));} return; }
        done=true;clearTimeout(timer);resolve(value);
      },
      fail:error=>{if(done)return;done=true;clearTimeout(timer);reject(failure(name+':'+(error.errCode||'FAILED')));}
    });
  });
  const address={deviceId};
  const read = () => new Promise((resolve,reject)=>{
    const cleanup=()=>{clearTimeout(timer);if(readListener)wx.offBLECharacteristicValueChange(readListener);readListener=null;readReject=null;};
    const timer=setTimeout(()=>{cleanup();reject(failure('READ_TIMEOUT'));},6000);
    const rejectRead=error=>{cleanup();reject(error);};
    readReject=rejectRead;
    readListener=event=>{
      if(event.deviceId!==deviceId || String(event.serviceId).toLowerCase()!==SERVICE || String(event.characteristicId).toLowerCase()!==VALUE)return;
      if(!isActive()){cleanup();reject(failure('CANCELLED'));return;}
      const value=ascii(event.value);cleanup();resolve(value);
    };
    wx.onBLECharacteristicValueChange(readListener);
    call('readBLECharacteristicValue',address).catch(error=>{if(readReject===rejectRead)rejectRead(error);});
  });
  try {
    progress('正在连接手台…');
    await call('createBLEConnection',{deviceId,timeout:10000},12000);
    progress('正在查找验证服务…');
    const services=await call('getBLEDeviceServices',{deviceId});
    const service=services.services.find(s=>s.uuid.toLowerCase()===SERVICE);
    if(!service)throw failure('SERVICE_MISSING');
    // iOS lookups must reuse the exact identifiers returned by discovery.
    address.serviceId=service.uuid;
    const result=await call('getBLEDeviceCharacteristics',{deviceId,serviceId:service.uuid});
    const characteristic=result.characteristics.find(c=>c.uuid.toLowerCase()===VALUE);
    if(!characteristic || !characteristic.properties.read || !characteristic.properties.write)throw failure('CHARACTERISTIC_MISSING');
    address.characteristicId=characteristic.uuid;
    const hello=await read();
    if(hello!=='NT1:READY')throw failure('PROTOCOL_MISMATCH');
    // Correlation ID only; this is explicitly not a pairing secret or authentication token.
    const request=frames(nonce || Math.floor(Math.random()*0x100000000).toString(16).padStart(8,'0'));
    for(let i=0;i<request.packets.length;i++) {
      check();progress('发送测试分包 '+(i+1)+'/'+request.packets.length+'…');
      await call('writeBLECharacteristicValue',{...address,value:request.packets[i].buffer,writeType:'write'});
      await new Promise(resolve=>setTimeout(resolve,30));
    }
    check();progress('正在读取手台回执…');
    const reply=await read();
    if(reply!==request.expected)throw failure('REPLY_MISMATCH');
    check();return {bytes:request.length,packets:request.packets.length,reply};
  } finally {
    if(readListener)wx.offBLECharacteristicValueChange(readListener);
    close();
  }
}
module.exports={runProbe};
