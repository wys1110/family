package com.wys1110.family;

import android.view.MotionEvent;
import android.widget.*;
import java.text.SimpleDateFormat;
import java.util.*;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=34)
public class NativeGrowthChartViewTest {
    @Test public void scrubAndButtonsReportOnlyRecordedValuesAndPreviousActualReading() throws Exception {
        MainActivity a=Robolectric.buildActivity(MainActivity.class).get();
        a.setTheme(R.style.AppTheme);
        LinearLayout box=Ui.stack(a);
        List<NativeCareData.Item> items=new ArrayList<>();
        for (int day=1;day<=3;day++) {
            JSONObject row=new JSONObject().put("category","성장").put("entry_date","2023-08-0"+day)
                .put("entry_time","09:00:00");
            if (day==2) row.put("weight_kg",5.1);
            else row.put("height_cm",50+day);
            items.add(new NativeCareData.Item(row,new SimpleDateFormat("yyyy-MM-dd HH:mm",Locale.US)));
        }
        NativeGrowthChart.add(a,box,items);
        NativeGrowthChart chart=(NativeGrowthChart)box.getChildAt(0);
        chart.layout(0,0,1080,600);
        LinearLayout keys=(LinearLayout)box.getChildAt(1);
        TextView height=(TextView)keys.getChildAt(0);
        assertTrue(height.getText().toString().contains("+2cm"));
        MotionEvent tap=MotionEvent.obtain(0,1,MotionEvent.ACTION_DOWN,540,200,0);
        chart.onTouchEvent(tap);
        tap.recycle();
        assertTrue(height.getText().toString().contains("미측정"));
        assertTrue(((TextView)keys.getChildAt(1)).getText().toString().contains("5.1kg"));
        LinearLayout controls=(LinearLayout)box.getChildAt(3);
        assertTrue(controls.getChildAt(0).performClick());
        assertTrue(height.getText().toString().contains("51cm"));
        assertFalse(controls.getChildAt(0).isEnabled());
    }
}
