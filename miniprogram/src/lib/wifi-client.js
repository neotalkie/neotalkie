const {SERVICE}=require('./ble-protocol');
const crypto=require('./wifi-crypto');
const management=require('./management');
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const resultText={6:'密码错误或路由器拒绝认证。',7:'连接超时，请检查网络名、信号和 2.4GHz 设置。',8:'手台已取消配网。',9:'手台无法操作 Wi-Fi，请检查系统设置。',10:'网络配置保存失败。',11:'配置数据校验失败，请重新连接。'};
const phaseText={1:'开启 Wi-Fi',2:'写入配置',3:'扫描热点',4:'关联热点',5:'密码认证',6:'获取 IP (DHCP)',7:'等待网络就绪',8:'未连接'};
function formatDiag(d){
  if(!d)return '';
  const parts=[];
  if(phaseText[d.phase])parts.push('阶段：'+phaseText[d.phase]);
  const f=d.flags||0, e=d.extra||0;
  if(f&1){
    const info=[];
    if((f&2)&&(f&4))info.push('2.4/5GHz');
    else if(f&2)info.push('2.4GHz');
    else if(f&4)info.push('仅 5GHz');
    if(d.rssi!=null)info.push(d.rssi+' dBm');
    if((f&8)&&(f&16))info.push('WPA2/WPA3');
    else if(f&8)info.push('仅 WPA3');
    else if(f&16)info.push('WPA/WPA2');
    else if(f&32)info.push('开放网络');
    parts.push('已搜到热点'+(info.length?'（'+info.join(' · ')+'）':''));
    if((f&4)&&!(f&2))parts.push('请开启 iPhone「最大兼容性」切到 2.4GHz');
    if((f&8)&&!(f&16))parts.push('纯 WPA3 暂不支持，需 WPA2 兼容模式');
  }else if(e&128){
    parts.push('发现相似名称热点（请核对中英文撇号 ’/\'、大小写或空格）');
  }else if(f&128){
    parts.push('附近已搜到其他 Wi-Fi，但未发现该热点（请确认开启 2.4GHz/最大兼容性并停留在热点页）');
  }else{
    parts.push('暂未获取到扫描结果');
  }
  if(f&64)parts.push('收到认证拒绝');
  return parts.join('；');
}
async function prepareWifi(wx,deviceId,active,progress,bindingKey){
  let closed=false,listener,abortRead,secret,random,counter=0;
  const address={deviceId};
  const check=()=>{if(closed || !active())throw Error('CANCELLED');};
  const close=()=>{if(closed)return;closed=true;if(abortRead)abortRead(Error('CANCELLED'));if(secret)secret.fill(0);if(random)random.fill(0);secret=null;random=null;wx.closeBLEConnection({deviceId,complete(){}});};
  const call=(name,args={},timeout=6000)=>new Promise((resolve,reject)=>{
    try{check();}catch(e){reject(e);return;}
    let done=false;const timer=setTimeout(()=>{done=true;reject(Error(name+'_TIMEOUT'));},timeout);
    try{wx[name]({...args,success:r=>{if(done){if(name==='createBLEConnection')wx.closeBLEConnection({deviceId,complete(){}});return;}done=true;clearTimeout(timer);try{check();resolve(r);}catch(e){if(name==='createBLEConnection')wx.closeBLEConnection({deviceId,complete(){}});reject(e);}},fail:e=>{if(done)return;done=true;clearTimeout(timer);reject(Error(name+':'+(e.errCode||'FAILED')));}});}catch(e){clearTimeout(timer);done=true;reject(e);}
  });
  const write=value=>call('writeBLECharacteristicValue',{...address,value:value.buffer,writeType:'write'});
  const read=()=>new Promise((resolve,reject)=>{
    const cleanup=()=>{clearTimeout(timer);if(listener)wx.offBLECharacteristicValueChange(listener);listener=null;abortRead=null;};
    const rejectThis=e=>{if(abortRead!==rejectThis)return;cleanup();reject(e);};
    const timer=setTimeout(()=>rejectThis(Error('READ_TIMEOUT')),6000);abortRead=rejectThis;
    listener=e=>{if(e.deviceId!==deviceId || String(e.serviceId).toLowerCase()!==SERVICE || String(e.characteristicId).toLowerCase()!==crypto.WIFI_VALUE)return;
      try{check();const bytes=new Uint8Array(e.value);cleanup();resolve(bytes);}catch(error){rejectThis(error);}
    };
    wx.onBLECharacteristicValueChange(listener);call('readBLECharacteristicValue',address).catch(rejectThis);
  });
  const poll=async authenticated=>{check();const id=++counter;await write(new Uint8Array([0x11,id>>8,id&255]));return crypto.status(await read(),id,authenticated?secret:null);};
  try{
    progress('正在连接手台…');await call('createBLEConnection',{deviceId,timeout:10000},12000);
    const services=await call('getBLEDeviceServices',{deviceId}),service=services.services.find(s=>s.uuid.toLowerCase()===SERVICE);
    if(!service)throw Error('SERVICE_MISSING');address.serviceId=service.uuid;
    const chars=await call('getBLEDeviceCharacteristics',{deviceId,serviceId:service.uuid}),ch=chars.characteristics.find(c=>c.uuid.toLowerCase()===crypto.WIFI_VALUE);
    if(!ch || !ch.properties.read || !ch.properties.write)throw Error('请先更新手台桌面 APK。');address.characteristicId=ch.uuid;
    progress('正在建立加密配网会话…');const bytes=new Uint8Array(272);
    for(let page=0;page<16;page++){
      let reply;
      for(let attempt=0;attempt<60;attempt++){
        await write(new Uint8Array([0x10,page]));reply=await read();if(reply[0]!==0x7f)break;await pause(300);check();
      }
      if(reply.length!==20 || reply[0]!==0x10 || reply[1]!==page || reply[2]!==16)throw Error('PUBLIC_KEY_MISMATCH');
      bytes.set(reply.slice(3),page*17);
    }
    const info=crypto.publicInfo(bytes);
    const entropy=await call('getRandomValues',{length:64});random=new Uint8Array(entropy.randomValues);if(random.length!==64)throw Error('RANDOM_UNAVAILABLE');
    const binding=crypto.bind(info,random.slice(0,32));for(const packet of binding.packets)await write(packet);check();
    let trusted=false;
    if(bindingKey){
      const tag=management.proof(bindingKey,'phone',info,binding.commitment);
      try{await write(Uint8Array.from([0x15,...tag]));}
      catch(error){check();throw Error('无法验证绑定，请重新扫描。若已更换绑定，请选择「重新绑定」。');}
      const answer=await read(), expected=management.proof(bindingKey,'radio',info,binding.commitment);
      if(answer.length!==17 || answer[0]!==0x15 || !expected.every((b,i)=>b===answer[i+1]))
        throw Error('绑定身份不一致。请确认设备，必要时清除本机绑定并在手台重新授权。');
      trusted=true;
    }
    return {trusted,code:binding.code,close,async submit(settings){
      try{
        if(!settings.manageOnly)crypto.validate(settings);progress(trusted?'已验证绑定身份':'核对两边确认码后，请在手台按 MENU 授权。');
        let approved=false;
        for(let i=0;i<120;i++){const s=await poll(false);if(s.state===2){approved=true;break;}if(s.state!==1)throw Error('SESSION_EXPIRED');await pause(500);}
        if(!approved)throw Error('手台授权超时，请重新连接。');
        check();const request=crypto.encrypt(info,settings,random);secret=request.secret;
        progress('正在建立加密会话…');
        for(const packet of request.packets){check();await write(packet);await pause(30);}
        progress(settings.manageOnly?'正在获取手台的局域网地址…':'手台正在连接 Wi-Fi（切到系统热点页不会中断手台连网）…');
        for(let i=0;i<120;i++){
          const result=await poll(true);
          if(result.state===5){if(result.ip==='0.0.0.0')throw Error('INVALID_IP');if(settings.management || settings.manageOnly){result.secret=secret.slice();result.bindingKey=bindingKey || management.bindingKey(secret);}return result;}
          if(result.state!==4){
            const base=resultText[result.state]||'UNEXPECTED_STATE';
            const detail=formatDiag(result.diag);
            throw Error(detail?base+'（'+detail+'）':base);
          }
          if(!settings.manageOnly && result.diag)progress('手台连网中：'+formatDiag(result.diag));
          await pause(500);check();
        }
        throw Error('未收到最终结果，请查看手台网络状态。');
      }finally{close();}
    }};
  }catch(error){close();throw error;}
}
module.exports={prepareWifi};
