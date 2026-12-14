package com.neotalkie.audiolink;

import android.app.*;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothProfile;
import android.content.*;
import android.media.AudioManager;
import android.media.audiofx.Equalizer;
import android.os.*;
import android.util.Log;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Foreground service that manages the A2DP Sink speaker role lifecycle without any microphone/HFP. */
public final class PttService extends Service {
  private static final String TAG = "NeoBtSpeaker";
  static final int PROFILE_A2DP_SINK = 11;
  private static final String ACTION_A2DP_SINK_CONNECTION_STATE_CHANGED =
      "android.bluetooth.a2dp-sink.profile.action.CONNECTION_STATE_CHANGED";
  private static final String ACTION_VOLUME_CHANGED = "android.media.VOLUME_CHANGED_ACTION";
  private static final String EXTRA_VOLUME_STREAM_TYPE = "android.media.EXTRA_VOLUME_STREAM_TYPE";
  private static final int PAIRING_VARIANT_CONSENT = 3;
  private static final int PRIORITY_ON = 100;
  private static final long UUID_CONNECT_DELAY_MS = 400L;
  private static final long BOND_CONNECT_DELAY_MS = 2000L;
  private static final long ACL_CONNECT_DELAY_MS = 3000L;

  final class LocalBinder extends Binder { PttService service() { return PttService.this; } }

  private static final ExecutorService ROLE_WORKER = Executors.newSingleThreadExecutor();
  private final Handler main = new Handler(Looper.getMainLooper());
  private final LocalBinder binder = new LocalBinder();
  private AudioRoleSwitch roles;
  private boolean visible, closing, destroyed, receiverRegistered;
  private BluetoothProfile a2dpSinkProxy;
  private BluetoothDevice pendingConnectDevice;
  private Equalizer equalizer;
  private short lastAppliedGainMb = Short.MIN_VALUE;

  boolean ready, failed, discoverable, pairing, connecting, connected;
  String speakerName = "";
  String peerName = "";
  String pairingCode = "";
  String errorMessage = "";
  Runnable changed;

  private final Runnable retryClose = this::closeLink;
  private final Runnable connectPending = () -> {
    BluetoothDevice target = pendingConnectDevice;
    if (destroyed || !visible || !ready || connected || pairing || target == null) return;
    if (target.getBondState() != BluetoothDevice.BOND_BONDED) return;
    connectA2dpSinkNow(target);
  };

  private final BluetoothProfile.ServiceListener a2dpSinkListener =
      new BluetoothProfile.ServiceListener() {
        @Override public void onServiceConnected(int profile, BluetoothProfile proxy) {
          if (destroyed || !visible || !ready) {
            BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
            if (adapter != null) adapter.closeProfileProxy(profile, proxy);
            return;
          }
          a2dpSinkProxy = proxy;
          syncConnectedFromProxy();
          if (!connected && pendingConnectDevice != null) {
            connectA2dpSinkNow(pendingConnectDevice);
          }
        }

        @Override public void onServiceDisconnected(int profile) {
          a2dpSinkProxy = null;
        }
      };

  private final BroadcastReceiver btReceiver = new BroadcastReceiver() {
    @Override public void onReceive(Context context, Intent intent) {
      if (destroyed || !visible || intent == null) return;
      String action = intent.getAction();
      if (BluetoothDevice.ACTION_PAIRING_REQUEST.equals(action)) {
        handlePairingRequest(intent);
      } else if (BluetoothDevice.ACTION_BOND_STATE_CHANGED.equals(action)) {
        handleBondStateChanged(intent);
      } else if (BluetoothDevice.ACTION_UUID.equals(action)) {
        handleDeviceUuid(intent);
      } else if (BluetoothDevice.ACTION_ACL_CONNECTED.equals(action)) {
        handleAclConnected(intent);
      } else if (ACTION_A2DP_SINK_CONNECTION_STATE_CHANGED.equals(action)) {
        handleA2dpConnectionStateChanged(intent);
      } else if (ACTION_VOLUME_CHANGED.equals(action)) {
        int stream = intent.getIntExtra(EXTRA_VOLUME_STREAM_TYPE, -1);
        if (stream == AudioManager.STREAM_MUSIC || stream == -1) {
          syncSpeakerGain();
        }
      } else if (BluetoothAdapter.ACTION_SCAN_MODE_CHANGED.equals(action)) {
        int mode = intent.getIntExtra(
            BluetoothAdapter.EXTRA_SCAN_MODE, BluetoothAdapter.SCAN_MODE_NONE);
        discoverable = mode == BluetoothAdapter.SCAN_MODE_CONNECTABLE_DISCOVERABLE;
        Log.i(TAG, "Scan mode changed: " + mode + " discoverable=" + discoverable);
        notifyUi();
      }
    }
  };

  @Override public void onCreate() {
    super.onCreate();
    speakerName = SpeakerIdentity.deviceName(this);
    roles = new AudioRoleSwitch(
        ROLE_WORKER, main::post, open -> MxB5AudioRole.apply(this, open, speakerName));
    startForeground(1, new Notification.Builder(this)
        .setSmallIcon(android.R.drawable.stat_sys_speakerphone)
        .setContentTitle(getApplicationInfo().loadLabel(getPackageManager()))
        .setContentText("蓝牙音箱模式运行中")
        .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, AudioLinkActivity.class), 0))
        .build());
  }

  private void openLink() {
    visible = true;
    closing = false;
    speakerName = SpeakerIdentity.deviceName(this);
    main.removeCallbacks(retryClose);
    registerBtReceiver();
    syncSpeakerGain();
    startService(new Intent(this, PttService.class));
    retryOpen();
  }

  void retryOpen() {
    if (!visible || ready) return;
    failed = false;
    errorMessage = "";
    discoverable = false;
    pairing = false;
    connecting = false;
    connected = false;
    peerName = "";
    pairingCode = "";
    pendingConnectDevice = null;
    main.removeCallbacks(connectPending);
    notifyUi();
    roles.request(true, error -> {
      if (destroyed) return;
      failed = error != null;
      ready = !failed;
      errorMessage = failed ? error : "";
      if (ready) {
        onSpeakerReady();
      } else {
        notifyUi();
      }
    });
  }

  private void onSpeakerReady() {
    BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
    if (adapter != null && adapter.isEnabled()) {
      discoverable = adapter.getScanMode() == BluetoothAdapter.SCAN_MODE_CONNECTABLE_DISCOVERABLE;
      boolean alreadyConnected =
          adapter.getProfileConnectionState(PROFILE_A2DP_SINK) == BluetoothProfile.STATE_CONNECTED;
      connected = alreadyConnected;
      if (!alreadyConnected && !discoverable) {
        enterPairingMode();
      }
      connectA2dpSinkProxy(adapter);
    }
    syncSpeakerGain();
    notifyUi();
  }

  boolean enterPairingMode() {
    BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
    if (adapter == null || !adapter.isEnabled()) return false;
    if (adapter.getScanMode() == BluetoothAdapter.SCAN_MODE_CONNECTABLE_DISCOVERABLE) {
      discoverable = true;
      notifyUi();
      return true;
    }
    boolean ok = MxB5Discoverability.request(this, adapter);
    if (ok) {
      discoverable = true;
      Log.i(TAG, "Entered discoverable pairing mode for " + MxB5Discoverability.SECONDS + "s");
      notifyUi();
    }
    return ok;
  }

  private void connectA2dpSinkProxy(BluetoothAdapter adapter) {
    closeA2dpSinkProxy();
    try {
      adapter.getProfileProxy(this, a2dpSinkListener, PROFILE_A2DP_SINK);
    } catch (RuntimeException e) {
      Log.w(TAG, "Unable to open A2DP Sink proxy", e);
    }
  }

  private void syncConnectedFromProxy() {
    if (a2dpSinkProxy == null) return;
    try {
      List<BluetoothDevice> devices = a2dpSinkProxy.getConnectedDevices();
      if (devices != null && !devices.isEmpty()) {
        connected = true;
        connecting = false;
        pairing = false;
        pairingCode = "";
        pendingConnectDevice = null;
        peerName = safeDeviceName(devices.get(0));
      } else {
        connected = false;
        if (!pairing && !connecting) peerName = "";
        if (visible && ready && !discoverable && !connecting) {
          enterPairingMode();
        }
      }
      notifyUi();
    } catch (RuntimeException e) {
      Log.w(TAG, "Unable to query connected A2DP Sink devices", e);
    }
  }

  private void scheduleA2dpConnect(BluetoothDevice device, long delayMs, boolean showConnecting) {
    if (device == null || destroyed || !visible || !ready || connected || pairing) return;
    pendingConnectDevice = device;
    if (showConnecting) {
      connecting = true;
      String name = safeDeviceName(device);
      if (!name.isEmpty()) peerName = name;
    }
    main.removeCallbacks(connectPending);
    main.postDelayed(connectPending, delayMs);
    notifyUi();
  }

  private void connectA2dpSinkNow(BluetoothDevice device) {
    if (device == null || a2dpSinkProxy == null) return;
    String name = safeDeviceName(device);
    try {
      int state = a2dpSinkProxy.getConnectionState(device);
      if (state == BluetoothProfile.STATE_CONNECTED) {
        connected = true;
        connecting = false;
        pairing = false;
        pairingCode = "";
        pendingConnectDevice = null;
        if (!name.isEmpty()) peerName = name;
        notifyUi();
        return;
      }
      if (state == BluetoothProfile.STATE_CONNECTING) {
        connecting = true;
        notifyUi();
        return;
      }
    } catch (RuntimeException ignored) {}

    try {
      Method setPriority = a2dpSinkProxy.getClass().getMethod(
          "setPriority", BluetoothDevice.class, int.class);
      setPriority.invoke(a2dpSinkProxy, device, PRIORITY_ON);
    } catch (ReflectiveOperationException | SecurityException e) {
      Log.d(TAG, "A2DP Sink setPriority skipped: " + e.getClass().getSimpleName());
    }

    try {
      Method connect = a2dpSinkProxy.getClass().getMethod("connect", BluetoothDevice.class);
      boolean started = Boolean.TRUE.equals(connect.invoke(a2dpSinkProxy, device));
      Log.i(TAG, "Requested A2DP Sink connect to " + name + " (" + device.getAddress() + ") started=" + started);
      if (!started) {
        connecting = false;
        pendingConnectDevice = null;
        notifyUi();
      }
    } catch (ReflectiveOperationException | SecurityException e) {
      Log.w(TAG, "A2DP Sink connect failed", e);
      connecting = false;
      pendingConnectDevice = null;
      notifyUi();
    }
  }

  private void closeA2dpSinkProxy() {
    if (a2dpSinkProxy == null) return;
    BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
    if (adapter != null) {
      try {
        adapter.closeProfileProxy(PROFILE_A2DP_SINK, a2dpSinkProxy);
      } catch (RuntimeException ignored) {}
    }
    a2dpSinkProxy = null;
  }

  private void registerBtReceiver() {
    if (receiverRegistered) return;
    IntentFilter filter = new IntentFilter();
    filter.setPriority(IntentFilter.SYSTEM_HIGH_PRIORITY);
    filter.addAction(BluetoothDevice.ACTION_PAIRING_REQUEST);
    filter.addAction(BluetoothDevice.ACTION_BOND_STATE_CHANGED);
    filter.addAction(BluetoothDevice.ACTION_UUID);
    filter.addAction(BluetoothDevice.ACTION_ACL_CONNECTED);
    filter.addAction(BluetoothAdapter.ACTION_SCAN_MODE_CHANGED);
    filter.addAction(ACTION_A2DP_SINK_CONNECTION_STATE_CHANGED);
    filter.addAction(ACTION_VOLUME_CHANGED);
    registerReceiver(btReceiver, filter);
    receiverRegistered = true;
  }

  private void unregisterBtReceiver() {
    if (!receiverRegistered) return;
    try {
      unregisterReceiver(btReceiver);
    } catch (IllegalArgumentException ignored) {}
    receiverRegistered = false;
  }

  private void handlePairingRequest(Intent intent) {
    BluetoothDevice device = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
    if (device == null) return;
    int variant = intent.getIntExtra(BluetoothDevice.EXTRA_PAIRING_VARIANT, -1);
    int passkey = intent.getIntExtra(BluetoothDevice.EXTRA_PAIRING_KEY, BluetoothDevice.ERROR);
    String name = safeDeviceName(device);
    Log.i(TAG, "Pairing request from " + name + " (" + device.getAddress()
        + ") variant=" + variant + " key=" + passkey);
    pairingCode = passkey != BluetoothDevice.ERROR
        ? String.format(Locale.US, "%06d", passkey)
        : "";
    boolean handled = false;
    try {
      if (variant == BluetoothDevice.PAIRING_VARIANT_PASSKEY_CONFIRMATION
          || variant == PAIRING_VARIANT_CONSENT) {
        handled = device.setPairingConfirmation(true);
      } else if (variant == BluetoothDevice.PAIRING_VARIANT_PIN) {
        handled = device.setPin("0000".getBytes(StandardCharsets.UTF_8));
      }
    } catch (SecurityException e) {
      Log.w(TAG, "Auto-confirm pairing failed (missing BLUETOOTH_PRIVILEGED?)", e);
    }
    if (handled) {
      Log.i(TAG, "Auto-confirmed pairing for " + name);
      if (btReceiver.isOrderedBroadcast()) {
        btReceiver.abortBroadcast();
      }
    } else {
      // Android 8.1 Settings hides incoming pairing requests in a notification when not in
      // Settings. On a fullscreen non-touchscreen handset, bring the pairing dialog to front.
      Intent dialog = new Intent(BluetoothDevice.ACTION_PAIRING_REQUEST);
      dialog.putExtras(intent);
      dialog.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      try {
        startActivity(dialog);
        Log.i(TAG, "Launched system pairing dialog for " + name);
      } catch (RuntimeException e) {
        Log.w(TAG, "Unable to launch system pairing dialog", e);
      }
    }
    pairing = true;
    connecting = false;
    pendingConnectDevice = null;
    main.removeCallbacks(connectPending);
    if (!name.isEmpty()) peerName = name;
    notifyUi();
  }

  private void handleBondStateChanged(Intent intent) {
    BluetoothDevice device = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
    int state = intent.getIntExtra(BluetoothDevice.EXTRA_BOND_STATE, BluetoothDevice.BOND_NONE);
    int prev = intent.getIntExtra(BluetoothDevice.EXTRA_PREVIOUS_BOND_STATE, BluetoothDevice.BOND_NONE);
    String name = safeDeviceName(device);
    Log.i(TAG, "Bond state changed for " + name + ": " + prev + " -> " + state);
    if (state == BluetoothDevice.BOND_BONDING) {
      pairing = true;
      connecting = false;
      pendingConnectDevice = null;
      main.removeCallbacks(connectPending);
      if (!name.isEmpty()) peerName = name;
    } else if (state == BluetoothDevice.BOND_BONDED) {
      pairing = false;
      pairingCode = "";
      if (!name.isEmpty()) peerName = name;
      if (device != null && !connected) {
        scheduleA2dpConnect(device, BOND_CONNECT_DELAY_MS, true);
      }
    } else if (state == BluetoothDevice.BOND_NONE) {
      pairing = false;
      pairingCode = "";
      connecting = false;
      pendingConnectDevice = null;
      main.removeCallbacks(connectPending);
      if (!connected) {
        peerName = "";
        if (prev == BluetoothDevice.BOND_BONDING && visible && ready && !discoverable) {
          enterPairingMode();
        }
      }
    }
    notifyUi();
  }

  private void handleDeviceUuid(Intent intent) {
    BluetoothDevice device = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
    if (device == null || !ready || connected || pairing
        || device.getBondState() != BluetoothDevice.BOND_BONDED) return;
    if (pendingConnectDevice == null || !device.equals(pendingConnectDevice)) return;
    Log.i(TAG, "UUIDs resolved for " + safeDeviceName(device) + ", scheduling A2DP Sink connect");
    scheduleA2dpConnect(device, UUID_CONNECT_DELAY_MS, true);
  }

  private void handleAclConnected(Intent intent) {
    BluetoothDevice device = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
    if (device == null || !ready || connected || pairing
        || device.getBondState() != BluetoothDevice.BOND_BONDED) return;
    Log.i(TAG, "ACL connected for bonded device " + safeDeviceName(device)
        + ", waiting " + ACL_CONNECT_DELAY_MS + "ms before A2DP Sink connect");
    scheduleA2dpConnect(device, ACL_CONNECT_DELAY_MS, false);
  }

  private void handleA2dpConnectionStateChanged(Intent intent) {
    BluetoothDevice device = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
    int state = intent.getIntExtra(BluetoothProfile.EXTRA_STATE, BluetoothProfile.STATE_DISCONNECTED);
    int prev = intent.getIntExtra(BluetoothProfile.EXTRA_PREVIOUS_STATE, BluetoothProfile.STATE_DISCONNECTED);
    String name = safeDeviceName(device);
    Log.i(TAG, "A2DP Sink state for " + name + ": " + prev + " -> " + state);
    if (state == BluetoothProfile.STATE_CONNECTED) {
      connected = true;
      connecting = false;
      pairing = false;
      pairingCode = "";
      pendingConnectDevice = null;
      main.removeCallbacks(connectPending);
      peerName = name;
      syncSpeakerGain();
    } else if (state == BluetoothProfile.STATE_CONNECTING) {
      connecting = true;
      if (!name.isEmpty()) peerName = name;
    } else if (state == BluetoothProfile.STATE_DISCONNECTED) {
      connected = false;
      connecting = false;
      pairing = false;
      pairingCode = "";
      pendingConnectDevice = null;
      main.removeCallbacks(connectPending);
      peerName = "";
      if (visible && ready && !discoverable) {
        enterPairingMode();
      }
    }
    notifyUi();
  }

  private static String safeDeviceName(BluetoothDevice device) {
    if (device == null) return "";
    String name = device.getName();
    return name == null ? "" : name.trim();
  }

  private void closeLink() {
    visible = false;
    closing = true;
    ready = false;
    failed = false;
    discoverable = false;
    pairing = false;
    connecting = false;
    connected = false;
    peerName = "";
    pairingCode = "";
    errorMessage = "";
    pendingConnectDevice = null;
    main.removeCallbacks(connectPending);
    main.removeCallbacks(retryClose);
    releaseSpeakerGain();
    unregisterBtReceiver();
    closeA2dpSinkProxy();
    roles.request(false, error -> {
      if (destroyed) return;
      if (error == null) {
        stopSelf();
      } else {
        Log.w(TAG, "Restoring Bluetooth role: " + error);
        main.postDelayed(retryClose, 3000);
      }
    });
  }

  void syncSpeakerGain() {
    if (destroyed || !visible) return;
    AudioManager audio = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
    if (audio == null) return;
    int level = audio.getStreamVolume(AudioManager.STREAM_MUSIC);
    int maxLevel = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
    try {
      if (equalizer == null) {
        equalizer = new Equalizer(0, 0);
        lastAppliedGainMb = Short.MIN_VALUE;
      }
      short[] range = equalizer.getBandLevelRange();
      short minMb = range != null && range.length >= 2 ? range[0] : (short) -1500;
      short maxMb = range != null && range.length >= 2 ? range[1] : (short) 1500;
      short gainMb = SpeakerGain.attenuationMb(level, maxLevel, minMb, maxMb);
      if (!equalizer.getEnabled()) {
        equalizer.setEnabled(true);
      }
      if (gainMb != lastAppliedGainMb) {
        short bands = equalizer.getNumberOfBands();
        for (short band = 0; band < bands; band++) {
          equalizer.setBandLevel(band, gainMb);
        }
        lastAppliedGainMb = gainMb;
        Log.i(TAG, "Speaker Equalizer applied: level=" + level + "/" + maxLevel
            + " gain=" + gainMb + "mB bands=" + bands + " range=[" + minMb + "," + maxMb + "]");
      }
    } catch (RuntimeException e) {
      Log.w(TAG, "Speaker Equalizer unavailable", e);
      releaseSpeakerGain();
    }
  }

  private void releaseSpeakerGain() {
    lastAppliedGainMb = Short.MIN_VALUE;
    if (equalizer == null) return;
    try {
      equalizer.setEnabled(false);
    } catch (RuntimeException ignored) {}
    try {
      equalizer.release();
    } catch (RuntimeException ignored) {}
    equalizer = null;
  }

  int playbackStream() {
    return AudioManager.STREAM_MUSIC;
  }

  private void notifyUi() {
    if (changed != null) changed.run();
  }

  @Override public IBinder onBind(Intent intent) {
    openLink();
    return binder;
  }

  @Override public void onRebind(Intent intent) {
    openLink();
  }

  @Override public boolean onUnbind(Intent intent) {
    closeLink();
    return true;
  }

  @Override public int onStartCommand(Intent intent, int flags, int id) {
    if (!visible && !closing) closeLink();
    return START_STICKY;
  }

  @Override public void onDestroy() {
    destroyed = true;
    releaseSpeakerGain();
    unregisterBtReceiver();
    closeA2dpSinkProxy();
    main.removeCallbacksAndMessages(null);
    super.onDestroy();
  }
}
