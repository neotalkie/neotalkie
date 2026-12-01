import test from "node:test";
import assert from "node:assert/strict";
import {
  computeRms,
  concatBytes,
  encodeWav,
  float32ToPcm16,
  frameByteLength,
  pcm16ToFloat32,
  pcm16ToInt16,
} from "../src/audio.js";

test("frameByteLength computes 20ms mono PCM16 sizes", () => {
  assert.equal(frameByteLength(16000, 20), 640);
  assert.equal(frameByteLength(24000, 20), 960);
  assert.equal(frameByteLength(8000, 20), 320);
});

test("float32ToPcm16 and pcm16ToFloat32 round-trip and computeRms", () => {
  const input = new Float32Array([0, 0.5, -0.5, 1, -1]);
  const pcm = float32ToPcm16(input);
  assert.equal(pcm.byteLength, 10);

  const int16 = pcm16ToInt16(pcm);
  assert.equal(int16[0], 0);
  assert.equal(int16[1], 16384);
  assert.equal(int16[2], -16384);
  assert.equal(int16[3], 32767);
  assert.equal(int16[4], -32768);

  const restored = pcm16ToFloat32(pcm);
  assert.ok(Math.abs(restored[1] - 0.5) < 0.001);
  assert.ok(Math.abs(restored[2] + 0.5) < 0.001);

  const rms = computeRms(pcm);
  assert.ok(rms > 0.7 && rms < 0.72, `unexpected rms ${rms}`);
});

test("encodeWav produces valid RIFF WAVE header and payload", () => {
  const pcm = concatBytes([new Uint8Array([1, 2, 3, 4]), new Uint8Array([5, 6])]);
  const wav = encodeWav(pcm, { sampleRate: 16000, channels: 1 });
  assert.equal(wav.byteLength, 44 + 6);
  const view = new DataView(wav.buffer);
  assert.equal(new TextDecoder().decode(wav.subarray(0, 4)), "RIFF");
  assert.equal(view.getUint32(4, true), 36 + 6);
  assert.equal(new TextDecoder().decode(wav.subarray(8, 12)), "WAVE");
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), 16000);
  assert.equal(view.getUint32(40, true), 6);
  assert.deepEqual([...wav.subarray(44)], [1, 2, 3, 4, 5, 6]);
});
