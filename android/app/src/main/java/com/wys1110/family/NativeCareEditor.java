package com.wys1110.family;

import android.app.*;
import android.text.InputType;

import android.widget.*;
import java.math.BigDecimal;
import java.util.*;
import org.json.*;
import static com.wys1110.family.NativeCareData.*;
import static com.wys1110.family.NativeCare.*;

final class NativeCareEditor {
    private final NativeCareData data;
    private final MainActivity a;
    private final String kind;
    private final JSONObject old;
    private final LinearLayout form;
    private final long[] times=new long[2];
    private final EditText[] measures=new EditText[3];
    private final List<Medicine> medicines=new ArrayList<>();
    private final Map<String,JSONObject> originals=new LinkedHashMap<>();
    private JSONObject deleteTarget;
    private final String id=CareActions.uuid();

    private EditText amount, food, note;
    private Spinner choice;
    private AlertDialog dialog;

    NativeCareEditor(NativeCareData data,String kind,Item item) {
        this.data=data;
        this.kind=kind;
        a=data.a;
        old=item==null ? null : item.row;
        form=Ui.stack(a);
        int p=Ui.dp(a,18);
        form.setPadding(p,p/2,p,p);
        long now=System.currentTimeMillis()/60000*60000;
        times[0]=item==null ? (kind.equals("수면") ? now-3600000 : now) : item.at;
        times[1]=item==null ? now : item.end;
    }

    void show() {
        time(0,kind.equals("수면") ? "시작" : "기록 시각");
        switch(kind) {
            case "수면" -> time(1,"종료");
            case "분유","유축모유","이유식" -> {
                if (kind.equals("이유식")) food=input(form,"이유식 이름",value(old,"title"),false);
                amount=input(form,kind.equals("이유식") ? "먹은 양 (cc)" : "먹은 양 (mL)",value(old,"feeding_ml"),true);
                int last=data.previous();
                if (old==null && kind.equals("분유") && last>=10 && last<=300 && last%10==0) {
                    Button previous=Ui.button(a,"직전 분유 "+last+"mL",false);
                    previous.setOnClickListener(v->amount.setText(String.valueOf(last)));
                    form.addView(previous);
                }
            }
            case "직수" -> {
                select("feeding_side","왼쪽","오른쪽","양쪽");
                amount=input(form,"수유 시간 (분)",value(old,"feeding_minutes"),true);
            }
            case "기저귀" -> select("diaper_kind","소변","대변","소변·대변");
            case "측정" -> {
                for (int i=0;i<3;i++) measures[i]=input(form,LABELS[i]+" ("+UNITS[i]+")",value(old,METRICS[i]),true);
            }
            case "약" -> medicineForm();
            default -> note=input(form,"메모",value(old,"note"),false);
        }
        ScrollView scroll=new ScrollView(a);
        scroll.addView(form);
        AlertDialog.Builder builder=new AlertDialog.Builder(a).setTitle(kind+(old==null ? " 기록" : " 수정"))
            .setView(scroll).setPositiveButton("저장",null).setNegativeButton("닫기",null);
        boolean removable=originals.isEmpty() ? removable(old) : originals.values().stream().anyMatch(NativeCareEditor::removable);
        if (removable) builder.setNeutralButton("삭제",null);
        dialog=a.track(builder.create());
        dialog.show();
        dialog.getButton(-1).setOnClickListener(v->submit(false));
        if (removable) dialog.getButton(-3).setOnClickListener(v->{
            if (originals.size()<2) { confirmDelete(old); return; }
            List<JSONObject> choices=new ArrayList<>();
            for (JSONObject row:originals.values()) if (removable(row)) choices.add(row);
            String[] labels=new String[choices.size()];
            for (int i=0;i<choices.size();i++) labels[i]=medicineName(choices.get(i));
            a.track(new AlertDialog.Builder(a).setTitle("삭제할 약 하나 선택")
                .setItems(labels,(d,w)->confirmDelete(choices.get(w))).create()).show();
        });
    }

    private static boolean removable(JSONObject row) {
        return row!=null && row.optJSONArray("photo_paths")!=null && row.optJSONArray("photo_paths").length()==0;
    }

    private void confirmDelete(JSONObject target) {
        String label=kind.equals("약") ? medicineName(target)+" 복용 기록" : "이 기록";
        a.track(new AlertDialog.Builder(a).setMessage("가족이 함께 보는 "+label+"을 삭제할까요?")
            .setNegativeButton("취소",null).setPositiveButton("삭제",(d,w)->{deleteTarget=target;submit(true);}).create()).show();
    }

    private void time(int index,String caption) {
        form.addView(Ui.text(a,caption,14,Ui.MUTED,true));
        LinearLayout line=Ui.row(a);
        form.addView(line);
        Button date=Ui.button(a,fmt(times[index],"yyyy.MM.dd"),false);
        Button clock=Ui.button(a,fmt(times[index],"HH:mm"),false);
        line.addView(date,new LinearLayout.LayoutParams(0,-2,3));
        line.addView(clock,new LinearLayout.LayoutParams(0,-2,2));
        date.setOnClickListener(v->{
            Calendar c=Calendar.getInstance();
            c.setTimeInMillis(times[index]);
            DatePickerDialog picker=a.track(new DatePickerDialog(a,(view,y,m,d)->{
                c.set(y,m,d);
                times[index]=c.getTimeInMillis();
                date.setText(fmt(times[index],"yyyy.MM.dd"));
            },c.get(Calendar.YEAR),c.get(Calendar.MONTH),c.get(Calendar.DATE)));
            picker.getDatePicker().setMaxDate(System.currentTimeMillis());
            picker.show();
        });
        clock.setOnClickListener(v->{
            Calendar c=Calendar.getInstance();
            c.setTimeInMillis(times[index]);
            a.track(new TimePickerDialog(a,(view,h,m)->{
                c.set(Calendar.HOUR_OF_DAY,h);
                c.set(Calendar.MINUTE,m);
                times[index]=c.getTimeInMillis();
                clock.setText(fmt(times[index],"HH:mm"));
            },c.get(Calendar.HOUR_OF_DAY),c.get(Calendar.MINUTE),true)).show();
        });
    }

    private EditText input(LinearLayout box,String hint,String initial,boolean numeric) {
        EditText field=Ui.input(box,hint,initial);
        if (numeric) field.setInputType(InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_FLAG_DECIMAL);
        else if (hint.equals("메모")) field.setSingleLine(false);
        return field;
    }

    private void select(String key,String... options) {
        choice=new Spinner(a);
        ArrayAdapter<String> adapter=new ArrayAdapter<>(a,android.R.layout.simple_spinner_dropdown_item,options);
        choice.setAdapter(adapter);
        choice.setSelection(Math.max(0,adapter.getPosition(value(old,key))));
        form.addView(choice,-1,Ui.dp(a,52));
    }

    static String medicineKey(String name) {
        return java.text.Normalizer.normalize(name,java.text.Normalizer.Form.NFKC)
            .replaceAll("\\s+","").toLowerCase(Locale.ROOT);
    }

    static String medicineName(JSONObject row) {
        String line=value(row,"note").split("\n",2)[0];
        if (line.startsWith("약 이름:")) return line.substring(5).trim();
        return value(row,"title").replaceFirst("^약 복용 · ","");
    }

    private final class Medicine {
        final JSONObject source;
        final String id,memo,initialName,initialDose;
        final EditText name,dose;
        final CheckBox selected;
        Medicine(JSONObject source,String preset) {
            this.source=source;
            id=source==null ? CareActions.uuid() : source.optString("id");
            initialName=source==null ? preset : medicineName(source);
            String rest=value(source,"note"),amount="";
            if (rest.startsWith("약 이름:")) {
                rest=rest.replaceFirst("^[^\n]*\n?","");
                if (rest.startsWith("먹인 양:")) {
                    amount=rest.split("\n",2)[0].substring(5).trim().replace(" (단위 미입력)","");
                    rest=rest.replaceFirst("^[^\n]*\n?","");
                }
                rest=rest.replaceFirst("^\r?\n","");
            }
            initialDose=amount;
            memo=rest;
            LinearLayout box=Ui.stack(a);
            form.addView(box);
            selected=new CheckBox(a);
            selected.setChecked(true);
            if (source!=null) {
                originals.put(id,source);
                selected.setText(initialName+" 수정");
                box.addView(selected);
            }
            name=input(box,"약 이름",initialName,false);
            dose=input(box,"먹인 양과 단위 (선택)",initialDose,false);
            selected.setOnCheckedChangeListener((v,on)->{name.setEnabled(on);dose.setEnabled(on);});
            if (source==null) {
                Button remove=Ui.button(a,"이 약 빼기",false);
                remove.setOnClickListener(v->{form.removeView(box);medicines.remove(this);});
                box.addView(remove);
            }
        }

        JSONObject row(String label,String quantity) throws Exception {
            JSONObject row=new JSONObject().put("id",id).put("entry_date",fmt(times[0],"yyyy-MM-dd"));
            String time=fmt(times[0],"HH:mm");
            if (source==null) row.put("created_by",data.user).put("baby_id",data.baby)
                .put("household_id",data.home).put("category","건강·병원");
            if (source==null || !source.isNull("entry_time") || !time.equals("00:00"))
                row.put("entry_time",value(source,"entry_time").startsWith(time) ? source.getString("entry_time") : time);
            if (source!=null && label.equals(initialName) && quantity.equals(initialDose))
                return row.put("title",source.get("title")).put("note",source.get("note"));
            String title="약 복용 · "+label;
            if (quantity.matches("[0-9.,\\s/+~-]+")) quantity+=" (단위 미입력)";
            String body="약 이름: "+label+(quantity.isEmpty() ? "" : "\n먹인 양: "+quantity)+(memo.isEmpty() ? "" : "\n\n"+memo);
            require(body.length()<=1000);
            return row.put("title",title.length()>60 ? "약 복용 기록" : title).put("note",body);
        }
    }

    private void medicineForm() {
        if (old!=null) {
            for (Item i:data.items) if (i.kind.equals("약") && i.at==times[0] &&
                    (i.row==old || (!old.isNull("entry_time") && !i.row.isNull("entry_time"))) &&
                    data.home.equals(value(i.row,"household_id")) && data.baby.equals(value(i.row,"baby_id")))
                medicines.add(new Medicine(i.row,""));
        }
        Set<String> recent=new LinkedHashSet<>();
        for (Item i:data.items) if (i.kind.equals("약") && recent.size()<6 && !originals.containsKey(value(i.row,"id"))
            && data.home.equals(value(i.row,"household_id")) && data.baby.equals(value(i.row,"baby_id")))
            recent.add(medicineName(i.row));
        LinearLayout picks=Ui.stack(a);
        form.addView(picks);
        for (String name:recent) {
            Button b=Ui.button(a,name,false);
            b.setOnClickListener(v->{
                for (Medicine item:medicines) if (item.source==null && textOf(item.name).isEmpty()) { item.name.setText(name); return; }
                addMedicine(name);
            });
            picks.addView(b);
        }
        Button more=Ui.button(a,"약 추가",false);
        more.setOnClickListener(v->addMedicine(""));
        picks.addView(more);
        if (old==null) addMedicine("");
    }

    private void addMedicine(String name) {
        if (medicines.size()-originals.size()>=8) { toast(a,"한 번에 약 8개까지 추가할 수 있어요."); return; }
        medicines.add(new Medicine(null,name));
    }

    private static String textOf(EditText input) { return input.getText().toString().trim(); }
    private static void require(boolean ok) {
        if (!ok) throw new IllegalArgumentException();
    }

    private JSONObject base(String category,String title) throws Exception {
        JSONObject row=new JSONObject().put("entry_date",fmt(times[0],"yyyy-MM-dd"));
        String time=fmt(times[0],"HH:mm");
        if (old==null || (!value(old,"entry_time").startsWith(time) &&
            (!old.isNull("entry_time") || kind.equals("수면") || !time.equals("00:00"))))
            row.put("entry_time",time);
        if (old==null) row.put("id",id).put("created_by",data.user).put("baby_id",data.baby)
            .put("household_id",data.home).put("category",category).put("title",title);
        else row.put("id",old.getString("id"));
        return row;
    }

    private int quantity(int max) {
        int n=Integer.parseInt(textOf(amount));
        require(n>0 && n<=max);
        return n;
    }

    JSONArray rows() throws Exception {
        require(times[0]<=System.currentTimeMillis());
        JSONArray result=new JSONArray();
        JSONObject r;
        switch(kind) {
            case "분유","유축모유" -> {
                r=base("수유·이유식",kind+" 수유").put("feeding_ml",quantity(old==null ? 300 : 3000));
                if (old==null) r.put("feeding_type","젖병");
            }
            case "직수" -> {
                r=base("수유·이유식","모유 수유").put("feeding_minutes",quantity(240)).put("feeding_side",choice.getSelectedItem());
                if (old==null) r.put("feeding_type","모유");
            }
            case "이유식" -> {
                String title=textOf(food);
                int ml=quantity(3000);
                require(!title.isEmpty() && title.length()<=60);
                r=base("수유·이유식",title).put("feeding_type","이유식").put("title",title).put("feeding_ml",ml);
                if (value(old,"note").isEmpty() || value(old,"note").equals(value(old,"title")+" · "+value(old,"feeding_ml")+"cc"))
                    r.put("note",title+" · "+ml+"cc");
            }
            case "기저귀" -> r=base("기저귀","기저귀 교체").put("diaper_kind",choice.getSelectedItem());
            case "수면" -> {
                long minutes=(times[1]-times[0])/60000;
                require(minutes>0 && minutes<=1440 && times[1]<=System.currentTimeMillis());
                r=base("수면","수면 기록").put("sleep_minutes",minutes);
            }
            case "측정" -> {
                r=base("성장","성장 측정");
                boolean any=false;
                int[] max={250,200,100};
                for (int j=0;j<3;j++) {
                    String raw=textOf(measures[j]);
                    if (raw.isEmpty()) r.put(METRICS[j],JSONObject.NULL);
                    else {
                        BigDecimal n=new BigDecimal(raw);
                        require(n.signum()>0 && n.doubleValue()<=max[j] && n.scale()<=(j==1 ? 2 : 1));
                        r.put(METRICS[j],n.doubleValue());
                        any=true;
                    }
                }
                require(any);
            }
            case "약" -> {
                Set<String> seen=new HashSet<>();
                for (Medicine item:medicines) {
                    if (!item.selected.isChecked()) continue;
                    String name=textOf(item.name), dose=textOf(item.dose);
                    if (name.isEmpty() && dose.isEmpty() && item.source==null) continue;
                    require(!name.isEmpty() && name.length()<=100 && dose.length()<=60 && !(name+dose).contains("\n"));
                    require(seen.add(medicineKey(name)));
                    result.put(item.row(name,dose));
                }
                require(result.length()>0);
                return result;
            }
            default -> {
                require(old!=null && textOf(note).length()<=1000);
                r=base(kind,"").put("note",note.getText().toString());
            }
        }
        return result.put(r);
    }

    private void enable(android.view.View view,boolean enabled) {
        view.setEnabled(enabled);
        if (view instanceof android.view.ViewGroup group)
            for (int i=0;i<group.getChildCount();i++) enable(group.getChildAt(i),enabled);
    }

    private void submit(boolean delete) {
        JSONArray payload;
        try { payload=delete ? null : rows(); }
        catch (Exception e) {
            toast(a,kind.equals("약") ? "수정할 약과 이름, 복용량을 확인해 주세요. 같은 약은 한 번만 선택해 주세요." : kind.equals("수면") ? "시작부터 종료까지 1분~24시간으로 입력해 주세요. 미래 시각은 사용할 수 없어요."
                : "시각과 입력값을 확인해 주세요.");
            return;
        }
        if (!data.current()) return;
        for (int b:new int[]{-1,-2,-3}) if (dialog.getButton(b)!=null) dialog.getButton(b).setEnabled(false);
        dialog.setCancelable(false);
        enable(form,false);
        a.runJob(()->{
            if (!delete && kind.equals("약")) data.saveMedicines(originals,payload);
            else data.save(delete ? deleteTarget : old,payload,delete);
            return true;
        },saved->{
            dialog.dismiss();
            if (data.current()) { toast(a,delete ? "삭제했어요." : "저장했어요."); a.careChanged(); }
        },e->{
            dialog.setCancelable(true);
            enable(form,true);
            for (Medicine item:medicines) if (!item.selected.isChecked()) {
                item.name.setEnabled(false);
                item.dose.setEnabled(false);
            }
            for (int b:new int[]{-1,-2,-3}) if (dialog.getButton(b)!=null) dialog.getButton(b).setEnabled(true);
            if (data.current() && kind.equals("약") && !delete) {
                toast(a,e instanceof NativeCareData.MedicineConflict ? e.getMessage() :
                    "일부 약이 저장됐을 수 있어요. 같은 내용으로 다시 시도하거나 최신 기록을 확인해 주세요.");
            } else if (data.current()) toast(a,"변경을 확인하지 못했어요. 다른 가족이 수정했을 수 있어요. 최신 기록을 확인해 주세요.");
        });
    }
}
