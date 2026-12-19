package com.wys1110.family;

import java.io.IOException;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

@org.junit.runner.RunWith(org.robolectric.RobolectricTestRunner.class)
@org.robolectric.annotation.Config(sdk=34)
public class NativeAdminTest {
    @Test public void reviewStatesCannotSkipMailOrRepeat() throws Exception {
        JSONObject request=new JSONObject().put("kind","consent").put("email","test@example.invalid").put("status","pending");
        assertEquals("sent",NativeAdmin.nextStatus(request));
        assertNull(NativeAdmin.nextStatus(request.put("mail_stage","queued")));
        assertNull(NativeAdmin.nextStatus(request.put("mail_stage","expired")));
        assertEquals("approved",NativeAdmin.nextStatus(request.put("status","sent").put("mail_stage","mailed")));
        assertNull(NativeAdmin.nextStatus(request.put("status","approved")));
        JSONObject deletion=new JSONObject().put("kind","deletion").put("email","test@example.invalid").put("status","pending");
        assertEquals("processed",NativeAdmin.nextStatus(deletion));
        assertArrayEquals(new int[]{0,1,1},NativeAdmin.totals(new JSONArray().put(request).put(deletion)));
        assertNull(NativeAdmin.nextStatus(deletion.put("status","processed")));
    }

    @Test public void noticesStayInScope() throws Exception {
        JSONObject row=new JSONObject().put("household_id","home").put("user_id","self").put("source_type","growth")
            .put("source_id","00000000-0000-4000-8000-000000000001").put("metadata",new JSONObject().put("babyId","one"));
        assertFalse(NativeAdminNotices.visible(row,"home","self",false));
        assertFalse(NativeAdminNotices.visible(row,"other","self",true));
        assertFalse(NativeAdminNotices.visible(row,"home","other",true));
        assertTrue(NativeAdminNotices.visible(row,"home","self",true));
        assertThrows(IOException.class,()->NativeAdminNotices.sourceId(row,"two"));
        assertEquals(row.getString("source_id"),NativeAdminNotices.sourceId(row,"one"));
        row.getJSONObject("metadata").put("kind","deleted");
        assertThrows(IOException.class,()->NativeAdminNotices.sourceId(row,"one"));
        assertFalse(NativeAdminNotices.visible(row.put("dismissed_at","now"),"home","self",true));
    }

    @Test public void scheduledUnreadAndPast() throws Exception {
        JSONObject row=new JSONObject().put("scheduled_at","2026-12-18T09:00:00.000000+09:00");
        long now=NativeAdmin.instant("2026-12-18T00:00:00Z");
        assertTrue(now>0);
        assertEquals(1,NativeAdminNotices.category(row,now-1));
        assertEquals(0,NativeAdminNotices.category(row,now));
        assertEquals(2,NativeAdminNotices.category(row.put("read_at","now"),now));
    }
}
