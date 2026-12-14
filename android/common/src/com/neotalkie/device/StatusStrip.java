package com.neotalkie.device;

import android.content.*;
import android.graphics.*;
import android.net.*;
import android.net.wifi.*;
import android.os.BatteryManager;
import android.telephony.PhoneStateListener;
import android.telephony.SignalStrength;
import android.telephony.TelephonyManager;
import android.text.format.DateFormat;
import android.view.View;
import java.lang.reflect.Method;

/** Broadcast-driven header: no polling, timers or cloud traffic. Coordinates are 160 x 128. */
public final class StatusStrip extends BroadcastReceiver {
  public enum Mode {
    STANDARD,
    COMPACT
  }

  private final Context context;
  private final View view;
  private final Mode mode;
  private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
  private final Paint pixelPaint = new Paint();
  private String time = "", network = UiContract.T_TEXT_095;
  private Bitmap clock;
  private int battery = -1;
  private int bars = -1;
  private int cellularBars = 0;
  private boolean registered, charging;
  private TelephonyManager telephony;
  private PhoneStateListener signalListener;
  private static final int[] BOLT = UiContract.BOLT;

  public StatusStrip(Context context, View view) {
    this(context, view, Mode.STANDARD);
  }

  public StatusStrip(Context context, View view, Mode mode) {
    this.context = context;
    this.view = view;
    this.mode = mode;
  }

  public void start() {
    if (!registered) {
      IntentFilter f = new IntentFilter();
      f.addAction(Intent.ACTION_TIME_TICK);
      f.addAction(Intent.ACTION_TIME_CHANGED);
      f.addAction(Intent.ACTION_TIMEZONE_CHANGED);
      f.addAction(WifiManager.RSSI_CHANGED_ACTION);
      f.addAction(WifiManager.NETWORK_STATE_CHANGED_ACTION);
      f.addAction(WifiManager.WIFI_STATE_CHANGED_ACTION);
      f.addAction(ConnectivityManager.CONNECTIVITY_ACTION);
      f.addAction(Intent.ACTION_BATTERY_CHANGED);
      Intent sticky = context.registerReceiver(this, f);
      if (sticky != null) readBattery(sticky);
      startSignalListener();
      registered = true;
    }
    refresh();
  }

  public void stop() {
    if (registered) {
      context.unregisterReceiver(this);
      stopSignalListener();
    }
    registered = false;
  }

  private void startSignalListener() {
    try {
      telephony = (TelephonyManager) context.getSystemService(Context.TELEPHONY_SERVICE);
      if (telephony == null) return;
      signalListener =
          new PhoneStateListener() {
            @Override
            public void onSignalStrengthsChanged(SignalStrength signalStrength) {
              int next = extractCellularLevel(signalStrength);
              if (next != cellularBars) {
                cellularBars = next;
                view.invalidate();
              }
            }
          };
      telephony.listen(signalListener, PhoneStateListener.LISTEN_SIGNAL_STRENGTHS);
    } catch (Exception ignored) {
      signalListener = null;
    }
  }

  private void stopSignalListener() {
    if (telephony != null && signalListener != null) {
      try {
        telephony.listen(signalListener, PhoneStateListener.LISTEN_NONE);
      } catch (Exception ignored) {
      }
    }
    signalListener = null;
  }

  private static int extractCellularLevel(SignalStrength signalStrength) {
    if (signalStrength == null) return 0;
    try {
      Method getLevel = SignalStrength.class.getMethod("getLevel");
      Object value = getLevel.invoke(signalStrength);
      if (value instanceof Integer) {
        return Math.max(0, Math.min(4, (Integer) value));
      }
    } catch (Exception ignored) {
    }
    int asu = signalStrength.getGsmSignalStrength();
    if (asu <= 0 || asu == 99) return 0;
    if (asu >= 12) return 4;
    if (asu >= 8) return 3;
    if (asu >= 5) return 2;
    return 1;
  }

  public void onReceive(Context c, Intent intent) {
    if (Intent.ACTION_BATTERY_CHANGED.equals(intent.getAction())) readBattery(intent);
    refresh();
  }

  private void readBattery(Intent intent) {
    int level = intent.getIntExtra(android.os.BatteryManager.EXTRA_LEVEL, -1);
    int scale = intent.getIntExtra(android.os.BatteryManager.EXTRA_SCALE, 0);
    int status =
        intent.getIntExtra(BatteryManager.EXTRA_STATUS, BatteryManager.BATTERY_STATUS_UNKNOWN);
    int plugged = intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0);
    charging =
        status == BatteryManager.BATTERY_STATUS_CHARGING
            || (status == BatteryManager.BATTERY_STATUS_FULL && plugged != 0);
    battery = level < 0 || scale <= 0 ? -1 : Math.min(100, level * 100 / scale);
  }

  private void refresh() {
    String nextTime = DateFormat.format("HH:mm", System.currentTimeMillis()).toString();
    if (!nextTime.equals(time)) {
      time = nextTime;
      clock = PixelArt.numbers(time, mode == Mode.COMPACT ? 2 : 4, Color.WHITE);
    }
    NetworkInfo active =
        ((ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE))
            .getActiveNetworkInfo();
    network = UiContract.T_TEXT_095;
    bars = -1;
    if (active != null && active.isConnected()) {
      if (active.getType() == ConnectivityManager.TYPE_WIFI) {
        WifiInfo wifi =
            ((WifiManager) context.getApplicationContext().getSystemService(Context.WIFI_SERVICE))
                .getConnectionInfo();
        network = "WiFi";
        if (wifi != null && wifi.getRssi() > -127)
          bars = WifiManager.calculateSignalLevel(wifi.getRssi(), 5);
      } else network = active.getType() == ConnectivityManager.TYPE_MOBILE ? UiContract.T_TEXT_097 : UiContract.T_TEXT_036;
    }
    view.invalidate();
  }

  public void draw(Canvas canvas) {
    if (mode == Mode.COMPACT) {
      drawCompact(canvas);
      return;
    }
    if (clock != null) canvas.drawBitmap(clock, 6, 3, null);
    if (network.equals("WiFi")) {
      canvas.drawBitmap(PixelArt.WIFI[Math.max(0, bars)], 103, 4, null);
    } else if (network.equals(UiContract.T_TEXT_097)) {
      canvas.drawBitmap(PixelArt.CELLULAR[Math.max(0, Math.min(4, cellularBars))], 103, 4, null);
    } else if (!network.equals(UiContract.T_TEXT_095)) {
      paint.setColor(Color.WHITE);
      paint.setTextSize(14);
      canvas.drawText(UiContract.T_TEXT_110, 103, 19, paint);
    }
    paint.setColor(Color.WHITE);
    canvas.drawRect(87, 3, 91, 5, paint);
    canvas.drawRect(84, 5, 94, 22, paint);
    paint.setColor(UiContract.C_BG);
    canvas.drawRect(86, 7, 92, 20, paint);
    paint.setColor(charging ? UiContract.C_CHARGING_FILL : Color.WHITE);
    if (battery > 0) canvas.drawRect(86, 20 - Math.max(1, battery * 13 / 100), 92, 20, paint);
    // The adjacent bolt preserves the battery fill, including at full charge.
    if (charging) {
      paint.setColor(UiContract.C_CHARGING_BOLT);
      for (int y = 0; y < BOLT.length; y++)
        for (int x = 0; x < 6; x++)
          if ((BOLT[y] & (1 << (5 - x))) != 0) canvas.drawRect(96 + x, 7 + y, 97 + x, 8 + y, paint);
    }
    paint.setColor(Color.WHITE);
    canvas.drawRect(6, 26, 154, 27, paint);
  }

  private void drawCompact(Canvas canvas) {
    if (clock != null) canvas.drawBitmap(clock, 6, 3, null);
    int rightCursor = UiContract.RIGHT;
    boolean hasNetwork = !network.equals(UiContract.T_TEXT_095);
    if (network.equals("WiFi")) {
      rightCursor -= 13;
      canvas.drawBitmap(PixelArt.WIFI_COMPACT[Math.max(0, bars)], rightCursor, 3, null);
    } else if (network.equals(UiContract.T_TEXT_097)) {
      rightCursor -= 13;
      canvas.drawBitmap(
          PixelArt.CELLULAR_COMPACT[Math.max(0, Math.min(4, cellularBars))], rightCursor, 3, null);
    } else if (hasNetwork) {
      String label = UiContract.T_TEXT_110;
      paint.setColor(Color.WHITE);
      paint.setTextSize(10);
      paint.setTextAlign(Paint.Align.LEFT);
      int w = (int) Math.ceil(paint.measureText(label));
      rightCursor -= w;
      canvas.drawText(label, rightCursor, 12, paint);
    }
    int batX = hasNetwork ? (rightCursor - 21) : (rightCursor - 16);
    pixelPaint.setColor(Color.WHITE);
    canvas.drawRect(batX, 4, batX + 14, 12, pixelPaint);
    pixelPaint.setColor(UiContract.C_BG);
    canvas.drawRect(batX + 1, 5, batX + 13, 11, pixelPaint);
    pixelPaint.setColor(Color.WHITE);
    canvas.drawRect(batX + 14, 6, batX + 16, 10, pixelPaint);
    if (battery > 0) {
      int fill = Math.max(1, battery * 10 / 100);
      pixelPaint.setColor(charging ? UiContract.C_CHARGING_FILL : Color.WHITE);
      canvas.drawRect(batX + 2, 6, batX + 2 + fill, 10, pixelPaint);
    }
    if (charging) {
      int bx = batX - 9;
      pixelPaint.setColor(UiContract.C_CHARGING_BOLT);
      canvas.drawRect(bx + 3, 3, bx + 5, 4, pixelPaint);
      canvas.drawRect(bx + 2, 4, bx + 4, 5, pixelPaint);
      canvas.drawRect(bx + 1, 5, bx + 3, 6, pixelPaint);
      canvas.drawRect(bx, 6, bx + 5, 7, pixelPaint);
      canvas.drawRect(bx + 1, 7, bx + 6, 8, pixelPaint);
      canvas.drawRect(bx + 3, 8, bx + 5, 9, pixelPaint);
      canvas.drawRect(bx + 2, 9, bx + 4, 10, pixelPaint);
      canvas.drawRect(bx + 1, 10, bx + 3, 11, pixelPaint);
      canvas.drawRect(bx + 1, 11, bx + 2, 12, pixelPaint);
    }
    pixelPaint.setColor(UiContract.C_HEADER_COMPACT_EDGE);
    canvas.drawRect(6, 15, 154, 16, pixelPaint);
  }
}
