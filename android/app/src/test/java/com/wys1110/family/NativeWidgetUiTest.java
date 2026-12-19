package com.wys1110.family;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.*;
import android.net.Uri;
import android.view.View;
import android.widget.TextView;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowAppWidgetManager;
import org.robolectric.util.ReflectionHelpers;
import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;
import static org.robolectric.util.ReflectionHelpers.ClassParameter.from;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=34, qualifiers="ko-rKR")
public class NativeWidgetUiTest {
    private Context app;
    private SharedPreferences prefs;
    private ShadowAppWidgetManager manager;
    private int widget, pendingIntentTag;

    @Before public void setUp() {
        app=RuntimeEnvironment.getApplication();
        prefs=CareWidgetPlugin.store(app);
        prefs.edit().clear().commit();
        manager=shadowOf(AppWidgetManager.getInstance(app));
        widget=manager.createWidget(CareWidget.class,R.layout.care_widget);
        // API 34 RemoteViews attaches each button's actual PendingIntent under this framework tag.
        pendingIntentTag=app.getResources().getIdentifier("pending_intent_tag","id","android");
        assertNotEquals(0,pendingIntentTag);
    }

    @After public void tearDown() {
        new CareWidget().onDisabled(app);
        prefs.edit().clear().commit();
    }

    private void link() {
        prefs.edit().putBoolean("nativeVerified",true).putString("scope","synthetic")
            .putString("revision","first").putString("babyName","새싹")
            .putString("summaryDay",CareActions.today()).putInt("babyAgeDays",111)
            .putString("ageDay",CareActions.today()).commit();
        CareWidget.refresh(app);
        shown(R.id.dashboard);
        hidden(R.id.connect);
    }

    private View view(int id) { return manager.getViewFor(widget).findViewById(id); }
    private String label(int id) { return ((TextView)view(id)).getText().toString(); }
    private void shown(int id) { assertEquals(View.VISIBLE,view(id).getVisibility()); }
    private void hidden(int id) { assertEquals(View.GONE,view(id).getVisibility()); }
    private PendingIntent action(int id) { return (PendingIntent)view(id).getTag(pendingIntentTag); }
    private Uri command(int id,String expected) {
        PendingIntent button=action(id);
        assertNotNull(expected,button);
        assertTrue(view(id).hasOnClickListeners());
        assertTrue(shadowOf(button).isBroadcast());
        Intent intent=shadowOf(button).getSavedIntent();
        assertEquals(new ComponentName(app,CareWidget.class),intent.getComponent());
        assertEquals(expected,intent.getData().getLastPathSegment());
        assertEquals(prefs.getString("scope",""),intent.getData().getQueryParameter("scope"));
        assertEquals(prefs.getString("revision",""),intent.getData().getQueryParameter("revision"));
        assertEquals(prefs.getString("editId",""),intent.getData().getQueryParameter("edit"));
        return intent.getData();
    }

    // Execute the command bound by RemoteViews synchronously, without the receiver's worker thread.
    private void dispatch(Uri data) {
        assertFalse(prefs.contains("credentials"));
        ReflectionHelpers.callStaticMethod(CareWidget.class,"handle",from(Context.class,app),from(Uri.class,data));
    }
    private void tap(int id,String expected) { dispatch(command(id,expected)); }

    @Test public void connectSummarySleepAndMidnightRefresh() {
        shown(R.id.connect);
        hidden(R.id.dashboard);
        assertNull(action(R.id.summary));
        link();
        assertEquals("새싹",label(R.id.baby_name));
        assertEquals("새",label(R.id.baby_initial));
        assertEquals("D+111",label(R.id.baby_age));
        PendingIntent summary=action(R.id.summary);
        assertTrue(shadowOf(summary).isActivity());
        Intent open=shadowOf(summary).getSavedIntent();
        assertEquals(new ComponentName(app,MainActivity.class),open.getComponent());
        assertEquals("synthetic",open.getData().getQueryParameter("scope"));
        assertEquals("clock",open.getData().getLastPathSegment());
        assertNull(action(R.id.sleep));
        assertEquals(app.getString(R.string.care_sleep_link),label(R.id.notice));
        long now=System.currentTimeMillis();
        prefs.edit().putInt("formulaTodayMl",1230).putInt("breastTodayMinutes",85)
            .putInt("pumpedTodayMl",280).putLong("lastFormulaAt",now-183*60000L)
            .putLong("lastMealAt",now-21*60000L).putLong("lastDiaperAt",now-60*60000L)
            .putBoolean("sleeping",true).putLong("sleepStartedAt",now-75*60000L)
            .putString("ticket","synthetic-ticket").commit();
        CareWidget.refresh(app);
        assertEquals("1230mL",label(R.id.formula_total));
        assertEquals("85분",label(R.id.breast_total));
        assertEquals("280mL",label(R.id.pumped_total));
        assertEquals("21분 전",label(R.id.formula_since));
        assertEquals("1시간 전",label(R.id.diaper_since));
        assertEquals("1시간 15분",label(R.id.sleep_since));
        assertEquals("수면 중",label(R.id.sleep_status));
        shown(R.id.elapsed);
        command(R.id.sleep,"stop");
        prefs.edit().putString("summaryDay","2000-01-01").putBoolean("sleeping",false)
            .putLong("lastSleepAt",now-74*60000L).commit();
        CareWidget.refresh(app);
        hidden(R.id.elapsed);
        assertEquals("0mL",label(R.id.formula_total));
        assertEquals("0분",label(R.id.breast_total));
        assertEquals("0mL",label(R.id.pumped_total));
        assertEquals("1시간 14분 전",label(R.id.sleep_since));
        command(R.id.sleep,"start");
    }

    @Test public void diaperStartsUnselectedAndCancelledSelectionCannotBeReplayed() {
        link();
        tap(R.id.diaper,"diaper");
        shown(R.id.editor);
        shown(R.id.diaper_row);
        hidden(R.id.dashboard);
        hidden(R.id.amount_row);
        assertEquals("",prefs.getString("draftKind",null));
        assertEquals(app.getString(R.string.care_choose_diaper),label(R.id.formula));
        assertNull(action(R.id.formula));
        assertFalse(view(R.id.formula).hasOnClickListeners());
        Uri stale=command(R.id.stool,"stool");
        tap(R.id.wet,"wet");
        assertEquals("wet",prefs.getString("draftKind",""));
        assertEquals(app.getString(R.string.care_record,app.getString(R.string.care_wet)),label(R.id.formula));
        command(R.id.formula,"recordDiaper");
        tap(R.id.both,"both");
        assertEquals("both",prefs.getString("draftKind",""));
        tap(R.id.cancel,"cancel");
        shown(R.id.dashboard);
        tap(R.id.diaper,"diaper");
        dispatch(stale);
        assertEquals("",prefs.getString("draftKind",null));
        assertNull(action(R.id.formula));
        tap(R.id.cancel,"cancel");
        assertFalse(prefs.getBoolean("pending",false));
    }

    @Test public void feedPanelsKeepLocalEditsAcrossRefreshAndCancelWithoutSaving() {
        link();
        tap(R.id.feed,"feed");
        shown(R.id.feed_menu);
        tap(R.id.pick_formula,"pickFormula");
        tap(R.id.ml120,"ml120");
        tap(R.id.more,"more");
        CareWidget.refresh(app);
        assertEquals(app.getString(R.string.care_amount,130),label(R.id.amount));
        tap(R.id.less,"less");
        assertEquals(120,prefs.getInt("draftMl",0));
        tap(R.id.cancel,"back");
        tap(R.id.pick_breast,"pickBreast");
        tap(R.id.right,"right");
        tap(R.id.more,"more");
        assertEquals("right",prefs.getString("draftSide",""));
        assertEquals(app.getString(R.string.care_minutes,15),label(R.id.amount));
        tap(R.id.cancel,"back");
        tap(R.id.pick_medicine,"pickMedicine");
        assertEquals(app.getString(R.string.care_choose_medicine),label(R.id.formula));
        assertNull(action(R.id.formula));
        tap(R.id.med2,"med2");
        command(R.id.formula,"recordFeed");
        tap(R.id.cancel,"back");
        tap(R.id.menu_cancel,"cancel");
        shown(R.id.dashboard);
        assertFalse(prefs.getBoolean("pending",false));
        assertFalse(prefs.contains("notice"));
    }

    @Test public void retryWithNoCredentialsStaysPendingAndNeverReachesTransport() {
        link();
        Uri feed=command(R.id.feed,"feed");
        prefs.edit().putString("owner","local").putString("outbox:local","synthetic-placeholder")
            .putBoolean("pending",true).putString("ticket","synthetic-ticket").commit();
        CareWidget.refresh(app);
        shown(R.id.retry);
        hidden(R.id.feed);
        assertNull(action(R.id.diaper));
        assertNull(action(R.id.sleep));
        assertEquals(app.getString(R.string.care_pending),label(R.id.notice));
        dispatch(feed);
        assertEquals("",prefs.getString("mode",""));
        tap(R.id.retry,"retry");
        assertEquals("저장 불가 · 앱 확인",label(R.id.notice));
        assertTrue(prefs.getBoolean("pending",false));
        assertFalse(prefs.getBoolean("saving",false));
        assertEquals("synthetic-placeholder",prefs.getString("outbox:local",null));
        shown(R.id.retry);
    }

    @Test public void packageUpgradeClearsLegacyLinkAndRejectsOldCommands() {
        link();
        Uri stale=command(R.id.feed,"feed");
        prefs.edit().putString("revision","new").commit();
        dispatch(stale);
        assertEquals("",prefs.getString("mode",""));
        prefs.edit().remove("nativeVerified").putString("credentials","legacy-placeholder")
            .putString("babyPhoto","legacy-photo").putString("outbox:old","keep").commit();
        new CareWidget().onReceive(app,new Intent(Intent.ACTION_MY_PACKAGE_REPLACED));
        shown(R.id.connect);
        hidden(R.id.dashboard);
        assertEquals("",label(R.id.baby_name));
        assertNull(action(R.id.summary));
        for (String key:new String[]{"credentials","scope","revision","babyName","babyPhoto"})
            assertFalse(key,prefs.contains(key));
        assertEquals("keep",prefs.getString("outbox:old",null));
        dispatch(stale);
        assertFalse(prefs.contains("mode"));
    }
}
