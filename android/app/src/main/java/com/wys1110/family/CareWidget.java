package com.wys1110.family;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.SystemClock;
import android.util.Base64;
import android.view.View;
import android.widget.RemoteViews;

import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

public class CareWidget extends AppWidgetProvider {
    private static final String ACTION = "com.wys1110.family.CARE_ACTION";
    private static final ExecutorService WORKER = Executors.newSingleThreadExecutor();
    private static final AtomicBoolean SAVING = new AtomicBoolean();

    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, CareWidget.class));
        if (ids.length > 0) new CareWidget().onUpdate(context, manager, ids);
    }

    // Intent identity includes both the published snapshot and this editing session.
    private static PendingIntent command(Context context, SharedPreferences prefs, String action) {
        Uri data = new Uri.Builder().scheme("care").authority("widget").appendPath(action)
            .appendQueryParameter("scope", prefs.getString("scope", ""))
            .appendQueryParameter("revision", prefs.getString("revision", ""))
            .appendQueryParameter("edit", prefs.getString("editId", "")).build();
        Intent intent = new Intent(context, CareWidget.class).setAction(ACTION).setData(data);
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_IMMUTABLE);
    }

    @Override public void onReceive(Context context, Intent intent) {
        if (!ACTION.equals(intent.getAction())) {
            super.onReceive(context, intent);
            return;
        }
        Uri data = intent.getData();
        if (data == null || data.getLastPathSegment() == null) return;
        // Audio controls must remain responsive while an offline record is retried.
        String action = data.getLastPathSegment();
        switch (action) {
            case "music-stop":
                LullabyService.control(context, "stop");
                return;
            case "music": case "music-close": case "rain": case "waves":
                audio(context, data, action);
                return;
            default:
                if (SAVING.get()) return;
        }
        PendingResult result = goAsync();
        Context app = context.getApplicationContext();
        WORKER.execute(() -> {
            try { handle(app, data); }
            finally { result.finish(); }
        });
    }

    private static void audio(Context context, Uri data, String action) {
        synchronized (CareActions.class) {
            SharedPreferences prefs = CareWidgetPlugin.store(context);
            String scope = prefs.getString("scope", "");
            if (scope.isEmpty() || !scope.equals(data.getQueryParameter("scope"))) return;
            boolean opened = prefs.getBoolean("musicOpen", false);
            if (action.equals("music-close")) {
                prefs.edit().remove("musicOpen").apply();
            } else if (action.equals("music")) {
                if (!prefs.getString("mode", "").isEmpty() && !prefs.getBoolean("pending", false)
                        && !CareActions.isSaving(scope)) return;
                prefs.edit().putBoolean("musicOpen", true).apply();
            } else if (opened) {
                LullabyService.control(context, action);
                return;
            }
            refresh(context);
        }
    }

    private static int amount(int value) {
        return Math.max(10, Math.min(300, Math.round(value / 10f) * 10));
    }

    private static void handle(Context context, Uri data) {
        String action = data.getLastPathSegment();
        String scope = data.getQueryParameter("scope");
        String revision = data.getQueryParameter("revision");
        int ml = 0;
        synchronized (CareActions.class) {
            SharedPreferences prefs = CareWidgetPlugin.store(context);
            if (scope == null || scope.isEmpty() || !scope.equals(prefs.getString("scope", ""))
                || revision == null || revision.isEmpty() || !revision.equals(prefs.getString("revision", ""))
                || !prefs.getString("editId", "").equals(data.getQueryParameter("edit"))
                || prefs.getBoolean("musicOpen", false) || CareActions.isSaving(scope)
                || prefs.getBoolean("pending", false) != action.equals("retry")) return;

            String mode = prefs.getString("mode", "");
            SharedPreferences.Editor edit = prefs.edit();
            switch (action) {
                case "feed": case "diaper":
                    if (!mode.isEmpty()) return;
                    edit.putString("mode", action).putString("editId", UUID.randomUUID().toString())
                        .putInt("draftMl", 100).putString("draftKind", "wet").remove("notice").apply();
                    refresh(context);
                    return;
                case "cancel":
                    if (mode.isEmpty()) return;
                    edit.putString("mode", "").putString("editId", UUID.randomUUID().toString()).remove("draftMl").remove("draftKind").apply();
                    refresh(context);
                    return;
                case "less": case "more": case "ml80": case "ml100": case "ml120":
                    if (!mode.equals("feed")) return;
                    int next = switch (action) {
                        case "ml80" -> 80;
                        case "ml100" -> 100;
                        case "ml120" -> 120;
                        default -> prefs.getInt("draftMl", 100) + (action.equals("more") ? 10 : -10);
                    };
                    edit.putInt("draftMl", amount(next)).apply();
                    refresh(context);
                    return;
                case "formula":
                    if (!mode.equals("feed")) return;
                    ml = amount(prefs.getInt("draftMl", 100));
                    break;
                case "wet": case "stool": case "both":
                    if (!mode.equals("diaper")) return;
                    edit.putString("draftKind", action).apply();
                    refresh(context);
                    return;
                case "recordDiaper":
                    if (!mode.equals("diaper")) return;
                    action = prefs.getString("draftKind", "wet");
                    if (!action.equals("wet") && !action.equals("stool") && !action.equals("both")) return;
                    break;
                case "start": case "stop":
                    if (!mode.isEmpty() || prefs.getString("ticket", "").isEmpty()
                        || prefs.getBoolean("sleeping", false) != action.equals("stop")) return;
                    break;
                case "retry": break;
                default: return;
            }
            SAVING.set(true);
        }
        try { CareActions.save(context, scope, revision, action, ml); }
        finally { SAVING.set(false); }
    }

    private static Bitmap dial(SharedPreferences prefs) {
        try {
            byte[] data = Base64.decode(prefs.getString("clock", ""), Base64.NO_WRAP);
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(data, 0, data.length, options);
            if (options.outWidth == 360 && options.outHeight == 360)
                return BitmapFactory.decodeByteArray(data, 0, data.length);
        } catch (IllegalArgumentException ignored) { }
        return null;
    }

    private static void visible(RemoteViews view, int id, boolean show) {
        view.setViewVisibility(id, show ? View.VISIBLE : View.GONE);
    }

    private static void highlight(RemoteViews view, int id, boolean selected) {
        view.setInt(id, "setBackgroundResource", selected ? R.drawable.care_selected : R.drawable.care_option);
        view.setTextColor(id, selected ? 0xffffffff : 0xff39334c);
    }

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        synchronized (CareActions.class) {
            manager.updateAppWidget(ids, render(context, CareWidgetPlugin.store(context)));
        }
    }

    private static RemoteViews render(Context context, SharedPreferences prefs) {
        RemoteViews view = new RemoteViews(context.getPackageName(), R.layout.care_widget);
        String scope = prefs.getString("scope", "");
        boolean linked = !scope.isEmpty() && !prefs.getString("revision", "").isEmpty();
        boolean saving = linked && CareActions.isSaving(scope);
        boolean pending = linked && prefs.getBoolean("pending", false);
        boolean music = linked && prefs.getBoolean("musicOpen", false);
        String mode = linked && !saving && !pending && !music ? prefs.getString("mode", "") : "";
        boolean feed = mode.equals("feed");
        boolean editing = feed || mode.equals("diaper");
        visible(view, R.id.connect, !linked);
        visible(view, R.id.dashboard, linked && !editing && !music);
        visible(view, R.id.music_panel, music);
        visible(view, R.id.editor, editing);
        long started = prefs.getLong("sleepStartedAt", 0);
        boolean sleeping = prefs.getBoolean("sleeping", false);
        boolean timing = linked && !editing && !music && sleeping && started > 0;
        long elapsed = timing ? Math.max(0, System.currentTimeMillis() - started) : 0;
        view.setChronometer(R.id.elapsed, SystemClock.elapsedRealtime() - elapsed, null, timing);
        visible(view, R.id.elapsed, timing);
        visible(view, R.id.sleep_icon, !timing);
        if (!linked) {
            view.setImageViewBitmap(R.id.clock, null);
            return view;
        }
        if (editing) {
            visible(view, R.id.amount_row, feed);
            visible(view, R.id.amount, feed);
            visible(view, R.id.diaper_row, !feed);
            view.setImageViewResource(R.id.editor_icon, feed ? R.drawable.care_icon_feed : R.drawable.care_icon_diaper);
            view.setInt(R.id.editor_icon, "setBackgroundResource", feed ? R.drawable.care_feed : R.drawable.care_diaper);
            String title = context.getString(feed ? R.string.care_formula : R.string.care_diaper);
            String error = prefs.getString("notice", "");
            view.setTextViewText(R.id.editor_title, error.isEmpty() ? title : error);
            String selection;
            if (feed) {
                int ml = amount(prefs.getInt("draftMl", 100));
                selection = context.getString(R.string.care_amount, ml);
                view.setTextViewText(R.id.amount, selection);
                highlight(view, R.id.ml80, ml == 80);
                highlight(view, R.id.ml100, ml == 100);
                highlight(view, R.id.ml120, ml == 120);
                view.setOnClickPendingIntent(R.id.less, command(context, prefs, "less"));
                view.setOnClickPendingIntent(R.id.ml80, command(context, prefs, "ml80"));
                view.setOnClickPendingIntent(R.id.ml100, command(context, prefs, "ml100"));
                view.setOnClickPendingIntent(R.id.ml120, command(context, prefs, "ml120"));
                view.setOnClickPendingIntent(R.id.more, command(context, prefs, "more"));
            } else {
                String kind = prefs.getString("draftKind", "wet");
                selection = context.getString(kind.equals("wet") ? R.string.care_wet :
                    kind.equals("stool") ? R.string.care_stool : R.string.care_both);
                highlight(view, R.id.wet, kind.equals("wet"));
                highlight(view, R.id.stool, kind.equals("stool"));
                highlight(view, R.id.both, kind.equals("both"));
                view.setOnClickPendingIntent(R.id.wet, command(context, prefs, "wet"));
                view.setOnClickPendingIntent(R.id.stool, command(context, prefs, "stool"));
                view.setOnClickPendingIntent(R.id.both, command(context, prefs, "both"));
            }
            view.setTextViewText(R.id.formula, context.getString(R.string.care_record, selection));
            view.setOnClickPendingIntent(R.id.formula, command(context, prefs, feed ? "formula" : "recordDiaper"));
            view.setOnClickPendingIntent(R.id.cancel, command(context, prefs, "cancel"));
            return view;
        }

        String playing = LullabyService.current(context);
        boolean rain = "rain".equals(playing);
        boolean waves = "waves".equals(playing);
        String rainTitle = context.getString(R.string.care_rain);
        String wavesTitle = context.getString(R.string.care_waves);
        if (music) {
            view.setTextViewText(R.id.rain, rain ? context.getString(R.string.care_playing, rainTitle) : rainTitle);
            view.setTextViewText(R.id.waves, waves ? context.getString(R.string.care_playing, wavesTitle) : wavesTitle);
            view.setOnClickPendingIntent(R.id.rain, command(context, prefs, "rain"));
            view.setOnClickPendingIntent(R.id.waves, command(context, prefs, "waves"));
            view.setOnClickPendingIntent(R.id.music_stop, command(context, prefs, "music-stop"));
            view.setOnClickPendingIntent(R.id.music_close, command(context, prefs, "music-close"));
            return view;
        }

        Bitmap bitmap = dial(prefs);
        visible(view, R.id.clock, bitmap != null);
        visible(view, R.id.no_clock, bitmap == null);
        view.setImageViewBitmap(R.id.clock, bitmap);
        view.setOnClickPendingIntent(R.id.clock, null);
        view.setOnClickPendingIntent(R.id.lullaby, command(context, prefs, "music"));
        view.setTextViewText(R.id.lullaby_label, rain ? rainTitle : waves ? wavesTitle : context.getString(R.string.care_lullaby));

        boolean canSleep = !prefs.getString("ticket", "").isEmpty();
        String notice = prefs.getString("notice", "");
        if (saving) notice = context.getString(R.string.care_saving);
        else if (pending && notice.isEmpty()) notice = context.getString(R.string.care_pending);
        else if (!pending && !canSleep && notice.isEmpty()) notice = context.getString(R.string.care_sleep_link);
        visible(view, R.id.notice, !notice.isEmpty());
        view.setTextViewText(R.id.notice, notice);
        boolean busy = pending || saving;
        visible(view, R.id.retry, busy);
        visible(view, R.id.feed, !busy);
        view.setTextViewText(R.id.retry, context.getString(saving ? R.string.care_saving : R.string.care_retry));
        view.setOnClickPendingIntent(R.id.retry, pending && !saving ? command(context, prefs, "retry") : null);
        view.setTextViewText(R.id.sleep_label, context.getString(sleeping ? R.string.sleep_stop
            : canSleep ? R.string.sleep_start : R.string.care_sleep));
        view.setContentDescription(R.id.sleep, context.getString(!canSleep ? R.string.care_sleep_link
            : sleeping ? R.string.care_sleep_end : R.string.sleep_start));
        view.setOnClickPendingIntent(R.id.sleep, busy || !canSleep ? null
            : command(context, prefs, sleeping ? "stop" : "start"));
        view.setOnClickPendingIntent(R.id.feed, command(context, prefs, "feed"));
        view.setOnClickPendingIntent(R.id.diaper, busy ? null : command(context, prefs, "diaper"));
        return view;
    }
}
