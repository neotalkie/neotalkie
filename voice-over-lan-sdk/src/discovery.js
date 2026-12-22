/**
 * Production mDNS / DNS-SD discovery for NeoTalkie Voice over Lan (`_neotalkie._tcp.`)
 * backed by `bonjour-service`.
 */
import { Bonjour } from "bonjour-service";

export const MDNS_SERVICE_TYPE = "neotalkie";
export const MDNS_PROTOCOL = "tcp";

/**
 * Normalizes a `bonjour-service` Service object into a NeoTalkie device descriptor.
 * Returns null if no usable IPv4/host or port is available.
 */
export function normalizeBonjourService(service) {
  if (!service || !service.port) return null;
  const addresses = Array.isArray(service.addresses) ? [...service.addresses] : [];
  const ipv4 =
    addresses.find((a) => isUsableIpv4(a)) ||
    (service.referer && isUsableIpv4(service.referer.address) ? service.referer.address : null);
  const ip = ipv4 || addresses[0] || service.referer?.address || service.host || "";
  if (!ip) return null;

  const txt = {};
  if (service.txt && typeof service.txt === "object") {
    for (const [k, v] of Object.entries(service.txt)) {
      txt[String(k)] = v == null ? "" : String(v);
    }
  }
  const wsPath = normalizePath(txt.ws, "/ws");
  const httpPath = normalizePath(txt.http, "/");
  const hostForUrl = ip.includes(":") ? `[${ip}]` : ip;

  return {
    name: service.name || "NeoTalkie",
    instanceName: service.fqdn || `${service.name || "NeoTalkie"}._${MDNS_SERVICE_TYPE}._${MDNS_PROTOCOL}.local`,
    host: service.host || ip,
    ip,
    port: service.port,
    addresses,
    txt,
    wsUrl: `ws://${hostForUrl}:${service.port}${wsPath}`,
    httpUrl: `http://${hostForUrl}:${service.port}${httpPath}`,
  };
}

/**
 * Starts a continuous mDNS browser for NeoTalkie Voice over Lan devices.
 * Fires `onUp` when a handset opens Voice over Lan and `onDown` when it leaves/sleeps.
 */
export function createDiscoveryBrowser(options = {}) {
  const bonjour = options.bonjour || new Bonjour();
  const ownsBonjour = !options.bonjour;
  const type = options.type || MDNS_SERVICE_TYPE;
  const protocol = options.protocol || MDNS_PROTOCOL;
  const devices = new Map();
  let stopped = false;

  const browser = bonjour.find({ type, protocol });

  browser.on("up", (service) => {
    if (stopped) return;
    const device = normalizeBonjourService(service);
    if (!device) return;
    const key = `${device.ip}:${device.port}`;
    const isNew = !devices.has(key);
    devices.set(key, device);
    if (typeof options.onUp === "function") {
      options.onUp(device, { isNew });
    }
  });

  browser.on("down", (service) => {
    if (stopped) return;
    const device = normalizeBonjourService(service);
    if (!device) return;
    const key = `${device.ip}:${device.port}`;
    devices.delete(key);
    if (typeof options.onDown === "function") {
      options.onDown(device);
    }
  });

  return {
    get devices() {
      return [...devices.values()];
    },
    update() {
      if (!stopped && typeof browser.update === "function") {
        browser.update();
      }
    },
    stop() {
      if (stopped) return;
      stopped = true;
      try {
        browser.stop();
      } catch {}
      if (ownsBonjour) {
        try {
          bonjour.destroy();
        } catch {}
      }
    },
  };
}

/**
 * Performs a one-shot mDNS scan for NeoTalkie Voice over Lan devices on the local LAN.
 */
export function discoverDevices(options = {}) {
  const timeoutMs = options.timeoutMs ?? 2000;
  const signal = options.signal;
  const onDevice = options.onDevice;

  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve([]);
      return;
    }

    let settled = false;
    let timer = null;
    const found = new Map();

    const browser = createDiscoveryBrowser({
      bonjour: options.bonjour,
      type: options.type,
      protocol: options.protocol,
      onUp(device) {
        const key = `${device.ip}:${device.port}`;
        const isNew = !found.has(key);
        found.set(key, device);
        if (isNew && typeof onDevice === "function") {
          onDevice(device);
        }
      },
    });

    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", finish);
      browser.stop();
      resolve([...found.values()]);
    };

    if (signal) {
      signal.addEventListener("abort", finish, { once: true });
    }
    timer = setTimeout(finish, timeoutMs);
  });
}

function isUsableIpv4(addr) {
  if (typeof addr !== "string") return false;
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(addr)) return false;
  return !addr.startsWith("127.") && addr !== "0.0.0.0";
}

function normalizePath(raw, fallback) {
  if (!raw || typeof raw !== "string") return fallback;
  return raw.startsWith("/") ? raw : `/${raw}`;
}
