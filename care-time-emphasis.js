(() => {
  if (typeof renderDailyCareClock !== "function") return;

  function careCopy(entry, type) {
    if (["formula", "pumped", "solid"].includes(type)) {
      return [{ formula: "분유", pumped: "유축", solid: "이유식" }[type], Number(entry.feedingMl) > 0 ? `${Number(entry.feedingMl)}mL` : entry.title || "수유 기록"];
    }
    if (type === "breast") {
      const details = [entry.feedingSide, Number(entry.feedingMinutes) > 0 ? formatDuration(Number(entry.feedingMinutes)) : ""].filter(Boolean);
      return ["직수", details.join(" · ") || entry.title || "수유 기록"];
    }
    if (type === "sleep") {
      return ["수면", Number(entry.sleepMinutes) > 0 ? formatDuration(Number(entry.sleepMinutes)) : entry.title || "수면 기록"];
    }
    if (type === "health") {
      const medication = readGrowthMedication(entry);
      if (medication) return ["약", [medication.name, medication.portion].filter(Boolean).join(" · ") || "약 복용"];
      return ["건강", [entry.title || "건강 기록", Number(entry.temperature) > 0 ? `${Number(entry.temperature)}°C` : ""].filter(Boolean).join(" · ")];
    }
    return ["기저귀", entry.diaperKind || entry.title || "기저귀 기록"];
  }

  const originalRenderDailyCareClock = renderDailyCareClock;
  renderDailyCareClock = function renderDailyCareClockWithLargeTimes(entries) {
    const content = document.querySelector("#carePatternContent");
    const wasOpen = content?.querySelector(".care-time-list")?.open ?? false;
    originalRenderDailyCareClock(entries);
    if (!content) return;

    const items = groupGrowthMedications(entries
      .filter((entry) => entry.date === carePatternDate && entry.time)
      .filter((entry) => carePatternCategories.has(growthCareType(entry)))
      .sort((a, b) => b.time.localeCompare(a.time)));

    if (!items.length) return;

    const timeline = document.createElement("details");
    timeline.className = "care-time-list";
    timeline.open = wasOpen;
    timeline.innerHTML = `
      <summary class="care-time-list-heading">
        <strong>시간별 기록</strong>
        <span>${items.length}개</span>
      </summary>
      <div class="care-time-list-items">
        ${items.map((group) => {
          const [entry] = group, type = growthCareType(entry);
          const grouped = group.length > 1;
          const [label, detail] = grouped ? [`약 ${group.length}개`, group.map(growthMedicationDetail).join("\n")] : careCopy(entry, type);
          const editLabel = `${entry.time} ${label} ${String(detail || "")} 기록 수정`;
          const editTarget = grouped ? "data-medication-group-id" : "data-care-entry-id";
          return `<button type="button" class="care-time-row ${type}" ${editTarget}="${escapeHtml(String(entry.id || ""))}" aria-label="${escapeHtml(editLabel)}" aria-haspopup="dialog">
            <time datetime="${escapeHtml(`${entry.date}T${entry.time}`)}">${escapeHtml(entry.time)}</time>
            <i class="care-time-emoji" aria-hidden="true">${careRecordEmoji(entry, type)}</i>
            <span><strong>${escapeHtml(label)}</strong><small>${escapeHtml(String(detail || ""))}</small></span>
          </button>`;
        }).join("")}
      </div>
    `;
    content.appendChild(timeline);
  };

  renderGrowth();
})();
