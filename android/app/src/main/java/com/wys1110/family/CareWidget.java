package com.wys1110.family;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Shader;
import android.net.Uri;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Base64;
import android.view.View;
import android.widget.RemoteViews;

import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

public class CareWidget extends AppWidgetProvider {
    private static final String TICK = "com.wys1110.family.CARE_TICK";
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

    private static void schedule(Context context, boolean active) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        Intent tick = new Intent(context, CareWidget.class).setAction(TICK);
        PendingIntent existing = PendingIntent.getBroadcast(context, 0, tick,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_NO_CREATE);
        if (!active) {
            if (existing != null) {
                alarms.cancel(existing);
                existing.cancel();
            }
        } else if (existing == null) {
            // No wakeup, exact-alarm permission or foreground service.
            alarms.setInexactRepeating(AlarmManager.ELAPSED_REALTIME, SystemClock.elapsedRealtime() + 60000,
                60000, PendingIntent.getBroadcast(context, 0, tick, PendingIntent.FLAG_IMMUTABLE));
        }
    }

    @Override public void onDisabled(Context context) { schedule(context, false); }

    private static void tick(Context context) {
        if (!context.getSystemService(PowerManager.class).isInteractive()) return;
        synchronized (CareActions.class) {
            SharedPreferences prefs = CareWidgetPlugin.store(context);
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, CareWidget.class));
            if (ids.length == 0 || prefs.getString("scope", "").isEmpty() || prefs.getString("revision", "").isEmpty()) {
                schedule(context, false);
                return;
            }
            if (prefs.getBoolean("musicOpen", false) || !prefs.getString("mode", "").isEmpty()) return;
            RemoteViews update = new RemoteViews(context.getPackageName(), R.layout.care_widget);
            summaryTimes(update, prefs);
            manager.partiallyUpdateAppWidget(ids, update);
        }
    }

    @Override public void onReceive(Context context, Intent intent) {
        if (TICK.equals(intent.getAction())) {
            tick(context);
            return;
        }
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

    private static void panel(Context context, SharedPreferences.Editor edit, String mode) {
        // Rotate the editing session so an older confirm cannot save a newly opened form.
        edit.putString("mode", mode).putString("editId", UUID.randomUUID().toString()).remove("notice")
            .putInt("draftMl", 100).putInt("draftMinutes", 10).putString("draftSide", "left")
            .putString("draftFood", "rice").putString("draftMedicine", "").putString("draftKind", "wet").apply();
        refresh(context);
    }

    private static void handle(Context context, Uri data) {
        String action = data.getLastPathSegment();
        String scope = data.getQueryParameter("scope");
        String revision = data.getQueryParameter("revision");
        int amount = 0;
        synchronized (CareActions.class) {
            SharedPreferences prefs = CareWidgetPlugin.store(context);
            if (scope == null || scope.isEmpty() || !scope.equals(prefs.getString("scope", ""))
                || revision == null || revision.isEmpty() || !revision.equals(prefs.getString("revision", ""))
                || !prefs.getString("editId", "").equals(data.getQueryParameter("edit"))
                || prefs.getBoolean("musicOpen", false) || CareActions.isSaving(scope)
                || prefs.getBoolean("pending", false) != action.equals("retry")) return;

            String mode = prefs.getString("mode", "");
            SharedPreferences.Editor edit = prefs.edit();
            boolean bottle = mode.equals("formula") || mode.equals("pumped");
            switch (action) {
                case "feed": case "diaper":
                    if (mode.isEmpty()) panel(context, edit, action);
                    return;
                case "cancel":
                    if (mode.equals("feed") || mode.equals("diaper")) panel(context, edit, "");
                    return;
                case "back":
                    if (bottle || mode.equals("breast") || mode.equals("medicine") || mode.equals("solid"))
                        panel(context, edit, "feed");
                    return;
                case "pickBreast": case "pickPumped": case "pickFormula": case "pickSolid": case "pickMedicine":
                    if (mode.equals("feed")) panel(context, edit, action.substring(4).toLowerCase(java.util.Locale.ROOT));
                    return;
                case "less": case "more":
                    int direction = action.equals("more") ? 1 : -1;
                    if (mode.equals("breast")) {
                        int minutes = prefs.getInt("draftMinutes", 10) + direction * 5;
                        edit.putInt("draftMinutes", Math.max(5, Math.min(120, minutes))).apply();
                    } else if (bottle || mode.equals("solid")) {
                        int ml = prefs.getInt("draftMl", 100) + direction * 10;
                        edit.putInt("draftMl", Math.max(10, Math.min(bottle ? 300 : 3000, ml))).apply();
                    } else return;
                    refresh(context);
                    return;
                case "ml80": case "ml100": case "ml120":
                    if (!bottle) return;
                    edit.putInt("draftMl", Integer.parseInt(action.substring(2))).apply();
                    refresh(context);
                    return;
                case "left": case "right": case "bilateral":
                    if (!mode.equals("breast")) return;
                    edit.putString("draftSide", action).apply();
                    refresh(context);
                    return;
                case "rice": case "beef":
                    if (!mode.equals("solid")) return;
                    edit.putString("draftFood", action).apply();
                    refresh(context);
                    return;
                case "med1": case "med2": case "med3": case "med4":
                    if (!mode.equals("medicine")) return;
                    edit.putString("draftMedicine", action).apply();
                    refresh(context);
                    return;
                case "recordFeed":
                    switch (mode) {
                        case "formula", "pumped" -> {
                            action = mode;
                            amount = prefs.getInt("draftMl", 100);
                            if (amount < 10 || amount > 300 || amount % 10 != 0) return;
                        }
                        case "breast" -> {
                            action = prefs.getString("draftSide", "left");
                            amount = prefs.getInt("draftMinutes", 10);
                        }
                        case "solid" -> {
                            action = prefs.getString("draftFood", "rice");
                            amount = prefs.getInt("draftMl", 100);
                        }
                        case "medicine" -> {
                            action = prefs.getString("draftMedicine", "");
                            if (action.isEmpty()) return;
                        }
                        default -> { return; }
                    }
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
        try { CareActions.save(context, scope, revision, action, amount); }
        finally { SAVING.set(false); }
    }

    static Bitmap photo(String encoded) {
        if (encoded.isEmpty() || encoded.length() > 65536) return null;
        try {
            byte[] data = Base64.decode(encoded, Base64.NO_WRAP);
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(data, 0, data.length, options);
            if ("image/jpeg".equals(options.outMimeType) && options.outWidth > 0 && options.outWidth <= 96
                    && options.outHeight > 0 && options.outHeight <= 96)
                return BitmapFactory.decodeByteArray(data, 0, data.length);
        } catch (IllegalArgumentException ignored) { }
        return null;
    }

    private static Bitmap circle(Bitmap source) {
        int size = Math.min(source.getHeight(), source.getWidth());
        Bitmap result = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setShader(new BitmapShader(source, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
        Canvas canvas = new Canvas(result);
        canvas.translate((size - source.getWidth()) / 2f, (size - source.getHeight()) / 2f);
        canvas.drawCircle(source.getWidth() / 2f, source.getHeight() / 2f, size / 2f, paint);
        return result;
    }

    static String since(long at, long now, boolean active) {
        if (at <= 0) return "—";
        long minutes = Math.max(0, now - at) / 60000;
        if (minutes == 0) return active ? "0분" : "방금";
        String hours = minutes >= 60 ? minutes / 60 + "시간" : "";
        String rest = minutes % 60 == 0 ? "" : (hours.isEmpty() ? "" : " ") + minutes % 60 + "분";
        return hours + rest + (active ? "" : " 전");
    }

    private static void summaryTimes(RemoteViews view, SharedPreferences prefs) {
        long now = System.currentTimeMillis();
        String today = CareActions.today();
        boolean current = today.equals(prefs.getString("summaryDay", ""));
        view.setTextViewText(R.id.formula_total, (current ? prefs.getInt("formulaTodayMl", 0) : 0) + "mL");
        view.setTextViewText(R.id.breast_total, (current ? prefs.getInt("breastTodayMinutes", 0) : 0) + "분");
        view.setTextViewText(R.id.pumped_total, (current ? prefs.getInt("pumpedTodayMl", 0) : 0) + "mL");
        view.setTextViewText(R.id.baby_age, CareActions.ageLabel(prefs.getInt("babyAgeDays", -1),
            prefs.getString("ageDay", ""), today));
        boolean sleeping = prefs.getBoolean("sleeping", false);
        view.setTextViewText(R.id.sleep_status, sleeping ? "수면 중" : "수면");
        view.setTextViewText(R.id.sleep_since, since(prefs.getLong(sleeping ? "sleepStartedAt" : "lastSleepAt", 0), now, sleeping));
        view.setTextViewText(R.id.diaper_since, since(prefs.getLong("lastDiaperAt", 0), now, false));
        view.setTextViewText(R.id.formula_since, since(prefs.getLong("lastFormulaAt", 0), now, false));
    }

    private static void visible(RemoteViews view, int id, boolean show) {
        view.setViewVisibility(id, show ? View.VISIBLE : View.GONE);
    }

    private static void highlight(RemoteViews view, int id, boolean selected) {
        view.setInt(id, "setBackgroundResource", selected ? R.drawable.care_selected : R.drawable.care_option);
        view.setTextColor(id, selected ? 0xffffffff : 0xff39334c);
    }

    private static void option(Context context, RemoteViews view, SharedPreferences prefs,
                               int id, String action, boolean show, String selected) {
        visible(view, id, show);
        if (!show) return;
        view.setTextViewText(id, CareApi.optionName(action));
        highlight(view, id, action.equals(selected));
        view.setOnClickPendingIntent(id, command(context, prefs, action));
    }

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        synchronized (CareActions.class) {
            SharedPreferences prefs = CareWidgetPlugin.store(context);
            if (prefs.contains("clock")) prefs.edit().remove("clock").apply();
            manager.updateAppWidget(ids, render(context, prefs));
            schedule(context, ids.length > 0 && !prefs.getString("scope", "").isEmpty()
                && !prefs.getString("revision", "").isEmpty());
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
        boolean menu = mode.equals("feed");
        boolean editing = !menu && !mode.isEmpty();
        visible(view, R.id.feed_menu, menu);
        visible(view, R.id.connect, !linked);
        visible(view, R.id.dashboard, linked && !menu && !editing && !music);
        visible(view, R.id.music_panel, music);
        visible(view, R.id.editor, editing);
        long started = prefs.getLong("sleepStartedAt", 0);
        boolean sleeping = prefs.getBoolean("sleeping", false);
        boolean timing = linked && !menu && !editing && !music && sleeping && started > 0;
        long elapsed = timing ? Math.max(0, System.currentTimeMillis() - started) : 0;
        view.setChronometer(R.id.elapsed, SystemClock.elapsedRealtime() - elapsed, null, timing);
        visible(view, R.id.elapsed, timing);
        visible(view, R.id.sleep_icon, !timing);
        if (!linked) {
            view.setImageViewBitmap(R.id.baby_photo, null);
            view.setTextViewText(R.id.baby_name, "");
            view.setTextViewText(R.id.baby_initial, "");
            view.setOnClickPendingIntent(R.id.summary, null);
            summaryTimes(view, prefs);
            return view;
        }
        if (menu) {
            view.setOnClickPendingIntent(R.id.pick_breast, command(context, prefs, "pickBreast"));
            view.setOnClickPendingIntent(R.id.pick_pumped, command(context, prefs, "pickPumped"));
            view.setOnClickPendingIntent(R.id.pick_formula, command(context, prefs, "pickFormula"));
            view.setOnClickPendingIntent(R.id.pick_solid, command(context, prefs, "pickSolid"));
            view.setOnClickPendingIntent(R.id.pick_medicine, command(context, prefs, "pickMedicine"));
            view.setOnClickPendingIntent(R.id.menu_cancel, command(context, prefs, "cancel"));
            return view;
        }
        if (editing) {
            boolean diaper = mode.equals("diaper");
            boolean breast = mode.equals("breast");
            boolean solid = mode.equals("solid");
            boolean medicine = mode.equals("medicine");
            boolean bottle = mode.equals("formula") || mode.equals("pumped");
            visible(view, R.id.amount_row, !diaper);
            visible(view, R.id.amount, !diaper && !medicine);
            visible(view, R.id.diaper_row, diaper);
            view.setImageViewResource(R.id.editor_icon, diaper ? R.drawable.care_icon_diaper : R.drawable.care_icon_feed);
            view.setInt(R.id.editor_icon, "setBackgroundResource", diaper ? R.drawable.care_diaper : R.drawable.care_feed);
            int title = switch (mode) {
                case "breast" -> R.string.care_breast;
                case "pumped" -> R.string.care_pumped;
                case "solid" -> R.string.care_solid;
                case "medicine" -> R.string.care_medicine;
                case "diaper" -> R.string.care_diaper;
                default -> R.string.care_formula;
            };
            String error = prefs.getString("notice", "");
            view.setTextViewText(R.id.editor_title, error.isEmpty() ? context.getString(title) : error);
            String selection;
            if (diaper) {
                String kind = prefs.getString("draftKind", "wet");
                selection = context.getString(kind.equals("wet") ? R.string.care_wet :
                    kind.equals("stool") ? R.string.care_stool : R.string.care_both);
                highlight(view, R.id.wet, kind.equals("wet"));
                highlight(view, R.id.stool, kind.equals("stool"));
                highlight(view, R.id.both, kind.equals("both"));
                view.setOnClickPendingIntent(R.id.wet, command(context, prefs, "wet"));
                view.setOnClickPendingIntent(R.id.stool, command(context, prefs, "stool"));
                view.setOnClickPendingIntent(R.id.both, command(context, prefs, "both"));
            } else {
                visible(view, R.id.less, !medicine);
                visible(view, R.id.more, !medicine);
                view.setTextViewText(R.id.less, context.getString(breast ? R.string.care_less_minutes : R.string.care_less));
                view.setTextViewText(R.id.more, context.getString(breast ? R.string.care_more_minutes : R.string.care_more));
                view.setOnClickPendingIntent(R.id.less, command(context, prefs, "less"));
                view.setOnClickPendingIntent(R.id.more, command(context, prefs, "more"));
                int ml = prefs.getInt("draftMl", 100);
                visible(view, R.id.ml80, bottle);
                visible(view, R.id.ml100, bottle);
                visible(view, R.id.ml120, bottle);
                if (bottle) {
                    highlight(view, R.id.ml80, ml == 80);
                    highlight(view, R.id.ml100, ml == 100);
                    highlight(view, R.id.ml120, ml == 120);
                    view.setOnClickPendingIntent(R.id.ml80, command(context, prefs, "ml80"));
                    view.setOnClickPendingIntent(R.id.ml100, command(context, prefs, "ml100"));
                    view.setOnClickPendingIntent(R.id.ml120, command(context, prefs, "ml120"));
                }
                String choice = switch (mode) {
                    case "breast" -> prefs.getString("draftSide", "left");
                    case "solid" -> prefs.getString("draftFood", "rice");
                    case "medicine" -> prefs.getString("draftMedicine", "");
                    default -> "";
                };
                option(context, view, prefs, R.id.left, "left", breast, choice);
                option(context, view, prefs, R.id.right, "right", breast, choice);
                option(context, view, prefs, R.id.bilateral, "bilateral", breast, choice);
                option(context, view, prefs, R.id.rice, "rice", solid, choice);
                option(context, view, prefs, R.id.beef, "beef", solid, choice);
                option(context, view, prefs, R.id.med1, "med1", medicine, choice);
                option(context, view, prefs, R.id.med2, "med2", medicine, choice);
                option(context, view, prefs, R.id.med3, "med3", medicine, choice);
                option(context, view, prefs, R.id.med4, "med4", medicine, choice);
                String value = breast ? context.getString(R.string.care_minutes, prefs.getInt("draftMinutes", 10))
                    : medicine ? "" : context.getString(solid ? R.string.care_cc : R.string.care_amount, ml);
                view.setTextViewText(R.id.amount, value);
                selection = choice.isEmpty() ? value : (CareApi.optionName(choice) + " " + value).trim();
            }
            boolean ready = !selection.isEmpty();
            view.setTextViewText(R.id.formula, ready ? context.getString(diaper ? R.string.care_record : R.string.care_feed_record, selection)
                : context.getString(R.string.care_choose_medicine));
            view.setInt(R.id.formula, "setBackgroundResource", ready ? R.drawable.care_record_button : R.drawable.care_cancel_button);
            view.setTextColor(R.id.formula, ready ? 0xffffffff : 0xff68617a);
            view.setOnClickPendingIntent(R.id.formula, ready ? command(context, prefs, diaper ? "recordDiaper" : "recordFeed") : null);
            view.setTextViewText(R.id.cancel, context.getString(diaper ? R.string.care_cancel : R.string.care_back));
            view.setOnClickPendingIntent(R.id.cancel, command(context, prefs, diaper ? "cancel" : "back"));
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

        String name = prefs.getString("babyName", "아기");
        if (name.isEmpty()) name = "아기";
        Bitmap bitmap = photo(prefs.getString("babyPhoto", ""));
        visible(view, R.id.baby_photo, bitmap != null);
        visible(view, R.id.baby_initial, bitmap == null);
        view.setImageViewBitmap(R.id.baby_photo, bitmap == null ? null : circle(bitmap));
        view.setTextViewText(R.id.baby_initial, name.substring(0, name.offsetByCodePoints(0, 1)));
        view.setTextViewText(R.id.baby_name, name);
        summaryTimes(view, prefs);
        Uri target = new Uri.Builder().scheme("com.wys1110.family").authority("care-widget")
            .appendPath("clock").appendQueryParameter("scope", scope).build();
        Intent open = new Intent(context, MainActivity.class).setAction(Intent.ACTION_VIEW).setData(target)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent clock = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE);
        view.setOnClickPendingIntent(R.id.summary, clock);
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
        view.setTextViewText(R.id.sleep_label, context.getString(sleeping ? R.string.care_sleep_end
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
