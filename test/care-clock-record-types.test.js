import { readFileSync } from "node:fs";
import vm from "node:vm";
import { expect, test } from "vitest";

const read = (file) => readFileSync(file, "utf8");
const adaptive = read("adaptive-feeding.js");
const typeOf = adaptive.slice(adaptive.indexOf("  function typeOf(entry)"), adaptive.indexOf("\n  function entries()"));
const splitSource = read("feeding-pattern-split.js");
const recordEmoji = splitSource.slice(0, splitSource.indexOf("\n\n(() => {"));
const dailyClock = splitSource.slice(splitSource.indexOf("  renderDailyCareClock = function renderSplitDailyCareClock"), splitSource.indexOf("\n\n  renderWeeklyCarePattern"));
const app = read("app.js");
const clockPoint = app.slice(app.indexOf("function clockPoint("), app.indexOf("\n\nfunction renderDailyCareClock"));
const emphasis = read("care-time-emphasis.js");
const intakeSource = read("daily-intake-summary.js");
const dailyTotals = intakeSource.slice(intakeSource.indexOf("  function feedingKind"), intakeSource.indexOf("\n\n  function metric"));
const compactSource = read("compact-family.js");
const summaryStart = compactSource.indexOf("  const renderSummary = () => {");
const renderSummary = compactSource.slice(summaryStart, compactSource.indexOf("\n  const previousRender", summaryStart));
const escapeHtml = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const rowFor = (html, id) => html.match(new RegExp(`<button\\b(?=[^>]*data-care-entry-id="${id}")[\\s\\S]*?<\\/button>`))?.[0] || "";
const entries = [
  { id: "f", date: "2000-01-01", time: "00:00", category: "수유·이유식", feedingType: "분유", feedingMl: 120, title: "분유 수유" },
  { id: "p", date: "2000-01-01", time: "03:00", category: "수유·이유식", feedingType: "유축모유", feedingMl: 90, feedingMinutes: 12, title: "유축모유 수유" },
  { id: "b", date: "2000-01-01", time: "06:00", category: "수유·이유식", feedingType: "모유", feedingSide: "왼쪽", feedingMinutes: 18, title: "모유 수유" },
  { id: "s", date: "2000-01-01", time: "09:00", category: "수유·이유식", feedingType: "이유식", feedingMl: 60, title: "이유식" },
  { id: "z", date: "2000-01-01", time: "12:00", category: "수면", sleepMinutes: 90, title: "낮잠" },
  { id: "d", date: "2000-01-01", time: "15:00", category: "기저귀", diaperKind: "소변", title: "기저귀" },
  { id: "h<&", date: "2000-01-01", time: "18:00", category: "건강·병원", temperature: 37.4, title: "열 <체크>" },
  { id: "x", date: "2000-01-01", time: "20:00", category: "기타", title: "숨김" },
  { id: "old", date: "2000-01-02", time: "21:00", category: "건강·병원", title: "다른 날짜" },
];

function clockContext(categories) {
  const elements = { "#carePatternDateLabel": {}, "#carePatternDateNav [data-pattern-day='1']": {}, "#carePatternContent": {} };
  const context = {
    carePatternDate: "2000-01-01", carePatternCategories: new Set(categories), growthCareType: null,
    document: { querySelector: (selector) => elements[selector] },
    parseDate: (day) => new Date(`${day}T12:00:00`), dateKey: (date) => date.toISOString().slice(0, 10),
    formatDuration: (minutes) => `${minutes}분`, escapeHtml, activeBaby: () => null,
  };
  vm.createContext(context);
  vm.runInContext(`${recordEmoji}\n${typeOf}\ngrowthCareType = typeOf;\n${clockPoint}\n${dailyClock}`, context);
  return { context, content: elements["#carePatternContent"] };
}

function timeList(categories, records = entries) {
  const content = { innerHTML: "clock", appended: [], appendChild(element) { this.appended.push(element); } };
  const context = {
    carePatternDate: "2000-01-01", carePatternCategories: new Set(categories), growthCareType: null,
    renderDailyCareClock() { content.innerHTML = "clock"; }, renderGrowth() {}, formatDuration: (minutes) => `${minutes}분`, escapeHtml,
    document: { querySelector: () => content, createElement: () => ({ setAttribute() {} }) },
  };
  vm.createContext(context);
  vm.runInContext(`${recordEmoji}\n${typeOf}\ngrowthCareType = typeOf;\n${emphasis}`, context);
  context.renderDailyCareClock(records);
  return content.appended[0].innerHTML;
}

test("daily intake totals use shared feeding types and exclude solid food", () => {
  const context = { carePatternDate: "2000-01-01", growthCareType: null };
  vm.createContext(context);
  vm.runInContext(`${typeOf}\ngrowthCareType = typeOf;\n${dailyTotals}`, context);
  expect(context.dailyFeedingTotals(entries)).toEqual({ formulaMl: 120, pumpedMl: 90, formulaCount: 1, pumpedCount: 1, breastMinutes: 18, breastCount: 1 });
});

test("compact daily summary excludes solids and non-direct feeding minutes", () => {
  let metrics;
  const grid = { replaceChildren(...items) { metrics = items.map((item) => item.children.map((child) => child.textContent)); } };
  const summary = { querySelector: (selector) => selector === "time" ? {} : grid };
  const context = {
    summary, dateKey: () => "2000-01-01", activeBabyEntries: () => entries,
    window: { FAMILY_DATA: { splitSleepEntries: (items) => items } },
    formatDuration: (minutes) => `${minutes}분`,
    document: { createElement: () => ({ append(...children) { this.children = children; } }) },
    $: () => ({ textContent: "" }),
  };
  vm.createContext(context);
  vm.runInContext(`${typeOf}\ngrowthCareType = typeOf;\n${renderSummary}\nrenderSummary();`, context);
  expect(metrics).toEqual([["수유량", "120mL"], ["직수", "18분"], ["수면", "90분"]]);
});

test("daily clock and editable time list share all care record types and category filters", () => {
  const kinds = ["formula", "pumped", "breast", "solid", "sleep", "diaper", "health"];
  const labels = ["분유", "유축", "직수", "이유식", "수면", "기저귀", "건강"];
  const clock = clockContext(kinds);
  clock.context.renderDailyCareClock(entries);
  let html = clock.content.innerHTML;
  for (let i = 0; i < kinds.length; i++) {
    if (["sleep", "breast"].includes(kinds[i])) expect(html).toContain(`class="care-band-range ${kinds[i]}"`);
    else expect(html).toContain(`class="care-band-marker ${kinds[i]}"`);
    expect(html).toContain(labels[i]);
  }
  for (const tooltip of ["00:00 분유 120mL", "03:00 유축 90mL", "06:00 직수 왼쪽 · 18분", "09:00 이유식 60mL", "12:00 수면 90분", "15:00 기저귀 소변", "18:00 건강 열 &lt;체크&gt; · 37.4°C"]) expect(html).toContain(tooltip);
  expect(html).toContain('class="care-band-range breast" data-start="360" data-duration="18"');
  expect(html).toContain('<g class="care-band-marker breast" data-start="360" transform="translate(291.9 184.4)">');
  expect(html).toContain('aria-hidden="true">🤱</text>');
  expect(html.indexOf('class="care-band-range sleep"')).toBeLessThan(html.indexOf('class="care-band-marker breast"'));
  expect(html).toContain('class="care-band-range sleep" data-start="720" data-duration="90"');
  expect(html).toContain('class="care-band-marker pumped"');
  for (const symbol of ["🍼", "🥛", "🥣", "🩺"]) expect(html).toContain(`aria-hidden="true">${symbol}</text>`);
  expect(html).not.toContain('class="care-band-range pumped"');
  expect(html).toContain('aria-label="선택한 날 수유 합계"');
  expect(html).toContain("총 수유량 120밀리리터");
  expect(html).not.toContain("숨김");
  expect(html).not.toContain("다른 날짜");

  html = timeList(kinds);
  for (const [id, emoji] of [["f", "🍼"], ["p", "🥛"], ["b", "🤱"], ["s", "🥣"], ["z", "💤"], ["d", "💧"], ["h&lt;&amp;", "🩺"]]) {
    expect(rowFor(html, id)).toContain(emoji);
  }
  expect(html.indexOf('data-care-entry-id="h&lt;&amp;"')).toBeLessThan(html.indexOf('data-care-entry-id="d"'));
  expect(html).toMatch(/aria-label="18:00 건강 열 &lt;체크&gt; · 37\.4°C 기록 수정"/);
  expect(html).toContain("열 &lt;체크&gt; · 37.4°C");
  expect(html).toContain('aria-haspopup="dialog"');
  for (const label of labels) expect(html).toContain(`<strong>${label}</strong>`);
  expect(html).toContain("왼쪽 · 18분");
  expect(html).not.toContain("다른 날짜");
  expect(html).not.toContain("숨김");

  clock.context.carePatternCategories.delete("pumped");
  clock.context.renderDailyCareClock(entries);
  expect(clock.content.innerHTML).not.toContain('class="care-band-marker pumped"');
  expect(clock.content.innerHTML).toContain('class="care-band-marker breast"');
  expect(clock.content.innerHTML).toContain("총 수유량 120밀리리터");
  expect(clock.content.innerHTML).toContain("유축 90밀리리터");
  clock.context.carePatternCategories.delete("breast");
  clock.context.renderDailyCareClock(entries);
  expect(clock.content.innerHTML).not.toContain('class="care-band-marker breast"');
  html = timeList(kinds.filter((kind) => kind !== "pumped"));
  expect(html).not.toContain('data-care-entry-id="p"');
  expect(html).toContain('data-care-entry-id="s"');
  expect(html).not.toContain("🥛");
});

test("poop records use stool markers in the care clock and editable time list", () => {
  const records = [
    { id: "poop-midnight", date: "2000-01-01", time: "00:00", category: "기저귀", diaperKind: "대변 <b>확인</b>", title: "대변 기록" },
    { id: "poop-mixed", date: "2000-01-01", time: "12:00", category: "기저귀", diaperKind: "소변·대변", title: "혼합" },
    { id: "urine", date: "2000-01-01", time: "06:00", category: "기저귀", diaperKind: "소변", title: "소변" },
    { id: "empty", date: "2000-01-01", time: "07:00", category: "기저귀", diaperKind: "", title: "기록" },
    { id: "other-date", date: "2000-01-02", time: "08:00", category: "기저귀", diaperKind: "대변", title: "다른 날짜" },
    { id: "health", date: "2000-01-01", time: "09:00", category: "건강·병원", diaperKind: "대변", title: "건강 기록" },
  ];
  const categories = ["diaper", "health"];
  const clock = clockContext(categories);
  clock.context.renderDailyCareClock(records);
  const clockHtml = clock.content.innerHTML;
  expect(clockHtml.match(/class="care-band-marker diaper"/g)).toHaveLength(4);
  expect(clockHtml.match(/💩/g)).toHaveLength(2);
  expect(clockHtml).toContain('aria-hidden="true">💧</text>');
  expect(clockHtml).toContain('aria-hidden="true">🧷</text>');
  expect(clockHtml).toContain("대변 &lt;b&gt;확인&lt;/b&gt;");
  expect(clockHtml).not.toContain("<b>확인</b>");

  const html = timeList(categories, records);
  for (const [id, emoji] of [["poop-midnight", "💩"], ["poop-mixed", "💩"], ["urine", "💧"], ["empty", "🧷"]]) {
    expect(rowFor(html, id)).toContain(emoji);
    expect(rowFor(html, id).match(new RegExp(emoji, "g"))).toHaveLength(1);
  }
  expect(rowFor(html, "poop-midnight")).toContain('aria-haspopup="dialog"');
  expect(rowFor(html, "poop-midnight")).toContain('aria-label="00:00 기저귀 대변 &lt;b&gt;확인&lt;/b&gt; 기록 수정"');
  expect(html.match(/💩/g)).toHaveLength(2);
  expect(html).toContain("대변 &lt;b&gt;확인&lt;/b&gt;");
  expect(html).not.toContain("<b>확인</b>");
  expect(html).not.toContain('data-care-entry-id="other-date"');

  clock.context.carePatternCategories.delete("diaper");
  clock.context.renderDailyCareClock(records);
  expect(clock.content.innerHTML).not.toContain('class="care-band-marker diaper"');
  const filteredList = timeList(["health"], records);
  expect(filteredList).not.toContain("💩");
  expect(filteredList).not.toContain("💧");
  expect(filteredList).not.toContain("🧷");
});

test("breast and sleep without positive durations render centered instant markers", () => {
  const clock = clockContext(["breast", "sleep"]);
  clock.context.renderDailyCareClock([
    { date: "2000-01-01", time: "03:00", category: "수유·이유식", feedingType: "모유", title: "직수" },
    { date: "2000-01-01", time: "09:00", category: "수면", sleepMinutes: 0, title: "짧은 잠" },
  ]);
  const html = clock.content.innerHTML;
  expect(html).toContain('<g class="care-band-marker breast" data-start="180" transform="translate(259.2 100.8)">');
  expect(html).toContain('<g class="care-band-marker sleep" data-start="540" transform="translate(259.2 259.2)">');
  expect(html).toContain('aria-hidden="true">🤱</text>');
  expect(html).toContain('aria-hidden="true">💤</text>');
  expect(html).not.toContain('class="care-band-range breast"');
  expect(html).not.toContain('class="care-band-range sleep"');
});

function plottedMarkers(html) {
  const tags = html.match(/<g class="care-band-marker [^"]+"[^>]*>/g) || [];
  return tags.map((tag) => {
    const start = Number(tag.match(/data-start="(\d+)"/)[1]);
    const [, x, y] = tag.match(/transform="translate\(([-\d.]+) ([-\d.]+)\)"/).map(Number);
    return { start, x, y, radius: Math.hypot(x - 180, y - 180) };
  });
}

// Group rows are inside the clock card, separate from the later editable record list.
function minuteRows(html) {
  const groupStart = html.indexOf('class="care-band-time-groups');
  if (groupStart < 0) return [];
  const groupHtml = html.slice(groupStart, html.indexOf('class="care-band-feeding"', groupStart));
  const starts = [...groupHtml.matchAll(/<[\w-]+\b[^>]*\bclass="[^"]*\bcare-band-record-minute\b[^"]*"[^>]*>/g)];
  return starts.map((start, i) => {
    const row = groupHtml.slice(start.index, starts[i + 1]?.index);
    return {
      start: Number(start[0].match(/data-start="(\d+)"/)[1]),
      time: row.match(/<time\b[^>]*>(\d{2}:\d{2})<\/time>/)?.[1],
      count: (row.match(/\bclass="[^"]*\bcare-band-record-name\b[^"]*"/g) || []).length,
      text: row.replace(/<[^>]*>/g, ""),
    };
  });
}

function markerContents(html, start) {
  return [...html.matchAll(/<g\b[^>]*\bclass="care-band-marker [^"]+"[^>]*>[\s\S]*?<\/g>/g)]
    .map(([group]) => group).find((group) => group.includes(`data-start="${start}"`)) || "";
}

test("a solitary record has its actual time beside the emoji and no grouped row", () => {
  const clock = clockContext(["formula"]);
  clock.context.renderDailyCareClock([{ ...entries[0], time: "02:10" }]);
  const html = clock.content.innerHTML;
  const marker = markerContents(html, 130);
  expect(marker).toContain("🍼");
  expect(marker).toMatch(/<text\b[^>]*\bclass="[^"]*\bcare-band-record-time\b[^"]*"[^>]*>02:10<\/text>/);
  expect(minuteRows(html)).toEqual([]);
});

test("crowded breakfast entries keep one exact-time row per minute with named items, regardless of input order", () => {
  const categories = ["formula", "pumped", "solid", "diaper", "health", "sleep"];
  const clock = clockContext(categories);
  const breakfast = [
    { ...entries[3], time: "09:00" },
    { ...entries[5], time: "09:05", diaperKind: "대변" },
    { ...entries[0], time: "09:00" },
    { ...entries[1], time: "09:00" },
    { ...entries[5], id: "urine", time: "09:00" },
    { ...entries[6], id: "med", time: "09:00", title: "약 복용 · 검수약", note: "개별 복용 메모" },
    entries[4],
  ];
  for (const records of [breakfast, [...breakfast].reverse()]) {
    clock.context.renderDailyCareClock(records);
    const html = clock.content.innerHTML, rows = minuteRows(html);
    expect(rows.map(({ start, time, count }) => [start, time, count])).toEqual([[540, "09:00", 5], [545, "09:05", 1]]);
    for (const token of ["분유", "유축모유", "이유식", "소변", "약", "🍼", "🥛", "🥣", "💧", "💊"]) expect(rows[0].text).toContain(token);
    expect(rows[0].text).not.toContain("검수약");
    expect(rows[0].text).not.toContain("개별 복용 메모");
    expect(rows[0].text).not.toContain("대변");
    expect(rows[1].text).toContain("💩");
    expect(rows[1].text).toContain("대변");
    expect(html).toContain("care-band-group-ring");
    expect(plottedMarkers(html)).toHaveLength(1);
    expect(html).toContain('class="care-band-range sleep" data-start="720" data-duration="90"');
    expect(html).toContain("총 수유량 120밀리리터");
  }
});

test("two crowded parts of a day remain distinct and leave unrelated records on the clock", () => {
  const clock = clockContext(["diaper"]);
  const times = ["17:45", "09:00", "13:20", "17:45", "09:04"];
  const records = times.map((time, i) => ({ ...entries[5], time, id: `group-${i}` }));
  clock.context.renderDailyCareClock(records);
  const html = clock.content.innerHTML;
  expect(minuteRows(html).map(({ time, count }) => [time, count])).toEqual([["09:00", 1], ["09:04", 1], ["17:45", 2]]);
  expect(plottedMarkers(html)).toHaveLength(3);
  expect(markerContents(html, 800)).toContain("13:20");
  expect(html.match(/class="care-band-group-ring"/g)).toHaveLength(2);
});

test("adjacent times across midnight retain chronological labels and filtering leaves a correctly placed solitary time", () => {
  const clock = clockContext(["diaper", "health"]);
  const records = [{ ...entries[5], time: "23:59" }, { ...entries[6], time: "00:01" }];
  clock.context.renderDailyCareClock(records);
  const rows = minuteRows(clock.content.innerHTML);
  expect(rows.map(({ start, time }) => [start, time])).toEqual([[1, "00:01"], [1439, "23:59"]]);
  expect(rows.map(({ count }) => count)).toEqual([1, 1]);
  clock.context.carePatternCategories.delete("diaper");
  clock.context.renderDailyCareClock(records);
  const html = clock.content.innerHTML;
  expect(minuteRows(html)).toEqual([]);
  const [marker] = plottedMarkers(html);
  expect(marker.start).toBe(1);
  const angle = 0.25 * Math.PI / 180;
  expect(marker.x).toBeCloseTo(180 + 112 * Math.sin(angle), 0);
  expect(marker.y).toBeCloseTo(180 - 112 * Math.cos(angle), 0);
  expect(markerContents(html, 1)).toMatch(/class="care-band-record-time"[^>]*>00:01<\/text>/);
});

test("crowded health entries distinguish medication from other health records without copying sensitive notes into labels", () => {
  const clock = clockContext(["health"]);
  const records = ["약 복용 기록", "약 복용 · 검수약", "검진 <i>확인</i>"].map((title, index) =>
    ({ ...entries[6], id: `sample-${index}`, title, note: "합성 메모 <img src=x>" }));
  clock.context.renderDailyCareClock(records);
  const [row] = minuteRows(clock.content.innerHTML);
  expect(row.count).toBe(3);
  expect(row.text.match(/💊/gu)).toHaveLength(2);
  expect(row.text).toContain("🩺");
  expect(row.text).toContain("건강");
  expect(row.text).not.toMatch(/검수약|검진|합성 메모/);
  expect(clock.content.innerHTML).not.toMatch(/<img src=x>|<i>확인<\/i>/);
  const list = timeList(["health"], records);
  for (const record of records) expect(rowFor(list, record.id)).toContain("18:00");
});

test("the live minute badge stays readable beside crowded records on render and on the following tick", () => {
  const clock = clockContext(["formula"]);
  let minute = 0;
  clock.context.Date = class extends Date {
    constructor() { super(2000, 0, 1, 9, minute); }
  };
  clock.context.dateKey = () => clock.context.carePatternDate;
  const records = Array.from({ length: 5 }, (_, i) => ({ ...entries[0], id: `minute-${i}`, time: "09:00" }));
  clock.context.renderDailyCareClock(records);
  const points = plottedMarkers(clock.content.innerHTML);
  // SVG coordinates of a time label are local to its translated record marker.
  const groups = points.map(({ x, y, start }) => {
    const group = markerContents(clock.content.innerHTML, start);
    const [, left, top] = group.match(/class="care-band-record-time-bg" x="([-\d.]+)" y="([-\d.]+)"/).map(Number);
    const box = { x: left, y: top };
    return {
      transform: { baseVal: { getItem: () => ({ matrix: { e: x, f: y } }) } },
      querySelector: () => ({ getAttribute: (attribute) => box[attribute] }),
      bounds: [[x - 10, y - 10, 20, 20], [x + left, y + top, 38, 18]],
    };
  });
  function intersectsBadge(html) {
    const [, x, y] = html.match(/class="care-band-now-label" x="([-\d.]+)" y="([-\d.]+)"/).map(Number);
    return groups.some(({ bounds }) => bounds.some(([left, top, w, h]) => left < x + 46 && left + w > x && top < y + 20 && top + h > y));
  }
  expect(intersectsBadge(clock.content.innerHTML)).toBe(false);
  const marker = { parentElement: { querySelectorAll: () => groups } };
  clock.context.document.querySelector = () => marker;
  // Exercise a full rotation so the test covers both the emoji and its new adjacent label.
  let avoided = 0;
  for (let offset = 1; offset <= 1440; offset++) {
    minute = offset;
    const date = new clock.context.Date();
    if (intersectsBadge(clock.context.careCurrentTimeMarker(date))) avoided++;
    clock.context.refreshCurrentTimeMarker();
    expect(marker.outerHTML).toContain(`data-current-minute="${date.getHours() * 60 + date.getMinutes()}"`);
    expect(intersectsBadge(marker.outerHTML)).toBe(false);
  }
  expect(avoided).toBeGreaterThan(0);
});

test("eighty records on one minute remain individually represented and respect filters", () => {
  const clock = clockContext(["health"]);
  const records = Array.from({ length: 80 }, (_, index) => ({ ...entries[6], id: `dense-${index}`, time: "12:00", title: `합성 <기록-${index}>` }));
  clock.context.renderDailyCareClock(records);
  const rows = minuteRows(clock.content.innerHTML);
  expect(rows.map(({ time, count }) => [time, count])).toEqual([["12:00", 80]]);
  expect(rows[0].text).not.toContain("합성");
  const list = timeList(["health"], records);
  for (const record of records) expect(rowFor(list, record.id)).toContain(escapeHtml(record.title));
  clock.context.carePatternCategories.clear();
  clock.context.renderDailyCareClock(records);
  expect(minuteRows(clock.content.innerHTML)).toEqual([]);
  expect(plottedMarkers(clock.content.innerHTML)).toEqual([]);
});

test("timestamp layout terminates for every minute on a saturated clock", () => {
  const clock = clockContext(["diaper"]);
  clock.context.dayOfRecords = Array.from({ length: 1440 }, (_, minute) => ({
    ...entries[5], id: `minute-${minute}`,
    time: `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`,
  }));
  vm.runInContext("renderDailyCareClock(dayOfRecords)", clock.context, { timeout: 1500 });
  const rows = minuteRows(clock.content.innerHTML);
  expect(rows.map(({ start }) => start)).toEqual(Array.from({ length: 1440 }, (_, minute) => minute));
  expect(rows.every(({ count }) => count === 1)).toBe(true);
});
