package android.media;

public abstract class AudioManager {
  public static final int ADJUST_UNMUTE = 100;
  public static IAudioService service;
  private static IAudioService getService() { return service; }

  public abstract boolean isStreamMute(int stream);
  public abstract void setStreamVolume(int stream, int index, int flags);
  public abstract void adjustStreamVolume(int stream, int direction, int flags);
}
