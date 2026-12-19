package com.wys1110.family;

import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.text.SimpleDateFormat;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;
import org.json.*;

final class NativeCareData {
    static final String GROWTH = "/rest/v1/growth_entries?";
    static final String[] METRICS = {"height_cm", "weight_kg", "head_cm"};
    static final String[] LABELS = {"키", "몸무게", "머리둘레"};
    static final String[] UNITS = {"cm", "kg", "cm"};
    // A delayed snapshot must not replace a newer widget publication for this process.
    private static final AtomicLong publications=new AtomicLong();
    private long publication;
    final MainActivity a;
    final String user, home, baby, name, scope, memberSince;
    final NativeApi api;
    String birth = "";
    final List<Item> items = new ArrayList<>();
    JSONObject active;
    long started;
    Bitmap cover;

    NativeCareData(MainActivity a) {
        this.a = a;
        JSONObject s = a.session;
        api = a.api;
        memberSince = s.optString("memberSince");
        user = s.optString("userId");
        home = s.optString("familyId");
        baby = s.optString("childId");
        name = s.optString("childName");
        scope = "household_id=eq." + home + "&baby_id=eq." + baby;
        JSONArray kids = s.optJSONArray("children");
        for (int i = 0; kids != null && i < kids.length(); i++) {
            JSONObject k = kids.optJSONObject(i);
            if (k != null && baby.equals(k.optString("id"))) birth = value(k,"birth_date");
        }
    }

    boolean current() {
        return !baby.isEmpty() && api.current(user,home,baby);
    }

    static String value(JSONObject row, String key) {
        return row == null || row.isNull(key) ? "" : row.optString(key);
    }

    static String fmt(long time, String pattern) {
        return new SimpleDateFormat(pattern,Locale.US).format(new Date(time));
    }

    static long midnight(long time, int shift) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(time);
        c.set(Calendar.HOUR_OF_DAY,0);
        c.set(Calendar.MINUTE,0);
        c.set(Calendar.SECOND,0);
        c.set(Calendar.MILLISECOND,0);
        c.add(Calendar.DATE,shift);
        return c.getTimeInMillis();
    }

    static int overlap(long start, long end, long from, long until) {
        return (int)Math.max(0,(Math.min(end,until)-Math.max(start,from))/60000);
    }

    static String kind(String category, String type, String title, String note) {
        return switch (category) {
            case "수유·이유식" -> type.equals("유축모유") || title.contains("유축") ? "유축모유"
                    : type.equals("모유") || title.contains("모유") ? "직수"
                    : type.equals("이유식") || title.contains("이유식") ? "이유식" : "분유";
            case "성장" -> "측정";
            case "건강·병원" -> note.startsWith("약 이름:") || title.startsWith("약 복용") ? "약" : category;
            default -> category;
        };
    }

    static final class Item {
        final JSONObject row;
        final long at, end;
        final String kind;
        Item(JSONObject row, SimpleDateFormat parser) throws Exception {
            this.row = row;
            String time = value(row,"entry_time");
            at = parser.parse(row.getString("entry_date")+" "+(time.isEmpty() ? "00:00" : time)).getTime();
            kind = kind(row.getString("category"),value(row,"feeding_type"),value(row,"title"),value(row,"note"));
            int duration = switch (kind) {
                case "수면" -> row.optInt("sleep_minutes");
                case "직수" -> row.optInt("feeding_minutes");
                default -> 0;
            };
            end = at + 60000L * duration;
        }
        String detail() {
            return switch (kind) {
                case "분유","유축모유" -> kind+"  "+row.optInt("feeding_ml")+"mL";
                case "이유식" -> value(row,"title")+"  "+row.optInt("feeding_ml")+"cc";
                case "수면" -> "수면  "+fmt(end,"HH:mm")+"까지";
                case "직수" -> "직수  "+value(row,"feeding_side")+" "+row.optInt("feeding_minutes")+"분";
                case "기저귀" -> "기저귀  "+value(row,"diaper_kind");
                case "약" -> value(row,"note").startsWith("약 이름:") ? value(row,"note") : value(row,"title");
                case "측정" -> {
                    StringBuilder b = new StringBuilder("측정");
                    for (int i=0; i<3; i++) if (!row.isNull(METRICS[i]))
                        b.append("  ").append(value(row,METRICS[i])).append(UNITS[i]);
                    yield b.toString();
                }
                default -> value(row,"title");
            };
        }
    }

    private void check(JSONObject row) throws Exception {
        if (!current() || !home.equals(row.getString("household_id")) || !baby.equals(row.getString("baby_id")))
            throw new IllegalStateException();
    }

    NativeCareData load(String action) throws Exception {
        if (!current()) throw new IllegalStateException();
        boolean full=action.isEmpty();
        if (full) publication=publications.incrementAndGet();
        String owner = CareWidgetPlugin.hash(user+":"+home+":"+baby+":"+memberSince);
        SharedPreferences prefs = CareWidgetPlugin.store(a);
        if (full && owner.equals(prefs.getString("owner",""))) {
            if (prefs.contains("outbox:"+owner)) {
                JSONObject fresh=api.widgetAuth();
                synchronized (CareActions.class) {
                    if (!current() || !owner.equals(prefs.getString("owner","")) || !user.equals(fresh.getString("user"))
                            || !home.equals(fresh.getString("home")) || !baby.equals(fresh.getString("baby")))
                        throw new IllegalStateException();
                    String key=prefs.getString("scope","");
                    if (!key.isEmpty() && !CareActions.isSaving(key)) {
                        JSONObject existing=CareVault.open("session:"+key,prefs.getString("credentials",""));
                        fresh.put("session",existing.getString("session"));
                        prefs.edit().putString("credentials",CareVault.seal("session:"+key,fresh)).commit();
                    }
                }
            }
            CareActions.sync(a,prefs.getString("scope",""));
        }
        SimpleDateFormat parser = new SimpleDateFormat("yyyy-MM-dd HH:mm",Locale.US);
        parser.setLenient(false);
        Set<String> seen=new HashSet<>();
        for (int offset=0; !action.equals("sleep"); offset+=500) {
            JSONArray rows = (JSONArray)api.request("GET",GROWTH+scope+
                "&order=entry_date.desc,entry_time.desc,id.asc&limit=500&offset="+offset,null);
            for (int i=0;i<rows.length();i++) {
                JSONObject row = rows.getJSONObject(i);
                check(row);
                if (seen.add(row.getString("id"))) items.add(new Item(row,parser));
            }
            if (rows.length()<500 || !full) break;
        }
        items.sort((l,r)->Long.compare(r.at,l.at));
        if (action.equals("feed")) return this;
        JSONArray live = (JSONArray)api.request("GET","/rest/v1/family_sleep_sessions?"+scope+
            "&ended_at=is.null&cancelled_at=is.null",null);
        if (live.length()>1) throw new IllegalStateException();
        if (live.length()==1) {
            active=live.getJSONObject(0);
            check(active);
            String stamp=active.getString("started_at").replaceFirst("\\.\\d+","").replace("Z","+00:00");
            started=new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX",Locale.US).parse(stamp).getTime();
        }
        if (full) {
            try { cover = photo(); } catch (NativeApi.AccessLost denied) { throw denied; } catch (Exception ignored) { /* Optional photo */ }
            try { publish(owner,prefs); } catch (NativeApi.AccessLost denied) { throw denied; } catch (Exception ignored) { /* Keep records available without widget access. */ }
        }
        return this;
    }

    private Bitmap photo() throws Exception {
        JSONArray rows=(JSONArray)api.request("GET","/rest/v1/household_wallpapers?household_id=eq."+home+
            "&surface=eq.growth",null);
        if (rows.length()!=1) return null;
        String path=rows.getJSONObject(0).getString("photo_path");
        String prefix=home+"/wallpapers/growth/";
        if (!path.startsWith(prefix) || path.contains("..") || !path.substring(prefix.length()).matches("[A-Za-z0-9_-][A-Za-z0-9_.-]*")) return null;
        byte[] bytes=api.download("/storage/v1/object/authenticated/growth-photos/"+path);
        BitmapFactory.Options o=new BitmapFactory.Options();
        o.inJustDecodeBounds=true;
        BitmapFactory.decodeByteArray(bytes,0,bytes.length,o);
        o.inJustDecodeBounds=false;
        o.inSampleSize=1;
        while (Math.max(o.outWidth,o.outHeight)/o.inSampleSize > 1536) o.inSampleSize*=2;
        return BitmapFactory.decodeByteArray(bytes,0,bytes.length,o);
    }

    int age() {
        if (birth.isEmpty()) return -1;
        try {
            SimpleDateFormat p=new SimpleDateFormat("yyyy-MM-dd",Locale.US);
            p.setTimeZone(TimeZone.getTimeZone("UTC"));
            return (int)((p.parse(CareActions.today()).getTime()-p.parse(birth).getTime())/86400000);
        } catch (Exception ignored) { return -1; }
    }

    int previous() {
        int amount=0;
        long latest=0;
        for (Item i:items) {
            if (i.at<latest) break;
            if (!i.kind.equals("분유") || i.at>System.currentTimeMillis() || i.row.isNull("entry_time")) continue;
            int next=i.row.optInt("feeding_ml");
            if (latest==i.at && amount!=next) return 0;
            latest=i.at;
            amount=next;
        }
        return amount;
    }

    static final class Totals {
        int formula, pumped, breast, sleep, diaper, solid, meals;
        String display() {
            return "분유 "+formula+"mL   직수 "+breast+"분   유축 "+pumped+"mL\n이유식 "+meals+"회 "+solid+"cc   기저귀 "+diaper+"회   수면 "+sleep/60+"시간 "+sleep%60+"분";
        }
    }

    Totals totals(long from,long until) {
        Totals t=new Totals();
        List<long[]> intervals=new ArrayList<>();
        long now=System.currentTimeMillis();
        if (active!=null) intervals.add(new long[]{started,now});
        for (Item i:items) {
            if (i.at>=until || i.at>now) continue;
            if (i.kind.equals("직수")) t.breast+=overlap(i.at,i.end,from,until);
            if (i.kind.equals("수면") && i.end>from) {
                if (i.row.isNull("entry_time")) t.sleep+=i.row.optInt("sleep_minutes");
                else intervals.add(new long[]{i.at,Math.min(i.end,now)});
            }
            if (i.at<from) continue;
            int ml=i.row.optInt("feeding_ml");
            switch(i.kind) {
                case "분유" -> t.formula+=ml;
                case "유축모유" -> t.pumped+=ml;
                case "이유식" -> { t.solid+=ml; t.meals++; }
                case "기저귀" -> t.diaper++;
            }
        }
        t.sleep+=sleepMinutes(intervals,from,until);
        return t;
    }

    static int sleepMinutes(List<long[]> intervals,long from,long until) {
        intervals.sort((l,r)->Long.compare(l[0],r[0]));
        long duration=0,covered=from;
        for (long[] i:intervals) {
            duration+=Math.max(0,Math.min(i[1],until)-Math.max(i[0],covered));
            covered=Math.max(covered,i[1]);
        }
        return (int)(duration/60000);
    }

    private void publish(String owner, SharedPreferences prefs) throws Exception {
        JSONObject auth=api.widgetAuth();
        if (!user.equals(auth.getString("user")) || !home.equals(auth.getString("home")) || !baby.equals(auth.getString("baby"))) return;
        String id=value(active,"id");
        auth.put("session",id);
        long now=System.currentTimeMillis();
        Totals t=totals(midnight(now,0),midnight(now,1));
        JSONObject s=new JSONObject().put("summaryDay",CareActions.today()).put("babyAgeDays",age()).put("babyName",name)
            .put("formulaTodayMl",t.formula).put("breastTodayMinutes",t.breast).put("pumpedTodayMl",t.pumped);
        for (Item i:items) {
            if (i.at>now || i.row.isNull("entry_time")) continue;
            if (i.kind.equals("분유") && !s.has("lastFormulaAt")) s.put("lastFormulaAt",i.at);
            String key=switch (i.kind) {
                case "분유","직수","유축모유","이유식" -> "lastMealAt";
                case "수면" -> "lastSleepAt";
                case "기저귀" -> "lastDiaperAt";
                default -> "";
            };
            if (!key.isEmpty() && !s.has(key)) s.put(key,i.at);
        }
        if (cover!=null) {
            int w=cover.getWidth(), h=cover.getHeight(), d=Math.min(w,h);
            Bitmap square=Bitmap.createBitmap(cover,(w-d)/2,(h-d)/2,d,d);
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            Bitmap.createScaledBitmap(square,96,96,true).compress(Bitmap.CompressFormat.JPEG,85,out);
            s.put("babyPhoto",Base64.encodeToString(out.toByteArray(),Base64.NO_WRAP));
        }
        synchronized(CareActions.class) {
            if (!current() || publication!=publications.get()) return;
            boolean same=owner.equals(prefs.getString("owner",""));
            String key=same ? prefs.getString("scope",null) : null;
            if (key==null) key=CareActions.uuid();
            if (CareActions.isSaving(key) || (same && prefs.getBoolean("changed",false))) return;
            String ticket=same && started==prefs.getLong("sleepStartedAt",0) ? prefs.getString("ticket","") : "";
            int ml=previous();
            CareActions.publish(prefs,owner,CareWidgetPlugin.hash(user),key,auth,ml>0 ? ml : 120,
                ticket.isEmpty() ? CareActions.uuid() : ticket,started,s);
        }
        CareWidget.refresh(a);
    }

    String conditional(JSONObject old) throws Exception {
        check(old);
        StringBuilder q=new StringBuilder(GROWTH+scope+"&id=eq."+old.getString("id"));
        for (String key : new String[]{"entry_date","entry_time","title","category","updated_at","note","created_by",
                "feeding_type","feeding_side","feeding_ml","feeding_minutes","diaper_kind","sleep_minutes",
                "height_cm","head_cm","weight_kg","temperature_c"}) {
            q.append('&').append(key).append('=').append(old.isNull(key) ? "is.null" : "eq."+Uri.encode(old.getString(key)));
        }
        return q.toString();
    }

    static final class MedicineConflict extends Exception {
        MedicineConflict(String msg) { super(msg); }
    }

    private Map<String,JSONObject> medicineRows(List<String> ids) throws Exception {
        String query=GROWTH+scope+"&id=in.("+android.text.TextUtils.join(",",ids)+")";
        JSONArray found=(JSONArray)api.request("GET",query,null);
        Map<String,JSONObject> result=new HashMap<>();
        for (int i=0;i<found.length();i++) {
            JSONObject row=found.getJSONObject(i);
            check(row);
            result.put(row.getString("id"),row);
        }
        return result;
    }

    static boolean medicineMatches(JSONObject now,JSONObject expected) throws Exception {
        if (now==null || !"건강·병원".equals(now.optString("category"))) return false;
        if (expected.isNull("entry_time")!=now.isNull("entry_time")) return false;
        for (Iterator<String> it=expected.keys();it.hasNext();) {
            String key=it.next();
            if (key.equals("entry_time") && !expected.isNull(key) && now.optString(key).startsWith(expected.getString(key))) continue;
            if (!now.has(key) || !expected.get(key).equals(now.get(key))) return false;
        }
        return true;
    }

    static List<JSONObject> pendingMedicines(Map<String,JSONObject> before,Map<String,JSONObject> latest,JSONArray payload) throws Exception {
        List<JSONObject> pending=new ArrayList<>();
        for (int i=0;i<payload.length();i++) {
            JSONObject target=payload.getJSONObject(i);
            String id=target.getString("id");
            JSONObject now=latest.get(id),old=before.get(id);
            if (medicineMatches(now,target)) continue;
            if (old==null ? now!=null : now==null || !sameOriginal(now,old))
                throw new MedicineConflict("다른 가족이 약 기록을 바꿨어요. 최신 기록을 확인해 주세요.");
            pending.add(target);
        }
        return pending;
    }

    private static boolean sameOriginal(JSONObject now,JSONObject old) {
        for (String key:new String[]{"id","entry_date","entry_time","category","title","note","updated_at","created_by"})
            if (!Objects.equals(old.opt(key),now.opt(key))) return false;
        return true;
    }

    private void checkDestination(JSONArray payload) throws Exception {
        JSONObject first=payload.getJSONObject(0);
        if (first.isNull("entry_time")) return;
        String minute=first.getString("entry_time").substring(0,5);
        String query=GROWTH+scope+"&entry_date=eq."+Uri.encode(first.getString("entry_date"))+
            "&entry_time=gte."+minute+":00&entry_time=lte."+minute+":59.999999&category=eq."+Uri.encode("건강·병원");
        JSONArray others=(JSONArray)api.request("GET",query,null);
        for (int i=0;i<others.length();i++) {
            JSONObject row=others.getJSONObject(i);
            check(row);
            if (!kind(value(row,"category"),"",value(row,"title"),value(row,"note")).equals("약")) continue;
            String name=NativeCareEditor.medicineKey(NativeCareEditor.medicineName(row));
            for (int j=0;j<payload.length();j++) {
                JSONObject target=payload.getJSONObject(j);
                if (target.getString("id").equals(row.getString("id"))) continue;
                if (name.equals(NativeCareEditor.medicineKey(NativeCareEditor.medicineName(target))))
                    throw new MedicineConflict("같은 시각에 같은 약 기록이 있어요. 약 이름과 시간을 확인해 주세요.");
            }
        }
    }

    void saveMedicines(Map<String,JSONObject> originals,JSONArray rows) throws Exception {
        if (!current()) throw new IllegalStateException();
        List<String> ids=new ArrayList<>();
        for (int i=0;i<rows.length();i++) {
            String id=rows.getJSONObject(i).getString("id");
            if (originals.containsKey(id)) check(originals.get(id));
            ids.add(id);
        }
        List<JSONObject> pending=pendingMedicines(originals,medicineRows(ids),rows);
        if (pending.isEmpty()) return;
        checkDestination(rows);
        // No batch PATCH endpoint. Check every target first, then CAS each edit before one batch insert.
        try {
            JSONArray additions=new JSONArray();
            for (JSONObject target:pending) {
                JSONObject prior=originals.get(target.getString("id"));
                if (prior==null) additions.put(target);
                else save(prior,new JSONArray().put(target),false);
            }
            if (additions.length()>0) save(null,additions,false);
        } catch (NativeApi.AccessLost denied) { throw denied; }
        catch (Exception lost) { /* Count confirmed rows, including writes whose acknowledgement was lost. */ }
        Map<String,JSONObject> latest=medicineRows(ids);
        int confirmed=0;
        for (int i=0;i<rows.length();i++) if (medicineMatches(latest.get(ids.get(i)),rows.getJSONObject(i))) confirmed++;
        if (confirmed!=rows.length()) throw new MedicineConflict("약 "+rows.length()+"개 중 "+confirmed+
            "개만 확인했어요. 같은 내용으로 다시 시도하거나 최신 기록을 확인해 주세요.");
    }

    void save(JSONObject old, JSONArray rows, boolean delete) throws Exception {
        if (!current()) throw new IllegalStateException();
        if (delete) {
            JSONArray deleted=(JSONArray)api.request("DELETE",conditional(old)+"&photo_paths=eq.%7B%7D",null);
            if (deleted.length()!=1 || !old.getString("id").equals(deleted.getJSONObject(0).getString("id"))) throw new IllegalStateException();
            return;
        }
        List<String> ids=new ArrayList<>();
        for (int i=0;i<rows.length();i++) ids.add(rows.getJSONObject(i).getString("id"));
        try {
            if (old==null) api.request("POST","/rest/v1/growth_entries",rows);
            else api.request("PATCH",conditional(old),rows.getJSONObject(0));
        } catch (NativeApi.AccessLost denied) { throw denied; }
        catch (Exception lost) {
            if (!current()) throw lost;
            // Read the same IDs after a dropped acknowledgement. Never replay with new IDs.
        }
        JSONArray found=(JSONArray)api.request("GET",GROWTH+scope+"&id=in.("+android.text.TextUtils.join(",",ids)+")",null);
        if (found.length()!=rows.length()) throw new IllegalStateException();
        for (int j=0;j<found.length();j++) {
            JSONObject actual=found.getJSONObject(j);
            check(actual);
            int index=ids.indexOf(actual.getString("id"));
            if (index<0) throw new IllegalStateException();
            JSONObject expected=rows.getJSONObject(index);
            for (Iterator<String> it=expected.keys();it.hasNext();) {
                String key=it.next();
                Object v=expected.get(key);
                if (key.equals("entry_time") && actual.getString(key).startsWith(v.toString())) continue;
                if (v instanceof Number && actual.optDouble(key)==expected.optDouble(key)) continue;
                if (!v.equals(actual.get(key))) throw new IllegalStateException();
            }
        }
    }
}
