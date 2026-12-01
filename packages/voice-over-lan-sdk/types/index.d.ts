export type ConnectionState =
  | "idle"
  | "connecting"
  | "authenticating"
  | "connected"
  | "disconnected";

export type HandsetKey = "ptt" | "up" | "down";
export type KeyState = "down" | "up";
export type AuthFailureReason =
  | "invalid_code"
  | "already_connected"
  | "code_rotated"
  | "rate_limited";

export interface DeviceInfo {
  device: string;
  rate: number;
  channels: number;
  format: string;
}

export interface HandsetStatus {
  device: string;
  app: string;
  connected: boolean;
  ws: string;
}

export interface KeySnapshot {
  ptt: boolean;
  up: boolean;
  down: boolean;
}

export interface KeyEvent {
  key: HandsetKey;
  state: KeyState;
  down: boolean;
  ts: number;
}

export interface AudioStartEvent {
  id: number;
  rate: number;
  channels: number;
  format: string;
}

export interface AudioFrameEvent {
  id: number;
  pcm: Uint8Array;
  int16: Int16Array;
  rms: number;
  frameIndex: number;
  byteLength: number;
  rate: number;
  channels: number;
}

export interface AudioEndEvent {
  id: number;
  frameCount: number;
  byteLength: number;
  durationMs: number;
  rate: number;
  channels: number;
  pcm: Uint8Array | null;
  toWav(): Uint8Array;
}

export interface AudioInterruptedEvent {
  activeDownlink: boolean;
}

export interface StateChangeEvent {
  state: ConnectionState;
  previous: ConnectionState;
}

export interface DisconnectedEvent {
  code: number;
  reason: string;
  wasClean: boolean;
}

export interface PongEvent {
  rttMs: number;
}

export interface VoiceOverLanEventMap {
  state: StateChangeEvent;
  connected: DeviceInfo;
  disconnected: DisconnectedEvent;
  error: Error;
  pong: PongEvent;
  key: KeyEvent;
  "key:down": KeyEvent;
  "key:up": KeyEvent;
  "ptt:down": KeyEvent;
  "ptt:up": KeyEvent;
  "up:down": KeyEvent;
  "up:up": KeyEvent;
  "down:down": KeyEvent;
  "down:up": KeyEvent;
  "audio:start": AudioStartEvent;
  "audio:frame": AudioFrameEvent;
  "audio:end": AudioEndEvent;
  "audio:interrupted": AudioInterruptedEvent;
}

export interface VoiceOverLanClientOptions {
  host?: string;
  port?: number;
  url?: string;
  wsPath?: string;
  secure?: boolean;
  clientName?: string;
  collectUtterance?: boolean;
  heartbeatIntervalMs?: number;
  connectTimeoutMs?: number;
  WebSocket?: typeof WebSocket;
  fetch?: typeof fetch;
}

export interface StartAudioDownOptions {
  rate?: number;
  frameMs?: number;
  frameBytes?: number;
}

export interface PlayPcmOptions extends StartAudioDownOptions {
  pace?: boolean;
  signal?: AbortSignal;
}

export interface PlayPcmResult {
  interrupted: boolean;
  aborted: boolean;
  bytesSent: number;
  framesSent: number;
}

export interface DownlinkStream {
  readonly rate: number;
  readonly frameBytes: number;
  readonly active: boolean;
  readonly interrupted: boolean;
  readonly bytesSent: number;
  readonly framesSent: number;
  write(chunk: Uint8Array | ArrayBufferView | ArrayBuffer): boolean;
  end(): void;
}

export declare const DEFAULT_PORT: number;
export declare const DEFAULT_WS_PATH: string;
export declare const MAX_WS_BINARY_FRAME: number;
export declare const DEFAULT_SAMPLE_RATE: number;
export declare const DEFAULT_CHANNELS: number;
export declare const DEFAULT_FRAME_MS: number;
export declare const SUPPORTED_DOWNLINK_RATES: readonly number[];

export declare class VoiceOverLanAuthError extends Error {
  readonly reason: AuthFailureReason | string;
  readonly rotated: boolean;
  constructor(reason: string, rotated?: boolean);
}

export declare function normalizeConfirmationCode(raw: string | number): string;
export declare function resolveEndpoints(options: {
  host?: string;
  port?: number;
  url?: string;
  wsPath?: string;
  secure?: boolean;
}): { wsUrl: string; httpBaseUrl: string };

export declare class VoiceOverLanClient {
  readonly wsUrl: string;
  readonly httpBaseUrl: string;
  readonly clientName: string;
  readonly collectUtterance: boolean;
  readonly heartbeatIntervalMs: number;
  readonly connectTimeoutMs: number;
  readonly state: ConnectionState;
  readonly connected: boolean;
  readonly deviceInfo: DeviceInfo | null;
  readonly keys: KeySnapshot;

  constructor(options: VoiceOverLanClientOptions);

  on<K extends keyof VoiceOverLanEventMap>(
    event: K,
    handler: (payload: VoiceOverLanEventMap[K]) => void
  ): () => void;
  once<K extends keyof VoiceOverLanEventMap>(
    event: K,
    handler: (payload: VoiceOverLanEventMap[K]) => void
  ): () => void;
  off<K extends keyof VoiceOverLanEventMap>(
    event: K,
    handler: (payload: VoiceOverLanEventMap[K]) => void
  ): void;

  fetchStatus(options?: { signal?: AbortSignal }): Promise<HandsetStatus>;
  connect(code: string | number): Promise<DeviceInfo>;
  disconnect(code?: number, reason?: string): void;
  ping(timeoutMs?: number): Promise<number>;
  startAudioDown(options?: StartAudioDownOptions): DownlinkStream;
  playPcm(
    pcmData: Uint8Array | ArrayBufferView | ArrayBuffer,
    options?: PlayPcmOptions
  ): Promise<PlayPcmResult>;
}

export declare function frameByteLength(
  sampleRate?: number,
  frameMs?: number,
  channels?: number
): number;
export declare function toUint8Array(data: Uint8Array | ArrayBufferView | ArrayBuffer): Uint8Array;
export declare function concatBytes(chunks: readonly Uint8Array[]): Uint8Array;
export declare function pcm16ToInt16(data: Uint8Array | ArrayBufferView | ArrayBuffer): Int16Array;
export declare function pcm16ToFloat32(data: Uint8Array | ArrayBufferView | ArrayBuffer): Float32Array;
export declare function float32ToPcm16(samples: Float32Array | readonly number[]): Uint8Array;
export declare function computeRms(data: Int16Array | Uint8Array | ArrayBufferView | ArrayBuffer): number;
export declare function encodeWav(
  data: Uint8Array | ArrayBufferView | ArrayBuffer,
  options?: { sampleRate?: number; channels?: number }
): Uint8Array;

export {
  MDNS_PROTOCOL,
  MDNS_SERVICE_TYPE,
  createDiscoveryBrowser,
  discoverDevices,
  normalizeBonjourService,
} from "./discovery.js";
export type {
  DiscoverOptions,
  DiscoveredDevice,
  DiscoveryBrowser,
  DiscoveryBrowserOptions,
} from "./discovery.js";
