import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, test, vi } from 'vitest';

const sharingSource = readFileSync('travel-sharing.js', 'utf8');
const commentsSource = readFileSync('travel-comments.js', 'utf8');
const travelSource = readFileSync('travel-data.js', 'utf8');
const dataSource = readFileSync('family-data.js', 'utf8');
const tripId = '11111111-1111-4111-8111-111111111111';
const commentId = '22222222-2222-4222-8222-222222222222';
const otherId = '33333333-3333-4333-8333-333333333333';
const itemId = 'item-synthetic';
const success = data => ({ data, error: null });
const failure = code => ({ data: null, error: { code } });
const deferred = () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
};

function commentStore({ pageLimit = Infinity } = {}) {
  const rows = new Map();
  const calls = [];
  let holdNextResponse = null;
  let loseNextResponse = false;
  const run = async query => {
    calls.push(query);
    const user = query.token.slice('Bearer '.length);
    const matches = row => Object.entries(query.filters).every(([field, value]) => row[field] === value);
    let result;
    if (query.action === 'insert') {
      const input = query.input;
      if (rows.has(input.id)) result = failure('23505');
      else {
        const row = { ...input, created_by: user, created_at: String(calls.length), updated_at: String(calls.length), revision: 0 };
        rows.set(row.id, row);
        result = success(row);
      }
    } else if (query.action === 'update') {
      const current = [...rows.values()].find(row => row.created_by === user && matches(row));
      if (current) {
        const row = { ...current, ...query.input, revision: current.revision + 1, updated_at: String(calls.length) };
        rows.set(row.id, row);
        result = success(row);
      } else result = success(null);
    } else {
      const visible = [...rows.values()].filter(matches);
      if (query.range) {
        const [first, last] = query.range;
        visible.sort((a, b) => {
          for (const key of query.order) {
            const compare = a[key].localeCompare(b[key]);
            if (compare) return compare;
          }
          return 0;
        });
        result = success(visible.slice(first, Math.min(last + 1, first + pageLimit)));
      } else {
        result = success(query.single ? visible[0] || null : visible);
      }
    }
    if (loseNextResponse) {
      loseNextResponse = false;
      return failure('NETWORK_ERROR');
    }
    const held = holdNextResponse;
    holdNextResponse = null;
    if (held) await held.promise;
    return result;
  };
  const client = { from: table => {
    const query = { table, action: 'list', filters: {}, order: [] };
    const builder = {
      select: () => builder,
      insert: input => { Object.assign(query, { action: 'insert', input }); return builder; },
      update: input => { Object.assign(query, { action: 'update', input }); return builder; },
      eq: (key, value) => { query.filters[key] = value; return builder; },
      order: key => { query.order.push(key); return builder; },
      range: (first, last) => { query.range = [first, last]; return builder; },
      single: () => { query.single = true; return builder; },
      maybeSingle: () => { query.single = true; return builder; },
      setHeader: (name, value) => { expect(name).toBe('Authorization'); query.token = value; return builder; },
      then: (resolve, reject) => run(query).then(resolve, reject),
    };
    return builder;
  } };
  return {
    client, calls, rows,
    loseResponse: () => { loseNextResponse = true; },
    holdResponse: () => { const held = deferred(); holdNextResponse = held; return held; },
  };
}

function browser(client, user = 'member-a', demo = false) {
  const handlers = new Map();
  const window = {
    FAMILY_DEMO_MODE: demo,
    FAMILY_APP_STATE: { session: user ? { user: { id: user }, access_token: user } : null, household: { id: 'synthetic-family' }, supabase: client },
    FAMILY_AUTH_API: { withRecovery: operation => operation() },
    addEventListener: (type, cb) => handlers.set(type, [...(handlers.get(type) || []), cb]),
    dispatchEvent: event => handlers.get(event.type)?.forEach(cb => cb(event)),
  };
  const storage = new Map();
  const context = {
    window, CustomEvent: class { constructor(type) { this.type = type; } },
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  };
  vm.createContext(context);
  vm.runInContext(dataSource, context);
  vm.runInContext(sharingSource, context);
  vm.runInContext(commentsSource, context);
  return { window, context, storage, api: window.FAMILY_TRAVEL_COMMENTS };
}

test('two family members add separate opinions to the same itinerary item and read both back', async () => {
  const db = commentStore();
  const a = browser(db.client).api;
  const b = browser(db.client, 'member-b').api;
  await Promise.all([
    a.create(tripId, itemId, '  Add a break  ', commentId),
    b.create(tripId, itemId, 'Leave earlier', otherId),
  ]);
  expect(await b.list(tripId, itemId)).toMatchObject([
    { id: commentId, body: 'Add a break', created_by: 'member-a', revision: 0 },
    { id: otherId, body: 'Leave earlier', created_by: 'member-b', revision: 0 },
  ]);
  expect(db.calls[0].input).toEqual({ trip_id: tripId, item_id: itemId, body: 'Add a break', id: commentId });
  expect(db.calls.at(-1)).toMatchObject({ table: 'family_trip_item_comments', filters: { trip_id: tripId, item_id: itemId }, order: ['created_at', 'id'], token: 'Bearer member-b' });
  expect(await a.list(tripId, 'some-other-item')).toEqual([]);
  await expect(b.update(tripId, itemId, commentId, 'Swap author', 0)).rejects.toMatchObject({ code: 'CONFLICT' });
  expect(db.rows.get(commentId).body).toBe('Add a break');
});

test('comment lists follow a server-capped page with a stable time and ID order', async () => {
  const db = commentStore({ pageLimit: 1 });
  const { api } = browser(db.client);
  const item = { trip_id: tripId, item_id: itemId, created_at: '2027-06-01T01:00:00Z', body: 'Sample opinion' };
  db.rows.set(otherId, { ...item, id: otherId });
  db.rows.set(commentId, { ...item, id: commentId });
  expect((await api.list(tripId, itemId)).map(row => row.id)).toEqual([commentId, otherId]);
  expect(db.calls.map(call => call.range)).toEqual([[0, 499], [1, 500], [2, 501]]);
  expect(db.calls.map(call => call.token)).toEqual(Array(3).fill('Bearer member-a'));
});

test('a lost create response can be retried with the same UUID without losing an intervening edit', async () => {
  const db = commentStore();
  const a = browser(db.client).api;
  const a2 = browser(db.client).api;
  db.loseResponse();
  await expect(a.create(tripId, itemId, 'Add a break', commentId)).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  await a2.update(tripId, itemId, commentId, 'Break at noon', 0);
  expect(await a.create(tripId, itemId, 'Add a break', commentId)).toMatchObject({ id: commentId, body: 'Break at noon', revision: 1 });
  expect(db.rows.size).toBe(1);
  await expect(a.create(tripId, 'wrong-item', 'Wrong item', commentId)).rejects.toMatchObject({ code: '23505' });
  expect(db.rows.get(commentId).item_id).toBe(itemId);
});

test('stale edits preserve the newer opinion and missed update responses do not add a revision', async () => {
  const db = commentStore();
  const a = browser(db.client).api;
  const a2 = browser(db.client).api;
  await a.create(tripId, itemId, 'First', commentId);
  db.loseResponse();
  await expect(a.update(tripId, itemId, commentId, 'Now', 0)).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  expect(await a.update(tripId, itemId, commentId, 'Now', 0)).toMatchObject({ body: 'Now', revision: 1 });
  await expect(a2.update(tripId, itemId, commentId, 'From an old draft', 0)).rejects.toMatchObject({ code: 'CONFLICT' });
  expect(await a.list(tripId, itemId)).toMatchObject([{ body: 'Now', revision: 1 }]);
  expect(db.calls[1]).toMatchObject({ input: { body: 'Now' }, filters: { revision: 0, created_by: 'member-a' } });
});

test('auth transitions reject delayed comment responses and demo and anonymous calls avoid remote/private storage', async () => {
  const db = commentStore();
  const { api, window } = browser(db.client);
  const held = db.holdResponse();
  const pending = api.create(tripId, itemId, 'Pending', commentId);
  await vi.waitFor(() => expect(db.rows.has(commentId)).toBe(true));
  const oldScope = api.scope();
  window.FAMILY_APP_STATE.authTransitionPending = true;
  window.dispatchEvent({ type: 'family:auth-user-changed' });
  expect(api.scope()).not.toBe(oldScope);
  held.resolve();
  await expect(pending).rejects.toMatchObject({ code: 'CONTEXT_CHANGED' });
  await expect(api.list(tripId, itemId)).rejects.toMatchObject({ code: 'SIGN_IN_REQUIRED' });
  const anonymous = browser(db.client, null).api;
  await expect(anonymous.list(tripId, itemId)).rejects.toMatchObject({ code: 'SIGN_IN_REQUIRED' });
  const { api: demo, storage } = browser(db.client, 'demo-user', true);
  expect(await demo.list('demo-trip-family-map', 'demo-note-1')).toHaveLength(1);
  expect(await demo.list(tripId, itemId)).toEqual([]);
  await expect(demo.create(tripId, itemId, 'Demo write', otherId)).rejects.toMatchObject({ code: 'DEMO_READ_ONLY' });
  expect(demo.userId()).toBeNull();
  expect(db.calls).toHaveLength(1);
  expect(storage.size).toBe(0);
});

test('a slow trip refresh cannot surface data from the previous family or release the next refresh', async () => {
  const oldQuery = deferred();
  const newQuery = deferred();
  const select = vi.fn((_key, id) => id === 'synthetic-family' ? oldQuery.promise : newQuery.promise);
  const client = { from: () => ({ select: () => ({ eq: select }) }), channel: () => ({ on: () => ({ subscribe: () => ({}) }) }) };
  const { window, context, storage } = browser(client);
  delete window.FAMILY_AUTH_API;
  storage.set('family-travel-v1', JSON.stringify([{ id: 'legacy', title: 'Legacy local record' }]));
  storage.set('family-travel-v1:synthetic-family', JSON.stringify([{ id: 'family-local', title: 'Family local record' }]));
  vm.runInContext(travelSource, context);
  const data = window.FAMILY_TRAVEL_DATA;
  expect(data.getLocalTrips()).toMatchObject([{ id: 'family-local' }]);
  const first = data.refresh();
  window.FAMILY_APP_STATE.session = null;
  window.FAMILY_APP_STATE.authTransitionPending = true;
  expect(data.getTrips()).toEqual([]);
  expect(data.getLocalTrips()).toEqual([]);
  window.dispatchEvent({ type: 'family:auth-user-changed' });
  await expect(data.refresh()).resolves.toEqual([]);
  expect(storage.size).toBe(2);

  Object.assign(window.FAMILY_APP_STATE, { session: { user: { id: 'member-c' } }, household: { id: 'other-family' }, authTransitionPending: false });
  window.dispatchEvent({ type: 'familycontextchange' });
  const second = data.refresh();
  oldQuery.resolve(success([{ id: tripId, title: 'Old family', household_id: 'synthetic-family' }]));
  await expect(first).rejects.toMatchObject({ code: 'CONTEXT_CHANGED' });
  const overlapping = data.refresh();
  expect(select).toHaveBeenCalledTimes(2);
  newQuery.resolve(success([{ id: otherId, title: 'New family', household_id: 'other-family' }]));
  await expect(second).resolves.toMatchObject([{ id: otherId, title: 'New family' }]);
  await expect(overlapping).resolves.toEqual(data.getTrips());
});

test('sign-out hides previously visible local trips without moving or deleting their storage', async () => {
  const { window, context, storage } = browser(null);
  const scopedKey = 'family-travel-v1:synthetic-family';
  const legacyKey = 'family-travel-v1';
  storage.set(scopedKey, JSON.stringify([{ id: 'scoped', title: 'Synthetic local trip' }]));
  storage.set(legacyKey, JSON.stringify([{ id: 'legacy', title: 'Synthetic legacy trip' }]));
  const stored = [...storage];
  vm.runInContext(travelSource, context);
  const data = window.FAMILY_TRAVEL_DATA;
  expect(data.getTrip('scoped')).toMatchObject({ id: 'scoped' });

  window.FAMILY_APP_STATE.session = null;
  expect(data.getTrip('scoped')).toBeNull();
  window.dispatchEvent({ type: 'family:auth-user-changed' });
  await expect(data.refresh()).resolves.toEqual([]);
  await expect(data.importLocalTrip('legacy')).rejects.toThrow();
  expect([...storage]).toEqual(stored);
});
