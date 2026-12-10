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
    String statusLabel = speaker == null ? "启动中" : speaker.message;
    BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
    String btName = adapter == null ? null : adapter.getName();
    String primary =
        failed
            ? "启用失败"
            : ((btName == null || btName.trim().isEmpty()) ? "蓝牙未命名" : btName.trim());
    String meta;
    if (!notice.isEmpty()) {
      meta = notice;
    } else if (failed) {
      meta = KeyHintBar.adaptPrompt("按 MENU 重新启用");
    } else if (!ready) {
      meta = "正在切换蓝牙音箱角色";
    } else {
      meta = "连接手机或电脑播放";
    }
    String leftHint = failed ? "MENU 重试" : (ready ? "MENU 配对" : "");
    panel.setState("蓝牙音箱 · " + statusLabel, primary, meta, ready, leftHint, "EXIT 返回");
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
      BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
      if (adapter == null || !adapter.isEnabled()) {
        showNotice("蓝牙尚未开启");
        return;
      }
      if (adapter.getScanMode() == BluetoothAdapter.SCAN_MODE_CONNECTABLE_DISCOVERABLE) {
        showNotice("手台已可被发现");
        return;
      }
      if (MxB5Discoverability.request(this, adapter)) {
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
    showNotice("手台可被发现 " + seconds + " 秒");
  }

  @Override public void onBackPressed() {
    finish();
  }

  @Override public boolean dispatchKeyEvent(KeyEvent event) {
    if (volume.handleKey(event, speaker == null ? AudioManager.STREAM_MUSIC : speaker.playbackStream()))
      return true;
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
