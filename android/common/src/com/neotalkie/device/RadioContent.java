package com.neotalkie.device;

import android.app.Activity;
import android.os.Build;
import android.view.View;
import android.widget.FrameLayout;

/** Fullscreen content compatibility for the B5 Android 8.1 vendor ROM. */
public final class RadioContent {
  private RadioContent() {}

  public static void set(Activity activity, View content) {
    if (Build.VERSION.SDK_INT == 27
        && DeviceProfile.current() == DeviceProfile.M1_81
        && activity.getWindow().getDecorView() instanceof FrameLayout) {
      // This ROM measures the standard fullscreen android.R.id.content frame at 0 x 0.
      // The decor itself still measures the complete display.
      FrameLayout decor = (FrameLayout) activity.getWindow().getDecorView();
      decor.addView(
          content,
          new FrameLayout.LayoutParams(
              FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
      return;
    }
    activity.setContentView(content);
  }
}
