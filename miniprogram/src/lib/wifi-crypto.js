const forge=require('../generated/forge');
forge.options.usePureJavaScript=true;
forge.random.getBytesSync=()=>{throw Error('USE_SYSTEM_RANDOM');};
const {utf8}=require('./ble-protocol');
const WIFI_VALUE='641f2002-cf44-4c44-9121-b0219fd08011';
const binary=bytes=>Array.from(bytes,b=>String.fromCharCode(b)).join('');
function publicInfo(bytes){
  if(bytes.length!==272 || !(bytes[0]&128) || !(bytes[255]&1))throw Error('INVALID_PUBLIC_KEY');
  return {bytes};
}
function bind(info,secret){
  if(secret.length!==32)throw Error('RANDOM_UNAVAILABLE');
  const commitment=Uint8Array.from(forge.md.sha256.create().update(binary(secret)).digest().getBytes(),c=>c.charCodeAt(0));
  const hash=forge.md.sha256.create().update(binary(info.bytes)).update(binary(commitment)).digest().toHex().slice(0,12).toUpperCase();
  const first=new Uint8Array(20),last=new Uint8Array(16);first.set([0x14,0]);first.set(commitment.slice(0,18),2);last.set([0x14,1]);last.set(commitment.slice(18),2);
  return {code:hash.slice(0,6)+' '+hash.slice(6),commitment,packets:[first,last]};
}
function validate(settings){
  const ssid=utf8(settings.ssid||''),password=utf8(settings.password||''),open=settings.security==='open';
  if(ssid.length<1 || ssid.length>32 || ssid.includes(0))throw Error('Wi-Fi 名称须为 1–32 字节，不能包含空字符。');
  if(!open && (password.length<8 || password.length>63 || !/^[\x20-\x7e]+$/.test(settings.password)))throw Error('WPA/WPA2 密码须为 8–63 位英文、数字或符号。');
  return {ssid,password:open?new Uint8Array():password,open,hidden:!!settings.hidden};
}
function encrypt(info,settings,random){
  if(random.length!==64)throw Error('RANDOM_UNAVAILABLE');
  const {ssid,password,open,hidden}=settings.manageOnly ? {ssid:[],password:new Uint8Array(),open:true,hidden:false} : validate(settings),secret=random.slice(0,32);
  const body=new Uint8Array(53+ssid.length+password.length);body[0]=settings.manageOnly?3:settings.management?2:1;body.set(info.bytes.slice(256),1);body.set(secret,17);
  body[49]=ssid.length;body[50]=password.length;body[51]=open?0:1;body[52]=hidden?1:0;body.set(ssid,53);body.set(password,53+ssid.length);
  const n=new forge.jsbn.BigInteger(forge.util.bytesToHex(binary(info.bytes.slice(0,256))),16);
  const key=forge.pki.rsa.setPublicKey(n,new forge.jsbn.BigInteger('10001',16));
  const result=key.encrypt(binary(body),'RSA-OAEP',{md:forge.md.sha256.create(),mgf1:{md:forge.md.sha256.create()},seed:binary(random.slice(32))});
  body.fill(0);password.fill(0);random.fill(0);
  const encrypted=Uint8Array.from(result,c=>c.charCodeAt(0));
  const packets=[new Uint8Array([0x12,1,0])];
  for(let i=0,seq=0;i<encrypted.length;i+=18,seq++){const part=encrypted.slice(i,i+18),p=new Uint8Array(part.length+2);p[0]=0x13;p[1]=seq;p.set(part,2);packets.push(p);}
  return {packets,secret};
}
function status(reply,counter,secret){
  if(reply.length!==20 || reply[0]!==0x11 || reply[2]!==counter>>8 || reply[3]!==(counter&255))throw Error('STATUS_MISMATCH');
  if(secret){
    const h=forge.hmac.create();h.start('sha256',binary(secret));h.update(binary(reply.slice(0,8)));const expected=h.digest().getBytes(12);
    let diff=0;for(let i=0;i<12;i++)diff|=reply[i+8]^expected.charCodeAt(i);if(diff)throw Error('STATUS_AUTH_FAILED');
  }
  const state=reply[1], ip=Array.from(reply.slice(4,8)).join('.');
  if(state!==5 && (reply[4]||reply[5]||reply[6]||reply[7])){
    return {state,ip,diag:{phase:reply[4],flags:reply[5],rssi:reply[6]?-reply[6]:null,extra:reply[7]}};
  }
  return {state,ip};
}
module.exports={WIFI_VALUE,publicInfo,bind,validate,encrypt,status};
