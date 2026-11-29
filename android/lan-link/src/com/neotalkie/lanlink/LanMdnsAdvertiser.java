package com.neotalkie.lanlink;

import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.util.Log;

/** Advertises Voice over Lan on the local Wi-Fi network via Android NsdManager (mDNS). */
final class LanMdnsAdvertiser {
  static final String SERVICE_TYPE = "_neotalkie._tcp.";
  private static final String TAG = "VoiceOverLan";

  private final NsdManager nsd;
  private final WifiManager wifi;
  private WifiManager.MulticastLock multicastLock;
  private NsdManager.RegistrationListener listener;
  private boolean registered;

  LanMdnsAdvertiser(Context context) {
    nsd = (NsdManager) context.getSystemService(Context.NSD_SERVICE);
    wifi = (WifiManager) context.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
  }

  synchronized void start(String serviceName, int port) {
    stop();
    if (nsd == null || port <= 0) return;
    try {
      if (wifi != null) {
        multicastLock = wifi.createMulticastLock("NeoTalkie:mdns");
        multicastLock.setReferenceCounted(false);
        multicastLock.acquire();
      }
    } catch (RuntimeException e) {
      Log.w(TAG, "MulticastLock unavailable", e);
    }
    NsdServiceInfo info = new NsdServiceInfo();
    info.setServiceName(serviceName);
    info.setServiceType(SERVICE_TYPE);
    info.setPort(port);
    if (Build.VERSION.SDK_INT >= 21) {
      info.setAttribute("ver", "1");
      info.setAttribute("app", "voice-over-lan");
      info.setAttribute("ws", "/ws");
      info.setAttribute("http", "/");
    }
    listener = new NsdManager.RegistrationListener() {
      public void onServiceRegistered(NsdServiceInfo serviceInfo) {
        Log.i(TAG, "mDNS registered: " + serviceInfo.getServiceName() + " :" + port);
      }
      public void onRegistrationFailed(NsdServiceInfo serviceInfo, int errorCode) {
        Log.w(TAG, "mDNS registration failed: " + errorCode);
      }
      public void onServiceUnregistered(NsdServiceInfo serviceInfo) {
        Log.i(TAG, "mDNS unregistered");
      }
      public void onUnregistrationFailed(NsdServiceInfo serviceInfo, int errorCode) {
        Log.w(TAG, "mDNS unregistration failed: " + errorCode);
      }
    };
    try {
      nsd.registerService(info, NsdManager.PROTOCOL_DNS_SD, listener);
      registered = true;
    } catch (RuntimeException e) {
      Log.w(TAG, "Unable to register mDNS service", e);
      listener = null;
      releaseMulticast();
    }
  }

  synchronized void stop() {
    if (registered && nsd != null && listener != null) {
      try {
        nsd.unregisterService(listener);
      } catch (RuntimeException ignored) {}
    }
    registered = false;
    listener = null;
    releaseMulticast();
  }

  private void releaseMulticast() {
    if (multicastLock != null) {
      try {
        if (multicastLock.isHeld()) multicastLock.release();
      } catch (RuntimeException ignored) {}
      multicastLock = null;
    }
  }
}
