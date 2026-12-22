/**
 * Minimal, zero-dependency RFC 1951 raw DEFLATE decompressor (matches Java Deflater(..., true)).
 * Works in Node.js and WeChat Mini Program JS engines.
 */
const LEN_BASE = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
const LEN_EXTRA = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
const DIST_BASE = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
const DIST_EXTRA = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
const CL_ORDER = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];

function buildTree(lengths) {
  let maxBits = 0;
  const blCount = new Int32Array(16);
  for (let i = 0; i < lengths.length; i++) {
    const l = lengths[i];
    if (l > 0) {
      blCount[l]++;
      if (l > maxBits) maxBits = l;
    }
  }
  const nextCode = new Int32Array(16);
  let code = 0;
  for (let bits = 1; bits <= maxBits; bits++) {
    code = (code + blCount[bits - 1]) << 1;
    nextCode[bits] = code;
  }
  const table = new Map();
  for (let n = 0; n < lengths.length; n++) {
    const len = lengths[n];
    if (len !== 0) {
      table.set((len << 16) | nextCode[len]++, n);
    }
  }
  return { table, maxBits };
}

const FIXED_LIT = (() => {
  const l = new Uint8Array(288);
  for (let i = 0; i <= 143; i++) l[i] = 8;
  for (let i = 144; i <= 255; i++) l[i] = 9;
  for (let i = 256; i <= 279; i++) l[i] = 7;
  for (let i = 280; i <= 287; i++) l[i] = 8;
  return buildTree(l);
})();

const FIXED_DIST = (() => {
  const l = new Uint8Array(32);
  l.fill(5);
  return buildTree(l);
})();

function inflateRaw(input, maxBytes = 512 * 1024) {
  const data = input instanceof Uint8Array ? input : new Uint8Array(input);
  let pos = 0;
  let bitBuf = 0;
  let bitCount = 0;

  function readBits(n) {
    while (bitCount < n) {
      if (pos >= data.length) throw new Error('unexpected end of deflate stream');
      bitBuf |= data[pos++] << bitCount;
      bitCount += 8;
    }
    const val = bitBuf & ((1 << n) - 1);
    bitBuf >>>= n;
    bitCount -= n;
    return val;
  }

  function decode(tree) {
    let code = 0;
    for (let len = 1; len <= tree.maxBits; len++) {
      code = (code << 1) | readBits(1);
      const sym = tree.table.get((len << 16) | code);
      if (sym !== undefined) return sym;
    }
    throw new Error('invalid huffman code');
  }

  let out = new Uint8Array(Math.max(256, data.length * 3));
  let outLen = 0;

  function ensure(extra) {
    if (outLen + extra > maxBytes) throw new Error('inflated payload too large');
    if (outLen + extra <= out.length) return;
    let cap = out.length * 2;
    while (cap < outLen + extra) cap *= 2;
    const next = new Uint8Array(Math.min(cap, maxBytes));
    next.set(out.subarray(0, outLen));
    out = next;
  }

  let bfinal = 0;
  while (!bfinal) {
    bfinal = readBits(1);
    const btype = readBits(2);
    if (btype === 0) {
      bitBuf = 0;
      bitCount = 0;
      if (pos + 4 > data.length) throw new Error('truncated stored block');
      const len = data[pos] | (data[pos + 1] << 8);
      const nlen = data[pos + 2] | (data[pos + 3] << 8);
      pos += 4;
      if ((len ^ 0xffff) !== nlen) throw new Error('invalid stored block length');
      if (pos + len > data.length) throw new Error('truncated stored data');
      ensure(len);
      out.set(data.subarray(pos, pos + len), outLen);
      outLen += len;
      pos += len;
    } else if (btype === 1 || btype === 2) {
      let litTree = FIXED_LIT;
      let distTree = FIXED_DIST;
      if (btype === 2) {
        const hlit = readBits(5) + 257;
        const hdist = readBits(5) + 1;
        const hclen = readBits(4) + 4;
        const clLens = new Uint8Array(19);
        for (let i = 0; i < hclen; i++) clLens[CL_ORDER[i]] = readBits(3);
        const clTree = buildTree(clLens);
        const lengths = new Uint8Array(hlit + hdist);
        let idx = 0;
        while (idx < lengths.length) {
          const sym = decode(clTree);
          if (sym < 16) {
            lengths[idx++] = sym;
          } else if (sym === 16) {
            if (idx === 0) throw new Error('invalid repeat');
            const rep = readBits(2) + 3;
            const prev = lengths[idx - 1];
            for (let r = 0; r < rep; r++) lengths[idx++] = prev;
          } else if (sym === 17) {
            idx += readBits(3) + 3;
          } else if (sym === 18) {
            idx += readBits(7) + 11;
          } else {
            throw new Error('invalid cl symbol');
          }
        }
        litTree = buildTree(lengths.subarray(0, hlit));
        distTree = buildTree(lengths.subarray(hlit));
      }

      while (true) {
        const sym = decode(litTree);
        if (sym < 256) {
          ensure(1);
          out[outLen++] = sym;
        } else if (sym === 256) {
          break;
        } else {
          const li = sym - 257;
          if (li < 0 || li >= LEN_BASE.length) throw new Error('invalid length symbol');
          const length = LEN_BASE[li] + readBits(LEN_EXTRA[li]);
          const di = decode(distTree);
          if (di < 0 || di >= DIST_BASE.length) throw new Error('invalid dist symbol');
          const dist = DIST_BASE[di] + readBits(DIST_EXTRA[di]);
          if (dist > outLen) throw new Error('invalid back-reference');
          ensure(length);
          for (let i = 0; i < length; i++) {
            out[outLen] = out[outLen - dist];
            outLen++;
          }
        }
      }
    } else {
      throw new Error('invalid deflate block type');
    }
  }
  return out.subarray(0, outLen);
}

module.exports = { inflateRaw };
