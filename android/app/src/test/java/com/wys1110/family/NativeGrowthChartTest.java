package com.wys1110.family;

import org.junit.Test;
import static org.junit.Assert.*;
import static com.wys1110.family.NativeGrowthChart.*;

public class NativeGrowthChartTest {
    @Test public void positionsPreserveCalendarGapsAndSameDayReadings() {
        assertArrayEquals(new double[]{.5},positions(new long[]{8}),1e-6);
        double[] same=positions(new long[]{8,8,8});
        assertTrue(same[0]<same[1] && same[1]<same[2]);
        double[] x=positions(new long[]{2,3,3,12});
        assertArrayEquals(new double[]{0,.094,.154,1},x,1e-6);
        assertEquals(0,nearest(x,-1));
        assertEquals(2,nearest(x,.15));
        assertEquals(3,nearest(x,2));
    }

    @Test public void rangesBoundBothSparseAndFlatSeries() {
        for (boolean kg:new boolean[]{true,false}) {
            for (double low:new double[]{.3,3.12,35,47.2,93.8,150}) {
                for (double high:new double[]{low,low+1,low+50,250}) {
                    double[] r=axis(low,high,kg);
                    assertTrue(r[0]>=0 && r[0]<=low);
                    assertTrue(r[1]>0 && r[0]+4*r[1]>=high);
                }
            }
        }
    }
}
