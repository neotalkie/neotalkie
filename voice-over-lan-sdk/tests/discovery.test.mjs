import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import {
  createDiscoveryBrowser,
  discoverDevices,
  normalizeBonjourService,
} from "../src/discovery.js";

function createFakeBonjour() {
  const browser = new EventEmitter();
  browser.stopped = false;
  browser.stop = () => {
    browser.stopped = true;
  };
  browser.update = () => {};

  const bonjour = {
    destroyed: false,
    lastQuery: null,
    find(query) {
      this.lastQuery = query;
      return browser;
    },
    destroy() {
      this.destroyed = true;
    },
  };
  return { bonjour, browser };
}

test("normalizeBonjourService prefers usable IPv4 and normalizes paths", () => {
  const device = normalizeBonjourService({
    name: "NeoTalkie-1234",
    fqdn: "NeoTalkie-1234._neotalkie._tcp.local",
    host: "neotalkie-1234.local",
    port: 8765,
    addresses: ["fe80::1", "127.0.0.1", "192.168.1.42"],
    txt: { ver: "1", app: "voice-over-lan", ws: "/ws", http: "/" },
  });
  assert.deepEqual(device, {
    name: "NeoTalkie-1234",
    instanceName: "NeoTalkie-1234._neotalkie._tcp.local",
    host: "neotalkie-1234.local",
    ip: "192.168.1.42",
    port: 8765,
    addresses: ["fe80::1", "127.0.0.1", "192.168.1.42"],
    txt: { ver: "1", app: "voice-over-lan", ws: "/ws", http: "/" },
    wsUrl: "ws://192.168.1.42:8765/ws",
    httpUrl: "http://192.168.1.42:8765/",
  });
});

test("createDiscoveryBrowser tracks up/down events and stops cleanly", () => {
  const { bonjour, browser } = createFakeBonjour();
  const upEvents = [];
  const downEvents = [];

  const handle = createDiscoveryBrowser({
    bonjour,
    onUp: (d, meta) => upEvents.push({ ip: d.ip, isNew: meta.isNew }),
    onDown: (d) => downEvents.push(d.ip),
  });

  assert.deepEqual(bonjour.lastQuery, { type: "neotalkie", protocol: "tcp" });
  const svc = {
    name: "NeoTalkie-A",
    port: 8765,
    addresses: ["192.168.1.50"],
    txt: { ws: "/ws" },
  };
  browser.emit("up", svc);
  assert.equal(handle.devices.length, 1);
  assert.deepEqual(upEvents, [{ ip: "192.168.1.50", isNew: true }]);

  browser.emit("down", svc);
  assert.equal(handle.devices.length, 0);
  assert.deepEqual(downEvents, ["192.168.1.50"]);

  handle.stop();
  assert.equal(browser.stopped, true);
  assert.equal(bonjour.destroyed, false); // caller owns injected bonjour
});

test("discoverDevices collects devices until timeout and deduplicates", async () => {
  const { bonjour, browser } = createFakeBonjour();
  const seen = [];
  const promise = discoverDevices({
    bonjour,
    timeoutMs: 40,
    onDevice: (d) => seen.push(d.ip),
  });

  const svc = { name: "NeoTalkie-B", port: 8765, addresses: ["192.168.1.88"], txt: {} };
  browser.emit("up", svc);
  browser.emit("up", svc); // duplicate

  const devices = await promise;
  assert.equal(devices.length, 1);
  assert.equal(devices[0].wsUrl, "ws://192.168.1.88:8765/ws");
  assert.deepEqual(seen, ["192.168.1.88"]);
  assert.equal(browser.stopped, true);
});
