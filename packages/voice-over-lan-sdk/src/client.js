import NodeWebSocket from "ws";
import {
  DEFAULT_CHANNELS,
  DEFAULT_FRAME_MS,
  DEFAULT_SAMPLE_RATE,
  SUPPORTED_DOWNLINK_RATES,
  computeRms,
  concatBytes,
  encodeWav,
  frameByteLength,
  pcm16ToInt16,
  toUint8Array,
} from "./audio.js";

export const DEFAULT_PORT = 8765;
export const DEFAULT_WS_PATH = "/ws";
export const MAX_WS_BINARY_FRAME = 262144;

/**
 * Structured error thrown when 6-digit confirmation code authentication fails.
 */
export class VoiceOverLanAuthError extends Error {
  constructor(reason, rotated = false) {
    super(describeAuthReason(reason));
    this.name = "VoiceOverLanAuthError";
    this.reason = reason || "invalid_code";
    this.rotated = Boolean(rotated);
  }
}

function describeAuthReason(reason) {
  switch (reason) {
    case "already_connected":
      return "Handset is already connected to another client";
    case "code_rotated":
      return "Too many failed attempts; handset rotated the confirmation code";
    case "rate_limited":
      return "Authentication temporarily rate limited; retry shortly";
    default:
      return "Invalid 6-digit confirmation code";
  }
}

/**
 * Strips non-digit characters and validates a 6-digit confirmation code.
 */
export function normalizeConfirmationCode(raw) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length !== 6) {
    throw new RangeError("Confirmation code must contain exactly 6 digits");
  }
  return digits;
}

/**
 * Resolves HTTP base URL and WebSocket URL from flexible endpoint options.
 */
export function resolveEndpoints(options = {}) {
  const wsPath = options.wsPath || DEFAULT_WS_PATH;
  const normalizedPath = wsPath.startsWith("/") ? wsPath : `/${wsPath}`;

  if (options.url) {
    const parsed = new URL(options.url);
    const isSecure = parsed.protocol === "wss:" || parsed.protocol === "https:";
    const wsProto = isSecure ? "wss:" : "ws:";
    const httpProto = isSecure ? "https:" : "http:";
    const pathname =
      parsed.protocol === "ws:" || parsed.protocol === "wss:"
        ? parsed.pathname && parsed.pathname !== "/"
          ? parsed.pathname
          : normalizedPath
        : normalizedPath;
    return {
      wsUrl: `${wsProto}//${parsed.host}${pathname}`,
      httpBaseUrl: `${httpProto}//${parsed.host}`,
    };
  }

  if (!options.host) {
    throw new TypeError("Either `host` or `url` must be provided");
  }
  const hasPort = /:\d+$/.test(options.host);
  const hostPort = hasPort ? options.host : `${options.host}:${options.port ?? DEFAULT_PORT}`;
  const isSecure = Boolean(options.secure);
  return {
    wsUrl: `${isSecure ? "wss" : "ws"}://${hostPort}${normalizedPath}`,
    httpBaseUrl: `${isSecure ? "https" : "http"}://${hostPort}`,
  };
}

/**
 * Client SDK for NeoTalkie Voice over Lan (`com.neotalkie.lanlink`).
 */
export class VoiceOverLanClient {
  constructor(options = {}) {
    const endpoints = resolveEndpoints(options);
    this.wsUrl = endpoints.wsUrl;
    this.httpBaseUrl = endpoints.httpBaseUrl;
    this.clientName = (options.clientName || "NeoTalkie JS SDK").trim().slice(0, 24) || "PC";
    this.collectUtterance = options.collectUtterance !== false;
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? 0;
    this.connectTimeoutMs = options.connectTimeoutMs ?? 10000;
    this._WebSocket = options.WebSocket || NodeWebSocket;
    this._fetch = options.fetch || globalThis.fetch;

    this._listeners = new Map();
    this._ws = null;
    this._state = "idle";
    this._deviceInfo = null;
    this._keys = { ptt: false, up: false, down: false };
    this._utteranceSeq = 0;
    this._activeUplink = null;
    this._activeDownlink = null;
    this._pendingPings = [];
    this._heartbeatTimer = null;
  }

  get state() {
    return this._state;
  }

  get connected() {
    return this._state === "connected";
  }

  get deviceInfo() {
    return this._deviceInfo ? { ...this._deviceInfo } : null;
  }

  get keys() {
    return { ...this._keys };
  }

  on(event, handler) {
    let set = this._listeners.get(event);
    if (!set) {
      set = new Set();
      this._listeners.set(event, set);
    }
    set.add(handler);
    return () => this.off(event, handler);
  }

  once(event, handler) {
    const wrapped = (payload) => {
      this.off(event, wrapped);
      handler(payload);
    };
    return this.on(event, wrapped);
  }

  off(event, handler) {
    const set = this._listeners.get(event);
    if (!set) return;
    set.delete(handler);
    if (set.size === 0) this._listeners.delete(event);
  }

  /**
   * Queries the handset's HTTP `/status` endpoint without opening a WebSocket.
   */
  async fetchStatus(options = {}) {
    if (typeof this._fetch !== "function") {
      throw new Error("Global fetch is unavailable; provide options.fetch");
    }
    const res = await this._fetch(`${this.httpBaseUrl}/status`, {
      method: "GET",
      signal: options.signal,
    });
    if (!res.ok) {
      throw new Error(`Status request failed with HTTP ${res.status}`);
    }
    return res.json();
  }

  /**
   * Connects to `/ws` and authenticates with the 6-digit code shown on the handset.
   */
  connect(code) {
    const digits = normalizeConfirmationCode(code);
    if (typeof this._WebSocket !== "function") {
      return Promise.reject(
        new Error("Global WebSocket is unavailable; provide options.WebSocket")
      );
    }
    if (this._ws) {
      this.disconnect();
    }

    this._setState("connecting");
    return new Promise((resolve, reject) => {
      let settled = false;
      let timer = null;
      const ws = new this._WebSocket(this.wsUrl);
      ws.binaryType = "arraybuffer";
      this._ws = ws;

      const finishReject = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      };

      const finishResolve = (info) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(info);
      };

      if (this.connectTimeoutMs > 0) {
        timer = setTimeout(() => {
          const err = new Error(`Connection timed out after ${this.connectTimeoutMs} ms`);
          try {
            ws.close();
          } catch {}
          finishReject(err);
        }, this.connectTimeoutMs);
      }

      ws.addEventListener("open", () => {
        if (this._ws !== ws) return;
        this._setState("authenticating");
        ws.send(JSON.stringify({ type: "auth", code: digits, client: this.clientName }));
      });

      ws.addEventListener("message", (ev) => {
        if (this._ws !== ws) return;
        if (typeof ev.data === "string") {
          this._handleTextMessage(ev.data, finishResolve, finishReject, ws);
        } else if (ev.data instanceof ArrayBuffer) {
          if (ev.data.byteLength > 0) {
            this._handleBinaryFrame(new Uint8Array(ev.data));
          }
        } else if (ArrayBuffer.isView(ev.data)) {
          if (ev.data.byteLength > 0) {
            this._handleBinaryFrame(
              new Uint8Array(ev.data.buffer, ev.data.byteOffset, ev.data.byteLength)
            );
          }
        } else if (typeof Blob !== "undefined" && ev.data instanceof Blob) {
          ev.data.arrayBuffer().then((ab) => {
            if (this._ws === ws && ab.byteLength > 0) {
              this._handleBinaryFrame(new Uint8Array(ab));
            }
          });
        }
      });

      ws.addEventListener("error", () => {
        if (this._ws !== ws) return;
        const err = new Error(`WebSocket error on ${this.wsUrl}`);
        this._emit("error", err);
        if (!settled) finishReject(err);
      });

      ws.addEventListener("close", (ev) => {
        if (this._ws !== ws) return;
        this._cleanupConnection({
          code: ev.code ?? 1000,
          reason: ev.reason || "",
          wasClean: Boolean(ev.wasClean),
        });
        if (!settled) {
          finishReject(new Error(`Connection closed before authentication (code ${ev.code ?? 1006})`));
        }
      });
    });
  }

  /**
   * Disconnects from the handset cleanly.
   */
  disconnect(code = 1000, reason = "client_disconnect") {
    const ws = this._ws;
    if (!ws) return;
    this._cleanupConnection({ code, reason, wasClean: true });
    try {
      ws.close(code, reason);
    } catch {}
  }

  /**
   * Sends a protocol-level JSON ping and resolves with round-trip time in milliseconds.
   */
  ping(timeoutMs = 5000) {
    this._assertConnected();
    const sentAt = Date.now();
    return new Promise((resolve, reject) => {
      const entry = {
        sentAt,
        resolve,
        reject,
        timer:
          timeoutMs > 0
            ? setTimeout(() => {
                const idx = this._pendingPings.indexOf(entry);
                if (idx >= 0) this._pendingPings.splice(idx, 1);
                reject(new Error(`Ping timed out after ${timeoutMs} ms`));
              }, timeoutMs)
            : null,
      };
      this._pendingPings.push(entry);
      this._sendJson({ type: "ping" });
    });
  }

  /**
   * Starts a streaming downlink playback session to the handset speaker.
   * Supported sample rates: 8000, 16000 (default), 24000, 44100, 48000.
   */
  startAudioDown(options = {}) {
    this._assertConnected();
    const requestedRate = options.rate ?? DEFAULT_SAMPLE_RATE;
    const rate = SUPPORTED_DOWNLINK_RATES.includes(requestedRate)
      ? requestedRate
      : DEFAULT_SAMPLE_RATE;
    const frameMs = options.frameMs ?? DEFAULT_FRAME_MS;
    const frameBytes = Math.min(
      MAX_WS_BINARY_FRAME,
      options.frameBytes ?? frameByteLength(rate, frameMs, DEFAULT_CHANNELS)
    );

    if (this._activeDownlink && this._activeDownlink.active) {
      this._activeDownlink.end();
    }

    this._sendJson({ type: "audio_down_start", rate });

    const session = {
      rate,
      frameBytes,
      active: true,
      interrupted: false,
      bytesSent: 0,
      framesSent: 0,
      write: (chunk) => {
        if (!session.active || session.interrupted || !this.connected) return false;
        const bytes = toUint8Array(chunk);
        if (bytes.byteLength === 0) return true;
        for (let offset = 0; offset < bytes.byteLength; offset += frameBytes) {
          if (!session.active || session.interrupted || !this.connected) return false;
          const end = Math.min(bytes.byteLength, offset + frameBytes);
          const slice = bytes.subarray(offset, end);
          this._ws.send(slice);
          session.bytesSent += slice.byteLength;
          session.framesSent += 1;
        }
        return true;
      },
      end: () => {
        if (!session.active) return;
        session.active = false;
        if (this._activeDownlink === session) {
          this._activeDownlink = null;
        }
        if (!session.interrupted && this.connected) {
          this._sendJson({ type: "audio_down_end" });
        }
      },
    };

    this._activeDownlink = session;
    return session;
  }

  /**
   * Plays a complete PCM16 LE buffer to the handset speaker.
   * Stops immediately if the handset user presses PTT (`audio_down_interrupted`) or `signal` aborts.
   */
  async playPcm(pcmData, options = {}) {
    const bytes = toUint8Array(pcmData);
    const rate = options.rate ?? DEFAULT_SAMPLE_RATE;
    const frameMs = options.frameMs ?? DEFAULT_FRAME_MS;
    const pace = options.pace !== false;
    const signal = options.signal;

    if (signal?.aborted) {
      return { interrupted: false, aborted: true, bytesSent: 0, framesSent: 0 };
    }

    const stream = this.startAudioDown({ rate, frameMs, frameBytes: options.frameBytes });
    let aborted = false;

    const onAbort = () => {
      aborted = true;
      stream.end();
    };
    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }

    try {
      const startTime = Date.now();
      let frameIndex = 0;
      for (let offset = 0; offset < bytes.byteLength; offset += stream.frameBytes) {
        if (!stream.active || stream.interrupted || aborted || !this.connected) break;
        const end = Math.min(bytes.byteLength, offset + stream.frameBytes);
        stream.write(bytes.subarray(offset, end));
        frameIndex++;
        if (pace && end < bytes.byteLength) {
          const targetElapsed = frameIndex * frameMs;
          const waitMs = targetElapsed - (Date.now() - startTime);
          if (waitMs > 0) {
            await sleep(waitMs, signal);
          }
        }
      }
    } finally {
      if (signal) {
        signal.removeEventListener("abort", onAbort);
      }
      if (stream.active) {
        stream.end();
      }
    }

    return {
      interrupted: stream.interrupted,
      aborted,
      bytesSent: stream.bytesSent,
      framesSent: stream.framesSent,
    };
  }

  _handleTextMessage(raw, finishResolve, finishReject, ws) {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    switch (msg.type) {
      case "auth_ok": {
        this._deviceInfo = {
          device: msg.device || "NeoTalkie",
          rate: msg.rate ?? DEFAULT_SAMPLE_RATE,
          channels: msg.channels ?? DEFAULT_CHANNELS,
          format: msg.format || "pcm16",
        };
        this._setState("connected");
        this._startHeartbeat();
        this._emit("connected", this.deviceInfo);
        finishResolve(this.deviceInfo);
        break;
      }
      case "auth_err": {
        const err = new VoiceOverLanAuthError(msg.reason, msg.rotated);
        this._emit("error", err);
        finishReject(err);
        try {
          ws.close(4001, msg.reason || "auth_err");
        } catch {}
        break;
      }
      case "key": {
        const key = msg.key;
        const down = msg.state === "down";
        if (key in this._keys) {
          this._keys[key] = down;
        }
        const ev = {
          key,
          state: down ? "down" : "up",
          down,
          ts: typeof msg.ts === "number" ? msg.ts : Date.now(),
        };
        this._emit("key", ev);
        this._emit(down ? "key:down" : "key:up", ev);
        this._emit(`${key}:${down ? "down" : "up"}`, ev);
        break;
      }
      case "audio_up_start": {
        const id = ++this._utteranceSeq;
        const rate = msg.rate ?? this._deviceInfo?.rate ?? DEFAULT_SAMPLE_RATE;
        const channels = msg.channels ?? this._deviceInfo?.channels ?? DEFAULT_CHANNELS;
        const format = msg.format || "pcm16";
        this._activeUplink = {
          id,
          rate,
          channels,
          format,
          frameCount: 0,
          byteLength: 0,
          chunks: this.collectUtterance ? [] : null,
        };
        this._emit("audio:start", { id, rate, channels, format });
        break;
      }
      case "audio_up_end": {
        const u = this._activeUplink;
        this._activeUplink = null;
        if (!u) break;
        const pcm = u.chunks ? concatBytes(u.chunks) : null;
        const durationMs = Math.round((u.byteLength / (u.rate * u.channels * 2)) * 1000);
        this._emit("audio:end", {
          id: u.id,
          frameCount: u.frameCount,
          byteLength: u.byteLength,
          durationMs,
          rate: u.rate,
          channels: u.channels,
          pcm,
          toWav: () => {
            if (!pcm) {
              throw new Error("Utterance collection is disabled (collectUtterance: false)");
            }
            return encodeWav(pcm, { sampleRate: u.rate, channels: u.channels });
          },
        });
        break;
      }
      case "audio_down_interrupted": {
        const activeDownlink = this._activeDownlink;
        if (activeDownlink) {
          activeDownlink.interrupted = true;
          activeDownlink.active = false;
          this._activeDownlink = null;
        }
        this._emit("audio:interrupted", { activeDownlink: Boolean(activeDownlink) });
        break;
      }
      case "pong": {
        const pending = this._pendingPings.shift();
        const rttMs = pending ? Math.max(0, Date.now() - pending.sentAt) : 0;
        if (pending) {
          clearTimeout(pending.timer);
          pending.resolve(rttMs);
        }
        this._emit("pong", { rttMs });
        break;
      }
      default:
        break;
    }
  }

  _handleBinaryFrame(bytes) {
    if (!this._activeUplink) {
      // Defensive fallback if binary audio arrives before audio_up_start.
      const id = ++this._utteranceSeq;
      const rate = this._deviceInfo?.rate ?? DEFAULT_SAMPLE_RATE;
      const channels = this._deviceInfo?.channels ?? DEFAULT_CHANNELS;
      this._activeUplink = {
        id,
        rate,
        channels,
        format: "pcm16",
        frameCount: 0,
        byteLength: 0,
        chunks: this.collectUtterance ? [] : null,
      };
      this._emit("audio:start", { id, rate, channels, format: "pcm16" });
    }
    const u = this._activeUplink;
    const frameIndex = u.frameCount++;
    u.byteLength += bytes.byteLength;
    if (u.chunks) u.chunks.push(bytes);

    const int16 = pcm16ToInt16(bytes);
    const rms = computeRms(int16);
    this._emit("audio:frame", {
      id: u.id,
      pcm: bytes,
      int16,
      rms,
      frameIndex,
      byteLength: bytes.byteLength,
      rate: u.rate,
      channels: u.channels,
    });
  }

  _startHeartbeat() {
    this._stopHeartbeat();
    if (this.heartbeatIntervalMs <= 0) return;
    this._heartbeatTimer = setInterval(() => {
      if (!this.connected) return;
      this.ping(Math.min(5000, this.heartbeatIntervalMs)).catch(() => {});
    }, this.heartbeatIntervalMs);
    if (typeof this._heartbeatTimer.unref === "function") {
      this._heartbeatTimer.unref();
    }
  }

  _stopHeartbeat() {
    if (this._heartbeatTimer) {
      clearInterval(this._heartbeatTimer);
      this._heartbeatTimer = null;
    }
  }

  _cleanupConnection(closeInfo) {
    this._stopHeartbeat();
    this._ws = null;
    this._deviceInfo = null;
    this._activeUplink = null;
    if (this._activeDownlink) {
      this._activeDownlink.active = false;
      this._activeDownlink = null;
    }
    this._keys = { ptt: false, up: false, down: false };

    while (this._pendingPings.length > 0) {
      const p = this._pendingPings.shift();
      clearTimeout(p.timer);
      p.reject(new Error("Connection closed"));
    }

    if (this._state !== "disconnected" && this._state !== "idle") {
      this._setState("disconnected");
      this._emit("disconnected", closeInfo);
    }
  }

  _assertConnected() {
    if (!this.connected || !this._ws) {
      throw new Error("VoiceOverLanClient is not connected");
    }
  }

  _sendJson(obj) {
    this._ws.send(JSON.stringify(obj));
  }

  _setState(next) {
    const previous = this._state;
    if (previous === next) return;
    this._state = next;
    this._emit("state", { state: next, previous });
  }

  _emit(event, payload) {
    const set = this._listeners.get(event);
    if (!set || set.size === 0) return;
    for (const fn of [...set]) {
      fn(payload);
    }
  }
}

function sleep(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}
