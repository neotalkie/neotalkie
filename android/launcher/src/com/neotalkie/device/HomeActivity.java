package com.neotalkie.device;

import android.app.Activity;
import android.content.*;
import android.content.pm.*;
import android.graphics.*;
import android.graphics.drawable.Drawable;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.widget.Toast;
import java.util.*;
import java.io.File;

/** Optional small-screen home: the vendor home crashes when Zello is absent. */
public final class HomeActivity extends Activity {
  private final ArrayList<Entry> entries = new ArrayList<>();
  private int selected;
  private HomePanel panel;
  private StatusStrip statusStrip;
  private VolumeStrip volumeStrip;

  private static final class Entry {
    final String label;
    final String description;
    final String iconKind;
    final Intent intent;
    final Drawable icon;

    Entry(String label, String description, String iconKind, Intent intent, Drawable icon) {
      this.label = label;
      this.description = description;
      this.iconKind = iconKind;
      this.intent = intent;
      this.icon = icon;
    }
  }

  public void onCreate(Bundle saved) {
    super.onCreate(saved);
    BluetoothControlService.recover(this);
    configureDeveloperPowerDefaults();
    configureCallPowerDefault();
    getWindow()
        .setFlags(
            WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);
    panel = new HomePanel();
    statusStrip = new StatusStrip(this, panel, StatusStrip.Mode.COMPACT);
    volumeStrip = new VolumeStrip(this, panel);
    setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);
    RadioContent.set(this, panel);
  }

  private void configureDeveloperPowerDefaults() {
    if (!new File("/system/etc/neotalkie-developer.conf").isFile()) return;
    SharedPreferences defaults = getSharedPreferences("firmware_defaults", MODE_PRIVATE);
    int plugged = BatteryManager.BATTERY_PLUGGED_AC | BatteryManager.BATTERY_PLUGGED_USB;
    applyGlobalIntDefault(
        defaults, "stay_on_while_plugged_in", Settings.Global.STAY_ON_WHILE_PLUGGED_IN, plugged);
    applyGlobalIntDefault(
        defaults, "development_settings_enabled", Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 1);
  }

  private void applyGlobalIntDefault(
      SharedPreferences defaults, String prefKey, String settingKey, int value) {
    if (defaults.getBoolean(prefKey, false)) return;
    try {
      if (Settings.Global.putInt(getContentResolver(), settingKey, value)) {
        defaults.edit().putBoolean(prefKey, true).apply();
      }
    } catch (SecurityException e) {
      android.util.Log.w("NeoTalkiePower", prefKey + " default requires WRITE_SECURE_SETTINGS");
    }
  }

  private void configureCallPowerDefault() {
    if (DeviceProfile.current() != DeviceProfile.M1_81) return;
    SharedPreferences defaults = getSharedPreferences("firmware_defaults", MODE_PRIVATE);
    if (defaults.getBoolean("incall_power_ends_call", false)) return;
    try {
      // INCALL_POWER_BUTTON_BEHAVIOR_HANGUP (2): red power key keeps normal power behavior and ends active calls.
      if (Settings.Secure.putInt(getContentResolver(), "incall_power_button_behavior", 2)) {
        defaults.edit().putBoolean("incall_power_ends_call", true).apply();
      }
    } catch (SecurityException e) {
      android.util.Log.w("NeoTalkiePower", "Call power default requires WRITE_SECURE_SETTINGS");
    }
  }

  protected void onResume() {
    super.onResume();
    PttNavigation.resume(this);
    statusStrip.start();
    PackageManager pm = getPackageManager();
    entries.clear();
    add(
        UiContract.T_BLE_ENTRY,
        UiContract.T_HOME_DESC_BLE,
        "ble",
        new Intent(this, BleSetupActivity.class));
    add(
        UiContract.T_TEXT_005,
        UiContract.T_HOME_DESC_TALK,
        "talk",
        DeviceRoutes.intent(DeviceRoutes.TALK, "MainActivity"));
    Set<String> hidden =
        new HashSet<>(
            Arrays.asList(
                getPackageName(),
                DeviceRoutes.TALK,
                "com.android.settings",
                "com.youdo.simple.launcher",
                "com.youdo.launcher_177",
                "com.innopath.activecare",
                "com.qualcomm.qct.dlt",
                "com.android.dialer",
                "com.android.contacts",
                "com.example.fly.testmode510",
                "com.smartship.inputmethod",
                "com.iflytek.speechcloud",
                "com.verizon.dmclientupdate",
                "com.android.music",
                "com.quectel.otatest",
                "com.youdo.inputmethod",
                "com.youdotech.ble",
                "com.neotalkie.hfpmic",
                "com.android.mms"));
    List<ResolveInfo> apps =
        pm.queryIntentActivities(
            new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0);
    Collections.sort(apps, new ResolveInfo.DisplayNameComparator(pm));
    Entry audioEntry = null;
    Entry lanEntry = null;
    ArrayList<Entry> otherEntries = new ArrayList<>();
    for (ResolveInfo app : apps) {
      String pkg = app.activityInfo.packageName;
      if (!hidden.add(pkg)) continue;
      boolean audioLink = "com.neotalkie.btspeaker".equals(pkg);
      boolean lanLink = "com.neotalkie.lanlink".equals(pkg);
      Entry entry =
          new Entry(
              app.loadLabel(pm).toString(),
              audioLink
                  ? UiContract.T_HOME_DESC_AUDIO
                  : (lanLink ? UiContract.T_HOME_DESC_LAN : UiContract.T_HOME_DESC_APP),
              audioLink ? "audio" : (lanLink ? "lan" : "app"),
              new Intent(Intent.ACTION_MAIN)
                  .addCategory(Intent.CATEGORY_LAUNCHER)
                  .setComponent(new ComponentName(pkg, app.activityInfo.name)),
              app.loadIcon(pm));
      if (audioLink) audioEntry = entry;
      else if (lanLink) lanEntry = entry;
      else otherEntries.add(entry);
    }
    if (audioEntry != null) entries.add(audioEntry);
    if (lanEntry != null) entries.add(lanEntry);
    add(
        UiContract.T_DEVICE_SETTINGS,
        UiContract.T_HOME_DESC_DEVICE,
        "device",
        new Intent(this, StatusActivity.class));
    entries.addAll(otherEntries);
    add(
        UiContract.T_TEXT_102,
        UiContract.T_HOME_DESC_ANDROID,
        "android",
        new Intent(Settings.ACTION_SETTINGS));
    selected = Math.min(selected, entries.size() - 1);
    panel.invalidate();
  }

  protected void onPause() {
    PttNavigation.pause(this);
    statusStrip.stop();
    volumeStrip.hide();
    super.onPause();
  }

  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    selected = 0;
    panel.invalidate();
  }

  private void add(String label, String description, String iconKind, Intent intent) {
    ResolveInfo r = getPackageManager().resolveActivity(intent, 0);
    if (r != null)
      entries.add(new Entry(label, description, iconKind, intent, r.loadIcon(getPackageManager())));
  }

  private void open(int index) {
    if (index < 0 || index >= entries.size()) return;
    try {
      Intent target = new Intent(entries.get(index).intent);
      String targetPkg = target.getComponent() != null ? target.getComponent().getPackageName() : null;
      if (targetPkg == null) {
        ResolveInfo r = getPackageManager().resolveActivity(target, 0);
        if (r != null && r.activityInfo != null) targetPkg = r.activityInfo.packageName;
      }
      DeviceRoutes.beforeLaunch(this, targetPkg);
      // Internal pages belong above HOME; resetting this task would reopen its root.
      if (target.getComponent() == null || !getPackageName().equals(target.getComponent().getPackageName()))
        target.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
      startActivity(target);
    } catch (ActivityNotFoundException | SecurityException e) {
      Toast.makeText(this, UiContract.T_TEXT_038, Toast.LENGTH_SHORT).show();
    }
  }

  public boolean dispatchKeyEvent(KeyEvent e) {
    if (PttNavigation.key(this, e)) return true;
    if (volumeStrip.handleKey(e, false)) return true;
    LogicalAction action = DeviceKeys.resolve(e);
    if (DeviceKeys.handleHome(this, e, action, true, false)) return true;
    if (action == LogicalAction.SWALLOW) return true;
    boolean down = e.getAction() == KeyEvent.ACTION_DOWN;
    if (action == LogicalAction.ENTER) {
      if (!down) open(selected);
      return true;
    }
    int direction = 0;
    if (action == LogicalAction.NAV_LEFT || action == LogicalAction.NAV_UP) direction = -1;
    if (action == LogicalAction.NAV_RIGHT || action == LogicalAction.NAV_DOWN) direction = 1;
    if (direction != 0) {
      if (down && e.getRepeatCount() == 0 && !entries.isEmpty()) {
        selected = (selected + direction + entries.size()) % entries.size();
        panel.invalidate();
      }
      return true;
    }
    if (action == LogicalAction.ESCAPE) return true;
    return super.dispatchKeyEvent(e);
  }

  final class HomePanel extends View {
    final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    final Paint pixelPaint = new Paint();
    String counterText = "";
    Bitmap counterBitmap;
    float downY;

    HomePanel() {
      super(HomeActivity.this);
      setFocusable(true);
    }

    void rect(Canvas c, int x, int y, int w, int h, int color) {
      pixelPaint.setColor(color);
      c.drawRect(x, y, x + w, y + h, pixelPaint);
    }

    void text(Canvas c, String s, float x, float y, int size, int color, int width) {
      paint.setTextSize(size);
      paint.setColor(color);
      if (paint.measureText(s) > width) {
        int end = paint.breakText(s, true, width - paint.measureText("…"), null);
        s = s.substring(0, end) + "…";
      }
      c.drawText(s, x, y, paint);
    }

    void drawRoundedBox(Canvas c, int x, int y, int w, int h, int fill, int border) {
      if (border != 0) {
        rect(c, x + 2, y, w - 4, h, border);
        rect(c, x, y + 2, w, h - 4, border);
        rect(c, x + 1, y + 1, w - 2, h - 2, border);
      }
      rect(c, x + 2, y + 1, w - 4, h - 2, fill);
      rect(c, x + 1, y + 2, w - 2, h - 4, fill);
    }

    void drawPixelCircle(Canvas c, int cx, int cy, int r, int color) {
      pixelPaint.setColor(color);
      float limit = r * r + r * 0.35f;
      for (int dy = -r; dy <= r; dy++) {
        float rem = limit - dy * dy;
        if (rem < 0f) continue;
        int half = Math.min(r, (int) Math.floor(Math.sqrt(rem)));
        while (half > 0 && half * half + dy * dy > limit) half--;
        c.drawRect(cx - half, cy + dy, cx + half + 1, cy + dy + 1, pixelPaint);
      }
    }

    void drawHomeIcon(Canvas c, Entry entry, int x, int y) {
      String kind = entry.iconKind;
      if ("talk".equals(kind)) {
        // Transparent 9x10 pixel echo arcs (4px/cell, 36x40 inside 44x44 tile)
        rect(c, x + 3, y + 14, 4, 4, UiContract.C_SELECTION);
        rect(c, x + 7, y + 18, 4, 8, UiContract.C_SELECTION);
        rect(c, x + 3, y + 26, 4, 4, UiContract.C_SELECTION);
        rect(c, x + 15, y + 6, 4, 4, 0xffff7a45);
        rect(c, x + 19, y + 10, 4, 24, 0xffff7a45);
        rect(c, x + 15, y + 34, 4, 4, 0xffff7a45);
        rect(c, x + 27, y + 2, 4, 4, UiContract.C_PTT);
        rect(c, x + 31, y + 6, 4, 8, UiContract.C_PTT);
        rect(c, x + 35, y + 14, 4, 16, UiContract.C_PTT);
        rect(c, x + 31, y + 30, 4, 8, UiContract.C_PTT);
        rect(c, x + 27, y + 38, 4, 4, UiContract.C_PTT);
      } else if ("device".equals(kind)) {
        rect(c, x + 13, y + 1, 4, 10, 0xff475569);
        rect(c, x + 14, y + 1, 2, 10, 0xff64748b);
        rect(c, x + 12, y + 9, 6, 3, 0xff334155);
        rect(c, x + 26, y + 6, 6, 5, 0xfff59e0b);
        rect(c, x + 27, y + 6, 2, 5, 0xfffbbf24);
        drawRoundedBox(c, x + 10, y + 11, 24, 31, 0xff334155, 0xff64748b);
        rect(c, x + 8, y + 16, 2, 10, 0xfff59e0b);
        rect(c, x + 13, y + 15, 18, 11, 0xff0f172a);
        rect(c, x + 14, y + 16, 16, 9, 0xff38bdf8);
        rect(c, x + 16, y + 18, 6, 2, 0xff0f172a);
        rect(c, x + 16, y + 21, 10, 2, 0xff0f172a);
        for (int i = 0; i < 3; i++) rect(c, x + 14, y + 29 + i * 3, 16, 1, 0xff94a3b8);
        rect(c, x + 28, y + 38, 2, 2, 0xfffbbf24);
      } else if ("android".equals(kind)) {
        if (entry.icon != null) {
          entry.icon.setBounds(x + 2, y + 2, x + 42, y + 42);
          entry.icon.draw(c);
          return;
        }
        int cx = x + 22;
        int cy = y + 22;
        rect(c, cx - 4, cy - 19, 8, 6, 0xff90a4ae);
        rect(c, cx - 4, cy + 13, 8, 6, 0xff607d8b);
        rect(c, cx - 19, cy - 4, 6, 8, 0xff78909c);
        rect(c, cx + 13, cy - 4, 6, 8, 0xff78909c);
        rect(c, cx - 14, cy - 14, 6, 6, 0xff90a4ae);
        rect(c, cx + 8, cy - 14, 6, 6, 0xff90a4ae);
        rect(c, cx - 14, cy + 8, 6, 6, 0xff607d8b);
        rect(c, cx + 8, cy + 8, 6, 6, 0xff607d8b);
        drawPixelCircle(c, cx, cy, 14, 0xff78909c);
        drawPixelCircle(c, cx, cy - 1, 12, 0xff90a4ae);
        drawPixelCircle(c, cx, cy, 11, 0xff607d8b);
        drawPixelCircle(c, cx, cy, 8, 0xffcfd8dc);
        drawPixelCircle(c, cx, cy, 5, UiContract.C_BG);
      } else if ("ble".equals(kind)) {
        drawRoundedBox(c, x + 6, y + 5, 22, 35, 0xfff8fafc, 0xffcbd5e1);
        rect(c, x + 8, y + 9, 18, 25, 0xff0f172a);
        rect(c, x + 14, y + 7, 6, 1, 0xff94a3b8);
        rect(c, x + 10, y + 13, 14, 8, 0xff07c160);
        rect(c, x + 12, y + 16, 10, 2, UiContract.C_WHITE);
        rect(c, x + 10, y + 24, 10, 2, 0xff38bdf8);
        rect(c, x + 10, y + 28, 14, 2, 0xff475569);
        rect(c, x + 14, y + 36, 6, 2, 0xff94a3b8);
        drawPixelCircle(c, x + 31, y + 13, 9, 0xff2563eb);
        rect(c, x + 30, y + 7, 2, 12, UiContract.C_WHITE);
        rect(c, x + 32, y + 8, 2, 2, UiContract.C_WHITE);
        rect(c, x + 34, y + 10, 1, 2, UiContract.C_WHITE);
        rect(c, x + 32, y + 12, 2, 2, UiContract.C_WHITE);
        rect(c, x + 34, y + 14, 1, 2, UiContract.C_WHITE);
        rect(c, x + 32, y + 16, 2, 2, UiContract.C_WHITE);
        rect(c, x + 28, y + 10, 2, 1, UiContract.C_WHITE);
        rect(c, x + 28, y + 15, 2, 1, UiContract.C_WHITE);
      } else if ("audio".equals(kind)) {
        // Bluetooth Speaker: vivid indigo hi-fi speaker cabinet + cyan woofer + acoustic waves
        drawRoundedBox(c, x + 4, y + 4, 26, 36, 0xff4f46e5, 0xff818cf8);
        rect(c, x + 7, y + 7, 20, 30, 0xff1e1b4b);
        drawPixelCircle(c, x + 17, y + 13, 4, 0xff818cf8);
        drawPixelCircle(c, x + 17, y + 13, 2, 0xff0f172a);
        rect(c, x + 16, y + 12, 2, 2, 0xfff8fafc);
        drawPixelCircle(c, x + 17, y + 27, 8, 0xff38bdf8);
        drawPixelCircle(c, x + 17, y + 27, 6, 0xff0f172a);
        drawPixelCircle(c, x + 17, y + 27, 3, 0xfff8fafc);
        rect(c, x + 16, y + 26, 2, 2, 0xffbae6fd);
        rect(c, x + 33, y + 15, 2, 2, 0xff38bdf8);
        rect(c, x + 35, y + 17, 2, 10, 0xff38bdf8);
        rect(c, x + 33, y + 27, 2, 2, 0xff38bdf8);
        rect(c, x + 37, y + 11, 2, 2, 0xffa5b4fc);
        rect(c, x + 39, y + 13, 2, 4, 0xffa5b4fc);
        rect(c, x + 40, y + 17, 2, 10, 0xffa5b4fc);
        rect(c, x + 39, y + 27, 2, 4, 0xffa5b4fc);
        rect(c, x + 37, y + 31, 2, 2, 0xffa5b4fc);
      } else if ("lan".equals(kind)) {
        drawRoundedBox(c, x + 2, y + 2, 40, 40, 0xff0d2b38, 0xff0284c7);
        rect(c, x + 14, y + 8, 16, 3, 0xff38bdf8);
        rect(c, x + 10, y + 11, 4, 3, 0xff38bdf8);
        rect(c, x + 30, y + 11, 4, 3, 0xff38bdf8);
        rect(c, x + 8, y + 14, 3, 5, 0xff38bdf8);
        rect(c, x + 33, y + 14, 3, 5, 0xff38bdf8);
        rect(c, x + 17, y + 14, 10, 3, 0xff42b49a);
        rect(c, x + 14, y + 17, 3, 3, 0xff42b49a);
        rect(c, x + 27, y + 17, 3, 3, 0xff42b49a);
        rect(c, x + 19, y + 20, 6, 6, 0xfff04e1a);
        rect(c, x + 21, y + 26, 2, 5, 0xffe2e8f0);
        rect(c, x + 10, y + 31, 24, 2, 0xffe2e8f0);
        rect(c, x + 10, y + 33, 4, 4, 0xff38bdf8);
        rect(c, x + 20, y + 33, 4, 4, 0xfff8fafc);
        rect(c, x + 30, y + 33, 4, 4, 0xff38bdf8);
      } else if (entry.icon != null) {
        entry.icon.setBounds(x + 2, y + 2, x + 42, y + 42);
        entry.icon.draw(c);
      } else {
        drawRoundedBox(c, x + 4, y + 4, 36, 36, 0xff1e293b, 0xff475569);
        rect(c, x + 11, y + 11, 9, 9, 0xfff59e0b);
        rect(c, x + 24, y + 11, 9, 9, 0xff38bdf8);
        rect(c, x + 11, y + 24, 9, 9, 0xffa78bfa);
        rect(c, x + 24, y + 24, 9, 9, 0xff34d399);
      }
    }

    protected void onDraw(Canvas canvas) {
      canvas.save();
      canvas.scale(getWidth() / 160f, getHeight() / 128f);
      canvas.drawColor(UiContract.C_BG);
      statusStrip.draw(canvas);
      if (!entries.isEmpty()) {
        Entry entry = entries.get(selected);
        int centerX = 78;
        int tileSize = UiContract.HOME_TILE_SIZE;
        int tileX = centerX - tileSize / 2;
        int tileY = UiContract.HOME_TILE_Y;

        drawHomeIcon(canvas, entry, tileX, tileY);

        if (entries.size() > 1) {
          String nextCounter = (selected + 1) + "/" + entries.size();
          if (!nextCounter.equals(counterText)) {
            counterText = nextCounter;
            counterBitmap = PixelArt.numbers(counterText, 2, UiContract.C_ACCENT);
          }
          if (counterBitmap != null) {
            canvas.drawBitmap(counterBitmap, UiContract.RIGHT - counterBitmap.getWidth(), 21, null);
          }
          int activeH = 9;
          int dotH = 3;
          int gap = 3;
          int totalH = (entries.size() - 1) * (dotH + gap) + activeH;
          int dotY = Math.max(37, Math.round(66f - totalH / 2f));
          for (int idx = 0; idx < entries.size(); idx++) {
            int h = idx == selected ? activeH : dotH;
            rect(
                canvas,
                152,
                dotY,
                3,
                h,
                idx == selected ? UiContract.C_SELECTION : UiContract.C_HOME_DOT_IDLE);
            dotY += h + gap;
          }
        }

        paint.setTextAlign(Paint.Align.CENTER);
        text(
            canvas,
            entry.label,
            centerX,
            UiContract.HOME_TITLE_Y,
            UiContract.HOME_TITLE_FONT,
            UiContract.C_WHITE,
            140);
        if (entry.description != null && !entry.description.isEmpty()) {
          int descSize = UiContract.HOME_DESC_FONT;
          paint.setTextSize(descSize);
          while (descSize > 12 && paint.measureText(entry.description) > 148) {
            descSize -= 2;
            paint.setTextSize(descSize);
          }
          text(
              canvas,
              entry.description,
              centerX,
              UiContract.HOME_DESC_Y,
              descSize,
              UiContract.C_HOME_DESC,
              148);
        }

        paint.setTextAlign(Paint.Align.LEFT);
        rect(
            canvas,
            0,
            UiContract.STATUS_FOOTER_TOP,
            UiContract.WIDTH,
            UiContract.HEIGHT - UiContract.STATUS_FOOTER_TOP,
            UiContract.C_WAIT_BG);
        rect(canvas, 0, UiContract.STATUS_FOOTER_TOP, UiContract.WIDTH, 1, UiContract.C_WAIT_EDGE);
        KeyHintBar.drawLeft(
            canvas,
            paint,
            UiContract.T_MENU_ENTER,
            UiContract.STATUS_HINT_X,
            UiContract.STATUS_FOOTER_Y,
            UiContract.STATUS_HINT_FONT,
            UiContract.C_INK,
            UiContract.STATUS_HINT_EXIT_X - UiContract.STATUS_HINT_X);
        paint.setTextSize(UiContract.STATUS_HINT_FONT);
        float switchTextX = UiContract.RIGHT - paint.measureText(UiContract.T_SWITCH_FEATURE);
        int arrowGap =
            UiContract.STATUS_HINT_TEXT_X - UiContract.STATUS_HINT_X - UiContract.STATUS_ARROW_WIDTH;
        int switchArrowX = Math.round(switchTextX - arrowGap - UiContract.STATUS_ARROW_WIDTH);
        canvas.drawBitmap(PixelArt.PAGE_ARROWS, switchArrowX, UiContract.STATUS_ARROW_Y, null);
        text(
            canvas,
            UiContract.T_SWITCH_FEATURE,
            switchTextX,
            UiContract.STATUS_FOOTER_Y,
            UiContract.STATUS_HINT_FONT,
            UiContract.C_INK,
            UiContract.WIDTH - UiContract.STATUS_HINT_EXIT_X);
        setContentDescription(
            entry.label
                + UiContract.T_TEXT_151
                + (selected + 1)
                + UiContract.T_TEXT_149
                + entries.size()
                + UiContract.T_TEXT_148);
      }
      volumeStrip.draw(canvas);
      canvas.restore();
    }

    public boolean onTouchEvent(android.view.MotionEvent event) {
      float y = event.getY() * 128f / getHeight();
      if (event.getAction() == MotionEvent.ACTION_DOWN) {
        downY = y;
        return true;
      }
      if (event.getAction() == MotionEvent.ACTION_UP) {
        if (Math.abs(y - downY) > 20 && !entries.isEmpty()) {
          selected = (selected + (y < downY ? 1 : -1) + entries.size()) % entries.size();
          panel.invalidate();
        } else {
          open(selected);
        }
        performClick();
      }
      return true;
    }

    public boolean performClick() {
      super.performClick();
      return true;
    }
  }
}
