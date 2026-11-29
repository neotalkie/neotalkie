package com.neotalkie.audiolink;

import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.content.*;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.StateListDrawable;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.IBinder;
import android.view.*;
import android.widget.*;
import com.neotalkie.device.VolumeStripOverlay;

public final class AudioLinkActivity extends Activity {
  private static final int DISCOVERABLE = 1;
  private Button action;
  private TextView title, status;
  private PttService ptt;
  private VolumeStripOverlay volume;
  private boolean bound, resumed;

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
    LinearLayout box = new LinearLayout(this);
    box.setOrientation(LinearLayout.VERTICAL);
    title = label(box);
    status = label(box);
    action = new Button(this);
    action.setSingleLine();
    action.setFocusableInTouchMode(true);
    action.setTextColor(Color.WHITE);
    StateListDrawable background = new StateListDrawable();
    background.addState(new int[]{android.R.attr.state_focused}, new ColorDrawable(0xfff04e1a));
    background.addState(new int[]{}, new ColorDrawable(0xff2a2a2a));
    action.setBackground(background);
    action.setOnClickListener(v -> activate());
    box.addView(action, new LinearLayout.LayoutParams(-1, -2));
    ScrollView scroll = new ScrollView(this);
    scroll.addView(box);
    FrameLayout screen = new FrameLayout(this);
    screen.addView(scroll);
    volume = new VolumeStripOverlay(this);
    screen.addView(volume);
    setContentView(screen);
    action.requestFocus();
    render();
  }

  private TextView label(LinearLayout box) {
    TextView view = new TextView(this);
    view.setGravity(Gravity.CENTER);
    box.addView(view);
    return view;
  }

  private void render() {
    BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
    String name = adapter == null ? null : adapter.getName();
    title.setText(name == null ? "音频互联" : name);
    status.setText(ptt == null ? "正在启用音频互联…" : ptt.message);
    action.setText(ptt != null && ptt.failed ? "重新启用" : "蓝牙配对");
  }

  private void activate() {
    if (ptt == null) return;
    if (ptt.failed) {
      ptt.retryOpen();
    } else if (ptt.ready) {
      BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
      if (adapter == null || !adapter.isEnabled()) {
        Toast.makeText(this, "蓝牙尚未开启", Toast.LENGTH_SHORT).show();
        return;
      }
      if (adapter.getScanMode() == BluetoothAdapter.SCAN_MODE_CONNECTABLE_DISCOVERABLE) {
        Toast.makeText(this, "手台已可被发现", Toast.LENGTH_SHORT).show();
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
        Toast.makeText(this, "系统未提供蓝牙配对入口", Toast.LENGTH_SHORT).show();
      }
    }
  }

  @Override protected void onActivityResult(int request, int result, Intent data) {
    super.onActivityResult(request, result, data);
    if (request == DISCOVERABLE && result > 0)
      showDiscoverable(result);
  }

  private void showDiscoverable(int seconds) {
    Toast.makeText(this, "手台可被发现 " + seconds + " 秒", Toast.LENGTH_SHORT).show();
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
    boolean up = key == KeyEvent.KEYCODE_F7 || key == KeyEvent.KEYCODE_DPAD_UP;
    boolean down = key == KeyEvent.KEYCODE_F8 || key == KeyEvent.KEYCODE_DPAD_DOWN;
    boolean ok = key == KeyEvent.KEYCODE_MENU || key == KeyEvent.KEYCODE_ENTER
        || key == KeyEvent.KEYCODE_DPAD_CENTER;
    if (up || down || ok) {
      if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
        if (ok) activate();
        else action.requestFocus();
      }
      return true;
    }
    if (key == KeyEvent.KEYCODE_DPAD_LEFT || key == KeyEvent.KEYCODE_DPAD_RIGHT) return true;
    return super.dispatchKeyEvent(event);
  }

  @Override protected void onStart() {
    super.onStart();
    bound = bindService(new Intent(this, PttService.class), connection, BIND_AUTO_CREATE);
  }

  @Override protected void onResume() {
    super.onResume();
    resumed = true;
    IntentFilter filter = new IntentFilter("com.zello.ptt.down");
    filter.addAction("com.zello.ptt.up");
    registerReceiver(physical, filter);
  }

  @Override public void onWindowFocusChanged(boolean focus) {
    super.onWindowFocusChanged(focus);
    if (!focus && ptt != null) ptt.release();
  }

  @Override protected void onPause() {
    resumed = false;
    volume.hide();
    unregisterReceiver(physical);
    if (ptt != null) ptt.release();
    super.onPause();
  }

  @Override protected void onStop() {
    if (ptt != null) ptt.changed = null;
    if (bound) unbindService(connection);
    bound = false;
    ptt = null;
    if (!isChangingConfigurations()) {
      action.requestFocus();
    }
    super.onStop();
  }
}
