package com.wys1110.family;

import static org.junit.Assert.*;
import org.junit.Test;

public class NativeProfileTest {
    @Test public void validBirthMeasurements() {
        assertEquals(.3,NativeProfile.metric("0,30",true));
        assertEquals(10d,NativeProfile.metric("10.00",true));
        assertEquals(20d,NativeProfile.metric("20",false));
        assertEquals(80d,NativeProfile.metric("80.0",false));
    }
    @Test public void rejectsOutOfRangeAndLossyValues() {
        for (String raw:new String[]{"0.29","10.01","0.301","1e1","NaN"})
            assertThrows(IllegalArgumentException.class,()->NativeProfile.metric(raw,true));
        for (String raw:new String[]{"19","80.1","21.11","-44","?"})
            assertThrows(IllegalArgumentException.class,()->NativeProfile.metric(raw,false));
    }
}
