package com.wys1110.family;

import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.UUID;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;
import static java.nio.charset.StandardCharsets.UTF_8;

final class CareApi {
    static final String ORIGIN = "https://ljutcgmgtqfkwkxdbiyb.supabase.co";

    static JSONObject credentials(String origin, String key, String token, String user, String home, String baby) throws Exception {
        if ((!ORIGIN.equals(origin) && !(ORIGIN + "/").equals(origin)) || !key.matches("sb_publishable_[A-Za-z0-9_-]+"))
            throw new IllegalArgumentException();
        // Check selection consistency locally. Supabase verifies the signature and applies RLS.
        String[] parts = token.split("\\.");
        if (parts.length != 3) throw new IllegalArgumentException();
        JSONObject claims = new JSONObject(new String(Base64.decode(parts[1], Base64.URL_SAFE | Base64.NO_WRAP), UTF_8));
        if (!user.equals(claims.getString("sub")) || !"authenticated".equals(claims.getString("role")))
            throw new IllegalArgumentException();
        return new JSONObject().put("token", token).put("key", key).put("user", user).put("home", home).put("baby", baby);
    }

    // These labels are also the exact values used by the family growth records.
    static String optionName(String action) {
        return switch (action) {
            case "left" -> "왼쪽";
            case "right" -> "오른쪽";
            case "bilateral" -> "양쪽";
            case "rice" -> "미음";
            case "beef" -> "소고기 쌀죽";
            case "med1" -> "지사제";
            case "med2" -> "해열제";
            case "med3" -> "설사약";
            case "med4" -> "철분제";
            default -> throw new IllegalArgumentException();
        };
    }

    static JSONObject operation(JSONObject auth, String action, int amount, Date now) throws Exception {
        String id = UUID.randomUUID().toString();
        JSONObject op = new JSONObject().put("action", action).put("at", now.getTime());
        JSONObject body = new JSONObject();
        if ("start".equals(action) || "stop".equals(action)) {
            boolean stop = "stop".equals(action);
            String session = auth.getString("session");
            if (stop == session.isEmpty()) throw new IllegalArgumentException();
            SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
            iso.setTimeZone(TimeZone.getTimeZone("UTC"));
            body.put("p_household_id", auth.getString("home")).put("p_baby_id", auth.getString("baby"))
                .put("p_session_id", stop ? session : id).put("p_action", action)
                .put(stop ? "p_ended_at" : "p_started_at", iso.format(now));
        } else {
            body.put("id", id).put("household_id", auth.getString("home")).put("baby_id", auth.getString("baby"))
                .put("created_by", auth.getString("user"))
                .put("entry_date", new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now))
                .put("entry_time", new SimpleDateFormat("HH:mm", Locale.US).format(now));
            switch (action) {
                case "formula", "pumped" -> {
                    if (amount < 1 || amount > 3000) throw new IllegalArgumentException();
                    // feeding-db-compat.js stores both bottles as 젖병 and distinguishes them by title.
                    body.put("title", action.equals("formula") ? "분유 수유" : "유축모유 수유")
                        .put("category", "수유·이유식").put("feeding_type", "젖병").put("feeding_ml", amount);
                }
                case "left", "right", "bilateral" -> {
                    if (amount < 5 || amount > 120 || amount % 5 != 0) throw new IllegalArgumentException();
                    body.put("title", "모유 수유").put("category", "수유·이유식").put("feeding_type", "모유")
                        .put("feeding_side", optionName(action)).put("feeding_minutes", amount);
                }
                case "rice", "beef" -> {
                    if (amount < 10 || amount > 3000 || amount % 10 != 0) throw new IllegalArgumentException();
                    String food = optionName(action);
                    body.put("title", food).put("category", "수유·이유식").put("feeding_type", "이유식")
                        .put("feeding_ml", amount).put("note", food + " · " + amount + "cc");
                }
                case "med1", "med2", "med3", "med4" -> {
                    if (amount != 0) throw new IllegalArgumentException();
                    String name = optionName(action);
                    body.put("category", "건강·병원").put("title", "약 복용 · " + name).put("note", "약 이름: " + name);
                }
                case "wet", "stool", "both" -> {
                    String kind = action.equals("wet") ? "소변" : action.equals("stool") ? "대변" : "소변·대변";
                    body.put("title", "기저귀 교체").put("category", "기저귀").put("diaper_kind", kind);
                }
                default -> throw new IllegalArgumentException();
            }
        }
        return op.put("body", body);
    }

    static final class Rejected extends Exception {}

    static JSONObject post(JSONObject auth, JSONObject op) throws Exception {
        JSONObject body = op.getJSONObject("body");
        boolean sleep = body.has("p_session_id");
        String path = sleep ? "rpc/change_family_sleep" : "growth_entries?select=id";
        HttpsURLConnection connection = (HttpsURLConnection) new URL(ORIGIN + "/rest/v1/" + path).openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setConnectTimeout(2800);
            connection.setReadTimeout(3500);
            connection.setRequestMethod("POST");
            connection.setDoOutput(true);
            connection.setRequestProperty("Authorization", "Bearer " + auth.getString("token"));
            connection.setRequestProperty("apikey", auth.getString("key"));
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setRequestProperty("Cache-Control", "no-store");
            if (!sleep) connection.setRequestProperty("Prefer", "resolution=ignore-duplicates,return=representation");
            byte[] bytes = body.toString().getBytes(UTF_8);
            connection.setFixedLengthStreamingMode(bytes.length);
            try (OutputStream output = connection.getOutputStream()) { output.write(bytes); }
            int status = connection.getResponseCode();
            if (status == 400 || status == 403 || status == 409 || status == 422) throw new Rejected();
            if (status < 200 || status >= 300) throw new IOException();
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            try (InputStream input = connection.getInputStream()) {
                byte[] chunk = new byte[2048];
                int n;
                while ((n = input.read(chunk)) != -1) {
                    if (buffer.size() + n > 65536) throw new IOException();
                    buffer.write(chunk, 0, n);
                }
            }
            String text = buffer.toString("UTF-8");
            if (sleep) {
                JSONObject session = new JSONObject(text).getJSONObject("session");
                if (!auth.getString("home").equals(session.getString("household_id"))
                    || !auth.getString("baby").equals(session.getString("baby_id"))) throw new IOException();
                return session;
            }
            JSONArray rows = new JSONArray(text);
            if (rows.length() == 0) return null; // Prior insert, never overwrite a family edit.
            if (rows.length() != 1 || !body.getString("id").equals(rows.getJSONObject(0).getString("id"))) throw new IOException();
            return rows.getJSONObject(0);
        } finally {
            connection.disconnect();
        }
    }
}
