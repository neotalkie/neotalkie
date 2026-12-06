package com.neotalkie.device;

import android.os.SystemClock;
import java.io.IOException;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import okhttp3.*;
import okio.ByteString;
import org.json.JSONObject;

/** Only invoked by an explicit status-page button; no microphone, generation or playback. */
final class ServiceChecks implements java.io.Closeable {
  static final String[] NAMES = UiContract.SERVICES;
  private final Config config;
  private final OkHttpClient client =
      new OkHttpClient.Builder()
          .callTimeout(12, TimeUnit.SECONDS)
          .connectTimeout(8, TimeUnit.SECONDS)
          .readTimeout(8, TimeUnit.SECONDS)
          .writeTimeout(8, TimeUnit.SECONDS)
          .retryOnConnectionFailure(false)
          .followRedirects(false)
          .followSslRedirects(false)
          .build();
  private volatile boolean cancelled;
  private volatile Call call;
  private volatile WebSocket socket;
  private volatile CountDownLatch waiting;

  ServiceChecks(Config config) {
    this.config = config;
  }

  ServiceCheckResult check(int service) throws InterruptedException {
    if (cancelled) throw new InterruptedException();
    long start = SystemClock.elapsedRealtime();
    if (config == null)
      return new ServiceCheckResult(NAMES[service], false, UiContract.T_TEXT_032, UiContract.T_TEXT_123, 0);
    ServiceCheckResult result = service == 1 ? models(start) : speech(service, start);
    if (cancelled) throw new InterruptedException();
    return result;
  }

  private ServiceCheckResult models(long start) {
    try {
      Request request;
      if (ApiMode.isAgentPlan(config.apiMode)) {
        JSONObject payload =
            new JSONObject()
                .put("model", config.model)
                .put("input", "1")
                .put("max_output_tokens", 1);
        request =
            new Request.Builder()
                .url(ApiMode.arkResponsesUrl(config.apiMode))
                .header("Authorization", "Bearer " + config.llmApiKey)
                .post(
                    RequestBody.create(
                        MediaType.parse("application/json; charset=utf-8"), payload.toString()))
                .build();
      } else {
        request =
            new Request.Builder()
                .url(ApiMode.arkModelsUrl(config.apiMode))
                .header("Authorization", "Bearer " + config.llmApiKey)
                .get()
                .build();
      }
      call = client.newCall(request);
      if (cancelled) call.cancel();
      try (Response response = call.execute()) {
        int code = response.code();
        boolean ok = response.isSuccessful();
        String apiCode = ok ? "" : ServiceCheckResult.extractErrorCode(readSnippet(response));
        return result(
            1,
            ok,
            ok ? UiContract.T_TEXT_049 : ServiceCheckResult.httpError(code),
            ok ? UiContract.T_TEXT_062 : ServiceCheckResult.httpDetail(code, apiCode),
            ok ? "" : Integer.toString(code),
            start);
      }
    } catch (Exception e) {
      return result(1, false, ServiceCheckResult.networkError(e), UiContract.T_TEXT_126, "", start);
    } finally {
      call = null;
    }
  }

  private static String readSnippet(Response response) {
    if (response == null) return "";
    ResponseBody body = response.body();
    if (body == null) return "";
    try {
      String text = body.string();
      return text.length() > 2048 ? text.substring(0, 2048) : text;
    } catch (IOException ignored) {
      return "";
    }
  }

  private ServiceCheckResult speech(final int service, final long start)
      throws InterruptedException {
    final boolean tts = service == 2;
    final CountDownLatch done = new CountDownLatch(1);
    final AtomicReference<ServiceCheckResult> outcome = new AtomicReference<>();
    waiting = done;
    Request.Builder request =
        new Request.Builder()
            .url(
                tts
                    ? ApiMode.ttsUrl(config.apiMode)
                    : ApiMode.asrUrl(config.apiMode))
            .header("X-Api-Key", config.speechApiKey)
            .header("X-Api-Resource-Id", tts ? "seed-tts-2.0" : "volc.seedasr.sauc.duration");
    if (tts) request.header("X-Api-Connect-Id", UUID.randomUUID().toString());
    else
      request
          .header("X-Api-Request-Id", UUID.randomUUID().toString())
          .header("X-Api-Sequence", "-1");
    socket =
        client.newWebSocket(
            request.build(),
            new WebSocketListener() {
              void finish(ServiceCheckResult value) {
                if (outcome.compareAndSet(null, value)) done.countDown();
              }

              public void onOpen(WebSocket ws, Response response) {
                if (cancelled) {
                  ws.cancel();
                  return;
                }
                try {
                  byte[] initFrame =
                      tts
                          ? Protocol.tts(1, "", "{}")
                          : Protocol.asr(
                              "{\"audio\":{\"format\":\"pcm\",\"codec\":\"raw\",\"rate\":16000,\"bits\":16,\"channel\":1},\"request\":{\"model_name\":\"bigmodel\"}}"
                                  .getBytes(Protocol.UTF8),
                              false,
                              false);
                  if (!ws.send(ByteString.of(initFrame)))
                    finish(
                        result(service, false, UiContract.T_TEXT_138, UiContract.T_TEXT_132, "", start));
                } catch (IOException e) {
                  finish(
                      result(service, false, UiContract.T_TEXT_141, UiContract.T_TEXT_132, "", start));
                }
              }

              public void onMessage(WebSocket ws, ByteString bytes) {
                try {
                  if (bytes.size() > 65536) throw new IOException();
                  Protocol.Frame frame = Protocol.decode(bytes.toByteArray(), !tts);
                  if (!tts) {
                    if (frame.error != 0) {
                      String apiCode =
                          ServiceCheckResult.extractErrorCode(new String(frame.body, Protocol.UTF8));
                      finish(
                          result(
                              service,
                              false,
                              ServiceCheckResult.speechFrameMessage(frame.error, apiCode),
                              ServiceCheckResult.speechFrameDetail(frame.error, apiCode),
                              Integer.toString(frame.error),
                              start));
                    } else {
                      finish(
                          result(service, true, UiContract.T_TEXT_139, UiContract.T_TEXT_064, "", start));
                    }
                    return;
                  }
                  if (frame.error != 0 || frame.event == 51) {
                    int codeNum = frame.error != 0 ? frame.error : frame.event;
                    String apiCode =
                        ServiceCheckResult.extractErrorCode(new String(frame.body, Protocol.UTF8));
                    finish(
                        result(
                            service,
                            false,
                            ServiceCheckResult.speechFrameMessage(codeNum, apiCode),
                            ServiceCheckResult.speechFrameDetail(codeNum, apiCode),
                            Integer.toString(codeNum),
                            start));
                  } else if (frame.event == 50)
                    finish(result(service, true, UiContract.T_TEXT_139, UiContract.T_TEXT_063, "", start));
                  else finish(result(service, false, UiContract.T_TEXT_020, UiContract.T_TEXT_132, "", start));
                } catch (IOException e) {
                  finish(result(service, false, UiContract.T_TEXT_020, UiContract.T_TEXT_132, "", start));
                }
              }

              public void onMessage(WebSocket ws, String text) {
                String apiCode = ServiceCheckResult.extractErrorCode(text);
                finish(
                    result(
                        service,
                        false,
                        UiContract.T_TEXT_020,
                        apiCode.isEmpty() ? UiContract.T_TEXT_125 : ServiceCheckResult.shortenCode(apiCode),
                        "",
                        start));
              }

              public void onFailure(WebSocket ws, Throwable error, Response response) {
                if (response == null) {
                  finish(
                      result(
                          service,
                          false,
                          ServiceCheckResult.networkError(error),
                          UiContract.T_TEXT_126,
                          "",
                          start));
                } else {
                  int status = response.code();
                  String apiCode = ServiceCheckResult.extractErrorCode(readSnippet(response));
                  finish(
                      result(
                          service,
                          false,
                          ServiceCheckResult.httpError(status),
                          ServiceCheckResult.httpDetail(status, apiCode),
                          Integer.toString(status),
                          start));
                }
              }

              public void onClosing(WebSocket ws, int code, String reason) {
                ws.close(code, null);
                finish(
                    result(
                        service,
                        false,
                        UiContract.T_TEXT_058,
                        code > 0 ? "WS " + code : UiContract.T_TEXT_132,
                        code > 0 ? Integer.toString(code) : "",
                        start));
              }
            });
    try {
      if (cancelled) {
        socket.cancel();
        throw new InterruptedException();
      }
      if (!done.await(12, TimeUnit.SECONDS))
        return result(service, false, UiContract.T_TEXT_142, UiContract.T_TEXT_126, start);
      if (cancelled) throw new InterruptedException();
      ServiceCheckResult result = outcome.get();
      return result == null ? result(service, false, UiContract.T_TEXT_075, "", start) : result;
    } finally {
      socket.cancel();
      socket = null;
      waiting = null;
    }
  }

  private ServiceCheckResult result(
      int service, boolean success, String message, String detail, long start) {
    return result(service, success, message, detail, "", start);
  }

  private ServiceCheckResult result(
      int service, boolean success, String message, String detail, String code, long start) {
    return new ServiceCheckResult(
        NAMES[service], success, message, detail, code, SystemClock.elapsedRealtime() - start);
  }

  public void close() {
    cancelled = true;
    final Call current = call;
    final WebSocket ws = socket;
    CountDownLatch latch = waiting;
    if (latch != null) latch.countDown();
    SpeechEngine.runNetworkCleanup(
        "neotalkie-checks-close",
        new Runnable() {
          public void run() {
            if (current != null) current.cancel();
            if (ws != null) ws.cancel();
            client.dispatcher().cancelAll();
            client.connectionPool().evictAll();
            client.dispatcher().executorService().shutdown();
          }
        });
  }
}
