package com.wys1110.family;

import android.graphics.*;
import android.graphics.pdf.*;
import android.media.*;
import android.os.ParcelFileDescriptor;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.*;
import java.util.*;
import org.json.*;
import org.junit.Test;
import static org.junit.Assert.*;

public class NativeDiaryOutputTest {
    private File output(String suffix) throws IOException {
        return File.createTempFile("synthetic-diary-",suffix,
            InstrumentationRegistry.getInstrumentation().getTargetContext().getCacheDir());
    }
    private static String id() { return UUID.randomUUID().toString(); }

    @Test public void longPdfCanBeReopened() throws Exception {
        File result = output(".pdf");
        try {
            NativeDiaryData data = new NativeDiaryData(new JSONObject().put("familyId",id()).put("childId",id()));
            StringBuilder body = new StringBuilder();
            for (int i=0; i<90; i++) body.append("이야기\n");
            NativeDiaryData.Entry entry = data.new Entry(new JSONObject().put("id",id())
                .put("household_id",data.family).put("baby_id",data.child).put("category","첫 순간")
                .put("entry_date","2026-02-01").put("title","한글").put("note",body+"끝"));
            PdfDocument doc = new PdfDocument();
            int pages;
            try (FileOutputStream stream = new FileOutputStream(result)) {
                pages = NativeDiaryBook.render(NativeDiaryBook.pages(doc),Collections.singletonList(entry),
                    "성장책","",false,path -> {throw new AssertionError();});
                doc.writeTo(stream);
            } finally {doc.close();}
            try (PdfRenderer reader = new PdfRenderer(ParcelFileDescriptor.open(result,ParcelFileDescriptor.MODE_READ_ONLY))) {
                assertTrue(pages >= 3);
                assertEquals(pages,reader.getPageCount());
                try (PdfRenderer.Page last = reader.openPage(pages-1)) {
                    assertEquals(595,last.getWidth());
                    assertEquals(842,last.getHeight());
                }
            }
        } finally { assertTrue(result.delete()); }
    }

    @Test public void mp4HasOneThreeSecondSlideAndCancelStopsEncoding() throws Exception {
        File result = output(".mp4");
        Bitmap image = Bitmap.createBitmap(96,160,Bitmap.Config.ARGB_8888);
        image.eraseColor(Color.GREEN);
        try {
            int width,height;
            try (NativeDiaryFilm.Encoder codec = new NativeDiaryFilm.Encoder(result,() -> false)) {
                width=codec.W; height=codec.H;
                assertTrue((width==1080 && height==1920) || (width==720 && height==1280) || (width==544 && height==960));
                codec.slide(image,"하루","첫 순간");
                codec.end();
            }
            MediaExtractor reader = new MediaExtractor();
            try {
                reader.setDataSource(result.getPath());
                assertEquals(1,reader.getTrackCount());
                MediaFormat format = reader.getTrackFormat(0);
                assertEquals("video/avc",format.getString(MediaFormat.KEY_MIME));
                assertEquals(width,format.getInteger(MediaFormat.KEY_WIDTH));
                assertEquals(height,format.getInteger(MediaFormat.KEY_HEIGHT));
                assertEquals(3000000,format.getLong(MediaFormat.KEY_DURATION),110000);
            } finally { reader.release(); }
            try (NativeDiaryFilm.Encoder codec = new NativeDiaryFilm.Encoder(result,() -> true)) {
                try {
                    codec.slide(image,"제목","캡션");
                    fail("cancelled");
                } catch (InterruptedIOException expected) { }
            }
        } finally { image.recycle(); assertTrue(result.delete()); }
    }
}
