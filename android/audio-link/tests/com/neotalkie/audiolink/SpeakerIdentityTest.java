package com.neotalkie.audiolink;

public final class SpeakerIdentityTest {
  private static void expect(String actual, String expected) {
    if ((expected == null && actual != null) || (expected != null && !expected.equals(actual))) {
      throw new AssertionError("expected=" + expected + " actual=" + actual);
    }
  }

  public static void main(String[] args) {
    expect(SpeakerName.suffixFromSerial("da21a76"), "1A76");
    expect(SpeakerName.format("1A76"), "NeoSpeaker-1A76");
    expect(SpeakerName.suffixFromSerial("MXB5-09ab"), "09AB");
    expect(SpeakerName.suffixFromSerial("unknown"), null);
    expect(SpeakerName.suffixFromSerial("UNKNOWN"), null);
    expect(SpeakerName.suffixFromSerial(""), null);
    expect(SpeakerName.suffixFromSerial(null), null);
    expect(SpeakerName.suffixFromSerial("a12"), null);
    System.out.println("SpeakerIdentity tests passed");
  }
}
