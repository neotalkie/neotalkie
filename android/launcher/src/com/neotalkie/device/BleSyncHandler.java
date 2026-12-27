package com.neotalkie.device;

import android.content.*;
import android.net.Uri;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.*;
import android.text.format.Formatter;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/**
 * Handles decrypted BLE sync RPC requests (pull_config, push_config, wifi_status, pull_records).
 * Separated from BleSetupActivity to keep UI rendering strictly on UiContract literals.
 */
final class BleSyncHandler {
  interface Host {
    String broadcastName();
    boolean isClosed();
    void startWifi(WifiProvisionSession.Credentials creds);
    void onConfigSynced();
    JSONObject readWifiStatus() throws Exception;
  }

  private final Context context;
  private final Host host;

  BleSyncHandler(Context context, Host host) {
    this.context = context;
    this.host = host;
  }

  JSONObject handle(JSONObject req) throws Exception {
    String op = req.optString("op", "");
    switch (op) {
      case "pull_config":
        return handlePullConfig();
      case "push_config":
        return handlePushConfig(req);
      case "wifi_status":
        return host.readWifiStatus();
      case "pull_records":
        return handlePullRecords(req);
      default:
        return new JSONObject().put("ok", false).put("error", "不支持的操作");
    }
  }

  private JSONObject handlePullConfig() throws Exception {
    JSONObject out = new JSONObject().put("ok", true);
    out.put("device", readDeviceInfo());
    int ip = wifiAddress(context);
    out.put("wifi", new JSONObject()
        .put("ssid", currentWifiSsid(context))
        .put("connected", ip != 0)
        .put("ip", ip != 0 ? Formatter.formatIpAddress(ip) : ""));
    out.put("lanKey", LanHandshake.hex(ManagementService.ensureBinding(context)));
    try {
      ManagedApp talk = ManagedApp.resolve(context, DeviceRoutes.TALK, 1, "info");
      Bundle args = new Bundle();
      args.putString("data", new JSONObject().put("includeKey", true).toString());
      JSONObject talkInfo = callProvider(talk, "info", args);
      talkInfo.put("available", !talkInfo.has("error"));
      out.put("talk", talkInfo);
    } catch (Exception e) {
      out.put("talk", new JSONObject().put("available", false));
    }
    return out;
  }

  private JSONObject handlePushConfig(JSONObject req) throws Exception {
    JSONObject out = new JSONObject().put("ok", true);
    if (req.has("talk") && !req.isNull("talk")) {
      JSONObject talkData = req.getJSONObject("talk");
      talkData.put("version", -1);
      talkData.put("includeKey", true);
      talkData.put("silent", true);
      ManagedApp talk = ManagedApp.resolve(context, DeviceRoutes.TALK, 1, "save");
      Bundle args = new Bundle();
      args.putString("data", talkData.toString());
      JSONObject saved = callProvider(talk, "save", args);
      if (saved.has("error")) {
        return new JSONObject().put("ok", false).put("error", saved.optString("error", "保存对讲配置失败"));
      }
      saved.put("available", true);
      out.put("talk", saved);
    }

    boolean wifiStarted = false;
    if (req.has("wifi") && !req.isNull("wifi")) {
      JSONObject w = req.getJSONObject("wifi");
      String ssid = w.optString("ssid", "");
      String password = w.optString("password", "");
      boolean open = w.optBoolean("open", false);
      boolean hidden = w.optBoolean("hidden", false);
      if (!ssid.isEmpty()) {
        validateWifi(ssid, password, open);
        host.startWifi(new WifiProvisionSession.Credentials(ssid, open ? "" : password, open, hidden));
        wifiStarted = true;
      }
    }

    host.onConfigSynced();
    out.put("lanKey", LanHandshake.hex(ManagementService.ensureBinding(context)));
    out.put("wifiStarted", wifiStarted);
    return out;
  }

  private JSONObject handlePullRecords(JSONObject req) throws Exception {
    ManagedApp talk = ManagedApp.resolve(context, DeviceRoutes.TALK, 1, "records");
    JSONObject query = new JSONObject()
        .put("afterId", req.optLong("afterId", 0))
        .put("beforeId", req.optLong("beforeId", 0))
        .put("limit", Math.max(1, Math.min(50, req.optInt("limit", 50))));
    Bundle args = new Bundle();
    args.putString("data", query.toString());
    JSONObject result = callProvider(talk, "records", args);
    if (result.has("error")) {
      return new JSONObject().put("ok", false).put("error", result.optString("error", "拉取记录失败"));
    }
    result.put("ok", true);
    return result;
  }

  private JSONObject readDeviceInfo() throws Exception {
    Intent battery = context.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
    int level = battery == null ? -1 : battery.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
    int scale = battery == null ? 0 : battery.getIntExtra(BatteryManager.EXTRA_SCALE, 0);
    return new JSONObject()
        .put("name", host.broadcastName())
        .put("battery", level < 0 || scale <= 0 ? -1 : level * 100 / scale)
        .put("deviceProfile", DeviceKeys.profile().codeName())
        .put("deviceModel", Build.MODEL)
        .put("serial", Build.UNKNOWN.equals(Build.SERIAL) ? "" : Build.SERIAL)
        .put("firmware", context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName);
  }

  private JSONObject callProvider(ManagedApp target, String op, Bundle args) throws Exception {
    boolean read = target.reads.contains(op);
    for (int attempt = 0; !host.isClosed(); attempt++) {
      ContentProviderClient provider = context.getContentResolver().acquireUnstableContentProviderClient(
          Uri.parse("content://" + target.authority));
      if (provider == null) throw new IOException("对讲应用未安装");
      try {
        Bundle reply = provider.call(op, null, args);
        return new JSONObject(reply.getString("result"));
      } catch (android.os.DeadObjectException e) {
        if (!read || attempt >= 2) throw e;
      } finally {
        provider.release();
      }
    }
    throw new IOException("已关闭");
  }

  static void validateWifi(String ssid, String password, boolean open) {
    byte[] ssidBytes = ssid.getBytes(StandardCharsets.UTF_8);
    if (ssidBytes.length < 1 || ssidBytes.length > 32 || ssid.indexOf('\0') >= 0) {
      throw new IllegalArgumentException("Wi-Fi 名称长度需为 1–32 字节");
    }
    if (!open) {
      if (password.length() < 8 || password.length() > 63) {
        throw new IllegalArgumentException("Wi-Fi 密码需为 8–63 位字符");
      }
      for (int i = 0; i < password.length(); i++) {
        char ch = password.charAt(i);
        if (ch < 32 || ch > 126) throw new IllegalArgumentException("Wi-Fi 密码仅支持可见 ASCII 字符");
      }
    }
  }

  static int wifiAddress(Context context) {
    WifiManager wifi = (WifiManager) context.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
    WifiInfo info = wifi == null ? null : wifi.getConnectionInfo();
    return info == null ? 0 : info.getIpAddress();
  }

  static String currentWifiSsid(Context context) {
    WifiManager wifi = (WifiManager) context.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
    WifiInfo info = wifi == null ? null : wifi.getConnectionInfo();
    if (info == null || info.getNetworkId() < 0) return "";
    String ssid = info.getSSID();
    if (ssid == null || "<unknown ssid>".equals(ssid)) return "";
    if (ssid.length() >= 2 && ssid.startsWith("\"") && ssid.endsWith("\"")) {
      ssid = ssid.substring(1, ssid.length() - 1);
    }
    return ssid;
  }

  static JSONObject errorReply(Exception e) throws Exception {
    String msg = e.getMessage();
    return new JSONObject().put("ok", false).put("error", msg == null || msg.isEmpty() ? "同步失败" : msg);
  }
}
