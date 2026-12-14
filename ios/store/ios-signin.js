(() => {
  if (window.Capacitor?.getPlatform?.() !== 'ios') return;
  const $ = selector => document.querySelector(selector);
  const native = window.FAMILY_NATIVE_AUTH;
  const form = $('#gateLoginForm');
  const email = form.elements.email;
  const policy = 'https://wys1110.github.io/family/privacy.html';
  const link = (url, label) => `<a target="_blank" rel="noopener noreferrer" href="${url}">${label}</a>`;

  // The original app binds listeners to these controls during startup.
  $('#googleSignIn').hidden = true;
  $('#googleSignIn').disabled = true;
  $('#googleSignIn + .auth-divider').hidden = true;
  if (native) native.signInWithGoogle = async () => ({ error: true });
  $('#demoModeBanner span').textContent = '가상 가족 체험 중';
  $('#exitDemoModeButton').textContent = '체험 종료';
  $('.demo-auth-divider span').textContent = '로그인 없이';
  $('#demoLoginButton strong').textContent = '가상 가족 체험하기';
  $('#demoLoginButton small').textContent = '실제 가족 기록과 분리된 예시를 둘러보세요.';
  $('.archive-note').innerHTML = `${link(policy, '개인정보 처리방침')}${link('https://wys1110.github.io/family/support.html', '고객지원')}`;
  const note = $('.auth-note');
  note.setAttribute('role', 'status');
  note.textContent = '';
  form.insertAdjacentHTML('afterbegin', `
    <div class="ios-consent">
      <label><input type="checkbox" required name="collection"><span>개인정보 수집·이용 동의 (필수)</span></label>
      ${link(policy, '자세히 보기')}
    </div>
    <div class="ios-consent">
      <label><input type="checkbox" required name="transfer"><span>개인정보 국외 이전 동의 (필수)<small>Supabase · 일본 도쿄</small></span></label>
      ${link(policy + '#overseas', '자세히 보기')}
    </div>`);
  form.insertAdjacentHTML('beforeend', `
    <details>
      <summary>비밀번호로 로그인</summary>
      <input type="password" name="password" autocomplete="current-password" placeholder="비밀번호" aria-label="비밀번호">
      <button type="submit" id="iosPasswordLogin">로그인</button>
    </details>`);
  const password = form.elements.password;
  const submitPassword = $('#iosPasswordLogin');
  password.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    form.requestSubmit(submitPassword);
  });
  form.querySelector('details').addEventListener('toggle', event => {
    if (!event.target.open) password.value = '';
  });

  // A signed-out account dialog must use the same consent gate as first launch.
  const closeAlternate = () => {
    $('#accountDialog').close();
    email.focus();
  };
  new MutationObserver(() => {
    if ($('#accountGoogleSignIn') || $('#loginForm')) closeAlternate();
  }).observe($('#accountContent'), { childList: true });
  document.addEventListener('click', event => {
    if (!event.target.closest?.('#googleSignIn, #accountGoogleSignIn')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    closeAlternate();
  }, true);

  // Only a matching native PKCE attempt may carry consent across a cold start.
  const marker = 'family-ios-login-consent-v1:';
  const pendingKey = marker + 'pending';
  const read = key => {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  };
  const pendingFlow = () => read('family-ios-auth-pending-v1');
  let attempt = read(pendingKey);
  const previous = pendingFlow();
  if (!previous?.ready || previous.kind !== 'email' || previous.id !== attempt?.id) {
    attempt = null;
    if (previous) void native?.cancel();
  }
  const remember = (userId, at) => {
    if (!userId || !at || window.FAMILY_DEMO_MODE) return;
    try { localStorage.setItem(marker + userId, JSON.stringify({ collection: at, transfer: at })); }
    catch { /* Local indication only. */ }
  };
  // A session from an earlier release has never seen the two notices.
  window.FAMILY_IOS_RESTORE = async (client, session) => {
    const id = session?.user?.id;
    const saved = read(marker + id);
    if (!id || (saved?.collection && saved?.transfer)) return session;
    const dialog = document.createElement('dialog');
    dialog.className = 'sheet-dialog compact';
    dialog.innerHTML = '<form method="dialog" class="sheet-panel ios-permission">' +
      '<h2>로그인 유지 설정</h2><p>가족 자료를 불러오기 전에 아래 내용을 확인해 주세요.</p>' +
      [...form.querySelectorAll('.ios-consent')].map(row => row.outerHTML).join('') +
      '<button class="primary-button" value="agree">동의하고 계속</button>' +
      '<button class="secondary-button" value="logout" formnovalidate>이 기기에서 로그아웃</button></form>';
    document.body.append(dialog);
    const accepted = await new Promise(resolve => {
      dialog.oncancel = event => event.preventDefault();
      dialog.onclose = () => resolve(dialog.returnValue === 'agree');
      dialog.showModal();
    });
    dialog.remove();
    if (accepted) {
      remember(id, Date.now());
      return session;
    }
    await client.auth.signOut({scope:'local'});
    return null;
  };
  function clearAttempt() {
    attempt = null;
    try { localStorage.removeItem(pendingKey); } catch { /* Storage unavailable. */ }
  }
  window.addEventListener('family:auth-user-changed', () => {
    const user = window.FAMILY_APP_STATE?.session?.user;
    if (user && attempt && !pendingFlow() && Date.now() - attempt.at < 600000) remember(user.id, attempt.at);
    clearAttempt();
    form.reset();
    form.querySelector('details').open = false;
    note.textContent = '';
  });

  let busy = false;
  document.addEventListener('submit', async event => {
    if (event.target !== form && event.target.id !== 'loginForm') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.target !== form) return closeAlternate();
    const state = window.FAMILY_APP_STATE;
    if (busy || window.FAMILY_DEMO_MODE || state?.session || !form.reportValidity()) return;
    if (!native || !state?.supabase || !state.authReady) {
      note.textContent = '연결 상태를 확인한 후 다시 시도해 주세요.';
      return;
    }
    const withPassword = event.submitter === submitPassword;
    if (withPassword && !password.value) {
      note.textContent = '비밀번호를 입력해 주세요.';
      password.focus();
      return;
    }
    const address = email.value.trim();
    const at = Date.now();
    busy = true;
    note.textContent = withPassword ? '로그인 중이에요…' : '링크를 보내고 있어요…';
    const controls = [...form.elements];
    controls.forEach(control => { control.disabled = true; });
    try {
      clearAttempt();
      if (withPassword) {
        await native.cancel();
        if (state.session) return;
        const { data, error } = await state.supabase.auth.signInWithPassword({ email: address, password: password.value });
        if (error || !data?.session?.user) throw new Error();
        remember(data.session.user.id, at);
        note.textContent = '';
      } else {
        const { error } = await native.sendMagicLink(state.supabase, address);
        const flow = pendingFlow();
        if (error || flow?.kind !== 'email' || !flow.ready) throw new Error();
        attempt = { id: flow.id, at };
        localStorage.setItem(pendingKey, JSON.stringify(attempt));
        note.textContent = '이 기기에서 이메일의 로그인 링크를 열어 주세요.';
      }
    } catch {
      note.textContent = withPassword ? '이메일과 비밀번호를 확인한 후 다시 시도해 주세요.' : '로그인 링크를 보내지 못했어요. 다시 시도해 주세요.';
    } finally {
      busy = false;
      password.value = '';
      controls.forEach(control => { control.disabled = false; });
    }
  }, true);
})();
