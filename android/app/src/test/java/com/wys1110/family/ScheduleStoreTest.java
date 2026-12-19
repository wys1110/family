package com.wys1110.family;

import android.net.Uri;
import java.io.IOException;
import java.util.*;
import org.json.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import static com.wys1110.family.ScheduleStore.*;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=34)
public class ScheduleStoreTest {
    static String id() { return UUID.randomUUID().toString(); }

    // Apply the actual PostgREST comparison filters. Every read returns a detached snapshot.
    static final class Server implements ScheduleStore.Transport {
        final String family=id(), user=id(), event=id(), task=id();
        final Map<String,JSONObject> events=new LinkedHashMap<>(), tasks=new LinkedHashMap<>();
        final List<String> creates=new ArrayList<>();
        int patches, deletes;
        boolean loseReply, failBefore, rejectChild;
        JSONObject session() throws JSONException {
            return new JSONObject().put("familyId",family).put("userId",user);
        }
        Server() throws JSONException {
            String date=key(Calendar.getInstance());
            events.put(event,record(event,"일정 원본").put("event_date",date).put("event_end_date",date)
                .put("event_time",JSONObject.NULL).put("member","가족"));
            tasks.put(task,record(task,"할 일 원본").put("due_date",date).put("completed",false)
                .put("visibility","family").put("assignee","가족").put("recurrence","none"));
        }
        private JSONObject record(String id,String title) throws JSONException {
            return new JSONObject().put("id",id).put("title",title).put("household_id",family)
                .put("created_by",user).put("updated_at","2026-01-01T12:00:00.000001+09:00").put("note",JSONObject.NULL);
        }
        private boolean matches(Uri uri,JSONObject row) {
            for (String key:uri.getQueryParameterNames()) {
                if (key.equals("offset") || key.equals("limit") || key.equals("order")) continue;
                String expected=row.isNull(key)?"is.null":"eq."+row.optString(key);
                if (!expected.equals(uri.getQueryParameter(key))) return false;
            }
            return true;
        }
        @Override public JSONArray request(String method,String path,Object body) throws Exception {
            Uri uri=Uri.parse("https://synthetic.invalid"+path);
            String table=uri.getLastPathSegment();
            assertTrue(EVENTS.equals(table) || TODOS.equals(table));
            Map<String,JSONObject> rows=EVENTS.equals(table)?events:tasks;
            JSONArray response=new JSONArray();
            JSONObject content=(JSONObject)body;
            if ("POST".equals(method)) {
                String key=content.getString("id");
                creates.add(key);
                assertEquals(family,content.getString("household_id"));
                assertEquals(user,content.getString("created_by"));
                if (failBefore || rows.containsKey(key) || (rejectChild && content.has("recurrence_parent_id")))
                    throw new IOException();
                JSONObject copy=new JSONObject(content.toString());
                if (!copy.has("updated_at")) copy.put("updated_at",stamp());
                rows.put(key,copy);
                response.put(copy);
            } else {
                for (JSONObject row:new ArrayList<>(rows.values())) {
                    if (!matches(uri,row)) continue;
                    if ("PATCH".equals(method)) {
                        for (Iterator<String> it=content.keys();it.hasNext();) {
                            String key=it.next();
                            row.put(key,content.get(key));
                        }
                        patches++;
                    } else if ("DELETE".equals(method)) {
                        rows.remove(row.getString("id"));
                        deletes++;
                    } else assertEquals("GET",method);
                    response.put(row);
                }
            }
            if (loseReply && !"GET".equals(method)) {
                loseReply=false;
                throw new IOException();
            }
            return new JSONArray(response.toString());
        }
    }

    private Server db;
    private ScheduleStore a,b;
    @Before public void open() throws Exception {
        db=new Server();
        a=new ScheduleStore(db,db.session());
        b=new ScheduleStore(db,db.session());
    }

    @Test public void staleMoveUndoAndDeleteCannotReplaceLegacyEdits() throws Exception {
        JSONObject old=a.list(EVENTS).get(0);
        JSONObject move=new JSONObject().put("event_date","2031-04-02").put("event_end_date","2031-04-03");
        db.events.get(db.event).put("event_end_date","2030-01-02");
        assertThrows(IOException.class,()->a.write(EVENTS,db.event,old,move));
        JSONObject first=a.write(EVENTS,db.event,a.list(EVENTS).get(0),move);
        b.write(EVENTS,db.event,b.list(EVENTS).get(0),new JSONObject().put("event_end_date","2031-04-06"));
        assertThrows(IOException.class,()->a.write(EVENTS,db.event,first,new JSONObject().put("event_date","2031-04-01")));
        JSONObject deletion=a.list(EVENTS).get(0);
        db.events.get(db.event).put("note","다른 기기 + & #");
        assertThrows(IOException.class,()->a.write(EVENTS,db.event,deletion,null));
        assertEquals(0,db.deletes);
        assertEquals(2,db.patches);
        assertEquals("2031-04-06",a.list(EVENTS).get(0).getString("event_end_date"));
        a.write(EVENTS,db.event,a.list(EVENTS).get(0),null);
        assertTrue(b.list(EVENTS).isEmpty());
    }

    @Test public void responseLossAndRetryUseSameIdAndNeverOverwriteSecondEditor() throws Exception {
        for (String table:new String[]{EVENTS,TODOS}) {
            String key=id();
            JSONObject fields=new JSONObject().put("title","새 기록").put("visibility","family");
            db.failBefore=true;
            assertThrows(IOException.class,()->a.write(table,key,null,fields));
            db.failBefore=false;
            db.loseReply=true;
            JSONObject created=a.write(table,key,null,fields);
            assertEquals(key,created.getString("id"));
            JSONObject other=find(b.list(table),key);
            db.loseReply=true;
            b.write(table,key,other,new JSONObject().put("title","변경한 제목"));
            assertThrows(IOException.class,()->a.write(table,key,null,fields));
            List<JSONObject> rows=a.list(table);
            assertEquals(2,rows.size());
            assertEquals("변경한 제목",find(rows,key).getString("title"));
            assertEquals(3,Collections.frequency(db.creates,key));
        }
    }

    @Test public void taskToggleAndDeleteCompareOriginalFieldsEvenWithUnchangedTimestamp() throws Exception {
        List<JSONObject> before=a.list(TODOS);
        JSONObject stale=before.get(0);
        db.tasks.get(db.task).put("note","같은 시각에 다른 기기가 바꾼 메모");
        assertThrows(IOException.class,()->a.toggle(stale,before));
        assertThrows(IOException.class,()->a.write(TODOS,db.task,stale,null));
        assertEquals(0,db.patches);
        assertEquals(0,db.deletes);
        assertFalse(b.list(TODOS).get(0).getBoolean("completed"));
    }

    @Test public void privateRowsAndWrongFamiliesFailClosed() throws Exception {
        db.tasks.get(db.task).put("visibility","private");
        assertEquals(1,a.list(TODOS).size());
        db.tasks.get(db.task).put("created_by",id());
        assertThrows(NativeApi.AccessLost.class,()->a.list(TODOS));
        db.events.get(db.event).put("household_id",id());
        assertThrows(NativeApi.AccessLost.class,()->b.list(EVENTS));
        assertThrows(NativeApi.AccessLost.class,()->b.write(EVENTS,db.event,db.events.get(db.event),null));
        assertEquals(0,db.deletes);
    }

    @Test public void monthlyAnchorAndCompensationForRejectedNextTask() throws Exception {
        db.tasks.get(db.task).put("due_date","2028-01-31").put("recurrence","monthly");
        List<JSONObject> rows=a.list(TODOS);
        db.rejectChild=true;
        assertThrows(IOException.class,()->a.toggle(rows.get(0),rows));
        assertFalse(db.tasks.get(db.task).getBoolean("completed"));
        db.rejectChild=false;
        List<JSONObject> fresh=b.list(TODOS);
        b.toggle(fresh.get(0),fresh);
        assertEquals(2,db.tasks.size());
        List<JSONObject> after=a.list(TODOS);
        JSONObject child=after.get(1);
        assertEquals("2028-02-29",child.getString("due_date"));
        assertEquals("2028-03-31",next(child,after));
        assertEquals(db.task,child.getString("recurrence_parent_id"));
    }

    @Test public void duplicateAcrossPageBoundaryIsNotShownAsACompleteList() throws Exception {
        JSONArray page=new JSONArray();
        for (int i=0;i<500;i++) page.put(new JSONObject().put("id",id()).put("household_id",db.family));
        ScheduleStore paged=new ScheduleStore((m,p,o)->{
            if (p.contains("offset=0")) return page;
            assertTrue(p.contains("offset=500"));
            return new JSONArray().put(page.getJSONObject(499));
        },db.session());
        assertThrows(IOException.class,()->paged.list(EVENTS));
    }
}
