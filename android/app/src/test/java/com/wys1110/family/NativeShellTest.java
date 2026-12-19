package com.wys1110.family;

import android.graphics.*;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.Callable;
import java.util.function.Consumer;
import org.json.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.*;
import org.robolectric.android.controller.ActivityController;
import static org.junit.Assert.*;
import static com.wys1110.family.NativeTodaySyncTest.find;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=34,qualifiers="ko-rKR-w390dp-h850dp-mdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class NativeShellTest {
    public static class Screen extends MainActivity {
        int mails, reloads;
        String serverState="none";
        @Override void reload() { reloads++; }
        @Override void checkNewVersion() {}
        @Override void startApp() {
            try {
                ScheduleStoreTest.Server server=new ScheduleStoreTest.Server();
                server.events.get(server.event).put("title","가족 산책").put("event_time","14:30:00");
                String child=UUID.randomUUID().toString();
                session=server.session().put("familyName","우리 가족").put("memberSince","2026-01-01").put("role","owner")
                    .put("families",new JSONArray().put(new JSONObject().put("id",server.family).put("role","owner")))
                    .put("childId",child).put("childName","별이").put("consent","approved").put("admin",false)
                    .put("children",new JSONArray().put(new JSONObject().put("id",child).put("name","별이")));
                api=new NativeApi(this) {
                    @Override boolean current(String user,String home,String baby) { return session!=null; }
                    @Override JSONObject widgetAuth() throws Exception { throw new IOException(); }
                    @Override Object request(String method,String path,Object body) throws Exception {
                        if (path.startsWith("/rest/v1/events") || path.startsWith("/rest/v1/family_todos"))
                            return server.request(method,path,body);
                        if (path.equals("/rest/v1/rpc/family_ios_consent_status")) return serverState;
                        if (path.equals("/rest/v1/rpc/family_ios_consent_mail_request")) {
                            assertEquals(server.family,((JSONObject)body).getString("p_household_id"));
                            mails++;
                            return "queued";
                        }
                        if (path.equals("/rest/v1/rpc/is_platform_admin")) return session.optBoolean("admin");
                        if (path.startsWith("/rest/v1/growth_entries")) {
                            JSONObject row=new JSONObject().put("id",ScheduleStoreTest.id()).put("household_id",server.family)
                                .put("baby_id",child).put("entry_date",ScheduleStore.key(Calendar.getInstance())).put("entry_time","09:30")
                                .put("category","첫 순간").put("title","우리 가족의 첫 산책").put("note","햇살이 따뜻했던 오후");
                            return new JSONArray().put(row);
                        }
                        return new JSONArray();
                    }
                };
                refresh();
            } catch (Exception ex) { throw new AssertionError(ex); }
        }
        @Override <T> void runJob(Callable<T> job,Consumer<T> done,Consumer<Exception> failed) {
            try { done.accept(job.call()); } catch(Exception e) { throw new AssertionError(e); }
        }
    }

    private ActivityController<Screen> controller;
    private Screen app;
    private View content;
    @Before public void setup() {
        controller=Robolectric.buildActivity(Screen.class).setup();
        app=controller.get();
        content=app.findViewById(android.R.id.content);
    }
    @After public void close() { controller.pause().stop().destroy(); }

    void render(String name,int w,int h) throws Exception {
        content.measure(View.MeasureSpec.makeMeasureSpec(w,View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(h,View.MeasureSpec.EXACTLY));
        content.layout(0,0,w,h);
        checkText(content);
        String out=System.getenv("FAMILY_UI_TEST_OUTPUT");
        if (out==null) return;
        Bitmap frame=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
        content.draw(new Canvas(frame));
        try (FileOutputStream f=new FileOutputStream(new File(out,name+"-"+w+".png"))) {
            assertTrue(frame.compress(Bitmap.CompressFormat.PNG,100,f));
        } finally { frame.recycle(); }
    }
    void checkText(View v) {
        if (v.getVisibility()!=View.VISIBLE) return;
        if (v instanceof TextView t && t.getLayout()!=null && t.getLayout().getLineCount()>0 && t.getText().length()>0) {
            assertTrue("zero width "+t.getText(),t.getWidth()>0);
            assertTrue("cut off "+t.getText(),t.getMeasuredHeight()+2>=t.getLayout().getHeight()+t.getCompoundPaddingTop()+t.getCompoundPaddingBottom());
        }
        if(v instanceof ViewGroup group) for(int j=0;j<group.getChildCount();j++) checkText(group.getChildAt(j));
    }
    @Test public void nativeTabsAndNoAdminForMember() throws Exception {
        assertNull(find(content,"관리"));
        app.navigate(4); assertNotNull(find(content,"캘린더"));
        for(int w:new int[]{390,320}) {
            app.navigate(0); render("today",w,810);
            assertNotNull(find(content,"캘린더"));
            assertNotNull(find(content,"기저귀"));
            find(content,"성장").performClick();
            assertNotNull(find(content,"돌봄 패턴"));
            render("growth",w,810);
            find(content,"육아일기").performClick();
            assertNotNull(find(content,"＋ 일기 쓰기"));
            render("diary",w,810);
            find(content,"설정").performClick();
            assertNotNull(find(content,"가족 초대 링크 준비"));
            render("settings",w,810);
        }
    }
    private void choices(View view,List<CheckBox> result) {
        if (view instanceof CheckBox box) result.add(box);
        if (view instanceof ViewGroup group)
            for(int i=0;i<group.getChildCount();i++) choices(group.getChildAt(i),result);
    }
    @Test public void bothChoicesOnlyRequestMailAndNeverGrantApproval() throws Exception {
        app.session.put("childId","").put("consent","none");
        app.navigate(1);
        render("guardian",390,810);
        render("guardian",320,810);
        List<CheckBox> result=new ArrayList<>();
        choices(content,result);
        assertEquals(2,result.size());
        assertFalse(result.get(0).isChecked());
        assertFalse(result.get(1).isChecked());
        result.get(1).performClick();
        assertEquals(0,app.mails);
        result.get(0).performClick();
        assertEquals(1,app.mails);
        assertEquals(1,app.reloads);
        assertFalse(result.get(0).isEnabled());
        assertNull(find(content,"돌봄 패턴"));
        assertEquals("none",app.session.getString("consent"));
        app.navigate(3);
        result.clear();
        choices(content,result);
        assertEquals(2,result.size());
        app.serverState="pending";
        result.get(0).performClick();
        result.get(1).performClick();
        assertEquals(1,app.mails);
        assertEquals(2,app.reloads);
    }
    @Test public void approvalReturnsToSameFamilyAndRevalidatesScope() throws Exception {
        JSONObject pending=new JSONObject(app.session.toString()).put("consent","pending").put("childId","");
        JSONObject none=new JSONObject(pending.toString()).put("consent","none");
        assertTrue(MainActivity.stayInCare(none,pending));
        assertTrue(MainActivity.stayInCare(pending,app.session));
        assertFalse(MainActivity.sameScope(pending,app.session));
        assertFalse(MainActivity.stayInCare(app.session,none));
        assertFalse(MainActivity.stayInCare(pending,null));
        for(String field:new String[]{"userId","familyId","memberSince","role","admin"})
            assertFalse(MainActivity.stayInCare(pending,new JSONObject(app.session.toString()).put(field,"other")));
    }
    @Test public void privateScreensAndOperator() throws Exception {
        app.session.put("admin",true);
        app.navigate(4);
        assertNotNull(find(content,"전체 사용자"));
        render("admin",390,810);
        app.session.put("admin",false).put("childId","").put("consent","pending");
        app.navigate(1);
        assertNull(find(content,"전체 사용자"));
        assertNull(find(content,"돌봄 패턴"));
        assertNull(find(content,"기저귀"));
        assertNotNull(find(content,"확인 결과 새로고침"));
        app.session=null;
        app.refresh();
        assertNotNull(find(content,"Google로 계속하기"));
        assertNull(find(content,"성장"));
        render("login",390,810);
    }
    @Test public void validInvitesAndStableSessionBoundary() throws Exception {
        assertEquals("ABCDEF",NativeSettings.code("https://wys1110.github.io/family/?invite=abcdef"));
        assertEquals("",NativeSettings.code("https://example.com/family/?invite=abcdef"));
        assertEquals("",NativeSettings.code("https://wys1110.github.io/family/?invite=abcdef&invite=999999"));
        assertFalse(MainActivity.sameScope(app.session,new JSONObject(app.session.toString()).put("memberSince","different")));
        assertFalse(MainActivity.sameScope(app.session,new JSONObject(app.session.toString()).put("admin",true)));
        assertTrue(MainActivity.sameScope(app.session,new JSONObject(app.session.toString())));
    }
}
