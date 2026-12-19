package com.wys1110.family;

import static org.junit.Assert.*;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.json.JSONObject;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=34)
public class NativeProfileReceiptTest {
    @Test public void receiptChecksIdentityAndPreservesOptionalFields() throws Exception {
        JSONObject values=new JSONObject().put("id","kid").put("birth_weight_kg",3.2)
            .put("birth_time","02:03").put("sex",JSONObject.NULL);
        JSONObject saved=new JSONObject(values.toString()).put("birth_time","02:03:00");
        assertTrue(NativeProfile.matches(saved,values));
        assertFalse(NativeProfile.matches(saved.put("id","another"),values));
        assertFalse(NativeProfile.matches(saved.put("id","kid").put("sex","여아"),values));
        assertFalse(NativeProfile.matches(null,values));
    }
    @Test public void editGuardIncludesNullableAndLegacyFields() throws Exception {
        JSONObject old=new JSONObject().put("name","A&B").put("updated_at","t+1").put("birth_time",JSONObject.NULL);
        String guard=NativeProfile.condition(old,new JSONObject().put("name","B").put("birth_time","12:00"));
        assertTrue(guard.contains("&name=eq.A%26B"));
        assertTrue(guard.contains("&updated_at=eq.t%2B1"));
        assertTrue(guard.contains("&birth_time=is.null"));
    }
}
