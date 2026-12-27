package com.neotalkie.device;

/** Report only fixed operation and failure codes. Never retain device names or payloads. */
final class BleGuard {
  enum Step { ADAPTER, STATE, OPEN, REGISTER, ADV, STOP, CANCEL, CLOSE, RELEASE, REPLY, ON, OFF, NAME, APPLY }
  interface Sink { void log(String code); }
  interface Call<T> { T run(); }
  private final Sink sink;

  BleGuard(Sink sink) { this.sink = sink; }

  void begin(Step step) { sink.log("BEGIN " + step); }
  void done(Step step) { sink.log("END " + step); }
  void fail(Step step, String code) { sink.log("FAIL " + step + " " + code); }

  void failure(Step step, Exception e) {
    String reason = e instanceof SecurityException ? "DENIED"
        : e instanceof IllegalStateException ? "STATE"
        : e instanceof IllegalArgumentException ? "ARG"
        : e instanceof NullPointerException ? "NULL"
        : e instanceof java.io.IOException ? "IO" : "RUNTIME";
    fail(step, reason);
  }

  <T> T call(Step step, Call<T> operation, T fallback) {
    begin(step);
    try {
      T result = operation.run();
      if (result == null || Boolean.FALSE.equals(result)) fail(step, "REJECT");
      else done(step);
      return result;
    } catch (RuntimeException e) {
      failure(step, e);
      return fallback;
    }
  }

  void cleanup(Step step, Runnable action) {
    call(step, () -> { action.run(); return true; }, false);
  }
}
