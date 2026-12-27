package com.neotalkie.device;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.*;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.widget.Toast;

/** Explicit, version-independent destinations between the two installed apps. */
final class DeviceRoutes {
  static final String TALK = "com.neotalkie.talk", LAUNCHER = "com.neotalkie.launcher";
  private static final Handler MAIN = new Handler(Looper.getMainLooper());
  private static String lastExternalApp;
  private static Runnable pendingKill;

  static Intent intent(String app, String screen) {
    return new Intent().setComponent(new ComponentName(app, "com.neotalkie.device." + screen));
  }
  static void open(Activity activity, String app, String screen, String page) {
    try {
      Intent target = intent(app, screen);
      if (page != null && !page.isEmpty()) target.putExtra("page", page);
      activity.startActivity(target);
    } catch (ActivityNotFoundException | SecurityException e) {
      Toast.makeText(activity, UiContract.T_TEXT_038, Toast.LENGTH_SHORT).show();
    }
  }

  static void beforeLaunch(Context context, String targetPackage) {
    if (!LAUNCHER.equals(context.getPackageName())) return;
    if (targetPackage == null || targetPackage.isEmpty() || LAUNCHER.equals(targetPackage)) return;
    final String previous = lastExternalApp;
    lastExternalApp = targetPackage;
    if (pendingKill != null) {
      MAIN.removeCallbacks(pendingKill);
      pendingKill = null;
    }
    if (previous == null || previous.equals(targetPackage)) return;
    killApp(context, previous);
    // Apps finishing teardown (e.g. Audio Link restoring Bluetooth roles) drop to background after stopSelf().
    final Context appContext = context.getApplicationContext();
    pendingKill = new Runnable() {
      public void run() {
        if (!previous.equals(lastExternalApp)) killApp(appContext, previous);
        pendingKill = null;
      }
    };
    MAIN.postDelayed(pendingKill, 4000);
  }

  private static void killApp(Context context, String pkg) {
    try {
      ActivityManager am = (ActivityManager) context.getSystemService(Context.ACTIVITY_SERVICE);
      if (am != null) am.killBackgroundProcesses(pkg);
    } catch (SecurityException e) {
      Log.w("NeoTalkieLauncher", "Unable to kill background app: " + pkg, e);
    }
  }
}
