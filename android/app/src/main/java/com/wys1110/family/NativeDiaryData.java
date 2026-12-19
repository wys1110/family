package com.wys1110.family;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;
import java.io.*;
import java.util.*;
import org.json.*;

import static com.wys1110.family.NativeDiaryRules.*;

final class NativeDiaryData {
    private static final String TABLE = "/rest/v1/growth_entries";
    final String family, child, user, name, since, query;

    NativeDiaryData(JSONObject session) {
        family = session.optString("familyId");
        child = session.optString("childId");
        user = session.optString("userId");
        since = session.optString("memberSince");
        name = session.optString("childName");
        query = TABLE + "?household_id=eq." + family + "&baby_id=eq." + child;
    }

    boolean matches(JSONObject session) {
        return session != null && "approved".equals(session.optString("consent")) && id(child) && id(family) && id(user) && !since.isEmpty()
            && family.equals(session.optString("familyId")) && child.equals(session.optString("childId"))
            && user.equals(session.optString("userId")) && since.equals(session.optString("memberSince"));
    }

    boolean accepts(Uri uri, JSONObject session) {
        return uri != null && "content".equals(uri.getScheme()) && uri.getAuthority() != null
            && !uri.getAuthority().isEmpty() && matches(session);
    }

    void check(NativeApi api) throws Exception {
        if (!matches(api.restore())) throw new NativeApi.AccessLost();
    }

    static String text(JSONObject row, String key) {
        return row.isNull(key) ? "" : row.optString(key);
    }

    final class Entry {
        final JSONObject row;
        final String key, day, title, note, category;
        final List<String> photos = new ArrayList<>();
        Entry(JSONObject row) throws Exception {
            this.row = row;
            key = row.getString("id");
            if (!id(key) || !family.equals(row.getString("household_id")) || !child.equals(row.getString("baby_id")))
                throw new IOException();
            day = row.getString("entry_date");
            title = text(row,"title");
            note = text(row,"note");
            category = text(row,"category");
            JSONArray paths = row.optJSONArray("photo_paths");
            for (int i = 0; paths != null && i < paths.length(); i++) {
                String path = paths.optString(i);
                if (photo(family, key, path)) photos.add(path);
            }
        }

        boolean book() { return eligible(category, !row.isNull("temperature_c") || !row.isNull("temperature")); }

        String original() throws Exception {
            StringBuilder path = new StringBuilder(query + "&id=eq." + key);
            for (String field : new String[]{"category", "title", "note", "entry_date", "entry_time", "updated_at", "temperature_c", "photo_paths"}) {
                String value = text(row, field);
                if (field.equals("photo_paths") && !row.isNull(field)) {
                    if (row.getJSONArray(field).length() != photos.size()) throw new IOException();
                    value = "{" + android.text.TextUtils.join(",", photos) + "}";
                }
                path.append("&").append(field).append(row.isNull(field) ? "=is.null" : "=eq." + Uri.encode(value));
            }
            return path.toString();
        }
    }

    List<Entry> list(NativeApi api) throws Exception {
        List<Entry> result = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        String last = "";
        while (true) {
            JSONArray rows = (JSONArray) api.request("GET", query +
                "&or=(category.eq." + Uri.encode("첫 순간") + ",photo_paths.neq.%7B%7D)&order=entry_date.desc,entry_time.desc,id.asc&limit=500&offset="
                + Math.max(0, seen.size()-1), null);
            if (!last.isEmpty() && !last.equals(rows.getJSONObject(0).getString("id"))) throw new IOException();
            for (int i = last.isEmpty() ? 0 : 1; i < rows.length(); i++) {
                Entry item = new Entry(rows.getJSONObject(i));
                if (!seen.add(item.key)) throw new IOException();
                last = item.key;
                if (item.category.equals("첫 순간") || !item.photos.isEmpty()) result.add(item);
            }
            if (rows.length() < 500) return result;
        }
    }

    static byte[] download(NativeApi api, String path) throws Exception {
        return api.download("/storage/v1/object/authenticated/growth-photos/" + path);
    }

    static Bitmap decode(byte[] data, int size) throws IOException {
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(data, 0, data.length, options);
        options.inJustDecodeBounds = false;
        options.inSampleSize = 1;
        while (Math.max(options.outWidth, options.outHeight) > size * options.inSampleSize) options.inSampleSize *= 2;
        Bitmap b = BitmapFactory.decodeByteArray(data, 0, data.length, options);
        if (b == null) throw new IOException();
        int orientation = new ExifInterface(new ByteArrayInputStream(data)).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1);
        Matrix m = new Matrix();
        if (orientation == 3 || orientation == 4) m.setRotate(180);
        if (orientation == 5 || orientation == 6) m.setRotate(90);
        if (orientation == 7 || orientation == 8) m.setRotate(270);
        if (orientation == 2 || orientation == 4 || orientation == 5 || orientation == 7) m.postScale(-1,1);
        return Bitmap.createBitmap(b,0,0,b.getWidth(),b.getHeight(),m,true);
    }

    static byte[] jpeg(InputStream input) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[16384];
        int n;
        while ((n = input.read(buffer)) != -1) {
            if (out.size()+n > 16*1024*1024) throw new IOException();
            out.write(buffer,0,n);
        }
        Bitmap bitmap = decode(out.toByteArray(), 2560);
        out.reset();
        if (!bitmap.compress(Bitmap.CompressFormat.JPEG, 90, out) || out.size() > 10485760) throw new IOException();
        bitmap.recycle();
        return out.toByteArray();
    }

    void save(NativeApi api, Entry old, String key, String day, String time, String title, String note,
              Map<String,byte[]> photos, String stamp) throws Exception {
        check(api);
        if (!id(key) || photos.size() > 4 || (old != null && (!key.equals(old.key) || !old.category.equals("첫 순간"))))
            throw new IOException();
        String url = old == null ? TABLE : old.original();
        JSONObject body = new JSONObject().put("entry_date",day).put("title",title)
            .put("note",note.isEmpty() ? JSONObject.NULL : note).put("photo_paths",new JSONArray(photos.keySet()));
        if (old == null) body.put("id",key).put("household_id",family).put("baby_id",child)
            .put("created_by",user).put("category","첫 순간").put("entry_time",time);
        else body.put("updated_at",stamp);
        for (Map.Entry<String,byte[]> photo : photos.entrySet()) {
            String path = photo.getKey();
            if (!photo(family,key,path)) throw new IOException();
            byte[] bytes = photo.getValue();
            if (bytes == null) {
                if (old == null || !old.photos.contains(path)) throw new IOException();
                continue;
            }
            if (!path.startsWith(family+"/"+key+"/") || !path.endsWith(".jpg")) throw new IOException();
            try { api.upload("/storage/v1/object/growth-photos/"+path, bytes, "image/jpeg"); }
            catch (Exception ex) {
                if (!Arrays.equals(bytes,download(api,path))) throw ex;
            }
        }
        try { api.request(old == null ? "POST" : "PATCH", url, body); }
        catch (NativeApi.AccessLost lost) { throw lost; }
        catch (Exception lostReceipt) { /* Confirm the exact write even when the response was lost. */ }
        String receipt = query+"&id=eq."+key+(old == null ? "&created_by=eq."+user : "&updated_at=eq."+Uri.encode(stamp));
        Entry current = new Entry(((JSONArray) api.request("GET",receipt,null)).getJSONObject(0));
        if (!key.equals(current.key) || !day.equals(current.day) || !title.equals(current.title)
            || !note.equals(current.note) || !current.category.equals("첫 순간")
            || !current.photos.equals(new ArrayList<>(photos.keySet()))
            || (old == null && !text(current.row,"entry_time").startsWith(time))) throw new IOException();
    }
}
