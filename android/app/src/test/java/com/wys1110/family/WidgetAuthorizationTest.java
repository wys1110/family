package com.wys1110.family;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

@org.junit.runner.RunWith(org.robolectric.RobolectricTestRunner.class)
@org.robolectric.annotation.Config(sdk=34)
public class WidgetAuthorizationTest {
    private static JSONObject auth() throws Exception {
        return new JSONObject().put("memberSince","original").put("user","user").put("home","family").put("baby","child");
    }

    @Test public void membershipAndChildMustStillMatch() throws Exception {
        JSONObject auth=auth();
        JSONArray rows=new JSONArray().put(new JSONObject().put("created_at","original").put("households",
            new JSONObject().put("babies",new JSONArray().put(new JSONObject().put("id","child")))));
        NativeApi.verifySelection(auth,rows);
        assertThrows(NativeApi.AccessLost.class,()->NativeApi.verifySelection(auth,new JSONArray()));
        assertThrows(NativeApi.AccessLost.class,()->NativeApi.verifySelection(auth().put("memberSince","rejoined"),rows));
        assertThrows(NativeApi.AccessLost.class,()->NativeApi.verifySelection(auth().put("baby","other"),rows));
    }

    @Test public void outboxMustMatchSameMembershipAndOwner() throws Exception {
        JSONObject bottle=CareApi.operation(auth(),"formula",100,new java.util.Date()).put("memberSince","original");
        JSONObject sleep=CareApi.operation(auth().put("session",""),"start",0,new java.util.Date()).put("memberSince","original");
        for (JSONObject item:new JSONObject[]{bottle,sleep}) {
            CareActions.verifyOperation(auth(),item);
            assertThrows(NativeApi.AccessLost.class,()->CareActions.verifyOperation(auth().put("memberSince","new"),item));
            assertThrows(NativeApi.AccessLost.class,()->CareActions.verifyOperation(auth().put("home","other"),item));
            assertThrows(NativeApi.AccessLost.class,()->CareActions.verifyOperation(auth().put("baby","other"),item));
            item.remove("memberSince");
            assertThrows(NativeApi.AccessLost.class,()->CareActions.verifyOperation(auth(),item));
        }
    }

    @Test public void upgradeDropsLegacyCredentialsAndRetainsOnlyEncryptedOutbox() {
        Context context=org.robolectric.RuntimeEnvironment.getApplication();
        SharedPreferences widget=context.getSharedPreferences("synthetic-legacy",Context.MODE_PRIVATE);
        widget.edit().clear().putString("credentials","old").putString("babyPhoto","photo")
            .putString("outbox:old-owner","encrypted").putString("scope","legacy").commit();
        CareActions.discardLegacy(widget);
        assertEquals(1,widget.getAll().size());
        assertEquals("encrypted",widget.getString("outbox:old-owner",""));
        widget.edit().putBoolean("nativeVerified",true).putString("scope","native").commit();
        CareActions.discardLegacy(widget);
        assertEquals("native",widget.getString("scope",""));
    }

    @Test public void serverUserMustMatchTheWebIdentity() throws Exception {
        JSONObject account = new JSONObject().put("id","user");
        NativeApi.verifyUser(auth(),account);
        assertThrows(NativeApi.AccessLost.class,()->NativeApi.verifyUser(auth().put("user","other"),account));
        assertThrows(NativeApi.AccessLost.class,()->NativeApi.verifyUser(auth(),new JSONObject()));
    }

    @Test public void firstWidgetAccessAfterNativeUpgradeKeepsOnlyTheBoundOutbox() throws Exception {
        Context app = org.robolectric.RuntimeEnvironment.getApplication();
        SharedPreferences widget = app.getSharedPreferences("care_dial", Context.MODE_PRIVATE);
        SharedPreferences login = app.getSharedPreferences("native_login", Context.MODE_PRIVATE);
        app.getSharedPreferences("widget_migration", Context.MODE_PRIVATE).edit().clear().commit();
        String user = CareActions.uuid(), home = CareActions.uuid(), baby = CareActions.uuid();
        JSONObject profile = auth().put("user",user).put("home",home).put("baby",baby);
        String owner = CareWidgetPlugin.hash(user+":"+home+":"+baby+":original");
        String key = "outbox:"+owner;
        widget.edit().clear().putString("credentials","old").putString("babyPhoto","old-photo")
            .putBoolean("nativeVerified",true).putString("scope","native").putString("owner",owner)
            .putString(key,"encrypted-operation").commit();
        login.edit().putString("native.session.v1","old").putString("widgetBinding",owner).commit();
        CareWidgetPlugin.store(app);
        assertTrue(login.getAll().isEmpty());
        assertEquals(1,widget.getAll().size());
        assertEquals("encrypted-operation",widget.getString("outbox:"+NativeApi.widgetBinding(profile),""));
        assertNotEquals(owner,NativeApi.widgetBinding(profile.put("memberSince","rejoined")));
        profile.remove("memberSince");
        assertThrows(NativeApi.AccessLost.class,()->NativeApi.widgetBinding(profile));
        widget.edit().putBoolean("nativeVerified",true).putString("scope","fresh").commit();
        assertEquals("fresh",CareWidgetPlugin.store(app).getString("scope",""));
    }
}
