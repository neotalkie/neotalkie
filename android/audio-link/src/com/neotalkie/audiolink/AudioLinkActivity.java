package com.neotalkie.audiolink;

import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.content.*;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.view.*;
import android.widget.FrameLayout;
import com.neotalkie.device.DeviceKeys;
import com.neotalkie.device.KeyHintBar;
import com.neotalkie.device.LogicalAction;
import com.neotalkie.device.ModeStatusPanel;
import com.neotalkie.device.RadioContent;
import com.neotalkie.device.VolumeStripOverlay;

/** Unified 160x128 NeoTalkie Canvas UI for pure Bluetooth speaker mode (A2DP sink only, no mic). */
public final class AudioLinkActivity extends Activity {
  private static final int DISCOVERABLE = 1;
  private static final long NOTICE_MS = 3500L;

  private final Handler main = new Handler(Looper.getMainLooper());
  private ModeStatusPanel panel;
  private VolumeStripOverlay volume;
  private PttService speaker;
  private boolean bound;
  private String notice = "";
  private String fallbackSpeakerName = "";
  private final Runnable clearNotice = () -> {
    notice = "";
    render();
  };

  private final ServiceConnection connection = new ServiceConnection() {
    public void onServiceConnected(ComponentName name, IBinder binder) {
      speaker = ((PttService.LocalBinder) binder).service();
      speaker.changed = AudioLinkActivity.this::render;
      render();
    }

    public void onServiceDisconnected(ComponentName name) {
      speaker = null;
      render();
    }
  };

  @Override public void onCreate(Bundle saved) {
    super.onCreate(saved);
    getWindow()
        .setFlags(
            WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    fallbackSpeakerName = SpeakerIdentity.deviceName(this);
    panel = new ModeStatusPanel(this, this::activate, this::onBackPressed);
    volume = new VolumeStripOverlay(this);
    FrameLayout screen = new FrameLayout(this);
    screen.addView(panel, new FrameLayout.LayoutParams(-1, -1));
    screen.addView(volume, new FrameLayout.LayoutParams(-1, -1));
    RadioContent.set(this, screen);
    render();
  }

  private void render() {
    if (panel == null) return;
    boolean failed = speaker != null && speaker.failed;
    boolean ready = speaker != null && speaker.ready;
    boolean connected = speaker != null && speaker.connected;
    boolean connecting = speaker != null && speaker.connecting;
    boolean pairing = speaker != null && speaker.pairing;
    boolean discoverable = speaker != null && speaker.discoverable;

    String btName = (speaker != null && !speaker.speakerName.isEmpty())
        ? speaker.speakerName
        : fallbackSpeakerName;
    String peer = speaker == null ? "" : speaker.peerName;
    String pairingCode = speaker == null ? "" : speaker.pairingCode;

    String statusLabel;
    String primary;
    String meta;
    boolean ok;
    String leftHint;

    if (failed) {
      statusLabel = "蓝牙音箱 · 启动失败";
      primary = "启用失败";
      meta = !notice.isEmpty()
          ? notice
          : (!speaker.errorMessage.isEmpty()
              ? speaker.errorMessage
              : KeyHintBar.adaptPrompt("按 MENU 重试"));
      ok = false;
      leftHint = "MENU 重试";
    } else if (!ready) {
      statusLabel = "蓝牙音箱 · 启动中";
      primary = btName;
      meta = !notice.isEmpty() ? notice : "正在启用蓝牙音箱";
      ok = false;
      leftHint = "";
    } else if (connected) {
      statusLabel = "蓝牙音箱 · 已连接";
      primary = peer.isEmpty() ? btName : peer;
      meta = !notice.isEmpty() ? notice : "已连接 · 可播放音乐";
      ok = true;
      leftHint = "MENU 配对";
    } else if (pairing) {
      statusLabel = pairingCode.isEmpty() ? "蓝牙音箱 · 配对中" : ("配对码：" + pairingCode);
      primary = btName;
      meta = !notice.isEmpty() ? notice : "请在对方设备确认配对";
      ok = false;
      leftHint = "";
    } else if (connecting) {
      statusLabel = "蓝牙音箱 · 连接中";
      primary = peer.isEmpty() ? btName : peer;
      meta = !notice.isEmpty() ? notice : "正在建立音频连接";
      ok = false;
      leftHint = "";
    } else if (discoverable) {
      statusLabel = "蓝牙音箱 · 等待配对";
      primary = btName;
      meta = !notice.isEmpty() ? notice : "请搜索此设备并连接";
      ok = false;
      leftHint = "";
    } else {
      statusLabel = "蓝牙音箱 · 未连接";
      primary = btName;
      meta = !notice.isEmpty() ? notice : KeyHintBar.adaptPrompt("按 MENU 开启配对");
      ok = false;
      leftHint = "MENU 配对";
    }

    panel.setState(statusLabel, primary, meta, ok, leftHint, "EXIT 返回");
  }

  private void showNotice(String text) {
    notice = text == null ? "" : text;
    main.removeCallbacks(clearNotice);
    if (!notice.isEmpty()) main.postDelayed(clearNotice, NOTICE_MS);
    render();
  }

  private void activate() {
    if (speaker == null) return;
    if (speaker.failed) {
      showNotice("");
      speaker.retryOpen();
    } else if (speaker.ready) {
      if (speaker.discoverable && !speaker.connected) return;
      BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
      if (adapter == null || !adapter.isEnabled()) {
        showNotice("蓝牙尚未开启");
        return;
      }
      if (adapter.getScanMode() == BluetoothAdapter.SCAN_MODE_CONNECTABLE_DISCOVERABLE) {
        showNotice("已可被搜索，请连接");
        return;
      }
      if (speaker.enterPairingMode()) {
        showDiscoverable(MxB5Discoverability.SECONDS);
        return;
      }
      Intent request = new Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE)
          .putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, MxB5Discoverability.SECONDS);
      try {
        startActivityForResult(request, DISCOVERABLE);
      } catch (ActivityNotFoundException e) {
        showNotice("系统未提供蓝牙配对入口");
      }
    }
  }

  @Override protected void onActivityResult(int request, int result, Intent data) {
    super.onActivityResult(request, result, data);
    if (request == DISCOVERABLE && result > 0)
      showDiscoverable(result);
  }

  private void showDiscoverable(int seconds) {
    showNotice("可被搜索 " + seconds + " 秒，请连接");
  }

  @Override public void onBackPressed() {
    finish();
  }

  @Override public boolean dispatchKeyEvent(KeyEvent event) {
    if (volume.handleKey(event, speaker == null ? AudioManager.STREAM_MUSIC : speaker.playbackStream())) {
      if (speaker != null) speaker.syncSpeakerGain();
      return true;
    }
    LogicalAction logical = DeviceKeys.resolve(event);
    if (DeviceKeys.handleHome(this, event, logical, false, true)) return true;
    if (logical == LogicalAction.SWALLOW) return true;
    if (logical == LogicalAction.ENTER) {
      if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) activate();
      return true;
    }
    if (logical == LogicalAction.PTT || logical == LogicalAction.NAV_UP
        || logical == LogicalAction.NAV_DOWN || logical == LogicalAction.NAV_LEFT
        || logical == LogicalAction.NAV_RIGHT) {
      return true;
    }
    return super.dispatchKeyEvent(event);
  }

  @Override protected void onStart() {
    super.onStart();
    bound = bindService(new Intent(this, PttService.class), connection, BIND_AUTO_CREATE);
  }

  @Override protected void onResume() {
    super.onResume();
    panel.startStatus();
    render();
  }

  @Override protected void onPause() {
    panel.stopStatus();
    volume.hide();
    super.onPause();
  }

  @Override protected void onStop() {
    main.removeCallbacks(clearNotice);
    if (speaker != null) speaker.changed = null;
    if (bound) unbindService(connection);
    bound = false;
    speaker = null;
    super.onStop();
  }
}
