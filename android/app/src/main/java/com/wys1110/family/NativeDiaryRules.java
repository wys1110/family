package com.wys1110.family;

import java.text.*;
import java.util.*;

final class NativeDiaryRules {
    // Stored calendar dates are local days. Count birth as day one without a time-zone shift.
    static String milestoneEnd(String birth, String label) {
        if (!birth.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) return "";
        SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd",Locale.US);
        format.setTimeZone(TimeZone.getTimeZone("UTC"));
        format.setLenient(false);
        try {
            Calendar day = Calendar.getInstance(format.getTimeZone(),Locale.US);
            day.setTime(format.parse(birth));
            switch (label) {
                case "50일" -> day.add(Calendar.DATE,49);
                case "100일" -> day.add(Calendar.DATE,99);
                case "200일" -> day.add(Calendar.DATE,199);
                case "첫돌" -> day.add(Calendar.YEAR,1);
                default -> { return ""; }
            }
            return format.format(day.getTime());
        } catch (ParseException invalid) { return ""; }
    }

    static String filmLength(int photos) {
        int seconds = photos*3;
        return "사진 "+photos+"장 · 예상 "+(seconds >= 60 ? seconds/60+"분 " : "")+seconds%60+"초";
    }

    private static final String UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

    static boolean id(String text) {
        return text.matches(UUID);
    }

    static boolean photo(String family, String entry, String path) {
        if (!id(family) || !id(entry)) return false;
        String[] parts = path.split("/", -1);
        if (parts.length != 3 || !parts[0].equals(family)) return false;
        if (parts[1].equals("backup")) return parts[2].matches("[0-9a-f]{64}\\.(jpg|png|webp|heic|heif)");
        return parts[1].equals(entry) && parts[2].matches(UUID + "(\\.(jpg|jpeg|webp|png|heic|heif)|--preview\\.(jpg|jpeg|webp|png))");
    }

    static boolean eligible(String category, boolean hasTemperature) {
        return !hasTemperature && ("첫 순간".equals(category) || "놀이".equals(category) || "기타".equals(category));
    }

    static String redact(String source, String name) {
        String text = source.replaceAll("(\\d{4}[-./]\\s*\\d{1,2}[-./]\\s*\\d{1,2}|(?:\\d{4}년\\s*)?\\d{1,2}월\\s*\\d{1,2}일)", "").trim();
        return name.isEmpty() ? text : text.replace(name, "아기");
    }
}
