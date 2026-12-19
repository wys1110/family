package com.wys1110.family;

import org.junit.Test;
import static org.junit.Assert.*;
import static com.wys1110.family.NativeDiaryRules.*;

public class NativeDiaryRulesTest {
    private final String family = "00000000-0000-0000-0000-000000000001";
    private final String entry = "00000000-0000-0000-0000-000000000002";
    private final String file = family+"/"+entry+"/"+entry;

    @Test public void originalsOnly() {
        assertTrue(photo(family,entry,file+".jpg"));
        assertTrue(photo(family,entry,file+"--preview.png"));
        assertFalse(photo(family,entry,file+"--preview.jpg.thumb.jpg"));
        assertFalse(photo(entry,entry,file+".jpg"));
        assertFalse(photo(family,family,file+".jpg"));
        assertFalse(photo(family,entry,file+".jpg?download"));
        assertFalse(photo(family,entry,file+"/../"+entry+".jpg"));
        assertTrue(photo(family,entry,family+"/backup/"+(family+family).replace("-","")+".webp"));
    }

    @Test public void skipCareAndHealth() {
        assertTrue(eligible("첫 순간",false));
        assertTrue(eligible("놀이",false));
        assertTrue(eligible("기타",false));
        assertFalse(eligible("기타",true));
        assertFalse(eligible("수면",false));
        assertFalse(eligible("건강",false));
    }

    @Test public void birthIsDayOneAndBirthdayUsesCalendarYear() {
        assertEquals("2025-02-19",milestoneEnd("2025-01-01","50일"));
        assertEquals("2025-04-10",milestoneEnd("2025-01-01","100일"));
        assertEquals("2025-07-19",milestoneEnd("2025-01-01","200일"));
        assertEquals("2025-02-28",milestoneEnd("2024-02-29","첫돌"));
        assertEquals("",milestoneEnd("2025-02-29","첫돌"));
        assertEquals("",milestoneEnd("","50일"));
        assertEquals("사진 2장 · 예상 6초",filmLength(2));
        assertEquals("사진 21장 · 예상 1분 3초",filmLength(21));
    }

    @Test public void stripDatesAndName() {
        assertEquals("아기의 첫 걸음",redact("2026년 7월 9일 별이의 첫 걸음", "별이"));
        assertEquals("끝",redact("2026-01-03 끝",""));
    }
}
