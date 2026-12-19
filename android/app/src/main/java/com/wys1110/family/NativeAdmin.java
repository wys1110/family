package com.wys1110.family;

import android.app.AlertDialog;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

final class NativeAdmin {
    private enum Page {
        USERS("전체 사용자","get_global_admin_overview"), GROUPS("가족 그룹","get_global_admin_overview"),
        REQUESTS("사용자 요청","list_platform_feature_requests"), ACTIVITY("최근 활동","list_platform_recent_activity"),
        USAGE("서버 사용량","get_platform_resource_usage"), HEALTH("운영 상태","get_platform_admin_operations"),
        AUDIT("감사 기록","list_platform_admin_audit_logs"), QUEUE("보호자 동의와 계정 삭제 신청","family_ios_admin_queue");
        final String title, rpc;
        Page(String title, String rpc) { this.title=title; this.rpc=rpc; }
    }

    private final MainActivity a;
    private final NativeApi api;
    private final LinearLayout root;
    private int days = 7;
    private static final String[] STATES = {"new","reviewing","planned","done","dismissed"};
    private static final String[] LABELS = {"신규","검토 중","반영 예정","완료","보류"};

    private NativeAdmin(MainActivity a, LinearLayout root) {
        this.a = a;
        api = a.api;
        this.root = root;
    }

    static void notifications(MainActivity a) { new NativeAdminNotices(a).show(); }

    static void show(MainActivity a, LinearLayout root) {
        if (!a.session.optBoolean("admin")) return;
        new NativeAdmin(a,root).loadMenu();
    }

    private boolean current() {
        return a.session != null && a.session.optBoolean("admin") && api.current(a.session.optString("userId"),
            a.session.optString("familyId"),a.session.optString("childId"));
    }

    private Object rpc(String name, JSONObject params) throws Exception {
        return api.request("POST","/rest/v1/rpc/"+name,params);
    }

    private void authorize() throws Exception {
        if (!Boolean.TRUE.equals(rpc("is_platform_admin",new JSONObject()))) throw new NativeApi.AccessLost();
    }

    private void loadMenu() {
        root.removeAllViews();
        root.addView(Ui.text(a,"운영자 권한을 확인하고 있어요.",15,Ui.MUTED,false));
        a.runJob(() -> {
            authorize();
            return (JSONArray)rpc(Page.QUEUE.rpc,new JSONObject());
        }, rows -> {
            if (!current()) return;
            root.removeAllViews();
            LinearLayout summary = Ui.card(a);
            root.addView(summary);
            Ui.title(summary,"신청 현황");
            int[] counts = totals(rows);
            line(summary,"동의 대기 "+counts[0]+"건 · 승인 "+counts[1]+"건\n계정 삭제 대기 "+counts[2]+"건");
            Ui.menu(summary,Page.QUEUE.title,()->open(Page.QUEUE));
            LinearLayout menu = Ui.card(a);
            root.addView(menu);
            Ui.title(menu,"운영 도구");
            for (Page page : Page.values()) if (page != Page.QUEUE) Ui.menu(menu,page.title,()->open(page));
        }, failure -> {
            if (!current()) return;
            root.removeAllViews();
            line(root,"운영자 권한과 연결 상태를 확인해 주세요.");
            Ui.menu(root,"다시 시도",this::loadMenu);
        });
    }

    static int[] totals(JSONArray rows) {
        int[] counts = new int[3];
        for (int i=0;i<rows.length();i++) {
            JSONObject row=rows.optJSONObject(i);
            if (row == null) continue;
            switch (row.optString("kind")+"/"+row.optString("status")) {
                case "consent/pending","consent/sent" -> counts[0]++;
                case "consent/approved" -> counts[1]++;
                case "deletion/pending" -> counts[2]++;
            }
        }
        return counts;
    }

    static String stamp(long ms) {
        SimpleDateFormat format=new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",Locale.US);
        format.setTimeZone(TimeZone.getTimeZone("UTC"));
        return format.format(new Date(ms));
    }

    static long instant(String raw) {
        try {
            String text=raw.replaceFirst("[.][0-9]+","").replaceFirst("Z$","+0000")
                .replaceFirst("([+-][0-9]{2}):([0-9]{2})$","$1$2");
            return new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssZ",Locale.US).parse(text).getTime();
        } catch (Exception invalid) { return -1; }
    }

    static String date(String stamp) {
        long time=instant(stamp);
        return time<0 ? "기록 없음" : new SimpleDateFormat("M월 d일 HH:mm",Locale.KOREA).format(new Date(time));
    }

    static AlertDialog dialog(MainActivity a, String title, LinearLayout content) {
        int padding=Ui.dp(a,16);
        content.setPadding(padding,padding,padding,padding);
        AlertDialog d=a.track(new AlertDialog.Builder(a).setTitle(title).setView(Ui.scroll(content))
            .setNegativeButton("닫기",null).create());
        d.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        d.show();
        return d;
    }

    private void open(Page page) {
        LinearLayout body=Ui.stack(a);
        AlertDialog d=dialog(a,page.title,body);
        load(page,d,body);
    }

    private void load(Page page, AlertDialog d, LinearLayout body) {
        body.removeAllViews();
        line(body,"불러오는 중…");
        a.runJob(()->{
            authorize();
            JSONObject params=new JSONObject();
            if (page==Page.ACTIVITY) params.put("p_row_limit",500).put("p_since_at",stamp(System.currentTimeMillis()-days*86400000L));
            if (page==Page.AUDIT) params.put("p_row_limit",20);
            if (page==Page.REQUESTS) params.put("row_limit",500);
            return rpc(page.rpc,params);
        }, result -> {
            if (!d.isShowing() || !current()) return;
            body.removeAllViews();
            if (result instanceof JSONObject data) {
                if (page==Page.USAGE) {
                    usage(body,data,"데이터베이스","database_bytes",500);
                    usage(body,data,"파일 저장소","storage_bytes",1024);
                    line(body,"업로드 파일 "+data.optInt("storage_object_count")+"개\n마지막 갱신 "+date(data.optString("generated_at")));
                    line(body,"앱의 무료 요금제 기준으로 실제 한도와 다를 수 있어요.");
                    return;
                }
                if (page==Page.HEALTH) {
                    JSONObject h=data.optJSONObject("health");
                    if (h==null) { line(body,"운영 상태를 확인할 수 없어요."); return; }
                    Ui.title(body,"데이터베이스 · "+("ok".equals(h.optString("database"))?"정상":"확인 필요"));
                    line(body,"최근 활동 "+date(h.optString("activity_last_at"))+"\n24시간 활동 "+h.optInt("activity_24h")
                        +"건 · 처리 대기 "+h.optInt("open_requests")+"건\n최근 감사 "+date(h.optString("audit_last_at")));
                    JSONArray checks=data.optJSONArray("integrity");
                    if (checks!=null) for(int i=0;i<checks.length();i++) {
                        JSONObject check=checks.optJSONObject(i);
                        if (check!=null) line(body,check.optString("label")+" · "+check.optInt("count")+"건");
                    }
                    return;
                }
                JSONObject stats=data.optJSONObject("stats");
                if (stats!=null) line(body,"사용자 "+stats.optInt("users")+"명 · 가족 그룹 "+stats.optInt("households")
                    +"개\n그룹 미가입 "+stats.optInt("ungrouped_users")+"명 · 최근 30일 로그인 "+stats.optInt("active_30d")+"명");
                list(page,d,body,data.optJSONArray(page==Page.USERS?"users":"households"));
            } else if (result instanceof JSONArray rows) list(page,d,body,rows);
            else line(body,"자료를 확인할 수 없어요.");
        }, failure -> {
            if (!d.isShowing()) return;
            body.removeAllViews();
            line(body,"운영자 권한과 연결 상태를 확인해 주세요.");
            Ui.menu(body,"다시 시도",()->load(page,d,body));
        });
    }

    private void line(LinearLayout body,String text) {
        body.addView(Ui.text(a,text,15,Ui.MUTED,false));
        Ui.space(body,8);
    }

    private void usage(LinearLayout body,JSONObject data,String label,String key,int limit) {
        Ui.title(body,label);
        line(body,data.isNull(key)?"사용량 확인 불가":String.format(Locale.KOREA,"%.1f / %,d MiB",data.optLong(key)/1048576.0,limit));
    }

    private void list(Page page, AlertDialog d, LinearLayout body, JSONArray rows) {
        if (rows==null) { line(body,"목록을 확인할 수 없어요."); return; }
        if (page==Page.ACTIVITY) {
            LinearLayout range=Ui.row(a);
            for (int n : new int[]{1,7,30}) {
                Button b=Ui.button(a,n==1?"24시간":n+"일",n==days);
                b.setOnClickListener(v->{days=n; load(page,d,body);});
                Ui.part(range,b);
            }
            body.addView(range);
            java.util.HashMap<String,Integer> counts=new java.util.HashMap<>();
            java.util.HashMap<String,String> names=new java.util.HashMap<>();
            SimpleDateFormat day=new SimpleDateFormat("yyyy-MM-dd",Locale.KOREA);
            String today=day.format(new Date());
            int eventsToday=0;
            for (int i=0;i<rows.length();i++) {
                JSONObject row=rows.optJSONObject(i);
                if (row==null) continue;
                String id=field(row,"user_id",field(row,"user_email",""));
                if (!id.isEmpty()) {
                    counts.put(id,counts.getOrDefault(id,0)+1);
                    names.put(id,field(row,"user_name","이름 미등록"));
                }
                if (today.equals(day.format(new Date(instant(row.optString("occurred_at")))))) eventsToday++;
            }
            Ui.space(body,10);
            Ui.title(body,"활동 요약");
            line(body,"활동 "+rows.length()+"건 · 사용자 "+counts.size()+"명 · 오늘 "+eventsToday+"건");
            if (rows.length()>=500) line(body,"최근 500건을 기준으로 집계했어요.");
            ArrayList<String> people=new ArrayList<>(counts.keySet());
            people.sort((left,right)->Integer.compare(counts.get(right),counts.get(left)));
            for (String id:people.subList(0,Math.min(people.size(),8))) line(body,names.get(id)+" · "+counts.get(id)+"회");
            if (people.size()>8) line(body,"그 외 "+(people.size()-8)+"명");
        }
        EditText search=Ui.input(body,"목록 검색","");
        LinearLayout results=Ui.stack(a);
        Ui.menu(body,"검색",()->filter(page,d,body,results,rows,search.getText().toString().trim()));
        body.addView(results);
        filter(page,d,body,results,rows,"");
    }

    private void filter(Page page, AlertDialog d, LinearLayout body, LinearLayout results, JSONArray rows, String term) {
        results.removeAllViews();
        ArrayList<JSONObject> matches=new ArrayList<>();
        for (int i=0;i<rows.length();i++) {
            JSONObject row=rows.optJSONObject(i);
            if (row!=null && describe(page,row).toLowerCase(Locale.ROOT).contains(term.toLowerCase(Locale.ROOT))) matches.add(row);
        }
        line(results,"검색 결과 "+matches.size()+"건");
        render(page,d,body,results,matches,0);
    }

    private void render(Page page, AlertDialog d, LinearLayout body, LinearLayout results, ArrayList<JSONObject> rows, int start) {
        int end=Math.min(start+25,rows.size());
        for (int i=start;i<end;i++) {
            JSONObject row=rows.get(i);
            LinearLayout card=Ui.card(a);
            results.addView(card);
            line(card,describe(page,row));
            if (page==Page.REQUESTS) Ui.menu(card,"상태 변경",()->a.track(new AlertDialog.Builder(a).setTitle("요청 상태 변경")
                .setItems(LABELS,(dialog,index)->{
                    if (!STATES[index].equals(row.optString("status"))) confirm(page,d,body,row,STATES[index],"상태를 ‘"+LABELS[index]+"’으로 바꿀까요?");
                }).create()).show());
            if (page==Page.QUEUE) {
                String next=nextStatus(row);
                if (next!=null) Ui.menu(card,switch(next) {
                    case "sent" -> "안내 발송 확인";
                    case "approved" -> "회신 확인 후 승인";
                    default -> "외부 처리 완료 기록";
                },()->confirm(page,d,body,row,next,switch(next) {
                    case "sent" -> "가입 이메일로 법정대리인 동의 안내문을 직접 발송했나요?";
                    case "approved" -> "가입 주소와 회신 주소, 요청번호가 일치하고 법정대리인 본인의 확인과 일반·건강정보 각각의 동의를 모두 직접 확인했나요?";
                    default -> "본인 확인, 계정과 대상 자료 삭제, 완료 안내 발송을 마쳤나요? 이 버튼은 처리 상태만 기록합니다.";
                }));
            }
        }
        if (end<rows.size()) {
            Button more=Ui.button(a,"더 보기",false);
            results.addView(more);
            more.setOnClickListener(v->{results.removeView(more); render(page,d,body,results,rows,end);});
        }
    }

    static String nextStatus(JSONObject row) {
        String stage=row.optString("mail_stage");
        if ("expired".equals(stage)||"queued".equals(stage) || row.isNull("email") || !row.optString("email").contains("@")) return null;
        return switch(row.optString("kind")+"/"+row.optString("status")) {
            case "consent/pending" -> "sent";
            case "consent/sent" -> "approved";
            case "deletion/pending" -> "processed";
            default -> null;
        };
    }

    private void confirm(Page page, AlertDialog d, LinearLayout body, JSONObject row, String next, String question) {
        a.track(new AlertDialog.Builder(a).setTitle("처리 확인").setMessage(question).setNegativeButton("취소",null)
            .setPositiveButton("확인",(dialog,which)->{
                if (!current() || !d.isShowing()) return;
                body.removeAllViews();
                line(body,"변경 중…");
                a.runJob(()->{
                    authorize();
                    if (page==Page.QUEUE) {
                        rpc("family_ios_admin_review",new JSONObject().put("p_kind",row.getString("kind"))
                            .put("p_request_id",NativeSession.id(row,"request_id")).put("p_status",next));
                    } else {
                        String id=NativeSession.id(row,"id");
                        rpc("update_platform_feature_request_status",new JSONObject().put("request_id",id).put("next_status",next));
                        rpc("log_platform_admin_action",new JSONObject().put("p_action","feature_request_status")
                            .put("p_target_type","feature_request").put("p_target_id",id).put("p_metadata",new JSONObject().put("next_status",next)));
                    }
                    return true;
                }, ok -> {
                    if (!current()) return;
                    if (d.isShowing()) load(page,d,body);
                    if (page==Page.QUEUE) loadMenu();
                }, error -> {
                    a.toast("처리 결과를 확인하지 못했어요. 최신 상태를 확인해 주세요.");
                    if (d.isShowing()) load(page,d,body);
                });
            }).create()).show();
    }

    private static String field(JSONObject obj,String key,String fallback) {
        return obj.isNull(key) || obj.optString(key).trim().isEmpty() ? fallback : obj.optString(key);
    }

    private static String describe(Page page,JSONObject r) {
        String name=field(r,"name","이름 미등록");
        String email=field(r,"email","이메일 없음");
        String created=date(r.optString("created_at"));
        switch(page) {
            case USERS, GROUPS: {
                boolean group=page==Page.GROUPS;
                JSONArray rows=r.optJSONArray(group?"members":"households");
                StringBuilder summary=new StringBuilder(name);
                if (group) summary.append(" · ").append(rows==null?0:rows.length()).append("명\n생성일 ").append(created)
                    .append("\n아이 ").append(r.optInt("baby_count")).append("명 · 일정 ").append(r.optInt("event_count"))
                    .append("건 · 성장 기록 ").append(r.optInt("growth_count")).append("건");
                else summary.append("\n").append(email).append("\n최근 로그인 ").append(date(r.optString("last_sign_in_at")));
                if (rows!=null) for (int i=0;i<rows.length();i++) {
                    JSONObject item=rows.optJSONObject(i);
                    if (item==null) continue;
                    summary.append("\n").append(field(item,"name","이름 미등록"));
                    if (group) summary.append(" · ").append("owner".equals(item.optString("role"))?"대표":"구성원");
                }
                return summary.toString();
            }
            case REQUESTS: {
                String label="확인 필요";
                for (int i=0;i<STATES.length;i++) if (STATES[i].equals(r.optString("status"))) label=LABELS[i];
                return label+" · "+created+"\n"+field(r,"household_name","가족")+" · "+field(r,"requester_name","구성원")+"\n"+r.optString("content");
            }
            case QUEUE: {
                String state=switch(r.optString("status")) {
                    case "sent" -> "회신 확인 대기";
                    case "approved" -> "승인";
                    case "processed" -> "처리 완료";
                    default -> "처리 대기";
                };
                state=switch(r.optString("mail_stage")) {
                    case "queued" -> "자동 발송 대기";
                    case "mailed" -> "메일 발송 · 회신 대기";
                    case "expired" -> "메일 만료 · 재신청 필요";
                    case "retry" -> "미발송 · 재신청 가능";
                    default -> state;
                };
                return ("consent".equals(r.optString("kind"))?"보호자 동의":"계정 삭제")+" · "+state+"\n"+email+"\n"+created+"\n요청번호 "+r.optString("request_id");
            }
            case ACTIVITY: {
                String feature=switch(r.optString("feature_name")) {
                    case "app" -> "앱";
                    case "calendar" -> "일정";
                    case "growth" -> "성장";
                    case "english" -> "동화";
                    case "feature-request" -> "기능 요청";
                    case "settings" -> "설정";
                    case "admin" -> "관리자";
                    case "travel" -> "여행";
                    default -> "기타";
                };
                String action=switch(r.optString("activity_type")) {
                    case "session_open" -> "앱 실행";
                    case "session_resume" -> "앱 다시 열기";
                    case "view_open" -> "화면 열람";
                    case "record_saved" -> "기록 저장";
                    default -> "활동";
                };
                return feature+" · "+action+"\n"+field(r,"user_name","사용자")+" · "+field(r,"household_name","그룹 미가입")+"\n"+date(r.optString("occurred_at"));
            }
            case AUDIT: {
                String action=switch(r.optString("action")) {
                    case "admin_view" -> "관리자 화면 열람";
                    case "operations_check" -> "운영 점검";
                    case "export_json" -> "JSON 내보내기";
                    case "export_csv" -> "CSV 내보내기";
                    case "feature_request_status" -> "기능 요청 상태 변경";
                    default -> "운영 작업";
                };
                return action+"\n"+field(r,"admin_email","관리자")+" · "+date(r.optString("occurred_at"));
            }
            default: return "";
        }
    }
}
