package com.wys1110.family;

import android.content.ContentResolver;
import android.graphics.*;
import android.graphics.pdf.PdfDocument;
import android.net.Uri;
import android.text.*;
import java.io.*;
import java.util.*;
import com.wys1110.family.NativeDiaryData.Entry;

final class NativeDiaryBook {
    static void verify(NativeApi api, NativeDiaryData data, List<Entry> selected) throws Exception {
        data.check(api);
        validate(data.list(api), selected);
    }

    static void validate(List<Entry> rows, List<Entry> selected) throws Exception {
        Map<String,Entry> current = new HashMap<>();
        for (Entry row : rows) current.put(row.key,row);
        if (selected.isEmpty()) throw new IOException();
        for (Entry e : selected) {
            Entry fresh = current.get(e.key);
            if (fresh == null || !fresh.book() || !fresh.original().equals(e.original())) throw new IOException();
        }
    }

    static RectF fit(Bitmap image, float width, float height) {
        float scale = Math.min(width/image.getWidth(),height/image.getHeight());
        float x = (width-scale*image.getWidth())/2, y = (height-scale*image.getHeight())/2;
        return new RectF(x,y,width-x,height-y);
    }

    private static StaticLayout layout(String text, int size, boolean bold) {
        TextPaint paint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        paint.setTextSize(size);
        paint.setColor(bold ? Ui.PURPLE : Ui.INK);
        paint.setFakeBoldText(bold);
        return StaticLayout.Builder.obtain(text,0,text.length(),paint,499).setLineSpacing(4,1.12f).build();
    }

    static void write(ContentResolver resolver, Uri uri, NativeApi api, NativeDiaryData data,
                      List<Entry> entries, String heading, boolean photos) throws Exception {
        verify(api,data,entries);
        PdfDocument pdf = new PdfDocument();
        try {
            render(pages(pdf),entries,heading,data.name,photos,
                path -> NativeDiaryData.decode(NativeDiaryData.download(api,path),1600));
            verify(api,data,entries);
            try (OutputStream output = resolver.openOutputStream(uri,"wt")) {
                if (output == null) throw new IOException();
                pdf.writeTo(output);
            }
        } finally { pdf.close(); }
    }

    interface Photo { Bitmap load(String path) throws Exception; }

    interface Pages {
        Canvas start(int index);
        void finish();
    }

    static Pages pages(PdfDocument pdf) {
        return new Pages() {
            PdfDocument.Page page;
            public Canvas start(int index) {
                page = pdf.startPage(new PdfDocument.PageInfo.Builder(595,842,index).create());
                return page.getCanvas();
            }
            public void finish() { pdf.finishPage(page); }
        };
    }

    static int render(Pages pages,List<Entry> entries,String heading,String name,boolean photos,
                      Photo source) throws Exception {
        int index = 0;
        for (Entry entry : entries) {
            String title = NativeDiaryRules.redact(entry.title,name);
            String note = NativeDiaryRules.redact(entry.note,name);
            int pictures = photos ? entry.photos.size() : 0;
            if (title.isEmpty() && note.isEmpty() && pictures == 0) continue;
            StaticLayout body = layout(note,16,false);
            int line = 0, photo = 0;
            do {
                Bitmap image = photo < pictures
                    ? source.load(entry.photos.get(photo++)) : null;
                Canvas c = pages.start(++index);
                try {
                    c.drawColor(Color.WHITE);
                    c.translate(48,48);
                    StaticLayout header = layout((index == 1 ? heading+" · "+title : title).replaceAll("\\s+"," "),20,true);
                    header.draw(c);
                    int top = header.getHeight()+16;
                    c.translate(0,top);
                    if (image != null) {
                        int height = Math.min(380,650-top);
                        c.drawBitmap(image,null,fit(image,499,height),new Paint(Paint.FILTER_BITMAP_FLAG));
                        c.translate(0,height+20);
                        top += height+20;
                    }
                    int start = body.getLineTop(line);
                    int previous = line;
                    while (line < body.getLineCount() && body.getLineBottom(line)-start <= 746-top) line++;
                    if (previous == line && line < body.getLineCount()) throw new IOException();
                    c.clipRect(0,0,499,body.getLineTop(line)-start);
                    c.translate(0,-start);
                    body.draw(c);
                } finally {
                    pages.finish();
                    if (image != null) image.recycle();
                }
            } while (photo < pictures || line < body.getLineCount());
        }
        if (index == 0) throw new IOException();
        return index;
    }
}
