package com.neotalkie.audiolink;

import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.content.*;
import android.graphics.*;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.view.*;
import android.widget.FrameLayout;
import com.neotalkie.device.StatusStrip;
import com.neotalkie.device.VolumeStripOverlay;

/** Unified 160x128 NeoTalkie Canvas UI for Bluetooth headset mode (A2DP sink + HFP PTT mic). */
public final class AudioLinkActivity extends Activity {
  private static final int DISCOVERABLE = 1;
  private static final long NOTICE_MS = 3500L;

  private static final int C_BG = 0xff121316;
  private static final int C_PAGE_TITLE = 0xfff3f2ed;
  private static final int C_INK = 0xffe6e7e9;
  private static final int C_PTT = 0xff42b49a;
  private static final int C_ACCENT = 0xffff6b3d;
  private static final int C_MUTED = 0xff9eb0aa;
  private static final int C_WAIT_BG = 0xff222222;
  private static final int C_WAIT_EDGE = 0xff444444;

  private final Handler main = new Handler(Looper.getMainLooper());
  private Panel panel;
  private StatusStrip statusStrip;
  private VolumeStripOverlay volume;
  private PttService ptt;
  private boolean bound, resumed;
  private String notice = "";
  private final Runnable clearNotice = () -> {
    notice = "";
    if (panel != null) panel.invalidate();
  };

  private final ServiceConnection connection = new ServiceConnection() {
    public void onServiceConnected(ComponentName name, IBinder binder) {
      ptt = ((PttService.LocalBinder) binder).service();
      ptt.changed = AudioLinkActivity.this::render;
      render();
    }

    public void onServiceDisconnected(ComponentName name) {
      ptt = null;
      render();
    }
  };

  private final BroadcastReceiver physical = new BroadcastReceiver() {
    public void onReceive(Context context, Intent intent) {
      if (canTalk()) {
        if ("com.zello.ptt.down".equals(intent.getAction())) ptt.press();
        else ptt.release();
      }
    }
  };

  private boolean canTalk() {
    return resumed && hasWindowFocus() && ptt != null && ptt.ready;
  }

  @Override public void onCreate(Bundle saved) {
    super.onCreate(saved);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    panel = new Panel();
    statusStrip = new StatusStrip(this, panel);
    volume = new VolumeStripOverlay(this);
    FrameLayout screen = new FrameLayout(this);
    screen.addView(panel, new FrameLayout.LayoutParams(-1, -1));
    screen.addView(volume, new FrameLayout.LayoutParams(-1, -1));
    setContentView(screen);
    render();
  }

  private void render() {
    if (panel != null) panel.invalidate();
  }

  private void showNotice(String text) {
    notice = text == null ? "" : text;
    main.removeCallbacks(clearNotice);
    if (!notice.isEmpty()) main.postDelayed(clearNotice, NOTICE_MS);
    render();
  }

  private void activate() {
    if (ptt == null) return;
    if (ptt.failed) {
      showNotice("");
      ptt.retryOpen();
    } else if (ptt.ready) {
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
    if (volume.handleKey(event, ptt == null ? AudioManager.STREAM_MUSIC : ptt.playbackStream()))
      return true;
    int key = event.getKeyCode();
    if (key == KeyEvent.KEYCODE_F1) {
      if (canTalk()) {
        if (event.getAction() == KeyEvent.ACTION_UP) ptt.release();
        else if (event.getRepeatCount() == 0) ptt.press();
      }
      return true;
    }
    boolean ok = key == KeyEvent.KEYCODE_MENU || key == KeyEvent.KEYCODE_ENTER
        || key == KeyEvent.KEYCODE_DPAD_CENTER;
    if (ok) {
      if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) activate();
      return true;
    }
    if (key == KeyEvent.KEYCODE_F7 || key == KeyEvent.KEYCODE_F8
        || key == KeyEvent.KEYCODE_DPAD_UP || key == KeyEvent.KEYCODE_DPAD_DOWN
        || key == KeyEvent.KEYCODE_DPAD_LEFT || key == KeyEvent.KEYCODE_DPAD_RIGHT) {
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
    resumed = true;
    statusStrip.start();
    IntentFilter filter = new IntentFilter("com.zello.ptt.down");
    filter.addAction("com.zello.ptt.up");
    registerReceiver(physical, filter);
    render();
  }

  @Override public void onWindowFocusChanged(boolean focus) {
    super.onWindowFocusChanged(focus);
    if (!focus && ptt != null) ptt.release();
  }

  @Override protected void onPause() {
    resumed = false;
    statusStrip.stop();
    volume.hide();
    unregisterReceiver(physical);
    if (ptt != null) ptt.release();
    super.onPause();
  }

  @Override protected void onStop() {
    main.removeCallbacks(clearNotice);
    if (ptt != null) ptt.changed = null;
    if (bound) unbindService(connection);
    bound = false;
    ptt = null;
    super.onStop();
  }

  final class Panel extends View {
    final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

    Panel() {
      super(AudioLinkActivity.this);
      setFocusable(true);
    }

    private void text(Canvas c, String s, float x, float y, int size, int color, int width) {
      paint.setTextSize(size);
      paint.setColor(color);
      if (paint.measureText(s) > width) {
        int end = paint.breakText(s, true, width - paint.measureText("…"), null);
        s = s.substring(0, end) + "…";
      }
      c.drawText(s, x, y, paint);
    }

    private float rightHintLeft(String label) {
      paint.setTextSize(14);
      return 154 - paint.measureText(label);
    }

    @Override protected void onDraw(Canvas c) {
      c.save();
      c.scale(getWidth() / 160f, getHeight() / 128f);
      c.drawColor(C_BG);
      statusStrip.draw(c);

      text(c, "蓝牙耳机模式", 8, 46, 18, C_PAGE_TITLE, 144);

      boolean failed = ptt != null && ptt.failed;
      boolean ready = ptt != null && ptt.ready;
      String statusText = ptt == null ? "正在启用蓝牙耳麦…" : ptt.message;
      boolean talking = ready && "正在传音".equals(statusText);
      boolean waitingHost = ready && "等待电脑收音".equals(statusText);

      int statusColor = (ready && !waitingHost) ? C_PTT : C_ACCENT;
      if (talking) {
        paint.setColor(C_PTT);
        c.drawRect(8, 56, 14, 62, paint);
        text(c, statusText, 18, 65, 14, statusColor, 134);
      } else {
        text(c, statusText, 8, 65, 14, statusColor, 144);
      }

      BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
      String btName = adapter == null ? null : adapter.getName();
      String deviceLine = (btName == null || btName.trim().isEmpty()) ? "蓝牙未命名" : ("设备 " + btName.trim());
      text(c, deviceLine, 8, 83, 13, C_INK, 144);

      String hintText;
      int hintColor;
      if (!notice.isEmpty()) {
        hintText = notice;
        hintColor = C_ACCENT;
      } else if (failed) {
        hintText = "按 MENU 重新启用";
        hintColor = C_MUTED;
      } else if (!ready) {
        hintText = "正在切换蓝牙音频角色";
        hintColor = C_MUTED;
      } else if (talking) {
        hintText = "松开 PTT 结束传音";
        hintColor = C_MUTED;
      } else if (waitingHost) {
        hintText = "请在电脑选择手台麦克风";
        hintColor = C_MUTED;
      } else {
        hintText = "按住 PTT 传音 · 松开静音";
        hintColor = C_MUTED;
      }
      text(c, hintText, 8, 99, 12, hintColor, 144);

      paint.setColor(C_WAIT_BG);
      c.drawRect(0, 104, 160, 128, paint);
      paint.setColor(C_WAIT_EDGE);
      c.drawRect(0, 104, 160, 105, paint);

      String leftHint = failed ? "MENU 重试" : (ready ? "MENU 配对" : "");
      if (!leftHint.isEmpty()) {
        text(c, leftHint, 8, 122, 14, C_INK, 72);
      }
      String rightHint = "EXIT 返回";
      text(c, rightHint, rightHintLeft(rightHint), 122, 14, C_INK, 80);

      c.restore();
    }

    @Override public boolean onTouchEvent(MotionEvent event) {
      if (event.getAction() == MotionEvent.ACTION_UP) {
        float x = event.getX() * 160f / getWidth();
        float y = event.getY() * 128f / getHeight();
        if (y >= 104) {
          if (x >= rightHintLeft("EXIT 返回")) onBackPressed();
          else activate();
        }
        performClick();
        return true;
      }
      return true;
    }

    @Override public boolean performClick() {
      super.performClick();
      return true;
    }
  }
}
