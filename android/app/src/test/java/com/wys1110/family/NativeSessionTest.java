package com.wys1110.family;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

@org.junit.runner.RunWith(org.robolectric.RobolectricTestRunner.class)
@org.robolectric.annotation.Config(sdk=34)
public class NativeSessionTest {
    private static final String A = "00000000-0000-4000-8000-000000000001";
    private static final String B = "00000000-0000-4000-8000-000000000002";
    private static final String USER = "00000000-0000-4000-8000-000000000003";
    private static final String KID = "00000000-0000-4000-8000-000000000004";

    private static JSONObject member(String id, String since) throws Exception {
        return new JSONObject().put("household_id",id).put("role","member").put("created_at",since)
            .put("households",new JSONObject().put("id",id).put("name","Family"));
    }

    @Test public void consentAndMembershipAreScoped() throws Exception {
        JSONObject account = new JSONObject().put("id",USER);
        JSONArray list = new JSONArray().put(member(A,"first")).put(member(B,"second"));
        JSONArray children = new JSONArray().put(new JSONObject().put("id",KID).put("name","Child").put("household_id",A));
        assertEquals("",new NativeSession(account,list,"").family);
        NativeSession a = new NativeSession(new NativeSession(account,list,A),"approved",children,"");
        NativeSession b = new NativeSession(new NativeSession(account,list,B),"pending",children,KID);
        assertEquals(KID,a.child);
        assertEquals("",b.child);
        assertEquals(0,b.info.getJSONArray("children").length());
        assertFalse(a.matches(b));
        assertFalse(a.matches(new NativeSession(new NativeSession(account,new JSONArray().put(member(A,"again")),A),"approved",children,KID)));
        String get = "/rest/v1/growth_entries?select=id";
        assertTrue(a.scoped("GET",get,null).endsWith("household_id=eq."+A+"&baby_id=eq."+KID));
        assertThrows(NativeApi.AccessLost.class,()->b.scoped("GET",get,null));
        assertThrows(NativeApi.AccessLost.class,()->a.scoped("POST",get,new JSONObject().put("household_id",B).put("baby_id",KID)));
        String path = "/storage/v1/object/authenticated/growth-photos/"+A+"/";
        a.storage(path+"test.jpg",false);
        assertThrows(NativeApi.AccessLost.class,()->a.storage(path+"../test.jpg",false));
        assertThrows(NativeApi.AccessLost.class,()->b.storage(path+"test.jpg",false));
    }

    @Test public void noRowsIsOnlySuccessForReads() throws Exception {
        assertThrows(java.io.IOException.class,()->NativeApi.decode("[]".getBytes(),true));
        assertThrows(java.io.IOException.class,()->NativeApi.decode(new byte[0],true));
        assertEquals(0,((JSONArray)NativeApi.decode("[]".getBytes(),false)).length());
        assertEquals(1,((JSONArray)NativeApi.decode("[{}]".getBytes(),true)).length());
    }
}
