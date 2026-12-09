package com.neotalkie.device;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.os.SystemClock;
import android.util.Log;
import android.view.KeyEvent;

/** Shared Android KeyEvent helpers backed by {@link DeviceProfile} and {@link DeviceKeyMapper}. */
public final class DeviceKeys {
  private static final DeviceKeyMapper MAPPER = new DeviceKeyMapper(DeviceProfile.current());

  private DeviceKeys() {}

  public static DeviceProfile profile() {
    return MAPPER.profile();
  }

  public static LogicalAction resolve(KeyEvent event) {
    return MAPPER.resolve(
        event.getKeyCode(), event.getAction(), event.getDeviceId(), SystemClock.elapsedRealtime());
  }

  public static LogicalAction resolveNavBroadcast(String action) {
    return MAPPER.resolveNavBroadcast(action, SystemClock.elapsedRealtime());
  }

  /**
   * Consume {@link LogicalAction#HOME} on both DOWN and UP so ROM fallbacks never trigger.
   *
   * @param isHomeActivity true when called from {@code HomeActivity} (keep current selection).
   * @param allowNavigate false when the current screen is locked (e.g. active OTA install).
   */
  public static boolean handleHome(
      Activity activity,
      KeyEvent event,
      LogicalAction action,
      boolean isHomeActivity,
      boolean allowNavigate) {
    if (action != LogicalAction.HOME) return false;
    if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
      ScreenPower.touch(activity, false);
      if (!isHomeActivity && allowNavigate) {
        goHome(activity);
      }
    }
    return true;
  }

  public static void goHome(Activity activity) {
    Intent explicit =
        new Intent(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_HOME)
            .setComponent(new ComponentName(DeviceRoutes.LAUNCHER, "com.neotalkie.device.HomeActivity"))
            .addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    try {
      activity.startActivity(explicit);
      activity.finish();
      return;
    } catch (ActivityNotFoundException | SecurityException e) {
      Log.w("NeoTalkieKeys", "Explicit HomeActivity launch failed, falling back to CATEGORY_HOME", e);
    }
    Intent fallback =
        new Intent(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_HOME)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    try {
      activity.startActivity(fallback);
      activity.finish();
    } catch (ActivityNotFoundException | SecurityException e) {
      Log.w("NeoTalkieKeys", "CATEGORY_HOME launch failed", e);
    }
  }
}
