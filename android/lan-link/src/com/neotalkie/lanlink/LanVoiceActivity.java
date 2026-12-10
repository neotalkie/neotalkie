package com.neotalkie.lanlink;

import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioManager;
import android.net.ConnectivityManager;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.widget.FrameLayout;
import com.neotalkie.device.DeviceKeys;
import com.neotalkie.device.KeyHintBar;
import com.neotalkie.device.LogicalAction;
import com.neotalkie.device.ModeStatusPanel;
import com.neotalkie.device.RadioContent;
import com.neotalkie.device.ScreenPower;
import com.neotalkie.device.VolumeStripOverlay;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.nio.charset.StandardCharsets;
import java.util.Enumeration;

/**
 * Handset-first Voice over Lan activity.
 * Runs HTTP status page + WebSocket + mDNS only while visible and screen is on.
 * Sleeping or leaving immediately closes the server and unregisters mDNS.
 *
 * <p>PTT capture always records into {@link LanUplinkBuffer} regardless of Wi-Fi or PC connection
 * state, stops immediately on release, and flushes buffered audio once a client connects.
 */
public final class LanVoiceActivity extends Activity implements LanVoiceServer.Listener {
  private static final String TAG = "VoiceOverLan";

  private ModeStatusPanel panel;
  private VolumeStripOverlay volume;
  private LanAuth auth;
  private LanUplinkBuffer uplinkBuffer;
  private LanVoiceServer server;
  private LanMdnsAdvertiser mdns;
  private LanAudioBridge audioBridge;
  private String deviceName = "NeoTalkie";
  private String addressLabel = "";
  private String boundIp = "";
  private String connectedClient;
  private long activePttSegmentId;
  private boolean resumed, pttHeld, receivingAudio, wifiMissing;
  private boolean upHeld, downHeld;

  private final BroadcastReceiver physicalPtt = new BroadcastReceiver() {
    public void onReceive(Context context, Intent intent) {
      if (!resumed || !hasWindowFocus()) return;
      String action = intent.getAction();
      com.neotalkie.device.DeviceProfile profile = DeviceKeys.profile();
      if (profile.isPttDownAction(action)) {
        onPttDown();
        return;
      }
      if (profile.isPttUpAction(action)) {
        onPttUp();
        return;
      }
      LogicalAction nav = DeviceKeys.resolveNavBroadcast(action);
      if (nav == LogicalAction.NAV_UP || nav == LogicalAction.NAV_DOWN) {
        int keyCode =
            nav == LogicalAction.NAV_UP ? KeyEvent.KEYCODE_DPAD_UP : KeyEvent.KEYCODE_DPAD_DOWN;
        dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, keyCode));
        dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, keyCode));
      }
    }
  };

  private final BroadcastReceiver networkChanges = new BroadcastReceiver() {
    public void onReceive(Context context, Intent intent) {
      if (!resumed) return;
      refreshNetwork(false);
    }
  };

  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    getWindow()
        .setFlags(
            WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);
    setVolumeControlStream(AudioManager.STREAM_MUSIC);
    BluetoothAdapter bt = BluetoothAdapter.getDefaultAdapter();
    if (bt != null && bt.getName() != null && !bt.getName().trim().isEmpty()) {
      deviceName = bt.getName().trim();
    }
    auth = new LanAuth();
    uplinkBuffer = new LanUplinkBuffer();
    mdns = new LanMdnsAdvertiser(this);
    audioBridge = new LanAudioBridge();

    panel = new ModeStatusPanel(this, this::activate, this::onBackPressed);
    volume = new VolumeStripOverlay(this);
    FrameLayout screen = new FrameLayout(this);
    screen.addView(panel, new FrameLayout.LayoutParams(-1, -1));
    screen.addView(volume, new FrameLayout.LayoutParams(-1, -1));
    RadioContent.set(this, screen);
    render();
  }

  @Override protected void onResume() {
    super.onResume();
    resumed = true;
    ScreenPower.configure(this);
    panel.startStatus();
    com.neotalkie.device.DeviceProfile profile = DeviceKeys.profile();
    IntentFilter pttFilter = new IntentFilter();
    for (String pttAction : profile.pttDownActions()) pttFilter.addAction(pttAction);
    for (String pttAction : profile.pttUpActions()) pttFilter.addAction(pttAction);
    for (String navAction : profile.navUpBroadcastActions()) pttFilter.addAction(navAction);
    for (String navAction : profile.navDownBroadcastActions()) pttFilter.addAction(navAction);
    registerReceiver(physicalPtt, pttFilter);

    IntentFilter netFilter = new IntentFilter(WifiManager.NETWORK_STATE_CHANGED_ACTION);
    netFilter.addAction(ConnectivityManager.CONNECTIVITY_ACTION);
    registerReceiver(networkChanges, netFilter);

    refreshNetwork(true);
  }

  @Override protected void onPause() {
    resumed = false;
    panel.stopStatus();
    volume.hide();
    try { unregisterReceiver(physicalPtt); } catch (IllegalArgumentException ignored) {}
    try { unregisterReceiver(networkChanges); } catch (IllegalArgumentException ignored) {}
    stopSession();
    ScreenPower.busy(this, false);
    super.onPause();
  }

  @Override public void onWindowFocusChanged(boolean hasFocus) {
    super.onWindowFocusChanged(hasFocus);
    if (!hasFocus) onPttUp();
  }

  private void refreshNetwork(boolean forceRestart) {
    InetAddress wifiIp = findWifiIpv4();
    if (wifiIp == null) {
      if (server != null || !wifiMissing) {
        stopNetwork();
        wifiMissing = true;
        addressLabel = "";
        boundIp = "";
        render();
      }
      return;
    }
    String ipStr = wifiIp.getHostAddress();
    if (!forceRestart && server != null && ipStr != null && ipStr.equals(boundIp)) {
      return;
    }
    stopNetwork();
    wifiMissing = false;
    auth.rotate();
    connectedClient = null;
    LanVoiceServer srv = new LanVoiceServer(deviceName, loadWebAsset(), auth, uplinkBuffer, this);
    try {
      int port = srv.start(wifiIp);
      server = srv;
      boundIp = ipStr == null ? "" : ipStr;
      addressLabel = boundIp + ":" + port;
      mdns.start(deviceName, port);
    } catch (IOException e) {
      Log.w(TAG, "Failed to start LanVoiceServer", e);
      wifiMissing = true;
      addressLabel = "";
      boundIp = "";
      srv.close();
    }
    render();
  }

  private void stopNetwork() {
    receivingAudio = false;
    audioBridge.interruptPlayback();
    mdns.stop();
    if (server != null) {
      server.close();
      server = null;
    }
    connectedClient = null;
    boundIp = "";
  }

  private void stopSession() {
    onPttUp();
    upHeld = false;
    downHeld = false;
    audioBridge.close();
    uplinkBuffer.clear();
    stopNetwork();
  }

  private void activate() {
    ScreenPower.touch(this, false);
    if (wifiMissing || server == null) {
      refreshNetwork(true);
    } else if (connectedClient != null) {
      audioBridge.interruptPlayback();
      receivingAudio = false;
      server.disconnectClient();
      connectedClient = null;
      ScreenPower.busy(this, pttHeld);
      render();
    } else {
      server.rotateCode();
      render();
    }
  }

  private void render() {
    if (panel == null) return;
    int buffered = uplinkBuffer == null ? 0 : uplinkBuffer.pendingSegmentCount();
    String eyebrow;
    String primary;
    String meta;
    boolean ok;
    String leftHint;
    if (wifiMissing || server == null) {
      eyebrow = pttHeld ? "Voice over Lan · 缓冲中" : "Voice over Lan · 无 Wi-Fi";
      primary = pttHeld ? "正在缓冲录音" : "请先连接 Wi-Fi";
      meta =
          buffered > 0
              ? ("已缓冲 " + buffered + " 段 · 待重连")
              : KeyHintBar.adaptPrompt("按 MENU 重新启动");
      ok = false;
      leftHint = "MENU 重试";
    } else if (connectedClient != null) {
      eyebrow =
          pttHeld
              ? "Voice over Lan · 传音中"
              : (receivingAudio ? "Voice over Lan · 播报中" : "Voice over Lan · 已连接");
      primary = connectedClient;
      meta = pttHeld ? "松开 PTT 结束传音" : (addressLabel.isEmpty() ? "按住 PTT 讲话" : addressLabel);
      ok = !pttHeld;
      leftHint = "MENU 断开";
    } else {
      eyebrow = pttHeld ? "Voice over Lan · 缓冲中" : "Voice over Lan · 待连接";
      primary = pttHeld ? "正在缓冲录音" : server.formattedCode();
      meta =
          buffered > 0
              ? ("已缓冲 " + buffered + " 段" + (addressLabel.isEmpty() ? "" : " · " + addressLabel))
              : (addressLabel.isEmpty() ? "等待 PC 输入确认码" : addressLabel);
      ok = !pttHeld;
      leftHint = "MENU 换码";
    }
    panel.setState(eyebrow, primary, meta, ok, leftHint, "EXIT 返回");
  }

  private void onPttDown() {
    if (pttHeld) return;
    pttHeld = true;
    ScreenPower.touch(this, true);
    ScreenPower.busy(this, true);
    if (receivingAudio) {
      receivingAudio = false;
      audioBridge.interruptPlayback();
      if (server != null && server.isClientConnected()) {
        server.sendAudioDownInterrupted();
      }
    }
    long segId = uplinkBuffer.beginPtt(SystemClock.elapsedRealtime());
    activePttSegmentId = segId;
    boolean started = audioBridge.startCapture(segId, new LanAudioBridge.CaptureSink() {
      public void onPcmFrame(long sessionId, byte[] data, int length) {
        uplinkBuffer.appendPcm(sessionId, data, length);
      }
    });
    if (!started) {
      uplinkBuffer.discardSegment(segId);
      activePttSegmentId = 0L;
      pttHeld = false;
      ScreenPower.busy(this, receivingAudio);
    }
    render();
  }

  private void onPttUp() {
    if (!pttHeld) return;
    pttHeld = false;
    long segId = activePttSegmentId;
    activePttSegmentId = 0L;
    audioBridge.stopCapture();
    uplinkBuffer.endPtt(segId, SystemClock.elapsedRealtime());
    ScreenPower.busy(this, receivingAudio);
    render();
  }

  @Override public boolean dispatchKeyEvent(KeyEvent event) {
    if (volume.handleKey(event, AudioManager.STREAM_MUSIC)) return true;
    int action = event.getAction();
    if (action == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
      ScreenPower.touch(this, false);
    }
    LogicalAction logical = DeviceKeys.resolve(event);
    if (DeviceKeys.handleHome(this, event, logical, false, true)) return true;
    if (logical == LogicalAction.SWALLOW) return true;
    if (logical == LogicalAction.PTT) {
      if (action == KeyEvent.ACTION_UP) onPttUp();
      else if (event.getRepeatCount() == 0) onPttDown();
      return true;
    }
    boolean up = logical == LogicalAction.NAV_UP;
    boolean down = logical == LogicalAction.NAV_DOWN;
    if (up || down) {
      boolean isDown = action == KeyEvent.ACTION_DOWN;
      if (isDown && event.getRepeatCount() == 0) {
        if (up && !upHeld) {
          upHeld = true;
          if (server != null && server.isClientConnected())
            server.sendKey("up", true, SystemClock.elapsedRealtime());
        } else if (down && !downHeld) {
          downHeld = true;
          if (server != null && server.isClientConnected())
            server.sendKey("down", true, SystemClock.elapsedRealtime());
        }
      } else if (action == KeyEvent.ACTION_UP) {
        if (up && upHeld) {
          upHeld = false;
          if (server != null && server.isClientConnected())
            server.sendKey("up", false, SystemClock.elapsedRealtime());
        } else if (down && downHeld) {
          downHeld = false;
          if (server != null && server.isClientConnected())
            server.sendKey("down", false, SystemClock.elapsedRealtime());
        }
      }
      return true;
    }
    if (logical == LogicalAction.ENTER) {
      if (action == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) activate();
      return true;
    }
    if (logical == LogicalAction.NAV_LEFT || logical == LogicalAction.NAV_RIGHT) return true;
    return super.dispatchKeyEvent(event);
  }

  @Override public void onCodeRotated(final String formattedCode) {
    runOnUiThread(new Runnable() {
      public void run() { render(); }
    });
  }

  @Override public void onClientConnected(final String clientName) {
    runOnUiThread(new Runnable() {
      public void run() {
        connectedClient = clientName;
        ScreenPower.touch(LanVoiceActivity.this, false);
        render();
      }
    });
  }

  @Override public void onClientDisconnected() {
    runOnUiThread(new Runnable() {
      public void run() {
        audioBridge.interruptPlayback();
        receivingAudio = false;
        connectedClient = null;
        ScreenPower.busy(LanVoiceActivity.this, pttHeld);
        render();
      }
    });
  }

  @Override public void onSegmentDelivered(int remainingSegments) {
    runOnUiThread(new Runnable() {
      public void run() { render(); }
    });
  }

  @Override public boolean onAudioDownStart(int sampleRate) {
    if (pttHeld) return false;
    boolean started = audioBridge.startPlayback(sampleRate);
    if (started) {
      receivingAudio = true;
      runOnUiThread(new Runnable() {
        public void run() {
          ScreenPower.busy(LanVoiceActivity.this, true);
          render();
        }
      });
    }
    return started;
  }

  @Override public void onAudioDownFrame(byte[] pcm, int length) {
    if (!pttHeld && receivingAudio) audioBridge.writePlayback(pcm, length);
  }

  @Override public void onAudioDownEnd() {
    receivingAudio = false;
    audioBridge.finishPlayback();
    runOnUiThread(new Runnable() {
      public void run() {
        ScreenPower.busy(LanVoiceActivity.this, pttHeld);
        render();
      }
    });
  }

  private byte[] loadWebAsset() {
    try (InputStream in = getAssets().open("web/index.html")) {
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      byte[] buf = new byte[4096];
      int n;
      while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
      return out.toByteArray();
    } catch (IOException e) {
      return "<h1>Voice over Lan</h1>".getBytes(StandardCharsets.UTF_8);
    }
  }

  private InetAddress findWifiIpv4() {
    try {
      WifiManager wifi = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
      if (wifi != null && wifi.isWifiEnabled()) {
        WifiInfo info = wifi.getConnectionInfo();
        int ip = info == null ? 0 : info.getIpAddress();
        if (ip != 0) {
          byte[] addr = new byte[]{
              (byte) (ip & 0xff), (byte) ((ip >> 8) & 0xff),
              (byte) ((ip >> 16) & 0xff), (byte) ((ip >> 24) & 0xff)
          };
          return InetAddress.getByAddress(addr);
        }
      }
      Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
      while (ifaces != null && ifaces.hasMoreElements()) {
        NetworkInterface nif = ifaces.nextElement();
        if (!nif.isUp() || nif.isLoopback()) continue;
        String name = nif.getName();
        if (name == null || !name.startsWith("wlan")) continue;
        Enumeration<InetAddress> addrs = nif.getInetAddresses();
        while (addrs.hasMoreElements()) {
          InetAddress a = addrs.nextElement();
          if (a instanceof Inet4Address && !a.isLoopbackAddress()) return a;
        }
      }
    } catch (Exception e) {
      Log.w(TAG, "Unable to determine Wi-Fi IPv4", e);
    }
    return null;
  }
}
