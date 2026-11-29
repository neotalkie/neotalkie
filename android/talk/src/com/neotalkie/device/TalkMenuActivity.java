package com.neotalkie.device;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.*;
import android.graphics.*;
import android.media.AudioManager;
import android.net.*;
import android.net.wifi.*;
import android.os.*;
import android.view.*;
import java.util.*;
import java.util.concurrent.*;

/** Small native, keyboard-first status pages. Network checks run only on explicit selection. */
public final class TalkMenuActivity extends Activity {
  static final String EXTRA_NOTICE_GATE = "notice_gate";
  private static final int MENU_NOTICE = 2;
  private static final String[] MENU_ITEMS = { UiContract.MENU[0], UiContract.MENU[1], "使用须知" };
  private static final String NOTICE_AGREE = "MENU 同意";
  private static final String NOTICE_EXIT = "EXIT 退出";
  private final Handler main = new Handler();
  private final ArrayList<Page> pages = new ArrayList<>();
  private Panel panel;
  private StatusStrip strip;
  private VolumeStrip volume;
  private int page, generation, networkPageCount;
  private boolean running, menu = true, noticeGate;
  private int selected;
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
    panel = new Panel();
    strip = new StatusStrip(this, panel);
    volume = new VolumeStrip(this, panel);
    setContentView(panel);
    if (getIntent().getBooleanExtra(EXTRA_NOTICE_GATE, false)) {
      noticeGate = true;
      openNoticePages();
    }
  }

  private void openNoticePages() {
    pages.clear();
    final Paint measure = new Paint(Paint.ANTI_ALIAS_FLAG);
    measure.setTextSize(UiContract.STATUS_ROW_FONT);
    List<TalkNotice.Page> wrapped =
        TalkNotice.paginate(
            (text, start, end) -> measure.breakText(text, start, end, true, 144f, null), 3);
    for (TalkNotice.Page p : wrapped) pages.add(new Page(p.title, p.lines));
    menu = false;
    showPages();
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
    if (!noticeGate) PttNavigation.resume(this);
  }

  protected void onPause() {
    if (!noticeGate) PttNavigation.pause(this);
    strip.stop();
    volume.hide();
    if (running) {
      cancelChecks();
      pages.set(0, new Page(UiContract.T_NETWORK_TEST, UiContract.T_TEXT_075));
    }
    super.onPause();
  }

  protected void onDestroy() {
    cancelChecks();
    main.removeCallbacksAndMessages(null);
    super.onDestroy();
  }

  private void activate() {
    if (noticeGate) {
      agreeNotice();
      return;
    }
    if (!menu) return;
    if (selected == UiContract.MENU_NETWORK) startActivity(new Intent(this, ServiceStatusActivity.class));
    else if (selected == MENU_NOTICE) openNoticePages();
    else DeviceRoutes.open(this, DeviceRoutes.LAUNCHER, "StatusActivity", "device");
  }

  private void showPages() {
    page = 0;
    panel.invalidate();
  }

  private void cancelChecks() { running = false; }

  private void move(int delta) {
    if (menu) selected = UiContract.menuSelection(selected, delta, MENU_ITEMS.length);
    else if (!pages.isEmpty()) page = (page + delta + pages.size()) % pages.size();
    panel.invalidate();
  }

  public void onBackPressed() {
    cancelChecks();
    if (noticeGate) {
      setResult(RESULT_CANCELED);
      finish();
      return;
    }
    if (menu) finish();
    else { menu = true; page = 0; panel.invalidate(); }
  }

  public boolean dispatchKeyEvent(KeyEvent event) {
    if (!noticeGate && PttNavigation.key(this, event)) return true;
    if (volume.handleKey(event, false)) return true;
    int key = event.getKeyCode();
    boolean down = event.getAction() == KeyEvent.ACTION_DOWN;
    if (key == KeyEvent.KEYCODE_BACK) {
      if (down && event.getRepeatCount() == 0) onBackPressed();
      return true;
    }
    if (SystemClock.elapsedRealtime() < acceptKeysAfter) return true;
    if (key == KeyEvent.KEYCODE_DPAD_CENTER || key == KeyEvent.KEYCODE_ENTER || key == KeyEvent.KEYCODE_MENU) {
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
      paint.setTextSize(UiContract.STATUS_HINT_FONT);
      return UiContract.RIGHT - paint.measureText(noticeGate ? NOTICE_EXIT : UiContract.T_STATUS_EXIT_KEY);
    }

    protected void onDraw(Canvas c) {
      c.save();
      c.scale(getWidth() / 160f, getHeight() / 128f);
      c.drawColor(UiContract.C_BG);
      strip.draw(c);
      String nextCounter = "";
      if (menu) {
        int first = selected / UiContract.MENU_VISIBLE_ROWS * UiContract.MENU_VISIBLE_ROWS;
        for (int row=0; row<UiContract.MENU_VISIBLE_ROWS && first+row<MENU_ITEMS.length; row++) {
          if (selected == first+row) {
            paint.setColor(UiContract.C_SELECTION);
            c.drawRect(UiContract.LEFT,UiContract.MENU_TOP+row*UiContract.MENU_ROW_HEIGHT,
                UiContract.RIGHT,UiContract.MENU_TOP+(row+1)*UiContract.MENU_ROW_HEIGHT,paint);
          }
          text(c,MENU_ITEMS[first+row],UiContract.MENU_TEXT_X,
              UiContract.MENU_BASELINE+row*UiContract.MENU_ROW_HEIGHT,UiContract.MENU_FONT,
              selected == first+row ? UiContract.C_WHITE : UiContract.C_INK,UiContract.RIGHT-UiContract.MENU_TEXT_X);
        }
        if (MENU_ITEMS.length > UiContract.MENU_VISIBLE_ROWS)
          nextCounter = (first / UiContract.MENU_VISIBLE_ROWS + 1) + "/" +
              ((MENU_ITEMS.length+UiContract.MENU_VISIBLE_ROWS-1)/UiContract.MENU_VISIBLE_ROWS);
      } else if (!pages.isEmpty()) {
        Page current = pages.get(page);
        text(c, current.title, UiContract.STATUS_TITLE_X, UiContract.STATUS_TITLE_Y, UiContract.STATUS_TITLE_FONT, UiContract.C_PAGE_TITLE, 116);
        for (int row = 0; row < Math.min(3, current.lines.length); row++)
          text(c, current.lines[row], UiContract.STATUS_TITLE_X, UiContract.STATUS_ROW_Y + row * UiContract.STATUS_ROW_HEIGHT, UiContract.STATUS_ROW_FONT, UiContract.C_INK, 144);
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
      c.drawRect(0, UiContract.STATUS_FOOTER_TOP, UiContract.WIDTH, UiContract.STATUS_FOOTER_TOP + 1, paint);
      if (noticeGate) {
        text(c, NOTICE_AGREE, UiContract.STATUS_HINT_X, UiContract.STATUS_FOOTER_Y,
            UiContract.STATUS_HINT_FONT, UiContract.C_INK, UiContract.STATUS_HINT_EXIT_X - UiContract.STATUS_HINT_X);
      } else if (menu) {
        text(c,UiContract.T_MENU_ENTER,UiContract.STATUS_HINT_X,UiContract.STATUS_FOOTER_Y,
            UiContract.STATUS_HINT_FONT,UiContract.C_INK,UiContract.STATUS_HINT_EXIT_X-UiContract.STATUS_HINT_X);
      } else {
        c.drawBitmap(PixelArt.PAGE_ARROWS, UiContract.STATUS_HINT_X, UiContract.STATUS_ARROW_Y, null);
        text(c, UiContract.T_STATUS_PAGE_KEYS,
            UiContract.STATUS_HINT_TEXT_X, UiContract.STATUS_FOOTER_Y, UiContract.STATUS_HINT_FONT,
            UiContract.C_INK, UiContract.STATUS_HINT_EXIT_X - UiContract.STATUS_HINT_X);
      }
      text(c, noticeGate ? NOTICE_EXIT : UiContract.T_STATUS_EXIT_KEY,
          exitLeft(),
          UiContract.STATUS_FOOTER_Y, UiContract.STATUS_HINT_FONT, UiContract.C_INK,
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
          else if (menu || noticeGate) activate();
          else move(x < (UiContract.STATUS_HINT_X + UiContract.STATUS_HINT_EXIT_X) / 2f ? -1 : 1);
        } else if (menu && y >= UiContract.MENU_TOP && y < UiContract.STATUS_FOOTER_TOP) {
          int item = selected / UiContract.MENU_VISIBLE_ROWS * UiContract.MENU_VISIBLE_ROWS + (int)((y-UiContract.MENU_TOP)/UiContract.MENU_ROW_HEIGHT);
          if(item < MENU_ITEMS.length) { selected=item; activate(); }
        } else if (noticeGate) {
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
