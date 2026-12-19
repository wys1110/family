package com.wys1110.family;

import android.net.Uri;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.*;
import org.json.*;

final class ScheduleStore {
    interface Transport { Object request(String method,String path,Object body) throws Exception; }
    static final String EVENTS="events", TODOS="family_todos";
    private final Transport api;
    private final String family,user;
    ScheduleStore(Transport api, JSONObject session) {
        this.api=api;
        family=session.optString("familyId");
        user=session.optString("userId");
    }
    static String value(JSONObject row,String key) {
        return row == null || row.isNull(key) ? "" : row.optString(key);
    }
    static String stamp() {
        SimpleDateFormat f=new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date());
    }
    static String key(Calendar day) {
        return new SimpleDateFormat("yyyy-MM-dd",Locale.US).format(day.getTime());
    }
    static Calendar parse(String date) {
        Calendar cal=Calendar.getInstance();
        cal.clear();
        cal.set(Integer.parseInt(date.substring(0,4)),Integer.parseInt(date.substring(5,7))-1,
            Integer.parseInt(date.substring(8,10)),12,0);
        if (!key(cal).equals(date)) throw new IllegalArgumentException();
        return cal;
    }
    static String next(JSONObject row, List<JSONObject> rows) {
        String date=value(row,"due_date"), repeat=value(row,"recurrence");
        if (date.isEmpty() || "none".equals(repeat)) return "";
        Calendar cal=parse(date);
        if ("monthly".equals(repeat)) {
            int anchor=cal.get(Calendar.DAY_OF_MONTH);
            Set<String> seen=new HashSet<>();
            String parent=value(row,"recurrence_parent_id");
            while (!parent.isEmpty() && seen.add(parent)) {
                JSONObject p=find(rows,parent);
                if (p==null) break;
                if (!value(p,"due_date").isEmpty()) anchor=parse(value(p,"due_date")).get(Calendar.DAY_OF_MONTH);
                parent=value(p,"recurrence_parent_id");
            }
            cal.set(Calendar.DAY_OF_MONTH,1);
            cal.add(Calendar.MONTH,1);
            cal.set(Calendar.DAY_OF_MONTH,Math.min(anchor,cal.getActualMaximum(Calendar.DAY_OF_MONTH)));
        } else if ("daily".equals(repeat) || "weekly".equals(repeat))
            cal.add(Calendar.DATE,"daily".equals(repeat)?1:7);
        else throw new IllegalArgumentException();
        return key(cal);
    }
    static JSONObject find(List<JSONObject> rows,String id) {
        for (JSONObject row : rows) if (id.equals(value(row,"id"))) return row;
        return null;
    }
    private void check(String table,JSONObject row) throws Exception {
        if (family.isEmpty() || user.isEmpty() || !family.equals(row.getString("household_id")))
            throw new NativeApi.AccessLost();
        if (TODOS.equals(table) && !("family".equals(row.optString("visibility")) ||
                ("private".equals(row.optString("visibility")) && user.equals(row.optString("created_by")))))
            throw new NativeApi.AccessLost();
    }
    List<JSONObject> list(String table) throws Exception {
        String order = EVENTS.equals(table) ? "event_date.asc,event_time.asc.nullsfirst,id.asc" : "due_date.asc.nullslast,id.asc";
        ArrayList<JSONObject> result = new ArrayList<>();
        Set<String> ids=new HashSet<>();
        while (true) {
            JSONArray page = (JSONArray)api.request("GET","/rest/v1/"+table+"?order="+order+"&limit=500&offset="+result.size(),null);
            for(int i=0;i<page.length();i++) {
                JSONObject r=page.getJSONObject(i);
                check(table,r);
                if (!ids.add(r.getString("id"))) throw new IOException();
                result.add(r);
            }
            if (page.length()<500) return result;
        }
    }
    private static String match(JSONObject row,String field) {
        return "&"+field+"="+(row.isNull(field) ? "is.null" : "eq."+Uri.encode(row.optString(field)));
    }
    JSONObject write(String table,String id,JSONObject old,JSONObject fields) throws Exception {
        UUID.fromString(id);
        boolean creating=old==null, deleting=fields==null;
        String path="/rest/v1/"+table;
        String key="?id=eq."+id;
        if (creating && deleting) throw new IllegalArgumentException();
        if (!creating) {
            check(table,old);
            if (!old.getString("id").equals(id) || !old.has("updated_at")) throw new IOException();
            path+=key+match(old,"updated_at");
            if (table.equals(EVENTS)) {
                for (String s:new String[]{"title","event_date","event_end_date","event_time","member","note"})
                    path+=match(old,s);
            } else if (table.equals(TODOS)) {
                for (String s:new String[]{"title","note","due_date","assignee","recurrence","visibility","completed"})
                    path+=match(old,s);
            }
        }
        JSONObject body=deleting?null:new JSONObject(fields.toString());
        if (body!=null) {
            if (creating) body.put("id",id).put("household_id",family).put("created_by",user);
            if (!creating || TODOS.equals(table)) body.put("updated_at",stamp());
        }
        JSONArray response;
        try {
            response=(JSONArray)api.request(creating?"POST":deleting?"DELETE":"PATCH",path,body);
        } catch (NativeApi.AccessLost lost) { throw lost; }
        catch (Exception failure) {
            if (deleting) throw failure;
            String receipt=key+(creating?"&created_by=eq."+user:match(body,"updated_at"));
            response=(JSONArray)api.request("GET","/rest/v1/"+table+receipt,null);
        }
        if (response==null || response.length()!=1) throw new IOException();
        JSONObject saved=response.getJSONObject(0);
        check(table,saved);
        if (!saved.getString("id").equals(id) || (creating && !user.equals(saved.optString("created_by"))))
            throw new IOException();
        if (!deleting) {
            for (Iterator<String> it=fields.keys();it.hasNext();) {
                String k=it.next();
                if (k.equals("completed_at")) continue;
                String x=value(fields,k),y=value(saved,k);
                if (k.equals("event_time") && y.length()>=5 && x.length()==5) y=y.substring(0,5);
                if (!x.equals(y)) throw new IOException();
            }
        }
        return saved;
    }
    void toggle(JSONObject old,List<JSONObject> todos) throws Exception {
        boolean complete=!old.getBoolean("completed");
        String id=old.getString("id");
        JSONObject saved=write(TODOS,id,old,new JSONObject().put("completed",complete)
            .put("completed_at",complete ? stamp() : JSONObject.NULL));
        if (!complete) return;
        String due=next(saved,todos);
        if (due.isEmpty()) return;
        for (JSONObject t:todos) if (id.equals(value(t,"recurrence_parent_id"))) return;
        JSONObject child=new JSONObject(saved,new String[]{"title","assignee","note","recurrence","visibility"});
        child.put("completed",false).put("due_date",due).put("recurrence_parent_id",id);
        try { write(TODOS,UUID.randomUUID().toString(),null,child); }
        catch (NativeApi.AccessLost denied) { throw denied; }
        catch (Exception e) {
            JSONArray existing=(JSONArray)api.request("GET","/rest/v1/family_todos?recurrence_parent_id=eq."+id,null);
            if (existing.length()==1) { check(TODOS,existing.getJSONObject(0)); return; }
            if (existing.length()==0) write(TODOS,id,saved,new JSONObject().put("completed",false).put("completed_at",JSONObject.NULL));
            throw e;
        }
    }
}
