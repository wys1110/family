import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, test, vi } from 'vitest';

const source = () => readFileSync('family-auth.js', 'utf8');
const read = (path) => readFileSync(path, 'utf8');

function loadApi() {
  const events = [];
  const context = {
    CustomEvent: class CustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      }
    },
    window: {
      dispatchEvent(event) {
        events.push(event);
      },
    },
  };
  vm.runInNewContext(source(), context);
  return { api: context.window.FAMILY_AUTH_API, events };
}

describe('family auth recovery', () => {
  test('does not start an operation for a context that already changed', async () => {
    const { api, events } = loadApi();
    const operation = vi.fn(async () => ({ data: ['stale'], error: null }));
    const result = await api.withRecovery(operation, { isCurrent: () => false });
    expect(operation).not.toHaveBeenCalled();
    expect(result.data).toBeNull();
    expect(result.error.code).toBe('FAMILY_CONTEXT_CHANGED');
    expect(api.isAuthError(result.error)).toBe(false);
    expect(events).toEqual([]);
  });
  test('recognizes Supabase authentication failures without swallowing ordinary errors', () => {
    const { api } = loadApi();

    expect(api.isAuthError({ status: 401 })).toBe(true);
    expect(api.isAuthError({ code: 'PGRST301', message: 'JWT expired' })).toBe(true);
    expect(api.isAuthError({ code: 'PGRST303', message: 'JWT issued at future' })).toBe(true);
    expect(api.isAuthError({ status: 403, message: 'permission denied' })).toBe(false);
    expect(api.isAuthError({ code: '23505', message: 'duplicate key' })).toBe(false);
  });

  test('discards a successful first response when its context changed in flight', async () => {
    const { api, events } = loadApi();
    let resolve;
    let current = true;
    const pending = api.withRecovery(() => new Promise((done) => { resolve = done; }), { isCurrent: () => current });
    current = false;
    resolve({ data: ['old household'], error: null });
    const result = await pending;
    expect(result.data).toBeNull();
    expect(result.error.code).toBe('FAMILY_CONTEXT_CHANGED');
    expect(events).toEqual([]);
  });

  test('refreshes once and retries the failed operation once', async () => {
    const { api, events } = loadApi();
    let operationCalls = 0;
    const refreshSession = vi.fn(async () => ({
      data: { session: { user: { id: 'user-1' }, access_token: 'fresh-token' } },
      error: null,
    }));
    const operation = vi.fn(async () => {
      operationCalls += 1;
      return operationCalls === 1
        ? { data: null, error: { status: 401, message: 'JWT expired' } }
        : { data: ['ok'], error: null };
    });

    const result = await api.withRecovery(operation, {
      supabase: { auth: { refreshSession } },
      userId: 'user-1',
    });

    expect(result.data).toEqual(['ok']);
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(operation).toHaveBeenCalledTimes(2);
    expect(events.map((event) => event.type)).toEqual(['family:auth-session-refreshed']);
  });

  test('uses a current shared session before rotating a refresh token', async () => {
    const { api } = loadApi();
    let operationCalls = 0;
    const getSession = vi.fn(async () => ({
      data: { session: { user: { id: 'user-1' }, access_token: 'fresh-token', expires_at: Math.floor(Date.now() / 1000) + 300 } },
      error: null,
    }));
    const refreshSession = vi.fn(async () => ({
      data: { session: { user: { id: 'user-1' }, access_token: 'rotated-token' } },
      error: null,
    }));
    const operation = vi.fn(async () => {
      operationCalls += 1;
      return operationCalls === 1
        ? { data: null, error: { status: 401, message: 'JWT expired' } }
        : { data: ['ok'], error: null };
    });

    const result = await api.withRecovery(operation, {
      supabase: { auth: { getSession, refreshSession } },
      userId: 'user-1',
    });

    expect(result.data).toEqual(['ok']);
    expect(getSession).toHaveBeenCalledTimes(1);
    expect(refreshSession).not.toHaveBeenCalled();
    expect(operation).toHaveBeenCalledTimes(2);
  });

  test('rotates the token when a shared session retry is still rejected', async () => {
    const { api } = loadApi();
    let operationCalls = 0;
    const getSession = vi.fn(async () => ({
      data: { session: { user: { id: 'user-1' }, access_token: 'shared-token', expires_at: Math.floor(Date.now() / 1000) + 300 } },
      error: null,
    }));
    const refreshSession = vi.fn(async () => ({
      data: { session: { user: { id: 'user-1' }, access_token: 'rotated-token' } },
      error: null,
    }));
    const operation = vi.fn(async () => {
      operationCalls += 1;
      return operationCalls < 3
        ? { data: null, error: { status: 401, message: 'JWT expired' } }
        : { data: ['ok'], error: null };
    });

    const result = await api.withRecovery(operation, {
      supabase: { auth: { getSession, refreshSession } },
      userId: 'user-1',
    });

    expect(result.data).toEqual(['ok']);
    expect(getSession).toHaveBeenCalledTimes(1);
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(operation).toHaveBeenCalledTimes(3);
  });

  test('does not rotate or expire a session for a JWT clock-skew response', async () => {
    const { api, events } = loadApi();
    const getSession = vi.fn(async () => ({
      data: { session: { user: { id: 'user-1' }, expires_at: Math.floor(Date.now() / 1000) + 300 } },
      error: null,
    }));
    const refreshSession = vi.fn();
    const error = { code: 'PGRST303', message: 'JWT issued at future' };
    const operation = vi.fn(async () => ({ data: null, error }));

    const result = await api.withRecovery(operation, {
      supabase: { auth: { getSession, refreshSession } },
      userId: 'user-1',
    });

    expect(result.error).toBe(error);
    expect(getSession).not.toHaveBeenCalled();
    expect(refreshSession).not.toHaveBeenCalled();
    expect(operation).toHaveBeenCalledTimes(1);
    expect(events).toEqual([]);
  });

  test('coalesces concurrent refreshes while retrying each request once', async () => {
    const { api } = loadApi();
    let resolveRefresh;
    let operationCalls = 0;
    const refreshSession = vi.fn(() => new Promise((resolve) => {
      resolveRefresh = () => resolve({
        data: { session: { user: { id: 'user-1' }, access_token: 'fresh-token' } },
        error: null,
      });
    }));
    const operation = vi.fn(async () => {
      operationCalls += 1;
      return operationCalls <= 2
        ? { data: null, error: { status: 401 } }
        : { data: ['ok'], error: null };
    });
    const options = { supabase: { auth: { refreshSession } }, userId: 'user-1' };

    const first = api.withRecovery(operation, options);
    const second = api.withRecovery(operation, options);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(refreshSession).toHaveBeenCalledTimes(1);

    resolveRefresh();
    const results = await Promise.all([first, second]);
    expect(results.every((result) => result.data[0] === 'ok')).toBe(true);
    expect(operation).toHaveBeenCalledTimes(4);
  });

  test('emits expiration when the session cannot be refreshed and does not retry forever', async () => {
    const { api, events } = loadApi();
    const operation = vi.fn(async () => ({ data: null, error: { status: 401 } }));
    const result = await api.withRecovery(operation, {
      supabase: { auth: { refreshSession: async () => ({ data: { session: null }, error: { message: 'refresh failed' } }) } },
      userId: 'user-1',
    });

    expect(result.error.status).toBe(401);
    expect(operation).toHaveBeenCalledTimes(1);
    expect(events.map((event) => event.type)).toEqual(['family:auth-expired']);
  });

  test('keeps a shared refresh usable for a current request when another request becomes stale', async () => {
    const { api, events } = loadApi();
    let resolveRefresh;
    let firstCurrent = true;
    const supabase = { auth: { refreshSession: vi.fn(() => new Promise((resolve) => { resolveRefresh = resolve; })) } };
    const firstOperation = vi.fn(async () => ({ data: null, error: { status: 401 } }));
    let secondCalls = 0;
    const secondOperation = vi.fn(async () => ++secondCalls === 1
      ? { data: null, error: { status: 401 } }
      : { data: ['current'], error: null });
    const first = api.withRecovery(firstOperation, { supabase, userId: 'user-1', isCurrent: () => firstCurrent });
    const second = api.withRecovery(secondOperation, { supabase, userId: 'user-1', isCurrent: () => true });
    await new Promise((resolve) => setTimeout(resolve, 0));
    firstCurrent = false;
    resolveRefresh({ data: { session: { user: { id: 'user-1' } } }, error: null });
    const [stale, current] = await Promise.all([first, second]);
    expect(stale.error.code).toBe('FAMILY_CONTEXT_CHANGED');
    expect(current.data).toEqual(['current']);
    expect(supabase.auth.refreshSession).toHaveBeenCalledTimes(1);
    expect(events.some((event) => event.type === 'family:auth-expired')).toBe(false);
  });

  test('expires the session when the refreshed token is rejected again', async () => {
    const { api, events } = loadApi();
    const operation = vi.fn(async () => ({ data: null, error: { status: 401 } }));
    const result = await api.withRecovery(operation, {
      supabase: {
        auth: {
          refreshSession: async () => ({
            data: { session: { user: { id: 'user-1' }, access_token: 'still-rejected' } },
            error: null,
          }),
        },
      },
      userId: 'user-1',
    });

    expect(result.error.status).toBe(401);
    expect(operation).toHaveBeenCalledTimes(2);
    expect(events.map((event) => event.type)).toEqual([
      'family:auth-session-refreshed',
      'family:auth-expired',
    ]);
    expect(events[1].detail.userId).toBe('user-1');
  });

  test('expires the session when refresh returns a different user', async () => {
    const { api, events } = loadApi();
    const operation = vi.fn(async () => ({ data: null, error: { status: 401 } }));
    const result = await api.withRecovery(operation, {
      supabase: {
        auth: {
          refreshSession: async () => ({
            data: { session: { user: { id: 'user-2' }, access_token: 'wrong-user' } },
            error: null,
          }),
        },
      },
      userId: 'user-1',
    });

    expect(result.error.status).toBe(401);
    expect(operation).toHaveBeenCalledTimes(1);
    expect(events.map((event) => event.type)).toEqual(['family:auth-expired']);
  });

  test('does not retry an operation after its context changes during refresh', async () => {
    const { api, events } = loadApi();
    let current = true;
    const operation = vi.fn(async () => ({ data: null, error: { status: 401 } }));
    const result = await api.withRecovery(operation, {
      supabase: { auth: { refreshSession: async () => { current = false; return ({
        data: { session: { user: { id: 'user-1' } } },
        error: null,
      }); } } },
      userId: 'user-1',
      isCurrent: () => current,
    });

    expect(result.error.code).toBe('FAMILY_CONTEXT_CHANGED');
    expect(operation).toHaveBeenCalledTimes(1);
    expect(events).toEqual([]);
  });

  test('does not return stale success data when context changes during retry', async () => {
    const { api } = loadApi();
    let calls = 0;
    let current = true;
    const operation = vi.fn(async () => {
      calls += 1;
      if (calls === 1) return { data: null, error: { status: 401 } };
      current = false;
      return { data: ['stale'], error: null };
    });
    const result = await api.withRecovery(operation, {
      supabase: { auth: { refreshSession: async () => ({
        data: { session: { user: { id: 'user-1' } } },
        error: null,
      }) } },
      userId: 'user-1',
      isCurrent: () => current,
    });

    expect(result.error.code).toBe('FAMILY_CONTEXT_CHANGED');
    expect(result.data).toBeNull();
  });

  test('does not expire the next context when session recovery fails after a switch', async () => {
    const { api, events } = loadApi();
    let current = true;
    const refreshSession = vi.fn();
    const operation = vi.fn(async () => ({ data: null, error: { status: 401 } }));
    const result = await api.withRecovery(operation, {
      supabase: { auth: {
        getSession: async () => { current = false; return { data: { session: null }, error: null }; },
        refreshSession,
      } },
      isCurrent: () => current,
    });
    expect(result.error.code).toBe('FAMILY_CONTEXT_CHANGED');
    expect(refreshSession).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });

  test('discards final retry success after the context changes', async () => {
    const { api, events } = loadApi();
    let current = true;
    let calls = 0;
    const operation = vi.fn(async () => {
      if (++calls < 3) return { data: null, error: { status: 401 } };
      current = false;
      return { data: ['stale'], error: null };
    });
    const session = { user: { id: 'user-1' }, expires_at: Math.floor(Date.now() / 1000) + 300 };
    const result = await api.withRecovery(operation, {
      supabase: { auth: {
        getSession: async () => ({ data: { session }, error: null }),
        refreshSession: async () => ({ data: { session }, error: null }),
      } },
      userId: 'user-1',
      isCurrent: () => current,
    });
    expect(operation).toHaveBeenCalledTimes(3);
    expect(result.data).toBeNull();
    expect(result.error.code).toBe('FAMILY_CONTEXT_CHANGED');
    expect(events.some((event) => event.type === 'family:auth-expired')).toBe(false);
  });

  test('connects auth recovery to the app and every remote activity reader', () => {
    const app = read('app.js');
    const activityLog = read('activity-log.js');
    const familyTodo = read('family-todo.js');
    const notifications = read('notification-center.js');

    expect(app).toContain("window.addEventListener('family:auth-session-refreshed'");
    expect(app).toContain('event.detail?.supabase');
    expect(app).toContain("if (!state.session?.user?.id || state.session.user.id !== session.user.id) return;");
    expect(app).toContain("window.addEventListener('family:auth-expired', (event)");
    expect(app).toContain('detail.userId');
    expect(app).toContain('window.FAMILY_AUTH_API.withRecovery');
    expect(app).toContain('if (!window.FAMILY_AUTH_API.isAuthError(error)) toast("기록을 불러오지 못했어요. 네트워크를 확인해 주세요");');
    expect(activityLog).toContain('window.FAMILY_AUTH_API.withRecovery');
    expect(familyTodo).toContain('window.FAMILY_AUTH_API.withRecovery');
    expect(notifications).toContain('window.FAMILY_AUTH_API.withRecovery');
  });

  test('defers data loading out of the Supabase auth listener', () => {
    const app = read('app.js');
    const authListener = app.match(/state\.supabase\.auth\.onAuthStateChange\(([\s\S]*?)\n      \}\);/)?.[1] || '';

    expect(authListener).toContain('window.setTimeout(() => bootstrapData(), 0);');
    expect(authListener).toContain('state.session = session;');
    expect(authListener).not.toContain('\n        bootstrapData();');
  });

  test('retries transient initial session reads before showing the login gate', () => {
    const app = read('app.js');

    expect(app).toContain('async function getInitialSession(supabase)');
    expect(app).toContain('for (let attempt = 0; attempt < 3; attempt += 1)');
    expect(app).toContain('const restored = await getInitialSession(state.supabase);');
    expect(app).toContain('await window.FAMILY_IOS_RESTORE(state.supabase, restored)');
  });

  test('retries a transient remote bootstrap failure without looping forever', () => {
    const app = read('app.js');

    expect(app).toContain('const BOOTSTRAP_RETRY_DELAYS = [1000, 3000, 10000, 30000];');
    expect(app).toContain('function scheduleBootstrapRetry(attempt, sessionKey)');
    expect(app).toContain('async function bootstrapData(attempt = 0, displayReady = null)');
    expect(app).toContain('scheduleBootstrapRetry(attempt, sessionKey);');
    expect(app).toContain('기록을 계속 불러오지 못하고 있어요. 잠시 후 새로고침해 주세요');
  });

  test('records a safe remote load error summary for the next failure', () => {
    const app = read('app.js');

    expect(app).toContain('function describeRemoteError(error)');
    expect(app).toContain('가족 기록 불러오기 실패: ${describeRemoteError(error)}');
    expect(app).not.toContain('access_token');
  });

  test('keeps every authenticated remote module behind the recovery API', () => {
    const modules = [
      'growth-delete-sync.js',
      'growth-photo-recovery.js',
      'daily-briefing.js',
      'event-change-push.js',
      'family-onboarding.js',
      'invite-link.js',
      'feature-request.js',
      'settings-family-management.js',
      'settings-data-export.js',
      'family-admin.js',
      'admin-resource-usage.js',
      'admin-recent-activity.js',
      'admin-ops.js',
      'platform-request-admin.js',
    ];
    modules.forEach((module) => expect(read(module), module).toContain('FAMILY_AUTH_API.withRecovery'));
  });

  test('loads the recovery module before app startup and refreshes stale PWA assets', () => {
    const index = read('index.html');
    const config = read('config.js');
    const packageJson = read('package.json');
    const serviceWorker = read('service-worker.js');

    expect(index).toContain('<script src="family-auth.js?v=20261013-code-reliability-v1" data-module="family-auth"></script>');
    expect(index).toContain('<script src="app.js?v=20261213-growth-photo-v4"></script>');
    expect(config).toContain('{ name: "family-auth", version: "20261013-code-reliability-v1", style: false }');
    expect(packageJson).toContain('node --check family-auth.js');
    expect(index).toContain('<script src="config.js"></script>');
    expect(serviceWorker).toContain('url.pathname.endsWith("/family-auth.js")');
  });
});
