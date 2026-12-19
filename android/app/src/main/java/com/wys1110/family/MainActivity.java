package com.wys1110.family;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.CapConfig;

public class MainActivity extends BridgeActivity {
    private final AppUpdate updates = new AppUpdate();

    @Override public void onCreate(Bundle state) {
        // Use a fresh origin so an old WebView login or OAuth attempt cannot resume after 1.0.8.
        config = new CapConfig.Builder(this).setHostname("family.localhost")
            .setLoggingEnabled(false).setAllowMixedContent(false).create();
        CareWidgetPlugin.store(this);
        registerPlugin(CareWidgetPlugin.class);
        super.onCreate(state);
    }

    @Override public void onResume() {
        super.onResume();
        updates.check(this);
    }

    void checkAppUpdate() {
        updates.check(this, true);
    }

    @Override public void onDestroy() {
        updates.dismiss();
        super.onDestroy();
    }
}
