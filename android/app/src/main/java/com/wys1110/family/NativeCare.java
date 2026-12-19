package com.wys1110.family;

import android.app.AlertDialog;
import android.app.DatePickerDialog;
import android.graphics.*;
import android.view.*;
import android.widget.*;
import java.util.*;
import org.json.*;
import static com.wys1110.family.NativeCareData.*;

final class NativeCare {
    private final NativeCareData data;
    private final MainActivity a;
    private final LinearLayout root;
    private long day=midnight(System.currentTimeMillis(),0);
    private boolean list,statsExpanded;
    private final Set<String> hidden=new HashSet<>();

    private NativeCare(NativeCareData data,LinearLayout root) {
        this.data=data;
        a=data.a;
        this.root=root;
    }

    static void publish(MainActivity a) {
        NativeCareData d=new NativeCareData(a);
        if (d.current()) a.runJob(()->d.load(""), ignored->{}, error->{});
    }

    static void show(MainActivity a,LinearLayout root) {
        NativeCareData d=new NativeCareData(a);
        if (!d.current()) {
            root.addView(Ui.text(a,"설정에서 아이를 선택해 주세요.",16,Ui.MUTED,false));
            return;
        }
        TextView status=Ui.text(a,"돌봄 기록을 불러오고 있어요.",15,Ui.MUTED,false);
        root.addView(status);
        a.runJob(()->d.load(""), loaded->{
            if (d.current() && status.getParent()==root) {
                root.removeView(status);
                LinearLayout body=Ui.stack(a);
                root.addView(body);
                new NativeCare(loaded,body).render();
            }
        },e->{
            status.setText("기록을 불러오지 못했어요. 눌러서 다시 시도하세요.");
            status.setOnClickListener(v->a.refresh());
        });
    }

    static void quick(MainActivity a,String action) {
        NativeCareData d=new NativeCareData(a);
        if (!d.current()) { toast(a,"설정에서 아이를 선택해 주세요."); return; }
        if (action.equals("diaper")) { new NativeCare(d,null).edit("기저귀",null); return; }
        AlertDialog wait=a.track(new AlertDialog.Builder(a).setMessage("최근 기록 확인 중…").create());
        wait.show();
        a.runJob(()->d.load(action), loaded->{
            if (!wait.isShowing()) return;
            wait.dismiss();
            if (!d.current()) return;
            NativeCare c=new NativeCare(loaded,null);
            switch(action) {
                case "feed" -> c.chooseFeed();
                case "sleep" -> c.sleepOptions();
            }
        },e->{
            if (wait.isShowing()) { wait.dismiss(); toast(a,"최신 기록을 확인하지 못했어요. 다시 시도해 주세요."); }
        });
    }

    static void toast(MainActivity a,String msg) {
        Toast.makeText(a,msg,Toast.LENGTH_LONG).show();
    }

    private void chooseFeed() {
        String[] options={"분유","직수","유축모유","이유식","약"};
        a.track(new AlertDialog.Builder(a).setTitle("수유 · 이유식 · 약")
            .setItems(options,(dialog,i)->edit(options[i],null)).create()).show();
    }

    private void edit(String kind,Item old) {
        if (data.current()) new NativeCareEditor(data,kind,old).show();
    }

    private void sleepOptions() {
        String[] options={data.active==null ? "지금 수면 시작" : "지금 수면 종료","직접 입력"};
        a.track(new AlertDialog.Builder(a).setTitle(data.active==null ? "수면" : fmt(data.started,"MM.dd HH:mm")+"부터 수면 중")
            .setItems(options,(dialog,i)->{
                if (i==1) { edit("수면",null); return; }
                boolean start=data.active==null;
                String id=start ? CareActions.uuid() : value(data.active,"id");
                a.runJob(()->{
                    if (!data.current()) throw new IllegalStateException();
                    JSONObject body=new JSONObject().put("p_action",start ? "start" : "stop").put("p_session_id",id)
                        .put("p_baby_id",data.baby).put("p_household_id",data.home);
                    JSONObject response=(JSONObject)data.api.request("POST","/rest/v1/rpc/change_family_sleep",body);
                    JSONObject s=response.getJSONObject("session");
                    return id.equals(s.getString("id")) && data.home.equals(s.getString("household_id"))
                        && data.baby.equals(s.getString("baby_id")) && start==s.isNull("ended_at") && s.isNull("cancelled_at");
                },ok->{
                    if (!data.current()) return;
                    toast(a,ok ? (start ? "수면을 시작했어요." : "수면을 종료했어요.") : "최신 수면 상태를 확인해 주세요.");
                    a.careChanged();
                },e->{
                    if (data.current()) { toast(a,"수면 상태를 다시 확인해 주세요."); a.careChanged(); }
                });
            }).create()).show();
    }

    private TextView label(LinearLayout parent,String title,int size,boolean bold) {
        TextView v=Ui.text(a,title,size,bold ? Ui.INK : Ui.MUTED,bold);
        v.setPadding(0,Ui.dp(a,6),0,Ui.dp(a,6));
        parent.addView(v);
        return v;
    }

    static Button option(LinearLayout row,String title,boolean selected,Runnable click) {
        Button b=Ui.button(row.getContext(),title,selected);
        b.setPadding(Ui.dp(row.getContext(),3),0,Ui.dp(row.getContext(),3),0);
        b.setOnClickListener(v->click.run());
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);
        lp.setMargins(3,2,3,2);
        row.addView(b,lp);
        return b;
    }

    private LinearLayout row(LinearLayout parent) {
        LinearLayout row=Ui.row(a);
        parent.addView(row);
        return row;
    }

    private void render() {
        root.removeAllViews();
        LinearLayout profile=Ui.card(a);
        root.addView(profile);
        if (data.cover!=null) {
            ImageView image=new ImageView(a);
            image.setScaleType(ImageView.ScaleType.CENTER_CROP);
            image.setImageBitmap(data.cover);
            image.setContentDescription("성장 사진 변경");
            image.setOnClickListener(v->NativeProfile.photo(a));
            image.setOutlineProvider(new ViewOutlineProvider() {
                @Override public void getOutline(View v, Outline outline) {
                    outline.setRoundRect(0,0,v.getWidth(),v.getHeight(),Ui.dp(a,14));
                }
            });
            image.setClipToOutline(true);
            profile.addView(image,-1,Ui.dp(a,158));
        }
        LinearLayout identity=row(profile);
        Ui.part(identity,Ui.text(a,data.name+(data.age()<0 ? "" : "   D+"+data.age()),20,Ui.INK,true));
        Button picture=Ui.button(a,"사진 변경",false);
        picture.setContentDescription("성장 사진 변경");
        picture.setOnClickListener(v->NativeProfile.photo(a));
        identity.addView(picture);
        if (data.active!=null) {
            Button ongoing=Ui.button(a,fmt(data.started,"HH:mm")+"부터 수면 중  ·  종료",true);
            ongoing.setOnClickListener(v->sleepOptions());
            profile.addView(ongoing);
        }
        LinearLayout card=Ui.card(a);
        root.addView(card);
        label(card,"돌봄 패턴",18,true);
        LinearLayout mode=row(card);
        option(mode,"시계",!list,()->{list=false;render();});
        option(mode,"목록",list,()->{list=true;render();});
        option(mode,"필터",!hidden.isEmpty(),this::filter);
        LinearLayout navigation=row(card);
        option(navigation,"이전",false,()->{day=midnight(day,-1);render();});
        boolean isToday=day==midnight(System.currentTimeMillis(),0);
        option(navigation,fmt(day,"M.d")+(isToday?" 오늘":""),false,this::pickDay);
        if (!isToday) option(navigation,"오늘",false,()->{day=midnight(System.currentTimeMillis(),0);render();});
        option(navigation,"다음",false,()->{day=midnight(day,1);render();})
            .setEnabled(day<midnight(System.currentTimeMillis(),0));
        long until=midnight(day,1);
        List<Item> visible=new ArrayList<>();
        Map<Long,List<String>> medications=new HashMap<>();
        for (Item i:data.items) if (i.at<until && (i.at>=day || i.end>day) && !hidden.contains(i.kind)) {
            if (i.kind.equals("약") && !i.row.isNull("entry_time")) {
                List<String> names=medications.computeIfAbsent(i.at,key->new ArrayList<>());
                names.add(NativeCareEditor.medicineName(i.row));
                if (names.size()>1) continue;
            }
            visible.add(i);
        }
        if (!list) card.addView(new Dial(visible,until),-1,Ui.dp(a,286));
        label(card,data.totals(day,until).display(),14,true);
        LinearLayout times=Ui.stack(a);
        if (!list && !visible.isEmpty()) {
            times.setVisibility(View.GONE);
            Button toggle=Ui.button(a,"시간별 기록  "+visible.size(),false);
            toggle.setOnClickListener(v->times.setVisibility(times.getVisibility()==View.VISIBLE ? View.GONE : View.VISIBLE));
            card.addView(toggle);
        }
        card.addView(times);
        if (visible.isEmpty()) label(card,"표시할 기록이 없어요.",14,false);
        for (Item i:visible) {
            String time=i.row.isNull("entry_time") ? "시간 미정" : fmt(i.at,i.at<day ? "MM.dd HH:mm" : "HH:mm");
            String detail=i.kind.equals("약") && !i.row.isNull("entry_time") && medications.get(i.at).size()>1
                ? "약 복용  "+android.text.TextUtils.join(" · ",medications.get(i.at)) : i.detail();
            TextView line=label(times,time+"    "+detail,15,false);
            line.setMinHeight(Ui.dp(a,48));
            line.setGravity(Gravity.CENTER_VERTICAL);
            line.setOnClickListener(v->edit(i.kind,i));
        }
        LinearLayout shell=Ui.card(a);
        root.addView(shell);
        Button toggle=Ui.button(a,statsExpanded ? "아기 통계  ▴" : "아기 통계  ▾",false);
        shell.addView(toggle);
        LinearLayout stats=Ui.stack(a);
        shell.addView(stats);
        Runnable updateStats=()->{
            stats.setVisibility(statsExpanded ? View.VISIBLE : View.GONE);
            toggle.setText(statsExpanded ? "아기 통계  ▴" : "아기 통계  ▾");
            if (statsExpanded && stats.getChildCount()==0) statistics(stats,until);
        };
        toggle.setOnClickListener(v->{statsExpanded=!statsExpanded;updateStats.run();});
        updateStats.run();
        LinearLayout metrics=Ui.card(a);
        root.addView(metrics);
        label(metrics,"최근 성장 측정",18,true);
        for (int j=0;j<3;j++) {
            for (Item i:data.items) if (!i.row.isNull(METRICS[j])) {
                TextView reading=label(metrics,LABELS[j]+"   "+value(i.row,METRICS[j])+UNITS[j]+"     "+fmt(i.at,"yyyy.MM.dd"),15,false);
                reading.setOnClickListener(v->edit(i.kind,i));
                break;
            }
        }
        NativeGrowthChart.add(a,metrics,data.items);
        Button add=Ui.button(a,"측정 기록 추가",false);
        add.setOnClickListener(v->edit("측정",null));
        metrics.addView(add);
    }

    private void statistics(LinearLayout stats,long until) {
        LinearLayout choices=row(stats);
        TextView totals=Ui.text(a,"",15,Ui.INK,false);
        stats.addView(totals);
        LinearLayout graph=Ui.stack(a);
        stats.addView(graph);
        for (int days:new int[]{7,14,30}) {
            Runnable update=()->{
                long start=midnight(day,1-days);
                drawStats(graph,start,days);
                totals.setText(fmt(start,"MM.dd")+" – "+fmt(day,"MM.dd")+" 합계\n"+data.totals(start,until).display()+
                    "\n\n이전 "+days+"일 합계\n"+data.totals(midnight(start,-days),start).display());
            };
            option(choices,days+"일",false,update);
            if (days==7) update.run();
        }
    }

    private void drawStats(LinearLayout graph,long start,int days) {
        graph.removeAllViews();
        String[] metrics={"분유 (mL)","직수 (분)","유축모유 (mL)","수면 (분)","이유식 (회)","기저귀 (회)"};
        Spinner selector=new Spinner(a);
        selector.setAdapter(new ArrayAdapter<>(a,android.R.layout.simple_spinner_dropdown_item,metrics));
        graph.addView(selector,-1,Ui.dp(a,48));
        LinearLayout bars=Ui.row(a);
        bars.setGravity(Gravity.BOTTOM);
        graph.addView(bars,-1,Ui.dp(a,114));
        TextView caption=label(graph,"",14,false);
        int[][] series=new int[days][];
        for (int i=0;i<days;i++) {
            Totals t=data.totals(midnight(start,i),midnight(start,i+1));
            series[i]=new int[]{t.formula,t.breast,t.pumped,t.sleep,t.meals,t.diaper};
        }
        selector.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            public void onNothingSelected(AdapterView<?> parent) {}
            public void onItemSelected(AdapterView<?> parent,View v,int index,long id) {
                bars.removeAllViews();
                int peak=1;
                for (int[] row:series) peak=Math.max(peak,row[index]);
                for (int i=0;i<days;i++) {
                    int n=series[i][index];
                    String description=fmt(midnight(start,i),"MM.dd")+"   "+metrics[index]+"   "+n;
                    View bar=new View(a);
                    bar.setContentDescription(description);
                    bar.setBackground(Ui.fill(a,n==0 ? Ui.LILAC : Ui.PURPLE,4));
                    bar.setOnClickListener(view->caption.setText(description));
                    LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,Ui.dp(a,Math.max(3,110f*n/peak)),1);
                    lp.setMargins(2,0,2,0);
                    bars.addView(bar,lp);
                    if (i==days-1) caption.setText(description);
                }
            }
        });
    }

    private void pickDay() {
        Calendar c=Calendar.getInstance();
        c.setTimeInMillis(day);
        DatePickerDialog picker=a.track(new DatePickerDialog(a,(v,y,m,d)->{
            c.set(y,m,d);
            day=c.getTimeInMillis();
            render();
        },c.get(Calendar.YEAR),c.get(Calendar.MONTH),c.get(Calendar.DATE)));
        picker.getDatePicker().setMaxDate(System.currentTimeMillis());
        picker.show();
    }

    private void filter() {
        String[] kinds={"수면","분유","직수","유축모유","이유식","기저귀","약","측정","건강·병원","놀이","첫 순간","기타"};
        boolean[] enabled=new boolean[kinds.length];
        for (int j=0;j<kinds.length;j++) enabled[j]=!hidden.contains(kinds[j]);
        a.track(new AlertDialog.Builder(a).setTitle("표시할 기록")
            .setMultiChoiceItems(kinds,enabled,(d,i,on)->enabled[i]=on)
            .setPositiveButton("적용",(d,i)->{
                hidden.clear();
                for (int k=0;k<kinds.length;k++) if (!enabled[k]) hidden.add(kinds[k]);
                render();
            }).setNeutralButton("전체 표시",(d,i)->{hidden.clear(); render();}).create()).show();
    }

    private final class Dial extends View {
        final List<Item> items;
        final long until;
        final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
        final Map<Item,PointF> points=new LinkedHashMap<>();
        Item selected;
        Dial(List<Item> items,long until) {
            super(NativeCare.this.a);
            this.items=items;
            this.until=until;
            setContentDescription("24시간 돌봄 시계. 시간별 기록에서도 수정할 수 있어요.");
            setClickable(true);
        }
        float angle(long at) { return 360f*(at-day)/(until-day)-90; }
        void band(Canvas canvas,RectF circle,long start,long end,int color) {
            paint.setColor(color);
            paint.setStyle(Paint.Style.STROKE);
            float begin=angle(Math.max(start,day));
            canvas.drawArc(circle,begin,angle(Math.min(end,until))-begin,false,paint);
        }
        private String glyph(String kind) {
            return switch (kind) {
                case "분유","유축모유" -> "🍼";
                case "직수" -> "🤱";
                case "이유식" -> "🥣";
                case "기저귀" -> "🧷";
                case "약" -> "💊";
                case "수면" -> "🌙";
                case "측정" -> "📏";
                case "건강·병원" -> "🩺";
                case "첫 순간" -> "📷";
                default -> "⭐";
            };
        }
        @Override protected void onDraw(Canvas canvas) {
            float x=getWidth()/2f,y=getHeight()/2f,r=Math.min(x,y)*.673f;
            RectF circle=new RectF(x-r,y-r,x+r,y+r);
            paint.setStrokeWidth(r*.59f);
            paint.setShader(new LinearGradient(x,y-r,x,y+r,0xffe6e4fd,0xffffefcc,Shader.TileMode.CLAMP));
            band(canvas,circle,day,until,Ui.LILAC);
            paint.setShader(null);
            long now=System.currentTimeMillis();
            boolean sleeping=!hidden.contains("수면") && data.started>0 && data.started<until && now>day;
            if (sleeping) band(canvas,circle,data.started,now,0xff8974c7);
            for (Item i:items) {
                if (!i.row.isNull("entry_time") && i.end>i.at)
                    band(canvas,circle,i.at,i.end,i.kind.equals("수면")?0xff8974c7:0xffca6086);
            }
            paint.setStyle(Paint.Style.FILL);
            paint.setTextAlign(Paint.Align.CENTER);
            paint.setColor(Ui.MUTED);
            paint.setTextSize(r*.148f);
            for(int h=0;h<24;h+=6) {
                double t=Math.toRadians(h*15-90);
                canvas.drawText(String.format(Locale.US,"%02d",h),x+r*1.383f*(float)Math.cos(t),y+r*(1.38f*(float)Math.sin(t)+.05f),paint);
            }
            if (day<=now && now<until) {
                double t=Math.toRadians(angle(now));
                paint.setColor(0xffbc771d);
                paint.setStrokeWidth(Ui.dp(a,1));
                float cos=(float)Math.cos(t),sin=(float)Math.sin(t);
                canvas.drawLine(x+r*.7f*cos,y+r*.7f*sin,x+r*1.29f*cos,y+r*1.29f*sin,paint);
                canvas.drawCircle(x+r*1.29f*cos,y+r*1.29f*sin,r*.035f,paint);
            }
            points.clear();
            float size=r*(items.size()>24 ? .112f : .138f);
            for (Item i:items) {
                if (i.row.isNull("entry_time")) continue;
                float angle=angle(Math.max(i.at,day));
                PointF p=null;
                // Prefer the recorded minute, alternating inside/outside for nearby events.
                for (int slot=0;slot<33;slot++) {
                    int side=slot/3;
                    double t=Math.toRadians(angle+(side%2==0?1:-1)*((side+1)/2)*9);
                    float ring=r*(slot%3==0?1:slot%3==1?.79f:1.21f);
                    p=new PointF(x+ring*(float)Math.cos(t),y+ring*(float)Math.sin(t));
                    boolean overlap=false;
                    for (PointF other:points.values()) if (Math.hypot(other.x-p.x,other.y-p.y)<size*1.86) { overlap=true; break; }
                    if (!overlap) break;
                }
                points.put(i,p);
                paint.setColor(i==selected?Ui.PURPLE:Color.WHITE);
                canvas.drawCircle(p.x,p.y,size*(i==selected?1.16f:1),paint);
                paint.setColor(i==selected?Color.WHITE:Ui.INK);
                paint.setTextSize(size*1.42f);
                String symbol=i.kind.equals("기저귀") && value(i.row,"diaper_kind").contains("대변")?"💩":glyph(i.kind);
                canvas.drawText(symbol,p.x,p.y-(paint.ascent()+paint.descent())/2,paint);
            }
            paint.setTextSize(r*.17f);
            paint.setColor(0xff95622c);
            canvas.drawText("☾",x,y-r*.405f,paint);
            canvas.drawText("☀",x,y+r*.535f,paint);
            paint.setColor(Ui.MUTED);
            paint.setTextSize(r*.145f);
            canvas.drawText(selected==null ? (sleeping?"수면 중":"이모지를 눌러") : fmt(selected.at,"HH:mm")+" · 수정",x,y-r*.07f,paint);
            paint.setColor(Ui.INK);
            String title=selected==null ? (sleeping?fmt(data.started,"HH:mm")+" 시작":"기록 보기") : selected.detail();
            paint.setTextSize(r*.20f);
            if (paint.measureText(title)>r*1.15f) paint.setTextSize(r*.145f);
            title=android.text.TextUtils.ellipsize(title,new android.text.TextPaint(paint),r*1.17f,android.text.TextUtils.TruncateAt.END).toString();
            canvas.drawText(title,x,y+r*.207f,paint);
            if(sleeping) postInvalidateDelayed(60000);
        }
        @Override public boolean onTouchEvent(MotionEvent event) {
            if (event.getAction()==MotionEvent.ACTION_UP) {
                float x=event.getX(),y=event.getY();
                if (selected!=null && Math.hypot(x-getWidth()/2f,y-getHeight()/2f)<Math.min(getHeight(),getWidth())*.2f) return performClick();
                double distance=Ui.dp(a,24);
                Item nearest=null;
                for (Map.Entry<Item,PointF> e:points.entrySet()) {
                    double d=Math.hypot(e.getValue().x-x,e.getValue().y-y);
                    if (d<distance) { nearest=e.getKey(); distance=d; }
                }
                if (nearest!=null && nearest==selected) return performClick();
                selected=nearest;
                invalidate();
            }
            return true;
        }
        @Override public boolean performClick() {
            super.performClick();
            if (selected!=null) edit(selected.kind,selected);
            return true;
        }
    }
}
