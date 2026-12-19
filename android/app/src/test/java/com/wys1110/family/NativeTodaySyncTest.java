package com.wys1110.family;

import android.app.AlertDialog;
import android.app.Dialog;
import android.view.*;
import android.widget.*;
import java.io.IOException;
import java.util.concurrent.Callable;
import java.util.function.Consumer;
import org.json.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=34)
public class NativeTodaySyncTest {
    public static class Screen extends MainActivity {
        ScheduleStoreTest.Server server;
        LinearLayout content;
        AlertDialog editor;
        boolean failRead, badReply, delay;
        Runnable delayed;

        @Override void startApp() {}
        @Override void checkNewVersion() {}
        @Override ScheduleStore scheduleStore() {
            return new ScheduleStore((method,path,body)->{
                if ("GET".equals(method)) {
                    if (failRead) throw new IOException();
                    if (badReply) return new JSONObject().put("error","synthetic");
                }
                return server.request(method,path,body);
            },session);
        }
        @Override <T extends Dialog> T track(T d) {
            if (d instanceof AlertDialog alert) editor=alert;
            return super.track(d);
        }
        @Override <T> void runJob(Callable<T> job,Consumer<T> done,Consumer<Exception> failed) {
            Runnable callback;
            try {
                T result=job.call();
                callback=()->done.accept(result);
            } catch (Exception e) {
                callback=()->failed.accept(e);
            }
            if (delay) {
                assertNull(delayed);
                delayed=callback;
                delay=false;
            } else callback.run();
        }
        void release() {
            Runnable callback=delayed;
            delayed=null;
            callback.run();
        }
        void showToday() { today.show(this,content); }
        void click(String label) {
            View v=find(content,label);
            assertNotNull(label,v);
            assertTrue(label,v.performClick());
        }
        void visible(String label) { assertNotNull(label,find(content,label)); }
        void absent(String label) { assertNull(label,find(content,label)); }
        EditText field(String label) { return (EditText)find(editor.getWindow().getDecorView(),label,true); }
        void save() { assertTrue(editor.getButton(AlertDialog.BUTTON_POSITIVE).performClick()); }
    }

    static View find(View v,String label) { return find(v,label,false); }
    static View find(View v,String label,boolean fieldOnly) {
        if (v instanceof EditText field && label.contentEquals(field.getHint())) return field;
        if (!fieldOnly && v instanceof TextView text && label.contentEquals(text.getText())) return text;
        if (!fieldOnly && label.contentEquals(v.getContentDescription()==null ? "" : v.getContentDescription())) return v;
        if (v instanceof ViewGroup group) for (int i=0;i<group.getChildCount();i++) {
            View found=find(group.getChildAt(i),label,fieldOnly);
            if (found!=null) return found;
        }
        return null;
    }

    static final String EVENT="종일   일정 원본";
    static final String RETRY="최신 내용을 불러오지 못했어요 · 재시도";
    private ScheduleStoreTest.Server db;
    private Screen a,b;

    private Screen screen() throws Exception {
        Screen s=Robolectric.buildActivity(Screen.class).get();
        s.setTheme(R.style.AppTheme);
        s.server=db;
        s.session=db.session();
        s.content=Ui.stack(s);
        s.showToday();
        s.visible(EVENT);
        return s;
    }
    @Before public void open() throws Exception {
        db=new ScheduleStoreTest.Server();
        a=screen();
        b=screen();
    }
    @After public void close() {
        for (Screen s:new Screen[]{a,b}) if (s!=null && s.editor!=null) s.editor.dismiss();
    }

    @Test public void staleCalendarFormKeepsItsDraftAfterAnotherScreenRenames() throws Exception {
        a.click(EVENT);
        a.field("메모").setText("내 초안");
        b.click(EVENT);
        b.field("일정 이름").setText("새 제목");
        b.save();
        b.visible("종일   새 제목");
        a.showToday();
        a.visible("종일   새 제목");
        a.save();
        assertTrue(a.editor.isShowing());
        assertTrue(a.editor.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled());
        assertEquals("내 초안",a.field("메모").getText().toString());
        assertEquals("새 제목",db.events.get(db.event).getString("title"));
        assertTrue(db.events.get(db.event).isNull("note"));
        assertEquals(1,db.patches);
    }

    @Test public void lateCalendarReadAndDelayedWriteDoNotRevertTheOtherScreen() throws Exception {
        a.click(EVENT);
        a.delay=true;
        a.showToday();
        a.field("일정 이름").setText("첫 변경");
        a.save();
        a.visible("종일   첫 변경");
        a.release();
        a.visible("종일   첫 변경");
        a.absent(EVENT);
        a.click("종일   첫 변경");
        a.field("일정 이름").setText("두 번째");
        a.delay=true;
        a.save();
        b.showToday();
        b.click("종일   두 번째");
        b.field("일정 이름").setText("마지막 변경");
        b.save();
        a.showToday();
        a.release();
        a.visible("종일   마지막 변경");
        b.visible("종일   마지막 변경");
        assertEquals("마지막 변경",db.events.get(db.event).getString("title"));
    }

    @Test public void taskReadErrorsKeepLastListUntilSuccessfulRefreshOrEmptyResult() throws Exception {
        a.click("할 일");
        b.click("할 일");
        a.visible("할 일 원본");
        a.failRead=true;
        a.click("할 일");
        a.visible(RETRY);
        a.visible("할 일 원본");
        a.absent("남은 할 일이 없어요.");
        a.failRead=false;
        a.badReply=true;
        a.showToday();
        a.visible(RETRY);
        a.visible("할 일 원본");
        b.click("할 일 원본");
        b.field("할 일").setText("변경한 할 일");
        b.save();
        b.visible("변경한 할 일");
        a.badReply=false;
        a.click(RETRY);
        a.visible("변경한 할 일");
        a.absent(RETRY);
        b.click("변경한 할 일 완료");
        assertTrue(db.tasks.get(db.task).getBoolean("completed"));
        b.visible("남은 할 일이 없어요.");
        a.showToday();
        a.visible("남은 할 일이 없어요.");
        a.click("완료 보기");
        a.visible("변경한 할 일");
        db.tasks.clear();
        a.showToday();
        a.visible("완료한 할 일이 없어요.");
        a.absent("변경한 할 일");
    }

    @Test public void staleTaskFormAndLateReadFailureCannotUndoAConfirmedSave() throws Exception {
        a.click("할 일");
        b.click("할 일");
        a.click("할 일 원본");
        a.field("메모").setText("초안");
        b.click("할 일 원본");
        b.field("할 일").setText("공유 변경");
        b.delay=true;
        b.failRead=true;
        b.showToday();
        b.failRead=false;
        b.save();
        b.release();
        b.absent(RETRY);
        b.visible("공유 변경");
        a.save();
        assertTrue(a.editor.isShowing());
        assertEquals("초안",a.field("메모").getText().toString());
        assertEquals("공유 변경",db.tasks.get(db.task).getString("title"));
        assertEquals(1,db.patches);
    }

    @Test public void retryBeforeCommitKeepsOneTaskAndRecoversLostReply() throws Exception {
        a.click("할 일");
        a.click("＋ 할 일");
        a.field("할 일").setText("새 항목");
        db.failBefore=true;
        a.save();
        assertTrue(a.editor.isShowing());
        assertEquals("새 항목",a.field("할 일").getText().toString());
        assertEquals(1,db.tasks.size());
        db.failBefore=false;
        db.loseReply=true;
        a.save();
        assertEquals(2,db.creates.size());
        assertEquals(db.creates.get(0),db.creates.get(1));
        assertEquals(2,db.tasks.size());
        a.visible("새 항목");
        b.click("할 일");
        b.visible("새 항목");
    }

    @Test public void familyChangeDropsCachedRowsAndLateRead() throws Exception {
        a.click("할 일");
        a.delay=true;
        a.showToday();
        a.today.clear();
        a.server=new ScheduleStoreTest.Server();
        a.server.tasks.clear();
        a.server.events.clear();
        a.session=a.server.session();
        a.showToday();
        a.click("할 일");
        a.release();
        a.absent("할 일 원본");
        a.visible("남은 할 일이 없어요.");
    }
}
