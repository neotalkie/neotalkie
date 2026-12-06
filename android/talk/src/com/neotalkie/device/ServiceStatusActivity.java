package com.neotalkie.device;

import android.app.Activity;
import android.graphics.*;
import android.media.AudioManager;
import android.os.*;
import android.view.*;
import java.util.*;
import java.util.concurrent.*;

/** Native, keyboard-first voice service diagnostics (ASR / LLM / TTS handshake checks). */
public final class ServiceStatusActivity extends Activity {
  private static final int[] ALL_SERVICES = new int[] {0, 1, 2};
  private final Handler main = new Handler();
  private final ExecutorService worker = Executors.newSingleThreadExecutor();
  private final ArrayList<Page> pages = new ArrayList<>();
  private final ArrayList<ServiceCheckResult> results = new ArrayList<>();
  private Panel panel;
  private StatusStrip strip;
  private VolumeStrip volume;
  private Config config;
  private ServiceChecks checks;
  private int page, generation;
  private boolean running;
  private String checking = "";
  private long acceptKeysAfter;

  private static final class Page {
    final String title;
    final String[] lines;

    Page(String title, String... lines) {
      this.title = title;
      this.lines = lines;
    }
  }

  public void onCreate(Bundle saved) {
    super.onCreate(saved);
    getWindow()
        .setFlags(
            WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);
    setVolumeControlStream(AudioManager.STREAM_MUSIC);
    reloadConfig();
    panel = new Panel();
    strip = new StatusStrip(this, panel);
    volume = new VolumeStrip(this, panel);
    setContentView(panel);
    startChecks();
  }

  private void reloadConfig() {
    config = null;
    try {
      config = new Config(this);
    } catch (Exception ignored) {
    }
  }

  private void startChecks() {
    reloadConfig();
    pages.clear();
    pages.add(new Page(UiContract.T_NETWORK_TEST, UiContract.T_TEXT_083));
    page = 0;
    runChecks(ALL_SERVICES);
  }

  protected void onResume() {
    super.onResume();
    acceptKeysAfter =
        SystemClock.elapsedRealtime() + 350; // Ignore the opening key's ROM duplicate.
    strip.start();
    PttNavigation.resume(this);
  }

  protected void onPause() {
    PttNavigation.pause(this);
    strip.stop();
    volume.hide();
    if (running) {
      cancelChecks();
      pages.clear();
      pages.add(new Page(UiContract.T_NETWORK_TEST, UiContract.T_TEXT_075));
      page = 0;
      panel.invalidate();
    }
    super.onPause();
  }

  protected void onDestroy() {
    cancelChecks();
    worker.shutdownNow();
    main.removeCallbacksAndMessages(null);
    super.onDestroy();
  }

  private void activate() {
    if (!running) startChecks();
  }

  private void runChecks(final int[] services) {
    cancelChecks();
    final int run = ++generation;
    final ServiceChecks task = new ServiceChecks(config);
    checks = task;
    results.clear();
    running = true;
    ScreenPower.busy(this, true);
    checking = ServiceChecks.NAMES[services[0]];
    updateCheckingPage();
    worker.execute(
        new Runnable() {
          public void run() {
            try {
              for (final int service : services) {
                main.post(
                    new Runnable() {
                      public void run() {
                        if (generation != run) return;
                        checking = ServiceChecks.NAMES[service];
                        updateCheckingPage();
                      }
                    });
                final ServiceCheckResult result = task.check(service);
                main.post(
                    new Runnable() {
                      public void run() {
                        if (generation != run) return;
                        results.add(result);
                      }
                    });
              }
              main.post(
                  new Runnable() {
                    public void run() {
                      if (generation != run) return;
                      checks = null;
                      running = false;
                      ScreenPower.busy(ServiceStatusActivity.this, false);
                      resultPages();
                      panel.invalidate();
                    }
                  });
            } catch (InterruptedException ignored) {
              Thread.currentThread().interrupt();
            } catch (Exception ignored) {
              main.post(
                  new Runnable() {
                    public void run() {
                      if (generation != run) return;
                      checks = null;
                      running = false;
                      ScreenPower.busy(ServiceStatusActivity.this, false);
                      pages.clear();
                      pages.add(
                          new Page(
                              UiContract.T_TEXT_076,
                              UiContract.T_TEXT_140,
                              UiContract.T_TEXT_126,
                              UiContract.T_TEXT_018));
                      page = 0;
                      panel.invalidate();
                    }
                  });
            } finally {
              task.close();
            }
          }
        });
  }

  private void updateCheckingPage() {
    pages.clear();
    pages.add(new Page(UiContract.T_NETWORK_TEST, checking, UiContract.T_TEXT_083, UiContract.T_TEXT_012));
    page = 0;
    panel.invalidate();
  }

  private void cancelChecks() {
    running = false;
    ScreenPower.busy(ServiceStatusActivity.this, false);
    generation++;
    if (checks != null) checks.close();
    checks = null;
  }

  private void resultPages() {
    pages.clear();
    ArrayList<String> summary = new ArrayList<>();
    for (ServiceCheckResult r : results)
      summary.add(r.name + (r.success ? UiContract.T_TEXT_004 : UiContract.T_TEXT_003));
    pages.add(new Page(UiContract.T_TEXT_077, summary.toArray(new String[0])));
    for (ServiceCheckResult r : results)
      pages.add(new Page(r.name, r.message, UiContract.T_TEXT_109 + r.elapsedMs + " ms", r.detail));
    page = 0;
  }

  private void move(int delta) {
    if (!pages.isEmpty()) {
      page = (page + delta + pages.size()) % pages.size();
      panel.invalidate();
    }
  }

  public void onBackPressed() {
    cancelChecks();
    finish();
  }

  public boolean dispatchKeyEvent(KeyEvent event) {
    if (PttNavigation.key(this, event)) return true;
    if (volume.handleKey(event, false)) return true;
    int key = event.getKeyCode();
    boolean down = event.getAction() == KeyEvent.ACTION_DOWN;
    if (key == KeyEvent.KEYCODE_BACK) {
      if (down && event.getRepeatCount() == 0) onBackPressed();
      return true;
    }
    if (SystemClock.elapsedRealtime() < acceptKeysAfter) return true;
    if (key == KeyEvent.KEYCODE_DPAD_CENTER
        || key == KeyEvent.KEYCODE_ENTER
        || key == KeyEvent.KEYCODE_MENU) {
      if (down && event.getRepeatCount() == 0) activate();
      return true;
    }
    int delta =
        key == KeyEvent.KEYCODE_DPAD_UP
                || key == KeyEvent.KEYCODE_DPAD_LEFT
                || key == KeyEvent.KEYCODE_F7
            ? -1
            : key == KeyEvent.KEYCODE_DPAD_DOWN
                    || key == KeyEvent.KEYCODE_DPAD_RIGHT
                    || key == KeyEvent.KEYCODE_F8
                ? 1
                : 0;
    if (delta != 0) {
      if (down && event.getRepeatCount() == 0) move(delta);
      return true;
    }
    return super.dispatchKeyEvent(event);
  }

  final class Panel extends View {
    final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    String counter = "";
    Bitmap counterImage;
    float downY;

    Panel() {
      super(ServiceStatusActivity.this);
      setFocusable(true);
    }

    void text(Canvas c, String s, float x, float y, int size, int color, int width) {
      paint.setTextSize(size);
      paint.setColor(color);
      if (paint.measureText(s) > width) {
        int end = paint.breakText(s, true, width - paint.measureText("…"), null);
        s = s.substring(0, end) + "…";
      }
      c.drawText(s, x, y, paint);
    }

    float exitLeft() {
      paint.setTextSize(UiContract.STATUS_HINT_FONT);
      return UiContract.RIGHT - paint.measureText(UiContract.T_STATUS_EXIT_KEY);
    }

    protected void onDraw(Canvas c) {
      c.save();
      c.scale(getWidth() / 160f, getHeight() / 128f);
      c.drawColor(UiContract.C_BG);
      strip.draw(c);
      String nextCounter = "";
      if (!pages.isEmpty()) {
        Page current = pages.get(page);
        text(
            c,
            current.title,
            UiContract.STATUS_TITLE_X,
            UiContract.STATUS_TITLE_Y,
            UiContract.STATUS_TITLE_FONT,
            UiContract.C_PAGE_TITLE,
            116);
        for (int row = 0; row < Math.min(3, current.lines.length); row++)
          text(
              c,
              current.lines[row],
              UiContract.STATUS_TITLE_X,
              UiContract.STATUS_ROW_Y + row * UiContract.STATUS_ROW_HEIGHT,
              UiContract.STATUS_ROW_FONT,
              running && page == 0 && row == 0 ? UiContract.C_CHECKING : UiContract.C_INK,
              144);
        if (pages.size() > 1) nextCounter = (page + 1) + "/" + pages.size();
      }
      if (!nextCounter.equals(counter)) {
        counter = nextCounter;
        counterImage = counter.isEmpty() ? null : PixelArt.numbers(counter, 2, UiContract.C_ACCENT);
      }
      if (counterImage != null) c.drawBitmap(counterImage, 154 - counterImage.getWidth(), 34, null);
      paint.setColor(UiContract.C_WAIT_BG);
      c.drawRect(0, UiContract.STATUS_FOOTER_TOP, UiContract.WIDTH, UiContract.HEIGHT, paint);
      paint.setColor(UiContract.C_WAIT_EDGE);
      c.drawRect(
          0, UiContract.STATUS_FOOTER_TOP, UiContract.WIDTH, UiContract.STATUS_FOOTER_TOP + 1, paint);
      if (!running) {
        text(
            c,
            UiContract.T_SERVICE_RETEST_KEY,
            UiContract.STATUS_HINT_X,
            UiContract.STATUS_FOOTER_Y,
            UiContract.STATUS_HINT_FONT,
            UiContract.C_INK,
            UiContract.STATUS_HINT_EXIT_X - UiContract.STATUS_HINT_X);
      }
      text(
          c,
          UiContract.T_STATUS_EXIT_KEY,
          exitLeft(),
          UiContract.STATUS_FOOTER_Y,
          UiContract.STATUS_HINT_FONT,
          UiContract.C_INK,
          UiContract.WIDTH - UiContract.STATUS_HINT_EXIT_X);
      volume.draw(c);
      c.restore();
    }

    public boolean onTouchEvent(MotionEvent event) {
      float x = event.getX() * 160f / getWidth(), y = event.getY() * 128f / getHeight();
      if (event.getAction() == MotionEvent.ACTION_DOWN) {
        downY = y;
        return true;
      }
      if (event.getAction() == MotionEvent.ACTION_UP) {
        if (Math.abs(y - downY) > 20) move(y < downY ? 1 : -1);
        else if (y >= UiContract.STATUS_FOOTER_TOP) {
          if (x >= exitLeft()) onBackPressed();
          else if (!running) activate();
        }
        performClick();
        return true;
      }
      return true;
    }

    public boolean performClick() {
      super.performClick();
      return true;
    }
  }
}
