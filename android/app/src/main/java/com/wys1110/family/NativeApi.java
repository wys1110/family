package com.wys1110.family;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.security.MessageDigest;
import java.security.SecureRandom;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;
import static java.nio.charset.StandardCharsets.UTF_8;

class NativeApi {
    private static final String KEY = joinKey("sb", "publishable", "PlEeuwC", "", "Ft2Gtv3iT4OcA", "hV461WbY");
    private static String joinKey(String... values) {
        StringBuilder key = new StringBuilder();
        for (String value : values) {
            if (key.length() > 0) key.append('_');
            key.append(value);
        }
        return key.toString();
    }
    private static final String RETURN = "https://wys1110.github.io/family/install/return.html";
    private static final String SESSION = "native.session.v1", ATTEMPT = "native.pkce.v1";
    // Serialize refresh-token rotation across the activity and background readers.
    private static final Object AUTH = new Object();
    private static volatile NativeSession active;
    private final Context context;
    private final SharedPreferences prefs;
    private volatile NativeSession scope;

    NativeApi(Context context) {
        this.context = context.getApplicationContext();
        prefs = context.getSharedPreferences("native_login", Context.MODE_PRIVATE);
    }

    static final class AccessLost extends IOException {
        AccessLost() { super("로그인과 가족 권한을 다시 확인해 주세요."); }
    }

    private static final class HttpError extends IOException {
        final int status;
        HttpError(int status) {
            super(status == 409 ? "다른 기기의 변경을 확인해 주세요." : "요청을 처리하지 못했어요. 다시 시도해 주세요.");
            this.status = status;
        }
    }

    private static byte[] send(String method, String path, String token, byte[] body, String mime) throws Exception {
        return send(method,path,token,body,mime,8000,15000);
    }

    private static byte[] send(String method, String path, String token, byte[] body, String mime,
                               int connectTimeout, int readTimeout) throws Exception {
        HttpsURLConnection c = (HttpsURLConnection)new URL(CareApi.ORIGIN + path).openConnection();
        try {
            c.setUseCaches(false);
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(connectTimeout);
            c.setReadTimeout(readTimeout);
            c.setRequestMethod(method);
            c.setRequestProperty("apikey",KEY);
            if (token != null) c.setRequestProperty("Authorization","Bearer " + token);
            if (path.startsWith("/rest/v1/")) c.setRequestProperty("Prefer","return=representation");
            if (body != null) {
                c.setRequestProperty("Content-Type",mime);
                if (path.startsWith("/storage/")) c.setRequestProperty("x-upsert","false");
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(body.length);
                try (OutputStream out = c.getOutputStream()) { out.write(body); }
            }
            int status = c.getResponseCode();
            if (status < 200 || status >= 300) throw new HttpError(status);
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream data = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                int count;
                while ((count = in.read(buffer)) != -1) {
                    if (data.size()+count > 20*1024*1024) throw new IOException();
                    data.write(buffer,0,count);
                }
                return data.toByteArray();
            }
        } finally {
            c.disconnect();
        }
    }

    static Object decode(byte[] data, boolean requireRows) throws Exception {
        Object value = data.length == 0 ? null : new JSONTokener(new String(data,UTF_8)).nextValue();
        if (requireRows && (!(value instanceof JSONArray) || ((JSONArray)value).length() == 0))
            throw new IOException("저장을 확인하지 못했어요. 최신 내용을 다시 확인해 주세요.");
        return value == JSONObject.NULL ? null : value;
    }

    private static Object json(String method, String path, String token, Object body) throws Exception {
        byte[] result = send(method,path,token,body == null ? null : body.toString().getBytes(UTF_8),"application/json");
        return decode(result,!method.equals("GET") && path.startsWith("/rest/v1/") && !path.startsWith("/rest/v1/rpc/"));
    }

    private void clearWidget() {
        synchronized (CareActions.class) {
            SharedPreferences widget = CareWidgetPlugin.store(context);
            CareActions.reset(widget).commit();
        }
        CareWidget.refresh(context);
    }

    private void invalidate() {
        prefs.edit().remove("widgetBinding").apply();
        active = null;
        scope = null;
        clearWidget();
    }

    void logout() {
        String old;
        synchronized (AUTH) {
            old = prefs.getString(SESSION,null);
            prefs.edit().clear().commit();
            invalidate();
        }
        if (old != null) new Thread(() -> {
            try {
                String token = CareVault.open(SESSION,old).getString("access_token");
                send("POST","/auth/v1/logout?scope=local",token,null,null);
            } catch (Exception ignored) { /* local credentials already erased */ }
        }).start();
    }

    private void exchange(String grant, JSONObject body, String expectedUser) throws Exception {
        JSONObject result = (JSONObject)json("POST","/auth/v1/token?grant_type="+grant,null,body);
        String id = NativeSession.id(result.getJSONObject("user"),"id");
        if (expectedUser != null && !id.equals(expectedUser)) throw new AccessLost();
        JSONObject saved = new JSONObject().put("user",id)
            .put("access_token",result.getString("access_token")).put("refresh_token",result.getString("refresh_token"))
            .put("expiry",System.currentTimeMillis()+1000L*result.getLong("expires_in"));
        if (!prefs.edit().putString(SESSION,CareVault.seal(SESSION,saved)).remove(ATTEMPT).commit()) throw new IOException();
    }

    private static String base64(byte[] value) {
        return Base64.encodeToString(value,Base64.NO_WRAP | Base64.NO_PADDING | Base64.URL_SAFE);
    }

    Uri login(String email, String password) throws Exception {
        synchronized (AUTH) {
            if (prefs.contains(SESSION)) throw new AccessLost();
            prefs.edit().remove(ATTEMPT).commit();
            if (password != null) {
                exchange("password",new JSONObject().put("email",email).put("password",password),null);
                return null;
            }
            byte[] random = new byte[32];
            new SecureRandom().nextBytes(random);
            String verifier = base64(random);
            String challenge = base64(MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(UTF_8)));
            JSONObject attempt = new JSONObject().put("verifier",verifier).put("time",System.currentTimeMillis());
            if (!prefs.edit().putString(ATTEMPT,CareVault.seal(ATTEMPT,attempt)).commit()) throw new IOException();
            if (email == null) return Uri.parse(CareApi.ORIGIN+"/auth/v1/authorize").buildUpon()
                .appendQueryParameter("provider","google").appendQueryParameter("redirect_to",RETURN)
                .appendQueryParameter("code_challenge",challenge).appendQueryParameter("code_challenge_method","s256").build();
            json("POST","/auth/v1/otp?redirect_to="+Uri.encode(RETURN),null,new JSONObject().put("email",email)
                .put("create_user",true).put("code_challenge",challenge).put("code_challenge_method","s256"));
            return null;
        }
    }

    void exchangeCode(String code) throws Exception {
        synchronized (AUTH) {
            if (prefs.contains(SESSION) || !prefs.contains(ATTEMPT)) throw new AccessLost();
            JSONObject attempt = CareVault.open(ATTEMPT,prefs.getString(ATTEMPT,""));
            long age = System.currentTimeMillis()-attempt.getLong("time");
            if (age < 0 || age >= 600000) throw new AccessLost();
            exchange("pkce",new JSONObject().put("auth_code",code).put("code_verifier",attempt.getString("verifier")),null);
        }
    }

    private String token() throws Exception {
        if (!prefs.contains(SESSION)) throw new AccessLost();
        JSONObject saved;
        try { saved = CareVault.open(SESSION,prefs.getString(SESSION,"")); }
        catch (Exception unreadable) {
            logout();
            throw new AccessLost();
        }
        if (saved.getLong("expiry") <= System.currentTimeMillis()+60000) {
            try {
                exchange("refresh_token",new JSONObject().put("refresh_token",saved.getString("refresh_token")),saved.getString("user"));
            } catch (HttpError error) {
                if (error.status != 400 && error.status != 401 && error.status != 403) throw error;
                logout();
                throw new AccessLost();
            }
            saved = CareVault.open(SESSION,prefs.getString(SESSION,""));
        }
        return saved.getString("access_token");
    }

    private static Object consent(String token, String family, String action) throws Exception {
        return json("POST","/rest/v1/rpc/family_ios_consent_"+action,token,new JSONObject().put("p_household_id",family));
    }

    JSONObject restore() throws Exception {
        synchronized (AUTH) {
            if (!prefs.contains(SESSION)) {
                invalidate();
                return null;
            }
            try {
                String token = token();
                JSONObject account = (JSONObject)json("GET","/auth/v1/user",token,null);
                String user = NativeSession.id(account,"id");
                JSONArray memberships = (JSONArray)json("GET","/rest/v1/household_members?select=household_id,role,created_at,households(id,name)&user_id=eq."
                    +user+"&order=created_at.asc",token,null);
                NativeSession base = new NativeSession(account,memberships,prefs.getString("family",""));
                if (active != null && (!active.family.equals(base.family) || !active.since.equals(base.since))) invalidate();
                String state = base.family.isEmpty() ? "none" : (String)consent(token,base.family,"status");
                if (!"none".equals(state) && !"pending".equals(state) && !"approved".equals(state)) {
                    invalidate();
                    throw new AccessLost();
                }
                JSONArray kids = "approved".equals(state) ? (JSONArray)json("GET",
                    "/rest/v1/babies?select=id,name,birth_date,household_id&archived_at=is.null&order=birth_date.asc,id.asc&household_id=eq."+base.family,token,null) : new JSONArray();
                NativeSession resolved = new NativeSession(base,state,kids,prefs.getString("child",""));
                if (!resolved.matches(active)) {
                    invalidate();
                    active = resolved;
                }
                scope = active;
                boolean admin = Boolean.TRUE.equals(json("POST","/rest/v1/rpc/is_platform_admin",token,new JSONObject()));
                return resolved.info.put("admin",admin);
            } catch (AccessLost lost) {
                if (!prefs.contains(SESSION)) return null;
                throw lost;
            } catch (HttpError error) {
                if (error.status == 401) { logout(); return null; }
                if (error.status == 403) { invalidate(); throw new AccessLost(); }
                throw error;
            }
        }
    }

    private NativeSession checked() throws AccessLost {
        NativeSession current = scope;
        if (current == null || current != active) throw new AccessLost();
        return current;
    }

    boolean current(String user, String family, String child) {
        NativeSession s = scope;
        return s != null && s == active && s.user.equals(user) && s.family.equals(family) && s.child.equals(child);
    }

    void selectFamily(String id) throws Exception { select(id,true); }
    void selectChild(String id) throws Exception { select(id,false); }

    private void select(String id, boolean family) throws Exception {
        synchronized (AUTH) {
            checked();
            SharedPreferences.Editor edit = prefs.edit();
            if (family) edit.putString("family",id).remove("child");
            else edit.putString("child",id);
            if (!edit.commit()) throw new IOException();
            invalidate();
        }
    }

    void requestConsent() throws Exception {
        synchronized (AUTH) {
            String family = checked().family;
            if (family.isEmpty()) throw new AccessLost();
            consent(token(),family,"request");
        }
    }

    private String authorized(NativeSession current, boolean care) throws Exception {
        synchronized (AUTH) {
            if (checked() != current) throw new AccessLost();
            String token = token();
            if (care && (!current.approved || !"approved".equals(consent(token,current.family,"status")))) {
                invalidate();
                throw new AccessLost();
            }
            return token;
        }
    }

    void revokeConsent() throws Exception {
        synchronized (AUTH) {
            NativeSession s = checked();
            if (s.family.isEmpty()) throw new AccessLost();
            // Never keep a cached approval after a lost revoke response.
            invalidate();
            if (!"none".equals(consent(token(),s.family,"revoke"))) throw new AccessLost();
        }
    }

    JSONObject widgetAuth() throws Exception {
        NativeSession s = checked();
        if (s.child.isEmpty()) throw new AccessLost();
        String token = authorized(s,true);
        synchronized (AUTH) {
            if (checked()!=s || s.since.isEmpty()) throw new AccessLost();
            String binding = CareWidgetPlugin.hash(s.user+":"+s.family+":"+s.child+":"+s.since);
            if (!prefs.edit().putString("widgetBinding",binding).commit()) throw new IOException();
            return CareApi.credentials(CareApi.ORIGIN,KEY,token,s.user,s.family,s.child).put("memberSince",s.since);
        }
    }

    static String widgetBinding(JSONObject auth) throws Exception {
        String since=auth.optString("memberSince");
        if (since.isEmpty()) throw new AccessLost();
        return CareWidgetPlugin.hash(NativeSession.id(auth,"user")+":"+NativeSession.id(auth,"home")+":"
            +NativeSession.id(auth,"baby")+":"+since);
    }

    boolean widgetCurrent(String binding) {
        return prefs.contains(SESSION) && binding.equals(prefs.getString("widgetBinding",null));
    }

    // A broadcast must not wait on the foreground refresh lock. Use the current
    // encrypted native session, never the bearer token cached by an old widget.
    void verifyWidget(JSONObject auth, String binding) throws Exception {
        if (!widgetCurrent(binding)) throw new AccessLost();
        JSONObject saved=CareVault.open(SESSION,prefs.getString(SESSION,""));
        if (!saved.getString("user").equals(auth.getString("user"))) throw new AccessLost();
        if (saved.getLong("expiry")<=System.currentTimeMillis()+10000) throw new IOException();
        String token=saved.getString("access_token");
        String home=auth.getString("home");
        byte[] payload=new JSONObject().put("p_household_id",home).toString().getBytes(UTF_8);
        try {
            Object state=decode(send("POST","/rest/v1/rpc/family_ios_consent_status",token,payload,"application/json",900,1100),false);
            if (!"approved".equals(state)) throw new AccessLost();
            String query="/rest/v1/household_members?select=created_at,households!inner(babies!inner(id))"
                +"&user_id=eq."+auth.getString("user")+"&household_id=eq."+home
                +"&households.babies.id=eq."+auth.getString("baby")+"&households.babies.archived_at=is.null";
            JSONArray rows=(JSONArray)decode(send("GET",query,token,null,null,900,1100),false);
            verifySelection(auth,rows);
        } catch (HttpError error) {
            if (error.status==401 || error.status==403) throw new AccessLost();
            throw error;
        }
        auth.put("token",token).put("key",KEY);
    }

    static void verifySelection(JSONObject auth,JSONArray rows) throws Exception {
        if (rows.length()!=1 || !auth.getString("memberSince").equals(rows.getJSONObject(0).getString("created_at")))
            throw new AccessLost();
        JSONArray kids=rows.getJSONObject(0).getJSONObject("households").getJSONArray("babies");
        if (kids.length()!=1 || !auth.getString("baby").equals(kids.getJSONObject(0).getString("id")))
            throw new AccessLost();
    }

    Object request(String method, String path, Object body) throws Exception {
        return perform(method,path,body,null);
    }

    byte[] download(String path) throws Exception { return (byte[])perform("GET",path,null,null); }
    void upload(String path, byte[] bytes, String mime) throws Exception { perform("POST",path,bytes,mime); }

    private Object perform(String method, String path, Object body, String mime) throws Exception {
        NativeSession s = checked();
        boolean storage = path.startsWith("/storage/v1/");
        if (storage) s.storage(path,!method.equals("GET"));
        else if (path.startsWith("/rest/v1/")) path = s.scoped(method,path,body);
        else throw new AccessLost();
        try {
            String token = authorized(s,storage || NativeSession.care(path.split("[?]",2)[0].substring("/rest/v1/".length())));
            Object result = storage ? send(method,path,token,(byte[])body,mime) : json(method,path,token,body);
            if (checked() != s) throw new AccessLost();
            return result;
        } catch (HttpError error) {
            if (error.status != 401 && error.status != 403) throw error;
            synchronized (AUTH) {
                if (s == active) {
                    if (error.status == 401) logout();
                    else invalidate();
                }
            }
            throw new AccessLost();
        }
    }
}
