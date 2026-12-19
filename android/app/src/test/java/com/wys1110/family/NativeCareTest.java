package com.wys1110.family;

import static com.wys1110.family.NativeCareData.*;
import static org.junit.Assert.*;
import java.util.*;
import org.junit.Test;

public class NativeCareTest {
    @Test public void splitsAcrossMidnightWithoutCountingEndTwice() {
        long day=midnight(1700000000000L,0);
        long start=day-5*60000, end=day+10*60000;
        assertEquals(5,overlap(start,end,midnight(day,-1),day));
        assertEquals(10,overlap(start,end,day,midnight(day,1)));
        assertEquals(0,overlap(start,day,day,midnight(day,1)));
    }

    @Test public void overlappingTimerAndManualSleepCountOnce() {
        long m=60000;
        List<long[]> intervals=Arrays.asList(new long[]{5*m,40*m},new long[]{-25*m,15*m},new long[]{50*m,90*m});
        assertEquals(50,sleepMinutes(intervals,0,60*m));
    }

    @Test public void sharedLabelsPreserveUnits() {
        assertEquals("분유",kind("수유·이유식","젖병","분유 수유",""));
        assertEquals("유축모유",kind("수유·이유식","젖병","유축모유 수유",""));
        assertEquals("직수",kind("수유·이유식","모유","모유 수유",""));
        assertEquals("이유식",kind("수유·이유식","이유식","미음",""));
        assertEquals("약",kind("건강·병원","","약 복용 기록","약 이름: 예시"));
        assertEquals("건강·병원",kind("건강·병원","","검진",""));
    }
}
