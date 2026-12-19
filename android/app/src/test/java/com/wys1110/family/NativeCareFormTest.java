package com.wys1110.family;

import android.app.AlertDialog;
import android.view.*;
import android.widget.*;
import org.json.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowAlertDialog;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=34)
public class NativeCareFormTest {
    private NativeCareData data;
    private AlertDialog dialog;

    @Before public void prepare() throws Exception {
        // Attach only. Avoid the real activity's onCreate, login and update checks.
        MainActivity a=Robolectric.buildActivity(MainActivity.class).get();
        a.setTheme(R.style.AppTheme);
        a.session=new JSONObject().put("childId","test-child").put("familyId","test-home").put("userId","test-user");
        data=new NativeCareData(a);
    }

    @After public void dismiss() {
        if (dialog!=null) dialog.dismiss();
    }

    private NativeCareEditor open(String kind) {
        NativeCareEditor editor=new NativeCareEditor(data,kind,null);
        editor.show();
        dialog=ShadowAlertDialog.getLatestAlertDialog();
        assertTrue(dialog.isShowing());
        return editor;
    }

    private View find(View view,String title) {
        if (view instanceof EditText edit && title.contentEquals(edit.getHint())) return view;
        if (view instanceof Button button && title.contentEquals(button.getText())) return view;
        if (view instanceof ViewGroup group) for (int i=0;i<group.getChildCount();i++) {
            View found=find(group.getChildAt(i),title);
            if (found!=null) return found;
        }
        return null;
    }

    @Test public void medicineBatchUsesDistinctStableIdsAndRejectsRepeatedNames() throws Exception {
        NativeCareEditor editor=open("약");
        View root=dialog.getWindow().getDecorView();
        EditText first=(EditText)find(root,"약 이름");
        first.setText("시험약 A");
        ((EditText)find(root,"먹인 양과 단위 (선택)")).setText("1mL");
        assertTrue(find(root,"약 추가").performClick());
        ViewGroup box=(ViewGroup)first.getParent().getParent();
        EditText second=(EditText)find(box.getChildAt(box.getChildCount()-1),"약 이름");
        second.setText("시험약A");
        assertThrows(IllegalArgumentException.class,editor::rows);
        second.setText("시험약 B");
        JSONArray rows=editor.rows();
        assertEquals(2,rows.length());
        JSONObject left=rows.getJSONObject(0), right=rows.getJSONObject(1);
        assertNotEquals(left.getString("id"),right.getString("id"));
        assertEquals(left.getString("entry_time"),right.getString("entry_time"));
        assertTrue(left.getString("note").endsWith("1mL"));
        assertEquals(rows.toString(),editor.rows().toString());
    }

    private JSONObject medicine(String id,String name,String child) throws Exception {
        return new JSONObject().put("id",id).put("baby_id",child).put("household_id","test-home")
            .put("entry_date","2023-02-01").put("entry_time","08:15:00").put("category","건강·병원")
            .put("title","약 복용 · "+name).put("note","약 이름: "+name+"\n먹인 양: 1mL\n\n원래 메모")
            .put("updated_at","version1");
    }

    @Test public void groupIncludesOnlyMatchingChildAndMinuteAndKeepsOriginalIds() throws Exception {
        java.text.SimpleDateFormat parser=new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm",java.util.Locale.US);
        data.items.add(new NativeCareData.Item(medicine("a","A","test-child"),parser));
        data.items.add(new NativeCareData.Item(medicine("b","B","test-child"),parser));
        data.items.add(new NativeCareData.Item(medicine("c","C","another"),parser));
        data.items.add(new NativeCareData.Item(medicine("d","D","test-child").put("entry_time","08:16:00"),parser));
        NativeCareEditor editor=new NativeCareEditor(data,"약",data.items.get(0));
        editor.show();
        dialog=ShadowAlertDialog.getLatestAlertDialog();
        View root=dialog.getWindow().getDecorView();
        ((EditText)find(root,"먹인 양과 단위 (선택)")).setText("2mL");
        JSONArray rows=editor.rows();
        assertEquals(2,rows.length());
        assertEquals("a",rows.getJSONObject(0).getString("id"));
        assertEquals("b",rows.getJSONObject(1).getString("id"));
        assertTrue(rows.getJSONObject(0).getString("note").endsWith("2mL\n\n원래 메모"));
        assertTrue(rows.getJSONObject(1).getString("note").endsWith("1mL\n\n원래 메모"));
        CheckBox checkbox=(CheckBox)find(root,"A 수정");
        assertTrue(checkbox.isChecked());
        checkbox.performClick();
        assertFalse(checkbox.isChecked());
        assertFalse(find(root,"먹인 양과 단위 (선택)").isEnabled());
        assertEquals(1,editor.rows().length());
        assertEquals("b",editor.rows().getJSONObject(0).getString("id"));
    }

    @Test public void retrySkipsConfirmedEditsAndRejectsASecondCaregiversChanges() throws Exception {
        JSONObject a=medicine("a","A","test-child"), b=medicine("b","B","test-child");
        java.util.Map<String,JSONObject> old=new java.util.HashMap<>();
        old.put("a",a);
        old.put("b",b);
        java.util.Map<String,JSONObject> remote=new java.util.HashMap<>(old);
        JSONObject first=new JSONObject(a.toString()).put("note","new A");
        JSONObject second=new JSONObject(b.toString()).put("note","new B");
        JSONArray payload=new JSONArray().put(first).put(second);
        remote.put("a",first);
        assertEquals(java.util.Collections.singletonList(second),NativeCareData.pendingMedicines(old,remote,payload));
        remote.put("b",new JSONObject(b.toString()).put("note","competing edit"));
        assertThrows(NativeCareData.MedicineConflict.class,()->NativeCareData.pendingMedicines(old,remote,payload));
        remote.remove("b");
        assertThrows(NativeCareData.MedicineConflict.class,()->NativeCareData.pendingMedicines(old,remote,payload));
        remote.put("b",second);
        assertTrue(NativeCareData.pendingMedicines(old,remote,payload).isEmpty());
    }

    @Test public void manualSleepUsesStartTimeAndMinuteDuration() throws Exception {
        NativeCareEditor editor=open("수면");
        JSONObject row=editor.rows().getJSONObject(0);
        assertEquals("수면",row.getString("category"));
        assertEquals(60,row.getInt("sleep_minutes"));
        assertEquals("test-child",row.getString("baby_id"));
        assertEquals("test-home",row.getString("household_id"));
    }
}
