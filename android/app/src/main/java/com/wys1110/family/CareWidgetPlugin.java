package com.wys1110.family;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.UUID;
import org.json.JSONObject;
import android.util.Base64;

@CapacitorPlugin(name = "CareWidget")
public class CareWidgetPlugin extends Plugin {
    static SharedPreferences store(Context context) {
        synchronized (CareActions.class) {
            SharedPreferences prefs = context.getSharedPreferences("care_dial", Context.MODE_PRIVATE);
            // A widget broadcast can precede the first Activity after installation.
            SharedPreferences migration = context.getSharedPreferences("widget_migration", Context.MODE_PRIVATE);
            if (!migration.getBoolean("web13", false)) {
                if (!CareActions.reset(prefs).commit()
                        || !context.getSharedPreferences("native_login", Context.MODE_PRIVATE).edit().clear().commit()
                        || !migration.edit().putBoolean("web13", true).commit()) throw new IllegalStateException();
            }
            CareActions.discardLegacy(prefs);
            return prefs;
        }
    }

    static String hash(String value) throws Exception {
        return Base64.encodeToString(MessageDigest.getInstance("SHA-256")
            .digest(value.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
    }

    @PluginMethod public void checkAppUpdate(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            Activity activity = getActivity();
            if (!(activity instanceof MainActivity main) || main.isFinishing() || main.isDestroyed()) {
                call.reject("앱을 연 뒤 다시 시도해 주세요.");
                return;
            }
            main.checkAppUpdate();
            call.resolve();
        });
    }

    @PluginMethod public void requestPin(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            boolean requested = false;
            try {
                Activity activity = getActivity();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && activity != null
                    && !activity.isFinishing() && !activity.isDestroyed() && activity.hasWindowFocus()) {
                    AppWidgetManager manager = AppWidgetManager.getInstance(activity);
                    if (manager != null && manager.isRequestPinAppWidgetSupported()) {
                        requested = manager.requestPinAppWidget(new ComponentName(activity, CareWidget.class), null, null);
                    }
                }
            } catch (RuntimeException ignored) {
                // The activity can lose foreground access or the launcher can refuse the request.
            }
            JSObject result = new JSObject();
            // The launcher returns before the user confirms or cancels.
            result.put("requested", requested);
            call.resolve(result);
        });
    }

    @PluginMethod public void stopWidgetLullaby(PluginCall call) {
        call.resolve();
    }

    @PluginMethod public void publish(PluginCall call) {
        try {
            String user = UUID.fromString(call.getString("userId")).toString();
            String home = UUID.fromString(call.getString("householdId")).toString();
            String baby = UUID.fromString(call.getString("babyId")).toString();
            JSONObject auth = CareApi.credentials(call.getString("apiURL"), call.getString("apiKey"),
                call.getString("accessToken"), user, home, baby).put("memberSince", call.getString("memberSince"));
            String owner = NativeApi.widgetBinding(auth);
            String session = call.getString("sleepSessionId", "");
            if (!session.isEmpty()) session = UUID.fromString(session).toString();
            long started = session.isEmpty() ? 0L : call.getLong("sleepStartedAt", 0L);
            String ticket = call.getString("sleepTicket", "");
            if (!ticket.isEmpty()) ticket = UUID.fromString(ticket).toString();
            int ml = call.getInt("feedingMl", 120);
            auth.put("session", session);
            NativeApi.verifyWidget(auth);
            String scope;
            synchronized (CareActions.class) {
                SharedPreferences prefs = store(getContext());
                scope = owner.equals(prefs.getString("owner", null)) ? prefs.getString("scope", null) : null;
                if (scope == null) {
                    scope = CareActions.uuid();
                }
                CareActions.publish(prefs, owner, hash(user), scope, auth, ml > 0 && ml <= 3000 ? ml : 120, ticket, started, call.getData());
            }
            CareWidget.refresh(getContext());
            JSObject result = new JSObject();
            result.put("scope", scope);
            call.resolve(result);
        } catch (Exception e) {
            clear(call);
        }
    }

    @PluginMethod public void restrictUser(PluginCall call) {
        String user = call.getString("userId");
        try {
            if (user != null && hash(user).equals(store(getContext()).getString("user", null))) {
                call.resolve();
                return;
            }
        } catch (Exception ignored) { }
        clear(call);
    }

    @PluginMethod public void clear(PluginCall call) {
        boolean cleared;
        synchronized (CareActions.class) {
            cleared = CareActions.reset(store(getContext())).commit();
        }
        CareWidget.refresh(getContext());
        if (cleared) call.resolve();
        else call.reject("위젯을 초기화하지 못했어요.");
    }

    @PluginMethod public void sync(PluginCall call) {
        JSObject result = new JSObject();
        result.put("changed", CareActions.sync(getContext(), call.getString("scope")));
        call.resolve(result);
    }
}
