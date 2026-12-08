package com.neotalkie.device;

/**
 * Pure key event mapper that translates raw keycodes into {@link LogicalAction} and suppresses
 * ROM-injected virtual DPAD events following physical side-key releases.
 */
public final class DeviceKeyMapper {
  public static final int ACTION_DOWN = 0;
  public static final int ACTION_UP = 1;
  public static final int VIRTUAL_DEVICE_ID = -1;

  private final DeviceProfile profile;
  private long lastSideKeyUpMs = Long.MIN_VALUE;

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
    return profile.mapKey(keyCode);
  }
}
