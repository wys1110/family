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
import android.util.Base64;
import android.view.View;
import android.widget.RemoteViews;

public class CareWidget extends AppWidgetProvider {
    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, CareWidget.class));
        if (ids.length > 0) new CareWidget().onUpdate(context, manager, ids);
    }

    private static PendingIntent open(Context context, String scope, String action, String ticket) {
        Intent intent = new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (!scope.isEmpty()) {
            Uri.Builder url = new Uri.Builder().scheme("com.wys1110.family").authority("care-widget")
                .appendPath(action).appendQueryParameter("scope", scope);
            if (!ticket.isEmpty()) url.appendQueryParameter("ticket", ticket);
            intent.setAction(Intent.ACTION_VIEW).setData(url.build());
        }
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        SharedPreferences prefs = CareWidgetPlugin.store(context);
        String scope = prefs.getString("scope", "");
        String ticket = prefs.getString("ticket", "");
        RemoteViews view = new RemoteViews(context.getPackageName(), R.layout.care_widget);
        Bitmap bitmap = null;
        try {
            byte[] data = Base64.decode(prefs.getString("clock", ""), Base64.NO_WRAP);
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(data, 0, data.length, options);
            if (options.outWidth == 360 && options.outHeight == 360)
                bitmap = BitmapFactory.decodeByteArray(data, 0, data.length);
        } catch (IllegalArgumentException ignored) { }
        boolean linked = bitmap != null && !scope.isEmpty();
        view.setViewVisibility(R.id.clock, linked ? View.VISIBLE : View.GONE);
        view.setViewVisibility(R.id.connect, linked ? View.GONE : View.VISIBLE);
        view.setImageViewBitmap(R.id.clock, bitmap);
        view.setOnClickPendingIntent(R.id.connect, open(context, "", "", ""));
        view.setOnClickPendingIntent(R.id.clock, open(context, scope, "clock", ""));
        view.setTextViewText(R.id.sleep_label, context.getString(ticket.isEmpty() ? R.string.care_sleep
            : prefs.getBoolean("sleeping", false) ? R.string.sleep_stop : R.string.sleep_start));
        view.setOnClickPendingIntent(R.id.sleep, open(context, scope, ticket.isEmpty() ? "clock" : "sleep", ticket));
        view.setOnClickPendingIntent(R.id.feed, open(context, scope, "quick-feed", ""));
        view.setOnClickPendingIntent(R.id.diaper, open(context, scope, "diaper", ""));
        view.setOnClickPendingIntent(R.id.lullaby, open(context, scope, "lullaby", ""));
        manager.updateAppWidget(ids, view);
    }
}
