package com.wys1110.family;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.UUID;
import android.util.Base64;

@CapacitorPlugin(name = "CareWidget")
public class CareWidgetPlugin extends Plugin {
    static SharedPreferences store(Context context) {
        return context.getSharedPreferences("care_dial", Context.MODE_PRIVATE);
    }

    private static String hash(String value) throws Exception {
        return Base64.encodeToString(MessageDigest.getInstance("SHA-256")
            .digest(value.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
    }

    @PluginMethod public void publish(PluginCall call) {
        try {
            String user = UUID.fromString(call.getString("userId")).toString();
            String home = UUID.fromString(call.getString("householdId")).toString();
            String baby = UUID.fromString(call.getString("babyId")).toString();
            String owner = hash(user + ":" + home + ":" + baby);
            SharedPreferences prefs = store(getContext());
            String scope = owner.equals(prefs.getString("owner", null)) ? prefs.getString("scope", null) : null;
            if (scope == null) scope = UUID.randomUUID().toString();
            String clock = call.getString("clock", "");
            String ticket = call.getString("sleepTicket", "");
            if (!ticket.isEmpty()) ticket = UUID.fromString(ticket).toString();
            if (clock.length() > 750000) throw new IllegalArgumentException();
            // Only the rendered dial and opaque selection markers are needed on Android.
            if (!prefs.edit().clear().putString("owner", owner).putString("user", hash(user))
                .putString("scope", scope).putString("clock", clock).putString("ticket", ticket)
                .putBoolean("sleeping", call.getBoolean("sleeping", false)).commit()) throw new IllegalStateException();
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
        boolean cleared = store(getContext()).edit().clear().commit();
        CareWidget.refresh(getContext());
        if (cleared) call.resolve();
        else call.reject("위젯을 초기화하지 못했어요.");
    }

    @PluginMethod public void sync(PluginCall call) {
        JSObject result = new JSObject();
        result.put("changed", false); // All writes go through the app.
        call.resolve(result);
    }
}
