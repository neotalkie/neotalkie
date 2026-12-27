package android.media;

import android.os.IBinder;

/** Android 5.1 service signature used by the mx_b5 adapter. */
public interface IAudioService {
  boolean isStreamMute(int stream);
  void setStreamMute(int stream, boolean mute, IBinder owner);
}
