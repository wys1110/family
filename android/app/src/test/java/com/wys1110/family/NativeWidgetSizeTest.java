package com.wys1110.family;

import android.appwidget.AppWidgetManager;
import android.content.*;
import android.os.Bundle;
import android.view.View;
import android.widget.TextView;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowAppWidgetManager;
import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=34,qualifiers="ko-rKR-mdpi")
public class NativeWidgetSizeTest {
    private final Context app=RuntimeEnvironment.getApplication();
    private final AppWidgetManager manager=AppWidgetManager.getInstance(app);
    private final ShadowAppWidgetManager host=shadowOf(manager);

    @After public void cleanup() {
        new CareWidget().onDisabled(app);
        CareWidgetPlugin.store(app).edit().clear().commit();
    }

    private void resize(int id,int width,int height) {
        Bundle options=new Bundle();
        options.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH,width);
        options.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT,height);
        manager.updateAppWidgetOptions(id,options);
        new CareWidget().onAppWidgetOptionsChanged(app,manager,id,options);
    }

    private void verify(int id,int width,int height,int expected) {
        View root=host.getViewFor(id);
        root.measure(View.MeasureSpec.makeMeasureSpec(width,View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(height,View.MeasureSpec.EXACTLY));
        root.layout(0,0,width,height);
        View feed=root.findViewById(R.id.feed);
        assertEquals(expected,feed.getHeight());
        assertTrue(feed.getWidth()>=48);
        for (int button:new int[]{R.id.feed,R.id.sleep,R.id.diaper}) {
            View action=root.findViewById(button);
            assertTrue(action.hasOnClickListeners());
            assertEquals(feed.getTop(),action.getTop());
            assertTrue(Math.abs(feed.getWidth()-action.getWidth())<=1);
        }
        assertEquals("1230mL",((TextView)root.findViewById(R.id.formula_total)).getText().toString());
        assertTrue(root.findViewById(R.id.summary).getWidth()>54);
        assertTrue(root.findViewById(R.id.care_overview).hasOnClickListeners());
    }

    @Test public void sizeAndRefreshArePerInstanceAndKeepTheSummary() {
        CareWidgetPlugin.store(app).edit().clear().putBoolean("nativeVerified",true)
            .putString("scope","synthetic").putString("revision","v1").putString("ticket","ticket")
            .putString("summaryDay",CareActions.today()).putInt("formulaTodayMl",1230).commit();
        int small=host.createWidget(CareWidget.class,R.layout.care_widget);
        int wide=host.createWidget(CareWidget.class,R.layout.care_widget);
        resize(small,250,110);
        resize(wide,340,160);
        verify(small,250,110,48);
        verify(wide,340,160,60);
        CareWidget.refresh(app);
        verify(small,250,110,48);
        verify(wide,340,160,60);
        resize(wide,320,140);
        verify(wide,320,140,50);
        verify(small,250,110,48);
    }
}
