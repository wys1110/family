package com.wys1110.family;

import android.content.SharedPreferences;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.Date;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import static org.junit.Assert.*;

public class CareSummaryTest {
    private SharedPreferences prefs;
    private JSONObject auth;
    private String day;

    @Before public void setUp() throws Exception {
        prefs = InstrumentationRegistry.getInstrumentation().getContext()
            .getSharedPreferences("synthetic-care-summary", 0);
        auth = new JSONObject().put("user", "u").put("home", "h").put("baby", "b").put("session", "s");
        day = operation("formula", 100, 60000).getJSONObject("body").getString("entry_date");
        SharedPreferences.Editor edit = prefs.edit().clear();
        CareActions.publishSummary(edit, new JSONObject().put("lastFormulaAt", 10).put("lastSleepAt", 20)
            .put("lastDiaperAt", 30).put("summaryDay", day).put("formulaTodayMl", 90), day);
        edit.apply();
    }

    @After public void clean() { prefs.edit().clear().apply(); }

    private JSONObject operation(String action, int amount, long at) throws Exception {
        return CareApi.operation(auth, action, amount, new Date(at));
    }

    private void confirm(JSONObject op, String today) throws Exception {
        SharedPreferences.Editor edit = prefs.edit();
        CareActions.confirmed(prefs, edit, op, today);
        edit.apply();
    }

    @Test public void onlyFormulaCountsAndOnlyDiapersChangeDiaperTime() throws Exception {
        for (String action : new String[]{"pumped", "left", "right", "bilateral", "rice", "beef", "med1", "med2", "med3", "med4"})
            confirm(operation(action, action.startsWith("med") ? 0 : 100, 90000), day);
        assertEquals(10, prefs.getLong("lastFormulaAt", 0));
        assertEquals(30, prefs.getLong("lastDiaperAt", 0));
        assertEquals(90, prefs.getInt("formulaTodayMl", 0));
        confirm(operation("formula", 120, 60000), day);
        assertEquals(60000, prefs.getLong("lastFormulaAt", 0));
        assertEquals(210, prefs.getInt("formulaTodayMl", 0));
        long at = 100000;
        for (String kind : new String[]{"wet", "stool", "both"}) {
            confirm(operation(kind, 0, ++at), day);
            assertEquals(at, prefs.getLong("lastDiaperAt", 0));
        }
        assertEquals(20, prefs.getLong("lastSleepAt", 0));
        assertEquals(60000, prefs.getLong("lastFormulaAt", 0));
    }

    @Test public void delayedOperationsKeepOriginalTimesAndRespectMidnight() throws Exception {
        JSONObject stop = operation("stop", 0, 90000).put("sleepStartedAt", 40000);
        confirm(new JSONObject(stop.toString()), day);
        assertEquals(40000, prefs.getLong("lastSleepAt", 0));
        JSONObject later = operation("formula", 120, 86460000);
        String tomorrow = later.getJSONObject("body").getString("entry_date");
        confirm(later, tomorrow);
        confirm(operation("formula", 80, 60000), tomorrow);
        assertEquals(86460000, prefs.getLong("lastFormulaAt", 0));
        assertEquals(120, prefs.getInt("formulaTodayMl", 0));
    }

    @Test public void relativeLabelsAndAgeFollowTheLocalCalendar() {
        assertEquals("—", CareWidget.since(0, 10000000, false));
        assertEquals("방금", CareWidget.since(1, 60000, false));
        assertEquals("1시간 40분 전", CareWidget.since(1, 6000001, false));
        assertEquals("22분", CareWidget.since(1, 1320001, true));
        assertEquals("2시간 3분 전", CareWidget.since(1, 7380001, false));
        assertEquals("D+0", CareActions.ageLabel(0, "2026-12-13", "2026-12-13"));
        assertEquals("D+159", CareActions.ageLabel(158, "2026-12-31", "2027-01-01"));
        assertEquals("", CareActions.ageLabel(-1, "2026-12-31", "2027-01-01"));
    }

    @Test public void accountResetAndNullableSnapshotClearOldSummary() throws Exception {
        CareActions.reset(prefs).apply();
        assertTrue(prefs.getAll().isEmpty());
        SharedPreferences.Editor edit = prefs.edit();
        CareActions.publishSummary(edit, new JSONObject().put("lastFormulaAt", JSONObject.NULL)
            .put("summaryDay", "1999-01-01").put("formulaTodayMl", 250), day);
        edit.apply();
        for (String key : new String[]{"lastFormulaAt", "lastSleepAt", "lastDiaperAt"})
            assertEquals(0, prefs.getLong(key, -1));
        assertEquals(0, prefs.getInt("formulaTodayMl", -1));
    }
}
