package com.wys1110.family;

import org.junit.Test;
import static org.junit.Assert.*;

public class AppUpdateTest {
    private static final String SHA = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    private static final String APK = "Family-1.0-5.apk";

    @Test public void onlyNewerOfficialApkIsOffered() {
        assertEquals("https://wys1110.github.io/family/install/" + APK,
            AppUpdate.downloadUrl(4, 5, "1.0.1", APK, SHA));
        assertNull(AppUpdate.downloadUrl(5, 5, "1.0.1", APK, SHA));
        assertNull(AppUpdate.downloadUrl(6, 5, "1.0.1", APK, SHA));
        assertNull(AppUpdate.downloadUrl(4, 5, "1.0.1", APK, "short"));
        assertNull(AppUpdate.downloadUrl(4, 5, "1.0.1", APK, null));
        assertNull(AppUpdate.downloadUrl(4, 5, "../1.0", APK, SHA));
        assertNull(AppUpdate.downloadUrl(4, 5, "2.0.1", APK, SHA));
        for (String invalid : new String[] { null, "", "Family-1.0-4.apk", APK + ".zip",
                "../" + APK, "https://example.org/" + APK, "//example.org/" + APK,
                APK + "?redirect=example.org", APK + "#fragment", APK + "%00" }) {
            assertNull(AppUpdate.downloadUrl(4, 5, "1.0.1", invalid, SHA));
        }
    }

    @Test public void throttleExpiresAndRecoversFromClockChanges() {
        assertFalse(AppUpdate.recent(123, 0, 1000));
        assertTrue(AppUpdate.recent(150, 100, 51));
        assertFalse(AppUpdate.recent(150, 100, 50));
        assertFalse(AppUpdate.recent(100, 150, 50));
    }
}
