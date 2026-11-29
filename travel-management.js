(() => {
  const data = window.FAMILY_TRAVEL_DATA;
  if (!data) return;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const filters = [['all','전체'],['upcoming','예정'],['ongoing','진행 중']];
  const labels = { upcoming:'예정', ongoing:'진행 중' };
  const localToday = (trip, now = new Date()) => data.todayInTimezone(now, trip?.timezone || undefined);
  const planStatus = (trip, today) => {
    if (!today || trip?.archivedAt || !data.dateValue(trip?.startDate) || !data.dateValue(trip?.endDate)) return null;
    if (trip.endDate < today || trip.endDate < trip.startDate) return null;
    return trip.startDate > today ? 'upcoming' : 'ongoing';
  };
  const isPlanTrip = (trip, now) => Boolean(planStatus(trip, localToday(trip, now)));
  const isRemainingItem = (trip, item, today) => {
    if (!item || item.visited) return false;
    if (item.dayIndex == null) return true;
    const date = data.localDateFor(trip, item.dayIndex);
    return date != null && date >= today;
  };
  const isPlanItem = (trip, item, now) => {
    const today = localToday(trip, now);
    return Boolean(planStatus(trip, today)) && isRemainingItem(trip, item, today);
  };
  const nextDayChange = (trip, now = new Date()) => {
    const today = localToday(trip, now);
    if (!today) return null;
    let before = new Date(now).getTime();
    // Allow a long local day during a timezone offset change.
    let after = before + 48 * 60 * 60 * 1000;
    while (after - before > 1) {
      const middle = Math.floor((before + after) / 2);
      if (localToday(trip, middle) === today) before = middle;
      else after = middle;
    }
    return after;
  };
  const selectPlanTrips = (trips, {query='', filter='all', now=new Date()}={}) => {
    const needle = query.trim().toLocaleLowerCase('ko-KR');
    const rank = { ongoing:0, upcoming:1 };
    return trips.map(trip => {
      const today = localToday(trip, now);
      return { trip, state:planStatus(trip, today), today };
    })
      .filter(({trip,state}) => state && (filter === 'all' || state === filter) && `${trip.title ?? ''} ${trip.destinationLabel ?? ''}`.toLocaleLowerCase('ko-KR').includes(needle))
      .sort((a,b) => rank[a.state]-rank[b.state] || a.trip.startDate.localeCompare(b.trip.startDate) || String(a.trip.title).localeCompare(String(b.trip.title),'ko'));
  };
  const selectTrips = (trips, options) => selectPlanTrips(trips, options).map(({trip}) => trip);
  const renderResults = (trips, options={}) => {
    const selected = selectPlanTrips(trips, options);
    const cards = selected.map(({trip,state,today}) => {
      const count = trip.items?.filter(item => isRemainingItem(trip, item, today)).length ?? 0;
      return `<article class="travel-catalog-card"><div class="travel-catalog-meta"><span class="travel-catalog-status" data-status="${state}">${labels[state]}</span><span>${count}개 일정</span></div><h3>${esc(trip.title)}</h3><p>${esc(trip.destinationLabel || '여행지 미지정')}</p><p class="travel-catalog-dates">${esc(trip.startDate)} – ${esc(trip.endDate)}</p><div class="travel-catalog-actions"><button type="button" class="travel-primary-button" data-travel-open-itinerary="${esc(trip.id)}" aria-label="${esc(trip.title)} 날짜별 일정 열기">날짜별 일정</button><button type="button" class="travel-secondary-button" data-travel-open="${esc(trip.id)}" aria-label="${esc(trip.title)} 준비 보고서 열기">준비 보고서</button></div></article>`;
    }).join('');
    const empty = options.query?.trim()
      ? '검색 결과가 없어요. 검색어나 필터를 바꿔 보세요.'
      : '표시할 여행 계획이 없어요.';
    return `<p class="travel-catalog-count" role="status">${selected.length}개 여행</p><div class="travel-catalog-grid">${cards || `<p class="travel-catalog-empty">${empty}</p>`}</div>`;
  };
  const render = (trips, options={}) => `<section class="travel-management" aria-label="여행 관리 목록"><label class="travel-catalog-search">여행 찾기<input type="search" data-travel-query placeholder="여행 이름 또는 여행지" maxlength="120" value="${esc(options.query || '')}"></label><div class="travel-catalog-filters" role="group" aria-label="여행 상태">${filters.map(([value,label]) => `<button type="button" data-travel-filter="${value}" aria-pressed="${(options.filter || 'all') === value}">${label}</button>`).join('')}</div><div data-travel-results>${renderResults(trips, options)}</div></section>`;
  window.FAMILY_TRAVEL_MANAGEMENT = {selectTrips, render, renderResults, isPlanTrip, isPlanItem, localToday, nextDayChange};
})();
