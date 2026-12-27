/**
 * Audio helpers for NeoTalkie Voice over Lan (16-bit signed little-endian mono PCM).
 */

export const DEFAULT_SAMPLE_RATE = 16000;
export const DEFAULT_CHANNELS = 1;
export const DEFAULT_FRAME_MS = 20;
export const SUPPORTED_DOWNLINK_RATES = Object.freeze([8000, 16000, 24000, 44100, 48000]);

/**
 * Returns the byte count for one mono 16-bit PCM frame of the given duration.
 */
export function frameByteLength(sampleRate = DEFAULT_SAMPLE_RATE, frameMs = DEFAULT_FRAME_MS, channels = DEFAULT_CHANNELS) {
  return Math.max(2, Math.round((sampleRate * frameMs) / 1000) * channels * 2);
}

/**
 * Normalizes ArrayBuffer / TypedArray input into a Uint8Array view.
 */
export function toUint8Array(data) {
  if (data instanceof Uint8Array) return data;
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }
  throw new TypeError("Expected Uint8Array, ArrayBufferView, or ArrayBuffer");
}

/**
 * Concatenates multiple Uint8Array chunks into a single Uint8Array.
 */
export function concatBytes(chunks) {
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

/**
 * Converts PCM16 LE bytes to an Int16Array (copies only when byteOffset is odd).
 */
export function pcm16ToInt16(data) {
  const bytes = toUint8Array(data);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  if (bytes.byteOffset % 2 === 0) {
    return new Int16Array(bytes.buffer, bytes.byteOffset, sampleCount);
  }
  const copy = new Uint8Array(sampleCount * 2);
  copy.set(bytes.subarray(0, sampleCount * 2));
  return new Int16Array(copy.buffer);
}

/**
 * Converts PCM16 LE bytes to normalized Float32Array samples in [-1, 1].
 */
export function pcm16ToFloat32(data) {
  const view = pcm16ToInt16(data);
  const out = new Float32Array(view.length);
  for (let i = 0; i < view.length; i++) {
    out[i] = view[i] / 32768;
  }
  return out;
}

/**
 * Converts normalized Float32Array samples in [-1, 1] to PCM16 LE Uint8Array.
 */
export function float32ToPcm16(samples) {
  const out = new Uint8Array(samples.length * 2);
  const dv = new DataView(out.buffer);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const s = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    dv.setInt16(i * 2, s, true);
  }
  return out;
}

/**
 * Computes root-mean-square energy in [0, 1] for a PCM16 LE frame.
 */
export function computeRms(data) {
  const samples = data instanceof Int16Array ? data : pcm16ToInt16(data);
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i] / 32768;
    sum += v * v;
  }
  return Math.sqrt(sum / samples.length);
}

/**
 * Encodes raw PCM16 LE audio into a standard RIFF WAVE container.
 */
export function encodeWav(data, options = {}) {
  const pcm = toUint8Array(data);
  const sampleRate = options.sampleRate ?? DEFAULT_SAMPLE_RATE;
  const channels = options.channels ?? DEFAULT_CHANNELS;
  const bitsPerSample = 16;
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);

  const wav = new Uint8Array(44 + pcm.byteLength);
  const view = new DataView(wav.buffer);
  writeAscii(wav, 0, "RIFF");
  view.setUint32(4, 36 + pcm.byteLength, true);
  writeAscii(wav, 8, "WAVE");
  writeAscii(wav, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // AudioFormat = PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(wav, 36, "data");
  view.setUint32(40, pcm.byteLength, true);
  wav.set(pcm, 44);
  return wav;
}

function writeAscii(target, offset, text) {
  for (let i = 0; i < text.length; i++) {
    target[offset + i] = text.charCodeAt(i);
  }
}
