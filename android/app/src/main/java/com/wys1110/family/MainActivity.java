package com.wys1110.family;

import android.app.Dialog;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.*;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.*;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.concurrent.*;
import java.util.function.Consumer;
import org.json.JSONObject;
import static com.wys1110.family.Ui.*;

public class MainActivity extends AppCompatActivity {
    private static final String[] LABELS = {"오늘","성장","육아일기","설정","관리"};
    private static final int[] ICONS = { R.drawable.native_today, R.drawable.native_growth,
        R.drawable.native_diary, R.drawable.native_settings, R.drawable.native_admin };
    private final AppUpdate updates = new AppUpdate();
    private final ExecutorService workers = Executors.newFixedThreadPool(3);
    private final ArrayList<WeakReference<Dialog>> dialogs = new ArrayList<>();
    private LinearLayout window;
    private int tab, generation, request;
    private boolean returning, checking;
    NativeApi api;
    JSONObject session;
    final NativeToday today = new NativeToday();

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        window = stack(this);
        window.setBackgroundColor(PAGE);
        setContentView(window);
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), window);
        bars.setAppearanceLightStatusBars(true);
        bars.setAppearanceLightNavigationBars(true);
        ViewCompat.setOnApplyWindowInsetsListener(window, (v,insets) -> {
            Insets safe = insets.getInsets(WindowInsetsCompat.Type.systemBars() |
                WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(safe.left,safe.top,safe.right,safe.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                if (tab != 0 && session != null && !session.optString("familyId").isEmpty()) navigate(0);
                else moveTaskToBack(true);
            }
        });
        api = new NativeApi(this);
        if (state != null) tab = Math.max(0, Math.min(4, state.getInt("section",0)));
        startApp();
    }
    ScheduleStore scheduleStore() { return new ScheduleStore(api::request,session); }
    void checkNewVersion() { updates.check(this); }
    void startApp() {
        loading();
        if (!route(getIntent())) reload();
    }

    private boolean route(Intent intent) {
        Uri uri = intent == null ? null : intent.getData();
        if (uri == null) return false;
        setIntent(new Intent(this, MainActivity.class));
        if (NativeLogin.callback(this,uri)) return true;
        if ("com.wys1110.family".equals(uri.getScheme()) && "care-widget".equals(uri.getHost())
                && "/clock".equals(uri.getPath()) && uri.getQueryParameter("scope") != null
                && uri.getQueryParameter("scope").equals(CareWidgetPlugin.store(this).getString("scope",null))) tab = 1;
        return false;
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        returning = false;
        if (!route(intent)) reload();
    }
    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putInt("section",tab);
    }
    @Override public void onResume() {
        super.onResume();
        checkNewVersion();
        if (returning && session != null && !checking) restore(true);
        returning = false;
    }
    private void maskPrivateViews(boolean hidden) {
        float alpha = hidden ? 0f : 1f;
        window.setAlpha(alpha);
        for (WeakReference<Dialog> ref : dialogs) {
            Dialog d = ref.get();
            if (d != null && d.isShowing() && d.getWindow() != null) d.getWindow().getDecorView().setAlpha(alpha);
        }
    }
    @Override protected void onStop() {
        returning = true;
        if (session != null && (tab == 2 || tab == 4 || hasDialog())) maskPrivateViews(true);
        super.onStop();
    }
    @Override protected void onDestroy() {
        request++;
        clearScope();
        updates.dismiss();
        workers.shutdownNow();
        super.onDestroy();
    }
    void careChanged() { if (tab == 1) refresh(); else NativeCare.publish(this); }
    void checkAppUpdate() { updates.check(this,true); }
    void toast(String s) { Toast.makeText(this,s,Toast.LENGTH_SHORT).show(); }
    <T extends Dialog> T track(T d) {
        dialogs.removeIf(ref -> ref.get() == null);
        dialogs.add(new WeakReference<>(d));
        return d;
    }
    private void clearScope() {
        generation++;
        for (WeakReference<Dialog> ref : new ArrayList<>(dialogs)) {
            Dialog d = ref.get();
            if (d != null) d.dismiss();
        }
        dialogs.clear();
        maskPrivateViews(false);
        today.clear();
        session = null;
        window.removeAllViews();
    }
    <T> void runJob(Callable<T> job, Consumer<T> done, Consumer<Exception> failed) {
        int epoch = generation;
        workers.execute(() -> {
            try {
                T result = job.call();
                runOnUiThread(() -> { if (generation == epoch && !isFinishing()) done.accept(result); });
            } catch (Exception e) {
                runOnUiThread(() -> {
                    if (generation != epoch || isFinishing()) return;
                    if (e instanceof NativeApi.AccessLost && session != null) {
                        clearScope();
                        reload();
                    } else failed.accept(e);
                });
            }
        });
    }

    private void loading() {
        window.removeAllViews();
        LinearLayout block = stack(this);
        block.setGravity(Gravity.CENTER);
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.mipmap.ic_launcher);
        int size=dp(this,getResources().getConfiguration().smallestScreenWidthDp>=600 ? 224 : 180);
        block.addView(logo, size, size);
        space(block,18);
        block.addView(new ProgressBar(this),dp(this,28),dp(this,28));
        window.addView(block,-1,-1);
    }
    void reload() { restore(false); }
    void accountChanged() { clearScope(); tab=0; reload(); }
    private void restore(boolean resume) {
        int id = ++request;
        checking = true;
        NativeApi candidate = new NativeApi(this);
        if (session == null) loading();
        runJob(candidate::restore, next -> {
            if (id != request) return;
            checking = false;
            boolean same = sameScope(session,next);
            if (!same) {
                if (session != null && !stayInCare(session, next)) tab = 0;
                clearScope();
            }
            if (!returning) maskPrivateViews(false);
            api = candidate;
            session = next;
            if (!same || !resume || (tab != 2 && tab != 3 && !hasDialog())) refresh();
            if (next != null && !next.optString("childId").isEmpty() && tab != 1) {
                // No full growth download on Today unless the launcher actually needs a snapshot.
                android.appwidget.AppWidgetManager manager=getSystemService(android.appwidget.AppWidgetManager.class);
                if (manager!=null && manager.getAppWidgetIds(new android.content.ComponentName(this,CareWidget.class)).length>0)
                    NativeCare.publish(this);
            }
        }, error -> {
            if (id != request) return;
            checking = false;
            if (tokenVisible() && session != null && api.current(session.optString("userId"),session.optString("familyId"),session.optString("childId"))) {
                toast("새 내용을 확인하지 못해 이전 화면을 유지했어요.");
                return;
            }
            clearScope();
            LinearLayout box = card(this);
            title(box,"연결을 확인해 주세요");
            menu(box,"다시 불러오기",this::reload);
            window.addView(box);
        });
    }
    private boolean tokenVisible() { return window.getAlpha() > 0 && tab != 4; }
    private boolean hasDialog() {
        for (WeakReference<Dialog> ref : dialogs) {
            Dialog d = ref.get();
            if (d != null && d.isShowing()) return true;
        }
        return false;
    }
    // Keep the current screen only when this exact family's application advances.
    static boolean stayInCare(JSONObject before, JSONObject after) {
        if (before == null || after == null || before.optString("userId").isEmpty()
                || before.optString("familyId").isEmpty() || before.optString("memberSince").isEmpty()) return false;
        for (String key : new String[]{"userId","familyId","memberSince","role","admin"})
            if (!before.optString(key).equals(after.optString(key))) return false;
        String from=before.optString("consent"), to=after.optString("consent");
        return ("none".equals(from) && "pending".equals(to))
                || (("none".equals(from) || "pending".equals(from)) && "approved".equals(to));
    }
    static boolean sameScope(JSONObject a,JSONObject b) {
        if (a == null || b == null) return false;
        for (String key : new String[]{"userId","familyId","memberSince","childId","role","consent","admin"})
            if (!a.optString(key).equals(b.optString(key))) return false;
        return true;
    }
    void navigate(int n) {
        if (n == 4 && (session == null || !session.optBoolean("admin"))) return;
        tab = n;
        refresh();
    }
    private ImageButton icon(int image,String label,Runnable action) {
        ImageButton b = new ImageButton(this);
        b.setContentDescription(label);
        b.setImageResource(image);
        b.setColorFilter(INK);
        surface(b,Color.TRANSPARENT,22);
        b.setOnClickListener(v -> action.run());
        return b;
    }
    void refresh() {
        window.removeAllViews();
        LinearLayout content = stack(this);
        int p = dp(this,14);
        content.setPadding(p,p,p,p);
        ScrollView scroll = scroll(content);
        scroll.setFillViewport(true);
        scroll.setVerticalScrollBarEnabled(false);
        if (session == null) {
            NativeLogin.show(this,content);
            window.addView(scroll,-1,-1);
            return;
        }
        boolean connected = !session.optString("familyId").isEmpty();
        boolean allowed = "approved".equals(session.optString("consent"));
        boolean hasChild = allowed && !session.optString("childId").isEmpty();
        int count = session.optBoolean("admin") ? 5 : 4;
        if (tab >= count) tab = 0;
        if (!connected) tab = 3;
        LinearLayout header = row(this), brand = stack(this);
        header.setPadding(p,dp(this,10),p,dp(this,2));
        brand.addView(text(this,"우리 가족",12,MUTED,false));
        brand.addView(text(this,LABELS[tab],27,INK,true));
        part(header,brand);
        int tap = dp(this,46);
        if (connected) header.addView(icon(R.drawable.native_bell,"알림",() -> NativeAdmin.notifications(this)),tap,tap);
        header.addView(icon(R.drawable.native_refresh,"새로고침",() -> { checkAppUpdate(); reload(); }),tap,tap);
        ImageButton profile = icon(R.drawable.native_profile,"내 설정",() -> navigate(3));
        profile.setColorFilter(PURPLE);
        surface(profile,LILAC,24);
        header.addView(profile,tap,tap);
        window.addView(header,-1,-2);
        window.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        if ((tab == 1 || tab == 2) && !hasChild) NativeSettings.setup(this,content);
        else switch (tab) {
            case 0 -> today.show(this,content);
            case 1 -> NativeCare.show(this,content);
            case 2 -> NativeDiary.show(this,content);
            case 3 -> NativeSettings.show(this,content);
            case 4 -> NativeAdmin.show(this,content);
        }
        if (!connected) return;
        LinearLayout dock = stack(this);
        dock.setPadding(dp(this,9),dp(this,7),dp(this,9),dp(this,5));
        dock.setBackgroundColor(Color.WHITE);
        if (hasChild) {
            LinearLayout shortcuts = row(this);
            String[] keys = {"sleep","feed","diaper"};
            String[] labels = {"수면","수유","기저귀"};
            int[] colors = {0xffedeaff,0xffffeee5,0xfffff5d9}, ink = {PURPLE,0xff964322,0xff805303};
            int[] pics = {R.drawable.care_icon_sleep,R.drawable.care_icon_feed,R.drawable.care_icon_diaper};
            for (int i = 0; i < labels.length; i++) {
                String action = keys[i];
                Button b = button(this,labels[i],false);
                surface(b,colors[i],14);
                b.setTextColor(ink[i]);
                Drawable img = getDrawable(pics[i]).mutate();
                int size = dp(this,22);
                img.setBounds(0,0,size,size);
                b.setCompoundDrawablesRelative(img,null,null,null);
                b.setCompoundDrawablePadding(dp(this,3));
                b.setOnClickListener(v -> NativeCare.quick(this,action));
                part(shortcuts,b);
            }
            dock.addView(shortcuts,-1,-2);
            space(dock,6);
        }
        LinearLayout nav = row(this);
        for (int i=0;i<count;i++) {
            final int n=i;
            boolean selected = n == tab;
            TextView b = text(this,LABELS[i],14,selected ? PURPLE : MUTED,selected);
            b.setGravity(Gravity.CENTER);
            b.setSelected(selected);
            b.setMinHeight(dp(this,54));
            Drawable img = getDrawable(ICONS[n]).mutate();
            img.setTint(selected ? PURPLE : MUTED);
            b.setCompoundDrawablesRelativeWithIntrinsicBounds(null,img,null,null);
            b.setCompoundDrawablePadding(dp(this,3));
            surface(b,selected ? LILAC : Color.TRANSPARENT,13);
            b.setOnClickListener(v -> navigate(n));
            part(nav,b);
        }
        dock.addView(nav,-1,-2);
        window.addView(dock,-1,-2);
    }
}
