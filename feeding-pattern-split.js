function careRecordEmoji(entry, type) {
  if (type === "health" && (entry.title === "약 복용 기록" || String(entry.title || "").startsWith("약 복용 · "))) return "💊";
  return type === "diaper" ? String(entry.diaperKind || "").includes("대변") ? "💩" : String(entry.diaperKind || "").includes("소변") ? "💧" : "🧷"
    : { formula: "🍼", pumped: "🥛", breast: "🤱", solid: "🥣", sleep: "💤", health: "🩺" }[type];
}

const careClockLandmarks = [{ x: 180, y: 108 }, { x: 180, y: 252 }, { x: 180, y: 32 }, { x: 327, y: 180 }, { x: 180, y: 325 }, { x: 33, y: 180 }];

const careClockLabelHalfWidth = 19.5;
const careClockLabelHalfHeight = 10;

function careClockLabelLayout(records) {
  // Keep the central total, hour ticks, and a fallback for the current-time badge readable.
  const occupied = [
    ...careClockLandmarks.map((point, index) => ({ ...point, w: 12, h: index < 2 ? 12 : 8 })),
    { x: 180, y: 149, w: 44, h: 9 },
    { x: 180, y: 189, w: 66, h: 25 },
    { x: 180, y: 130, w: 25, h: 11 },
  ];
  const placed = new Map();
  const anchors = records.map((record) => clockPoint(record.angle, 112));
  const tryPlace = (index, point, minY, maxY) => {
    const preferredSide = point.x < 180 ? -1 : 1;
    for (const side of [preferredSide, -preferredSide]) {
      const labelX = side * 32;
      const left = Math.min(point.x - 14, point.x + labelX - careClockLabelHalfWidth);
      const right = Math.max(point.x + 14, point.x + labelX + careClockLabelHalfWidth);
      const box = { x: (left + right) / 2, y: point.y, w: (right - left) / 2, h: 16 };
      if (left < 22 || right > 338 || point.y < minY || point.y > maxY ||
          occupied.some((other) => Math.abs(other.x - box.x) < other.w + box.w + 3
            && Math.abs(other.y - box.y) < other.h + box.h + 3)) continue;
      placed.set(index, { point, labelX, outside: point !== anchors[index] });
      occupied.push(box);
      return true;
    }
    return false;
  };

  // Give every distinct time its normal position before making room for repeats.
  const seenStarts = new Set();
  const firstAtTime = [];
  const repeats = [];
  records.forEach(({ start }, index) => {
    const queue = seenStarts.has(start) ? repeats : firstAtTime;
    queue.push(index);
    seenStarts.add(start);
  });
  firstAtTime.forEach((index) => tryPlace(index, anchors[index], 32, 328));

  // Use nearby space outside the band. For extremely busy days the plot grows vertically.
  const offsets = [0, -9, 9, -18, 18, -27, 27, -36, 36, -45, 45];
  const extensionColumns = [41, 117, 193, 269].map((x) => ({ x, count: 0 }));
  [...firstAtTime, ...repeats].forEach((index) => {
    if (placed.has(index)) return;
    const { angle } = records[index];
    for (const radius of [148, 173, 198, 223]) {
      for (const offset of offsets) {
        const point = clockPoint(angle + offset, radius);
        if (tryPlace(index, point, 8, 354)) return;
      }
    }
    const anchorX = anchors[index].x;
    const column = extensionColumns.reduce((nearest, slot) => {
      if (slot.count !== nearest.count) return slot.count < nearest.count ? slot : nearest;
      return Math.abs(slot.x - anchorX) < Math.abs(nearest.x - anchorX) ? slot : nearest;
    });
    placed.set(index, { point: { x: column.x, y: 391 + column.count * 36 }, labelX: 32, outside: true });
    column.count += 1;
  });

  return records.map((record, index) => ({ ...record, ...placed.get(index), anchor: anchors[index] }));
}

function careClockBadgeObstacles(markers) {
  return markers.filter(({ point }) => point.y <= 354).flatMap(({ point, labelX }) => [
    { ...point, w: 14, h: 16 },
    { x: point.x + labelX, y: point.y, w: careClockLabelHalfWidth, h: careClockLabelHalfHeight },
  ]);
}

function careCurrentTimeMarker(now, recordPoints = []) {
  const minutes = now.getHours() * 60 + now.getMinutes();
  const angle = minutes / 4;
  const guideStart = clockPoint(angle, 88);
  const lineStart = clockPoint(angle, 134);
  const labelBase = clockPoint(angle, 165);
  const radians = angle * Math.PI / 180;
  const nearestCardinal = Math.round(angle / 90) * 90;
  const cardinalOffset = (angle - nearestCardinal + 540) % 360 - 180;
  const labelDirection = cardinalOffset < 0 ? -1 : 1;
  const labelOffset = Math.max(0, 35 - Math.abs(cardinalOffset) * 1.2) * labelDirection;
  const preferred = {
    x: Math.max(45, Math.min(315, labelBase.x + Math.cos(radians) * labelOffset)),
    y: Math.max(31, Math.min(329, labelBase.y + Math.sin(radians) * labelOffset)),
  };
  // Keep the moving badge clear of plotted records, including between renders.
  const clearsBadge = (center, point) => Math.abs(center.x - point.x) > 23 + (point.w ?? 12) || Math.abs(center.y - point.y) > 10 + (point.h ?? 12);
  let label = preferred;
  if (recordPoints.some((point) => !clearsBadge(preferred, point))) {
    const occupied = [...careClockLandmarks, ...recordPoints];
    const alternatives = [0, -12, 12, -24, 24].flatMap((offset) =>
      [158, 114].map((radius) => clockPoint(angle + offset, radius)));
    label = alternatives.find((center) =>
      center.x >= 45 && center.x <= 315 && center.y >= 31 && center.y <= 329 &&
      occupied.every((point) => clearsBadge(center, point))) || { x: 180, y: 130 };
  }
  const { x: labelX, y: labelY } = label;
  const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const accessibleTime = `${now.getHours()}시 ${now.getMinutes()}분`;
  return `<g class="care-band-current-time" data-current-minute="${minutes}" role="img" aria-label="현재 시각 ${accessibleTime}"><title>현재 시각 ${time}</title><line class="care-band-now-guide" x1="${guideStart.x.toFixed(1)}" y1="${guideStart.y.toFixed(1)}" x2="${lineStart.x.toFixed(1)}" y2="${lineStart.y.toFixed(1)}"></line><circle class="care-band-now-dot" cx="${lineStart.x.toFixed(1)}" cy="${lineStart.y.toFixed(1)}" r="3"></circle><rect class="care-band-now-label" x="${(labelX - 23).toFixed(1)}" y="${(labelY - 10).toFixed(1)}" width="46" height="20" rx="10"></rect><text class="care-band-now-text" x="${labelX.toFixed(1)}" y="${(labelY + 3.5).toFixed(1)}" text-anchor="middle">${time}</text></g>`;
}

function careDurationSector(start, duration) {
  const span = Math.min(1440, Number.isFinite(Number(duration)) ? Math.max(0, Number(duration)) : 0);
  if (!span) return "";
  if (span === 1440) return "M180 43 A137 137 0 1 1 180 317 A137 137 0 1 1 180 43 M180 93 A87 87 0 1 0 180 267 A87 87 0 1 0 180 93";
  const angle = start / 4, end = (start + span) / 4;
  const a = clockPoint(angle, 137), b = clockPoint(end, 137), c = clockPoint(end, 87), d = clockPoint(angle, 87);
  const large = span > 720 ? 1 : 0;
  return `M${a.x} ${a.y} A137 137 0 ${large} 1 ${b.x} ${b.y} L${c.x} ${c.y} A87 87 0 ${large} 0 ${d.x} ${d.y} Z`;
}

(() => {
  const CARE_TYPES = ["formula", "breast", "sleep", "diaper", "health"];

  function splitCareType(entry) {
    if (entry.category === "수유·이유식") {
      const feedingType = String(entry.feedingType || "").trim();
      const title = String(entry.title || "");
      if (feedingType === "유축모유" || title.includes("유축")) return "pumped";
      if (feedingType === "이유식" || title.includes("이유식")) return "solid";
      if (feedingType === "모유" || title.includes("모유")) return "breast";
      return "formula";
    }
    if (entry.category === "수면") return "sleep";
    if (entry.category === "기저귀") return "diaper";
    if (entry.category === "건강·병원") return "health";
    return "";
  }

  const originalQuickPresets = quickPresets;
  quickPresets = function splitFeedingQuickPresets(category) {
    return originalQuickPresets(category).map((preset) => preset.feedingType === "젖병"
      ? { ...preset, note: "분유", title: "분유 수유" }
      : preset);
  };

  const originalGrowthEntryMeta = growthEntryMeta;
  growthEntryMeta = function splitFeedingEntryMeta(entry) {
    return originalGrowthEntryMeta(entry).replace(/(^| · )젖병(?= | · |$)/g, "$1분유");
  };

  const originalRenderTodayCareSummary = renderTodayCareSummary;
  renderTodayCareSummary = function renderSplitTodayCareSummary(entries) {
    originalRenderTodayCareSummary(entries);
    const today = dateKey(new Date());
    const todayFeedings = entries.filter((entry) => entry.date === today && entry.category === "수유·이유식");
    const formulaMl = todayFeedings.filter((entry) => splitCareType(entry) === "formula").reduce((sum, entry) => sum + (Number(entry.feedingMl) || 0), 0);
    const breastMinutes = todayFeedings.filter((entry) => splitCareType(entry) === "breast").reduce((sum, entry) => sum + (Number(entry.feedingMinutes) || 0), 0);
    const note = [];
    if (formulaMl) note.push(`분유 ${formulaMl}mL`);
    if (breastMinutes) note.push(`모유 ${formatDuration(breastMinutes)}`);
    const noteElement = document.querySelector("#todayCareSummary article.feed small");
    if (noteElement && note.length) noteElement.textContent = note.join(" · ");
  };

  const originalRenderGrowthSummary = renderGrowthSummary;
  renderGrowthSummary = function renderSplitGrowthSummary(entries) {
    originalRenderGrowthSummary(entries);
    const noteElement = document.querySelector("#growthSummaryGrid .summary-card.feed small");
    if (noteElement) noteElement.textContent = noteElement.textContent.replace(/(^| · )젖병(?= | · |$)/g, "$1분유");
  };

  growthCareType = splitCareType;
  carePatternCategories.clear();
  CARE_TYPES.forEach((type) => carePatternCategories.add(type));

  function installSplitControls() {
    const legend = document.querySelector(".care-rhythm-legend");
    if (legend) legend.innerHTML = '<span class="formula">분유</span><span class="breast">모유</span><span class="sleep">수면</span><span class="diaper">기저귀</span><span class="health">건강</span>';

    const categories = document.querySelector("#carePatternCategories");
    if (categories) categories.innerHTML = [
      '<button type="button" class="formula active" data-pattern-category="formula" aria-pressed="true"><i>mL</i>분유</button>',
      '<button type="button" class="breast active" data-pattern-category="breast" aria-pressed="true"><i>M</i>모유</button>',
      '<button type="button" class="sleep active" data-pattern-category="sleep" aria-pressed="true"><i>Zz</i>수면</button>',
      '<button type="button" class="diaper active" data-pattern-category="diaper" aria-pressed="true"><i>D</i>기저귀</button>',
      '<button type="button" class="health active" data-pattern-category="health" aria-pressed="true"><i>!</i>건강</button>',
    ].join("");

    const bottleOption = [...document.querySelectorAll("#growthFeedingType option")].find((option) => option.value === "젖병");
    if (bottleOption) bottleOption.textContent = "분유";
  }

  renderDailyCareClock = function renderSplitDailyCareClock(entries) {
    const date = parseDate(carePatternDate);
    const today = dateKey(new Date());
    const dayEntries = entries.filter((entry) => entry.date === carePatternDate && growthCareType(entry));
    const items = dayEntries.filter((entry) => carePatternCategories.has(growthCareType(entry)));
    const clockItems = items.filter((entry) => /^([01]\d|2[0-3]):[0-5]\d$/.test(entry.time));
    const positive = (value) => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0;
    const sum = (type, field) => dayEntries.filter((entry) => growthCareType(entry) === type).reduce((total, entry) => total + positive(entry[field]), 0);
    const count = (type) => dayEntries.filter((entry) => growthCareType(entry) === type).length;
    const formulaMl = sum("formula", "feedingMl");
    const pumpedMl = sum("pumped", "feedingMl");
    const breastMinutes = sum("breast", "feedingMinutes");
    const sleepTotal = sum("sleep", "sleepMinutes");
    const ml = (value) => Math.round(value).toLocaleString("ko-KR");
    const dayLabel = carePatternDate === today ? "오늘" : "선택한 날";
    document.querySelector("#carePatternDateLabel").textContent = `${date.getMonth() + 1}월 ${date.getDate()}일 · ${carePatternDate === today ? "오늘" : ["일", "월", "화", "수", "목", "금", "토"][date.getDay()] + "요일"}`;
    document.querySelector("#carePatternDateNav [data-pattern-day='1']").disabled = carePatternDate >= today;

    // Clock geometry uses the same start time and duration as the editable list.
    const sector = careDurationSector;
    const records = clockItems.map((entry) => {
      const [hour, minute] = entry.time.split(":").map(Number);
      const start = hour * 60 + minute;
      const type = growthCareType(entry);
      const duration = type === "sleep" ? positive(entry.sleepMinutes) : type === "breast" ? positive(entry.feedingMinutes) : 0;
      const label = { formula: "분유", pumped: "유축", breast: "직수", solid: "이유식", sleep: "수면", diaper: "기저귀", health: "건강" }[type];
      const detail = ["formula", "pumped", "solid"].includes(type) && positive(entry.feedingMl) ? `${Number(entry.feedingMl)}mL`
        : type === "breast" ? [entry.feedingSide, duration ? formatDuration(duration) : ""].filter(Boolean).join(" · ")
        : type === "sleep" && duration ? formatDuration(duration)
        : type === "health" ? [entry.title, positive(entry.temperature) ? `${Number(entry.temperature)}°C` : ""].filter(Boolean).join(" · ")
        : type === "diaper" ? entry.diaperKind || entry.title : entry.title;
      const title = `<title>${escapeHtml(`${entry.time} ${label} ${detail || ""}`)}</title>`;
      const span = Math.min(1440, duration);
      const range = duration ? `<path class="care-band-range ${type}" data-start="${start}" data-duration="${span}" d="${sector(start, duration)}" fill-rule="evenodd">${title}</path>` : "";
      if (type === "sleep" && duration) return { range };
      const angle = (start + span / 2) / 4;
      const emoji = careRecordEmoji(entry, type);
      return { range, type, start, angle, emoji, title, label, detail, entry };
    });
    const plotted = careClockLabelLayout(records.filter((record) => record.emoji));
    const recordPoints = careClockBadgeObstacles(plotted);
    const top = plotted.reduce((edge, { point }) => Math.min(edge, Math.floor(point.y) - 16), 20);
    const bottom = plotted.reduce((edge, { point }) => Math.max(edge, Math.ceil(point.y) + 16), 340);
    const guides = new Map();
    const markers = plotted.map(({ point, labelX, outside, anchor, start, type, emoji, title, entry }) => {
      if (outside) guides.set(start, anchor);
      const label = `<rect class="care-band-record-time-bg" x="${labelX - careClockLabelHalfWidth}" y="-${careClockLabelHalfHeight}" width="${2 * careClockLabelHalfWidth}" height="${2 * careClockLabelHalfHeight}" rx="5"></rect><text class="care-band-record-time" x="${labelX}" y="4.3" text-anchor="middle">${entry.time}</text>`;
      const surface = outside
        ? `<rect class="care-band-outer-record" x="${labelX < 0 ? labelX - careClockLabelHalfWidth - 2 : -12}" y="-11" width="66" height="22" rx="11"></rect>`
        : "";
      return `<g class="care-band-marker ${type}" data-start="${start}" transform="translate(${point.x.toFixed(1)} ${point.y.toFixed(1)})">${title}${surface}<circle class="care-band-record-background" cx="0" cy="0" r="10"></circle><text class="care-band-record-symbol" x="0" y="0" text-anchor="middle" dominant-baseline="central" aria-hidden="true">${emoji}</text>${label}</g>`;
    });
    const anchors = [...guides.values()].map(({ x, y }) =>
      `<circle class="care-band-record-anchor" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.5" aria-hidden="true"></circle>`).join("");
    const ticks = Array.from({ length: 24 }, (_, hour) => {
      const inner = clockPoint(hour * 15, 90), outer = clockPoint(hour * 15, hour % 6 === 0 ? 96 : 93);
      return `<line class="care-band-tick" x1="${inner.x.toFixed(1)}" y1="${inner.y.toFixed(1)}" x2="${outer.x.toFixed(1)}" y2="${outer.y.toFixed(1)}"></line>`;
    }).join("");
    const feedingMetric = (type, label, value, unit) => `<article class="${type}"><span><i aria-hidden="true"></i>${label}</span><strong>${value}<small>${unit}</small></strong></article>`;
    const otherMetric = (type, label, value) => `<span class="${type}"><i aria-hidden="true"></i>${label} ${value}</span>`;
    const total = ml(formulaMl);
    const totalSize = total.length > 7 ? 28 : total.length > 5 ? 36 : 44;
    const currentTimeMarker = carePatternDate === today ? careCurrentTimeMarker(new Date(), recordPoints) : "";
    document.querySelector("#carePatternContent").innerHTML = `
      <section class="care-band-card" aria-label="${dayLabel} 수유 합계">
        <header class="care-band-heading"><strong>${dayLabel} 수유 합계</strong><span>${date.getMonth() + 1}월 ${date.getDate()}일</span></header>
        <div class="care-clock-wrap">
          <svg class="care-clock care-band-dial" viewBox="20 ${top} 320 ${bottom - top}" role="img" aria-label="${date.getMonth() + 1}월 ${date.getDate()}일 24시간 돌봄 패턴, 총 수유량 ${total}밀리리터, 분유 ${ml(formulaMl)}밀리리터, 유축 ${ml(pumpedMl)}밀리리터, 직수 ${breastMinutes}분, 수면 ${sleepTotal}분, 이유식 ${count("solid")}회, 기저귀 ${count("diaper")}회, 건강 ${count("health")}회. 00시는 위, 06시는 오른쪽, 12시는 아래, 18시는 왼쪽. 이모지는 기록 종류, 채운 구간은 시간 범위.">
            <defs><linearGradient id="careClockDayNight" x1="0" y1="0" x2="0" y2="1"><stop class="care-band-night-color"></stop><stop class="care-band-transition-color" offset=".5"></stop><stop class="care-band-day-color" offset="1"></stop></linearGradient></defs>
            <circle class="care-band-track" cx="180" cy="180" r="112"></circle>
            ${records.map((record) => record.range).join("")}${ticks}${anchors}${currentTimeMarker}${markers.join("")}
            <svg class="care-band-period" x="169" y="97" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle class="care-band-period-background" cx="12" cy="12" r="12"></circle><path class="care-band-period-fill" d="M20 15A9 9 0 0 1 9 4 9 9 0 1 0 20 15Z"></path></svg>
            <svg class="care-band-period" x="169" y="241" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle class="care-band-period-background" cx="12" cy="12" r="12"></circle><circle class="care-band-period-fill" cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"></path></svg>
            <text class="care-band-hour" x="180" y="37" text-anchor="middle">00</text><text class="care-band-hour" x="327" y="185" text-anchor="middle">06</text><text class="care-band-hour" x="180" y="330" text-anchor="middle">12</text><text class="care-band-hour" x="33" y="185" text-anchor="middle">18</text>
            <text class="care-band-caption" x="180" y="154" text-anchor="middle">분유 수유량</text><text class="care-band-total" x="180" y="201" text-anchor="middle" style="font-size:${totalSize}px">${total}<tspan class="care-band-unit" dx="4">mL</tspan></text>
          </svg>
        </div>
        <div class="care-band-feeding">${feedingMetric("formula", "분유", ml(formulaMl), "mL")}${feedingMetric("pumped", "유축", ml(pumpedMl), "mL")}${feedingMetric("breast", "직수", Math.round(breastMinutes).toLocaleString("ko-KR"), "분")}</div>
        <div class="care-band-other">${otherMetric("sleep", "수면", formatDuration(sleepTotal))}${otherMetric("diaper", "기저귀", `${count("diaper")}회`)}${otherMetric("solid", "이유식", `${count("solid")}회`)}${count("health") ? otherMetric("health", "건강", `${count("health")}회`) : ""}</div>
        <p class="care-band-guide">${clockItems.length ? "이모지는 기록 종류 · 채운 구간은 시간 범위" : "이 날짜에는 시간 기록이 없어요."}</p>
      </section>`;
  };

  function refreshCurrentTimeMarker() {
    const marker = document.querySelector(".care-band-current-time");
    if (!marker) return;
    const now = new Date();
    if (carePatternDate !== dateKey(now)) {
      marker.remove();
      return;
    }
    const plotted = Array.from(marker.parentElement.querySelectorAll(".care-band-marker"), (group) => {
      const { e: x, f: y } = group.transform.baseVal.getItem(0).matrix;
      const background = group.querySelector(".care-band-record-time-bg");
      return { point: { x, y }, labelX: Number(background?.getAttribute("x")) + careClockLabelHalfWidth };
    });
    const recordPoints = careClockBadgeObstacles(plotted);
    marker.outerHTML = careCurrentTimeMarker(now, recordPoints);
  }

  function scheduleCurrentTimeRefresh() {
    if (typeof window === "undefined" || typeof window.setTimeout !== "function") return;
    const delay = 60050 - Date.now() % 60000;
    window.setTimeout(() => {
      refreshCurrentTimeMarker();
      scheduleCurrentTimeRefresh();
    }, delay);
  }

  renderWeeklyCarePattern = function renderSplitWeeklyCarePattern(entries) {
    const end = dateKey(new Date());
    const days = Array.from({ length: 7 }, (_, index) => addDays(end, index - 6));
    const data = days.map((day) => {
      const items = entries.filter((entry) => entry.date === day);
      return {
        day,
        formula: items.filter((entry) => splitCareType(entry) === "formula").reduce((sum, entry) => sum + (Number(entry.feedingMl) || 0), 0),
        breast: items.filter((entry) => splitCareType(entry) === "breast").reduce((sum, entry) => sum + (Number(entry.feedingMinutes) || 0), 0),
        sleep: items.filter((entry) => splitCareType(entry) === "sleep").reduce((sum, entry) => sum + (Number(entry.sleepMinutes) || 0), 0),
        diaper: items.filter((entry) => splitCareType(entry) === "diaper").length,
        health: items.filter((entry) => splitCareType(entry) === "health").length,
      };
    });
    const maxima = Object.fromEntries(CARE_TYPES.map((type) => [type, Math.max(1, ...data.map((item) => item[type]))]));
    const hasData = data.some((item) => CARE_TYPES.some((type) => carePatternCategories.has(type) && item[type]));
    if (!hasData) {
      document.querySelector("#carePatternContent").innerHTML = '<div class="care-rhythm-empty"><strong>기록이 쌓이면 리듬이 보여요</strong><span>위의 빠른 기록이나 타이머로 오늘부터 시작해 보세요.</span></div>';
      return;
    }
    const labels = { formula: "분유", breast: "모유", sleep: "수면", diaper: "기저귀", health: "건강" };
    const values = { formula: (value) => `${value}mL`, breast: (value) => formatDuration(value), sleep: (value) => formatDuration(value), diaper: (value) => `${value}회`, health: (value) => `${value}회` };
    document.querySelector("#carePatternContent").innerHTML = `<div class="care-rhythm-chart split-feeding">${data.map((item) => {
      const date = parseDate(item.day);
      const isToday = item.day === end;
      const height = (value, max) => value ? Math.max(12, Math.round((value / max) * 100)) : 4;
      const bars = CARE_TYPES.filter((type) => carePatternCategories.has(type)).map((type) => `<i class="${type}" style="--bar:${height(item[type], maxima[type])}%" title="${labels[type]} ${values[type](item[type])}"></i>`).join("");
      return `<article class="care-rhythm-day ${isToday ? "today" : ""}" aria-label="${date.getMonth() + 1}월 ${date.getDate()}일, 분유 ${item.formula}밀리리터, 모유 ${item.breast}분, 수면 ${item.sleep}분, 기저귀 ${item.diaper}회, 건강 ${item.health}회"><div class="care-rhythm-bars">${bars}</div><strong>${isToday ? "오늘" : ["일", "월", "화", "수", "목", "금", "토"][date.getDay()]}</strong><span>${date.getDate()}</span></article>`;
    }).join("")}</div>`;
  };

  renderCareIntervals = function renderSplitCareIntervals(entries) {
    const start = addDays(dateKey(new Date()), -6);
    const categoryInfo = {
      formula: { label: "분유", className: "formula" },
      breast: { label: "모유", className: "breast" },
      sleep: { label: "수면", className: "sleep" },
      diaper: { label: "기저귀", className: "diaper" },
      health: { label: "건강", className: "health" },
    };
    const cards = CARE_TYPES.filter((type) => carePatternCategories.has(type)).map((type) => {
      const times = entries.filter((entry) => entry.date >= start && splitCareType(entry) === type && entry.time).map(entryDateTime).filter(Boolean).sort((a, b) => a - b);
      const gaps = times.slice(1).map((time, index) => Math.round((time - times[index]) / 60000)).filter((gap) => gap > 0 && gap < 1440);
      const average = gaps.length ? Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length) : 0;
      const recent = gaps.at(-1) || 0;
      const info = categoryInfo[type];
      return `<article class="care-interval-card ${info.className}"><span>${info.label} 평균 간격</span><strong>${average ? formatDuration(average) : "—"}</strong><small>${recent ? `최근 간격 ${formatDuration(recent)}` : "간격 계산을 위한 기록이 더 필요해요"}</small><div><i style="--progress:${average ? Math.min(100, average / 360 * 100) : 0}%"></i></div></article>`;
    });
    document.querySelector("#carePatternContent").innerHTML = `<div class="care-interval-grid">${cards.join("")}</div><p class="care-pattern-note">최근 7일의 기록 시작 시간을 기준으로 계산했어요.</p>`;
  };

  installSplitControls();
  scheduleCurrentTimeRefresh();
  renderGrowth();
})();
