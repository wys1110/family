package com.wys1110.family;

import android.content.Context;
import android.content.SharedPreferences;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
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

    static synchronized void discardLegacy(SharedPreferences prefs) {
        if (!prefs.getBoolean("nativeVerified",false) && (prefs.contains("scope") || prefs.contains("credentials")
                || prefs.contains("babyName") || prefs.contains("babyPhoto"))) reset(prefs).commit();
    }

    static synchronized void publish(SharedPreferences prefs, String owner, String userHash, String scope,
                                     JSONObject auth, int ml, String ticket, long started,
                                     JSONObject summary) throws Exception {
        if (!owner.equals(NativeApi.widgetBinding(auth))) throw new NativeApi.AccessLost();
        boolean same = scope.equals(prefs.getString("scope", ""));
        boolean pending = prefs.contains("outbox:" + owner);
        String previous = prefs.getString("revision", "");
        String session = auth.getString("session");
        boolean rotate = !same || previous.isEmpty() || !ticket.equals(prefs.getString("ticket", ""))
            || started != prefs.getLong("sleepStartedAt", 0) || ml != prefs.getInt("feedingMl", 120);
        String encrypted = CareVault.seal("session:" + scope, auth);
        SharedPreferences.Editor edit = same ? prefs.edit() : reset(prefs);
        if (summary != null) {
            String name = summary.isNull("babyName") ? "" : summary.optString("babyName", "").trim();
            String photo = summary.optString("babyPhoto", "");
            int age = summary.optInt("babyAgeDays", -1);
            edit.putString("babyName", name.isEmpty() || name.length() > 100 ? "아기" : name)
                .putInt("babyAgeDays", age < 0 ? -1 : age).putString("ageDay", summary.optString("summaryDay", ""));
            if (CareWidget.photo(photo) != null) edit.putString("babyPhoto", photo);
            else edit.remove("babyPhoto");
        }
        // The first publish on resume can precede sync and still contain pre-save records.
        if (summary != null && (!same || (!isSaving(scope) && !prefs.getBoolean("changed", false)))) {
            publishSummary(edit, summary, today());
        }
        if (rotate) edit.putString("revision", uuid()).putString("mode", "").remove("editId").remove("draftMedicine");
        if (pending && !isSaving(scope)) edit.putString("notice", "저장 대기 · 다시 시도");
        if (!edit.putBoolean("nativeVerified",true).putString("owner", owner).putString("user", userHash).putString("scope", scope)
            .putString("credentials", encrypted).remove("clock").putString("ticket", ticket)
            .putBoolean("sleeping", !session.isEmpty()).putLong("sleepStartedAt", started)
            .putBoolean("pending", pending).putBoolean("saving", isSaving(scope)).putInt("feedingMl", ml)
            .commit()) throw new IllegalStateException();
    }

    static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    static String ageLabel(int age, String day, String today) {
        if (age < 0) return "";
        if (!day.isEmpty() && !today.equals(day)) {
            // Compare local calendar dates in UTC so a daylight-saving transition still counts as one day.
            SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            format.setTimeZone(TimeZone.getTimeZone("UTC"));
            format.setLenient(false);
            try {
                age += (int) ((format.parse(today).getTime() - format.parse(day).getTime()) / 86400000L);
            } catch (java.text.ParseException ignored) { return ""; }
        }
        return age < 0 ? "" : "D+" + age;
    }

    private static final String[] MILK_TOTALS = {"formulaTodayMl", "breastTodayMinutes", "pumpedTodayMl"};

    static long lastMealAt(SharedPreferences prefs) {
        return prefs.getLong("lastMealAt", prefs.getLong("lastFormulaAt", 0));
    }

    static void publishSummary(SharedPreferences.Editor edit, JSONObject summary, String today) {
        // A fresh snapshot can move the latest meal back after a family edit or deletion.
        String mealKey = summary.has("lastMealAt") ? "lastMealAt" : "lastFormulaAt";
        edit.putLong("lastMealAt", Math.max(0L, summary.optLong(mealKey, 0)));
        for (String key : new String[]{"lastFormulaAt", "lastSleepAt", "lastDiaperAt"}) {
            edit.putLong(key, Math.max(0L, summary.optLong(key, 0)));
        }
        boolean current = today.equals(summary.optString("summaryDay"));
        edit.putString("summaryDay", today);
        for (String key : MILK_TOTALS) edit.putInt(key, current ? Math.max(0, summary.optInt(key, 0)) : 0);
    }

    static void confirmed(SharedPreferences prefs, SharedPreferences.Editor edit, JSONObject op, String today) throws Exception {
        long at = op.getLong("at");
        if ("수유·이유식".equals(op.getJSONObject("body").optString("category"))) {
            edit.putLong("lastMealAt", Math.max(lastMealAt(prefs), at));
        }
        switch (op.getString("action")) {
            case "stop" -> edit.putLong("lastSleepAt", Math.max(prefs.getLong("lastSleepAt", 0),
                op.optLong("sleepStartedAt", prefs.getLong("sleepStartedAt", 0))));
            case "wet", "stool", "both" -> edit.putLong("lastDiaperAt", Math.max(prefs.getLong("lastDiaperAt", 0), at));
            case "formula", "pumped", "left", "right", "bilateral" -> {
                JSONObject body = op.getJSONObject("body");
                String key = switch (op.getString("action")) {
                    case "formula" -> "formulaTodayMl";
                    case "pumped" -> "pumpedTodayMl";
                    default -> "breastTodayMinutes";
                };
                int amount = body.getInt(key.equals("breastTodayMinutes") ? "feeding_minutes" : "feeding_ml");
                if (key.equals("formulaTodayMl")) edit.putInt("feedingMl", amount)
                    .putLong("lastFormulaAt", Math.max(prefs.getLong("lastFormulaAt", 0), at));
                boolean current = today.equals(prefs.getString("summaryDay", ""));
                if (!current) {
                    edit.putString("summaryDay", today);
                    for (String field : MILK_TOTALS) edit.putInt(field, 0);
                }
                if (today.equals(body.getString("entry_date")))
                    edit.putInt(key, (current ? prefs.getInt(key, 0) : 0) + amount);
            }
        }
    }

    static void save(Context context, String scope, String revision, String action, int amount) {
        SharedPreferences prefs = CareWidgetPlugin.store(context);
        JSONObject auth, op;
        String outbox, binding;
        synchronized (CareActions.class) {
            if (scope == null || scope.isEmpty() || !scope.equals(prefs.getString("scope", null))
                || revision == null || !revision.equals(prefs.getString("revision", null)) || isSaving(scope)) return;
            outbox = "outbox:" + prefs.getString("owner", "");
            boolean retry = "retry".equals(action);
            if (retry != prefs.contains(outbox)) return;
            try {
                auth = CareVault.open("session:" + scope, prefs.getString("credentials", ""));
                binding = NativeApi.widgetBinding(auth);
                if (!binding.equals(prefs.getString("owner",""))) throw new NativeApi.AccessLost();
                if (!retry && ("start".equals(action) || "stop".equals(action)) && prefs.getString("ticket", "").isEmpty())
                    throw new IllegalArgumentException();
                op = retry ? CareVault.open(outbox, prefs.getString(outbox, "")) : CareApi.operation(auth, action, amount, new Date());
                if (!retry) op.put("memberSince", auth.getString("memberSince"));
                verifyOperation(auth,op);
                if (!retry && "stop".equals(action)) op.put("sleepStartedAt", prefs.getLong("sleepStartedAt", 0));
                if (!prefs.edit().putString(outbox, CareVault.seal(outbox, op)).putBoolean("pending", true)
                    .putBoolean("saving", true).putString("revision", uuid()).putString("mode", "").remove("editId")
                    .remove("draftMedicine").putString("notice", "저장 중…").commit()) throw new IllegalStateException();
                active.add(scope);
            } catch (NativeApi.AccessLost lost) {
                reset(prefs).commit();
                CareWidget.refresh(context);
                return;
            } catch (Exception e) {
                prefs.edit().putString("notice", "저장 불가 · 앱 확인").putBoolean("saving", false).apply();
                CareWidget.refresh(context);
                return;
            }
        }
        try {
            CareWidget.refresh(context);
            // Leave time for the existing widget POST and goAsync completion.
            java.util.concurrent.FutureTask<Void> verify=new java.util.concurrent.FutureTask<>(()->{
                NativeApi.verifyWidget(auth);
                return null;
            });
            new Thread(verify,"care-permission").start();
            try {
                verify.get(2400,java.util.concurrent.TimeUnit.MILLISECONDS);
            } catch (java.util.concurrent.ExecutionException failure) {
                if (failure.getCause() instanceof NativeApi.AccessLost) throw new NativeApi.AccessLost();
                throw failure;
            } finally { verify.cancel(true); }
            synchronized (CareActions.class) {
                if (!scope.equals(prefs.getString("scope",null))) return;
                if (!binding.equals(prefs.getString("owner",null))) throw new NativeApi.AccessLost();
            }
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
                        if (!start) confirmed(prefs, edit, op, today());
                        notice = start ? "수면 시작" : "수면 종료";
                    }
                } else if (response == null) {
                    notice = "중복 요청 · 앱 확인";
                } else {
                    confirmed(prefs, edit, op, today());
                }
                finish(edit, outbox, notice);
            }
        } catch (NativeApi.AccessLost lost) {
            synchronized (CareActions.class) {
                if (scope.equals(prefs.getString("scope",null))) {
                    SharedPreferences.Editor edit=reset(prefs);
                    // An expired web token must not discard a queued tap. The next
                    // login can retry only with the same membership and child.
                    if (!"retry".equals(action) && !(lost instanceof NativeApi.LoginRequired)) edit.remove(outbox);
                    edit.commit();
                }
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

    static void verifyOperation(JSONObject auth, JSONObject op) throws Exception {
        JSONObject body=op.getJSONObject("body");
        boolean sleep=body.has("p_session_id");
        String prefix=sleep ? "p_" : "";
        if (!auth.getString("memberSince").equals(op.optString("memberSince"))
            || !auth.getString("home").equals(body.optString(prefix+"household_id"))
            || !auth.getString("baby").equals(body.optString(prefix+"baby_id"))
            || (!sleep && !auth.getString("user").equals(body.optString("created_by")))) throw new NativeApi.AccessLost();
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
