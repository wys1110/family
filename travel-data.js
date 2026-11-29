(() => {
  // Travel records use a small, versioned document so the itinerary can become
  // the family memory after the trip. The storage key stays v1 for a safe,
  // one-time migration of the earlier local archive.
  const VERSION = 2;
  const LOCAL_KEY = 'family-travel-v1';
  const MAX_DAYS = 366;
  const MAX_ITEMS = 500;
  const MAX_TITLE = 120;
  const MAX_NOTE = 2000;
  const makeId = prefix => `${prefix}-${crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`;
  const makeTripId = () => {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  };
  const clone = value => JSON.parse(JSON.stringify(value));
  const todayKey = () => new Intl.DateTimeFormat('sv-SE').format(new Date());
  const dateValue = value => {
    const key = String(value || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
    const date = new Date(`${key}T12:00:00Z`);
    return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== key ? null : date;
  };
  const dateList = (start, end) => {
    const result = [];
    const cursor = dateValue(start);
    const last = dateValue(end);
    while (cursor && last && cursor <= last && result.length < MAX_DAYS) {
      result.push(cursor.toISOString().slice(0, 10));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return result;
  };
  const dayIndexFor = (date, start) => {
    if (!date || !start) return null;
    const from = dateValue(start); const target = dateValue(date);
    if (!from || !target) return null;
    const index = Math.round((target - from) / 86400000);
    return index >= 0 ? index : null;
  };
  const localDateFor = (trip, dayIndex) => {
    if (!Number.isInteger(dayIndex) || dayIndex < 0 || dayIndex >= MAX_DAYS) return null;
    const start = dateValue(trip.startDate), end = dateValue(trip.endDate);
    if (!start || !end) return null;
    start.setUTCDate(start.getUTCDate() + dayIndex);
    return start <= end ? start.toISOString().slice(0, 10) : null;
  };
  const validCoordinate = (lat, lng) => lat != null && lat !== '' && lng != null && lng !== '' && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180;
  const isUuid = value => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
  const sharing = () => window.FAMILY_TRAVEL_SHARING;
  const shared = () => sharing()?.enabled() === true;
  const demoMode = () => window.FAMILY_DEMO_MODE === true;
  const appState = () => window.FAMILY_APP_STATE;
  const hasFamily = () => !appState()?.authTransitionPending && Boolean(appState()?.session?.user?.id && appState()?.household?.id);
  const contextKey = () => {
    if (demoMode()) return 'family-demo-travel-v1';
    if (hasFamily()) return `${LOCAL_KEY}:${appState().household.id}`;
    return null;
  };
  const scope = () => sharing()?.scope?.() ?? `${contextKey()}:${appState()?.session?.user?.id || ''}:${appState()?.authGeneration || 0}`;

  const normalizeItem = (raw, trip, fallbackIndex = 0) => {
    const source = raw && typeof raw === 'object' ? raw : {};
    const legacyDate = source.localDate || source.date || null;
    const dayIndex = source.dayIndex === undefined ? dayIndexFor(legacyDate, trip.startDate) : source.dayIndex === null ? null : Number(source.dayIndex);
    const placeSource = source.place && typeof source.place === 'object' ? source.place : null;
    const isNote = source.type === 'note' || source.kind === 'note' || (!source.place && !validCoordinate(source.latitude, source.longitude) && source.note && !source.address);
    const place = isNote ? null : (placeSource || (source.address || source.place || validCoordinate(source.latitude, source.longitude) ? {
      provider: source.provider || 'legacy', providerId: source.providerId || source.placeId || null,
      name: String(source.placeName || source.place || source.title || '').trim(), address: String(source.address || '').trim(),
      lat: validCoordinate(source.latitude, source.longitude) ? Number(source.latitude) : null,
      lng: validCoordinate(source.latitude, source.longitude) ? Number(source.longitude) : null,
      attribution: source.attribution || null,
    } : null));
    const item = {
      id: String(source.id || makeId('item')),
      type: isNote ? 'note' : 'place',
      dayIndex: Number.isInteger(dayIndex) && dayIndex >= 0 ? dayIndex : null,
      order: Number.isFinite(Number(source.order ?? source.position)) ? Number(source.order ?? source.position) : fallbackIndex,
      title: String(source.title || source.name || place?.name || '기록').trim().slice(0, MAX_TITLE),
      time: source.time || source.startTime || null,
      note: String(source.note || '').slice(0, MAX_NOTE),
      visited: Boolean(source.visited),
      place,
    };
    // Compatibility aliases keep old local records and exports readable.
    item.localDate = localDateFor(trip, item.dayIndex); item.position = item.order; item.kind = item.type === 'place' ? 'visit' : 'note';
    if (item.place) {
      item.placeName = item.place.name; item.address = item.place.address; item.latitude = item.place.lat; item.longitude = item.place.lng;
      item.provider = item.place.provider; item.providerId = item.place.providerId;
    }
    return item;
  };
  const normalizeOrder = trip => {
    const buckets = new Map();
    trip.items.forEach(item => { const key = item.dayIndex == null ? 'inbox' : String(item.dayIndex); if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(item); });
    for (const bucket of buckets.values()) bucket.sort((a, b) => (a.order - b.order) || String(a.id).localeCompare(String(b.id))).forEach((item, index) => { item.order = index; item.position = index; item.localDate = localDateFor(trip, item.dayIndex); });
    return trip;
  };
  const normalizeTrip = raw => {
    const source = raw && typeof raw === 'object' ? raw : {};
    const startDate = String(source.startDate || todayKey()); const endDate = String(source.endDate || startDate);
    const preservedLegacy = clone(source.legacy || source.document?.legacy || {});
    for (const key of ['memories','expenses','bookings','candidates','tasks']) if (source[key] != null && preservedLegacy[key] == null) preservedLegacy[key] = clone(source[key]);
    const trip = {
      id: String(source.id || makeId('trip')), title: String(source.title || `${source.destinationLabel || source.destination || '우리 가족'} 여행`).slice(0, 60),
      destinationLabel: String(source.destinationLabel || source.destination || '').slice(0, 120), destination: String(source.destinationLabel || source.destination || '').slice(0, 120),
      centerLat: validCoordinate(source.centerLat, source.centerLng) ? Number(source.centerLat) : null, centerLng: validCoordinate(source.centerLat, source.centerLng) ? Number(source.centerLng) : null,
      timezone: String(source.timezone || 'Asia/Seoul'), startDate, endDate, intro: String(source.intro ?? source.document?.intro ?? '').slice(0, 240), archivedAt: source.archivedAt || source.archived_at || null,
      revision: Number.isFinite(Number(source.revision)) ? Number(source.revision) : 0, updatedAt: source.updatedAt || source.updated_at || new Date().toISOString(), createdAt: source.createdAt || source.created_at || new Date().toISOString(),
      createdBy: source.createdBy || null, updatedBy: source.updatedBy || null, householdId: source.householdId || source.household_id || null, legacy: preservedLegacy, memories: Array.isArray(source.memories) ? clone(source.memories) : [],
      travelers: Array.isArray(source.travelers) ? clone(source.travelers) : [], tasks: Array.isArray(source.tasks) ? clone(source.tasks) : [], expenses: Array.isArray(source.expenses) ? clone(source.expenses) : [], candidates: Array.isArray(source.candidates) ? clone(source.candidates) : [], bookings: Array.isArray(source.bookings) ? clone(source.bookings) : [],
    };
    const rawItems = Array.isArray(source.items) ? source.items : Array.isArray(source.document?.items) ? source.document.items : [];
    trip.items = rawItems.slice(0, MAX_ITEMS).map((item, index) => normalizeItem(item, trip, index));
    trip.document = { schemaVersion: VERSION, ...(trip.intro ? { intro: trip.intro } : {}), items: trip.items.map(item => ({ id: item.id, type: item.type, dayIndex: item.dayIndex, order: item.order, title: item.title, time: item.time, note: item.note, visited: item.visited, place: item.place ? { ...item.place } : null })), legacy: clone(trip.legacy) };
    return normalizeOrder(trip);
  };
  const validateDates = (start, end) => {
    const from = dateValue(start); const to = dateValue(end);
    if (!from || !to || end < start) throw new Error('여행 날짜를 확인해 주세요.');
    if ((to - from) / 86400000 >= MAX_DAYS) throw new Error('여행은 최대 366일까지 계획할 수 있어요.');
  };
  const validateTrip = trip => {
    validateDates(trip.startDate, trip.endDate);
    if (!trip.title || trip.title.length > 60) throw new Error('여행 이름을 확인해 주세요.');
    if (!trip.destinationLabel || trip.destinationLabel.length > 120) throw new Error('여행지를 확인해 주세요.');
    if (trip.items.length > MAX_ITEMS) throw new Error('한 여행에는 최대 500개까지 기록할 수 있어요.');
    const maxDayIndex = dateList(trip.startDate, trip.endDate).length - 1;
    trip.items.forEach(item => {
      if (item.dayIndex != null && item.dayIndex > maxDayIndex) { const error = new Error('기간 밖에 있는 기록이 있어요.'); error.code = 'OUT_OF_RANGE'; throw error; }
      if (!item.title || item.title.length > MAX_TITLE || item.note.length > MAX_NOTE) throw new Error('장소 이름 또는 메모가 너무 길어요.');
      if (item.type === 'place' && item.place?.lat != null && !validCoordinate(item.place.lat, item.place.lng)) throw new Error('장소 위치를 확인해 주세요.');
    });
    return trip;
  };
  const demoTrip = () => normalizeTrip({ id: 'demo-trip-family-map', title: '별빛섬 주말 여행', destinationLabel: '별빛섬', startDate: '2027-06-11', endDate: '2027-06-13', timezone: 'Asia/Seoul', intro: '가상의 장소에서 여행 일정과 의견을 살펴보세요.', items: [
    { id: 'demo-place-1', type: 'place', dayIndex: 1, order: 0, title: '별빛 정원 산책', time: '10:00', note: '정원 입구에서 모여요.', place: { provider: 'demo', providerId: 'garden', name: '별빛 정원', address: '예시 장소', lat: 0.08, lng: -0.09 } },
    { id: 'demo-note-1', type: 'note', dayIndex: 1, order: 1, title: '점심과 휴식', time: '12:15', note: '점심을 먹고 잠깐 쉬어요.' },
    { id: 'demo-place-2', type: 'place', dayIndex: 2, order: 0, title: '모래 전망대', time: '09:30', note: '전망대에서 단체 사진을 찍어요.', place: { provider: 'demo', providerId: 'lookout', name: '모래 전망대', address: '예시 장소', lat: 0.1, lng: -0.08 } },
  ], memories: [], legacy: {} });
  // Keep public demo mode generic. Signed-in families load their private trips
  // from the household archive after authentication, so personal history never
  // ships inside the public JavaScript bundle.
  const demoTrips = () => [demoTrip()];
  const storedTrips = () => {
    const key = contextKey();
    if (!key) return null;
    try {
      // Older demo edits used the demo household's key. Keep those records
      // available only in explicit demo mode without modifying the old key.
      const raw = localStorage.getItem(key) ?? (demoMode() ? localStorage.getItem(`${LOCAL_KEY}:demo-qa-household`) : null);
      const value = JSON.parse(raw || 'null');
      return Array.isArray(value) ? value : Array.isArray(value?.trips) ? value.trips : null;
    } catch { return null; }
  };
  const read = () => {
    const saved = storedTrips();
    if (!saved) return demoMode() && !shared() ? demoTrips() : [];
    return saved.map(normalizeTrip).map(trip => demoMode() &&
      trip.id === 'demo-trip-family-map' && trip.revision === 0 && trip.timezone === 'Asia/Tokyo' ? demoTrip() : trip);
  };
  const write = (key, values) => { try { localStorage.setItem(key, JSON.stringify(values.map(normalizeTrip))); return true; } catch { return false; } };
  const readVisibleTrips = () => shared() ? [] : read();
  let trips = readVisibleTrips(); let generation = 0; let refreshing = null; let tripsScope = scope();
  const currentTrips = () => tripsScope === scope() && contextKey() ? trips : [];
  const emit = detail => window.dispatchEvent(new CustomEvent('family:travel-change', { detail: detail || { count: trips.length } }));
  const commit = async (next, options = {}) => {
    const key = contextKey();
    if (!key) throw new Error('가족 계정으로 로그인해 주세요.');
    const epoch = generation;
    const requestScope = scope();
    let normalized = next.map(value => validateTrip(normalizeTrip(value)));
    if (shared()) {
      normalized = normalized.map(value => isUuid(value.id) ? value : normalizeTrip({
        ...value, id: makeTripId(), legacy: { ...value.legacy, originalLocalId: value.id },
      }));
      await sharing().save(normalized.filter(trip => trip.id === options.tripId || trip.legacy?.originalLocalId === options.tripId), {
        expectedRevision: options.expectedRevision, mutationId: options.mutationId || makeId('mutation'),
      });
    } else if (!write(key, normalized)) {
      throw new Error('저장 공간이 부족하거나 저장이 차단되어 있어요. 입력 내용을 보관한 뒤 다시 시도해 주세요.');
    }
    if (epoch !== generation || requestScope !== scope()) throw new Error('가족 계정이 변경되었어요. 여행 탭을 다시 열어 주세요.');
    trips = normalized;
    tripsScope = requestScope;
    emit();
    return { data: clone(trips), saved: true };
  };
  const getTrips = (options = {}) => clone(options.includeArchived ? currentTrips() : currentTrips().filter(trip => !trip.archivedAt));
  const summaryDate = value => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ''));
    if (!match) return null;
    const year = Number(match[1]); const month = Number(match[2]); const day = Number(match[3]);
    const utc = Date.UTC(year, month - 1, day);
    const date = new Date(utc);
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? utc : null;
  };
  const timezoneFormatters = new Map();
  const todayInTimezone = (now, timezone = 'Asia/Seoul') => {
    const date = new Date(now);
    if (Number.isNaN(date.getTime())) return null;
    try {
      if (!timezoneFormatters.has(timezone)) {
        timezoneFormatters.set(timezone, new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }));
      }
      const parts = timezoneFormatters.get(timezone).formatToParts(date);
      const values = Object.fromEntries(parts.filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
      return `${values.year.padStart(4, '0')}-${values.month}-${values.day}`;
    } catch {
      return null;
    }
  };
  const summarizeTrips = (input, now = new Date()) => {
    const summary = { pastTrips: 0, totalNights: 0, destinations: 0, ongoingTrips: 0, upcomingTrips: 0, invalidTrips: 0, topDestinations: [], historyDestinations: [] };
    const ids = new Set(); const destinations = new Map();
    for (const trip of Array.isArray(input) ? input : []) {
      const id = String(trip?.id ?? '').trim();
      if (id && ids.has(id)) continue;
      if (id) ids.add(id);
      const start = summaryDate(trip?.startDate); const end = summaryDate(trip?.endDate);
      if (start == null || end == null || end < start) { summary.invalidTrips++; continue; }
      const today = todayInTimezone(now, trip?.timezone || undefined) ?? todayInTimezone(now);
      if (!today) { summary.invalidTrips++; continue; }
      if (trip.endDate < today) {
        const nights = (end - start) / 86400000;
        summary.pastTrips++; summary.totalNights += nights;
        const label = String(trip.destinationLabel ?? '').trim() || String(trip.destination ?? '').trim();
        const key = label || null;
        const aggregate = destinations.get(key) || { name: label || '여행지 미지정', trips: 0, nights: 0, place: null, records: [] };
        aggregate.trips++; aggregate.nights += nights;
        aggregate.records.push({ id, title: String(trip.title || label || '여행'), startDate: trip.startDate, endDate: trip.endDate });
        if (!aggregate.place) {
          const recorded = (trip.items || []).find(item => item.type === 'place' && item.dayIndex != null && validCoordinate(item.place?.lat, item.place?.lng));
          if (validCoordinate(trip.centerLat, trip.centerLng)) aggregate.place = { lat: Number(trip.centerLat), lng: Number(trip.centerLng) };
          else if (recorded) aggregate.place = { lat: Number(recorded.place.lat), lng: Number(recorded.place.lng) };
        }
        destinations.set(key, aggregate);
      } else if (trip.startDate > today) summary.upcomingTrips++;
      else summary.ongoingTrips++;
    }
    summary.destinations = [...destinations.keys()].filter(label => label !== null).length;
    const ranked = [...destinations.values()]
      .sort((a, b) => b.trips - a.trips || b.nights - a.nights || a.name.localeCompare(b.name));
    summary.topDestinations = ranked.slice(0, 5).map(({ name, trips, nights }) => ({ name, trips, nights }));
    summary.historyDestinations = ranked.map(item => ({ id: item.name, title: item.name, visits: item.trips, nights: item.nights, place: item.place, records: item.records }));
    return summary;
  };
  const getTrip = id => clone(currentTrips().find(trip => trip.id === id && !trip.archivedAt) || null);
  const getArchivedTrips = () => clone(currentTrips().filter(trip => trip.archivedAt));
  const updateLocal = async (id, updater, options = {}) => { const visible = currentTrips(); const index = visible.findIndex(trip => trip.id === id); if (index < 0) throw new Error('여행을 찾을 수 없어요.'); const before = normalizeTrip(visible[index]); const next = normalizeOrder(normalizeTrip(updater(clone(before)))); next.id = before.id; next.revision = before.revision + 1; next.updatedAt = new Date().toISOString(); validateTrip(next); await commit(visible.map((trip, tripIndex) => tripIndex === index ? next : trip), { ...options, tripId: id, expectedRevision: before.revision }); return clone(next); };
  const createTrip = async input => { const destinationLabel = String(input.destinationLabel || input.destination || '').trim(); const startDate = String(input.startDate || ''); const endDate = String(input.endDate || startDate); const trip = normalizeTrip({ id: shared() ? makeTripId() : makeId('trip'), title: String(input.title || `${destinationLabel} 가족여행`).trim(), destinationLabel, destination: destinationLabel, startDate, endDate, timezone: input.timezone || 'Asia/Seoul', centerLat: input.centerLat, centerLng: input.centerLng, intro: input.intro, legacy: {}, items: [], memories: [] }); validateTrip(trip); await commit([...currentTrips(), trip], { tripId: trip.id }); return getTrip(trip.id); };
  const updateTrip = async (id, patch = {}) => updateLocal(id, trip => { const next = { ...trip, ...patch }; if (patch.destination != null && patch.destinationLabel == null) next.destinationLabel = patch.destination; if (patch.destinationLabel != null) next.destination = patch.destinationLabel; if (patch.startDate && patch.startDate !== trip.startDate) { const oldDates = dateList(trip.startDate, trip.endDate); const newDates = dateList(patch.startDate, patch.endDate || trip.endDate); next.items = trip.items.map(item => ({ ...item, localDate: null })); next.items.forEach(item => { item.localDate = localDateFor(next, item.dayIndex); }); next.legacy = { ...trip.legacy, dateShiftedAt: new Date().toISOString(), previousDates: oldDates, nextDates: newDates }; } return next; });
  const moveOutOfRangeToInbox = async (id, patch = {}) => updateLocal(id, trip => { const next = { ...trip, ...patch }; const max = dateList(next.startDate, next.endDate).length - 1; next.items = trip.items.map(item => item.dayIndex != null && item.dayIndex > max ? { ...item, dayIndex: null } : item); return next; });
  const addItem = async (id, input = {}) => updateLocal(id, trip => { if (trip.items.length >= MAX_ITEMS) throw new Error('한 여행에는 최대 500개까지 기록할 수 있어요.'); const type = input.type || (input.kind === 'note' ? 'note' : 'place'); const localDate = input.localDate || null; const dayIndex = input.dayIndex == null ? dayIndexFor(localDate, trip.startDate) : Number(input.dayIndex); const place = input.place && typeof input.place === 'object' ? input.place : (type === 'place' && (input.place || input.address || validCoordinate(input.latitude, input.longitude)) ? { provider: input.provider || 'manual', providerId: input.providerId || null, name: String(input.place || input.title || '').trim(), address: String(input.address || '').trim(), lat: validCoordinate(input.latitude, input.longitude) ? Number(input.latitude) : null, lng: validCoordinate(input.latitude, input.longitude) ? Number(input.longitude) : null, attribution: input.attribution || null } : null); if (type === 'place' && !place) throw new Error('검색 결과를 선택하거나 위치가 있는 장소를 추가해 주세요. 위치가 없으면 메모로 남길 수 있어요.'); return { ...trip, items: [...trip.items, normalizeItem({ ...input, id: makeId('item'), type, dayIndex: Number.isInteger(dayIndex) && dayIndex >= 0 ? dayIndex : null, order: trip.items.filter(item => item.dayIndex === dayIndex).length, place }, trip, trip.items.length)] }; });
  const addPlace = (id, input) => addItem(id, { ...input, type: 'place' }); const addNote = (id, input) => addItem(id, { ...input, type: 'note', place: null });
  const updateItem = async (tripId, itemId, patch) => updateLocal(tripId, trip => ({ ...trip, items: trip.items.map(item => item.id === itemId ? normalizeItem({ ...item, ...patch }, trip, item.order) : item) }));
  const deleteItem = async (tripId, itemId) => updateLocal(tripId, trip => ({ ...trip, items: trip.items.filter(item => item.id !== itemId) }));
  const moveItem = async (tripId, itemId, dayIndex) => updateLocal(tripId, trip => ({ ...trip, items: trip.items.map(item => item.id === itemId ? { ...item, dayIndex: dayIndex == null ? null : Number(dayIndex), order: trip.items.filter(other => other.dayIndex === (dayIndex == null ? null : Number(dayIndex))).length } : item) }));
  const selectedPlaces = (trip, itemIds) => {
    const selected = new Set(Array.isArray(itemIds) ? itemIds : []);
    if (trip.archivedAt || !selected.size || [...selected].some(id => !trip.items.some(item => item.id === id && item.type === 'place'))) throw new Error('선택한 장소를 확인해 주세요. 최신 목록에서 다시 선택할 수 있어요.');
    return selected;
  };
  const movePlaces = async (tripId, itemIds, dayIndex) => updateLocal(tripId, trip => {
    const selected = selectedPlaces(trip, itemIds);
    if (dayIndex !== null && (!Number.isInteger(dayIndex) || dayIndex < 0 || dayIndex >= dateList(trip.startDate, trip.endDate).length)) throw new Error('이동할 날짜를 확인해 주세요.');
    const moving = trip.items.filter(item => selected.has(item.id) && item.dayIndex !== dayIndex).sort((a,b) => (a.dayIndex ?? 9999)-(b.dayIndex ?? 9999) || a.order-b.order);
    const firstOrder = trip.items.filter(item => item.dayIndex === dayIndex).length;
    const positions = new Map(moving.map((item,index) => [item.id,firstOrder+index]));
    return {...trip,items:trip.items.map(item => positions.has(item.id) ? {...item,dayIndex,order:positions.get(item.id)} : item)};
  });
  const setPlacesVisited = async (tripId, itemIds, visited) => updateLocal(tripId, trip => {
    const selected = selectedPlaces(trip, itemIds);
    if (typeof visited !== 'boolean') throw new Error('방문 상태를 확인해 주세요.');
    return {...trip,items:trip.items.map(item => selected.has(item.id) ? {...item,visited} : item)};
  });
  const reorderItem = async (tripId, itemId, direction, { sameTime = false, neighborId } = {}) => updateLocal(tripId, trip => {
    const item = trip.items.find(entry => entry.id === itemId);
    const visibleOnly = neighborId !== undefined;
    const changed = () => new Error('일정 순서가 바뀌었어요. 최신 목록에서 다시 시도해 주세요.');
    if (visibleOnly && (trip.archivedAt || !item || item.visited || !['up','down'].includes(direction))) throw changed();
    if (!item) return trip;
    const timeKey = entry => String(entry.time || '').slice(0, 5);
    const siblings = trip.items.filter(entry => entry.dayIndex === item.dayIndex &&
      (!visibleOnly || !entry.visited) &&
      (!sameTime || timeKey(entry) === timeKey(item))).sort((a, b) => a.order - b.order);
    const index = siblings.findIndex(entry => entry.id === itemId);
    const neighbor = siblings[index + (direction === 'up' ? -1 : 1)];
    if (visibleOnly && neighbor?.id !== neighborId) throw changed();
    if (!neighbor) return trip;
    [item.order, neighbor.order] = [neighbor.order, item.order];
    return trip;
  });
  const toggleVisited = (tripId, itemId) => { const item = getTrip(tripId)?.items.find(entry => entry.id === itemId); return updateItem(tripId, itemId, { visited: !item?.visited }); };
  const archiveTrip = async id => updateLocal(id, trip => ({ ...trip, archivedAt: new Date().toISOString() })); const restoreTrip = async id => updateLocal(id, trip => ({ ...trip, archivedAt: null }));
  const addMemory = async (id, input) => updateLocal(id, trip => ({ ...trip, memories: [...trip.memories, { ...input, id: makeId('memory'), createdAt: new Date().toISOString() }] }));
  const toggleTask = async (id, taskId) => updateLocal(id, trip => ({ ...trip, tasks: trip.tasks.map(task => task.id === taskId ? { ...task, completed: !task.completed } : task) }));
  const addExpense = async (id, input) => updateLocal(id, trip => ({ ...trip, expenses: [...trip.expenses, { ...input, id: makeId('expense'), spentAt: input.spentAt || todayKey() }] }));
  const unsupported = async () => { throw new Error('항공·숙소 후보 기능은 여행 기록 범위에 포함되지 않아요.'); }; const addCandidate = unsupported; const updateCandidate = unsupported; const addBooking = unsupported; const removeTrip = archiveTrip;
  const searchPlaces = async (query, options = {}) => {
    const text = String(query || '').trim(); if (!text && options.action !== 'status') return { items: [], status: 'empty' };
    if (typeof window.FAMILY_TRAVEL_GEOCODER === 'function') return window.FAMILY_TRAVEL_GEOCODER(text, options);
    const client = window.FAMILY_APP_STATE?.supabase;
    if (!client || !hasFamily() || demoMode()) return { items: [], status: 'unavailable', message: '가족 계정에서 장소 검색을 사용할 수 있어요. 지금은 장소 이름만으로 추가할 수 있어요.' };
    const requestScope = scope();
    const { data: payload, error } = await client.functions.invoke('travel-place-search', { body: { action: options.action, query: text, limit: Math.min(10, options.limit || 10) }, headers: { 'x-family-household': window.FAMILY_APP_STATE.household.id } });
    if (requestScope !== scope()) return { items: [], status: 'unavailable' };
    if (error) return { items: [], status: 'error', message: '장소 검색에 실패했어요. 잠시 후 다시 시도해 주세요.' };
    return payload || { items: [], status: 'ok' };
  };
  const refresh = async () => {
    const requestScope = scope();
    if (!shared()) {
      trips = readVisibleTrips();
      tripsScope = requestScope;
      emit();
      return getTrips();
    }
    if (refreshing?.scope === requestScope) return refreshing.promise;
    const epoch = generation;
    const current = { scope: requestScope };
    current.promise = sharing().load().then(next => {
      if (epoch !== generation || requestScope !== scope()) return [];
      trips = (next || []).map(normalizeTrip);
      tripsScope = requestScope;
      emit();
      return getTrips();
    }).finally(() => { if (refreshing === current) refreshing = null; });
    refreshing = current;
    return current.promise;
  };
  const importLocalTrip = async id => { const candidate = storedTrips()?.find(item => item.id === id); if (!candidate) throw new Error('기존 여행을 찾을 수 없어요.'); const created = normalizeTrip(candidate); const originalId = created.id; await commit([...currentTrips(), created], { tripId: originalId, expectedRevision: created.revision }); return clone(currentTrips().find(item => item.id === originalId || item.legacy?.originalLocalId === originalId) || created); };
  const getLocalTrips = () => shared() ? read().filter(local => !currentTrips().some(remote => remote.id === local.id || remote.legacy?.originalLocalId === local.id)) : [];
  const reset = () => { generation++; refreshing = null; trips = readVisibleTrips(); tripsScope = scope(); emit(); };
  window.addEventListener('family:auth-user-changed', reset);
  window.addEventListener('familycontextchange', reset);
  window.FAMILY_TRAVEL_DATA = Object.freeze({ VERSION, dateValue, dateList, localDateFor, todayInTimezone, getTrips, summarizeTrips, getTrip, getArchivedTrips, createTrip, updateTrip, moveOutOfRangeToInbox, addItem, addPlace, addNote, updateItem, deleteItem, moveItem, movePlaces, setPlacesVisited, reorderItem, toggleVisited, archiveTrip, restoreTrip, addMemory, toggleTask, addExpense, addCandidate, updateCandidate, addBooking, removeTrip, searchPlaces, refresh, importLocalTrip, getLocalTrips, contextKey, isLocal: () => !shared() });
})();
