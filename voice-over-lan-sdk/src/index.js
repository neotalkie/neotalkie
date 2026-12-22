export {
  DEFAULT_PORT,
  DEFAULT_WS_PATH,
  MAX_WS_BINARY_FRAME,
  VoiceOverLanAuthError,
  VoiceOverLanClient,
  normalizeConfirmationCode,
  resolveEndpoints,
} from "./client.js";

export {
  DEFAULT_CHANNELS,
  DEFAULT_FRAME_MS,
  DEFAULT_SAMPLE_RATE,
  SUPPORTED_DOWNLINK_RATES,
  computeRms,
  concatBytes,
  encodeWav,
  float32ToPcm16,
  frameByteLength,
  pcm16ToFloat32,
  pcm16ToInt16,
  toUint8Array,
} from "./audio.js";

export {
  MDNS_PROTOCOL,
  MDNS_SERVICE_TYPE,
  createDiscoveryBrowser,
  discoverDevices,
  normalizeBonjourService,
} from "./discovery.js";
