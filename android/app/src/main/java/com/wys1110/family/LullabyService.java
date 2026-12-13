package com.wys1110.family;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaDataSource;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

/** Only an explicit widget selection starts playback. Interruptions never auto-resume. */
public final class LullabyService extends Service {
    private static final String CHANNEL = "family_lullaby";
    private static volatile String playing = "";
    private static final AudioAttributes MUSIC = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
    private MediaPlayer player;
    private MediaSession session;
    private AudioManager audio;
    private AudioFocusRequest focus;
    private AudioManager.OnAudioFocusChangeListener listener;
    private boolean registered;
    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) stopSelf();
        }
    };

    static String current(Context context) { return playing; }

    static void control(Context context, String action) {
        Intent request = new Intent(context, LullabyService.class).setAction(action);
        try {
            if ("stop".equals(action)) {
                context.stopService(request);
                CareWidget.refresh(context);
            } else if (track(action)) {
                if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(request);
                else context.startService(request);
            }
        } catch (RuntimeException unavailable) { failed(context); }
    }

    private static boolean track(String action) { return "rain".equals(action) || "waves".equals(action); }

    private static void failed(Context context) {
        Context app = context.getApplicationContext();
        new Handler(Looper.getMainLooper()).post(() ->
            Toast.makeText(app, "자장가를 재생할 수 없어요.", Toast.LENGTH_SHORT).show());
        CareWidget.refresh(app);
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (!track(action)) {
            stopSelf(startId);
            return START_NOT_STICKY;
        }
        try {
            releasePlayer();
            String title = "rain".equals(action) ? "잔잔한 빗소리" : "파도 소리";
            if (session == null) {
                session = new MediaSession(this, CHANNEL);
                session.setCallback(new MediaSession.Callback() {
                    @Override public void onPause() { stopSelf(); }
                    @Override public void onStop() { stopSelf(); }
                });
                session.setActive(true);
            }
            session.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, title).build());
            state(PlaybackState.STATE_BUFFERING);
            startForeground(2301, notification(title));
            if (!registered) {
                IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
                if (Build.VERSION.SDK_INT >= 33) registerReceiver(noisy, filter, Context.RECEIVER_NOT_EXPORTED);
                else registerReceiver(noisy, filter);
                registered = true;
            }
            MediaPlayer next = new MediaPlayer();
            player = next;
            next.setAudioAttributes(MUSIC);
            next.setDataSource(source(action));
            next.setLooping(true);
            next.setOnErrorListener((mp, what, extra) -> {
                if (player == mp) abort();
                return true;
            });
            next.setOnPreparedListener(mp -> {
                if (player != mp) return;
                try {
                    if (!acquireFocus(mp)) { abort(); return; }
                    mp.start();
                    playing = action;
                    state(PlaybackState.STATE_PLAYING);
                    CareWidget.refresh(this);
                } catch (RuntimeException error) { abort(); }
            });
            next.prepareAsync();
        } catch (IOException | RuntimeException error) { abort(); }
        return START_NOT_STICKY;
    }

    private void state(int state) {
        session.setPlaybackState(new PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_STOP)
            .setState(state, PlaybackState.PLAYBACK_POSITION_UNKNOWN, state == PlaybackState.STATE_PLAYING ? 1f : 0f)
            .build());
    }

    private Notification notification(String title) {
        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= 26) {
            getSystemService(NotificationManager.class).createNotificationChannel(
                new NotificationChannel(CHANNEL, "자장가", NotificationManager.IMPORTANCE_LOW));
            builder = new Notification.Builder(this, CHANNEL);
        } else builder = new Notification.Builder(this);
        Intent stop = new Intent(this, LullabyService.class).setAction("stop");
        PendingIntent command = PendingIntent.getService(this, 0, stop, PendingIntent.FLAG_IMMUTABLE);
        return builder.setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(title).setContentText("우리 가족 자장가")
            .setOnlyAlertOnce(true).setOngoing(true)
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0))
            .addAction(android.R.drawable.ic_media_pause, "정지", command).build();
    }

    @SuppressWarnings("deprecation")
    private boolean acquireFocus(MediaPlayer expected) {
        audio = getSystemService(AudioManager.class);
        listener = change -> {
            if (change < 0 && expected == player) stopSelf();
        };
        if (Build.VERSION.SDK_INT >= 26) {
            focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(MUSIC)
                .setWillPauseWhenDucked(true).setOnAudioFocusChangeListener(listener).build();
            return audio.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        }
        return audio.requestAudioFocus(listener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)
            == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
    }

    // Each packaged WAV is 1.1 MiB. AssetManager.open also handles compressed entries.
    private MediaDataSource source(String action) throws IOException {
        ByteArrayOutputStream data = new ByteArrayOutputStream();
        try (InputStream stream = getAssets().open("public/assets/lullaby-" + action + ".wav")) {
            byte[] buffer = new byte[16384];
            int n;
            while ((n = stream.read(buffer)) != -1) data.write(buffer, 0, n);
        }
        byte[] wav = data.toByteArray();
        return new MediaDataSource() {
            @Override public int readAt(long position, byte[] buffer, int offset, int size) {
                if (size == 0) return 0;
                if (position < 0 || position >= wav.length) return -1;
                int count = Math.min(size, wav.length - (int) position);
                System.arraycopy(wav, (int) position, buffer, offset, count);
                return count;
            }
            @Override public long getSize() { return wav.length; }
            @Override public void close() {}
        };
    }

    private void abort() {
        stopSelf();
        failed(this);
    }

    @SuppressWarnings("deprecation")
    private void releasePlayer() {
        playing = "";
        MediaPlayer old = player;
        player = null;
        if (old != null) old.release();
        if (audio != null && listener != null) {
            if (Build.VERSION.SDK_INT >= 26 && focus != null) audio.abandonAudioFocusRequest(focus);
            else audio.abandonAudioFocus(listener);
        }
        listener = null;
        focus = null;
    }

    @Override public void onDestroy() {
        releasePlayer();
        if (registered) unregisterReceiver(noisy);
        if (session != null) session.release();
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
        CareWidget.refresh(this);
    }
}
