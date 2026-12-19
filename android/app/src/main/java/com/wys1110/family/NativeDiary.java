package com.wys1110.family;

import android.app.*;
import android.text.*;
import android.view.*;
import android.widget.*;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts.*;
import java.io.*;
import java.text.SimpleDateFormat;
import java.util.*;
import java.util.function.Consumer;
import java.util.function.Predicate;
import org.json.JSONArray;
import org.json.JSONObject;

import com.wys1110.family.NativeDiaryData.Entry;
import static com.wys1110.family.Ui.*;

final class NativeDiary {
    final MainActivity a;
    final NativeDiaryData data;
    final LinearLayout root;
    final List<Entry> visible = new ArrayList<>();
    List<Entry> all;
    boolean photos;
    String month = "";

    static void show(MainActivity a, LinearLayout root) {
        new NativeDiary(a,root).load();
    }

    private NativeDiary(MainActivity a, LinearLayout root) {
        this.a = a;
        this.root = root;
        data = new NativeDiaryData(a.session);
    }

    private Button action(LinearLayout parent, String title, boolean primary, Runnable run) {
        Button b = button(a,title,primary);
        b.setOnClickListener(v -> { if (data.matches(a.session)) run.run(); });
        if (parent.getOrientation() == LinearLayout.HORIZONTAL)
            part(parent,b);
        else parent.addView(b);
        return b;
    }

    private AlertDialog dialog(LinearLayout body, String title) {
        ScrollView scroll = new ScrollView(a);
        scroll.addView(body);
        AlertDialog dialog = a.track(new AlertDialog.Builder(a).setTitle(title).setView(scroll)
            .setNegativeButton("닫기",null).create());
        dialog.show();
        return dialog;
    }

    private void toast(String message) { Toast.makeText(a,message,Toast.LENGTH_LONG).show(); }

    private void load() {
        if (!data.matches(a.session)) {
            root.addView(text(a,"아이를 먼저 선택해 주세요.",16,MUTED,false));
            return;
        }
        root.addView(text(a,"일기를 불러오고 있어요.",15,MUTED,false));
        a.runJob(() -> data.list(a.api), rows -> {
            if (!data.matches(a.session)) return;
            all = rows;
            render();
        }, e -> {
            root.removeAllViews();
            action(root,"일기 다시 불러오기",false,a::refresh);
        });
    }

    private void render() {
        root.removeAllViews();
        LinearLayout header = row(a);
        root.addView(header);
        header.addView(text(a,data.name+"의 하루",19,INK,true),new LinearLayout.LayoutParams(0,-2,1));
        action(header,"＋ 일기 쓰기",true,() -> edit(null));
        Set<String> months = new LinkedHashSet<>();
        months.add("전체 기간");
        visible.clear();
        for (Entry item : all) {
            months.add(item.day.substring(0,7));
            if (item.day.startsWith(month)) visible.add(item);
        }
        if (all.isEmpty()) {
            root.addView(text(a,"첫 순간을 사진이나 글로 남겨 보세요.",16,MUTED,false));
            return;
        }
        LinearLayout filters = row(a);
        space(root,10);
        root.addView(filters);
        action(filters,(month.isEmpty() ? "전체 기간" : month)+" ▾",false,() -> {
            String[] choices = months.toArray(new String[0]);
            a.track(new AlertDialog.Builder(a).setItems(choices,(d,i) -> {
                month = i == 0 ? "" : choices[i];
                render();
            }).create()).show();
        });
        action(filters,"책 만들기",false,() -> export(false)).setEnabled(visible.stream().anyMatch(Entry::book));
        action(filters,"영상 만들기",false,() -> export(true))
            .setEnabled(all.stream().anyMatch(e -> e.book() && !e.photos.isEmpty()));
        LinearLayout mode = row(a);
        space(root,10);
        root.addView(mode);
        action(mode,"타임라인",!photos,() -> {photos=false;render();});
        action(mode,"사진첩",photos,() -> {photos=true;render();});
        LinearLayout list = stack(a);
        space(root,10);
        root.addView(list);
        page(list,0);
    }

    private void page(LinearLayout list, int start) {
        int i = start, count = 0;
        for (; i < visible.size() && count < 15; i++) {
            Entry item = visible.get(i);
            if (photos && item.photos.isEmpty()) continue;
            LinearLayout card = card(a);
            list.addView(card);
            card.addView(text(a,item.day+"   "+NativeDiaryData.text(item.row,"entry_time").replaceFirst("^(.....).*$","$1"),13,MUTED,false));
            card.addView(text(a,item.title,17,INK,true));
            if (!photos && !item.note.isEmpty()) card.addView(text(a,item.note,15,INK,false));
            if (!item.photos.isEmpty()) {
                LinearLayout strip = row(a);
                card.addView(strip);
                for (String path : item.photos) image(strip,path,110,item.title);
            }
            if (item.category.equals("첫 순간")) {
                card.setOnClickListener(v -> edit(item));
                card.setContentDescription(item.day+" "+item.title+" 일기 수정");
            }
            count++;
        }
        if (i < visible.size()) {
            int next = i;
            Button more = button(a,"더 보기",false);
            list.addView(more);
            more.setOnClickListener(v -> { list.removeView(v); page(list,next); });
        } else if (list.getChildCount() == 0) list.addView(text(a,"이 기간에는 사진이 없어요.",15,MUTED,false));
    }

    private void image(LinearLayout strip, String path, int size, String title) {
        ImageView view = new ImageView(a);
        view.setContentDescription(title+" 사진 크게 보기");
        view.setScaleType(ImageView.ScaleType.CENTER_CROP);
        strip.addView(view,new LinearLayout.LayoutParams(0,dp(a,size),1));
        view.setOnClickListener(v -> {
            LinearLayout content = stack(a);
            ImageView full = new ImageView(a);
            full.setAdjustViewBounds(true);
            content.addView(full);
            AlertDialog d = dialog(content,title);
            a.runJob(() -> NativeDiaryData.decode(NativeDiaryData.download(a.api,path),2048),
                b -> { if (d.isShowing() && data.matches(a.session)) full.setImageBitmap(b); },
                e -> toast("사진을 열 수 없어요."));
        });
        a.runJob(() -> {
            if (path.contains("--preview.")) {
                try { return NativeDiaryData.decode(NativeDiaryData.download(a.api,path+".thumb.jpg"),384); }
                catch (Exception missing) { /* Legacy records may have no thumbnail. */ }
            }
            return NativeDiaryData.decode(NativeDiaryData.download(a.api,path),384);
        }, b -> { if (data.matches(a.session) && view.isAttachedToWindow()) view.setImageBitmap(b); },
        e -> view.setImageResource(android.R.drawable.ic_menu_gallery));
    }

    private EditText field(LinearLayout parent, String hint, String value, int max) {
        EditText field = new EditText(a);
        field.setHint(hint);
        if (max == 60) field.setSingleLine(true);
        field.setText(value);
        field.setTextColor(INK);
        field.setHintTextColor(MUTED);
        field.setFilters(new InputFilter[]{new InputFilter.LengthFilter(max)});
        parent.addView(field);
        return field;
    }

    private static String date(String format) {
        SimpleDateFormat f = new SimpleDateFormat(format,Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("Asia/Seoul"));
        return f.format(new Date());
    }

    private void edit(Entry old) {
        String key = old == null ? UUID.randomUUID().toString() : old.key;
        String time = date("HH:mm");
        LinearLayout form = card(a);
        AlertDialog d = dialog(form,old == null ? "일기 쓰기" : "일기 수정");
        Button day = button(a,old == null ? date("yyyy-MM-dd") : old.day,false);
        form.addView(day);
        day.setOnClickListener(v -> {
            String[] parts = day.getText().toString().split("-");
            a.track(new DatePickerDialog(a,(picker,y,m,n) -> day.setText(String.format(Locale.US,"%04d-%02d-%02d",y,m+1,n)),
                Integer.parseInt(parts[0]),Integer.parseInt(parts[1])-1,Integer.parseInt(parts[2]))).show();
        });
        EditText title = field(form,"제목",old == null ? "" : old.title,60);
        EditText note = field(form,"오늘의 이야기",old == null ? "" : old.note,1000);
        note.setMinLines(3);
        LinkedHashMap<String,byte[]> items = new LinkedHashMap<>();
        if (old != null) for (String path : old.photos) items.put(path,null);
        LinearLayout strip = row(a);
        form.addView(strip);
        Button add = button(a,"사진 추가",false);
        form.addView(add);
        Button save = button(a,"저장",true);
        form.addView(save);
        Runnable update = () -> {
            strip.removeAllViews();
            add.setEnabled(items.size()<4);
            save.setEnabled(true);
            for (String path : items.keySet()) {
                LinearLayout cell = stack(a);
                strip.addView(cell,new LinearLayout.LayoutParams(0,-2,1));
                LinearLayout preview = row(a);
                cell.addView(preview);
                byte[] local = items.get(path);
                if (local == null) image(preview,path,70,"일기");
                else {
                    ImageView v = new ImageView(a);
                    preview.addView(v,new LinearLayout.LayoutParams(-1,dp(a,70)));
                    a.runJob(() -> NativeDiaryData.decode(local,256),v::setImageBitmap,e -> toast("사진을 확인해 주세요."));
                }
                action(cell,"빼기",false,() -> { items.remove(path); strip.removeView(cell); add.setEnabled(true); });
            }
        };
        update.run();
        ActivityResultLauncher<String[]> picker = a.getActivityResultRegistry().register("photo-"+UUID.randomUUID(),new OpenDocument(),uri -> {
            if (!data.accepts(uri,a.session) || !d.isShowing() || a.isDestroyed() || a.isFinishing()) return;
            add.setEnabled(false);
            save.setEnabled(false);
            a.runJob(() -> {
                data.check(a.api);
                try (InputStream input = a.getContentResolver().openInputStream(uri)) {
                    if (input == null) throw new IOException();
                    return NativeDiaryData.jpeg(input);
                }
            }, bytes -> {
                if (!d.isShowing() || !data.matches(a.session)) return;
                items.put(data.family+"/"+key+"/"+UUID.randomUUID()+".jpg",bytes);
                update.run();
            },e -> { update.run(); toast("16MB 이하의 읽을 수 있는 사진을 골라 주세요."); });
        });
        d.setOnDismissListener(x -> picker.unregister());
        add.setOnClickListener(v -> {
            try { picker.launch(new String[]{"image/*"}); }
            catch (android.content.ActivityNotFoundException ex) { toast("사진을 선택할 앱을 찾지 못했어요."); }
        });
        save.setOnClickListener(v -> {
            String heading = title.getText().toString().trim(), body = note.getText().toString();
            if (heading.isEmpty()) {title.setError("제목을 입력해 주세요.");return;}
            String selected = day.getText().toString();
            Map<String,byte[]> snapshot = new LinkedHashMap<>(items);
            save.setEnabled(false);
            add.setEnabled(false);
            title.setEnabled(false);
            note.setEnabled(false);
            day.setEnabled(false);
            strip.setVisibility(View.GONE);
            a.runJob(() -> {
                data.save(a.api,old,key,selected,time,heading,body,snapshot,date("yyyy-MM-dd'T'HH:mm:ss.SSSXXX"));
                return true;
            },ok -> { d.dismiss(); if (data.matches(a.session)) a.refresh(); },
            e -> {
                strip.setVisibility(View.VISIBLE);
                title.setEnabled(true);
                note.setEnabled(true);
                day.setEnabled(true);
                update.run();
                toast("저장을 확인하지 못했어요. 다른 기기에서 바뀐 내용이 있는지 확인해 주세요.");
            });
        });
    }

    static String birth(JSONObject session) {
        JSONArray children = session.optJSONArray("children");
        for (int i=0; children != null && i<children.length(); i++) {
            JSONObject child = children.optJSONObject(i);
            if (child != null && session.optString("childId").equals(child.optString("id"))
                && session.optString("familyId").equals(child.optString("household_id")))
                return NativeDiaryData.text(child,"birth_date");
        }
        return "";
    }

    private static final Comparator<Entry> CHRONOLOGICAL = Comparator.comparing((Entry e) -> e.day)
        .thenComparing(e -> NativeDiaryData.text(e.row,"entry_time")).thenComparing(e -> e.key);

    // Match the iPhone book's two choices per month. Ties retain chronological order.
    static Set<Entry> recommended(Collection<Entry> entries) {
        Map<String,List<Entry>> months = new LinkedHashMap<>();
        for (Entry e : entries) if (e.book())
            months.computeIfAbsent(e.day.substring(0,7),key -> new ArrayList<>()).add(e);
        Set<Entry> result = new HashSet<>();
        for (List<Entry> group : months.values()) {
            group.sort(CHRONOLOGICAL);
            String firstDay = "";
            for (int pick=0;pick<2;pick++) {
                Entry best = null;
                int score = -1;
                for (Entry e : group) {
                    if (result.contains(e)) continue;
                    int rank = ("첫 순간".equals(e.category) ? 4 : 0) + (e.photos.isEmpty() ? 0 : 2);
                    if (pick==1 && !firstDay.equals(e.day)) rank++;
                    if (rank > score) { best=e; score=rank; }
                }
                if (best == null) break;
                result.add(best);
                firstDay = best.day;
            }
        }
        return result;
    }

    private void export(boolean film) {
        LinearLayout form = card(a);
        AlertDialog d = dialog(form, film ? "기념 영상" : "성장책");
        EditText title = field(form,"제목",film ? "우리의 순간" : "아기의 하루",60);
        form.addView(text(a,film ? "선택한 사진으로 무음 영상을 만들어요. 앱을 내려도 계속됩니다." :
            "날짜와 아이 이름은 가렸어요. 사진과 글에 남은 개인 정보를 확인해 주세요.",14,MUTED,false));
        Map<Entry,CheckBox> checks = new LinkedHashMap<>();
        List<Entry> entries = new ArrayList<>(film ? all : visible);
        entries.sort(CHRONOLOGICAL);
        CheckBox include = new CheckBox(a);
        include.setText("사진 포함");
        include.setChecked(true);
        include.setTextColor(INK);
        if (!film) form.addView(include);
        TextView estimate = text(a,"",15,PURPLE,true);
        Runnable update = () -> {
            int count=0;
            for (Map.Entry<Entry,CheckBox> pair : checks.entrySet()) if (pair.getValue().isChecked())
                count += film ? pair.getKey().photos.size() : 1;
            estimate.setText(film ? NativeDiaryRules.filmLength(count) : "선택한 일기 "+count+"개");
        };
        Consumer<Predicate<Entry>> select = filter -> {
            checks.forEach((entry,box) -> box.setChecked(filter.test(entry)));
            update.run();
        };
        if (film) {
            String birth = birth(a.session);
            LinearLayout periods = row(a);
            form.addView(periods);
            for (String label : new String[]{"50일","100일","200일","첫돌"}) {
                String end = NativeDiaryRules.milestoneEnd(birth,label);
                action(periods,label,false,() -> {
                    Predicate<Entry> range = e -> birth.compareTo(e.day)<=0 && e.day.compareTo(end)<=0;
                    if (checks.keySet().stream().noneMatch(range)) { toast("이 기간에 쓸 사진이 없어요."); return; }
                    select.accept(range);
                }).setEnabled(!end.isEmpty());
            }
        }
        LinearLayout choices = row(a);
        form.addView(choices);
        action(choices,"전체 선택",false,() -> select.accept(e -> true));
        if (!film) action(choices,"추천",false,() -> select.accept(recommended(checks.keySet())::contains));
        action(choices,"전체 해제",false,() -> select.accept(e -> false));
        form.addView(estimate);
        for (Entry entry : entries) {
            if (!entry.book() || (film && entry.photos.isEmpty())) continue;
            CheckBox check = new CheckBox(a);
            check.setText(entry.day+"   "+NativeDiaryRules.redact(entry.title,data.name)+"   사진 "+entry.photos.size()+"장");
            check.setTextColor(INK);
            check.setChecked(entry.day.startsWith(month));
            check.setOnClickListener(v -> update.run());
            form.addView(check);
            checks.put(entry,check);
        }
        update.run();
        Button save = button(a,film ? "영상 저장" : "PDF 저장",true);
        form.addView(save);
        List<Entry> selected = new ArrayList<>();
        ActivityResultLauncher<String> output = a.getActivityResultRegistry().register("export-"+UUID.randomUUID(),
            new CreateDocument(film ? "video/mp4" : "application/pdf"),uri -> {
                if (!data.accepts(uri,a.session) || !d.isShowing() || a.isDestroyed() || a.isFinishing()) return;
                String heading = NativeDiaryRules.redact(title.getText().toString(),data.name);
                boolean photos = include.isChecked();
                if (film) {
                    if (NativeDiaryFilm.start(a,data,selected,uri,heading)) {
                        d.dismiss();
                        toast("영상 만들기를 시작했어요.");
                    } else toast("영상 만들기를 시작할 수 없어요. 진행 중인 작업을 확인해 주세요.");
                    return;
                }
                save.setEnabled(false);
                save.setText("책을 만들고 있어요…");
                List<Entry> snapshot = new ArrayList<>(selected);
                a.runJob(() -> {
                    NativeDiaryBook.write(a.getContentResolver(),uri,a.api,data,snapshot,heading,photos);
                    return true;
                },ok -> { d.dismiss(); toast("성장책을 저장했어요."); },
                e -> { save.setEnabled(true);save.setText("PDF 저장");toast("일기와 접근 권한을 확인한 뒤 다시 시도해 주세요."); });
            });
        d.setOnDismissListener(x -> output.unregister());
        save.setOnClickListener(v -> {
            selected.clear();
            checks.forEach((entry,box) -> { if (box.isChecked()) selected.add(entry); });
            if (selected.isEmpty()) {toast("일기를 선택해 주세요.");return;}
            try { output.launch(film ? "family.mp4" : "family.pdf"); }
            catch (android.content.ActivityNotFoundException ex) { toast("저장 위치를 선택할 앱을 찾지 못했어요."); }
        });
    }
}
