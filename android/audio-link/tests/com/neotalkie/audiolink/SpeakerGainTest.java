package com.neotalkie.audiolink;

public final class SpeakerGainTest {
  private static void expect(short actual, int expected) {
    if (actual != expected) {
      throw new AssertionError("expected=" + expected + " actual=" + actual);
    }
  }

  public static void main(String[] args) {
    short min = -1500;
    short max = 1500;
    expect(SpeakerGain.attenuationMb(0, 5, min, max), 0);
    expect(SpeakerGain.attenuationMb(1, 5, min, max), -1200);
    expect(SpeakerGain.attenuationMb(2, 5, min, max), -900);
    expect(SpeakerGain.attenuationMb(3, 5, min, max), -600);
    expect(SpeakerGain.attenuationMb(4, 5, min, max), -300);
    expect(SpeakerGain.attenuationMb(5, 5, min, max), -200);
    expect(SpeakerGain.attenuationMb(1, 5, (short) -1000, max), -1000);
    System.out.println("SpeakerGain tests passed");
  }
}
