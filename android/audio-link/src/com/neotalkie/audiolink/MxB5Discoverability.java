package com.neotalkie.audiolink;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.content.Context;
import android.content.pm.PackageManager;
import android.util.Log;
import com.neotalkie.device.DeviceKeys;
import java.lang.reflect.Method;

/** System discoverability API absent from the public Android SDK (used on M1 priv-app). */
final class MxB5Discoverability {
  static final int SECONDS = 120;

  static boolean request(Context context, BluetoothAdapter adapter) {
    if (!DeviceKeys.profile().btSpeakerSupported()
        || context.checkCallingOrSelfPermission(Manifest.permission.WRITE_SECURE_SETTINGS)
            != PackageManager.PERMISSION_GRANTED) return false;
    try {
      Method setScanMode = BluetoothAdapter.class.getMethod("setScanMode", int.class, int.class);
      return Boolean.TRUE.equals(setScanMode.invoke(adapter,
          BluetoothAdapter.SCAN_MODE_CONNECTABLE_DISCOVERABLE, SECONDS));
    } catch (ReflectiveOperationException | SecurityException e) {
      Log.w("AudioLink", "System discoverability request unavailable", e);
      return false;
    }
  }

  private MxB5Discoverability() {}
}
