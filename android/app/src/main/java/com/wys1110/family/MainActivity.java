package com.wys1110.family;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(CareWidgetPlugin.class);
        super.onCreate(state);
    }
}
