package com.wys1110.family;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.graphics.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import android.widget.Toast;
import java.io.*;
import java.nio.ByteBuffer;
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;
import com.wys1110.family.NativeDiaryData.Entry;

public final class NativeDiaryFilm extends Service {
    private static final String CHANNEL = "diary-film", CANCEL = "cancel";
    private static final int NOTICE = 31881;
    // Process-local only. Never put diary text, credentials or photos into a service intent.
    private static final AtomicReference<Job> pending = new AtomicReference<>();
    private Thread worker;
    private Job running;
    private volatile boolean cancelled;

    private static final class Job {
        final String token = UUID.randomUUID().toString();
        final NativeDiaryData data;
        final List<Entry> entries;
        final Uri uri;
        final String heading;
        Job(NativeDiaryData data, List<Entry> entries, Uri uri, String heading) {
            this.data = data;
            this.entries = new ArrayList<>(entries);
            this.uri = uri;
            this.heading = heading;
        }
    }

    static boolean start(Context context, NativeDiaryData data, List<Entry> entries, Uri uri, String heading) {
        Job job = new Job(data,entries,uri,heading);
        if (!pending.compareAndSet(null,job)) return false;
        try {
            Intent intent = new Intent(context,NativeDiaryFilm.class).setAction(job.token);
            if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent);
            else context.startService(intent);
            return true;
        } catch (RuntimeException ex) {
            pending.compareAndSet(job,null);
            return false;
        }
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    private Notification progress(int current, int total) {
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            getSystemService(NotificationManager.class).createNotificationChannel(
                new NotificationChannel(CHANNEL,"기념 영상",NotificationManager.IMPORTANCE_LOW));
            b = new Notification.Builder(this,CHANNEL);
        } else b = new Notification.Builder(this);
        PendingIntent cancel = PendingIntent.getService(this,NOTICE,new Intent(this,NativeDiaryFilm.class)
            .setAction(CANCEL+running.token),PendingIntent.FLAG_IMMUTABLE);
        return b.setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("기념 영상을 만들고 있어요")
            .setProgress(total,current,total == 0).setOnlyAlertOnce(true).setOngoing(true)
            .addAction(android.R.drawable.ic_delete,"취소",cancel).build();
    }

    private void updateProgress(int complete,int total) {
        Notification notification=progress(complete,total);
        if (Build.VERSION.SDK_INT >= 29) startForeground(NOTICE,notification,Build.VERSION.SDK_INT >= 35
            ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROCESSING : ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        else startForeground(NOTICE,notification);
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        Job job = pending.get();
        if (intent == null || job == null || !job.token.equals(intent.getAction())) {
            if (intent != null && running != null && (CANCEL+running.token).equals(intent.getAction())) cancelled = true;
            if (worker == null) stopSelf();
            return START_NOT_STICKY;
        }
        if (worker != null) return START_NOT_STICKY;
        running = job;
        try {
            updateProgress(0,0);
            worker = new Thread(() -> render(job),"diary-film");
            worker.start();
        } catch (RuntimeException ex) { finish(job,false); }
        return START_NOT_STICKY;
    }

    private void finish(Job job, boolean success) {
        if (!pending.compareAndSet(job,null)) return;
        running = null;
        worker = null;
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
        Toast.makeText(this,success ? "영상을 저장했어요." :
            cancelled ? "영상 만들기를 취소했어요." : "영상 저장에 실패했어요. 권한과 저장 공간을 확인해 주세요.",Toast.LENGTH_LONG).show();
    }

    @Override public void onTimeout(int startId, int type) { cancelled = true; stopSelf(); }
    @Override public void onDestroy() {
        cancelled = true;
        if (worker != null) worker.interrupt();
        super.onDestroy();
    }

    private void checkCancelled() throws IOException {
        if (cancelled || Thread.currentThread().isInterrupted()) throw new InterruptedIOException();
    }

    private void render(Job job) {
        boolean success = false;
        File result = null;
        try {
            NativeApi api = new NativeApi(this);
            NativeDiaryBook.verify(api,job.data,job.entries);
            int total = 0, done = 0;
            for (Entry entry : job.entries) total += entry.photos.size();
            if (total == 0) throw new IOException();
            result = File.createTempFile("diary-render-",".mp4",getCacheDir());
            try (InputStream input = new FileInputStream(result)) {
                try (Encoder encoder = new Encoder(result,() -> cancelled)) {
                    // Both file descriptors stay usable after unlink, even if Android kills this process.
                    if (!result.delete()) throw new IOException();
                    for (Entry e : job.entries) for (String path : e.photos) {
                        checkCancelled();
                        Bitmap image = NativeDiaryData.decode(NativeDiaryData.download(api,path),1920);
                        try { encoder.slide(image,job.heading,NativeDiaryRules.redact(e.title,job.data.name)); }
                        finally { image.recycle(); }
                        checkCancelled();
                        updateProgress(++done,total);
                    }
                    encoder.end();
                }
                checkCancelled();
                NativeDiaryBook.verify(api,job.data,job.entries);
                checkCancelled();
                try (OutputStream output = getContentResolver().openOutputStream(job.uri,"wt")) {
                    if (output == null) throw new IOException();
                    byte[] buffer = new byte[65536];
                    int n;
                    while ((n = input.read(buffer)) != -1) {
                        checkCancelled();
                        output.write(buffer,0,n);
                    }
                }
            }
            success = true;
        } catch (Exception ignored) {
            // Surface only a generic status to avoid exposing photo paths.
        } finally {
            if (result != null && result.exists()) result.delete();
            boolean saved = success;
            new Handler(Looper.getMainLooper()).post(() -> finish(job,saved));
        }
    }

    static byte[][] yuv420(int[] pixels, int width, int height) {
        byte[][] yuv = new byte[][]{new byte[width*height],new byte[width*height/4],new byte[width*height/4]};
        for (int i=0; i<pixels.length; i++) {
            int p = pixels[i], r = Color.red(p), g = Color.green(p), b = Color.blue(p);
            yuv[0][i] = (byte)(16+((66*r+129*g+25*b+128)>>8));
            if ((i & 1) == 0 && (i/width & 1) == 0) {
                int j = i/width/2*(width/2)+i%width/2;
                yuv[1][j] = (byte)(128+((-38*r-74*g+112*b+128)>>8));
                yuv[2][j] = (byte)(128+((112*r-94*g-18*b+128)>>8));
            }
        }
        return yuv;
    }

    static final class Encoder implements AutoCloseable {
        final java.util.function.BooleanSupplier cancelled;

        private void checkCancelled() throws InterruptedIOException {
            if (cancelled.getAsBoolean() || Thread.currentThread().isInterrupted()) throw new InterruptedIOException();
        }

        final int W, H;
        final MediaCodec codec;
        final MediaMuxer muxer;
        final MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
        int track = -1;
        long frame;
        long lastOutput = SystemClock.elapsedRealtime();

        Encoder(File result,java.util.function.BooleanSupplier cancelled) throws IOException {
            this.cancelled = cancelled;
            codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC);
            try {
                MediaCodecInfo.VideoCapabilities caps=codec.getCodecInfo()
                    .getCapabilitiesForType(MediaFormat.MIMETYPE_VIDEO_AVC).getVideoCapabilities();
                W = caps.areSizeAndRateSupported(1080,1920,10) ? 1080
                    : caps.areSizeAndRateSupported(720,1280,10) ? 720 : 544;
                H = W == 1080 ? 1920 : W == 720 ? 1280 : 960;
                MediaFormat f=MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC,W,H);
                f.setInteger(MediaFormat.KEY_COLOR_FORMAT,MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible);
                f.setInteger(MediaFormat.KEY_BIT_RATE,caps.getBitrateRange().clamp(W==1080?6000000:W==720?3500000:2000000));
                f.setInteger(MediaFormat.KEY_FRAME_RATE,10);
                f.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL,3);
                codec.configure(f,null,null,MediaCodec.CONFIGURE_FLAG_ENCODE);
                codec.start();
                muxer = new MediaMuxer(result.getPath(),MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            } catch (Exception e) {codec.release();throw e;}
        }

        void slide(Bitmap source,String title,String caption) throws IOException {
            Bitmap canvas = Bitmap.createBitmap(W,H,Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(canvas);
            c.drawColor(0xfff7f4ff);
            Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
            paint.setTextAlign(Paint.Align.CENTER);
            paint.setColor(Ui.PURPLE);
            int margin=H/9;
            label(c,paint,title,margin*2/3);
            c.save();
            c.translate(0,margin);
            c.drawBitmap(source,null,NativeDiaryBook.fit(source,W,H-2*margin),paint);
            c.restore();
            paint.setColor(Ui.INK);
            label(c,paint,caption,H-margin/2);
            int[] pixels = new int[W*H];
            canvas.getPixels(pixels,0,W,0,0,W,H);
            canvas.recycle();
            byte[][] yuv = yuv420(pixels,W,H);
            lastOutput = SystemClock.elapsedRealtime();
            for (int i=0;i<30;i++) {
                int index = input();
                Image img = codec.getInputImage(index);
                if (img == null) throw new IOException();
                Image.Plane[] planes = img.getPlanes();
                for (int k=0;k<3;k++) {
                    int width = k == 0 ? W : W/2;
                    Image.Plane plane = planes[k];
                    int stride = plane.getPixelStride();
                    ByteBuffer buffer = plane.getBuffer();
                    for (int y=0;y<yuv[k].length/width;y++) {
                        int offset = y*plane.getRowStride();
                        if (stride == 1) { buffer.position(offset); buffer.put(yuv[k],y*width,width); }
                        else for (int x=0;x<width;x++) buffer.put(offset+x*stride,yuv[k][y*width+x]);
                    }
                }
                codec.queueInputBuffer(index,0,W*H*3/2,frame++*100000L,0);
                drain(0);
            }
        }

        void label(Canvas c,Paint paint,String text,int y) {
            paint.setTextSize(W*.047f);
            String line = text.replaceAll("\\s+"," ");
            int n = paint.breakText(line,true,(int)(W*.84f),null);
            if (n>0 && Character.isHighSurrogate(line.charAt(n-1))) n--;
            c.drawText(n < line.length() ? line.substring(0,n)+"…" : line,W/2f,y,paint);
        }

        int input() throws IOException {
            int i;
            checkCancelled();
            while ((i = codec.dequeueInputBuffer(10000)) < 0) drain(10000);
            return i;
        }

        boolean drain(long wait) throws IOException {
            checkCancelled();
            int index = codec.dequeueOutputBuffer(info,wait);
            if (index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                track = muxer.addTrack(codec.getOutputFormat());
                muxer.start();
            } else if (index >= 0) {
                lastOutput = SystemClock.elapsedRealtime();
                if (info.size > 0 && (info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0)
                    muxer.writeSampleData(track,codec.getOutputBuffer(index),info);
                codec.releaseOutputBuffer(index,false);
                return (info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0;
            }
            if (SystemClock.elapsedRealtime()-lastOutput > 30000) throw new IOException();
            return false;
        }

        void end() throws IOException {
            codec.queueInputBuffer(input(),0,0,frame*100000L,MediaCodec.BUFFER_FLAG_END_OF_STREAM);
            while (!drain(10000)) checkCancelled();
            muxer.stop();
        }

        public void close() {
            try { codec.release(); } finally { muxer.release(); }
        }
    }
}
