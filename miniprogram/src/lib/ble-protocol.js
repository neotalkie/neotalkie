const SERVICE = '641f2000-cf44-4c44-9121-b0219fd08011';
const VALUE = '641f2001-cf44-4c44-9121-b0219fd08011';
const SAMPLE = 'NeoTalkie|测试网络_日本語_é|BLE';
function utf8(text) {
  const encoded = encodeURIComponent(text), out = [];
  for (let i=0;i<encoded.length;i++) {
    if (encoded[i]==='%') { out.push(parseInt(encoded.slice(i+1,i+3),16)); i+=2; }
    else out.push(encoded.charCodeAt(i));
  }
  return new Uint8Array(out);
}
function frames(nonce) {
  if (!/^[0-9a-f]{8}$/.test(nonce)) throw Error('Invalid request ID');
  const data = utf8(SAMPLE), header = new Uint8Array(7);
  header[0]=1; header[1]=data.length>>8; header[2]=data.length&255;
  for(let i=0;i<4;i++)header[3+i]=parseInt(nonce.slice(i*2,i*2+2),16);
  const packets=[header];
  for(let i=0,seq=0;i<data.length;i+=18,seq++) {
    const part=data.slice(i,i+18), packet=new Uint8Array(part.length+2);
    packet[0]=2;packet[1]=seq;packet.set(part,2);packets.push(packet);
  }
  return {packets, length:data.length, expected:'NT1:OK:'+nonce+':'+data.length};
}
function ascii(buffer) { return Array.from(new Uint8Array(buffer), byte=>String.fromCharCode(byte)).join(''); }
module.exports={SERVICE,VALUE,SAMPLE,utf8,frames,ascii};
