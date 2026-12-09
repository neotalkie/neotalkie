package com.neotalkie.device;

import android.app.Activity;
import android.graphics.*;
import android.media.AudioManager;
import android.os.*;
import android.view.*;
import java.util.*;

/** First-launch usage notice gate for Talk. */
public final class TalkMenuActivity extends Activity {
  static final String EXTRA_NOTICE_GATE = "notice_gate";
  private static final String NOTICE_AGREE = "MENU 同意";
  private static final String NOTICE_EXIT = "EXIT 退出";
  private final ArrayList<Page> pages = new ArrayList<>();
  private Panel panel;
  private StatusStrip strip;
  private VolumeStrip volume;
  private int page;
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
    panel = new Panel();
    strip = new StatusStrip(this, panel);
    volume = new VolumeStrip(this, panel);
    RadioContent.set(this, panel);
    openNoticePages();
  }

  private void openNoticePages() {
    pages.clear();
    final Paint measure = new Paint(Paint.ANTI_ALIAS_FLAG);
    measure.setTextSize(UiContract.STATUS_ROW_FONT);
    List<TalkNotice.Page> wrapped =
        TalkNotice.paginate(
            (text, start, end) -> measure.breakText(text, start, end, true, 144f, null), 3);
    for (TalkNotice.Page p : wrapped) pages.add(new Page(p.title, p.lines));
    page = 0;
    panel.invalidate();
  }

  private void agreeNotice() {
    TalkNotice.accept(this);
    setResult(RESULT_OK);
    finish();
  }

  protected void onResume() {
    super.onResume();
    acceptKeysAfter =
        SystemClock.elapsedRealtime() + 350; // Ignore the opening key's ROM duplicate.
    strip.start();
  }

  protected void onPause() {
    strip.stop();
    volume.hide();
    super.onPause();
  }

  private void move(int delta) {
    if (!pages.isEmpty()) {
      page = (page + delta + pages.size()) % pages.size();
      panel.invalidate();
    }
  }

  public void onBackPressed() {
    setResult(RESULT_CANCELED);
    finish();
  }

  public boolean dispatchKeyEvent(KeyEvent event) {
    if (volume.handleKey(event, false)) return true;
    LogicalAction action = DeviceKeys.resolve(event);
    if (DeviceKeys.handleHome(this, event, action, false, true)) return true;
    if (action == LogicalAction.SWALLOW || action == LogicalAction.PTT) return true;
    boolean down = event.getAction() == KeyEvent.ACTION_DOWN;
    if (action == LogicalAction.ESCAPE) {
      if (down && event.getRepeatCount() == 0) onBackPressed();
      return true;
    }
    if (SystemClock.elapsedRealtime() < acceptKeysAfter) return true;
    if (action == LogicalAction.ENTER) {
      if (down && event.getRepeatCount() == 0) agreeNotice();
      return true;
    }
    int delta =
        action == LogicalAction.NAV_UP || action == LogicalAction.NAV_LEFT
            ? -1
            : action == LogicalAction.NAV_DOWN || action == LogicalAction.NAV_RIGHT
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
      super(TalkMenuActivity.this);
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
      return KeyHintBar.rightLeft(paint, NOTICE_EXIT, UiContract.RIGHT, UiContract.STATUS_HINT_FONT);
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
              UiContract.C_INK,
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
      KeyHintBar.drawLeft(
          c,
          paint,
          NOTICE_AGREE,
          UiContract.STATUS_HINT_X,
          UiContract.STATUS_FOOTER_Y,
          UiContract.STATUS_HINT_FONT,
          UiContract.C_INK,
          UiContract.STATUS_HINT_EXIT_X - UiContract.STATUS_HINT_X);
      KeyHintBar.drawRight(
          c,
          paint,
          NOTICE_EXIT,
          UiContract.RIGHT,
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
          else agreeNotice();
        } else {
          move(1);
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
