package com.neotalkie.device;

public final class DeviceKeyMapperTest {
  private static void check(boolean cond, String msg) {
    if (!cond) throw new AssertionError(msg);
  }

  public static void main(String[] args) {
    DeviceProfile m1 = DeviceProfile.forModel("mx_b5");
    check("M1".equals(m1.codeName()), "expected M1 profile");
    check(m1.isRotaryDevice("walktalk_encode_volum"), "M1 rotary device");
    check(!m1.isRotaryDevice("soc:rotary"), "M1 must not match S1 rotary");
    check(!m1.isRotaryDevice("soc:rotary@0"), "M1 5.1 must not match B5 8.1 rotary");
    check(m1.invertRotaryDirection(), "M1 rotary must invert");
    check(m1.btSpeakerSupported(), "M1 btSpeakerSupported");
    check(m1.isPttDownAction(DeviceProfile.ACTION_ZELLO_PTT_DOWN), "M1 zello PTT down");
    check(!m1.isPttDownAction(DeviceProfile.ACTION_UNIPRO_PTT_DOWN), "M1 5.1 does not match unipro PTT");
    check(!m1.isPttDownAction(DeviceProfile.ACTION_QMSTAR_PTT_DOWN), "M1 5.1 does not match qmstar PTT");

    DeviceKeyMapper m1Mapper = new DeviceKeyMapper(m1);
    check(
        m1Mapper.resolve(DeviceProfile.KEYCODE_F7, DeviceKeyMapper.ACTION_DOWN, 2, 100)
            == LogicalAction.NAV_UP,
        "M1 F7 -> NAV_UP");
    check(
        m1Mapper.resolve(DeviceProfile.KEYCODE_F8, DeviceKeyMapper.ACTION_DOWN, 2, 100)
            == LogicalAction.NAV_DOWN,
        "M1 F8 -> NAV_DOWN");
    check(
        m1Mapper.resolve(DeviceProfile.KEYCODE_F1, DeviceKeyMapper.ACTION_DOWN, 2, 100)
            == LogicalAction.PTT,
        "M1 F1 -> PTT");
    check(
        m1Mapper.resolve(DeviceProfile.KEYCODE_DPAD_UP, DeviceKeyMapper.ACTION_DOWN, -1, 110)
            == LogicalAction.NAV_UP,
        "M1 DPAD_UP must not be suppressed");

    // B5 Android 8.1 (M1 hardware upgraded to Android 8.1 / API 27).
    DeviceProfile b5 = DeviceProfile.forModel("B5");
    check(b5 == DeviceProfile.M1_81, "B5 model resolves to M1_81 profile");
    check(
        DeviceProfile.forDevice("unknown", "UdoSmart") == DeviceProfile.M1_81,
        "UdoSmart device fallback resolves to M1_81");
    check("M1".equals(b5.codeName()), "B5 8.1 keeps M1 codeName for BLE/LAN");
    check(b5.isRotaryDevice("soc:rotary@0"), "B5 8.1 rotary device soc:rotary@0");
    check(b5.isRotaryDevice("soc:rotary"), "B5 8.1 rotary device soc:rotary");
    check(!b5.isRotaryDevice("walktalk_encode_volum"), "B5 8.1 must not match 5.1 rotary");
    check(!b5.invertRotaryDirection(), "B5 8.1 rotary must NOT invert");
    check(b5.btSpeakerSupported(), "B5 8.1 btSpeakerSupported");
    check(!b5.usesCallKeyHints(), "B5 8.1 keeps M1 MENU/EXIT hints");
    check(b5.isPttDownAction(DeviceProfile.ACTION_UNIPRO_PTT_DOWN), "B5 8.1 unipro PTT down");
    check(b5.isPttUpAction(DeviceProfile.ACTION_UNIPRO_PTT_UP), "B5 8.1 unipro PTT up");
    check(b5.isPttDownAction(DeviceProfile.ACTION_QMSTAR_PTT_DOWN), "B5 8.1 qmstar PTT down");
    check(b5.isPttUpAction(DeviceProfile.ACTION_QMSTAR_PTT_UP), "B5 8.1 qmstar PTT up");
    check(b5.isPttDownAction(DeviceProfile.ACTION_ZELLO_PTT_DOWN), "B5 8.1 retains zello PTT down");
    check(b5.isPttUpAction(DeviceProfile.ACTION_ZELLO_PTT_UP), "B5 8.1 retains zello PTT up");

    DeviceKeyMapper b5Mapper = new DeviceKeyMapper(b5);
    check(b5.mapKey(DeviceProfile.KEYCODE_F6) == LogicalAction.NAV_DOWN,
        "B5 8.1 physical F6 -> NAV_DOWN");
    check(DeviceProfile.M1.mapKey(DeviceProfile.KEYCODE_F6) == LogicalAction.NONE,
        "F6 mapping applies only to B5 8.1");
    check(
        b5Mapper.resolve(DeviceProfile.KEYCODE_CALL, DeviceKeyMapper.ACTION_DOWN, 2, 95)
            == LogicalAction.ENTER,
        "B5 8.1 CALL (remapped green key) -> ENTER");
    check(
        b5Mapper.resolve(DeviceProfile.KEYCODE_F3, DeviceKeyMapper.ACTION_DOWN, 2, 100)
            == LogicalAction.ENTER,
        "B5 8.1 F3 (legacy green key) -> ENTER");
    check(
        b5Mapper.resolve(DeviceProfile.KEYCODE_BACK, DeviceKeyMapper.ACTION_DOWN, 2, 110)
            == LogicalAction.ESCAPE,
        "B5 8.1 BACK -> ESCAPE");
    check(
        b5Mapper.resolve(DeviceProfile.KEYCODE_F1, DeviceKeyMapper.ACTION_DOWN, 2, 120)
            == LogicalAction.PTT,
        "B5 8.1 F1 -> PTT");
    check(
        b5Mapper.resolveNavBroadcast(DeviceProfile.ACTION_UNIPRO_P3_DOWN, 200)
            == LogicalAction.NAV_UP,
        "B5 8.1 unipro.hotkey.p3.down -> NAV_UP");
    check(
        b5Mapper.resolveNavBroadcast(DeviceProfile.ACTION_SIMWARE_CHANNEL_RIGHT, 220)
            == LogicalAction.NAV_DOWN,
        "B5 8.1 CHANNEL_RIGHT -> NAV_DOWN");
    // Synthetic DPAD events (VIRTUAL_DEVICE_ID) must not suppress subsequent nav broadcasts.
    check(
        b5Mapper.resolve(DeviceProfile.KEYCODE_DPAD_UP, DeviceKeyMapper.ACTION_DOWN, -1, 225)
            == LogicalAction.NAV_UP,
        "B5 8.1 synthetic DPAD_UP allowed");
    check(
        b5Mapper.resolveNavBroadcast(DeviceProfile.ACTION_UNIPRO_P3_DOWN, 250)
            == LogicalAction.NAV_UP,
        "B5 8.1 rapid nav broadcast not suppressed by synthetic DPAD");
    // Physical nav KeyEvent suppresses duplicate vendor nav broadcast within 150ms.
    check(
        b5Mapper.resolve(DeviceProfile.KEYCODE_F7, DeviceKeyMapper.ACTION_DOWN, 2, 500)
            == LogicalAction.NAV_UP,
        "B5 8.1 physical F7 -> NAV_UP");
    check(
        b5Mapper.resolveNavBroadcast(DeviceProfile.ACTION_UNIPRO_P3_DOWN, 540)
            == LogicalAction.SWALLOW,
        "B5 8.1 nav broadcast within 150ms of physical nav must be swallowed");
    check(
        b5Mapper.resolveNavBroadcast(DeviceProfile.ACTION_UNIPRO_P3_DOWN, 700)
            == LogicalAction.NAV_UP,
        "B5 8.1 nav broadcast after 150ms window allowed again");

    DeviceProfile s1 = DeviceProfile.forModel("ym_258");
    check("S1".equals(s1.codeName()), "expected S1 profile");
    check(s1.isRotaryDevice("soc:rotary"), "S1 rotary device");
    check(!s1.invertRotaryDirection(), "S1 rotary must NOT invert");
    check(!s1.btSpeakerSupported(), "S1 btSpeakerSupported false for now");

    DeviceKeyMapper s1Mapper = new DeviceKeyMapper(s1);
    check(
        s1Mapper.resolve(DeviceProfile.KEYCODE_F8, DeviceKeyMapper.ACTION_DOWN, 2, 1000)
            == LogicalAction.NAV_UP,
        "S1 F8 -> NAV_UP");
    check(
        s1Mapper.resolve(DeviceProfile.KEYCODE_F8, DeviceKeyMapper.ACTION_UP, 2, 1050)
            == LogicalAction.NAV_UP,
        "S1 F8 UP -> NAV_UP");
    check(
        s1Mapper.resolve(DeviceProfile.KEYCODE_DPAD_UP, DeviceKeyMapper.ACTION_DOWN, -1, 1060)
            == LogicalAction.SWALLOW,
        "S1 virtual DPAD_UP must be swallowed");
    check(
        s1Mapper.resolve(DeviceProfile.KEYCODE_DPAD_UP, DeviceKeyMapper.ACTION_DOWN, 3, 1060)
            == LogicalAction.SWALLOW,
        "S1 DPAD_UP within 100ms of F8 UP must be swallowed");
    check(
        s1Mapper.resolve(DeviceProfile.KEYCODE_DPAD_UP, DeviceKeyMapper.ACTION_DOWN, 3, 1200)
            == LogicalAction.NAV_UP,
        "S1 physical DPAD_UP outside window maps to NAV_UP");
    check(
        s1Mapper.resolve(DeviceProfile.KEYCODE_F7, DeviceKeyMapper.ACTION_DOWN, 2, 1300)
            == LogicalAction.NAV_DOWN,
        "S1 F7 -> NAV_DOWN");
    check(
        s1Mapper.resolve(DeviceProfile.KEYCODE_F7, DeviceKeyMapper.ACTION_UP, 2, 1350)
            == LogicalAction.NAV_DOWN,
        "S1 F7 UP -> NAV_DOWN");
    check(
        s1Mapper.resolve(DeviceProfile.KEYCODE_DPAD_DOWN, DeviceKeyMapper.ACTION_DOWN, -1, 1357)
            == LogicalAction.SWALLOW,
        "S1 virtual DPAD_DOWN must be swallowed");
    check(
        s1Mapper.resolve(DeviceProfile.KEYCODE_F2, DeviceKeyMapper.ACTION_DOWN, 4, 1400)
            == LogicalAction.HOME,
        "S1 F2 DOWN -> HOME");
    check(
        s1Mapper.resolve(DeviceProfile.KEYCODE_F2, DeviceKeyMapper.ACTION_UP, 4, 1420)
            == LogicalAction.HOME,
        "S1 F2 UP -> HOME");
    check(
        s1Mapper.resolve(DeviceProfile.KEYCODE_CHAT, DeviceKeyMapper.ACTION_DOWN, 2, 1500)
            == LogicalAction.SWALLOW,
        "S1 CHAT (285) -> SWALLOW (broadcast drives PTT)");
    check(
        s1Mapper.resolve(DeviceProfile.KEYCODE_F1, DeviceKeyMapper.ACTION_DOWN, 2, 1500)
            == LogicalAction.PTT,
        "S1 F1 -> PTT (offline test injection)");

    DeviceProfile generic = DeviceProfile.forModel("unknown_radio");
    check("GENERIC".equals(generic.codeName()), "unknown model falls back to GENERIC");
    check(!generic.invertRotaryDirection(), "GENERIC does not invert rotary");
    check(generic.mapKey(DeviceProfile.KEYCODE_F2) == LogicalAction.HOME, "GENERIC F2 -> HOME");

    // BLE ScanResponse manufacturer data round-trip for M1 and S1.
    for (DeviceProfile p : new DeviceProfile[] {m1, s1}) {
      byte[] payload = p.bleManufacturerPayload();
      byte[] full = new byte[2 + payload.length];
      full[0] = (byte) (DeviceProfile.BLE_MANUFACTURER_ID & 0xFF);
      full[1] = (byte) ((DeviceProfile.BLE_MANUFACTURER_ID >> 8) & 0xFF);
      System.arraycopy(payload, 0, full, 2, payload.length);
      check(
          p.codeName().equals(DeviceProfile.parseBleManufacturerData(full)),
          "BLE manufacturer data round-trip failed for " + p.codeName());
    }
    check(
        "".equals(DeviceProfile.parseBleManufacturerData(new byte[] {0x4C, 0x00, 'N', 'T', 1, 'S', '1'})),
        "unrelated companyId must be rejected");

    // Key hint styling and inline prompt adaptation for M1 vs S1.
    check(!m1.usesCallKeyHints(), "M1 keeps MENU/EXIT text hints");
    check(s1.usesCallKeyHints(), "S1 uses green-call / red-hangup hints");
    check("按 MENU 重新开启".equals(m1.adaptKeyPrompt("按 MENU 重新开启")), "M1 prompt unchanged");
    check("按绿键重新开启".equals(s1.adaptKeyPrompt("按 MENU 重新开启")), "S1 MENU prompt adapted");
    check("红键返回后可重试".equals(s1.adaptKeyPrompt("EXIT 返回后可重试")), "S1 EXIT prompt adapted");
    check("进入".equals(DeviceProfile.stripHintPrefix("MENU 进入", "MENU")), "strip MENU prefix");
    check("返回".equals(DeviceProfile.stripHintPrefix("EXIT 返回", "EXIT")), "strip EXIT prefix");
  }
}
