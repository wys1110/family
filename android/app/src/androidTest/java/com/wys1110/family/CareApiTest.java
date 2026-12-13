package com.wys1110.family;

import java.util.Date;
import java.util.UUID;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class CareApiTest {
    private JSONObject profile() throws Exception {
        return new JSONObject().put("user", UUID.randomUUID().toString()).put("home", UUID.randomUUID().toString())
            .put("baby", UUID.randomUUID().toString()).put("session", "");
    }

    @Test public void retryKeepsSelectionAndIdAndNeverStoresCredentialsInTheOperation() throws Exception {
        JSONObject auth = profile().put("token", "synthetic");
        JSONObject op = CareApi.operation(auth, "formula", 145, new Date(123456789L));
        JSONObject original = op.getJSONObject("body");
        assertEquals("젖병", original.getString("feeding_type"));
        assertEquals(145, original.getInt("feeding_ml"));
        assertFalse(op.toString().contains("synthetic"));
        JSONObject retry = new JSONObject(op.toString()).getJSONObject("body");
        assertEquals(original.getString("id"), retry.getString("id"));
        assertEquals(auth.getString("home"), retry.getString("household_id"));
        assertEquals(auth.getString("baby"), retry.getString("baby_id"));
        assertEquals(auth.getString("user"), retry.getString("created_by"));
        assertNotEquals(original.getString("id"), CareApi.operation(auth, "formula", 145, new Date(123456789L)).getJSONObject("body").getString("id"));
    }

    @Test public void diapersAndValidation() throws Exception {
        JSONObject auth = profile();
        String[] actions = {"wet", "stool", "both"};
        String[] labels = {"소변", "대변", "소변·대변"};
        for (int i = 0; i < actions.length; i++) {
            JSONObject body = CareApi.operation(auth, actions[i], 0, new Date()).getJSONObject("body");
            assertEquals(labels[i], body.getString("diaper_kind"));
            assertFalse(body.has("feeding_ml"));
        }
        assertThrows(IllegalArgumentException.class, () -> CareApi.operation(auth, "formula", 0, new Date()));
        assertThrows(IllegalArgumentException.class, () -> CareApi.operation(auth, "formula", 3001, new Date()));
        assertThrows(IllegalArgumentException.class, () -> CareApi.operation(auth, "cancel", 0, new Date()));
    }

    @Test public void stopOnlyTargetsTheOriginalSession() throws Exception {
        JSONObject auth = profile();
        assertThrows(IllegalArgumentException.class, () -> CareApi.operation(auth, "stop", 0, new Date()));
        JSONObject start = CareApi.operation(auth, "start", 0, new Date(0)).getJSONObject("body");
        assertEquals("1970-01-01T00:00:00.000Z", start.getString("p_started_at"));
        String session = start.getString("p_session_id");
        auth.put("session", session);
        assertThrows(IllegalArgumentException.class, () -> CareApi.operation(auth, "start", 0, new Date()));
        JSONObject stop = CareApi.operation(auth, "stop", 0, new Date(60000L));
        auth.put("session", UUID.randomUUID().toString());
        JSONObject replay = new JSONObject(stop.toString()).getJSONObject("body");
        assertEquals(session, replay.getString("p_session_id"));
        assertEquals("1970-01-01T00:01:00.000Z", replay.getString("p_ended_at"));
    }

    @Test public void onlyTheConfiguredOriginIsAllowed() {
        for (String host : new String[]{"http://localhost", CareApi.ORIGIN + ".invalid", CareApi.ORIGIN + "@example.org"})
            assertThrows(IllegalArgumentException.class, () -> CareApi.credentials(host, "sb_publishable_test", null, "", "", ""));
    }
}
