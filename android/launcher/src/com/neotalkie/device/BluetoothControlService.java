package com.neotalkie.device;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.*;
import android.util.Log;
import java.util.HashMap;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;

/** Signature-protected, single writer for the system adapter, name and ROM properties. */
public final class BluetoothControlService extends Service
    implements BluetoothArbiter.Port<BluetoothControlService.Client> {
  private static final Executor HARDWARE = Executors.newSingleThreadExecutor();
  private final Handler main = new Handler(Looper.getMainLooper());
  private final Messenger inbox = new Messenger(new Handler(Looper.getMainLooper(), this::receive));
  private final HashMap<IBinder, Client> clients = new HashMap<>();
  private final BluetoothArbiter<Client> arbiter = new BluetoothArbiter<>(this);
  private boolean busy, destroyed;

  static void recover(Context context) {
    context.startService(new Intent(context, BluetoothControlService.class).setAction("recover"));
  }

  final class Client implements IBinder.DeathRecipient {
    final Messenger reply;
    final boolean speaker;
    final String name;

    Client(Message msg) {
      reply = msg.replyTo;
      speaker = msg.getData().getBoolean("speaker");
      name = msg.getData().getString("name", "");
    }

    public void binderDied() { main.post(() -> release(this)); }

    void send(int what, String reason) {
      Message response = Message.obtain(null, what);
      if (reason != null) response.getData().putString("reason", reason);
      try { reply.send(response); }
      catch (RemoteException e) { binderDied(); }
    }
  }

  public IBinder onBind(Intent intent) { return inbox.getBinder(); }

  public int onStartCommand(Intent intent, int flags, int id) {
    if (intent == null || "recover".equals(intent.getAction())) {
      busy = true;
      arbiter.recover();
    }
    if (!busy) stopSelf(id);
    return START_STICKY;
  }

  private boolean receive(Message msg) {
    if (destroyed || msg.replyTo == null) return true;
    IBinder key = msg.replyTo.getBinder();
    Client existing = clients.get(key);
    if (msg.what == BluetoothLease.RELEASE) {
      if (existing != null) release(existing);
    } else if (msg.what == BluetoothLease.REQUEST && existing == null) {
      Client client = new Client(msg);
      try { key.linkToDeath(client, 0); }
      catch (RemoteException dead) { return true; }
      clients.put(key, client);
      // Remain alive after the last unbind until hardware restoration has settled.
      if (!busy) startService(new Intent(this, BluetoothControlService.class));
      busy = true;
      arbiter.acquire(client, msg.getData().getLong("time"));
    }
    return true;
  }

  private void forget(Client client) {
    IBinder key = client.reply.getBinder();
    if (clients.get(key) != client) return;
    clients.remove(key);
    key.unlinkToDeath(client, 0);
  }

  private void release(Client client) {
    if (destroyed) return;
    forget(client);
    arbiter.release(client);
  }

  public void apply(BluetoothArbiter.Job<Client> job) {
    String mode = job.target == null ? "idle" : job.target.speaker ? "speaker" : "ble";
    Log.i("NeoBluetooth", "transition " + mode);
    HARDWARE.execute(() -> {
      String failure = null;
      BleGuard guard = new BleGuard(code -> Log.i("NeoBleStep", code));
      guard.begin(BleGuard.Step.APPLY);
      try {
        Client target = job.target;
        BluetoothHardware.apply(getApplicationContext(), target != null && target.speaker,
            target == null ? null : target.name);
      } catch (Exception e) {
        guard.failure(BleGuard.Step.APPLY, e);
        Log.w("NeoBluetooth", "Adapter transition failed");
        failure = "蓝牙切换失败，请重试";
      }
      if (failure == null) {
        guard.done(BleGuard.Step.APPLY);
        Log.i("NeoBluetooth", "verified " + mode);
      }
      final String result = failure;
      main.post(() -> { if (!destroyed) arbiter.complete(job, result); });
    });
  }

  public void revoke(Client client) { client.send(BluetoothLease.LOST, "蓝牙已切换模式"); }
  public void grant(Client client) { client.send(BluetoothLease.GRANTED, null); }
  public void reject(Client client, String reason) {
    forget(client);
    client.send(BluetoothLease.LOST, reason);
  }
  public void idle() {
    busy = false;
    stopSelf();
  }

  public void onDestroy() {
    destroyed = true;
    for (Client client : clients.values()) client.reply.getBinder().unlinkToDeath(client, 0);
    clients.clear();
    super.onDestroy();
  }
}
