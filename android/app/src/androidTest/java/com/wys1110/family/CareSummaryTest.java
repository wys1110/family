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

    private void assertMilk(int formula, int breast, int pumped) {
        assertEquals(formula, prefs.getInt("formulaTodayMl", -1));
        assertEquals(breast, prefs.getInt("breastTodayMinutes", -1));
        assertEquals(pumped, prefs.getInt("pumpedTodayMl", -1));
    }

    @Test public void milkSnapshotsReplaceRatherThanAccumulateAndMissingValuesReset() throws Exception {
        JSONObject snapshot = new JSONObject().put("summaryDay", day).put("formulaTodayMl", 665)
            .put("breastTodayMinutes", 35).put("pumpedTodayMl", 80);
        for (int i = 0; i < 2; i++) {
            SharedPreferences.Editor edit = prefs.edit();
            CareActions.publishSummary(edit, snapshot, day);
            edit.apply();
            assertMilk(665, 35, 80);
        }
        snapshot.remove("pumpedTodayMl");
        snapshot.put("breastTodayMinutes", JSONObject.NULL).put("formulaTodayMl", -1);
        SharedPreferences.Editor edit = prefs.edit();
        CareActions.publishSummary(edit, snapshot, day);
        edit.apply();
        assertMilk(0, 0, 0);
    }

    @Test public void milkTotalsUseSeparateUnitsAndKeepFormulaTime() throws Exception {
        assertMilk(90, 0, 0);
        confirm(operation("left", 10, 90000), day);
        assertMilk(90, 10, 0);
        confirm(operation("right", 15, 120000), day);
        assertMilk(90, 25, 0);
        confirm(operation("bilateral", 10, 150000), day);
        assertMilk(90, 35, 0);
        confirm(operation("pumped", 80, 180000), day);
        assertMilk(90, 35, 80);
        assertEquals(10, prefs.getLong("lastFormulaAt", 0));
        confirm(operation("formula", 100, 210000), day);
        assertMilk(190, 35, 80);
        assertEquals(210000, prefs.getLong("lastFormulaAt", 0));
    }

    @Test public void allMealsAdvanceOneClockButMedicineAndDiapersDoNot() throws Exception {
        long at = 60000;
        for (String action : new String[]{"formula", "left", "right", "bilateral", "pumped", "rice", "beef"}) {
            confirm(operation(action, 100, at), day);
            assertEquals(at, CareActions.lastMealAt(prefs));
            at += 60000;
        }
        long meal = CareActions.lastMealAt(prefs);
        for (String action : new String[]{"med1", "med2", "med3", "med4", "wet", "stool", "both"}) {
            confirm(operation(action, 0, at), day);
            assertEquals(meal, CareActions.lastMealAt(prefs));
        }
        assertEquals(60000, prefs.getLong("lastFormulaAt", 0));
        assertMilk(190, 300, 100);
    }

    @Test public void mealClockSupportsOldCacheDelayedConfirmationAndFamilyCorrections() throws Exception {
        assertEquals(10, CareActions.lastMealAt(prefs)); // Old bridge sends only lastFormulaAt.
        prefs.edit().remove("lastMealAt").apply();
        assertEquals(10, CareActions.lastMealAt(prefs));
        JSONObject snapshot = new JSONObject().put("lastFormulaAt", 60000).put("lastMealAt", 240000);
        SharedPreferences.Editor edit = prefs.edit();
        CareActions.publishSummary(edit, snapshot, day);
        edit.apply();
        assertEquals(240000, CareActions.lastMealAt(prefs));
        JSONObject delayed = operation("rice", 100, 120000);
        confirm(new JSONObject(delayed.toString()), day);
        assertEquals(240000, CareActions.lastMealAt(prefs));
        for (long corrected : new long[]{120000, 120000, 0}) {
            snapshot.put("lastMealAt", corrected == 0 ? JSONObject.NULL : corrected);
            if (corrected == 0) snapshot.put("lastFormulaAt", JSONObject.NULL);
            edit = prefs.edit();
            CareActions.publishSummary(edit, snapshot, day);
            edit.apply();
            assertEquals(corrected, CareActions.lastMealAt(prefs));
        }
    }

    @Test public void onlyFormulaAndDiapersChangeTheirRespectiveTimes() throws Exception {
        for (String action : new String[]{"pumped", "left", "right", "bilateral", "rice", "beef", "med1", "med2", "med3", "med4"})
            confirm(operation(action, action.startsWith("med") ? 0 : 100, 90000), day);
        assertEquals(10, prefs.getLong("lastFormulaAt", 0));
        assertEquals(30, prefs.getLong("lastDiaperAt", 0));
        assertMilk(90, 300, 100);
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
        confirm(operation("left", 15, 60000), day);
        confirm(operation("pumped", 90, 60000), day);
        assertMilk(90, 15, 90);
        JSONObject later = operation("formula", 120, 86460000);
        String tomorrow = later.getJSONObject("body").getString("entry_date");
        confirm(later, tomorrow);
        assertMilk(120, 0, 0);
        confirm(operation("pumped", 80, 86460000), tomorrow);
        confirm(operation("bilateral", 10, 86460000), tomorrow);
        confirm(operation("formula", 80, 60000), tomorrow);
        confirm(operation("right", 5, 60000), tomorrow);
        confirm(operation("pumped", 100, 60000), tomorrow);
        assertMilk(120, 10, 80);
        assertEquals(86460000, prefs.getLong("lastFormulaAt", 0));
        assertEquals(86460000, CareActions.lastMealAt(prefs));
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
            .put("summaryDay", "1999-01-01").put("formulaTodayMl", 250)
            .put("breastTodayMinutes", 25).put("pumpedTodayMl", 60), day);
        edit.apply();
        for (String key : new String[]{"lastFormulaAt", "lastMealAt", "lastSleepAt", "lastDiaperAt"})
            assertEquals(0, prefs.getLong(key, -1));
        assertMilk(0, 0, 0);
    }
}
