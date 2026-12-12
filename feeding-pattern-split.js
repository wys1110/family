const careClockPeriodSize = 22;
const careClockDoubleTapMs = 350;
const careClockPeriods = [
  { name: "moon", x: 180, y: 97, icon: '<path class="care-band-period-fill" d="M20 15A9 9 0 0 1 9 4 9 9 0 1 0 20 15Z"></path>' },
  { name: "sun", x: 180, y: 263, icon: '<circle class="care-band-period-fill" cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"></path>' },
];

function careRecordEmoji(entry, type) {
  if (type === "health" && readGrowthMedication(entry)) return "💊";
  return type === "diaper" ? String(entry.diaperKind || "").includes("대변") ? "💩" : String(entry.diaperKind || "").includes("소변") ? "💧" : "🧷"
    : { formula: "🍼", pumped: "🥛", breast: "🤱", solid: "🥣", sleep: "💤", health: "🩺" }[type];
}

function careClockRecordName(record) {
  if (record.type === "pumped") return "유축모유";
  if (record.medications) return `약 ${record.medications.length}개`;
  if (record.emoji === "💊") return "약";
  if (record.type === "diaper") {
    const kind = String(record.entry.diaperKind || "");
    const kinds = ["소변", "대변"].filter((value) => kind.includes(value));
    if (kinds.length) return kinds.join("·");
  }
  return record.label;
}

function careClockRecordDetail({ entry, type, emoji, medications }) {
  if (medications) return medications.map((item) => readGrowthMedication(item).name || "약 복용").join(" · ");
  const positive = (value) => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0;
  const volume = positive(entry.feedingMl);
  if (type === "solid") {
    // Quick records store cc in a structured note. Older notes can instead contain a measured weight.
    const portion = String(entry.note || "").trim().match(/^[^\d\r\n]{0,80}?(\d+(?:\.\d+)?)\s*(cc|mL|g)$/i);
    if (portion && positive(portion[1])) {
      const unit = portion[2].toLowerCase();
      if (unit === "g" || !volume || Number(portion[1]) === volume) {
        return `${portion[1]}${unit === "ml" ? "mL" : unit}`;
      }
    }
  }
  if (["formula", "pumped", "solid"].includes(type)) return volume ? `${volume.toLocaleString("ko-KR")}mL` : "";
  if (type === "breast") {
    const side = ["왼쪽", "오른쪽", "양쪽"].includes(entry.feedingSide) ? entry.feedingSide : "";
    const minutes = positive(entry.feedingMinutes);
    return [side, minutes ? formatDuration(minutes) : ""].filter(Boolean).join(" ");
  }
  if (emoji === "💊") {
    const medication = readGrowthMedication(entry);
    return [medication?.name, medication?.portion].filter(Boolean).join(" · ");
  }
  const temperature = type === "health" ? positive(entry.temperature) : 0;
  return temperature ? `${temperature}°C` : "";
}

function careClockEmojiLayout(records) {
  const groups = [];
  const seenStarts = new Set();
  const firstAtTime = [];
  const repeats = [];
  for (const record of records) {
    (seenStarts.has(record.start) ? repeats : firstAtTime).push(record);
    seenStarts.add(record.start);
  }
  // Keep records at their true angle when a position on the thicker band is free.
  const radii = [108, 81, 136];
  for (const record of [...firstAtTime, ...repeats]) {
    const angle = record.start / 4;
    const positions = [0, -9, 9, -16, 16, -23, 23].flatMap((offset) =>
      radii.map((radius) => clockPoint(angle + offset, radius)));
    const point = positions.find((p) =>
      careClockPeriods.every(({ x, y }) => Math.hypot(p.x - x, p.y - y) >= careClockPeriodSize / 2 + 14)
      && groups.every((group) => Math.hypot(p.x - group.point.x, p.y - group.point.y) >= 26.9));
    if (point) {
      groups.push({ point, records: [record] });
      continue;
    }
    // Crowded times share an icon. A tap can still reveal every individual record.
    const timeDistance = ({ start }) => Math.min(Math.abs(start - record.start), 1440 - Math.abs(start - record.start));
    const group = groups.reduce((best, candidate) => {
      const difference = timeDistance(candidate.records[0]) - timeDistance(best.records[0]);
      return difference < 0 || (difference === 0 && candidate.records.length < best.records.length) ? candidate : best;
    });
    group.records.push(record);
  }
  return groups.sort((a, b) => a.records[0].start - b.records[0].start);
}

function bindCareClockSelection(content, groups) {
  const dial = content.querySelector?.(".care-band-dial");
  if (!dial) return;
  const output = content.querySelector(".care-band-selection");
  const label = output.querySelector(".care-band-selection-label");
  const detail = output.querySelector(".care-band-selection-detail");
  const announcement = content.querySelector(".care-band-selection-announcement");
  let active = null;
  let index = -1;
  let previousTap = null;

  function clear() {
    active?.setAttribute("aria-pressed", "false");
    active = null;
    index = -1;
    output.hidden = true;
    delete output.dataset.careEntryId;
    delete output.dataset.medicationGroupId;
    output.removeAttribute("aria-label");
    label.textContent = "";
    detail.textContent = "";
    announcement.textContent = "";
  }

  function select(marker) {
    const { records } = groups[Number(marker.dataset.markerIndex)];
    if (active !== marker) clear();
    index += 1;
    if (index >= records.length) {
      clear();
      return;
    }
    active = marker;
    active.setAttribute("aria-pressed", "true");
    const record = records[index];
    const position = records.length > 1 ? ` · ${index + 1}/${records.length}` : "";
    label.textContent = `${record.entry.time} ${careClockRecordName(record)}${position}`;
    detail.textContent = careClockRecordDetail(record);
    const fullDetail = record.medications ? record.medications.map(growthMedicationDetail).join(", ") : detail.textContent;
    const description = [label.textContent, fullDetail].filter(Boolean).join(" ");
    const id = String(record.entry.id ?? "");
    output.disabled = !id;
    delete output.dataset.careEntryId;
    delete output.dataset.medicationGroupId;
    if (id) output.dataset[record.medications ? "medicationGroupId" : "careEntryId"] = id;
    output.setAttribute("aria-label", id ? `${description} 기록 수정` : description);
    output.hidden = false;
    announcement.textContent = description;
  }

  function eventMarker(event) {
    const marker = event.target.closest?.("[data-marker-index]");
    return marker && dial.contains(marker) ? marker : null;
  }

  dial.addEventListener("click", (event) => {
    const marker = eventMarker(event);
    const pointerClick = event.detail > 0 || event.pointerType === "touch" || event.pointerType === "pen";
    const elapsed = pointerClick && previousTap?.marker === marker ? event.timeStamp - previousTap.time : Infinity;
    const doubleTap = elapsed >= 0 && elapsed <= careClockDoubleTapMs;
    previousTap = marker && pointerClick && !doubleTap ? { marker, time: event.timeStamp } : null;
    if (!marker) return;
    // Edit the record revealed by the first tap before a grouped marker can advance.
    if (!doubleTap || output.hidden) select(marker);
    if (doubleTap && !output.hidden && !output.disabled) output.click();
  });

  dial.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      previousTap = null;
      clear();
      return;
    }
    const marker = eventMarker(event);
    if (!["Enter", " "].includes(event.key) || !marker) return;
    previousTap = null;
    event.preventDefault();
    select(marker);
  });
}

function careCurrentTimeMarker(now) {
  const minutes = now.getHours() * 60 + now.getMinutes();
  const angle = minutes / 4;
  const inner = clockPoint(angle, 69);
  const outer = clockPoint(angle, 146);
  const time = `${now.getHours()}시 ${now.getMinutes()}분`;
  return `<g class="care-band-current-time" data-current-minute="${minutes}" role="img" aria-label="현재 시각 ${time}"><line class="care-band-now-guide" x1="${inner.x.toFixed(1)}" y1="${inner.y.toFixed(1)}" x2="${outer.x.toFixed(1)}" y2="${outer.y.toFixed(1)}"></line><circle class="care-band-now-dot" cx="${outer.x.toFixed(1)}" cy="${outer.y.toFixed(1)}" r="3"></circle></g>`;
}

function careDurationSector(start, duration) {
  const span = Math.min(1440, Number.isFinite(Number(duration)) ? Math.max(0, Number(duration)) : 0);
  if (!span) return "";
  const outer = 150, inner = 67;
  if (span === 1440) {
    return `M180 ${180 - outer} A${outer} ${outer} 0 1 1 180 ${180 + outer} A${outer} ${outer} 0 1 1 180 ${180 - outer} M180 ${180 - inner} A${inner} ${inner} 0 1 0 180 ${180 + inner} A${inner} ${inner} 0 1 0 180 ${180 - inner}`;
  }
  const angle = start / 4, end = (start + span) / 4;
  const a = clockPoint(angle, outer), b = clockPoint(end, outer);
  const c = clockPoint(end, inner), d = clockPoint(angle, inner);
  const large = span > 720 ? 1 : 0;
  return `M${a.x} ${a.y} A${outer} ${outer} 0 ${large} 1 ${b.x} ${b.y} L${c.x} ${c.y} A${inner} ${inner} 0 ${large} 0 ${d.x} ${d.y} Z`;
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
    const occasions = groupGrowthMedications(dayEntries);
    const count = (type) => occasions.filter(([entry]) => growthCareType(entry) === type).length;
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
    const records = groupGrowthMedications(clockItems).map((group) => {
      const [entry] = group;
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
      return { range, type, start, emoji: careRecordEmoji(entry, type), label, entry, medications: group.length > 1 ? group : null };
    });
    const groups = careClockEmojiLayout(records.filter(({ emoji }) => emoji));
    const hint = groups.length ? "이모지를 눌러<br><strong>기록 보기</strong>"
      : clockItems.length ? "시간별 기록에서<br><strong>기록 보기</strong>" : "<strong>시간 기록 없음</strong>";
    const selectionHelp = groups.length ? " 이모지를 누르면 기록 내용을 볼 수 있어요. 이모지를 빠르게 두 번 누르거나 선택하고 가운데를 누르면 수정할 수 있어요." : "";
    const markers = groups.map(({ point, records }, index) => {
      const first = records[0];
      const kind = careClockRecordName(first);
      const description = records.length === 1 ? `${first.entry.time} ${kind}` : `${first.entry.time} 부근 기록 ${records.length}건, 누를 때마다 다음 기록`;
      return `<g class="care-band-marker ${first.type}" data-start="${first.start}" data-marker-index="${index}" data-record-count="${records.length}" transform="translate(${point.x.toFixed(1)} ${point.y.toFixed(1)})" tabindex="0" role="button" aria-pressed="false" aria-label="${escapeHtml(description)}"><circle class="care-band-record-background" cx="0" cy="0" r="12"></circle><text class="care-band-record-symbol" x="0" y="0" text-anchor="middle" dominant-baseline="central" aria-hidden="true">${first.emoji}</text></g>`;
    });
    const ticks = Array.from({ length: 24 }, (_, hour) => {
      const inner = clockPoint(hour * 15, 69), outer = clockPoint(hour * 15, hour % 6 === 0 ? 75 : 72);
      return `<line class="care-band-tick" x1="${inner.x.toFixed(1)}" y1="${inner.y.toFixed(1)}" x2="${outer.x.toFixed(1)}" y2="${outer.y.toFixed(1)}"></line>`;
    }).join("");
    const periodMarkers = careClockPeriods.map(({ name, x, y, icon }) =>
      `<svg class="care-band-period ${name}" x="${x - careClockPeriodSize / 2}" y="${y - careClockPeriodSize / 2}" width="${careClockPeriodSize}" height="${careClockPeriodSize}" viewBox="0 0 24 24" aria-hidden="true"><circle class="care-band-period-background" cx="12" cy="12" r="12"></circle>${icon}</svg>`).join("");
    const feedingMetric = (type, label, value, unit) => `<article class="${type}"><span><i aria-hidden="true"></i>${label}</span><strong>${value}<small>${unit}</small></strong></article>`;
    const otherMetric = (type, label, value) => `<span class="${type}"><i aria-hidden="true"></i>${label} ${value}</span>`;
    const total = ml(formulaMl);
    const currentTimeMarker = carePatternDate === today ? careCurrentTimeMarker(new Date()) : "";
    const content = document.querySelector("#carePatternContent");
    content.innerHTML = `
      <section class="care-band-card" aria-label="${dayLabel} 수유 합계">
        <header class="care-band-heading"><strong>${dayLabel} 수유 합계</strong><span>${date.getMonth() + 1}월 ${date.getDate()}일</span></header>
        <div class="care-clock-wrap">
          <svg class="care-clock care-band-dial" viewBox="10 10 340 340" role="group" aria-label="${date.getMonth() + 1}월 ${date.getDate()}일 24시간 돌봄 패턴, 분유 ${total}밀리리터, 유축 ${ml(pumpedMl)}밀리리터, 직수 ${breastMinutes}분, 수면 ${sleepTotal}분, 이유식 ${count("solid")}회, 기저귀 ${count("diaper")}회, 건강 ${count("health")}회. 00시는 위, 06시는 오른쪽, 12시는 아래, 18시는 왼쪽.${selectionHelp} 채운 구간은 시간 범위.">
            <defs><linearGradient id="careClockDayNight" x1="0" y1="0" x2="0" y2="1"><stop class="care-band-night-color"></stop><stop class="care-band-transition-color" offset=".5"></stop><stop class="care-band-day-color" offset="1"></stop></linearGradient></defs>
            <circle class="care-band-track" cx="180" cy="180" r="108.5"></circle>
            ${records.map((record) => record.range).join("")}${ticks}${currentTimeMarker}${periodMarkers}${markers.join("")}
            <text class="care-band-hour" x="180" y="24" text-anchor="middle">00</text><text class="care-band-hour" x="340" y="184" text-anchor="middle">06</text><text class="care-band-hour" x="180" y="344" text-anchor="middle">12</text><text class="care-band-hour" x="20" y="184" text-anchor="middle">18</text>
          </svg>
          <button type="button" class="care-band-selection" aria-haspopup="dialog" aria-controls="growthDialog" hidden><span class="care-band-selection-label"></span><span class="care-band-selection-detail"></span></button>
          <div class="care-band-hint">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg>
            <span>${hint}</span>
          </div>
          <span class="care-band-selection-announcement" role="status"></span>
        </div>
        <div class="care-band-feeding">${feedingMetric("formula", "분유", ml(formulaMl), "mL")}${feedingMetric("pumped", "유축", ml(pumpedMl), "mL")}${feedingMetric("breast", "직수", Math.round(breastMinutes).toLocaleString("ko-KR"), "분")}</div>
        <div class="care-band-other">${otherMetric("sleep", "수면", formatDuration(sleepTotal))}${otherMetric("diaper", "기저귀", `${count("diaper")}회`)}${otherMetric("solid", "이유식", `${count("solid")}회`)}${count("health") ? otherMetric("health", "건강", `${count("health")}회`) : ""}</div>
        ${groups.length ? '<p class="care-band-guide">이모지를 빠르게 두 번 누르거나, 기록을 고른 뒤 가운데를 눌러 수정할 수 있어요.</p>' : ""}
      </section>`;
    bindCareClockSelection(content, groups);
  };

  function refreshCurrentTimeMarker() {
    const marker = document.querySelector(".care-band-current-time");
    if (!marker) return;
    const now = new Date();
    if (carePatternDate !== dateKey(now)) {
      marker.remove();
      return;
    }
    marker.outerHTML = careCurrentTimeMarker(now);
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
