package com.wys1110.family;

import android.app.AlertDialog;
import android.widget.Button;
import android.widget.LinearLayout;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import static com.wys1110.family.NativeAdmin.*;

final class NativeAdminNotices {
    private final MainActivity a;
    private final NativeApi api;
    private final String user, family, child;
    private final boolean approved;
    private final LinearLayout body;
    private AlertDialog dialog;
    private int tab;

    NativeAdminNotices(MainActivity a) {
        this.a=a;
        api=a.api;
        body=Ui.stack(a);
        user=a.session.optString("userId");
        family=a.session.optString("familyId");
        child=a.session.optString("childId");
        approved="approved".equals(a.session.optString("consent"));
    }

    void show() {
        dialog=NativeAdmin.dialog(a,"알림",body);
        refresh(Collections.emptyList(),false,null);
    }

    private String path() {
        return "/rest/v1/notifications?household_id=eq."+family+"&user_id=eq."+user+"&dismissed_at=is.null"
            +(approved?"":"&source_type=in.(event,todo)");
    }

    static boolean visible(JSONObject row,String family,String user,boolean approved) {
        String type=row.optString("source_type");
        return !family.isEmpty() && !user.isEmpty() && family.equals(row.optString("household_id"))
            && user.equals(row.optString("user_id")) && row.isNull("dismissed_at")
            && (approved || "event".equals(type) || "todo".equals(type));
    }

    private void check() throws Exception {
        if (!api.current(user,family,child)) throw new NativeApi.AccessLost();
        if (approved && !"approved".equals(api.request("POST","/rest/v1/rpc/family_ios_consent_status",
            new JSONObject().put("p_household_id",family)))) throw new NativeApi.AccessLost();
    }

    private List<JSONObject> read() throws Exception {
        check();
        String url=path()+"&select=id,household_id,user_id,scheduled_at,source_type,read_at,dismissed_at,title,body,source_id,metadata"
            +"&order=scheduled_at.desc&limit=500&scheduled_at=gte."+stamp(System.currentTimeMillis()-90*86400000L);
        JSONArray rows=(JSONArray)api.request("GET",url,null);
        ArrayList<JSONObject> items=new ArrayList<>();
        for(int i=0;i<rows.length();i++) {
            JSONObject row=rows.getJSONObject(i);
            if(visible(row,family,user,approved)) items.add(row);
        }
        return items;
    }

    private void update(List<JSONObject> rows,boolean hide) throws Exception {
        for (int i=0;i<rows.size();i+=50) {
            check();
            HashSet<String> batch=new HashSet<>();
            for (JSONObject row:rows.subList(i,Math.min(i+50,rows.size()))) {
                if (!visible(row,family,user,approved)) throw new NativeApi.AccessLost();
                batch.add(NativeSession.id(row,"id"));
            }
            String now=stamp(System.currentTimeMillis());
            String url=path()+"&select=id&id=in.("+android.text.TextUtils.join(",",batch)+")"+(hide?"":"&read_at=is.null");
            JSONArray saved=(JSONArray)api.request("PATCH",url,new JSONObject().put(hide?"dismissed_at":"read_at",now).put("updated_at",now));
            for(int j=0;j<saved.length();j++) if (!batch.remove(saved.getJSONObject(j).getString("id"))) throw new IOException();
            if (!batch.isEmpty()) throw new IOException();
        }
    }

    private void refresh(List<JSONObject> rows,boolean hide,JSONObject target) {
        body.removeAllViews();
        body.addView(Ui.text(a,"알림을 확인하고 있어요.",15,Ui.MUTED,false));
        a.runJob(()->{
            update(rows,hide);
            return read();
        },latest->{
            if(!dialog.isShowing()) return;
            render(latest);
            if (target!=null && linked(target)) open(target,latest);
        },error->{
            if (!dialog.isShowing()) return;
            body.removeAllViews();
            body.addView(Ui.text(a,"알림 상태를 확인할 수 없어요.",15,Ui.RED,false));
            Ui.menu(body,"다시 불러오기",()->refresh(Collections.emptyList(),false,null));
        });
    }

    static int category(JSONObject row,long now) {
        long time=instant(row.optString("scheduled_at"));
        return time<0 || time>now ? 1 : row.isNull("read_at") ? 0 : 2;
    }

    private void render(List<JSONObject> all) {
        body.removeAllViews();
        long now=System.currentTimeMillis();
        ArrayList<JSONObject> selected=new ArrayList<>(),unread=new ArrayList<>();
        int[] counts=new int[3];
        for(JSONObject row:all) {
            int kind=category(row,now);
            counts[kind]++;
            if(kind==tab) selected.add(row);
            if(kind==0) unread.add(row);
        }
        if(tab==1) Collections.reverse(selected);
        LinearLayout tabs=Ui.row(a);
        body.addView(tabs);
        String[] labels={"새 알림","예정","지난 알림"};
        for(int i=0;i<3;i++) {
            int index=i;
            Button choice=Ui.button(a,labels[i]+"\n"+counts[i],tab==i);
            choice.setOnClickListener(v->{tab=index; render(all);});
            Ui.part(tabs,choice);
        }
        LinearLayout tools=Ui.row(a);
        body.addView(tools);
        Button read=Ui.button(a,"모두 읽음",false);
        read.setEnabled(!unread.isEmpty());
        read.setOnClickListener(v->refresh(unread,false,null));
        Ui.part(tools,read);
        Button reload=Ui.button(a,"새로고침",false);
        reload.setOnClickListener(v->refresh(Collections.emptyList(),false,null));
        Ui.part(tools,reload);
        Ui.space(body,10);
        if (selected.isEmpty()) body.addView(Ui.text(a,"표시할 알림이 없어요.",15,Ui.MUTED,false));
        items(selected,0);
    }

    private void items(List<JSONObject> selected,int from) {
        int end=Math.min(selected.size(),from+25);
        for (JSONObject row:selected.subList(from,end)) {
            LinearLayout card=Ui.card(a);
            body.addView(card);
            Ui.title(card,row.optString("title","알림"));
            if (!row.isNull("body")) card.addView(Ui.text(a,row.optString("body"),15,Ui.INK,false));
            card.addView(Ui.text(a,date(row.optString("scheduled_at")),14,Ui.MUTED,false));
            if (linked(row) || tab==0) Ui.menu(card,linked(row)?"원본 보기":"읽음으로 표시",
                ()->refresh(row.isNull("read_at")?Collections.singletonList(row):Collections.emptyList(),false,row));
            Ui.menu(card,"알림 숨기기",()->refresh(Collections.singletonList(row),true,null));
        }
        if (end<selected.size()) {
            Button more=Ui.button(a,"더 보기",false);
            body.addView(more);
            more.setOnClickListener(v->{body.removeView(more); items(selected,end);});
        }
    }

    private static boolean linked(JSONObject row) {
        return switch (row.optString("source_type")) {
            case "event","growth","todo" -> true;
            default -> false;
        };
    }

    static String sourceId(JSONObject row,String child) throws Exception {
        JSONObject meta=row.optJSONObject("metadata");
        if (meta==null) meta=new JSONObject();
        if ("deleted".equals(meta.optString("kind"))) throw new IOException();
        if ("growth".equals(row.optString("source_type"))) {
            if (child.isEmpty()) throw new IOException();
            for(String key:new String[]{"babyId","baby_id"})
                if (!meta.isNull(key) && !child.equals(meta.getString(key))) throw new IOException();
        }
        if (!row.isNull("source_id") && !row.optString("source_id").isEmpty()) return NativeSession.id(row,"source_id");
        if (!meta.isNull("sourceId")) return NativeSession.id(meta,"sourceId");
        if ("event".equals(row.optString("source_type"))) return NativeSession.id(meta,"eventId");
        throw new IOException();
    }

    private void open(JSONObject target,List<JSONObject> latest) {
        a.runJob(()->{
            check();
            String type=target.getString("source_type"), id=sourceId(target,child);
            boolean confirmed=false;
            for(JSONObject row:latest) {
                if(row.getString("id").equals(target.getString("id")) && !row.isNull("read_at")
                    && type.equals(row.optString("source_type")) && id.equals(sourceId(row,child))) confirmed=true;
            }
            if (!confirmed) throw new IOException();
            String table=switch(type) {
                case "event" -> "events?select=title,event_date,event_time,note";
                case "todo" -> "family_todos?select=title,due_date,note";
                case "growth" -> "growth_entries?select=title,entry_date,entry_time,note";
                default -> throw new IOException();
            };
            JSONArray rows=(JSONArray)api.request("GET","/rest/v1/"+table+"&id=eq."+id,null);
            return rows.getJSONObject(0);
        },row->{
            if (!dialog.isShowing()) return;
            LinearLayout box=Ui.stack(a);
            Ui.title(box,row.optString("title"));
            for(String key:new String[]{"event_date","event_time","entry_date","entry_time","due_date","note"})
                if (!row.isNull(key)) box.addView(Ui.text(a,row.optString(key),16,Ui.INK,false));
            NativeAdmin.dialog(a,"원본 기록",box);
        },error->a.toast("현재 가족에서 원본을 찾을 수 없어요."));
    }
}
