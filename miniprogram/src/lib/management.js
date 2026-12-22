const forge = require('../generated/forge');
const binary = bytes => Array.from(bytes, b => String.fromCharCode(b)).join('');
const bytes = str => Uint8Array.from(str, c => c.charCodeAt(0));
function mac(key, message) {
  const h = forge.hmac.create();
  h.start('sha256', key);
  h.update(message);
  return h.digest().getBytes();
}
function proof(key, role, info, commitment) {
  return bytes(mac(forge.util.hexToBytes(key), role + binary(info.bytes) + binary(commitment)).slice(0, 16));
}
function bindingKey(secret) {
  return forge.util.bytesToHex(mac(binary(secret), 'binding-v1'));
}
function nonce(sequence, response) {
  const iv = forge.util.createBuffer();
  iv.putInt32(response ? 2 : 1);
  iv.putInt32(0);
  iv.putInt32(sequence);
  return iv.getBytes();
}
function envelope(key, sequence, data, decrypt) {
  const options = {iv:nonce(sequence,decrypt), tagLength:128};
  const cipher = decrypt ? forge.cipher.createDecipher('AES-GCM',key) : forge.cipher.createCipher('AES-GCM',key);
  if (decrypt) {
    const raw = forge.util.decode64(data);
    options.tag = forge.util.createBuffer(raw.slice(-16));
    data = raw.slice(0,-16);
  } else data = forge.util.encodeUtf8(JSON.stringify(data));
  cipher.start(options);
  cipher.update(forge.util.createBuffer(data));
  if (!cipher.finish()) throw Error('手台身份校验失败，请重新连接');
  const output = cipher.output.getBytes();
  return decrypt ? JSON.parse(forge.util.decodeUtf8(output)) : forge.util.encode64(output + cipher.mode.tag.getBytes());
}
function connectionError(message) {
  return Object.assign(new Error(message), {connectionLost:true});
}
const TALK = 'com.neotalkie.talk';
const PORT = 38672;
function validAddress(ip) {
  return typeof ip==='string' && ip.split('.').length===4 &&
    ip.split('.').every(s=>/^(0|[1-9]\d{0,2})$/.test(s) && Number(s)<=255) &&
    Number(ip.split('.')[0])>0 && Number(ip.split('.')[0])<224;
}
function post(ip,port,path,data,timeout) {
  if(!validAddress(ip))throw Error('请输入手台网络状态页显示的 IPv4 地址');
  return new Promise((resolve,reject)=>wx.request({
    url:'http://'+ip+':'+port+'/'+path,method:'POST',data,
    header:{'content-type':'text/plain'},timeout,dataType:'text',responseType:'text',
    success:res=>res.statusCode===200?resolve(res.data):reject(connectionError('管理会话已失效，请重新连接手台')),
    fail:()=>reject(connectionError('无法访问手台，请检查同一 Wi-Fi、后台管理开关和手台 IP'))
  }));
}
function session(ip,port,key,name) {
  let counter=0, closed=false;
  return {ip,name,close(){closed=true;key=null;}, async request(op,data={},app=TALK) {
    if(closed)throw connectionError('连接已关闭');
    const seq=++counter;
    const payload=envelope(key,seq,{app,api:1,op,data},false);
    const response=await post(ip,port,'manage',seq+' '+payload,25000);
    if(closed)throw connectionError('连接已关闭');
    let result;
    try { result=envelope(key,seq,response,true); }
    catch(e){throw connectionError('手台响应校验失败，请重新连接');}
    if(result.error)throw Object.assign(Error(result.error),{code:result.code});
    return result;
  }};
}
function open(ip,secret,name) {
  return session(ip,38671,mac(binary(secret),'management-v1'),name);
}
async function authenticate(ip,binding) {
  if(!/^[0-9a-f]{64}$/.test(binding))throw Error('请先通过蓝牙绑定这台手台');
  const random=await new Promise((resolve,reject)=>wx.getRandomValues({length:32,
    success:r=>resolve(new Uint8Array(r.randomValues)),fail:()=>reject(Error('系统随机数不可用'))}));
  if(random.length!==32)throw Error('系统随机数不可用');
  const client=forge.util.bytesToHex(binary(random));
  const answer=await post(ip,PORT,'hello',client,4500);
  if(typeof answer!=='string' || !/^[0-9a-f]{64} [0-9a-f]{64}$/.test(answer))
    throw Error('无法验证手台身份，请核对地址和绑定');
  const [radio,proof]=answer.split(' ');
  const derive=role=>mac(forge.util.hexToBytes(binding),'lan-v1/'+role+'/'+client+'/'+radio);
  if(forge.util.bytesToHex(derive('radio'))!==proof)throw Error('手台身份与绑定不一致，请核对地址或重新绑定');
  await post(ip,PORT,'session',forge.util.bytesToHex(derive('phone')),4500);
  return derive('session');
}
async function reconnect(ip,binding,name) {
  let transport=session(ip,PORT,await authenticate(ip,binding),name);
  let lastUse=Date.now(),closed=false;
  async function renew(){
    const key=await authenticate(ip,binding);
    if(closed)throw connectionError('连接已关闭');
    transport.close();
    transport=session(ip,PORT,key,name);
  }
  return {ip,name,close(){closed=true;transport.close();},async request(op,data,app){
    if(closed)throw connectionError('连接已关闭');
    if(Date.now()-lastUse>=240000)await renew();
    try{return await transport.request(op,data,app);}
    catch(error){
      if(closed || !error.connectionLost || (op!=='info' && op!=='records'))throw error;
      await renew();
      return transport.request(op,data,app);
    }finally{lastUse=Date.now();}
  }};
}
async function inspect(lan) {
  const device=await lan.request('info',{},'device');
  if (typeof device.deviceName==='string' && /^NeoTalkie-[0-9A-F]{4}$/.test(device.deviceName)) lan.name=device.deviceName;
  // Older firmware returned combined device and Talk information for info.
  if(!Array.isArray(device.apps) && Array.isArray(device.channels)) {
    lan.device={battery:device.battery,serial:device.serial,firmware:device.firmware};
    lan.initial=device;
    return;
  }
  lan.device=device;
  const talk=(device.apps||[]).find(app=>app.id===TALK);
  if(talk && talk.available && talk.api===1){
    try { lan.initial=await lan.request('info'); }
    catch(error){ if(error.connectionLost)throw error; lan.appError=error.message; }
  }else lan.appError='语音对讲不可用，请检查对讲 APK 及版本';
}
function knownRadios() {
  const known=wx.getStorageSync('knownRadios')||[];
  if (!known.some(device=>Object.prototype.hasOwnProperty.call(device,'alias'))) return known;
  const devices=known.map(({alias,...device})=>device);
  wx.setStorageSync('knownRadios',devices);
  return devices;
}
function remember({id,name,ip}) {
  const known=knownRadios();
  wx.setStorageSync('knownRadios',[{id,name,ip},...known.filter(d=>d.id!==id)].slice(0,20));
}
function forget(id) {
  const known=knownRadios().filter(d=>d.id!==id);
  wx.setStorageSync('knownRadios',known);
  wx.removeStorageSync('radio-binding:'+id);
  return known;
}
module.exports={open,reconnect,inspect,knownRadios,remember,forget,validAddress,proof,bindingKey,envelope};
