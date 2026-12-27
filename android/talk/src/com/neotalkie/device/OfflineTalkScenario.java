package com.neotalkie.device;

import java.io.IOException;
import org.json.JSONArray;
import org.json.JSONObject;

/** Debug-only input for the real Talk activity and its conversation memory. */
final class OfflineTalkScenario {
  private static final String ANSWER =
      "第一段，山路从营地开始。第二段，沿河向北走。第三段，遇到分叉向右。第四段，注意脚下碎石。"
      + "第五段，经过木桥后停下。第六段，从这里能看到山顶。最后一段，按原路返回营地。";

  final JSONObject config;
  private ConversationMemory memory;
  private String stage;
  private int playbackBudget;
  SpeechEngine.Turn lastStarted;
  SpeechEngine.Turn interrupted;
  boolean online = true;

  OfflineTalkScenario(int channelCount) throws Exception {
    if (channelCount < 1 || channelCount > 3) throw new IllegalArgumentException("channel count");
    JSONArray channels = new JSONArray();
    int[] seconds = {30, 60, 120};
    String[] names = {"默认频道", "户外向导", "英语陪练"};
    for (int index = 0; index < channelCount; index++) {
      channels.put(new JSONObject().put("id", "test-" + index).put("name", names[index])
          .put("replySeconds", seconds[index]));
    }
    config = new JSONObject().put("channels", channels).put("activeChannelId", "test-0")
        .put("version", 1);
    select();
  }

  JSONObject nextChannel() throws Exception {
    String next = CompanionConfig.nextChannelId(config);
    if (next.equals(config.getString("activeChannelId"))) return config;
    // The live configuration starts a new context epoch on every channel change.
    config.put("activeChannelId", next).put("version", config.getLong("version") + 1);
    return config;
  }

  void select() {
    memory = new ConversationMemory(null);
  }

  long remaining(long now) { return memory.remainingMillis(now); }
  String topic() { return memory.topic(); }
  void clear() throws IOException { memory.clear(); }

  boolean hasInterruptedContext() {
    if (lastStarted == null || lastStarted.history.isEmpty()) return false;
    String[] preceding = lastStarted.history.get(lastStarted.history.size() - 1);
    return preceding[1].contains("用户按 PTT 打断");
  }

  void start(SpeechEngine.Turn turn, SpeechEngine.Turn old, int replySeconds) throws IOException {
    if (old != null && old.interruptedByPtt) {
      interrupted = old;
      SpeechEngine.rememberTurn(memory, old, false);
    }
    turn.memoryGeneration = memory.generation();
    SpeechEngine.beginTurn(memory, turn);
    playbackBudget = SpeechEngine.playbackBudgetBytes(replySeconds);
    lastStarted = turn;
    stage = "listening";
  }

  void event(SpeechEngine.Listener ui, SpeechEngine.Turn turn, String event) throws IOException {
    if (event.equals("late") && interrupted != null) {
      ui.status(interrupted, UiContract.eventLabel("failure"), "旧一轮回调");
      ui.done(interrupted);
      return;
    }
    if (turn == null || turn != lastStarted || turn.cancelled) throw new IOException("No active fixture turn");
    if (event.equals("level") && turn.recording) {
      ui.level(turn, 50);
      return;
    }
    if (event.equals("captureLimit") && turn.recording) {
      SpeechEngine.limitCapture(turn, ui);
      return;
    }
    if (turn.recording) throw new IOException("Release PTT before delivering " + event);
    String detail = UiContract.T_PLEASE_WAIT;
    boolean complete = false;
    switch (event) {
      case "recognitionDone":
        requireStage("listening");
        turn.userText = "测试识别原文";
        turn.partialText = turn.userText;
        break;
      case "search":
        requireStage("recognitionDone");
        break;
      case "synthesis":
        requireStage("recognitionDone", "search");
        break;
      case "reply":
        requireStage("synthesis");
        turn.replyText = ANSWER;
        turn.topic = "山路路线";
        detail = turn.replyText;
        break;
      case "playbackLimit":
      case "playbackDone":
        requireStage("reply");
        if (event.equals("playbackLimit")) {
          turn.audioBytes = SpeechEngine.playbackFrameBytes(playbackBudget + 2, playbackBudget, 0);
          turn.limited = turn.audioBytes == playbackBudget;
          event = "playbackDone";
        }
        turn.playbackFinished = true;
        detail = turn.replyText;
        SpeechEngine.rememberTurn(memory, turn, true);
        ui.contextChanged();
        complete = true;
        break;
      case "shortInput":
        requireStage("listening");
        turn.shortInput = true;
        detail = UiContract.T_REPEAT_SPEECH;
        complete = true;
        break;
      case "emptyInput":
        requireStage("listening");
        detail = UiContract.T_REPEAT_SPEECH;
        complete = true;
        break;
      case "failure":
        detail = "请检查网络";
        complete = true;
        break;
      default:
        throw new IOException("Unknown fixture event");
    }
    stage = event;
    ui.status(turn, UiContract.eventLabel(event), detail);
    if (complete) ui.done(turn);
  }

  private void requireStage(String... allowed) throws IOException {
    for (String previous : allowed) if (previous.equals(stage)) return;
    throw new IOException("Unexpected fixture stage " + stage);
  }
}
