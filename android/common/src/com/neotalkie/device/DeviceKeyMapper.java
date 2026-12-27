package com.neotalkie.device;

/**
 * Pure key event mapper that translates raw keycodes into {@link LogicalAction} and suppresses
 * ROM-injected virtual DPAD events following physical side-key releases.
 */
public final class DeviceKeyMapper {
  public static final int ACTION_DOWN = 0;
  public static final int ACTION_UP = 1;
  public static final int VIRTUAL_DEVICE_ID = -1;
  public static final long BROADCAST_NAV_DEDUPE_MS = 150L;

  private final DeviceProfile profile;
  private long lastSideKeyUpMs = Long.MIN_VALUE;
  private long lastPhysicalNavMs = Long.MIN_VALUE;

  public DeviceKeyMapper(DeviceProfile profile) {
    this.profile = profile;
  }

  public DeviceProfile profile() {
    return profile;
  }

  public synchronized LogicalAction resolve(int keyCode, int action, int deviceId, long nowMs) {
    if (action == ACTION_UP && profile.isSideNavKey(keyCode)) {
      lastSideKeyUpMs = nowMs;
    }
    if (keyCode == DeviceProfile.KEYCODE_DPAD_UP || keyCode == DeviceProfile.KEYCODE_DPAD_DOWN) {
      if (profile.ignoreVirtualDpad() && deviceId == VIRTUAL_DEVICE_ID) {
        return LogicalAction.SWALLOW;
      }
      long windowMs = profile.sideKeyDpadSuppressMs();
      if (windowMs > 0L && lastSideKeyUpMs != Long.MIN_VALUE) {
        long elapsed = nowMs - lastSideKeyUpMs;
        if (elapsed >= 0L && elapsed <= windowMs) {
          return LogicalAction.SWALLOW;
        }
      }
    }
    LogicalAction mapped = profile.mapKey(keyCode);
    if (deviceId != VIRTUAL_DEVICE_ID
        && (mapped == LogicalAction.NAV_UP || mapped == LogicalAction.NAV_DOWN)) {
      lastPhysicalNavMs = nowMs;
    }
    return mapped;
  }

  /**
   * Resolve a vendor navigation broadcast (e.g. B5 8.1 side keys), suppressing it if a physical
   * navigation KeyEvent was just processed within {@link #BROADCAST_NAV_DEDUPE_MS}.
   */
  public synchronized LogicalAction resolveNavBroadcast(String action, long nowMs) {
    LogicalAction candidate = LogicalAction.NONE;
    if (profile.isNavUpBroadcastAction(action)) {
      candidate = LogicalAction.NAV_UP;
    } else if (profile.isNavDownBroadcastAction(action)) {
      candidate = LogicalAction.NAV_DOWN;
    }
    if (candidate == LogicalAction.NONE) return LogicalAction.NONE;
    if (lastPhysicalNavMs != Long.MIN_VALUE) {
      long elapsed = nowMs - lastPhysicalNavMs;
      if (elapsed >= 0L && elapsed <= BROADCAST_NAV_DEDUPE_MS) {
        return LogicalAction.SWALLOW;
      }
    }
    return candidate;
  }
}
