package com.wys1110.family;

import android.graphics.*;
import android.net.Uri;
import java.io.*;
import java.util.*;
import org.json.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.*;
import static org.junit.Assert.*;
import static java.util.Collections.singletonList;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=34)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class NativeDiaryExportTest {
    private static String id() { return UUID.randomUUID().toString(); }
    private JSONObject session, row;
    private NativeDiaryData data;
    private NativeDiaryData.Entry item;

    @Before public void setUp() throws Exception {
        session = new JSONObject().put("consent","approved").put("familyId",id()).put("childId",id())
            .put("memberSince","2026-01-01").put("userId",id()).put("childName","별이");
        data = new NativeDiaryData(session);
        String entry = id();
        String photo = data.family+"/"+entry+"/"+id()+".jpg";
        row = new JSONObject().put("household_id",data.family).put("baby_id",data.child)
            .put("id",entry).put("category","첫 순간").put("entry_date","2026-01-10")
            .put("title","별이의 하루").put("note","기록\n".repeat(90)+"끝")
            .put("photo_paths",new JSONArray().put(photo));
        item = data.new Entry(row);
    }

    @Test public void recheckOnReturnAndBeforeExport() throws Exception {
        assertTrue(data.matches(new JSONObject(session.toString())));
        for (String field : new String[]{"userId","familyId","childId","memberSince","consent"})
            assertFalse(data.matches(new JSONObject(session.toString()).put(field,id())));
        assertFalse(data.matches(null));
        Uri chosen = Uri.parse("content://synthetic/example");
        assertTrue(data.accepts(chosen,session));
        assertFalse(data.accepts(null,session));
        assertFalse(data.accepts(Uri.parse("file:///private/example"),session));
        assertFalse(data.accepts(chosen,new JSONObject(session.toString()).put("childId",id())));
        assertFalse(data.accepts(chosen,new JSONObject(session.toString()).put("memberSince","2027-01-01")));
        NativeDiaryBook.validate(singletonList(item),singletonList(item));
        for (String field : new String[]{"title","note","temperature_c","photo_paths","category"}) {
            NativeDiaryData.Entry edited = data.new Entry(new JSONObject(row.toString()).put(field,
                field.equals("photo_paths") ? new JSONArray() : "changed"));
            assertThrows(IOException.class,() -> NativeDiaryBook.validate(singletonList(edited),singletonList(item)));
        }
        assertThrows(IOException.class,() -> NativeDiaryBook.validate(Collections.emptyList(),singletonList(item)));
    }

    @Test public void actualPhotoConversionAndBookPagination() throws Exception {
        Bitmap source = Bitmap.createBitmap(64,32,Bitmap.Config.ARGB_8888);
        source.eraseColor(Color.BLUE);
        RectF rect = NativeDiaryBook.fit(source,200,200);
        assertEquals(new RectF(0,50,200,150),rect);
        ByteArrayOutputStream png = new ByteArrayOutputStream();
        source.compress(Bitmap.CompressFormat.PNG,100,png);
        byte[] jpeg = NativeDiaryData.jpeg(new ByteArrayInputStream(png.toByteArray()));
        assertEquals(255,jpeg[0]&255);
        assertEquals(216,jpeg[1]&255);
        assertThrows(IOException.class,() -> NativeDiaryData.jpeg(new ByteArrayInputStream(new byte[]{1,2})));
        List<Bitmap> pages = new ArrayList<>();
        NativeDiaryBook.Pages target = new NativeDiaryBook.Pages() {
            public Canvas start(int index) {
                assertEquals(index,pages.size()+1);
                Bitmap page = Bitmap.createBitmap(595,842,Bitmap.Config.ARGB_8888);
                pages.add(page);
                return new Canvas(page);
            }
            public void finish() {}
        };
        int count = NativeDiaryBook.render(target,singletonList(item),"아기",data.name,true,
            path -> NativeDiaryData.decode(jpeg,256));
        assertTrue(count >= 3);
        assertEquals(count,pages.size());
        assertTrue(Color.blue(pages.get(0).getPixel(300,270)) > 200);
        assertTrue(Color.red(pages.get(0).getPixel(300,270)) < 50);
        assertEquals("별이의 하루",item.title);
        pages.clear();
        NativeDiaryBook.render(target,singletonList(item),"아기",data.name,false,
            path -> { throw new AssertionError("Excluded photo accessed"); });
        assertEquals("끝",item.note.substring(item.note.length()-1));
    }

    @Test public void birthBelongsToSelectedChildAndHousehold() throws Exception {
        JSONObject selected = new JSONObject().put("id",data.child).put("household_id",data.family)
            .put("birth_date","2026-01-01");
        session.put("children",new JSONArray().put(new JSONObject(selected.toString()).put("id",id())
            .put("birth_date","2024-10-10")).put(selected));
        assertEquals("2026-01-01",NativeDiary.birth(session));
        assertEquals("",NativeDiary.birth(new JSONObject(session.toString()).put("familyId",id())));
    }

    private JSONObject candidate() throws Exception {
        String entry = id();
        return new JSONObject(row.toString()).put("id",entry).put("photo_paths",new JSONArray()
            .put(data.family+"/"+entry+"/"+id()+".jpg"));
    }

    @Test public void recommendTwoPerMonthWithFirstMomentAndDistinctDayPreference() throws Exception {
        NativeDiaryData.Entry first = data.new Entry(candidate().put("entry_time","08:00"));
        NativeDiaryData.Entry same = data.new Entry(candidate().put("entry_time","09:00"));
        NativeDiaryData.Entry later = data.new Entry(candidate().put("entry_date","2026-01-21"));
        NativeDiaryData.Entry play = data.new Entry(candidate().put("category","놀이"));
        NativeDiaryData.Entry next = data.new Entry(candidate().put("entry_date","2026-02-01")
            .put("photo_paths",new JSONArray()));
        NativeDiaryData.Entry health = data.new Entry(candidate().put("entry_date","2026-02-02")
            .put("temperature_c",36.5));
        List<NativeDiaryData.Entry> entries = Arrays.asList(first,same,later,play,next,health);
        Set<NativeDiaryData.Entry> expected = new HashSet<>(Arrays.asList(first,later,next));
        assertEquals(expected,NativeDiary.recommended(entries));
        Collections.reverse(entries);
        assertEquals(expected,NativeDiary.recommended(entries));
    }

    @Test public void movieColorPlanes() {
        byte[][] planes = NativeDiaryFilm.yuv420(new int[]{Color.BLACK,Color.WHITE,Color.RED,Color.GREEN},2,2);
        assertArrayEquals(new byte[]{16,(byte)235,82,(byte)144},planes[0]);
        assertArrayEquals(new byte[]{(byte)128},planes[1]);
        assertArrayEquals(new byte[]{(byte)128},planes[2]);
    }
}
