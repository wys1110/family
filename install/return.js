// The phone that initiated PKCE holds the verifier. Pass a single short-lived
// authorization code to that app only. Never forward a token or a destination.
(() => {
  const url = new URL(location.href);
  history.replaceState(null, '', url.pathname);
  const codes = url.searchParams.getAll('code');
  if (url.hash || [...url.searchParams].length !== 1 || codes.length !== 1
      || !/^[a-zA-Z0-9_-]{16,256}$/.test(codes[0])) {
    document.querySelector('p').textContent = '로그인을 완료하지 못했어요. 우리 가족 앱에서 다시 시도해 주세요.';
    return;
  }
  const link = document.querySelector('a');
  link.href = 'com.wys1110.family://login-callback/?code=' + encodeURIComponent(codes[0]);
  link.hidden = false;
  // Browsers that require a user gesture keep the explicit return link visible.
  location.replace(link.href);
})();
