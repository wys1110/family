package com.wys1110.family;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.*;

final class Ui {
    static final int INK = 0xff242134, MUTED = 0xff676277, PURPLE = 0xff6748b8,
        LILAC = 0xffefebfc, PAGE = 0xfff6f5fc, RED = 0xffb44054;
    static int dp(Context c, float n) {
        return Math.round(n * c.getResources().getDisplayMetrics().density);
    }
    static GradientDrawable fill(Context c, int color, float radius) {
        GradientDrawable d = new GradientDrawable();
        d.setCornerRadius(dp(c, radius));
        d.setColor(color);
        return d;
    }
    static void surface(View v, int color, float radius) {
        v.setBackground(new RippleDrawable(ColorStateList.valueOf(0x256548ac),
            fill(v.getContext(), color, radius), fill(v.getContext(), Color.WHITE, radius)));
    }
    static TextView text(Context c, String label, int sp, int color, boolean bold) {
        TextView t = new TextView(c);
        t.setText(label);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        t.setIncludeFontPadding(false);
        t.setGravity(Gravity.CENTER_VERTICAL);
        t.setLineSpacing(dp(c, 2), 1);
        return t;
    }
    static Button button(Context c, String title, boolean primary) {
        Button b = new Button(c);
        b.setAllCaps(false);
        b.setText(title);
        b.setTextSize(15);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setTextColor(primary ? Color.WHITE : PURPLE);
        b.setMinimumWidth(0);
        b.setMinWidth(0);
        b.setMinHeight(dp(c, 46));
        b.setMinimumHeight(dp(c, 46));
        b.setPadding(dp(c,8),dp(c,8),dp(c,8),dp(c,8));
        b.setStateListAnimator(null);
        b.setBackgroundTintList(null);
        surface(b, primary ? PURPLE : LILAC, 14);
        return b;
    }
    static LinearLayout stack(Context c) {
        LinearLayout v = new LinearLayout(c);
        v.setOrientation(LinearLayout.VERTICAL);
        return v;
    }
    static LinearLayout row(Context c) {
        LinearLayout r = new LinearLayout(c);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setBaselineAligned(false);
        return r;
    }
    static LinearLayout card(Context c) {
        LinearLayout box = stack(c);
        box.setBackground(fill(c, Color.WHITE, 20));
        int p = dp(c,16);
        box.setPadding(p,p,p,p);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.bottomMargin = dp(c,12);
        box.setLayoutParams(lp);
        return box;
    }
    static void space(LinearLayout row, int h) {
        row.addView(new Space(row.getContext()), 1, dp(row.getContext(),h));
    }
    static void part(LinearLayout row, View v) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0,-2,1);
        if (row.getChildCount() != 0) p.setMarginStart(dp(row.getContext(),5));
        row.addView(v,p);
    }
    static EditText input(LinearLayout root, String hint, String text) {
        Context c = root.getContext();
        TextView label = text(c,hint,13,MUTED,true);
        space(root,12);
        root.addView(label);
        space(root,5);
        EditText f = new EditText(c);
        f.setHint(hint);
        f.setText(text);
        f.setTextSize(16);
        f.setTextColor(INK);
        f.setHintTextColor(MUTED);
        f.setSingleLine(true);
        f.setBackground(fill(c, PAGE, 12));
        f.setPadding(dp(c,12),dp(c,10),dp(c,12),dp(c,10));
        f.setMinimumHeight(dp(c,48));
        f.setSaveEnabled(false);
        f.setId(View.generateViewId());
        label.setLabelFor(f.getId());
        root.addView(f,-1,-2);
        return f;
    }
    static TextView menu(LinearLayout root, String title, Runnable click) {
        Context c = root.getContext();
        TextView link = text(c,title,16,INK,false);
        link.setMinHeight(dp(c,52));
        link.setPadding(dp(c,4),dp(c,8),dp(c,4),dp(c,8));
        link.setOnClickListener(v -> click.run());
        surface(link, Color.WHITE,10);
        link.setCompoundDrawablesRelativeWithIntrinsicBounds(0,0,R.drawable.native_next,0);
        root.addView(link,-1,-2);
        return link;
    }
    static TextView title(LinearLayout box, String title) {
        TextView t = text(box.getContext(), title, 18, INK, true);
        box.addView(t);
        space(box,8);
        return t;
    }
    static ScrollView scroll(LinearLayout body) {
        ScrollView v = new ScrollView(body.getContext());
        v.addView(body);
        return v;
    }
}
