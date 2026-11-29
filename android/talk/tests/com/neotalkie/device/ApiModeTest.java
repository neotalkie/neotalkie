package com.neotalkie.device;

public final class ApiModeTest {
  public static void main(String[] args) {
    assertTrue(ApiMode.isValid("agent_plan"));
    assertTrue(ApiMode.isValid("payg"));
    assertTrue(!ApiMode.isValid(""));
    assertTrue(!ApiMode.isValid(null));
    assertTrue(!ApiMode.isValid("other"));

    assertEq(ApiMode.AGENT_PLAN, ApiMode.requireValid("agent_plan"));
    assertEq(ApiMode.PAYG, ApiMode.requireValid("payg"));
    assertThrows(() -> ApiMode.requireValid(""));
    assertThrows(() -> ApiMode.requireValid("unknown"));
    assertThrows(() -> ApiMode.arkResponsesUrl(""));

    assertEq(ApiMode.ARK_RESPONSES_PLAN, ApiMode.arkResponsesUrl("agent_plan"));
    assertEq(ApiMode.ARK_RESPONSES_PAYG, ApiMode.arkResponsesUrl("payg"));
    assertEq(ApiMode.ARK_MODELS_PLAN, ApiMode.arkModelsUrl("agent_plan"));
    assertEq(ApiMode.ARK_MODELS_PAYG, ApiMode.arkModelsUrl("payg"));
    assertEq(ApiMode.ASR_PLAN, ApiMode.asrUrl("agent_plan"));
    assertEq(ApiMode.ASR_PAYG, ApiMode.asrUrl("payg"));
    assertEq(ApiMode.TTS_PLAN, ApiMode.ttsUrl("agent_plan"));
    assertEq(ApiMode.TTS_PAYG, ApiMode.ttsUrl("payg"));
    System.out.println("ApiModeTest passed");
  }

  private static void assertEq(Object expected, Object actual) {
    if (!expected.equals(actual)) {
      throw new AssertionError("expected=" + expected + " actual=" + actual);
    }
  }

  private static void assertTrue(boolean cond) {
    if (!cond) throw new AssertionError("condition failed");
  }

  private static void assertThrows(Runnable action) {
    try {
      action.run();
    } catch (IllegalArgumentException expected) {
      return;
    }
    throw new AssertionError("expected IllegalArgumentException");
  }
}
