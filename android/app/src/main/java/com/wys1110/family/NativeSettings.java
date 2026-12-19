package com.wys1110.family;

import android.app.AlertDialog;
import android.appwidget.AppWidgetManager;
import android.content.*;
import android.net.Uri;
import android.os.Build;
import android.widget.*;
import org.json.*;
import java.io.IOException;
import java.util.Locale;
import java.util.concurrent.Callable;
import static com.wys1110.family.Ui.*;

final class NativeSettings {
    private final MainActivity a;
    private final NativeApi api;
    private final JSONObject user;
    private final String family;
    private boolean busy;
    private NativeSettings(MainActivity a) {
        this.a=a; this.api=a.api; user=a.session; family=user.optString("familyId");
    }
    static void show(MainActivity a,LinearLayout root) { new NativeSettings(a).render(root); }
    static void setup(MainActivity a,LinearLayout root) {
        NativeSettings s=new NativeSettings(a);
        if (!"approved".equals(s.user.optString("consent"))) s.consent(root);
        else s.children(root);
    }
    private LinearLayout section(LinearLayout root,String label) {
        LinearLayout card=card(a); root.addView(card); title(card,label); return card;
    }
    private void render(LinearLayout root) {
        boolean connected=!family.isEmpty();
        LinearLayout house=section(root,connected?user.optString("familyName"):"가족 연결");
        house.addView(text(a,user.optString("email"),14,MUTED,false));
        space(house,9);
        JSONArray list=user.optJSONArray("families");
        int owners=0;
        if (list!=null) for(int i=0;i<list.length();i++) {
            JSONObject item=list.optJSONObject(i);
            if ("owner".equals(item.optString("role"))) owners++;
            if (!family.equals(item.optString("id")))
                menu(house,item.optString("name")+" 선택",()->confirm("이 가족으로 전환할까요?","기록은 원래 가족에 그대로 남아요.",()->change(()->{
                    api.selectFamily(item.getString("id"));return true;
                })));
        }
        if (!connected && (list==null || list.length()==0)) {
            menu(house,"가족 초대 링크로 참여",()->entry("join_household","초대 링크 또는 코드",""));
            menu(house,"새 가족 만들기",()->entry("create_household","가족 이름",""));
        } else if (connected && "owner".equals(user.optString("role"))) {
            if (owners==1) menu(house,"가족 초대 링크 준비",this::invite);
            menu(house,"가족 이름 변경",()->entry("rename_household","가족 이름",user.optString("familyName")));
        } else if (connected) {
            menu(house,"가족에서 나가기",()->confirm("이 가족에서 나갈까요?","기록은 그대로 남고, 다시 참여하려면 초대가 필요해요.",()->change(()->{
                rpc("leave_household",expected().put("expected_joined_at",user.getString("memberSince")));
                api.selectFamily("");return true;
            })));
        }
        if (connected) {
            if ("approved".equals(user.optString("consent"))) children(root);
            consent(root);
        }
        LinearLayout app=section(root,"앱과 위젯");
        if (connected && !user.optString("childId").isEmpty())
            menu(app,"홈 화면에 돌봄 위젯 추가",this::widget);
        menu(app,"새 버전 확인",a::checkAppUpdate);
        menu(app,"개인정보 처리방침",()->open("privacy.html"));
        menu(app,"고객지원",()->open("support.html"));
        LinearLayout account=section(root,"내 계정");
        menu(account,"로그아웃",()->confirm("로그아웃할까요?","이 기기에서 돌봄 위젯도 연결 해제돼요.",()->change(()->{api.logout();return true;})));
        menu(account,"계정 삭제 신청 및 접수 확인",()->removal(false)).setTextColor(RED);
    }
    private void children(LinearLayout root) {
        LinearLayout box=section(root,"아이 프로필");
        JSONArray rows=user.optJSONArray("children");
        if (rows!=null) for(int i=0;i<rows.length();i++) {
            JSONObject row=rows.optJSONObject(i);
            if (row.optString("id").equals(user.optString("childId"))) {
                menu(box,"✓   "+row.optString("name")+"   ·   수정",()->NativeProfile.show(a,row));
                menu(box,"성장 사진 변경",()->NativeProfile.photo(a));
            } else menu(box,row.optString("name")+" 선택",()->change(()->{
                api.selectChild(row.getString("id"));return true;
            }));
        }
        menu(box,"＋ 아이 추가",()->NativeProfile.show(a,null));
    }
    private void widget() {
        NativeCare.publish(a);
        if (Build.VERSION.SDK_INT>=26) {
            AppWidgetManager manager=a.getSystemService(AppWidgetManager.class);
            try {
                if (a.hasWindowFocus() && !a.isFinishing() && !a.isDestroyed()
                        && manager!=null && manager.isRequestPinAppWidgetSupported() && manager.requestPinAppWidget(
                        new ComponentName(a,CareWidget.class),null,null)) return;
            } catch (RuntimeException ignored) {}
        }
        message("위젯 추가","홈 화면의 빈 곳을 길게 누르고 위젯에서 우리 가족을 선택하세요.");
    }
    private void open(String page) {
        try { a.startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://wys1110.github.io/family/"+page))); }
        catch (ActivityNotFoundException e) { a.toast("브라우저가 필요해요."); }
    }
    private void message(String title,String body) {
        a.track(new AlertDialog.Builder(a).setTitle(title).setMessage(body).setPositiveButton("확인",null).create()).show();
    }
    private void confirm(String title,String body,Runnable run) {
        a.track(new AlertDialog.Builder(a).setTitle(title).setMessage(body).setNegativeButton("취소",null)
            .setPositiveButton("계속",(d,w)->run.run()).create()).show();
    }
    private JSONObject expected() throws JSONException {
        return new JSONObject().put("expected_household",family).put("expected_user",user.getString("userId"));
    }
    private Object rpc(String method,JSONObject p) throws Exception {
        return api.request("POST","/rest/v1/rpc/"+method,p);
    }
    private void change(Callable<Boolean> action) {
        if (busy) return;
        busy=true;
        a.runJob(action,ok->{busy=false;a.accountChanged();},e->{
            busy=false;a.toast("요청을 확인하지 못했어요. 새로고침 후 다시 확인해 주세요.");a.reload();
        });
    }
    static String code(String raw) {
        if (raw.startsWith("https://")) {
            Uri u=Uri.parse(raw);
            if (!"wys1110.github.io".equals(u.getEncodedAuthority()) || !"/family/".equals(u.getEncodedPath())
                || u.getQueryParameters("invite").size()!=1) return "";
            raw=u.getQueryParameter("invite");
        }
        if (raw==null || !raw.matches("[a-zA-Z0-9][a-zA-Z0-9_-]{5,127}")) return "";
        return raw.matches("([a-fA-F0-9]{6}|[a-fA-F0-9]{32})")?raw.toUpperCase(Locale.ROOT):raw;
    }
    private void entry(String method,String label,String initial) {
        LinearLayout box=card(a);
        EditText field=input(box,label,initial);
        AlertDialog d=a.track(new AlertDialog.Builder(a).setView(box).setNegativeButton("취소",null)
            .setPositiveButton("확인",null).create());
        d.show();
        d.getButton(-1).setOnClickListener(v->{
            String raw=field.getText().toString().trim();
            boolean join=method.equals("join_household");
            if (raw.isEmpty() || (join && code(raw).isEmpty()) || (!join && raw.length()>50)) {
                field.setError(label+"을 확인해 주세요.");return;
            }
            d.dismiss();
            Runnable submit=()->change(()->{
                JSONObject params=switch(method) {
                    case "rename_household" -> expected().put("expected_name",initial).put("new_name",raw);
                    case "create_household" -> new JSONObject().put("household_name",raw);
                    default -> new JSONObject().put("code",code(raw));
                };
                Object result=rpc(method,params);
                if (join && (result==null || Boolean.FALSE.equals(result))) throw new IOException();
                if (!method.equals("rename_household")) api.selectFamily("");
                return true;
            });
            if (join) confirm("초대받은 가족에 참여할까요?","가족 구성원이 공유 기록을 함께 볼 수 있어요.",submit);
            else submit.run();
        });
    }
    private void invite() {
        if (busy) return;
        busy=true;
        a.runJob(()->{
            JSONArray result=(JSONArray)rpc("get_household_invite",new JSONObject());
            String id=result.length()==1 ? code(result.getJSONObject(0).getString("invite_code")) : "";
            if (id.isEmpty()) throw new IOException();
            return "https://wys1110.github.io/family/?invite="+id;
        },link->{
            busy=false;
            a.track(new AlertDialog.Builder(a).setTitle("가족 초대 링크")
                .setMessage("가족에게만 전달하세요. 링크를 가진 사람이 가족 공간에 참여할 수 있어요.")
                .setNegativeButton("닫기",null).setPositiveButton("공유하기",(d,w)->{
                    Intent share=new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,link);
                    a.startActivity(Intent.createChooser(share,"가족 초대"));
                }).create()).show();
        },e->{busy=false;a.toast("초대 링크를 준비하지 못했어요. 연결과 권한을 확인해 주세요.");});
    }
    // Read only the status while this card is visible. Reload membership before opening any records.
    private void monitorConsent(LinearLayout card, int delay) {
        card.postDelayed(() -> {
            if (!card.isAttachedToWindow() || !MainActivity.sameScope(user,a.session)) return;
            if (busy || !card.hasWindowFocus()) {
                monitorConsent(card,10);
                return;
            }
            NativeApi current=a.api;
            int next=Math.min(delay*2,60);
            a.runJob(()->current.request("POST","/rest/v1/rpc/family_ios_consent_status",
                    new JSONObject().put("p_household_id",family)),value->{
                if (!card.isAttachedToWindow() || !MainActivity.sameScope(user,a.session)) return;
                if (!busy && card.hasWindowFocus() && ("approved".equals(value) || "none".equals(value))) a.reload();
                monitorConsent(card,next);
            },e->monitorConsent(card,next));
        },delay*1000L);
    }
    private void consent(LinearLayout root) {
        LinearLayout box=section(root,"아이 정보 이용 설정");
        String state=user.optString("consent");
        if ("approved".equals(state) || "pending".equals(state)) {
            boolean approved="approved".equals(state);
            box.addView(text(a,approved?"보호자 동의가 확인됐어요.":"가입한 주소로 온 메일에 답장해 주세요. 확인되면 자동으로 열려요.",15,MUTED,false));
            if (!approved) {
                monitorConsent(box,10);
                menu(box,"확인 결과 새로고침",a::reload);
                menu(box,"동의 메일 다시 받기",()->request(true));
            }
            menu(box,approved?"동의 철회":"신청 취소",()->confirm("보호자 동의를 취소할까요?",
                "이 계정에서 아이 기록과 위젯 이용이 중단돼요. 기존 기록은 삭제되지 않아요.",()->change(()->{
                    api.revokeConsent();return true;
                }))).setTextColor(RED);
            return;
        }
        if (!"none".equals(state)) {
            menu(box,"동의 상태 다시 확인",a::reload);
            return;
        }
        box.addView(text(a,"기록과 사진은 일본 도쿄에서 동기화하고 자료나 계정을 삭제할 때까지 보관해요. 가족이 웹 알림을 켜면 잠금 화면에 수유량과 체온이 보일 수 있어요.",14,MUTED,false));
        space(box,10);
        box.addView(text(a,"두 항목을 체크하면 확인 메일을 신청해요.",15,PURPLE,true));
        box.addView(text(a,"가입한 주소로 온 메일에 한 번 답장해 주세요. 아이 정보나 신분증은 보내지 마세요.",14,MUTED,false));
        CheckBox guardian=choice(box,"아이의 법정대리인으로서 이름·생년월일·출생 시각·성별·사진을 저장하고 가족과 공유하는 데 동의합니다.");
        CheckBox health=choice(box,"출생·성장 측정값·수유·이유식·수면·배변·체온·투약 등 건강정보를 돌봄 기록에 저장하고 가족과 공유하는 데 동의합니다.");
        box.addView(text(a,"동의하지 않아도 달력은 사용할 수 있어요. 실제 아이 기록은 확인 후 열려요.",13,MUTED,false));
        android.view.View.OnClickListener apply=v->{
            if (guardian.isChecked() && health.isChecked() && !busy && box.isAttachedToWindow()
                    && MainActivity.sameScope(user,a.session)) {
                guardian.setEnabled(false);
                health.setEnabled(false);
                request(false);
            }
        };
        guardian.setOnClickListener(apply);
        health.setOnClickListener(apply);
    }
    private CheckBox choice(LinearLayout box,String label) {
        CheckBox check=new CheckBox(a);
        check.setText(label);
        check.setSaveEnabled(false);
        check.setMinHeight(dp(a,48));
        check.setPadding(dp(a,6),dp(a,10),0,dp(a,10));
        box.addView(check);
        return check;
    }
    private void request(boolean retry) {
        if (busy || !MainActivity.sameScope(user,a.session)) return;
        busy=true;
        a.runJob(()->{
            if (!retry && !"none".equals(rpc("family_ios_consent_status",new JSONObject().put("p_household_id",family)))) return true;
            try { rpc("family_ios_consent_mail_request",new JSONObject().put("p_household_id",family)); }
            catch (NativeApi.AccessLost e) { throw e; }
            catch (Exception failure) {
                if (retry) throw failure;
                Object status=rpc("family_ios_consent_status",new JSONObject().put("p_household_id",family));
                if ("none".equals(status)) api.requestConsent();
            }
            return true;
        },ok->{busy=false;a.reload();},e->{
            busy=false;a.toast("메일 신청을 확인하지 못했어요. 상태를 다시 확인할게요.");a.refresh();a.reload();
        });
    }
    private void removal(boolean send) {
        if (busy) return;
        busy=true;
        a.runJob(()->{
            String path="/rest/v1/family_account_deletion_requests";
            if (send) try { api.request("POST",path,new JSONObject().put("user_id",user.getString("userId"))); }
            catch (NativeApi.AccessLost lost) { throw lost; }
            catch (Exception possibleDuplicate) { /* Verify a pending receipt before showing success. */ }
            JSONArray rows=(JSONArray)api.request("GET",path+"?select=created_at&processed_at=is.null",null);
            if (rows.length()>1 || (send && rows.length()!=1)) throw new IOException();
            return rows.length()==1;
        },pending->{
            busy=false;
            if (pending) message("계정 삭제 신청 접수","7일 이내에 처리 후 이메일로 알려드려요.");
            else confirm("계정 삭제를 신청할까요?","계정과 개인 데이터의 삭제를 요청해요. 가족이 공유하는 기록은 남을 수 있어요. 7일 이내에 처리 후 이메일로 알려드려요.",()->removal(true));
        },e->{busy=false;a.toast("삭제 신청 상태를 확인하지 못했어요.");});
    }
}
