(() => {
  const TABLE = 'family_trip_item_comments';
  const FIELDS = 'id,trip_id,item_id,body,created_by,created_at,updated_at,revision';
  const MAX_BODY_LENGTH = 2000;
  const isUuid = value => typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
  const sharing = window.FAMILY_TRAVEL_SHARING;
  const demoMode = () => window.FAMILY_DEMO_MODE === true;
  const fail = (code, message) => Object.assign(new Error(message), { code });

  const editableContext = () => {
    if (demoMode()) throw fail('DEMO_READ_ONLY', '예시 여행에서는 의견을 읽을 수 있어요.');
    return sharing.context();
  };
  const validateItem = (tripId, itemId) => {
    if (!isUuid(tripId) || typeof itemId !== 'string' || !itemId) {
      throw fail('INVALID_INPUT', '여행의 일정 항목을 다시 선택해 주세요.');
    }
  };
  const validateBody = value => {
    const body = typeof value === 'string' ? value.trim() : '';
    if (!body || [...body].length > MAX_BODY_LENGTH) {
      throw fail('INVALID_INPUT', '의견은 1자부터 2,000자까지 입력해 주세요.');
    }
    return body;
  };
  const resultData = result => {
    if (result.error) {
      if (result.error.code === '23514') throw fail('ITEM_UNAVAILABLE', '이 일정 항목이 변경되었어요. 여행을 새로고침해 주세요.');
      throw fail(result.error.code, '의견을 불러오거나 저장하지 못했어요. 다시 시도해 주세요.');
    }
    return result.data;
  };
  const forItem = (query, tripId, itemId) => query.eq('trip_id', tripId).eq('item_id', itemId);
  const findOwn = (ctx, tripId, itemId, id) => sharing.request(ctx, () => forItem(
    ctx.client.from(TABLE).select(FIELDS), tripId, itemId,
  ).eq('id', id).eq('created_by', ctx.user).maybeSingle()).then(resultData);

  const list = async (tripId, itemId) => {
    if (demoMode()) {
      if (tripId !== 'demo-trip-family-map' || itemId !== 'demo-note-1') return [];
      return [{
        id: 'demo-comment-1', trip_id: tripId, item_id: itemId, body: '식사 뒤에 쉬는 시간을 넣으면 좋겠어요.',
        created_by: 'demo-opinion-author', created_at: '2027-06-01T01:00:00Z', updated_at: '2027-06-01T01:00:00Z', revision: 0,
      }];
    }
    const ctx = sharing.context();
    validateItem(tripId, itemId);
    // Run each page through the same account check and token pinning as a single read.
    const result = await window.FAMILY_DATA.readAll(() => ({
      order: tieBreaker => ({
        range: (first, last) => sharing.request(ctx, () => forItem(
          ctx.client.from(TABLE).select(FIELDS), tripId, itemId,
        ).order('created_at', { ascending: true }).order(tieBreaker).range(first, last)),
      }),
    }));
    return resultData(result) || [];
  };

  const create = async (tripId, itemId, value, id) => {
    const ctx = editableContext();
    validateItem(tripId, itemId);
    if (!isUuid(id)) throw fail('INVALID_INPUT', '의견 저장 번호를 만들지 못했어요. 다시 시도해 주세요.');
    const body = validateBody(value);
    const result = await sharing.request(ctx, () => ctx.client.from(TABLE)
      .insert({ id, trip_id: tripId, item_id: itemId, body }).select(FIELDS).single());
    if (['23505', '23514'].includes(result.error?.code)) {
      // A retry after a lost response returns the stored row, even after edits.
      const existing = await findOwn(ctx, tripId, itemId, id);
      if (existing) return existing;
    }
    return resultData(result);
  };

  const update = async (tripId, itemId, id, value, revision) => {
    const ctx = editableContext();
    validateItem(tripId, itemId);
    if (!isUuid(id) || !Number.isSafeInteger(revision) || revision < 0) {
      throw fail('INVALID_INPUT', '최신 의견을 열고 다시 시도해 주세요.');
    }
    const body = validateBody(value);
    const result = await sharing.request(ctx, () => forItem(
      ctx.client.from(TABLE).update({ body }), tripId, itemId,
    ).eq('id', id).eq('created_by', ctx.user).eq('revision', revision).select(FIELDS).maybeSingle());
    const updated = resultData(result);
    if (updated) return updated;
    const current = await findOwn(ctx, tripId, itemId, id);
    if (current?.revision === revision + 1 && current.body === body) return current;
    throw fail('CONFLICT', '이미 바뀐 의견이에요. 최신 의견을 확인한 뒤 다시 저장해 주세요.');
  };

  window.FAMILY_TRAVEL_COMMENTS = Object.freeze({
    scope: sharing.scope, userId: sharing.userId, list, create, update,
  });
})();
