package com.wys1110.family;

import android.app.AlertDialog;
import android.app.DatePickerDialog;
import android.app.TimePickerDialog;
import android.graphics.Color;
import android.view.*;
import android.widget.*;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.*;
import org.json.*;
import static com.wys1110.family.Ui.*;
import static com.wys1110.family.ScheduleStore.*;

final class NativeToday {
    private String selected=key(Calendar.getInstance());
    private boolean todo, showDone;
    private JSONObject holidays;
    private int serial;
    private List<JSONObject> events, tasks;
    private MainActivity a;
    private LinearLayout root;
    private ScheduleStore store;
    private static final String[] repeat={"none","daily","weekly","monthly"};

    void clear() {
        serial++;
        events=tasks=null;
        selected=key(Calendar.getInstance());
        todo=showDone=false;
        root=null;
        store=null;
    }

    void show(MainActivity activity,LinearLayout target) {
        a=activity;
        root=target;
        store=a.scheduleStore();
        if (holidays==null) {
            try (InputStream in=a.getResources().openRawResource(R.raw.holidays)) {
                ByteArrayOutputStream out=new ByteArrayOutputStream();
                byte[] b=new byte[2048];
                int n;
                while ((n=in.read(b))!=-1) out.write(b,0,n);
                holidays=new JSONObject(out.toString("UTF-8"));
            } catch (Exception e) { holidays=new JSONObject(); }
        }
        load();
    }
    private void load() {
        int ticket=++serial;
        boolean todos=todo;
        ScheduleStore source=store;
        render(true,false);
        a.runJob(()->source.list(todos ? TODOS : EVENTS),rows->{
            if (ticket!=serial) return;
            if (todos) tasks=rows; else events=rows;
            render(false,false);
        },e -> { if (ticket==serial) render(false,true); });
    }
    private void render(boolean loading,boolean failure) {
        root.removeAllViews();
        LinearLayout selector=row(a);
        selector.setBackground(fill(a,0xffeae7f5,15));
        int inset=dp(a,4);
        selector.setPadding(inset,inset,inset,inset);
        for (String label:new String[]{"캘린더","할 일"}) {
            boolean isTodo=label.equals("할 일"),active=todo==isTodo;
            Button b=button(a,label,false);
            surface(b,active?Color.WHITE:Color.TRANSPARENT,12);
            b.setTextColor(active?PURPLE:MUTED);
            b.setSelected(active);
            b.setOnClickListener(v->{todo=isTodo;load();});
            part(selector,b);
        }
        root.addView(selector,-1,-2);
        space(root,10);
        if (loading) {
            ProgressBar p=new ProgressBar(a,null,android.R.attr.progressBarStyleHorizontal);
            p.setIndeterminate(true);
            root.addView(p,-1,dp(a,5));
        }
        if (failure) {
            Button retry=button(a,"최신 내용을 불러오지 못했어요 · 재시도",false);
            retry.setOnClickListener(v->load());
            root.addView(retry,-1,-2);
            space(root,10);
        }
        if (todo) taskList(loading||failure); else calendar(loading||failure);
    }
    private void move(int delta) {
        Calendar day=parse(selected);
        day.add(Calendar.MONTH,delta);
        selected=key(day);
        render(false,false);
    }
    private boolean onDay(JSONObject e,String date) {
        String start=value(e,"event_date"),end=value(e,"event_end_date");
        return !start.isEmpty() && start.compareTo(date)<=0 && date.compareTo(end.isEmpty()?start:end)<=0;
    }
    private View.OnTouchListener swipe() {
        return new View.OnTouchListener() {
            float x, y;
            boolean dragging;
            @Override public boolean onTouch(View view,MotionEvent event) {
                float dx=event.getRawX()-x,dy=event.getRawY()-y;
                switch(event.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        x=event.getRawX(); y=event.getRawY(); dragging=false; break;
                    case MotionEvent.ACTION_MOVE:
                        if (Math.abs(dx)>dp(a,12) && Math.abs(dx)>Math.abs(dy)*2) {
                            dragging=true;
                            view.getParent().requestDisallowInterceptTouchEvent(true);
                            view.setPressed(false);
                        }
                        break;
                    case MotionEvent.ACTION_UP:
                        if (dragging && Math.abs(dx)>dp(a,44)) move(dx<0?1:-1);
                        break;
                    case MotionEvent.ACTION_CANCEL: dragging=false; break;
                }
                return dragging;
            }
        };
    }
    private void calendar(boolean unavailable) {
        Calendar day=parse(selected);
        String now=key(Calendar.getInstance());
        LinearLayout panel=card(a),header=row(a);
        TextView month=text(a,day.get(Calendar.YEAR)+"년 "+(day.get(Calendar.MONTH)+1)+"월",19,INK,true);
        part(header,month);
        Button back=button(a,"‹",false),forward=button(a,"›",false),home=button(a,"오늘",false);
        back.setContentDescription("이전 달"); forward.setContentDescription("다음 달");
        back.setOnClickListener(v->move(-1)); forward.setOnClickListener(v->move(1));
        home.setOnClickListener(v->{ selected=key(Calendar.getInstance());render(false,false); });
        header.addView(home,dp(a,52),-2);
        for (Button b:new Button[]{back,forward}) {
            surface(b,Color.WHITE,15);
            b.setTextSize(23);
            header.addView(b,dp(a,42),-2);
        }
        panel.addView(header);
        LinearLayout weekdays=row(a);
        for (int i=0;i<7;i++) {
            TextView wd=text(a,"일월화수목금토".substring(i,i+1),13,i==0?RED:i==6?0xff4771ad:MUTED,true);
            wd.setGravity(Gravity.CENTER);
            wd.setHeight(dp(a,32));
            weekdays.addView(wd,new LinearLayout.LayoutParams(0,-2,1));
        }
        panel.addView(weekdays);
        day.set(Calendar.DAY_OF_MONTH,1);
        int before=day.get(Calendar.DAY_OF_WEEK)-1,n=day.getActualMaximum(Calendar.DAY_OF_MONTH);
        for (int w=0;w*7<before+n;w++) {
            LinearLayout week=row(a);
            for (int j=0;j<7;j++) {
                int d=w*7+j-before+1;
                LinearLayout cell=stack(a);
                cell.setGravity(Gravity.CENTER_HORIZONTAL);
                cell.setMinimumHeight(dp(a,53));
                week.addView(cell,new LinearLayout.LayoutParams(0,-2,1));
                if (d<1 || d>n) continue;
                day.set(Calendar.DAY_OF_MONTH,d);
                String k=key(day),holiday=value(holidays,k);
                boolean picked=selected.equals(k),today=now.equals(k);
                boolean red=j==0||!holiday.isEmpty();
                surface(cell,picked?LILAC:Color.WHITE,11);
                cell.setSelected(picked);
                TextView number=text(a,""+d,15,today?Color.WHITE:red?RED:j==6?0xff4771ad:INK,today||picked);
                number.setGravity(Gravity.CENTER);
                if (today) number.setBackground(fill(a,PURPLE,20));
                cell.addView(number,dp(a,29),dp(a,29));
                int count=0;
                if (events!=null) for (JSONObject e:events) if (onDay(e,k)) count++;
                String label=holiday.isEmpty()?(count==0?"":count==1?"●":count+"건"):holiday;
                TextView hint=text(a,label,11,holiday.isEmpty()?PURPLE:RED,true);
                hint.setGravity(Gravity.CENTER);
                hint.setMaxLines(1);
                hint.setEllipsize(android.text.TextUtils.TruncateAt.END);
                cell.addView(hint,-1,dp(a,20));
                cell.setContentDescription(k+" "+holiday+" 일정 "+count+"건");
                cell.setOnClickListener(v->{selected=k;render(false,false);});
            }
            panel.addView(week);
        }
        // Consume only horizontal drags, leaving vertical scroll to the page.
        panel.setOnTouchListener(swipe());
        for (int i=2;i<panel.getChildCount();i++) {
            LinearLayout week = (LinearLayout)panel.getChildAt(i);
            for (int j=0;j<week.getChildCount();j++) week.getChildAt(j).setOnTouchListener(swipe());
        }
        root.addView(panel);
        LinearLayout agenda=card(a);
        root.addView(agenda);
        LinearLayout bar=row(a);
        part(bar,text(a,now.equals(selected)?"오늘 일정":selected.substring(5).replace("-","월 ")+"일 일정",17,INK,true));
        Button add=button(a,"＋ 일정 추가",false);
        add.setOnClickListener(v->edit(null,false));
        bar.addView(add);
        agenda.addView(bar);
        String holiday=value(holidays,selected);
        if (!holiday.isEmpty()) agenda.addView(text(a,holiday,15,RED,true));
        if (events==null) return;
        int nEvents=0;
        for (JSONObject e:events) if (onDay(e,selected)) {
            String time=value(e,"event_time");
            if (time.length()>5) time=time.substring(0,5);
            String who=value(e,"member");
            menu(agenda,(time.isEmpty()?"종일":time)+"   "+value(e,"title")+
                (who.isEmpty() || who.equals("가족")?"":"  ·  "+who),()->edit(e,false));
            nEvents++;
        }
        if (nEvents==0 && !unavailable) agenda.addView(text(a,"등록한 일정이 없어요.",15,MUTED,false));
    }

    private void taskList(boolean unavailable) {
        LinearLayout box=card(a),heading=row(a);
        root.addView(box);
        box.addView(heading);
        Button done=button(a,showDone?"진행 중 보기":"완료 보기",false);
        done.setOnClickListener(v->{showDone=!showDone;render(false,false);});
        part(heading,done);
        Button create=button(a,"＋ 할 일",true);
        create.setOnClickListener(v->edit(null,true));
        part(heading,create);
        if (tasks==null) return;
        int n=0;
        for (JSONObject task:tasks) {
            if (task.optBoolean("completed")!=showDone) continue;
            n++;
            CheckBox check=new CheckBox(a);
            check.setChecked(showDone);
            check.setContentDescription(value(task,"title")+(showDone?" 완료 취소":" 완료"));
            LinearLayout r=row(a);
            r.addView(check,dp(a,44),dp(a,54));
            ScheduleStore source=store;
            List<JSONObject> snapshot=tasks;
            check.setOnClickListener(v->{
                check.setChecked(task.optBoolean("completed"));
                check.setEnabled(false);
                serial++;
                a.runJob(()->{ source.toggle(task,snapshot);return true; },ok->load(),err->{
                    check.setEnabled(true);a.toast("완료를 확인할 수 없어요. 다시 확인해 주세요.");load();
                });
            });
            TextView desc=text(a,value(task,"title"),16,INK,true);
            desc.setOnClickListener(v->edit(task,true));
            LinearLayout labels=stack(a);
            labels.addView(desc);
            String date=value(task,"due_date");
            labels.addView(text(a,(date.isEmpty()?"기한 없음":date)+"  ·  "+value(task,"assignee")+
                ("private".equals(value(task,"visibility"))?"  ·  나만 보기":""),13,MUTED,false));
            labels.setOnClickListener(v->edit(task,true));
            part(r,labels);
            box.addView(r);
        }
        if (n==0 && !unavailable) {
            space(box,16);
            box.addView(text(a,showDone?"완료한 할 일이 없어요.":"남은 할 일이 없어요.",15,MUTED,false));
        }
    }
    static Button date(MainActivity a,String value) {
        Button b=button(a,value.isEmpty()?"날짜 선택":value,false);
        b.setTag(value);
        b.setOnClickListener(v->{
            String date=(String)b.getTag();
            Calendar c=date.isEmpty()?Calendar.getInstance():parse(date);
            a.track(new DatePickerDialog(a,(picker,y,m,d)->{
                c.set(y,m,d);b.setTag(key(c));b.setText(key(c));
            },c.get(Calendar.YEAR),c.get(Calendar.MONTH),c.get(Calendar.DATE))).show();
        });
        return b;
    }
    private void edit(JSONObject original,boolean task) {
        LinearLayout box=card(a);
        String id=original==null?UUID.randomUUID().toString():value(original,"id");
        ScheduleStore source=store;
        EditText title=input(box,task?"할 일":"일정 이름",value(original,"title"));
        String day=original==null?(task?key(Calendar.getInstance()):selected):value(original,task?"due_date":"event_date");
        String end=value(original,"event_end_date"),t=value(original,"event_time");
        Button start=date(a,day),finish=date(a,end.isEmpty()?day:end);
        space(box,10);
        box.addView(text(a,task?"기한":"시작일 · 종료일",14,MUTED,true));
        LinearLayout dates=row(a);box.addView(dates);
        part(dates,start);
        CheckBox personal=new CheckBox(a);
        Spinner recurrence=new Spinner(a);
        Button time=button(a,t.isEmpty()?"종일":t.substring(0,Math.min(t.length(),5)),false);
        if (task) {
            Button none=button(a,"기한 없음",false);
            none.setOnClickListener(v->{start.setTag("");start.setText("날짜 선택");});
            part(dates,none);
            recurrence.setAdapter(new ArrayAdapter<>(a,android.R.layout.simple_spinner_dropdown_item,
                new String[]{"반복 없음","매일","매주","매월"}));
            recurrence.setSelection(Math.max(0,Arrays.asList(repeat).indexOf(value(original,"recurrence"))));
            box.addView(recurrence,-1,dp(a,48));
            personal.setText("나만 보기");
            personal.setChecked("private".equals(value(original,"visibility")));
            personal.setEnabled(original==null || a.session.optString("userId").equals(value(original,"created_by")));
            box.addView(personal);
        } else {
            part(dates,finish);
            space(box,8);
            LinearLayout times=row(a);box.addView(times);
            time.setOnClickListener(v->{
                String s=time.getText().toString();
                int h=s.contains(":")?Integer.parseInt(s.substring(0,2)):12;
                int m=s.contains(":")?Integer.parseInt(s.substring(3,5)):0;
                a.track(new TimePickerDialog(a,(p,x,y)->time.setText(String.format(Locale.US,"%02d:%02d",x,y)),h,m,false)).show();
            });
            part(times,time);
            for(String label:new String[]{"점심","저녁","종일"}) {
                Button b=button(a,label,false);
                b.setOnClickListener(v->time.setText(label.equals("점심")?"12:00":label.equals("저녁")?"18:00":"종일"));
                part(times,b);
            }
        }
        String member=task?"assignee":"member";
        EditText who=input(box,"담당",original==null?"가족":value(original,member));
        EditText note=input(box,"메모",value(original,"note"));
        note.setSingleLine(false); note.setMaxLines(5);
        TextView error=text(a,"",14,RED,false);
        box.addView(error);
        AlertDialog dialog=a.track(new AlertDialog.Builder(a)
            .setTitle((task?"할 일":"일정")+(original==null?" 추가":" 수정"))
            .setView(scroll(box)).setPositiveButton("저장",null).setNegativeButton("취소",null)
            .setNeutralButton(original==null?null:"삭제",null).create());
        dialog.show();
        Button save=dialog.getButton(-1),del=dialog.getButton(-3);
        ConsumerSave submit=deleting->{
            JSONObject fields=new JSONObject();
            String date=(String)start.getTag(),until=(String)finish.getTag();
            String name=title.getText().toString().trim(),person=who.getText().toString().trim();
            String memo=note.getText().toString(),hour=time.getText().toString();
            if (!deleting) {
                if (name.isEmpty()||person.isEmpty() || (task && (name.length()>80 || person.length()>20 || memo.length()>500))) {
                    error.setText("제목과 담당, 메모 길이를 확인해 주세요.");return;
                }
                try {
                    fields.put("title",name).put(member,person).put("note",memo.isEmpty()?JSONObject.NULL:memo);
                    if (task) {
                        if (date.isEmpty() && recurrence.getSelectedItemPosition()!=0) {
                            error.setText("반복할 날짜를 선택하세요.");return;
                        }
                        fields.put("due_date",date.isEmpty()?JSONObject.NULL:date)
                            .put("recurrence",repeat[recurrence.getSelectedItemPosition()])
                            .put("visibility",personal.isChecked()?"private":"family");
                        if (original==null) fields.put("completed",false);
                    } else {
                        if (date.compareTo(until)>0 && !(end.isEmpty() || end.equals(day))) {
                            error.setText("종료일을 확인해 주세요.");return;
                        }
                        fields.put("event_date",date).put("event_end_date",date.compareTo(until)>0?date:until)
                            .put("event_time","종일".equals(hour)?JSONObject.NULL:hour);
                    }
                } catch (JSONException e) { error.setText("입력값을 확인해 주세요.");return; }
            }
            save.setEnabled(false);del.setEnabled(false);
            serial++;
            a.runJob(()->source.write(task?TODOS:EVENTS,id,original,deleting?null:fields),row->{
                dialog.dismiss();
                if (!task && !deleting) selected=date;
                load();
            },e->{
                error.setText("다른 기기의 변경이나 연결을 확인해 주세요. 입력한 내용은 남아 있어요.");
                save.setEnabled(true);del.setEnabled(true);
            });
        };
        save.setOnClickListener(v->submit.save(false));
        if (original!=null) del.setOnClickListener(v->a.track(new AlertDialog.Builder(a)
            .setTitle("이 기록을 삭제할까요?").setNegativeButton("취소",null)
            .setPositiveButton("삭제",(d,w)->submit.save(true)).create()).show());
    }
    private interface ConsumerSave { void save(boolean delete); }
}
