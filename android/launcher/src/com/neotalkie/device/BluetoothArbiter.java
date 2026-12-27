package com.neotalkie.device;

/**
 * Single-threaded ownership protocol. T is a unique request, never a mode or package.
 * Effects are asynchronous: the port must enqueue replies, never call back inline.
 */
final class BluetoothArbiter<T> {
  interface Port<T> {
    void apply(Job<T> job);
    void revoke(T client);
    void grant(T client);
    void reject(T client, String error);
    void idle();
  }

  static final class Job<T> {
    final T target; // null restores the pre-session snapshot
    Job(T target) { this.target = target; }
  }

  private final Port<T> port;
  private long watermark = -1;
  private T owner, pending;
  private Job<T> running;
  private boolean revoking, dirty;
  private int restoreFailures;

  BluetoothArbiter(Port<T> port) { this.port = port; }

  void recover() {
    if (owner != null || pending != null || running != null) return;
    restoreFailures = 0;
    dirty = true;
    drive();
  }

  void acquire(T client, long requestedAt) {
    if (requestedAt < watermark || (requestedAt == watermark && (pending != null || owner != null))) {
      port.reject(client, "蓝牙请求已过期");
      drive();
      return;
    }
    watermark = requestedAt;
    if (pending != null) port.reject(pending, "蓝牙已切换模式");
    pending = client;
    if (owner != null && !revoking) {
      revoking = true;
      port.revoke(owner);
    }
    drive();
  }

  // RELEASE follows local cleanup. Binder death is equivalent to RELEASE.
  void release(T client) {
    if (client == pending) pending = null;
    else if (client == owner) {
      owner = null;
      revoking = false;
    } else return;
    drive();
  }

  void complete(Job<T> job, String error) {
    if (job == null || job != running) return;
    running = null;
    if (job.target == null) {
      if (error == null || ++restoreFailures >= 2) dirty = false;
    } else if (job.target == pending) {
      pending = null;
      if (error == null) {
        owner = job.target;
        port.grant(owner);
      } else {
        port.reject(job.target, error);
      }
    }
    drive();
  }

  private void drive() {
    if (running != null || owner != null) return;
    if (pending != null) {
      dirty = true;
      restoreFailures = 0;
    } else if (!dirty || restoreFailures >= 2) {
      port.idle();
      return;
    }
    running = new Job<>(pending);
    port.apply(running);
  }
}
