package com.wys1110.family;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.Date;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.json.JSONObject;

/** One durable operation per selection. No network I/O while holding the preferences lock. */
final class CareActions {
    private static final Set<String> active = new HashSet<>();
    static synchronized boolean isSaving(String scope) { return active.contains(scope); }
    static String uuid() { return UUID.randomUUID().toString(); }

    static SharedPreferences.Editor reset(SharedPreferences prefs) {
        // Logout removes credentials and displayed data. Pending writes contain no tokens
        // and can only be replayed with a fresh session for this same user/family/baby.
        SharedPreferences.Editor edit = prefs.edit();
        for (String key : prefs.getAll().keySet()) if (!key.startsWith("outbox:")) edit.remove(key);
        return edit;
    }

    static synchronized void publish(SharedPreferences prefs, String owner, String userHash, String scope,
                                     JSONObject auth, String clock, int ml, String ticket, long started) throws Exception {
        boolean same = scope.equals(prefs.getString("scope", ""));
        boolean pending = prefs.contains("outbox:" + owner);
        String previous = prefs.getString("revision", "");
        String session = auth.getString("session");
        boolean rotate = !same || previous.isEmpty() || !ticket.equals(prefs.getString("ticket", ""))
            || started != prefs.getLong("sleepStartedAt", 0) || ml != prefs.getInt("feedingMl", 120);
        String encrypted = CareVault.seal("session:" + scope, auth);
        SharedPreferences.Editor edit = same ? prefs.edit() : reset(prefs);
        if (rotate) edit.putString("revision", uuid()).putString("mode", "").remove("editId");
        if (pending && !isSaving(scope)) edit.putString("notice", "저장 대기 · 다시 시도");
        if (!edit.putString("owner", owner).putString("user", userHash).putString("scope", scope)
            .putString("credentials", encrypted).putString("clock", clock).putString("ticket", ticket)
            .putBoolean("sleeping", !session.isEmpty()).putLong("sleepStartedAt", started)
            .putBoolean("pending", pending).putBoolean("saving", isSaving(scope)).putInt("feedingMl", ml)
            .commit()) throw new IllegalStateException();
    }

    static void save(Context context, String scope, String revision, String action, int amount) {
        SharedPreferences prefs = CareWidgetPlugin.store(context);
        JSONObject auth, op;
        String outbox;
        synchronized (CareActions.class) {
            if (scope == null || scope.isEmpty() || !scope.equals(prefs.getString("scope", null))
                || revision == null || !revision.equals(prefs.getString("revision", null)) || isSaving(scope)) return;
            outbox = "outbox:" + prefs.getString("owner", "");
            boolean retry = "retry".equals(action);
            if (retry != prefs.contains(outbox)) return;
            try {
                auth = CareVault.open("session:" + scope, prefs.getString("credentials", ""));
                if (!retry && ("start".equals(action) || "stop".equals(action)) && prefs.getString("ticket", "").isEmpty())
                    throw new IllegalArgumentException();
                op = retry ? CareVault.open(outbox, prefs.getString(outbox, "")) : CareApi.operation(auth, action, amount, new Date());
                if (!prefs.edit().putString(outbox, CareVault.seal(outbox, op)).putBoolean("pending", true)
                    .putBoolean("saving", true).putString("revision", uuid()).putString("mode", "").remove("editId")
                    .putString("notice", "저장 중…").commit()) throw new IllegalStateException();
                active.add(scope);
            } catch (Exception e) {
                prefs.edit().putString("notice", "저장 불가 · 앱 확인").putBoolean("saving", false).apply();
                CareWidget.refresh(context);
                return;
            }
        }
        try {
            CareWidget.refresh(context);
            JSONObject response = CareApi.post(auth, op);
            synchronized (CareActions.class) {
                if (!scope.equals(prefs.getString("scope", null))) return;
                SharedPreferences.Editor edit = prefs.edit();
                String notice = "저장 완료";
                if (op.getJSONObject("body").has("p_session_id")) {
                    String id = op.getJSONObject("body").getString("p_session_id");
                    boolean start = "start".equals(op.getString("action"));
                    boolean sameSession = id.equals(response.getString("id"));
                    boolean live = response.isNull("ended_at") && response.isNull("cancelled_at");
                    JSONObject current = CareVault.open("session:" + scope, prefs.getString("credentials", ""));
                    String session = current.getString("session");
                    // A different active timer or a previously closed session must never become a stop target.
                    if (!sameSession || !response.isNull("cancelled_at") || start != live
                        || (!session.isEmpty() && !session.equals(id))) {
                        edit.putString("ticket", "");
                        notice = "수면 변경됨 · 앱 확인";
                    } else {
                        current.put("session", start ? id : "");
                        edit.putString("credentials", CareVault.seal("session:" + scope, current))
                            .putLong("sleepStartedAt", start ? op.getLong("at") : 0)
                            .putBoolean("sleeping", start).putString("ticket", uuid());
                        notice = start ? "수면 시작" : "수면 종료";
                    }
                } else if (response == null) {
                    notice = "중복 요청 · 앱 확인";
                } else if ("formula".equals(op.getString("action"))) {
                    edit.putInt("feedingMl", op.getJSONObject("body").getInt("feeding_ml"));
                }
                finish(edit, outbox, notice);
            }
        } catch (CareApi.Rejected e) {
            synchronized (CareActions.class) {
                if (scope.equals(prefs.getString("scope", null))) finish(prefs.edit(), outbox, "저장 거절 · 앱 확인");
            }
        } catch (Exception e) {
            synchronized (CareActions.class) {
                if (scope.equals(prefs.getString("scope", null))) prefs.edit().putBoolean("saving", false)
                    .putString("notice", "저장 대기 · 앱 연결").putString("revision", uuid()).commit();
            }
        } finally {
            synchronized (CareActions.class) { active.remove(scope); }
            CareWidget.refresh(context);
        }
    }

    private static void finish(SharedPreferences.Editor edit, String outbox, String notice) {
        edit.remove(outbox).putBoolean("pending", false).putBoolean("saving", false).putBoolean("changed", true)
            .putString("revision", uuid()).putString("notice", notice).commit();
    }

    static boolean sync(Context context, String scope) {
        SharedPreferences prefs = CareWidgetPlugin.store(context);
        if (scope == null || scope.isEmpty()) return false;
        save(context, scope, prefs.getString("revision", null), "retry", 0);
        synchronized (CareActions.class) {
            if (!scope.equals(prefs.getString("scope", null)) || !prefs.getBoolean("changed", false)) return false;
            prefs.edit().remove("changed").apply();
            return true;
        }
    }
}
