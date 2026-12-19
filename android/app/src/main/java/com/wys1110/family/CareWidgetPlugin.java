package com.wys1110.family;

import android.content.Context;
import android.content.SharedPreferences;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import android.util.Base64;

final class CareWidgetPlugin {
    static SharedPreferences store(Context context) {
        SharedPreferences prefs = context.getSharedPreferences("care_dial", Context.MODE_PRIVATE);
        CareActions.discardLegacy(prefs);
        return prefs;
    }

    static String hash(String value) throws Exception {
        return Base64.encodeToString(MessageDigest.getInstance("SHA-256")
            .digest(value.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
    }
}
