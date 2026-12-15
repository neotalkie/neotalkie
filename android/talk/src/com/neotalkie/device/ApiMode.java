package com.neotalkie.device;

final class ApiMode {
  // static final String AGENT_PLAN = "agent_plan";
  static final String PAYG = "payg";

  static final String ARK_RESPONSES_PAYG = "https://ark.cn-beijing.volces.com/api/v3/responses";
  // static final String ARK_RESPONSES_PLAN = "https://ark.cn-beijing.volces.com/api/plan/v3/responses";
  static final String ARK_MODELS_PAYG = "https://ark.cn-beijing.volces.com/api/v3/models";
  // static final String ARK_MODELS_PLAN = "https://ark.cn-beijing.volces.com/api/plan/v3/models";
  static final String ASR_PAYG = "wss://openspeech.bytedance.com/api/v3/sauc/bigmodel_async";
  // static final String ASR_PLAN = "wss://openspeech.bytedance.com/api/v3/plan/sauc/bigmodel_async";
  static boolean isValid(String mode) {
    return PAYG.equals(mode);
  }

  static String requireValid(String mode) {
    if (!isValid(mode)) throw new IllegalArgumentException("invalid apiMode: " + mode);
    return mode;
  }

  // Agent Plan disabled until its speech endpoint supports Seed TTS 3.0.
  // static boolean isAgentPlan(String mode) { return AGENT_PLAN.equals(requireValid(mode)); }

  static String arkResponsesUrl(String mode) {
    requireValid(mode);
    return ARK_RESPONSES_PAYG;
  }

  static String arkModelsUrl(String mode) {
    requireValid(mode);
    return ARK_MODELS_PAYG;
  }

  static String asrUrl(String mode) {
    requireValid(mode);
    return ASR_PAYG;
  }
}
