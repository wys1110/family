package com.wys1110.family;

import java.io.IOException;
import org.json.JSONArray;
import org.json.JSONObject;

/** Read-only scope bound to one validated membership and consent result. */
final class NativeSession {
    final String user, family, child, since;
    final boolean approved;
    final JSONObject info;

    NativeSession(JSONObject account, JSONArray memberships, String preferred) throws Exception {
        user = id(account, "id");
        JSONArray families = new JSONArray();
        JSONObject chosen = null;
        for (int i = 0; i < memberships.length(); i++) {
            JSONObject row = memberships.getJSONObject(i);
            JSONObject house = row.optJSONObject("households");
            if (house == null || !id(row,"household_id").equals(id(house,"id"))) continue;
            JSONObject item = new JSONObject().put("name",house.getString("name")).put("id",house.getString("id"))
                .put("role",row.getString("role")).put("memberSince",row.getString("created_at"));
            families.put(item);
            if (preferred.equals(item.getString("id"))) chosen = item;
        }
        if (chosen == null && preferred.isEmpty() && families.length() == 1) chosen = families.getJSONObject(0);
        if (chosen == null) chosen = new JSONObject();
        family = chosen.optString("id");
        since = chosen.optString("memberSince");
        child = "";
        approved = false;
        info = new JSONObject().put("userId",user).put("email",account.optString("email"))
            .put("families",families).put("familyId",family).put("familyName",chosen.optString("name"))
            .put("role",chosen.optString("role")).put("memberSince",since).put("children",new JSONArray())
            .put("childId","").put("childName","").put("consent","none").put("admin",false);
    }

    NativeSession(NativeSession base, String consent, JSONArray kids, String preferred) throws Exception {
        user = base.user;
        family = base.family;
        since = base.since;
        approved = !family.isEmpty() && "approved".equals(consent);
        info = base.info.put("consent",consent);
        JSONObject selected = null;
        if (approved) {
            for (int i = 0; i < kids.length(); i++) {
                JSONObject row = kids.getJSONObject(i);
                if (!family.equals(row.getString("household_id"))) throw new IOException();
                if (preferred.equals(id(row,"id"))) selected = row;
            }
            info.put("children",kids);
            if (selected == null && kids.length() > 0) selected = kids.getJSONObject(0);
        }
        child = selected == null ? "" : selected.getString("id");
        info.put("childId",child).put("childName",selected == null ? "" : selected.getString("name"));
    }

    static String id(JSONObject row, String name) throws Exception {
        String value = row.getString(name);
        if (!value.matches("[a-fA-F0-9]{8}(-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}")) throw new IOException();
        return value;
    }

    boolean matches(NativeSession other) {
        return other != null && user.equals(other.user) && family.equals(other.family)
            && since.equals(other.since) && child.equals(other.child) && approved == other.approved;
    }

    static boolean care(String table) {
        return switch(table) {
            case "growth_entries","household_wallpapers","babies","family_sleep_sessions","rpc/change_family_sleep" -> true;
            default -> false;
        };
    }

    String scoped(String method, String path, Object body) throws Exception {
        String table = path.split("[?]",2)[0].substring("/rest/v1/".length());
        if (!table.matches("(rpc/)?[a-z_0-9]+")) throw new NativeApi.AccessLost();
        if (table.equals("family_account_deletion_requests")) {
            if ("GET".equals(method)) return path + (path.contains("?") ? "&" : "?") + "user_id=eq." + user;
            if ("POST".equals(method) && body instanceof JSONObject json && user.equals(json.optString("user_id"))
                    && json.length()==1) return path;
            throw new NativeApi.AccessLost();
        }
        if (table.equals("rpc/create_household") || table.equals("rpc/join_household") ||
            table.equals("rpc/is_platform_admin") || table.startsWith("rpc/family_ios_admin_")) return path;
        if (family.isEmpty() || (care(table) && !approved)) throw new NativeApi.AccessLost();
        boolean baby = table.equals("growth_entries") || table.equals("family_sleep_sessions")
            || table.equals("rpc/change_family_sleep");
        if (baby && child.isEmpty()) throw new NativeApi.AccessLost();
        boolean rpc = table.startsWith("rpc/");
        if (body != null) {
            JSONArray rows = body instanceof JSONArray ? (JSONArray) body : new JSONArray().put(body);
            for (int i = 0; i < rows.length(); i++) {
                JSONObject row = rows.getJSONObject(i);
                for (String field : new String[]{"household_id","p_household_id","expected_household"})
                    if (row.has(field) && !family.equals(row.getString(field))) throw new NativeApi.AccessLost();
                for (String field : new String[]{"baby_id","p_baby_id"})
                    if (baby && row.has(field) && !child.equals(row.getString(field))) throw new NativeApi.AccessLost();
                if (method.equals("POST") && (!rpc || baby)) {
                    String prefix = rpc ? "p_" : "";
                    if (!family.equals(row.optString(prefix+"household_id")) ||
                        (baby && !child.equals(row.optString(prefix+"baby_id")))) throw new NativeApi.AccessLost();
                }
            }
        }
        if (rpc || method.equals("POST")) return path;
        path += (path.contains("?") ? "&" : "?") + "household_id=eq." + family;
        return baby ? path + "&baby_id=eq." + child : path;
    }

    void storage(String path, boolean write) throws Exception {
        String root = "/storage/v1/object/" + (write ? "" : "authenticated/") + "growth-photos/" + family + "/";
        if (!approved || !path.startsWith(root) || path.contains("..") ||
            !path.substring(root.length()).matches("[a-zA-Z0-9_./-]+")) throw new NativeApi.AccessLost();
    }
}
