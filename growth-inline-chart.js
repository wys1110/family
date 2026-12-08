(() => {
  const insightRow = document.querySelector("#growthInsightRow");
  if (!insightRow || document.documentElement.dataset.growthInlineChartBound === "true") return;

  document.documentElement.dataset.growthInlineChartBound = "true";

  const metrics = {
    height: { label: "키", unit: "cm", decimals: 1, color: "var(--theme-growth-height)" },
    weight: { label: "몸무게", unit: "kg", decimals: 2, color: "var(--theme-growth-weight)" },
    head: { label: "머리둘레", unit: "cm", decimals: 1, color: "var(--theme-growth-head)" },
  };

  let renderQueued = false;
  let rendering = false;
  let lastSignature = "";
  let historyExpanded = false;
  let historyOpen = false;
  let selectedEntryId = "";
  let historyToggleFocusPending = false;
  let chartGesture = null;
  let plotRecords = new Map();

  const plotLeft = 38;
  const plotRight = 282;

  const escapeText = (value = "") => String(value).replace(/[&<>'"]/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "'": "&#39;",
    '"': "&quot;",
  })[character]);

  const numberValue = (value) => {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : null;
  };

  const measurementEntries = () => {
    if (typeof activeBabyEntries !== "function") return [];
    return activeBabyEntries()
      .filter((entry) => Object.keys(metrics).some((key) => numberValue(entry[key]) !== null))
      .sort((a, b) => `${a.date}T${a.time || "00:00"}`.localeCompare(`${b.date}T${b.time || "00:00"}`));
  };

  const formatDate = (value, includeYear = false) => {
    if (!value) return "";
    const [year, month, day] = value.split("-").map(Number);
    return includeYear
      ? `${year}.${String(month).padStart(2, "0")}.${String(day).padStart(2, "0")}`
      : `${month}.${day}`;
  };

  const dayNumber = (date) => Date.parse(`${date}T00:00:00Z`) / 86400000;

  const chartLayout = (entries) => {
    const days = entries.map((entry) => dayNumber(entry.date));
    const firstDay = days[0];
    const lastDay = days.at(-1);
    const repeatedDays = days.filter((day, index) => day === days[index - 1]);
    const width = plotRight - plotLeft;
    // Leave room for same-day records without crowding out the elapsed date scale.
    const repeatGap = repeatedDays.length
      ? Math.min(14, width / repeatedDays.length * (firstDay === lastDay ? 1 : 0.5))
      : 0;
    const dateWidth = width - repeatGap * repeatedDays.length;
    const xForDay = (day) => {
      const fraction = firstDay === lastDay ? 0.5 : (day - firstDay) / (lastDay - firstDay);
      const previousRepeats = repeatedDays.filter((repeatDay) => repeatDay < day).length;
      return plotLeft + fraction * dateWidth + previousRepeats * repeatGap;
    };
    let indexWithinDay = 0;
    const records = new Map(entries.map((entry, index) => {
      const day = days[index];
      indexWithinDay = day === days[index - 1] ? indexWithinDay + 1 : 0;
      return [String(entry.id), { entry, x: xForDay(day) + indexWithinDay * repeatGap }];
    }));
    return { firstDay, lastDay, xForDay, records };
  };

  const babyMilestones = () => {
    const birthDate = typeof activeBaby === "function" ? activeBaby()?.birthDate : "";
    const birthDay = dayNumber(birthDate);
    if (!Number.isFinite(birthDay) || new Date(birthDay * 86400000).toISOString().slice(0, 10) !== birthDate) return [];
    const [year, month, day] = birthDate.split("-").map(Number);
    const birthday = Date.UTC(year + 1, month - 1, Math.min(day, new Date(Date.UTC(year + 1, month, 0)).getUTCDate())) / 86400000;
    // Birth is day one for the 100-day celebration; 돌 is the next calendar birthday.
    return [{ label: "100일", day: birthDay + 99 }, { label: "돌", day: birthday }];
  };

  const formatValue = (value, metricKey, withUnit = true) => {
    const number = numberValue(value);
    if (number === null) return "—";
    const metric = metrics[metricKey];
    const text = number.toLocaleString("ko-KR", {
      minimumFractionDigits: 0,
      maximumFractionDigits: metric.decimals,
    });
    return withUnit ? `${text}${metric.unit}` : text;
  };

  const readingValue = (entry, key) => {
    const value = formatValue(entry[key], key, false);
    return value === "—" ? value : `${escapeText(value)}<small>${metrics[key].unit}</small>`;
  };

  const displayDate = ({ date, time }) => `${formatDate(date, true)}${time ? ` · ${time}` : ""}`;
  const dateTime = ({ date, time }) => `${date}${time ? `T${time}` : ""}`;

  const historyRows = (entries) => {
    const ordered = [...entries].reverse();
    const visibleEntries = historyExpanded ? ordered : ordered.slice(0, 5);
    const rows = visibleEntries.map((entry) => {
      const accessibleValues = Object.keys(metrics)
        .map((key) => `${metrics[key].label} ${formatValue(entry[key], key)}`)
        .join(", ");
      return `
        <button type="button" class="growth-inline-history-row"
          data-growth-inline-entry="${escapeText(entry.id)}"
          aria-label="${escapeText(formatDate(entry.date, true))} ${escapeText(accessibleValues)} 기록 수정">
          <time datetime="${escapeText(entry.date)}">${escapeText(formatDate(entry.date, true))}${entry.time ? `<small>${escapeText(entry.time)}</small>` : ""}</time>
          <span class="growth-inline-history-values">
            ${Object.keys(metrics).map((key) => `<b><small>${escapeText(metrics[key].label)}</small>${escapeText(formatValue(entry[key], key))}</b>`).join("")}
          </span>
          <i>수정</i>
        </button>`;
    }).join("");
    const toggle = ordered.length > 5
      ? `<button type="button" class="growth-inline-history-toggle" data-growth-inline-history-toggle aria-expanded="${historyExpanded}">${historyExpanded ? "최근 기록만 보기" : `전체 기록 보기 (${ordered.length})`}</button>`
      : "";
    return `
      <details class="growth-inline-history growth-list-disclosure" aria-labelledby="growthInlineHistoryTitle"${historyOpen ? " open" : ""}>
        <summary><strong id="growthInlineHistoryTitle">측정 기록</strong><span>${ordered.length}개</span></summary>
        <div class="growth-inline-history-list">${rows}</div>
        <div class="growth-inline-history-footer">${toggle}<button type="button" data-growth-inline-action="add"><span class="growth-inline-action-icon" aria-hidden="true">🌱</span>새 측정 기록</button></div>
      </details>`;
  };

  const smoothPath = (points) => {
    if (points.length < 2) return "";
    let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
    for (let index = 0; index < points.length - 1; index += 1) {
      const p0 = points[index - 1] || points[index];
      const p1 = points[index];
      const p2 = points[index + 1];
      const p3 = points[index + 2] || p2;
      const cp1x = Math.min(p2.x, p1.x + (p2.x - p0.x) / 6);
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = Math.max(p1.x, p2.x - (p3.x - p1.x) / 6);
      const cp2y = p2.y - (p3.y - p1.y) / 6;
      path += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
    }
    return path;
  };

  const scaleBounds = (values, minimumSpan, intervals) => {
    if (!values.length) return null;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const minimumStep = Math.max(max - min, minimumSpan) / intervals;
    const magnitude = 10 ** Math.floor(Math.log10(minimumStep));
    const step = [1, 2, 2.5, 5, 10, 20].map((factor) => factor * magnitude)
      .find((candidate) => candidate >= minimumStep && (Math.floor(min / candidate) + intervals) * candidate >= max);
    const lower = Math.floor(min / step) * step;
    const upper = lower + step * intervals;
    return { lower, upper };
  };

  const chartSeries = (metricKey, points, selected) => {
    const metric = metrics[metricKey];
    const path = smoothPath(points);
    const dots = points.map(({ entry, value, x, y }) => {
      const time = entry.time ? ` ${escapeText(entry.time)}` : "";
      return `<g class="growth-inline-point growth-inline-point--${metricKey}" data-growth-chart-entry="${escapeText(entry.id)}" data-growth-point-metric="${metricKey}" role="button" tabindex="0" aria-pressed="${String(entry.id) === String(selected.id)}" aria-label="${escapeText(formatDate(entry.date, true))}${time} ${metric.label} ${escapeText(formatValue(value, metricKey))} 측정값 보기">
        <circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="4"></circle>
        <circle class="growth-inline-hit" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="14"></circle>
      </g>`;
    }).join("");
    return `<g style="--metric-color:${metric.color}">
      ${path ? `<path class="growth-inline-line growth-inline-line--${metricKey}" d="${path}"></path>` : ""}
      ${dots}
    </g>`;
  };

  const chartSvg = (entries, selected, { firstDay, lastDay, xForDay, records }) => {
    const width = 320;
    const left = plotLeft, right = plotRight, top = 24, bottom = 160;
    const intervals = 4;
    const first = entries[0].date;
    const last = entries.at(-1).date;
    const milestones = babyMilestones().filter(({ day }) => day >= firstDay && day <= lastDay)
      .map((milestone) => ({ ...milestone, date: new Date(milestone.day * 86400000).toISOString().slice(0, 10) }));
    const stackedMilestones = milestones.length === 2 && xForDay(milestones[1].day) - xForDay(milestones[0].day) < 48;
    const milestoneRows = stackedMilestones ? 2 : Number(milestones.length > 0);
    const height = bottom + 27 + milestoneRows * 19;

    const valuesByMetric = Object.keys(metrics).map((key) => [key, entries.flatMap((entry) => {
      const value = numberValue(entry[key]);
      return value === null ? [] : [{ entry, value }];
    })]);
    const valuesForUnit = (unit) => valuesByMetric.flatMap(([key, values]) =>
      metrics[key].unit === unit ? values.map(({ value }) => value) : []);
    const scales = {
      cm: scaleBounds(valuesForUnit("cm"), 2, intervals),
      kg: scaleBounds(valuesForUnit("kg"), 0.5, intervals),
    };
    const tickLabel = (scale, ratio) =>
      (scale.upper - ratio * (scale.upper - scale.lower)).toLocaleString("ko-KR", { maximumFractionDigits: 2 });
    const grid = Array.from({ length: intervals + 1 }, (_, index) => {
      const ratio = index / intervals;
      const y = top + ratio * (bottom - top);
      return `<g class="growth-inline-grid"><line x1="${left}" y1="${y}" x2="${right}" y2="${y}"></line>
        ${scales.cm ? `<text x="${left - 7}" y="${y + 3}">${tickLabel(scales.cm, ratio)}</text>` : ""}
        ${scales.kg ? `<text class="weight-axis" x="${right + 7}" y="${y + 3}">${tickLabel(scales.kg, ratio)}</text>` : ""}</g>`;
    }).join("");
    const series = valuesByMetric.map(([key, values]) => {
      if (!values.length) return "";
      const { lower, upper } = scales[metrics[key].unit];
      const points = values.map(({ entry, value }) => ({
        entry,
        value,
        x: records.get(String(entry.id)).x,
        y: bottom - (value - lower) / (upper - lower) * (bottom - top),
      }));
      return chartSeries(key, points, selected);
    }).join("");
    const dates = first === last
      ? [[first, (left + right) / 2, "middle"]]
      : [[first, left, "start"], [last, right, "end"]];
    const dateLabels = dates.map(([date, x, anchor]) =>
      `<text class="growth-inline-date" x="${x}" y="${bottom + 18}" text-anchor="${anchor}">${escapeText(formatDate(date))}</text>`).join("");
    const milestoneMarkers = milestones.map(({ label, day, date }, index) => {
      const x = xForDay(day).toFixed(2);
      const labelX = Math.max(left + 19, Math.min(right - 19, Number(x)));
      const labelY = bottom + 35 + (stackedMilestones ? index * 19 : 0);
      return `<g class="growth-inline-milestone" data-milestone="${label}" data-date="${date}">
        <title>${label} · ${escapeText(formatDate(date, true))}</title>
        <line x1="${x}" y1="${top}" x2="${x}" y2="${bottom + 4}"></line>
        <rect x="${(labelX - 19).toFixed(2)}" y="${labelY - 11}" width="38" height="15" rx="7.5"></rect>
        <text x="${labelX.toFixed(2)}" y="${labelY}">${label}</text>
      </g>`;
    }).join("");
    const selectedX = records.get(String(selected.id)).x.toFixed(2);
    const axisLabels = `${scales.cm ? " · 왼쪽 cm" : ""}${scales.kg ? " · 오른쪽 kg" : ""}`;
    return `<svg class="growth-inline-svg" viewBox="0 0 ${width} ${height}" role="group" aria-label="키·몸무게·머리둘레 측정 추이${axisLabels}${milestones.map(({ label, date }) => ` · ${label} ${formatDate(date, true)}`).join("")}">
      ${scales.cm ? `<text class="growth-inline-axis-unit" x="${left - 7}" y="11" text-anchor="end">cm</text>` : ""}
      ${scales.kg ? `<text class="growth-inline-axis-unit growth-inline-axis-unit--weight" x="${right + 7}" y="11">kg</text>` : ""}
      ${grid}${milestoneMarkers}
      <line class="growth-inline-crosshair" x1="${selectedX}" x2="${selectedX}" y1="${top}" y2="${bottom}"></line>
      ${series}${dateLabels}
    </svg>`;
  };

  const metricReading = (selected, key, metric) =>
    `<div class="growth-inline-metric-heading" data-growth-metric="${key}" style="--metric-color:${metric.color}">
      <span><i aria-hidden="true"></i>${metric.label}</span>
      <strong>${readingValue(selected, key)}</strong>
    </div>`;

  const signatureFor = (entries) => {
    const baby = typeof activeBaby === "function" ? activeBaby() : null;
    return `${baby?.id || ""}:${baby?.birthDate || ""}:${baby?.name || ""}|${entries.map((entry) => [entry.id, entry.date, entry.time || "", entry.height || "", entry.weight || "", entry.head || ""].join(":")).join("|")}`;
  };

  const renderInlineChart = () => {
    renderQueued = false;
    if (rendering) return;

    const entries = measurementEntries();
    const chartEntries = entries.slice(-90);
    const selected = chartEntries.find((entry) => String(entry.id) === selectedEntryId) || chartEntries.at(-1);
    selectedEntryId = selected ? String(selected.id) : "";
    const signature = signatureFor(entries);
    if (insightRow.querySelector(".growth-inline-card") && signature === lastSignature) return;

    const restoreHistoryToggleFocus = historyToggleFocusPending;
    historyToggleFocusPending = false;
    rendering = true;
    lastSignature = signature;

    const babyName = typeof activeBaby === "function" ? activeBaby()?.name || "아기" : "아기";
    const latest = entries.at(-1) || null;

    if (!latest) {
      plotRecords.clear();
      insightRow.innerHTML = `
        <article class="growth-inline-card growth-inline-empty">
          <div><p class="eyebrow">LATEST GROWTH</p><h3>${escapeText(babyName)}의 성장 기록</h3><span>첫 측정값을 기록하면 변화 그래프가 여기에 표시돼요.</span></div>
          <button type="button" data-growth-inline-action="add"><span class="growth-inline-action-icon" aria-hidden="true">🌱</span> 기록 추가</button>
        </article>
      `;
      rendering = false;
      return;
    }

    const layout = chartLayout(chartEntries);
    plotRecords = layout.records;
    insightRow.innerHTML = `
      <article class="growth-inline-card growth-inline-card--charts">
        <header class="growth-inline-header">
          <div class="growth-inline-title"><h3>${escapeText(babyName)}의 최근 성장</h3></div>
          <div class="growth-inline-actions" aria-label="성장 기록 관리">
            <button type="button" class="primary" data-growth-inline-action="add"><span class="growth-inline-action-icon" aria-hidden="true">🌱</span> 기록 추가</button>
          </div>
        </header>
        <section class="growth-inline-chart" aria-label="성장 변화">
          <div class="growth-inline-inspector-heading" aria-live="polite" aria-atomic="true">
            <time datetime="${escapeText(dateTime(selected))}">${escapeText(displayDate(selected))}</time>
            <button type="button" data-growth-inline-entry="${escapeText(selected.id)}">기록 수정</button>
          </div>
          <div class="growth-inline-readings" aria-live="polite" aria-atomic="true">
            ${Object.entries(metrics).map(([key, metric]) => metricReading(selected, key, metric)).join("")}
          </div>
          ${chartSvg(chartEntries, selected, layout)}
          <p class="growth-inline-chart-guide">좌우로 밀거나 점을 눌러 확인</p>
        </section>
        ${historyRows(entries)}
      </article>
    `;

    if (restoreHistoryToggleFocus) {
      insightRow.querySelector("[data-growth-inline-history-toggle]")?.focus({ preventScroll: true });
    }

    rendering = false;
  };

  const queueRender = () => {
    if (renderQueued || rendering) return;
    renderQueued = true;
    requestAnimationFrame(renderInlineChart);
  };

  const openEntry = (entryId) => {
    const entry = measurementEntries().find((item) => String(item.id) === String(entryId));
    if (entry && typeof openGrowthDialog === "function") openGrowthDialog(entry);
  };

  const selectRecord = (id) => {
    const record = plotRecords.get(id);
    const svg = insightRow.querySelector(".growth-inline-svg");
    if (id === selectedEntryId || !record || !svg) return;

    const { entry, x } = record;
    selectedEntryId = id;
    const time = insightRow.querySelector(".growth-inline-inspector-heading time");
    time.setAttribute("datetime", dateTime(entry));
    time.textContent = displayDate(entry);
    insightRow.querySelector(".growth-inline-inspector-heading button").dataset.growthInlineEntry = id;
    for (const key of Object.keys(metrics)) {
      insightRow.querySelector(`[data-growth-metric="${key}"] strong`).innerHTML = readingValue(entry, key);
    }
    const line = svg.querySelector(".growth-inline-crosshair");
    line.setAttribute("x1", x.toFixed(2));
    line.setAttribute("x2", x.toFixed(2));
    for (const point of svg.querySelectorAll("[data-growth-chart-entry]")) {
      const pressed = String(point.dataset.growthChartEntry === id);
      if (point.getAttribute("aria-pressed") !== pressed) point.setAttribute("aria-pressed", pressed);
    }
  };

  insightRow.addEventListener("pointerdown", (event) => {
    const svg = event.target.closest(".growth-inline-svg");
    if (!svg || !event.isPrimary || event.button !== 0) return;
    const matrix = svg.getScreenCTM();
    if (!matrix || !plotRecords.size) return;
    const points = Array.from(plotRecords, ([id, { x }]) => ({ id, x: matrix.a * x + matrix.e }));
    chartGesture = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, points, dragging: false };
  });

  insightRow.addEventListener("pointermove", (event) => {
    const gesture = chartGesture;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    if (!(event.buttons & 1)) {
      chartGesture = null;
      return;
    }
    if (!gesture.dragging) {
      const horizontal = Math.abs(event.clientX - gesture.x);
      const vertical = Math.abs(event.clientY - gesture.y);
      if (Math.max(horizontal, vertical) < 7) return;
      if (vertical >= horizontal) {
        chartGesture = null;
        return;
      }
      // Keep receiving the gesture when the pointer leaves the plot.
      insightRow.setPointerCapture(event.pointerId);
      gesture.dragging = true;
    }

    let closest = null;
    let closestDistance = Infinity;
    for (const point of gesture.points) {
      const distance = Math.abs(point.x - event.clientX);
      if (distance < closestDistance || (distance === closestDistance && point.id === selectedEntryId)) {
        closest = point;
        closestDistance = distance;
      }
    }
    if (closest) selectRecord(closest.id);
  });

  const finishGesture = (event) => {
    if (chartGesture?.pointerId === event.pointerId) chartGesture = null;
  };
  insightRow.addEventListener("pointerup", finishGesture);
  insightRow.addEventListener("pointercancel", finishGesture);
  insightRow.addEventListener("lostpointercapture", (event) => {
    if (event.target === insightRow) finishGesture(event);
  });

  insightRow.addEventListener("toggle", (event) => {
    if (event.target.matches(".growth-inline-history")) historyOpen = event.target.open;
  }, true);

  insightRow.addEventListener("click", (event) => {
    let chartPoint = event.target.closest("[data-growth-chart-entry]");
    if (chartPoint) {
      if (event.detail) {
        const svg = chartPoint.closest(".growth-inline-svg");
        let closestDistance = Infinity;
        for (const hit of document.elementsFromPoint(event.clientX, event.clientY)) {
          if (!hit.matches(".growth-inline-hit") || !svg.contains(hit)) continue;
          const { x, y, width, height } = hit.getBoundingClientRect();
          const distance = Math.hypot(x + width / 2 - event.clientX, y + height / 2 - event.clientY);
          if (distance < closestDistance) {
            chartPoint = hit.closest("[data-growth-chart-entry]");
            closestDistance = distance;
          }
        }
      }
      selectRecord(chartPoint.dataset.growthChartEntry);
      chartPoint.focus({ preventScroll: true });
      return;
    }
    const historyToggle = event.target.closest("[data-growth-inline-history-toggle]");
    if (historyToggle) {
      historyExpanded = !historyExpanded;
      historyToggleFocusPending = true;
      lastSignature = "";
      queueRender();
      return;
    }

    const action = event.target.closest("[data-growth-inline-action]");
    if (action) {
      if (typeof openGrowthDialog !== "function") return;
      if (action.dataset.growthInlineAction === "add") openGrowthDialog(null, "성장");
      return;
    }

    const point = event.target.closest("[data-growth-inline-entry]");
    if (point) openEntry(point.dataset.growthInlineEntry);
  });

  insightRow.addEventListener("keydown", (event) => {
    const point = event.target.closest("[data-growth-chart-entry]");
    if (!point || !["Enter", " "].includes(event.key)) return;
    event.preventDefault();
    selectRecord(point.dataset.growthChartEntry);
  });

  new MutationObserver(queueRender).observe(insightRow, { childList: true });
  queueRender();
})();
