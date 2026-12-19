package com.wys1110.family;

import org.junit.Test;
import static org.junit.Assert.*;

public class CareWidgetSizeTest {
    @Test public void unknownAndShortHostsReserveRoomForTheSummary() {
        assertEquals(48,CareWidget.actionHeight(0,0));
        assertEquals(48,CareWidget.actionHeight(250,110));
        assertEquals(48,CareWidget.actionHeight(440,110));
    }
    @Test public void additionalSpaceGrowsAllActionsTogether() {
        assertEquals(50,CareWidget.actionHeight(320,140));
        assertEquals(60,CareWidget.actionHeight(340,160));
        assertEquals(60,CareWidget.actionHeight(410,260));
    }
}
