package com.wys1110.family;

import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.util.JsonReader;
import android.util.JsonToken;
import android.view.WindowManager;
import android.widget.Toast;
import androidx.lifecycle.Lifecycle;

import java.io.IOException;
import java.io.InputStream;
import java.io.StringReader;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.net.ssl.HttpsURLConnection;

final class AppUpdate {
    private static final String INSTALL = "https://wys1110.github.io/family/install/";
    private static final ExecutorService WORKER = Executors.newSingleThreadExecutor();
    private static final long CHECK_INTERVAL = TimeUnit.MINUTES.toMillis(5);
    private static final long RETRY_INTERVAL = TimeUnit.MINUTES.toMillis(1);
    private static final long REMIND_INTERVAL = TimeUnit.DAYS.toMillis(1);

    private boolean checking;
    private boolean firstOpen = true;
    private AlertDialog dialog;

    void check(MainActivity activity) {
        if (checking || (dialog != null && dialog.isShowing())) return;
        boolean fresh = firstOpen;
        firstOpen = false;
        checking = true;
        WORKER.execute(() -> {
            SharedPreferences prefs = activity.getSharedPreferences("app_update", Context.MODE_PRIVATE);
            try {
                PackageInfo app = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
                long installed = Build.VERSION.SDK_INT >= 28 ? app.getLongVersionCode() : app.versionCode;
                long now = System.currentTimeMillis();
                if (!fresh && installed == prefs.getLong("installed", 0)
                        && (recent(now, prefs.getLong("checked", 0), CHECK_INTERVAL)
                        || recent(now, prefs.getLong("attempt", 0), RETRY_INTERVAL))) return;
                prefs.edit().putLong("installed", installed).putLong("attempt", now).remove("checked").apply();
                Release release = fetch();
                String url = downloadUrl(installed, release.code, release.name, release.file, release.sha);
                if (url == null || (release.code == prefs.getLong("promptCode", 0)
                        && recent(now, prefs.getLong("promptAt", 0), REMIND_INTERVAL))) {
                    prefs.edit().putLong("checked", now).apply();
                    return;
                }
                activity.runOnUiThread(() -> {
                    if (activity.isFinishing() || activity.isDestroyed()
                            || !activity.getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.RESUMED)) {
                        prefs.edit().remove("attempt").apply();
                        return;
                    }
                    try {
                        show(activity, release.name, url);
                    } catch (WindowManager.BadTokenException ignored) {
                        return;
                    }
                    prefs.edit().putLong("checked", now).putLong("promptCode", release.code)
                        .putLong("promptAt", System.currentTimeMillis()).apply();
                });
            } catch (Exception ignored) {
                // An offline device or an incomplete release must not block normal use.
            } finally {
                activity.runOnUiThread(() -> checking = false);
            }
        });
    }

    static boolean recent(long now, long previous, long interval) {
        return previous > 0 && now >= previous && now - previous < interval;
    }

    // Construct the only acceptable download path locally. The browser owns the download.
    static String downloadUrl(long installed, long code, String name, String file, String sha) {
        if (code <= installed || code > Integer.MAX_VALUE || name == null
                || !name.matches("[0-9]{1,5}\\.[0-9]{1,5}(?:\\.[0-9]{1,5})?")
                || sha == null || !sha.matches("[a-fA-F0-9]{64}")) return null;
        String[] parts = name.split("\\.");
        String expected = "Family-" + parts[0] + "." + parts[1] + "-" + code + ".apk";
        return expected.equals(file) ? INSTALL + expected : null;
    }

    private static Release fetch() throws IOException {
        HttpsURLConnection connection = (HttpsURLConnection) new URL(INSTALL + "android.json").openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setConnectTimeout(4000);
            connection.setReadTimeout(4000);
            if (connection.getResponseCode() != 200) throw new IOException();
            try (InputStream input = connection.getInputStream()) {
                byte[] bytes = new byte[4097];
                int size = 0;
                while (size < bytes.length) {
                    int count = input.read(bytes, size, bytes.length - size);
                    if (count < 0) break;
                    size += count;
                }
                if (size == bytes.length) throw new IOException();
                return parse(new String(bytes, 0, size, StandardCharsets.UTF_8));
            }
        } finally {
            connection.disconnect();
        }
    }

    private static final class Release {
        long code;
        String name, file, sha;
    }

    private static Release parse(String body) throws IOException {
        Release result = new Release();
        HashSet<String> seen = new HashSet<>();
        try (JsonReader reader = new JsonReader(new StringReader(body))) {
            reader.beginObject();
            while (reader.hasNext()) {
                String key = reader.nextName();
                if (!seen.add(key)) throw new IOException();
                if (key.equals("versionCode")) {
                    if (reader.peek() != JsonToken.NUMBER) throw new IOException();
                    result.code = Long.parseLong(reader.nextString());
                } else {
                    if (reader.peek() != JsonToken.STRING) throw new IOException();
                    switch (key) {
                        case "versionName": result.name = reader.nextString(); break;
                        case "file": result.file = reader.nextString(); break;
                        case "sha256": result.sha = reader.nextString(); break;
                        default: throw new IOException();
                    }
                }
            }
            reader.endObject();
            if (reader.peek() != JsonToken.END_DOCUMENT || seen.size() != 4) throw new IOException();
        }
        return result;
    }

    private void show(MainActivity activity, String name, String url) {
        dialog = new AlertDialog.Builder(activity)
            .setTitle("새 버전을 설치할까요?")
            .setMessage("우리 가족 " + name + " 버전이 나왔어요. 내려받은 파일을 열고 설치를 눌러 주세요.")
            .setNegativeButton("나중에", null)
            .setPositiveButton("지금 설치", (d, which) -> {
                try {
                    activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))
                        .addCategory(Intent.CATEGORY_BROWSABLE));
                } catch (ActivityNotFoundException | SecurityException e) {
                    Toast.makeText(activity, "브라우저를 열 수 없어요.", Toast.LENGTH_SHORT).show();
                }
            }).show();
    }

    void dismiss() {
        if (dialog != null) dialog.dismiss();
        dialog = null;
    }
}
