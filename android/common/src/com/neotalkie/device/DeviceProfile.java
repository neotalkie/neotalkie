package com.neotalkie.device;

import android.os.Build;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Declarative hardware and keymap profile table for NeoTalkie OS devices.
 *
 * <p>Add new hardware models by appending an entry to {@link #PROFILES}; Activity code only
 * consumes {@link LogicalAction} and profile capability flags.
 */
public final class DeviceProfile {
  public static final int KEYCODE_BACK = 4;
  public static final int KEYCODE_DPAD_UP = 19;
  public static final int KEYCODE_DPAD_DOWN = 20;
  public static final int KEYCODE_DPAD_LEFT = 21;
  public static final int KEYCODE_DPAD_RIGHT = 22;
  public static final int KEYCODE_DPAD_CENTER = 23;
  public static final int KEYCODE_VOLUME_UP = 24;
  public static final int KEYCODE_VOLUME_DOWN = 25;
  public static final int KEYCODE_ENTER = 66;
  public static final int KEYCODE_MENU = 82;
  public static final int KEYCODE_F1 = 131;
  public static final int KEYCODE_F2 = 132;
  public static final int KEYCODE_F7 = 137;
  public static final int KEYCODE_F8 = 138;
  /** Non-standard Android 8.1 ROM keycode for S1 hardware PTT (KEY_CHAT, scan 216). */
  public static final int KEYCODE_CHAT = 285;

  /** BLE ScanResponse manufacturer data header: companyId 0xFFFF + 'N','T' + version 0x01 + ASCII codeName. */
  public static final int BLE_MANUFACTURER_ID = 0xFFFF;
  public static final byte BLE_ADV_MAGIC_0 = 'N';
  public static final byte BLE_ADV_MAGIC_1 = 'T';
  public static final byte BLE_ADV_VERSION = 0x01;

  public static final DeviceProfile M1 =
      new Builder("M1")
          .models("mx_b5")
          .map(KEYCODE_F1, LogicalAction.PTT)
          .map(KEYCODE_F7, LogicalAction.NAV_UP)
          .map(KEYCODE_DPAD_UP, LogicalAction.NAV_UP)
          .map(KEYCODE_F8, LogicalAction.NAV_DOWN)
          .map(KEYCODE_DPAD_DOWN, LogicalAction.NAV_DOWN)
          .map(KEYCODE_DPAD_LEFT, LogicalAction.NAV_LEFT)
          .map(KEYCODE_DPAD_RIGHT, LogicalAction.NAV_RIGHT)
          .map(KEYCODE_DPAD_CENTER, LogicalAction.ENTER)
          .map(KEYCODE_ENTER, LogicalAction.ENTER)
          .map(KEYCODE_MENU, LogicalAction.ENTER)
          .map(KEYCODE_BACK, LogicalAction.ESCAPE)
          .sideNavKeys(KEYCODE_F7, KEYCODE_F8)
          .rotaryDevices("walktalk_encode_volum")
          .invertRotaryDirection(true)
          .btSpeakerSupported(true)
          .usesCallKeyHints(false)
          .build();

  public static final DeviceProfile S1 =
      new Builder("S1")
          .models("ym_258")
          .map(KEYCODE_F1, LogicalAction.PTT)
          // Hardware PTT on S1 also emits com.zello.ptt.down/up; swallow 285 to avoid double fire.
          .map(KEYCODE_CHAT, LogicalAction.SWALLOW)
          .map(KEYCODE_F8, LogicalAction.NAV_UP)
          .map(KEYCODE_DPAD_UP, LogicalAction.NAV_UP)
          .map(KEYCODE_F7, LogicalAction.NAV_DOWN)
          .map(KEYCODE_DPAD_DOWN, LogicalAction.NAV_DOWN)
          .map(KEYCODE_DPAD_LEFT, LogicalAction.NAV_LEFT)
          .map(KEYCODE_DPAD_RIGHT, LogicalAction.NAV_RIGHT)
          .map(KEYCODE_DPAD_CENTER, LogicalAction.ENTER)
          .map(KEYCODE_ENTER, LogicalAction.ENTER)
          .map(KEYCODE_MENU, LogicalAction.ENTER)
          .map(KEYCODE_BACK, LogicalAction.ESCAPE)
          .map(KEYCODE_F2, LogicalAction.HOME)
          .sideNavKeys(KEYCODE_F8, KEYCODE_F7)
          .ignoreVirtualDpad(true)
          .sideKeyDpadSuppressMs(100L)
          .rotaryDevices("soc:rotary")
          .invertRotaryDirection(false)
          .btSpeakerSupported(false)
          .usesCallKeyHints(true)
          .build();

  public static final DeviceProfile GENERIC =
      new Builder("GENERIC")
          .map(KEYCODE_F1, LogicalAction.PTT)
          .map(KEYCODE_CHAT, LogicalAction.SWALLOW)
          .map(KEYCODE_F7, LogicalAction.NAV_UP)
          .map(KEYCODE_DPAD_UP, LogicalAction.NAV_UP)
          .map(KEYCODE_F8, LogicalAction.NAV_DOWN)
          .map(KEYCODE_DPAD_DOWN, LogicalAction.NAV_DOWN)
          .map(KEYCODE_DPAD_LEFT, LogicalAction.NAV_LEFT)
          .map(KEYCODE_DPAD_RIGHT, LogicalAction.NAV_RIGHT)
          .map(KEYCODE_DPAD_CENTER, LogicalAction.ENTER)
          .map(KEYCODE_ENTER, LogicalAction.ENTER)
          .map(KEYCODE_MENU, LogicalAction.ENTER)
          .map(KEYCODE_BACK, LogicalAction.ESCAPE)
          .map(KEYCODE_F2, LogicalAction.HOME)
          .sideNavKeys(KEYCODE_F7, KEYCODE_F8)
          .invertRotaryDirection(false)
          .btSpeakerSupported(false)
          .build();

  private static final DeviceProfile[] PROFILES = new DeviceProfile[] {M1, S1};
  private static volatile DeviceProfile cachedCurrent;

  private final String codeName;
  private final Set<String> models;
  private final Map<Integer, LogicalAction> keyMap;
  private final Set<Integer> sideNavKeys;
  private final boolean ignoreVirtualDpad;
  private final long sideKeyDpadSuppressMs;
  private final Set<String> rotaryDevices;
  private final boolean invertRotaryDirection;
  private final boolean btSpeakerSupported;
  private final boolean usesCallKeyHints;

  private DeviceProfile(Builder b) {
    this.codeName = b.codeName;
    this.models = Collections.unmodifiableSet(new HashSet<String>(b.models));
    this.keyMap = Collections.unmodifiableMap(new HashMap<Integer, LogicalAction>(b.keyMap));
    this.sideNavKeys = Collections.unmodifiableSet(new HashSet<Integer>(b.sideNavKeys));
    this.ignoreVirtualDpad = b.ignoreVirtualDpad;
    this.sideKeyDpadSuppressMs = b.sideKeyDpadSuppressMs;
    this.rotaryDevices = Collections.unmodifiableSet(new HashSet<String>(b.rotaryDevices));
    this.invertRotaryDirection = b.invertRotaryDirection;
    this.btSpeakerSupported = b.btSpeakerSupported;
    this.usesCallKeyHints = b.usesCallKeyHints;
  }

  public static DeviceProfile current() {
    DeviceProfile existing = cachedCurrent;
    if (existing != null) return existing;
    DeviceProfile resolved = forModel(Build.MODEL);
    cachedCurrent = resolved;
    return resolved;
  }

  public static DeviceProfile forModel(String model) {
    if (model != null) {
      String normalized = model.trim().toLowerCase(Locale.US);
      for (DeviceProfile profile : PROFILES) {
        if (profile.models.contains(normalized)) return profile;
      }
    }
    return GENERIC;
  }

  public String codeName() {
    return codeName;
  }

  public LogicalAction mapKey(int keyCode) {
    LogicalAction action = keyMap.get(keyCode);
    return action != null ? action : LogicalAction.NONE;
  }

  public boolean isSideNavKey(int keyCode) {
    return sideNavKeys.contains(keyCode);
  }

  public boolean ignoreVirtualDpad() {
    return ignoreVirtualDpad;
  }

  public long sideKeyDpadSuppressMs() {
    return sideKeyDpadSuppressMs;
  }

  public boolean isRotaryDevice(String deviceName) {
    return deviceName != null && rotaryDevices.contains(deviceName);
  }

  public boolean invertRotaryDirection() {
    return invertRotaryDirection;
  }

  public boolean btSpeakerSupported() {
    return btSpeakerSupported;
  }

  /** True when confirm/back physical keys are green call / red hangup icons instead of MENU / EXIT. */
  public boolean usesCallKeyHints() {
    return usesCallKeyHints;
  }

  /** Adapt inline prompt copy containing MENU/EXIT for hardware with green-call/red-hangup keys. */
  public String adaptKeyPrompt(String text) {
    if (text == null || !usesCallKeyHints) return text;
    String adapted = text;
    adapted = adapted.replace("按 MENU ", "按绿键");
    adapted = adapted.replace("MENU ", "绿键");
    adapted = adapted.replace("MENU", "绿键");
    adapted = adapted.replace("按 EXIT ", "按红键");
    adapted = adapted.replace("EXIT ", "红键");
    adapted = adapted.replace("EXIT", "红键");
    return adapted;
  }

  /** Strip a leading key token ("MENU"/"EXIT") from footer hints such as "MENU 进入" -> "进入". */
  public static String stripHintPrefix(String hint, String prefix) {
    if (hint == null || prefix == null || !hint.startsWith(prefix)) return hint == null ? "" : hint;
    return hint.substring(prefix.length()).trim();
  }

  /** Payload placed under {@link #BLE_MANUFACTURER_ID} in BLE ScanResponse. */
  public byte[] bleManufacturerPayload() {
    byte[] ascii = codeName.getBytes(java.nio.charset.StandardCharsets.US_ASCII);
    byte[] payload = new byte[3 + ascii.length];
    payload[0] = BLE_ADV_MAGIC_0;
    payload[1] = BLE_ADV_MAGIC_1;
    payload[2] = BLE_ADV_VERSION;
    System.arraycopy(ascii, 0, payload, 3, ascii.length);
    return payload;
  }

  /** Parse full BLE manufacturer data bytes ([companyLo, companyHi, 'N', 'T', ver, ...codeName]). */
  public static String parseBleManufacturerData(byte[] raw) {
    if (raw == null || raw.length < 6) return "";
    int companyId = (raw[0] & 0xFF) | ((raw[1] & 0xFF) << 8);
    if (companyId != BLE_MANUFACTURER_ID) return "";
    if (raw[2] != BLE_ADV_MAGIC_0 || raw[3] != BLE_ADV_MAGIC_1 || raw[4] != BLE_ADV_VERSION) {
      return "";
    }
    return new String(raw, 5, raw.length - 5, java.nio.charset.StandardCharsets.US_ASCII).trim();
  }

  private static final class Builder {
    final String codeName;
    final Set<String> models = new HashSet<String>();
    final Map<Integer, LogicalAction> keyMap = new HashMap<Integer, LogicalAction>();
    final Set<Integer> sideNavKeys = new HashSet<Integer>();
    final Set<String> rotaryDevices = new HashSet<String>();
    boolean ignoreVirtualDpad;
    long sideKeyDpadSuppressMs;
    boolean invertRotaryDirection;
    boolean btSpeakerSupported;
    boolean usesCallKeyHints;

    Builder(String codeName) {
      this.codeName = codeName;
    }

    Builder models(String... names) {
      for (String name : names) models.add(name.trim().toLowerCase(Locale.US));
      return this;
    }

    Builder map(int keyCode, LogicalAction action) {
      keyMap.put(keyCode, action);
      return this;
    }

    Builder sideNavKeys(Integer... keys) {
      sideNavKeys.addAll(Arrays.asList(keys));
      return this;
    }

    Builder ignoreVirtualDpad(boolean value) {
      this.ignoreVirtualDpad = value;
      return this;
    }

    Builder sideKeyDpadSuppressMs(long ms) {
      this.sideKeyDpadSuppressMs = ms;
      return this;
    }

    Builder rotaryDevices(String... names) {
      rotaryDevices.addAll(Arrays.asList(names));
      return this;
    }

    Builder invertRotaryDirection(boolean value) {
      this.invertRotaryDirection = value;
      return this;
    }

    Builder btSpeakerSupported(boolean value) {
      this.btSpeakerSupported = value;
      return this;
    }

    Builder usesCallKeyHints(boolean value) {
      this.usesCallKeyHints = value;
      return this;
    }

    DeviceProfile build() {
      return new DeviceProfile(this);
    }
  }
}
