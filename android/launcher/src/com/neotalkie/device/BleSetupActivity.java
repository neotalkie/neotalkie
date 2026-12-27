package com.neotalkie.device;

import android.app.Activity;
import android.bluetooth.*;
import android.bluetooth.le.*;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.graphics.*;
import android.os.*;
import android.text.format.DateFormat;
import android.text.format.Formatter;
import android.util.Log;
import android.view.*;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * Foreground BLE sync window.
 * Supports 1-RTT zero-interaction X25519 + AES-256-GCM encrypted config read/write and incremental Q&A record pull.
 */
public final class BleSetupActivity extends Activity {
  private static final BleGuard guard = new BleGuard(code -> Log.i("NeoBleStep", code));

  private boolean adapterReady() {
    BluetoothAdapter current = adapter;
    return current != null && guard.call(BleGuard.Step.STATE,
        () -> current.getState() == BluetoothAdapter.STATE_ON, false);
  }

  private static final String TAG = "NeoTalkieBLE";
  private static final String SYNC_PREFS = "neotalkie_ble_sync";
  private static final String KEY_LAST_SYNC_AT = "last_sync_at";
  private static final String SERVICE_REFRESH = "641f20ff-cf44-4c44-9121-b0219fd08011";
  private static final long SERVICE_REFRESH_DELAY_1_MS = 200L;
  private static final long SERVICE_REFRESH_DELAY_2_MS = 1000L;

  private final Handler main = new Handler();
  // Late registration callbacks still need to stop their own obsolete advertiser.
  private final Handler advertisingCallbacks = new Handler();
  private final Object lock = new Object();
  private final ArrayDeque<byte[]> txQueue = new ArrayDeque<>();
  private ExecutorService worker;
  private final BleSetupWindow window = new BleSetupWindow(this::begin, this::end);
  private final BroadcastReceiver changes = new BroadcastReceiver() {
    public void onReceive(Context context, Intent intent) {
      String action = intent.getAction();
      if (Intent.ACTION_SCREEN_OFF.equals(action)) {
        window.update(true, false);
      } else if (Intent.ACTION_SCREEN_ON.equals(action)) {
        window.update(true, ScreenPower.interactive(context));
      } else if (BluetoothAdapter.ACTION_STATE_CHANGED.equals(action)
          && !closed && advertiser != null && !adapterReady()) {
        startupFailed(generation);
      }
    }
  };

  private BluetoothAdapter adapter;
  private BluetoothLeAdvertiser advertiser;
  private BluetoothGattServer server;
  private BluetoothGattCharacteristic txChar;
  private BluetoothDevice peer;
  private AdvertiseCallback advertising;

  private BleSyncSession syncSession;
  private WifiConnector connector;
  private boolean closed = true, txInFlight, receivedRx;
  private int generation, txRetries;
  private String broadcastName;
  private BluetoothLease lease;
  private long requestedAt;

  private String wifiState = "idle";
  private String wifiIp = "";
  private String wifiSsid = "";
  private int wifiDiag = 0;
  private long lastSyncAt;
  private boolean syncedThisSession;

  private ModeStatusPanel panel;
  private VolumeStrip volume;
  private String status = UiContract.T_BLE_STARTING;
  private String detail = UiContract.T_BLE_SCAN;

  private final Runnable sessionTimeout = new Runnable() {
    public void run() {
      end();
      status = UiContract.T_BLE_EXPIRED;
      detail = UiContract.T_BLE_EXPIRED_HINT;
      render();
    }
  };

  public void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);
    setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);
    panel = new ModeStatusPanel(this, window::restart, this::finish);
    volume = new VolumeStrip(this, panel);
    panel.setVolumeStrip(volume);
    RadioContent.set(this, panel);
    broadcastName = ManagementService.deviceName(this);
    lastSyncAt = getSharedPreferences(SYNC_PREFS, MODE_PRIVATE).getLong(KEY_LAST_SYNC_AT, 0L);
    render();
  }

  private BleSyncHandler handlerFor(final int run) {
    return new BleSyncHandler(this, new BleSyncHandler.Host() {
      public String broadcastName() { return broadcastName; }
      public boolean isClosed() { synchronized (lock) { return closed || run != generation; } }
      public void startWifi(final WifiProvisionSession.Credentials creds) {
        synchronized (lock) {
          if (closed || run != generation) { creds.clear(); return; }
          wifiState = "connecting";
          wifiSsid = creds.ssid;
          wifiIp = "";
          wifiDiag = 0;
        }
        main.post(new Runnable() {
          public void run() {
            synchronized (lock) {
              if (closed || run != generation) { creds.clear(); return; }
              if (connector != null) connector.cancel();
              show(run, UiContract.T_WIFI_CONNECTING, UiContract.T_WIFI_WAIT);
              connector = new WifiConnector(BleSetupActivity.this, new WifiConnector.Listener() {
                public void progress(int diag) {
                  synchronized (lock) {
                    if (!closed && run == generation) wifiDiag = diag;
                  }
                }
                public void finished(int code, int value) {
                  synchronized (lock) {
                    if (closed || run != generation) return;
                    connector = null;
                    if (code == WifiProvisionSession.SUCCESS) {
                      wifiState = "connected";
                      wifiIp = Formatter.formatIpAddress(value);
                      show(run, UiContract.T_WIFI_SUCCESS, UiContract.T_WIFI_LOCAL);
                    } else if (code == WifiProvisionSession.AUTH) {
                      wifiState = "auth_failed";
                      wifiDiag = value;
                      show(run, UiContract.T_WIFI_AUTH, UiContract.T_WIFI_FAILURE_HINT);
                    } else if (code == WifiProvisionSession.TIMEOUT) {
                      wifiState = "timeout";
                      wifiDiag = value;
                      show(run, UiContract.T_WIFI_TIMEOUT, UiContract.T_WIFI_FAILURE_HINT);
                    } else if (code == WifiProvisionSession.CANCELLED) {
                      wifiState = "cancelled";
                      wifiDiag = value;
                      show(run, UiContract.T_WIFI_CANCELLED, UiContract.T_WIFI_FAILURE_HINT);
                    } else {
                      wifiState = "failed";
                      wifiDiag = value;
                      show(run, UiContract.T_WIFI_FAILED, UiContract.T_WIFI_FAILURE_HINT);
                    }
                  }
                }
              });
              connector.start(creds);
            }
          }
        });
      }
      public void onConfigSynced() {
        final long now = System.currentTimeMillis();
        synchronized (lock) {
          if (closed || run != generation) return;
          lastSyncAt = now;
          syncedThisSession = true;
        }
        SharedPreferences prefs = getSharedPreferences(SYNC_PREFS, MODE_PRIVATE);
        prefs.edit().putLong(KEY_LAST_SYNC_AT, now).apply();
        SyncBeep.play();
        main.post(new Runnable() {
          public void run() {
            if (closed || run != generation) return;
            if (window.ready() && !"connecting".equals(wifiState)) {
              status = UiContract.T_BLE_READY;
              detail = UiContract.T_BLE_SCAN;
            }
            render();
          }
        });
      }
      public JSONObject readWifiStatus() throws Exception {
        synchronized (lock) {
          int ip = BleSyncHandler.wifiAddress(BleSetupActivity.this);
          String ipStr = !wifiIp.isEmpty() ? wifiIp : (ip != 0 ? Formatter.formatIpAddress(ip) : "");
          return new JSONObject()
              .put("ok", true)
              .put("state", wifiState)
              .put("ip", ipStr)
              .put("ssid", !wifiSsid.isEmpty() ? wifiSsid : BleSyncHandler.currentWifiSsid(BleSetupActivity.this))
              .put("diag", wifiDiag);
        }
      }
    });
  }

  protected void onResume() {
    super.onResume();
    panel.startStatus();
    PttNavigation.resume(this);
    IntentFilter filter = new IntentFilter(Intent.ACTION_SCREEN_OFF);
    filter.addAction(Intent.ACTION_SCREEN_ON);
    filter.addAction(BluetoothAdapter.ACTION_STATE_CHANGED);
    registerReceiver(changes, filter);
    window.update(true, ScreenPower.interactive(this));
  }

  protected void onPause() {
    unregisterReceiver(changes);
    window.update(false, false);
    PttNavigation.pause(this);
    panel.stopStatus();
    volume.hide();
    super.onPause();
  }

  protected void onDestroy() {
    end();
    super.onDestroy();
  }

  private void show(final int run, final String state, final String text) {
    main.post(new Runnable() {
      public void run() {
        if (closed || run != generation) return;
        if (state.equals(UiContract.T_BLE_READY) && !window.ready()) return;
        status = state;
        detail = text;
        render();
      }
    });
  }

  private void resetTimeout() {
    main.removeCallbacks(sessionTimeout);
    main.postDelayed(sessionTimeout, UiContract.BLE_SESSION_MS);
  }

  private void begin() {
    if (!window.retrying()) requestedAt = SystemClock.elapsedRealtimeNanos();
    closeSession(false);
    final int run;
    synchronized (lock) {
      closed = false;
      run = ++generation;
    }
    worker = Executors.newSingleThreadExecutor();
    status = UiContract.T_BLE_STARTING;
    detail = UiContract.T_BLE_SCAN;
    wifiState = "idle";
    wifiIp = "";
    wifiSsid = "";
    wifiDiag = 0;
    syncedThisSession = false;
    lastSyncAt = getSharedPreferences(SYNC_PREFS, MODE_PRIVATE).getLong(KEY_LAST_SYNC_AT, 0L);
    render();
    ScreenPower.busy(this, true);

    lease = new BluetoothLease(this, false, broadcastName, requestedAt, new BluetoothLease.Listener() {
      public void granted() {
        if (closed || run != generation) return;
        if (!ScreenPower.interactive(BleSetupActivity.this)) {
          window.update(true, false);
          return;
        }
        adapter = guard.call(BleGuard.Step.ADAPTER, BluetoothAdapter::getDefaultAdapter, null);
        if (!adapterReady()) startupFailed(run);
        else startGatt(run);
      }

      public void lost(String reason) {
        if (!closed && run == generation) unavailable();
      }
    });
    resetTimeout();
    lease.open();
  }

  private void startupFailed(int run) {
    if (closed || generation != run) return;
    if (!ScreenPower.interactive(this)) {
      window.update(true, false);
      return;
    }
    if (window.retry()) return;
    unavailable();
  }

  private void unavailable() {
    end();
    status = UiContract.T_BLE_UNAVAILABLE;
    detail = UiContract.T_BLE_UNAVAILABLE_HINT;
    render();
  }

  private void startGatt(final int run) {
    final BleSyncHandler syncHandler = handlerFor(run);
    // Some stacks never report service registration or advertising after wake.
    main.postDelayed(() -> {
      if (!closed && generation == run && advertising == null) startupFailed(run);
    }, 5000);
    try {
      if (!adapter.isMultipleAdvertisementSupported()) {
        main.post(() -> startupFailed(run));
        return;
      }
      advertiser = adapter.getBluetoothLeAdvertiser();
      if (advertiser == null) {
        main.post(() -> startupFailed(run));
        return;
      }
      final BluetoothManager manager = (BluetoothManager) getSystemService(BLUETOOTH_SERVICE);
      synchronized (lock) {
        peer = null;
        txQueue.clear();
        txInFlight = false;
        BluetoothGattServerCallback callback = new BluetoothGattServerCallback() {
          public void onServiceAdded(int result, BluetoothGattService service) {
            if (service != null && SERVICE_REFRESH.equalsIgnoreCase(service.getUuid().toString())) {
              synchronized (lock) {
                if (!closed && generation == run && server != null) {
                  try {
                    server.removeService(service);
                    Log.i(TAG, "gatt_service_changed_pulsed");
                  } catch (RuntimeException ignored) {}
                }
              }
              return;
            }
            main.post(new Runnable() {
              public void run() {
                if (closed || generation != run) return;
                if (advertising != null) return;
                if (result == BluetoothGatt.GATT_SUCCESS) advertise(run);
                else startupFailed(run);
              }
            });
          }

          public void onConnectionStateChange(BluetoothDevice device, int result, int state) {
            boolean scheduleRefresh = false;
            synchronized (lock) {
              if (closed || generation != run || server == null) return;
              if (state == BluetoothProfile.STATE_CONNECTED) {
                if (device.equals(peer)) return;
                if (peer != null && !peer.equals(device)) {
                  guard.cleanup(BleGuard.Step.CANCEL, () -> server.cancelConnection(device));
                  return;
                }
                peer = device;
                txQueue.clear();
                txInFlight = false;
                txRetries = 0;
                receivedRx = false;
                if (syncSession != null) syncSession.destroy();
                syncSession = new BleSyncSession();
                int bond = device.getBondState();
                scheduleRefresh = bond == BluetoothDevice.BOND_BONDED;
                Log.i(TAG, "connected bond=" + bond);
                final BleSyncSession connected = syncSession;
                main.post(() -> {
                  synchronized (lock) {
                    if (closed || run != generation || connected != syncSession) return;
                  }
                  resetTimeout();
                  render();
                });
              } else if (state == BluetoothProfile.STATE_DISCONNECTED && device.equals(peer)) {
                peer = null;
                txQueue.clear();
                txInFlight = false;
                receivedRx = false;
                if (syncSession != null) { syncSession.destroy(); syncSession = null; }
                boolean connecting = "connecting".equals(wifiState) && connector != null;
                Log.i(TAG, "disconnected connecting=" + connecting);
                main.post(() -> restartAdvertising(run, connecting));
              }
            }
            if (scheduleRefresh) {
              scheduleServiceChangedPulse(run, device, SERVICE_REFRESH_DELAY_1_MS);
              scheduleServiceChangedPulse(run, device, SERVICE_REFRESH_DELAY_2_MS);
            }
          }

          public void onMtuChanged(BluetoothDevice device, int mtu) {
            synchronized (lock) {
              if (!closed && generation == run && device.equals(peer) && syncSession != null) {
                syncSession.setMtu(mtu);
                Log.i(TAG, "mtu=" + mtu + " chunk=" + syncSession.chunkSize());
              }
            }
          }

          public void onDescriptorWriteRequest(BluetoothDevice device, int requestId, BluetoothGattDescriptor descriptor,
              boolean preparedWrite, boolean responseNeeded, int offset, byte[] value) {
            synchronized (lock) {
              if (closed || generation != run || server == null) return;
              if (responseNeeded) {
                reply(device, requestId, BluetoothGatt.GATT_SUCCESS, offset, value);
              }
            }
          }

          public void onCharacteristicWriteRequest(BluetoothDevice device, int id, BluetoothGattCharacteristic ch,
              boolean prepared, boolean response, int offset, byte[] value) {
            BleSyncSession.IncomingMessage completed = null;
            BleSyncSession currentSession = null;
            int gattStatus = BluetoothGatt.GATT_REQUEST_NOT_SUPPORTED;
            synchronized (lock) {
              if (closed || generation != run || server == null) return;
              if (device.equals(peer) && ch.getUuid().toString().equals(BleSyncSession.RX_CHAR) && !prepared && offset == 0 && syncSession != null) {
                receivedRx = true;
                try {
                  completed = syncSession.feedFrame(value);
                  currentSession = syncSession;
                  gattStatus = BluetoothGatt.GATT_SUCCESS;
                } catch (IllegalArgumentException e) {
                  Log.w(TAG, "bad rx frame: " + e.getMessage());
                  gattStatus = BluetoothGatt.GATT_FAILURE;
                }
              }
              if (response) reply(device, id, gattStatus, offset, null);
            }
            if (completed != null && currentSession != null) {
              final BleSyncSession.IncomingMessage msg = completed;
              final BleSyncSession sessionRef = currentSession;
              final BluetoothDevice targetDevice = device;
              synchronized (lock) {
                if (closed || generation != run || sessionRef != syncSession) return;
                main.post(() -> { if (!closed && run == generation) resetTimeout(); });
                worker.execute(() -> processMessage(syncHandler, run, targetDevice, sessionRef, msg));
              }
            }
          }

          public void onNotificationSent(BluetoothDevice device, int status) {
            synchronized (lock) {
              if (closed || generation != run || server == null || !device.equals(peer)) return;
              txInFlight = false;
              txRetries = 0;
              sendNextTxLocked();
            }
          }
        };
        server = guard.call(BleGuard.Step.OPEN, () -> manager.openGattServer(this, callback), null);
        if (server == null) {
          main.post(() -> startupFailed(run));
          return;
        }
        BluetoothGattService service = new BluetoothGattService(UUID.fromString(BleSyncSession.SERVICE), BluetoothGattService.SERVICE_TYPE_PRIMARY);
        BluetoothGattCharacteristic rx = new BluetoothGattCharacteristic(
            UUID.fromString(BleSyncSession.RX_CHAR),
            BluetoothGattCharacteristic.PROPERTY_WRITE | BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE,
            BluetoothGattCharacteristic.PERMISSION_WRITE);
        txChar = new BluetoothGattCharacteristic(
            UUID.fromString(BleSyncSession.TX_CHAR),
            BluetoothGattCharacteristic.PROPERTY_NOTIFY,
            BluetoothGattCharacteristic.PERMISSION_READ);
        txChar.addDescriptor(new BluetoothGattDescriptor(
            UUID.fromString(BleSyncSession.CCCD),
            BluetoothGattDescriptor.PERMISSION_READ | BluetoothGattDescriptor.PERMISSION_WRITE));
        service.addCharacteristic(rx);
        service.addCharacteristic(txChar);
        if (!guard.call(BleGuard.Step.REGISTER, () -> server.addService(service), false)) {
          main.post(() -> startupFailed(run));
        }
      }
    } catch (RuntimeException e) {
      Log.w(TAG, "BLE startup failed: " + e.getClass().getSimpleName());
      main.post(() -> startupFailed(run));
    }
  }

  private void scheduleServiceChangedPulse(final int run, final BluetoothDevice target, long delayMs) {
    main.postDelayed(new Runnable() {
      public void run() {
        synchronized (lock) {
          if (closed || generation != run || server == null || receivedRx || !target.equals(peer)) {
            return;
          }
          try {
            BluetoothGattService transientSvc = new BluetoothGattService(
                UUID.fromString(SERVICE_REFRESH), BluetoothGattService.SERVICE_TYPE_PRIMARY);
            server.addService(transientSvc);
          } catch (RuntimeException e) {
            Log.w(TAG, "gatt_service_changed_pulse_failed: " + e.getClass().getSimpleName());
          }
        }
      }
    }, delayMs);
  }

  private void processMessage(BleSyncHandler syncHandler, final int run, final BluetoothDevice device, final BleSyncSession session, final BleSyncSession.IncomingMessage msg) {
    try {
      List<byte[]> outFrames;
      if (msg.type == BleSyncSession.MSG_HELLO_REQ) {
        outFrames = session.handleHello(msg.payload);
      } else if (msg.type == BleSyncSession.MSG_REQ) {
        String reqText = session.decryptRequest(msg.payload, msg.flags);
        synchronized (lock) {
          if (closed || generation != run || session != syncSession) return;
        }
        JSONObject resp = syncHandler.handle(new JSONObject(reqText));
        outFrames = session.encryptResponse(resp.toString());
      } else {
        return;
      }
      synchronized (lock) {
        if (closed || generation != run || server == null || !device.equals(peer) || session != syncSession) return;
        txQueue.addAll(outFrames);
        if (!txInFlight) sendNextTxLocked();
      }
    } catch (Exception e) {
      Log.w(TAG, "sync message error: " + e.getClass().getSimpleName() + " " + e.getMessage());
      try {
        if (session.isEstablished()) {
          List<byte[]> errFrames = session.encryptResponse(BleSyncHandler.errorReply(e).toString());
          synchronized (lock) {
            if (!closed && generation == run && server != null && device.equals(peer) && session == syncSession) {
              txQueue.addAll(errFrames);
              if (!txInFlight) sendNextTxLocked();
            }
          }
        }
      } catch (Exception ignored) {}
    }
  }

  private void reply(BluetoothDevice device, int id, int status, int offset, byte[] value) {
    try {
      if (!server.sendResponse(device, id, status, offset, value))
        guard.fail(BleGuard.Step.REPLY, "REJECT");
    } catch (RuntimeException e) {
      guard.failure(BleGuard.Step.REPLY, e);
    }
  }

  private void sendNextTxLocked() {
    if (closed || server == null || peer == null || txChar == null || txInFlight) return;
    byte[] next = txQueue.peekFirst();
    if (next == null) return;
    txChar.setValue(next);
    boolean ok = false;
    try {
      ok = server.notifyCharacteristicChanged(peer, txChar, false);
    } catch (RuntimeException ignored) {}
    if (ok) {
      txQueue.pollFirst();
      txInFlight = true;
    } else if (txRetries < 8) {
      txRetries++;
      final int run = generation;
      final BleSyncSession session = syncSession;
      main.postDelayed(new Runnable() {
        public void run() {
          synchronized (lock) {
            if (!closed && run == generation && session == syncSession) sendNextTxLocked();
          }
        }
      }, 25);
    } else {
      Log.w(TAG, "tx notify failed after retries");
      txQueue.clear();
      txInFlight = false;
    }
  }

  private void restartAdvertising(int run, boolean connecting) {
    synchronized (lock) {
      if (closed || generation != run || peer != null || advertiser == null) return;
    }
    window.stopped();
    if (!connecting && status.equals(UiContract.T_BLE_READY)) {
      status = UiContract.T_BLE_STARTING;
      render();
    }
    guard.cleanup(BleGuard.Step.STOP, () -> advertiser.stopAdvertising(advertising));
    advertise(run);
  }

  private void advertise(final int run) {
    final BluetoothLeAdvertiser owner = advertiser;
    advertising = new AdvertiseCallback() {
      public void onStartSuccess(AdvertiseSettings settings) {
        advertisingCallbacks.post(() -> {
          if (closed || generation != run || advertising != this) {
            // The platform can complete registration after stopAdvertising returned.
            guard.cleanup(BleGuard.Step.STOP, () -> owner.stopAdvertising(this));
            return;
          }
          if (!ScreenPower.interactive(BleSetupActivity.this)
              || !adapterReady()) {
            startupFailed(run);
            return;
          }
          window.started();
          Log.i(TAG, "advertising_ready");
          if (status.equals(UiContract.T_BLE_STARTING))
            show(run, UiContract.T_BLE_READY, UiContract.T_BLE_SCAN);
        });
      }
      public void onStartFailure(int code) {
        Log.w(TAG, "advertising_failed code=" + code);
        main.post(() -> { if (advertising == this) startupFailed(run); });
      }
    };
    final AdvertiseCallback attempt = advertising;
    main.postDelayed(() -> {
      if (attempt == advertising && !window.ready()) startupFailed(run);
    }, 5000);
    try {
      guard.begin(BleGuard.Step.ADV);
      advertiser.startAdvertising(
          new AdvertiseSettings.Builder().setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY).setConnectable(true).build(),
          new AdvertiseData.Builder().addServiceUuid(new ParcelUuid(UUID.fromString(BleSyncSession.SERVICE))).build(),
          new AdvertiseData.Builder()
              .setIncludeDeviceName(true)
              .addManufacturerData(
                  DeviceProfile.BLE_MANUFACTURER_ID,
                  DeviceKeys.profile().bleManufacturerPayload())
              .build(),
          advertising);
      guard.done(BleGuard.Step.ADV);
    } catch (RuntimeException e) {
      guard.failure(BleGuard.Step.ADV, e);
      main.post(() -> { if (advertising == attempt) startupFailed(run); });
    }
  }

  private void end() {
    closeSession(true);
  }

  private void closeSession(boolean leaving) {
    window.stopped();
    BluetoothLeAdvertiser oldAdvertiser;
    AdvertiseCallback oldCallback;
    BluetoothGattServer oldServer;
    BluetoothDevice oldPeer;
    synchronized (lock) {
      closed = true;
      generation++;
      main.removeCallbacksAndMessages(null);
      if (worker != null) { worker.shutdownNow(); worker = null; }
      oldAdvertiser = advertiser;
      oldCallback = advertising;
      oldServer = server;
      oldPeer = peer;
      if (connector != null) { connector.cancel(); connector = null; }
      if (syncSession != null) { syncSession.destroy(); syncSession = null; }
      txQueue.clear();
      txInFlight = false;
      server = null;
      txChar = null;
      peer = null;
      advertiser = null;
      advertising = null;
      adapter = null;
    }
    // Late callbacks now see a closed generation. Do not hold their lock across Binder calls.
    if (oldAdvertiser != null && oldCallback != null)
      guard.cleanup(BleGuard.Step.STOP, () -> oldAdvertiser.stopAdvertising(oldCallback));
    if (oldServer != null) {
      if (oldPeer != null) guard.cleanup(BleGuard.Step.CANCEL, () -> oldServer.cancelConnection(oldPeer));
      guard.cleanup(BleGuard.Step.CLOSE, oldServer::close);
    }
    if (lease != null) {
      guard.cleanup(BleGuard.Step.RELEASE, lease::close);
      lease = null;
    }
    if (leaving) ScreenPower.busy(this, false);
  }

  public boolean dispatchKeyEvent(KeyEvent e) {
    if (PttNavigation.key(this, e)) return true;
    if (volume.handleKey(e, false)) return true;
    LogicalAction action = DeviceKeys.resolve(e);
    if (DeviceKeys.handleHome(this, e, action, false, true)) return true;
    if (action == LogicalAction.SWALLOW) return true;
    if (action == LogicalAction.ESCAPE) {
      if (e.getAction() == KeyEvent.ACTION_UP) finish();
      return true;
    }
    if (action == LogicalAction.ENTER) {
      if (e.getAction() == KeyEvent.ACTION_UP && (closed || status.equals(UiContract.T_BLE_EXPIRED)
          || status.equals(UiContract.T_BLE_UNAVAILABLE) || status.equals(UiContract.T_BLE_FAILED))) {
        window.restart();
      } else if (e.getAction() == KeyEvent.ACTION_UP && window.ready() && connector == null) {
        // A controller can silently stop advertising without an adapter state change.
        // MENU refreshes only an idle advertiser, preserving live Wi-Fi and GATT work.
        restartAdvertising(generation, false);
      }
      return true;
    }
    if (action == LogicalAction.NAV_UP || action == LogicalAction.NAV_DOWN
        || action == LogicalAction.NAV_LEFT || action == LogicalAction.NAV_RIGHT) {
      return true;
    }
    return super.dispatchKeyEvent(e);
  }

  private static String formatSyncTime(long ts) {
    if (ts <= 0L) return UiContract.T_BLE_NEVER_SYNCED;
    return DateFormat.format("MM-dd HH:mm", ts).toString();
  }

  private void render() {
    if (panel == null) return;
    boolean isReady = status.equals(UiContract.T_BLE_READY);
    boolean isSuccess =
        status.equals(UiContract.T_WIFI_SUCCESS) || status.equals(UiContract.T_BLE_PASSED);
    boolean isWifiFlow =
        status.equals(UiContract.T_WIFI_CONNECTING)
            || status.equals(UiContract.T_WIFI_AUTH)
            || status.equals(UiContract.T_WIFI_TIMEOUT)
            || status.equals(UiContract.T_WIFI_CANCELLED)
            || status.equals(UiContract.T_WIFI_FAILED);
    int ip = BleSyncHandler.wifiAddress(this);
    String eyebrow;
    String primary;
    String meta;
    boolean ok;
    boolean connected;
    synchronized (lock) { connected = peer != null && !closed; }
    if (connected && (isReady || status.equals(UiContract.T_BLE_STARTING))) {
      eyebrow = UiContract.T_BLE_CONNECTED;
      primary = broadcastName;
      meta = UiContract.T_BLE_SEND_TEST;
      ok = true;
    } else if (isReady) {
      eyebrow = UiContract.T_BLE_SCAN;
      primary = broadcastName;
      meta =
          lastSyncAt > 0L
              ? (UiContract.T_BLE_LAST_SYNC + formatSyncTime(lastSyncAt))
              : UiContract.T_BLE_SEARCH_HINT;
      ok = true;
    } else if (status.equals(UiContract.T_BLE_STARTING)) {
      eyebrow = UiContract.T_BLE_SCAN;
      primary = broadcastName;
      meta = UiContract.T_BLE_STARTING;
      ok = true;
    } else if (status.equals(UiContract.T_WIFI_SUCCESS)) {
      eyebrow = status;
      primary = ip != 0 ? Formatter.formatIpAddress(ip) : UiContract.T_WIFI_LOCAL;
      meta = ip != 0 ? UiContract.T_WIFI_LOCAL : "";
      ok = true;
    } else if (isWifiFlow) {
      eyebrow = status;
      primary = detail;
      meta = broadcastName;
      ok = status.equals(UiContract.T_WIFI_CONNECTING);
    } else {
      eyebrow = status;
      primary = broadcastName;
      meta =
          status.equals(UiContract.T_BLE_EXPIRED)
              ? KeyHintBar.adaptPrompt(UiContract.T_BLE_EXPIRED_HINT)
              : status.equals(UiContract.T_BLE_UNAVAILABLE)
                  ? UiContract.T_BLE_UNAVAILABLE_HINT
                  : KeyHintBar.adaptPrompt(detail);
      ok =
          isSuccess
              || status.equals(UiContract.T_BLE_STARTING)
              || status.equals(UiContract.T_BLE_CONNECTED);
    }
    boolean retryable =
        closed
            || status.equals(UiContract.T_BLE_EXPIRED)
            || status.equals(UiContract.T_BLE_UNAVAILABLE)
            || status.equals(UiContract.T_BLE_FAILED);
    String leftHint = retryable ? UiContract.T_BLE_RETRY_KEY : "";
    panel.setState(eyebrow, primary, meta, ok, leftHint, UiContract.T_STATUS_EXIT_KEY);
    panel.setContentDescription(broadcastName + " " + eyebrow + " " + meta);
  }
}
