package com.wys1110.family;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private final AppUpdate updates = new AppUpdate();

    @Override public void onCreate(Bundle state) {
        registerPlugin(CareWidgetPlugin.class);
        super.onCreate(state);
    }

    @Override public void onResume() {
        super.onResume();
        updates.check(this);
    }

    @Override public void onDestroy() {
        updates.dismiss();
        super.onDestroy();
    }
}
