package com.neotalkie.device;

import android.app.Activity;
import android.content.*;
import android.view.KeyEvent;
import android.util.Log;
import java.lang.ref.WeakReference;

/** One ROM receiver; retain the last NeoTalkie page only when paused by display sleep. */
final class PttNavigation {
  interface TalkPage { void press(); void release(); }
  static final PttLease lease = new PttLease();
  private static String remoteToken = "";
  private static final android.net.Uri LEASE_URI = android.net.Uri.parse("content://com.neotalkie.launcher.ptt");
  private static final String VOLUME_CHANGED = "android.media.VOLUME_CHANGED_ACTION";
  private static final String EXTRA_STREAM = "android.media.EXTRA_VOLUME_STREAM_TYPE";
  private static final String EXTRA_VOLUME = "android.media.EXTRA_VOLUME_STREAM_VALUE";
  private static final String EXTRA_PREV_VOLUME = "android.media.EXTRA_PREV_VOLUME_STREAM_VALUE";
  private static final int STREAM_BLUETOOTH_SCO = 6;
  private static final PttHandoff handoff = new PttHandoff();
  private static final android.os.Handler mainHandler =
      new android.os.Handler(android.os.Looper.getMainLooper());
  private static WeakReference<Activity> foreground = new WeakReference<Activity>(null);
  private static WeakReference<Activity> sleeping = new WeakReference<Activity>(null);
  private static final Runnable clearSleeping =
      new Runnable() {
        public void run() {
          synchronized (PttNavigation.class) {
            sleeping.clear();
          }
        }
      };
  private static int pendingVolumeStream = -1;
  private static long pendingVolumeAt;
  private static boolean registered;
  static synchronized void finishLease(String token) {
    if (lease.release(token)) handoff.up();
  }
  static synchronized void resume(Activity activity) {
    if (!registered) {
      final DeviceProfile profile = DeviceKeys.profile();
      IntentFilter filter = new IntentFilter();
      for (String pttAction : profile.pttDownActions()) filter.addAction(pttAction);
      for (String pttAction : profile.pttUpActions()) filter.addAction(pttAction);
      for (String navAction : profile.navUpBroadcastActions()) filter.addAction(navAction);
      for (String navAction : profile.navDownBroadcastActions()) filter.addAction(navAction);
      filter.addAction(Intent.ACTION_SCREEN_ON);
      filter.addAction(VOLUME_CHANGED);
      activity.getApplicationContext().registerReceiver(new BroadcastReceiver() {
        public void onReceive(Context context, Intent intent) {
          String action = intent.getAction();
          if (Intent.ACTION_SCREEN_ON.equals(action)) {
            // Hardware can wake the panel before delivering its PTT broadcast. Keep a short
            // handoff window, but do not retain a sleeping owner after another app takes over.
            mainHandler.removeCallbacks(clearSleeping);
            mainHandler.postDelayed(clearSleeping, 2000);
            return;
          }
          if (VOLUME_CHANGED.equals(action)) {
            onVolumeChanged(intent);
            return;
          }
          Activity current = foreground.get();
          if (profile.isPttUpAction(action)) {
            up(current);
            return;
          }
          if (profile.isPttDownAction(action)) {
            if (current == null) current = sleeping.get();
            if (current != null && !current.isFinishing()) down(current);
            return;
          }
          LogicalAction nav = DeviceKeys.resolveNavBroadcast(action);
          if ((nav == LogicalAction.NAV_UP || nav == LogicalAction.NAV_DOWN)
              && current != null
              && !current.isFinishing()) {
            int keyCode =
                nav == LogicalAction.NAV_UP
                    ? KeyEvent.KEYCODE_DPAD_UP
                    : KeyEvent.KEYCODE_DPAD_DOWN;
            ScreenPower.touch(current, false);
            current.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, keyCode));
            current.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, keyCode));
          }
        }
      }, filter);
      registered = true;
    }
    foreground = new WeakReference<Activity>(activity);
    mainHandler.removeCallbacks(clearSleeping);
    sleeping.clear();
    ScreenPower.configure(activity);
    if (pendingVolumeStream >= 0
        && android.os.SystemClock.elapsedRealtime() - pendingVolumeAt < 2000) {
      VolumeStrip.showFor(activity, pendingVolumeStream);
    }
    pendingVolumeStream = -1;
    if (activity instanceof TalkPage) {
      String token = activity.getIntent().getStringExtra("pttToken");
      activity.getIntent().removeExtra("pttToken");
      if (token != null) {
        try {
          android.os.Bundle state = activity.getContentResolver().call(LEASE_URI, "held", token, null);
          if (state != null && state.getBoolean("held") && handoff.down(true)) {
            remoteToken = token;
            ((TalkPage)activity).press();
          }
        } catch (RuntimeException e) { Log.w("NeoTalkiePower", "PTT handoff unavailable"); }
      } else if (handoff.resumeTalk()) ((TalkPage)activity).press();
    }
  }
  static synchronized void pause(Activity activity) {
    if (foreground.get() == activity) {
      mainHandler.removeCallbacks(clearSleeping);
      if (!ScreenPower.interactive(activity)) sleeping = new WeakReference<Activity>(activity);
      else sleeping.clear();
      foreground.clear();
      handoff.pause();
    }
  }
  static synchronized boolean key(Activity activity, KeyEvent event) {
    if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0)
      ScreenPower.touch(activity, false);
    int keyCode = event.getKeyCode();
    LogicalAction action = DeviceKeys.profile().mapKey(keyCode);
    if (keyCode == DeviceProfile.KEYCODE_CHAT && action == LogicalAction.SWALLOW) return true;
    if (action != LogicalAction.PTT) return false;
    if (event.getAction() == KeyEvent.ACTION_UP) up(foreground.get());
    else if (event.getRepeatCount() == 0) down(activity);
    return true;
  }
  private static synchronized void onVolumeChanged(Intent intent) {
    int stream = intent.getIntExtra(EXTRA_STREAM, -1);
    if (stream != android.media.AudioManager.STREAM_MUSIC && stream != STREAM_BLUETOOTH_SCO) return;
    int value = intent.getIntExtra(EXTRA_VOLUME, -1);
    int prev = intent.getIntExtra(EXTRA_PREV_VOLUME, -1);
    if (value < 0 || prev < 0 || value == prev) return;
    Activity active = foreground.get();
    Activity target = active != null ? active : sleeping.get();
    if (target == null || target.isFinishing()) return;
    ScreenPower.touch(target, true);
    if (active != null) {
      VolumeStrip.showFor(active, stream);
    } else {
      pendingVolumeStream = stream;
      pendingVolumeAt = android.os.SystemClock.elapsedRealtime();
    }
  }
  private static synchronized void down(Activity activity) {
    boolean ready = activity instanceof TalkPage && foreground.get() == activity;
    if (!handoff.down(ready)) return;
    Log.i("NeoTalkiePower", "PTT down interactive=" + ScreenPower.interactive(activity)
        + " direct=" + ready);
    ScreenPower.touch(activity, true);
    if (ready) ((TalkPage)activity).press();
    else if (activity instanceof TalkPage) {
      // TalkPage is already the top activity waking from display sleep; waking the display
      // resumes it directly without a redundant onPause/onNewIntent/onResume cycle.
      return;
    } else {
      Intent target = DeviceRoutes.intent(DeviceRoutes.TALK, "MainActivity")
          .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
      if (DeviceRoutes.LAUNCHER.equals(activity.getPackageName())) {
        DeviceRoutes.beforeLaunch(activity, DeviceRoutes.TALK);
        String token = java.util.UUID.randomUUID().toString();
        lease.begin(token, android.os.SystemClock.elapsedRealtime());
        target.putExtra("pttToken", token);
      }
      try { activity.startActivity(target); }
      catch (ActivityNotFoundException | SecurityException e) {
        handoff.up(); lease.release();
        android.widget.Toast.makeText(activity, UiContract.T_TEXT_038, android.widget.Toast.LENGTH_SHORT).show();
      }
    }
  }
  private static synchronized void up(Activity activity) {
    handoff.up();
    lease.release();
    if (activity != null && !remoteToken.isEmpty()) {
      try { activity.getContentResolver().call(LEASE_URI, "release", remoteToken, null); }
      catch (RuntimeException ignored) {}
      remoteToken = "";
    }
    if (activity != null) ScreenPower.touch(activity, false);
    if (activity instanceof TalkPage) ((TalkPage)activity).release();
  }
}
