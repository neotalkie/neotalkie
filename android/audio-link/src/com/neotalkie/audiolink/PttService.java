package com.neotalkie.audiolink;

import android.app.*;
import android.content.*;
import android.media.AudioManager;
import android.os.*;
import android.util.Log;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Foreground service that manages the A2DP Sink speaker role lifecycle without any microphone/HFP. */
public final class PttService extends Service {
  final class LocalBinder extends Binder { PttService service() { return PttService.this; } }
  private static final ExecutorService ROLE_WORKER = Executors.newSingleThreadExecutor();
  private final Handler main = new Handler(Looper.getMainLooper());
  private final LocalBinder binder = new LocalBinder();
  private AudioRoleSwitch roles;
  private boolean visible, closing, destroyed;
  boolean ready, failed;
  private final Runnable retryClose = this::closeLink;
  Runnable changed;
  String message = "正在启用蓝牙音箱…";

  @Override public void onCreate() {
    super.onCreate();
    roles = new AudioRoleSwitch(ROLE_WORKER, main::post, open -> MxB5AudioRole.apply(this, open));
    startForeground(1, new Notification.Builder(this)
        .setSmallIcon(android.R.drawable.stat_sys_speakerphone)
        .setContentTitle(getApplicationInfo().loadLabel(getPackageManager()))
        .setContentText("连接手机或电脑即可播放音乐")
        .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, AudioLinkActivity.class), 0))
        .build());
  }

  private void openLink() {
    visible = true;
    closing = false;
    main.removeCallbacks(retryClose);
    startService(new Intent(this, PttService.class));
    retryOpen();
  }

  void retryOpen() {
    if (!visible || ready) return;
    failed = false;
    status("正在启用蓝牙音箱…");
    roles.request(true, error -> {
      if (destroyed) return;
      failed = error != null;
      ready = !failed;
      status(ready ? "已就绪 · 可播放音乐" : error);
    });
  }

  private void closeLink() {
    visible = false;
    closing = true;
    ready = false;
    failed = false;
    main.removeCallbacks(retryClose);
    roles.request(false, error -> {
      if (destroyed) return;
      if (error == null) {
        stopSelf();
      } else {
        Log.w("NeoBtSpeaker", "Restoring Bluetooth role: " + error);
        main.postDelayed(retryClose, 3000);
      }
    });
  }

  void status(String text) {
    message = text;
    notifyUi();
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
    main.removeCallbacksAndMessages(null);
    super.onDestroy();
  }
}
