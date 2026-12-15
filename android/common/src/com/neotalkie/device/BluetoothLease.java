package com.neotalkie.device;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.RemoteException;

/** One binding and one reply Binder per attempt. All callbacks run on the main thread. */
public final class BluetoothLease implements ServiceConnection {
  static final int REQUEST = 1, RELEASE = 2, GRANTED = 3, LOST = 4;
  public interface Listener {
    void granted();
    void lost(String reason);
  }

  private final Context context;
  private final Listener listener;
  private final boolean speaker;
  private final String name;
  private final long requestedAt;
  private final Handler main = new Handler(Looper.getMainLooper());
  private final Messenger reply = new Messenger(new Handler(Looper.getMainLooper(), this::receive));
  private Messenger service;
  private boolean bound, closed, granted;

  public BluetoothLease(Context context, boolean speaker, String name, long requestedAt, Listener listener) {
    this.context = context;
    this.speaker = speaker;
    this.name = name;
    this.requestedAt = requestedAt;
    this.listener = listener;
  }

  public void open() {
    Intent intent = new Intent().setClassName("com.neotalkie.launcher",
        "com.neotalkie.device.BluetoothControlService");
    try {
      bound = context.bindService(intent, this, Context.BIND_AUTO_CREATE);
    } catch (SecurityException ignored) {}
    if (!bound) {
      fail("请先更新手台桌面");
      return;
    }
    main.postDelayed(() -> fail("蓝牙切换超时，请重试"), 45000);
  }

  public void onServiceConnected(ComponentName component, IBinder binder) {
    if (closed || service != null) return;
    service = new Messenger(binder);
    Message m = Message.obtain(null, REQUEST);
    m.replyTo = reply;
    m.getData().putBoolean("speaker", speaker);
    m.getData().putString("name", name);
    m.getData().putLong("time", requestedAt);
    try { service.send(m); }
    catch (RemoteException e) { fail("蓝牙服务中断"); }
  }

  public void onServiceDisconnected(ComponentName component) { fail("蓝牙服务中断"); }
  public void onBindingDied(ComponentName component) { fail("蓝牙服务已更新"); }

  private boolean receive(Message m) {
    if (closed) return true;
    if (m.what == LOST) fail(m.getData().getString("reason", "蓝牙已切换模式"));
    else if (m.what == GRANTED && !granted) {
      granted = true;
      main.removeCallbacksAndMessages(null);
      listener.granted();
    }
    return true;
  }

  private void fail(String reason) {
    if (closed) return;
    try { listener.lost(reason); }
    finally { close(); }
  }

  /** Call only after stopping GATT/advertising or releasing the profile proxy. */
  public void close() {
    if (closed) return;
    closed = true;
    main.removeCallbacksAndMessages(null);
    if (service != null) {
      Message m = Message.obtain(null, RELEASE);
      m.replyTo = reply;
      try { service.send(m); } catch (RemoteException ignored) {}
    }
    if (bound) context.unbindService(this);
  }
}
