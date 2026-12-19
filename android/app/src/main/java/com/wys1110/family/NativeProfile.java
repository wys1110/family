package com.wys1110.family;

import android.app.*;
import android.graphics.*;
import android.net.Uri;
import android.text.InputType;
import android.view.View;
import android.widget.*;
import androidx.activity.result.*;
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia;
import java.io.*;
import java.math.BigDecimal;
import java.text.SimpleDateFormat;
import java.util.*;
import java.util.concurrent.Callable;
import org.json.*;
import static com.wys1110.family.Ui.*;

final class NativeProfile {
    private static final String BABIES="/rest/v1/babies";
    private static final String COVER="/rest/v1/household_wallpapers";
    private static final String WALLPAPER="?surface=eq.growth";
    private final MainActivity a;
    private final NativeApi api;
    private final String home,user,child;
    private AlertDialog dialog;
    private byte[] replacement;
    private String photoPath;

    private NativeProfile(MainActivity a) {
        this.a=a;
        api=a.api;
        home=a.session.optString("familyId");
        child=a.session.optString("childId");
        user=a.session.optString("userId");
    }

    private static boolean ready(MainActivity a) {
        if (a.session!=null && "approved".equals(a.session.optString("consent"))
            && !a.session.optString("familyId").isEmpty()) return true;
        a.toast("가족과 보호자 동의를 확인해 주세요.");
        return false;
    }

    static void show(MainActivity a,JSONObject currentOrNull) {
        if (!ready(a)) return;
        NativeProfile p=new NativeProfile(a);
        if (currentOrNull==null) {
            p.profile(null,UUID.randomUUID().toString());
            return;
        }
        if (p.child.isEmpty() || !p.child.equals(currentOrNull.optString("id"))
            || !p.home.equals(currentOrNull.optString("household_id"))) {
            a.toast("현재 선택한 아이를 확인해 주세요.");
            return;
        }
        a.runJob(p::currentBaby, row->p.profile(row,p.child), e->a.toast("아이 정보를 불러오지 못했어요."));
    }

    static void photo(MainActivity a) {
        if (!ready(a)) return;
        NativeProfile p=new NativeProfile(a);
        if (p.child.isEmpty()) { a.toast("아이를 먼저 선택해 주세요."); return; }
        a.runJob(()->{
            p.currentBaby();
            return p.read(COVER+WALLPAPER);
        }, p::picture, e->a.toast("성장 사진 정보를 불러오지 못했어요."));
    }

    private void check() throws Exception {
        if (!api.current(user,home,child)) throw new NativeApi.AccessLost();
    }

    private JSONObject read(String path) throws Exception {
        check();
        JSONArray result=(JSONArray)api.request("GET",path,null);
        if (result.length()==0) return null;
        if (result.length()!=1 || !home.equals(result.getJSONObject(0).getString("household_id"))) throw new IOException();
        return result.getJSONObject(0);
    }

    private String query(String id) { return "?archived_at=is.null&id=eq."+Uri.encode(id); }

    private JSONObject currentBaby() throws Exception {
        JSONObject row=read(BABIES+query(child));
        if (row==null || !child.equals(row.optString("id")) || !row.isNull("archived_at")) throw new IOException();
        return row;
    }

    static boolean matches(JSONObject actual, JSONObject expected) throws Exception {
        if (actual==null) return false;
        for (Iterator<String> it=expected.keys();it.hasNext();) {
            String key=it.next();
            Object value=expected.get(key);
            if (!actual.has(key)) return false;
            if (value instanceof Number && actual.optDouble(key)==expected.optDouble(key)) continue;
            if (key.equals("birth_time") && value instanceof String && actual.optString(key).startsWith(value.toString())) continue;
            if (!value.equals(actual.get(key))) return false;
        }
        return true;
    }

    static String condition(JSONObject old,JSONObject values) throws Exception {
        StringBuilder q=new StringBuilder();
        Set<String> fields=new TreeSet<>();
        fields.add("updated_at");
        for (Iterator<String> it=values.keys();it.hasNext();) fields.add(it.next());
        for (String key:fields) {
            q.append('&').append(key).append('=');
            q.append(old.isNull(key) ? "is.null" : "eq."+Uri.encode(old.getString(key)));
        }
        return q.toString();
    }

    private void write(String table,String identity,JSONObject old,JSONObject values) throws Exception {
        check();
        String path=table;
        JSONObject body=new JSONObject(values.toString());
        if (old==null) {
            body.put("household_id",home).put("created_by",user);
        } else {
            path+=identity+condition(old,values);
            body.remove("id");
            body.remove("surface");
            body.put("updated_at",new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSSXXX",Locale.US).format(new Date()));
        }
        try { api.request(old==null ? "POST" : "PATCH",path,body); }
        catch (NativeApi.AccessLost denied) { throw denied; }
        catch (Exception lost) { /* Confirm by identity after a dropped response, without a second write. */ }
        JSONObject result=read(table+identity);
        if (!matches(result,values) || (old==null && !user.equals(result.optString("created_by")))) throw new IOException();
    }

    private static String field(JSONObject row,String key) {
        return row==null || row.isNull(key) ? "" : row.optString(key);
    }

    static Object metric(String raw,boolean weight) {
        raw=raw.trim().replace(',','.');
        if (raw.isEmpty()) return JSONObject.NULL;
        if (!raw.matches("[0-9]+(\\.[0-9]+)?")) throw new IllegalArgumentException();
        BigDecimal n=new BigDecimal(raw);
        if (n.scale()>(weight ? 2 : 1) || n.doubleValue()<(weight ? .3 : 20) || n.doubleValue()>(weight ? 10 : 80))
            throw new IllegalArgumentException();
        return n.doubleValue();
    }

    private void profile(JSONObject old,String id) {
        LinearLayout form=stack(a);
        EditText name=input(form,"이름",field(old,"name"));
        SimpleDateFormat day=new SimpleDateFormat("yyyy-MM-dd",Locale.US);
        Calendar birth=Calendar.getInstance();
        if (old!=null) {
            try { birth.setTime(day.parse(old.getString("birth_date"))); }
            catch (Exception e) { a.toast("생년월일을 확인해 주세요."); return; }
        }
        title(form,"태어난 날");
        Button date=button(a,day.format(birth.getTime()),false);
        date.setOnClickListener(v->a.track(new DatePickerDialog(a,(view,y,m,d)->{
            birth.set(y,m,d);
            date.setText(day.format(birth.getTime()));
        },birth.get(Calendar.YEAR),birth.get(Calendar.MONTH),birth.get(Calendar.DATE))).show());
        form.addView(date);
        String originalTime=field(old,"birth_time");
        CheckBox hasTime=new CheckBox(a);
        hasTime.setText("태어난 시각 입력");
        hasTime.setChecked(originalTime.length()>=5);
        form.addView(hasTime);
        Button time=button(a,hasTime.isChecked() ? originalTime.substring(0,5) : "00:00",false);
        time.setVisibility(hasTime.isChecked()? View.VISIBLE : View.GONE);
        hasTime.setOnCheckedChangeListener((b,on)->time.setVisibility(on ? View.VISIBLE : View.GONE));
        time.setOnClickListener(v->{
            String[] hm=time.getText().toString().split(":");
            a.track(new TimePickerDialog(a,(view,h,m)->time.setText(String.format(Locale.US,"%02d:%02d",h,m)),
                Integer.parseInt(hm[0]),Integer.parseInt(hm[1]),true)).show();
        });
        form.addView(time);
        Spinner sex=new Spinner(a);
        ArrayAdapter<String> options=new ArrayAdapter<>(a,android.R.layout.simple_spinner_dropdown_item,new String[]{"성별 미입력","남아","여아"});
        sex.setAdapter(options);
        sex.setSelection(Math.max(0,options.getPosition(field(old,"sex"))));
        form.addView(sex,-1,dp(a,48));
        EditText kg=input(form,"출생 몸무게 (kg) · 선택",field(old,"birth_weight_kg"));
        EditText cm=input(form,"출생 키 (cm) · 선택",field(old,"birth_height_cm"));
        for (EditText e:new EditText[]{kg,cm}) e.setInputType(InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_FLAG_DECIMAL);
        open(form,old==null ? "아이 추가" : "프로필 수정");
        dialog.getButton(-1).setOnClickListener(v->{
            String trimmed=name.getText().toString().trim();
            if (trimmed.isEmpty() || trimmed.length()>30) { name.setError("이름을 1~30자로 입력해 주세요."); return; }
            String stamp=time.getText().toString();
            JSONObject values;
            try {
                values=new JSONObject().put("id",id).put("name",trimmed).put("birth_date",day.format(birth.getTime()))
                    .put("birth_time",hasTime.isChecked() ? (originalTime.startsWith(stamp) ? originalTime : stamp) : JSONObject.NULL)
                    .put("sex",sex.getSelectedItemPosition()==0 ? JSONObject.NULL : sex.getSelectedItem())
                    .put("birth_weight_kg",metric(kg.getText().toString(),true)).put("birth_height_cm",metric(cm.getText().toString(),false));
            } catch (Exception e) { a.toast("몸무게는 0.3~10kg(소수 둘째 자리), 키는 20~80cm(소수 첫째 자리)로 입력해 주세요."); return; }
            save(()->{
                write(BABIES,query(id),old,values);
                if (old==null) api.selectChild(id);
                return true;
            },name,date,time,hasTime,sex,kg,cm);
        });
    }

    private void open(LinearLayout form,String heading) {
        int p=dp(a,20);
        form.setPadding(p,p/2,p,p);
        dialog=a.track(new AlertDialog.Builder(a).setTitle(heading).setView(scroll(form))
            .setNegativeButton("닫기",null).setPositiveButton("저장",null).create());
        dialog.show();
    }

    private void save(Callable<Boolean> action,View... controls) {
        for (View v:controls) v.setEnabled(false);
        dialog.getButton(-1).setEnabled(false);
        dialog.getButton(-2).setEnabled(false);
        dialog.setCancelable(false);
        a.runJob(action,ok->{dialog.dismiss();a.toast("저장했어요.");a.reload();},error->{
            for (View v:controls) v.setEnabled(true);
            dialog.getButton(-1).setEnabled(true);
            dialog.getButton(-2).setEnabled(true);
            dialog.setCancelable(true);
            a.toast("저장을 확인하지 못했어요. 다른 가족이 수정했는지 확인해 주세요.");
        });
    }

    private void picture(JSONObject original) {
        LinearLayout form=stack(a);
        form.addView(text(a,"가족의 성장 화면과 돌봄 위젯에 함께 표시할 사진을 선택해 주세요.",15,MUTED,false));
        ImageView preview=new ImageView(a);
        preview.setScaleType(ImageView.ScaleType.CENTER_CROP);
        preview.setContentDescription("새 성장 사진 미리 보기");
        preview.setVisibility(View.GONE);
        form.addView(preview,-1,dp(a,190));
        Button choose=button(a,"사진 선택",false);
        form.addView(choose);
        open(form,"성장 사진 변경");
        Button confirm=dialog.getButton(-1);
        confirm.setEnabled(false);
        ActivityResultLauncher<PickVisualMediaRequest> picker=a.getActivityResultRegistry().register("growth-"+UUID.randomUUID(),
            new PickVisualMedia(),uri->{
                if (!dialog.isShowing() || uri==null || !"content".equals(uri.getScheme()) || uri.getAuthority()==null) return;
                choose.setEnabled(false);
                confirm.setEnabled(false);
                a.runJob(()->{
                    check();
                    try (InputStream input=a.getContentResolver().openInputStream(uri)) {
                        if (input==null) throw new IOException();
                        return NativeDiaryData.jpeg(input);
                    }
                },bytes->{
                    if (!dialog.isShowing()) return;
                    replacement=bytes;
                    photoPath=home+"/wallpapers/growth/"+UUID.randomUUID()+".jpg";
                    BitmapFactory.Options size=new BitmapFactory.Options();
                    size.inSampleSize=4;
                    preview.setImageBitmap(BitmapFactory.decodeByteArray(bytes,0,bytes.length,size));
                    preview.setVisibility(View.VISIBLE);
                    choose.setEnabled(true);
                    confirm.setEnabled(true);
                },error->{
                    choose.setEnabled(true);
                    confirm.setEnabled(replacement!=null);
                    a.toast("사진을 열 수 없어요. 다른 사진을 선택해 주세요.");
                });
            });
        choose.setOnClickListener(v->{
            try { picker.launch(new PickVisualMediaRequest.Builder().setMediaType(PickVisualMedia.ImageOnly.INSTANCE).build()); }
            catch (RuntimeException error) { a.toast("사진 선택기를 열 수 없어요."); }
        });
        dialog.setOnDismissListener(d->picker.unregister());
        confirm.setOnClickListener(v->{
            save(()->{
                currentBaby();
                JSONObject latest=read(COVER+WALLPAPER);
                if (photoPath.equals(field(latest,"photo_path"))) return true;
                if (!field(original,"photo_path").equals(field(latest,"photo_path")) ||
                    !field(original,"updated_at").equals(field(latest,"updated_at"))) throw new IOException();
                try { api.upload("/storage/v1/object/growth-photos/"+photoPath,replacement,"image/jpeg"); }
                catch (NativeApi.AccessLost denied) { throw denied; }
                catch (Exception lost) {
                    if (!Arrays.equals(replacement,NativeDiaryData.download(api,photoPath))) throw lost;
                }
                JSONObject values=new JSONObject().put("surface","growth").put("photo_path",photoPath)
                    .put("created_by",user).put("position_x",50).put("position_y",50).put("zoom",1);
                write(COVER,WALLPAPER,original,values);
                return true;
            },choose);
        });
    }
}
