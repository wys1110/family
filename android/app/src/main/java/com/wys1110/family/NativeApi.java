package com.wys1110.family;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;
import static java.nio.charset.StandardCharsets.UTF_8;

/** Use only the short-lived web access token, never the previous native login. */
final class NativeApi {
    static class AccessLost extends IOException {}
    static final class LoginRequired extends AccessLost {}

    private static String id(JSONObject row, String name) throws Exception {
        String value = row.getString(name);
        if (!value.matches("[a-fA-F0-9]{8}(-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}")) throw new IOException();
        return value;
    }

    private static Object request(JSONObject auth, String path, byte[] body) throws Exception {
        HttpsURLConnection c = (HttpsURLConnection)new URL(CareApi.ORIGIN + path).openConnection();
        try {
            c.setUseCaches(false);
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(900);
            c.setReadTimeout(1100);
            c.setRequestProperty("apikey", auth.getString("key"));
            c.setRequestProperty("Authorization", "Bearer " + auth.getString("token"));
            if (body != null) {
                c.setRequestMethod("POST");
                c.setRequestProperty("Content-Type", "application/json");
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(body.length);
                try (OutputStream out = c.getOutputStream()) { out.write(body); }
            }
            int status = c.getResponseCode();
            if (status == 401) throw new LoginRequired();
            if (status == 403) throw new AccessLost();
            if (status != 200) throw new IOException();
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream data = new ByteArrayOutputStream();
                byte[] buffer = new byte[4096];
                int count;
                while ((count = in.read(buffer)) != -1) {
                    if (data.size()+count > 256*1024) throw new IOException();
                    data.write(buffer,0,count);
                }
                return new JSONTokener(data.toString("UTF-8")).nextValue();
            }
        } finally { c.disconnect(); }
    }

    static String widgetBinding(JSONObject auth) throws Exception {
        String since=auth.optString("memberSince");
        if (since.isEmpty()) throw new AccessLost();
        return CareWidgetPlugin.hash(id(auth,"user")+":"+id(auth,"home")+":"
            +id(auth,"baby")+":"+since);
    }

    static void verifyWidget(JSONObject auth) throws Exception {
        JSONObject account = (JSONObject)request(auth, "/auth/v1/user", null);
        verifyUser(auth, account);
        String home = auth.getString("home");
        byte[] payload = new JSONObject().put("p_household_id", home).toString().getBytes(UTF_8);
        Object state = request(auth, "/rest/v1/rpc/family_ios_consent_status", payload);
        if (!"approved".equals(state)) throw new AccessLost();
        String query = "/rest/v1/household_members?select=created_at,households!inner(babies!inner(id))"
            +"&user_id=eq."+auth.getString("user")+"&household_id=eq."+home
            +"&households.babies.id=eq."+auth.getString("baby")+"&households.babies.archived_at=is.null";
        verifySelection(auth, (JSONArray)request(auth, query, null));
    }

    static void verifyUser(JSONObject auth, JSONObject account) throws Exception {
        if (!auth.getString("user").equals(account.optString("id"))) throw new AccessLost();
    }

    static void verifySelection(JSONObject auth,JSONArray rows) throws Exception {
        if (rows.length()!=1 || !auth.getString("memberSince").equals(rows.getJSONObject(0).getString("created_at")))
            throw new AccessLost();
        JSONArray kids=rows.getJSONObject(0).getJSONObject("households").getJSONArray("babies");
        if (kids.length()!=1 || !auth.getString("baby").equals(kids.getJSONObject(0).getString("id")))
            throw new AccessLost();
    }

}
