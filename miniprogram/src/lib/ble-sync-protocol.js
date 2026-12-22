const forge = require('../generated/forge');
const x25519 = require('./x25519');
const { inflateRaw } = require('./inflate-raw');

const SERVICE = '641f2000-cf44-4c44-9121-b0219fd08011';
const RX_CHAR = '641f2010-cf44-4c44-9121-b0219fd08011';
const TX_CHAR = '641f2011-cf44-4c44-9121-b0219fd08011';

const FRAME_HEADER = 0x10;
const FRAME_CONT = 0x11;

const MSG_HELLO_REQ = 0x01;
const MSG_HELLO_RESP = 0x02;
const MSG_REQ = 0x03;
const MSG_RESP = 0x04;

const FLAG_DEFLATE = 0x01;
const DIR_PHONE_TO_RADIO = 0x01;
const DIR_RADIO_TO_PHONE = 0x02;
const MIN_CHUNK = 20;
const MAX_CHUNK = 240;
const MAX_MESSAGE_BYTES = 256 * 1024;
const KDF_LABEL = 'neotalkie-ble-v1';

function bytesToBinary(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

function binaryToBytes(str) {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
  return out;
}

function utf8Encode(str) {
  return binaryToBytes(forge.util.encodeUtf8(str));
}

function utf8Decode(bytes) {
  return forge.util.decodeUtf8(bytesToBinary(bytes));
}

function makeNonce(dir, seq) {
  const nonce = new Uint8Array(12);
  nonce[0] = dir;
  nonce[4] = (seq >>> 24) & 0xff;
  nonce[5] = (seq >>> 16) & 0xff;
  nonce[6] = (seq >>> 8) & 0xff;
  nonce[7] = seq & 0xff;
  return nonce;
}

function makeAad(dir, seq) {
  return new Uint8Array([
    dir,
    (seq >>> 24) & 0xff,
    (seq >>> 16) & 0xff,
    (seq >>> 8) & 0xff,
    seq & 0xff
  ]);
}

function deriveSessionKey(shared, clientPub, serverPub) {
  const md = forge.md.sha256.create();
  md.update(KDF_LABEL, 'raw');
  md.update(bytesToBinary(shared), 'raw');
  md.update(bytesToBinary(clientPub), 'raw');
  md.update(bytesToBinary(serverPub), 'raw');
  return binaryToBytes(md.digest().getBytes());
}

function gcmEncrypt(key, dir, seq, plainBytes) {
  const cipher = forge.cipher.createCipher('AES-GCM', bytesToBinary(key));
  cipher.start({
    iv: bytesToBinary(makeNonce(dir, seq)),
    additionalData: bytesToBinary(makeAad(dir, seq)),
    tagLength: 128
  });
  cipher.update(forge.util.createBuffer(bytesToBinary(plainBytes), 'raw'));
  cipher.finish();
  const ct = binaryToBytes(cipher.output.getBytes());
  const tag = binaryToBytes(cipher.mode.tag.getBytes());
  const out = new Uint8Array(ct.length + tag.length);
  out.set(ct, 0);
  out.set(tag, ct.length);
  return out;
}

function gcmDecrypt(key, dir, seq, ctWithTag) {
  if (!ctWithTag || ctWithTag.length < 16) throw new Error('密文长度无效');
  const ct = ctWithTag.subarray(0, ctWithTag.length - 16);
  const tag = ctWithTag.subarray(ctWithTag.length - 16);
  const decipher = forge.cipher.createDecipher('AES-GCM', bytesToBinary(key));
  decipher.start({
    iv: bytesToBinary(makeNonce(dir, seq)),
    additionalData: bytesToBinary(makeAad(dir, seq)),
    tagLength: 128,
    tag: forge.util.createBuffer(bytesToBinary(tag), 'raw')
  });
  decipher.update(forge.util.createBuffer(bytesToBinary(ct), 'raw'));
  if (!decipher.finish()) throw new Error('蓝牙数据校验失败');
  return binaryToBytes(decipher.output.getBytes());
}

function frameMessage(msgType, flags, payload, chunkLimit = MIN_CHUNK) {
  const bytes = payload instanceof Uint8Array ? payload : new Uint8Array(payload);
  const limit = Math.max(MIN_CHUNK, Math.min(MAX_CHUNK, chunkLimit));
  const frames = [];
  const firstCap = limit - 6;
  const firstLen = Math.min(firstCap, bytes.length);
  const header = new Uint8Array(6 + firstLen);
  header[0] = FRAME_HEADER;
  header[1] = msgType & 0xff;
  header[2] = flags & 0xff;
  header[3] = (bytes.length >>> 16) & 0xff;
  header[4] = (bytes.length >>> 8) & 0xff;
  header[5] = bytes.length & 0xff;
  header.set(bytes.subarray(0, firstLen), 6);
  frames.push(header);

  let offset = firstLen;
  let seq = 1;
  const contCap = limit - 3;
  while (offset < bytes.length) {
    const len = Math.min(contCap, bytes.length - offset);
    const cont = new Uint8Array(3 + len);
    cont[0] = FRAME_CONT;
    cont[1] = (seq >>> 8) & 0xff;
    cont[2] = seq & 0xff;
    cont.set(bytes.subarray(offset, offset + len), 3);
    frames.push(cont);
    offset += len;
    seq++;
  }
  return frames;
}

class MessageReassembler {
  constructor() {
    this.reset();
  }
  reset() {
    this.type = 0;
    this.flags = 0;
    this.expected = 0;
    this.offset = 0;
    this.nextSeq = 0;
    this.buf = null;
  }
  feed(frameInput) {
    const frame = frameInput instanceof Uint8Array ? frameInput : new Uint8Array(frameInput);
    if (frame.length < 3) throw new Error('帧长度无效');
    const kind = frame[0];
    if (kind === FRAME_HEADER) {
      if (frame.length < 6) throw new Error('帧头长度无效');
      const total = (frame[3] << 16) | (frame[4] << 8) | frame[5];
      if (total < 0 || total > MAX_MESSAGE_BYTES) throw new Error('消息超出长度限制');
      const dataLen = frame.length - 6;
      if (dataLen > total) throw new Error('首帧溢出');
      this.type = frame[1];
      this.flags = frame[2];
      this.expected = total;
      this.buf = new Uint8Array(total);
      this.buf.set(frame.subarray(6), 0);
      this.offset = dataLen;
      this.nextSeq = 1;
    } else if (kind === FRAME_CONT) {
      if (!this.buf) throw new Error('意外的续帧');
      const seq = (frame[1] << 8) | frame[2];
      if (seq !== this.nextSeq) throw new Error('分包序号错乱');
      const dataLen = frame.length - 3;
      if (dataLen <= 0 || this.offset + dataLen > this.expected) throw new Error('续帧溢出');
      this.buf.set(frame.subarray(3), this.offset);
      this.offset += dataLen;
      this.nextSeq++;
    } else {
      throw new Error('未知帧类型');
    }
    if (this.offset === this.expected) {
      const done = { type: this.type, flags: this.flags, payload: this.buf };
      this.reset();
      return done;
    }
    return null;
  }
}

function createSyncCrypto(randomBytes) {
  const clientPriv = randomBytes(32);
  const clientPub = x25519.publicFromPrivate(clientPriv);
  let sessionKey = null;
  let txSeq = 0;
  let rxSeq = 0;

  return {
    clientPublic() {
      return clientPub;
    },
    finishHello(serverPub) {
      if (!serverPub || serverPub.length !== 32) throw new Error('手台公钥无效');
      const shared = x25519.scalarmult(clientPriv, serverPub);
      if (x25519.isAllZero(shared)) throw new Error('密钥协商失败');
      sessionKey = deriveSessionKey(shared, clientPub, serverPub);
      shared.fill(0);
      clientPriv.fill(0);
      txSeq = 0;
      rxSeq = 0;
    },
    encryptRequest(obj) {
      if (!sessionKey) throw new Error('加密会话未建立');
      const plain = utf8Encode(JSON.stringify(obj));
      return gcmEncrypt(sessionKey, DIR_PHONE_TO_RADIO, ++txSeq, plain);
    },
    decryptResponse(ciphertext, flags) {
      if (!sessionKey) throw new Error('加密会话未建立');
      let plain = gcmDecrypt(sessionKey, DIR_RADIO_TO_PHONE, ++rxSeq, ciphertext);
      if ((flags & FLAG_DEFLATE) !== 0) {
        plain = inflateRaw(plain);
      }
      return JSON.parse(utf8Decode(plain));
    },
    destroy() {
      clientPriv.fill(0);
      if (sessionKey) { sessionKey.fill(0); sessionKey = null; }
    }
  };
}

function validateWifiInput(wifi) {
  const ssid = String(wifi.ssid || '');
  const ssidBytes = utf8Encode(ssid);
  if (ssidBytes.length < 1 || ssidBytes.length > 32 || ssid.includes('\0')) {
    throw new Error('Wi-Fi 名称长度需为 1–32 字节');
  }
  if (!wifi.open) {
    const pw = String(wifi.password || '');
    if (pw.length < 8 || pw.length > 63) throw new Error('Wi-Fi 密码需为 8–63 位字符');
    for (let i = 0; i < pw.length; i++) {
      const code = pw.charCodeAt(i);
      if (code < 32 || code > 126) throw new Error('Wi-Fi 密码仅支持可见 ASCII 字符');
    }
  }
}

module.exports = {
  SERVICE, RX_CHAR, TX_CHAR,
  FRAME_HEADER, FRAME_CONT,
  MSG_HELLO_REQ, MSG_HELLO_RESP, MSG_REQ, MSG_RESP,
  FLAG_DEFLATE, MIN_CHUNK, MAX_CHUNK,
  frameMessage, MessageReassembler, createSyncCrypto,
  utf8Encode, utf8Decode, validateWifiInput
};
