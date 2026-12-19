package com.wys1110.family;

import android.content.Intent;
import android.net.Uri;
import android.text.InputType;
import android.view.Gravity;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

final class NativeLogin {
    private static final String SITE = "https://wys1110.github.io/family/";

    static boolean callback(MainActivity a, Uri uri) {
        if (uri == null || !"com.wys1110.family".equals(uri.getScheme())
            || !"login-callback".equals(uri.getEncodedAuthority()) || !"/".equals(uri.getEncodedPath())
            || uri.getEncodedFragment() != null || uri.getEncodedQuery() == null
            || !uri.getEncodedQuery().matches("code=[A-Za-z0-9_-]{16,256}")) return false;
        String code = uri.getQueryParameter("code");
        NativeApi api = a.api;
        a.runJob(() -> { api.exchangeCode(code); return true; }, ok -> a.reload(), error -> {
            Toast.makeText(a,"로그인을 시작한 기기에서 새 링크로 다시 시도해 주세요.",Toast.LENGTH_LONG).show();
            a.reload();
        });
        return true;
    }

    private static void browse(MainActivity a, Uri uri) {
        try { a.startActivity(new Intent(Intent.ACTION_VIEW,uri)); }
        catch (android.content.ActivityNotFoundException e) {
            Toast.makeText(a,"링크를 열 수 있는 브라우저가 필요해요.",Toast.LENGTH_LONG).show();
        }
    }

    private static CheckBox check(MainActivity a, LinearLayout card, String label) {
        CheckBox box = new CheckBox(a);
        box.setText(label);
        box.setTextColor(Ui.INK);
        box.setMinHeight(Ui.dp(a,48));
        card.addView(box);
        return box;
    }

    static void show(MainActivity a, LinearLayout root) {
        root.removeAllViews();
        TextView heading = Ui.text(a,"우리 가족",16,Ui.PURPLE,true);
        heading.setGravity(Gravity.CENTER);
        root.addView(heading);
        TextView title = Ui.text(a,"함께 만든 하루를\n안전하게 간직해요",26,Ui.INK,true);
        title.setGravity(Gravity.CENTER);
        title.setPadding(0,Ui.dp(a,16),0,Ui.dp(a,16));
        root.addView(title);
        LinearLayout card = Ui.card(a);
        root.addView(card);
        card.addView(Ui.text(a,"로그인하면 가족 일정이 모든 기기에서 동기화돼요.",14,Ui.MUTED,false));
        CheckBox collect = check(a,card,"개인정보 수집·이용 동의 (필수)");
        CheckBox transfer = check(a,card,"개인정보 국외 이전 동의 (필수)\nSupabase · 일본 도쿄");
        Button policy = Ui.button(a,"개인정보 처리방침 보기",false);
        policy.setOnClickListener(v -> browse(a,Uri.parse(SITE+"privacy.html")));
        card.addView(policy);
        Button google = Ui.button(a,"Google로 계속하기",false);
        Ui.space(card,8);
        card.addView(google);
        EditText email = Ui.input(card,"이메일 주소","");
        email.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        Ui.space(card,8);
        Button link = Ui.button(a,"이메일로 로그인 링크 받기",true);
        card.addView(link);
        EditText password = Ui.input(card,"비밀번호","");
        password.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        Ui.space(card,8);
        Button sign = Ui.button(a,"비밀번호로 로그인",false);
        card.addView(sign);
        TextView status = Ui.text(a,"기존 가족을 보려면 가입한 이메일을 사용하세요.",14,Ui.MUTED,false);
        status.setAccessibilityLiveRegion(android.view.View.ACCESSIBILITY_LIVE_REGION_POLITE);
        Ui.space(card,10);
        card.addView(status);
        Button support = Ui.button(a,"고객지원",false);
        support.setOnClickListener(v -> browse(a,Uri.parse(SITE+"support.html")));
        root.addView(support);
        Button[] actions = {google,link,sign};
        for (Button action : actions) action.setOnClickListener(v -> {
            if (!collect.isChecked() || !transfer.isChecked()) {
                status.setText("필수 동의 두 항목을 확인해 주세요.");
                return;
            }
            String address = v == google ? null : email.getText().toString().trim();
            String secret = v == sign ? password.getText().toString() : null;
            if (address != null && !android.util.Patterns.EMAIL_ADDRESS.matcher(address).matches()
                || secret != null && secret.isEmpty()) {
                status.setText("로그인 정보를 확인해 주세요.");
                return;
            }
            password.setText("");
            status.setText("로그인 요청 중");
            for (Button item : actions) item.setEnabled(false);
            NativeApi api = a.api;
            a.runJob(() -> api.login(address,secret), uri -> {
                for (Button item : actions) item.setEnabled(true);
                if (uri != null) {
                    status.setText("브라우저에서 Google 로그인을 완료해 주세요.");
                    browse(a,uri);
                } else if (secret == null) status.setText("이 기기에서 이메일의 로그인 링크를 열어 주세요.");
                else a.reload();
            }, error -> {
                for (Button item : actions) item.setEnabled(true);
                status.setText("로그인 정보와 연결 상태를 확인하고 다시 시도해 주세요.");
            });
        });
    }
}
