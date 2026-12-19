package com.wys1110.family;

import android.graphics.*;
import android.view.*;
import android.widget.*;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.*;
import static com.wys1110.family.NativeCareData.*;
import static com.wys1110.family.Ui.*;

final class NativeGrowthChart extends View {
    private static final int[] COLORS={0xffb53d68,0xff2766a6,0xff397931};
    private static final int WINDOW=90;
    private final List<Item> records;
    private final int first;
    private final double[] fractions;
    private final float density;
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final DecimalFormat format=new DecimalFormat("0.##",DecimalFormatSymbols.getInstance(Locale.US));
    private final Button[] keys=new Button[3];
    private final Button previous,next;
    private final TextView caption;
    private final String[] dates;
    private final double[][] scales=new double[2][];
    private int selected,focus=-1;

    static void add(MainActivity a,LinearLayout box,List<Item> items) {
        List<Item> records=new ArrayList<>();
        for (Item item:items) {
            for (String metric:METRICS) if (item.row.optDouble(metric)>0) {
                records.add(item);
                break;
            }
        }
        if (records.isEmpty()) {
            box.addView(text(a,"첫 측정값을 기록하면 변화 그래프가 여기에 표시돼요.",14,MUTED,false));
            return;
        }
        records.sort(Comparator.comparingLong(item->item.at));
        new NativeGrowthChart(a,box,records);
    }

    private NativeGrowthChart(MainActivity a,LinearLayout box,List<Item> records) {
        super(a);
        this.records=records;
        first=Math.max(0,records.size()-WINDOW);
        density=getResources().getDisplayMetrics().density;
        int last=records.size()-1;
        long[] days=new long[records.size()-first];
        dates=new String[days.length];
        String pattern=midnight(records.get(first).at,0)==midnight(records.get(last).at,0) ? "HH:mm"
            : fmt(records.get(first).at,"yyyy").equals(fmt(records.get(last).at,"yyyy")) ? "MM.dd" : "yy.MM.dd";
        double[] low={Double.POSITIVE_INFINITY,Double.POSITIVE_INFINITY},high={0,0};
        for (int i=first;i<=last;i++) {
            Item item=records.get(i);
            days[i-first]=localDay(item.at);
            dates[i-first]=fmt(item.at,pattern);
            for (int j=0;j<3;j++) {
                double n=item.row.optDouble(METRICS[j]);
                if (!(n>0)) continue;
                int axis=j%2;
                low[axis]=Math.min(low[axis],n);
                high[axis]=Math.max(high[axis],n);
            }
        }
        fractions=positions(days);
        for (int j=0;j<2;j++) if (high[j]>0) scales[j]=axis(low[j],high[j],j==1);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        box.addView(this,-1,dp(a,202));
        LinearLayout legend=row(a);
        box.addView(legend);
        for (int j=0;j<3;j++) {
            int metric=j;
            Button key=button(a,LABELS[j],false);
            key.setTextColor(COLORS[j]);
            key.setTextSize(13);
            key.setPadding(0,dp(a,6),0,dp(a,6));
            key.setOnClickListener(v->{focus=focus==metric ? -1 : metric;select(selected);});
            keys[j]=key;
            part(legend,key);
        }
        LinearLayout slider=row(a);
        space(box,8);
        box.addView(slider);
        previous=button(a,"‹",false);
        previous.setContentDescription("이전 측정");
        previous.setOnClickListener(v->select(selected-1));
        slider.addView(previous,dp(a,48),dp(a,48));
        caption=text(a,"",14,INK,true);
        caption.setGravity(Gravity.CENTER);
        caption.setAccessibilityLiveRegion(ACCESSIBILITY_LIVE_REGION_POLITE);
        part(slider,caption);
        next=button(a,"›",false);
        next.setContentDescription("다음 측정");
        next.setOnClickListener(v->select(selected+1));
        slider.addView(next,dp(a,48),dp(a,48));
        space(box,8);
        box.addView(text(a,"각 항목은 직전 측정값과 비교해요. 점선은 중간에 측정하지 않은 항목이에요.",12,MUTED,false));
        Button edit=button(a,"선택한 기록 수정",false);
        edit.setOnClickListener(v->{
            Item item=records.get(selected);
            NativeCareData data=new NativeCareData(a);
            if (data.current() && data.home.equals(item.row.optString("household_id"))
                && data.baby.equals(item.row.optString("baby_id")))
                new NativeCareEditor(data,item.kind,item).show();
        });
        space(box,8);
        box.addView(edit);
        select(last);
    }

    private static long localDay(long at) {
        return Math.floorDiv(at+TimeZone.getDefault().getOffset(at),86400000L);
    }

    static double[] positions(long[] days) {
        int last=days.length-1,repeats=0;
        for (int i=1;i<=last;i++) if (days[i]==days[i-1]) repeats++;
        long span=days[last]-days[0];
        double gap=Math.min(.06,(span==0 ? 1d : .5)/Math.max(1,repeats));
        double width=1-repeats*gap,offset=0;
        double[] x=new double[days.length];
        for (int i=0;i<=last;i++) {
            if (i>0 && days[i]==days[i-1]) offset+=gap;
            x[i]=offset+width*(span==0 ? .5 : (days[i]-days[0])/(double)span);
        }
        return x;
    }

    // Both centimeter series share the left scale. Kilograms have a separate right scale.
    static double[] axis(double low,double high,boolean kg) {
        for (double step:new double[]{kg ? .25 : .5,.5,1,2,2.5,5,10,20,25,50,100}) {
            double bottom=Math.max(0,Math.min(Math.floor(low/step),Math.round((low+high)/(2*step)-2)))*step;
            if (bottom+step*4>=high) return new double[]{bottom,step};
        }
        return new double[]{0,Math.ceil(high/4)};
    }

    static int nearest(double[] positions,double fraction) {
        int i=Arrays.binarySearch(positions,fraction);
        if (i>=0) return i;
        int right=-i-1;
        if (right==0) return 0;
        if (right==positions.length) return right-1;
        return fraction-positions[right-1]<positions[right]-fraction ? right-1 : right;
    }

    private void select(int index) {
        if (index<first || index>=records.size()) return;
        selected=index;
        previous.setEnabled(index>first);
        next.setEnabled(index+1<records.size());
        Item item=records.get(index);
        caption.setText(fmt(item.at,item.row.isNull("entry_time") ? "yyyy.MM.dd" : "yyyy.MM.dd  HH:mm"));
        for (int j=0;j<3;j++) {
            double n=item.row.optDouble(METRICS[j]);
            String reading=n>0 ? format.format(n)+UNITS[j] : "미측정";
            String delta="—";
            if (n>0) for (int i=index-1;i>=0;i--) {
                double prior=records.get(i).row.optDouble(METRICS[j]);
                if (!(prior>0)) continue;
                double scale=j==1 ? 100 : 10;
                double change=(Math.round(n*scale)-Math.round(prior*scale))/scale;
                delta=(change>0 ? "+" : "")+format.format(change)+UNITS[j];
                break;
            }
            keys[j].setText(LABELS[j]+"\n"+reading+"\n"+delta);
            keys[j].setSelected(focus==j);
            keys[j].setContentDescription(LABELS[j]+" "+reading+", 직전 대비 "+delta+", 강조 전환");
            surface(keys[j],focus==j ? 0xffe9e4fa : 0xfff7f7fa,12);
        }
        invalidate();
    }

    private float x(int index) {
        return 38*density+(float)fractions[index-first]*(getWidth()-76*density);
    }

    @Override public boolean onTouchEvent(MotionEvent e) {
        int action=e.getActionMasked();
        if (action==MotionEvent.ACTION_DOWN || action==MotionEvent.ACTION_MOVE || action==MotionEvent.ACTION_UP) {
            int index=first+nearest(fractions,(e.getX()-38*density)/Math.max(1,getWidth()-76*density));
            if (selected!=index) select(index);
            if (action==MotionEvent.ACTION_UP) performClick();
        }
        return true;
    }

    @Override public boolean performClick() {
        super.performClick();
        return true;
    }

    @Override protected void onDraw(Canvas canvas) {
        float left=38*density,right=getWidth()-left,bottom=getHeight()-26*density,top=25*density;
        if (right<=left) return;
        float step=(bottom-top)/4;
        paint.setTextSize(11*density);
        paint.setTextAlign(Paint.Align.CENTER);
        paint.setColor(0xffe1ddeb);
        paint.setStrokeWidth(density);
        for (int j=0;j<5;j++) canvas.drawLine(left,bottom-step*j,right,bottom-step*j,paint);
        paint.setColor(PURPLE);
        canvas.drawLine(x(selected),top,x(selected),bottom,paint);
        for (int axis=0;axis<2;axis++) {
            double[] range=scales[axis];
            if (range==null) continue;
            float side=axis==0 ? left/2 : right+left/2;
            paint.setColor(axis==0 ? MUTED : COLORS[1]);
            canvas.drawText(UNITS[axis],side,12*density,paint);
            for (int j=0;j<5;j++) canvas.drawText(format.format(range[0]+j*range[1]),side,bottom-j*step+4*density,paint);
        }
        float previousX=-Float.MAX_VALUE;
        int last=records.size()-1;
        paint.setColor(MUTED);
        for (int i=first;i<=last;i++) {
            float spacing=paint.measureText(dates[i-first])+12*density;
            if (i!=last && (x(i)-previousX<spacing || x(last)-x(i)<spacing)) continue;
            canvas.drawText(dates[i-first],x(i),bottom+18*density,paint);
            previousX=x(i);
        }
        for (int j=0;j<3;j++) {
            double[] range=scales[j%2];
            if (range==null) continue;
            int prior=-1;
            float py=0;
            paint.setColor(COLORS[j]);
            paint.setAlpha(focus<0 || focus==j ? 255 : 52);
            paint.setStrokeWidth((focus==j ? 3.5f : 2.5f)*density);
            for (int i=first;i<=last;i++) {
                double value=records.get(i).row.optDouble(METRICS[j]);
                if (!(value>0)) continue;
                float y=bottom-(float)((value-range[0])/range[1])*step;
                if (prior>=0) {
                    if (prior+1<i) paint.setPathEffect(new DashPathEffect(new float[]{4*density,5*density},0));
                    canvas.drawLine(x(prior),py,x(i),y,paint);
                    paint.setPathEffect(null);
                }
                if (i==selected || fractions.length<=32 || prior<0) canvas.drawCircle(x(i),y,(i==selected ? 5 : 3)*density,paint);
                prior=i;
                py=y;
            }
        }
    }
}
