(() => {
  if (document.querySelector('[data-theme-settings-module]')) return;

  const VIEW_NAME = 'settings';
  const ACTIVE_VIEW_STORAGE_KEY = ACTIVE_VIEW_KEY;
  const THEME_STORAGE_KEY = 'family-theme-v1';
  const THEME_CHOICE_STORAGE_KEY = 'family-theme-choice-v1';
  const DEMO_THEME_STORAGE_KEY = 'family-demo-theme-v1';
  const DEMO_THEME_CHOICE_STORAGE_KEY = 'family-demo-theme-choice-v1';
  const demoMode = window.FAMILY_DEMO_MODE === true;
  const activeThemeStorageKey = demoMode ? DEMO_THEME_STORAGE_KEY : THEME_STORAGE_KEY;
  const activeThemeChoiceStorageKey = demoMode ? DEMO_THEME_CHOICE_STORAGE_KEY : THEME_CHOICE_STORAGE_KEY;
  const DEFAULT_THEME = 'white';
  const THEMES = [
    {
      id: 'white',
      name: '화이트',
      description: '깨끗한 화이트와 차콜 포인트',
      themeColor: '#f7f7f5',
      colorScheme: 'light',
      preview: ['#f7f7f5', '#ffffff', '#202124', '#aeb4ba', '#1b1d1f'],
    },
    {
      id: 'black',
      cssTheme: 'night',
      name: '다크',
      description: '깊은 블랙과 다크 그레이의 모던한 톤',
      themeColor: '#050505',
      colorScheme: 'dark',
      preview: ['#050505', '#151515', '#d8d8d8', '#7f858c', '#f5f5f5'],
    },
  ];
  const AVAILABLE_THEMES = THEMES;

  const main = document.querySelector('.app-shell main');
  const navigation = document.querySelector('.view-tabs');
  if (!main || !navigation) return;

  const validTheme = (value) => AVAILABLE_THEMES.some((theme) => theme.id === value) ? value : DEFAULT_THEME;
  const storedTheme = () => {
    try {
      const storedChoice = localStorage.getItem(activeThemeChoiceStorageKey);
      const storedThemeId = localStorage.getItem(activeThemeStorageKey);
      return validTheme(storedChoice || storedThemeId);
    } catch { return DEFAULT_THEME; }
  };

  let tab = navigation.querySelector(`[data-view="${VIEW_NAME}"]`);
  if (!tab) {
    tab = document.createElement('button');
    tab.className = 'view-tab';
    tab.dataset.view = VIEW_NAME;
    tab.type = 'button';
    tab.textContent = '설정';
    navigation.appendChild(tab);
  }

  const view = document.createElement('div');
  view.id = 'settingsView';
  view.className = 'settings-view';
  view.dataset.themeSettingsModule = '';
  view.hidden = true;
  view.innerHTML = `
    <nav id="simpleSettingsLinks" aria-label="가족 메뉴">
      <button type="button" id="widgetPin" aria-controls="widgetHelp" aria-expanded="false">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 4h6v6H4zM4 14h6v6H4zM14 14h6v6h-6zM17 4v6m-3-3h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
        위젯 추가
      </button>
    </nav>
    <p id="widgetHelp" role="status" hidden></p>
    <section class="settings-card" aria-labelledby="themeSettingsTitle">
      <div class="settings-heading">
        <span class="settings-mark" aria-hidden="true">◐</span>
        <div>
          <p class="eyebrow">화면 꾸미기</p>
          <h2 id="themeSettingsTitle">화면 테마</h2>
          <span>가족 공간의 분위기를 취향에 맞게 바꿔보세요.</span>
        </div>
      </div>
      <div class="theme-option-grid" role="radiogroup" aria-label="화면 테마 선택">
        ${AVAILABLE_THEMES.map((theme) => `
          <button class="theme-option" type="button" data-theme-option="${theme.id}" role="radio" aria-checked="false"
            style="--preview-bg:${theme.preview[0]};--preview-surface:${theme.preview[1]};--preview-accent:${theme.preview[2]};--preview-highlight:${theme.preview[3]};--preview-text:${theme.preview[4]}">
            <span class="theme-preview" aria-hidden="true">
              <i class="theme-preview-header"></i>
              <i class="theme-preview-card"></i>
              <i class="theme-preview-accent"></i>
              <i class="theme-preview-highlight"></i>
            </span>
            <span class="theme-option-copy">
              <strong>${theme.name}</strong>
              <small>${theme.description}</small>
            </span>
            <i class="theme-check" aria-hidden="true">✓</i>
          </button>
        `).join('')}
      </div>
      <button type="button" data-wallpaper-change="calendar">오늘 화면 배경 사진</button>
      <div class="theme-save-note">
        <span aria-hidden="true">✓</span>
        <p><strong>선택한 테마는 자동 저장돼요</strong><small>이 기기에서 다음 방문에도 그대로 적용됩니다.</small></p>
      </div>
    </section>
  `;
  main.appendChild(view);

  const currentThemeLabel = document.createElement('span');
  currentThemeLabel.className = 'settings-current-theme';
  currentThemeLabel.setAttribute('aria-live', 'polite');
  view.querySelector('.settings-heading').appendChild(currentThemeLabel);

  const searchTools = document.createElement('div');
  searchTools.className = 'settings-search-tools';
  const searchHeading = document.createElement('h2');
  searchHeading.textContent = '설정';
  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.placeholder = '설정 검색';
  searchInput.setAttribute('aria-label', '설정 검색');
  searchInput.dataset.settingsSearchInput = '';
  const searchStatus = document.createElement('p');
  searchStatus.dataset.settingsSearchStatus = '';
  searchStatus.setAttribute('aria-live', 'polite');
  const resetSearch = document.createElement('button');
  resetSearch.type = 'button';
  resetSearch.textContent = '검색 초기화';
  resetSearch.hidden = true;
  resetSearch.dataset.settingsSearchReset = '';
  const searchJumps = document.createElement('div');
  searchJumps.className = 'settings-search-jumps';
  searchJumps.setAttribute('role', 'group');
  searchJumps.setAttribute('aria-label', '설정 항목 바로가기');
  searchJumps.dataset.settingsSearchJumps = '';
  const shortcuts = view.querySelector('#simpleSettingsLinks');
  const help = view.querySelector('#widgetHelp');
  const pin = view.querySelector('#widgetPin');
  if (shortcuts) searchTools.append(shortcuts, help);
  pin?.addEventListener('click', async () => {
    if (pin.disabled) return;
    if (!help.hidden) {
      help.hidden = true;
      pin.setAttribute('aria-expanded', 'false');
      return;
    }
    const platform = window.Capacitor?.getPlatform?.();
    pin.disabled = true;
    try {
      if (platform === 'android' && await window.FAMILY_CARE_WIDGET?.requestPin?.()) return;
    } catch { /* A launcher can require manual addition. */ }
    finally { pin.disabled = false; }
    const manual = '홈 화면의 빈 곳을 길게 누르고 위젯 → 우리 가족 → 돌봄 패턴을 선택하세요.';
    help.textContent = platform === 'ios'
      ? '홈 화면을 길게 누르고 편집 → 위젯 추가 → 우리 가족 → 돌봄 패턴을 선택하세요.'
      : platform === 'android' ? manual : '위젯은 설치한 앱에서 쓸 수 있어요. 상단의 다운로드 아이콘으로 앱을 설치한 뒤 로그인하세요. ' + manual;
    help.hidden = false;
    pin.setAttribute('aria-expanded', 'true');
  });

  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'settings-return';
  back.textContent = '‹  설정 목록';
  let currentCard = null;
  let lastJump = null;
  const showList = () => {
    if (currentCard) delete currentCard.dataset.settingsOpen;
    currentCard = null;
    view.dataset.settingsMode = 'list';
  };
  back.addEventListener('click', () => {
    showList();
    (lastJump?.isConnected ? lastJump : searchInput).focus();
  });
  view.appendChild(back);
  showList();
  searchTools.append(searchHeading, searchInput, searchStatus, resetSearch, searchJumps);
  view.insertBefore(searchTools, view.firstElementChild);

  const jumpGroups = [
    { label: '가족', matches: ({ card, title }) => card.classList.contains('family-profile-settings') || card.classList.contains('settings-family-space-card') || card.classList.contains('settings-family-members-card') || /가족 구성원|가족 프로필|현재 공간/.test(title) },
    { label: '화면 꾸미기', matches: ({ title }) => title.includes('테마') || title.includes('화면') },
    { label: '기록과 알림', matches: ({ card, title }) => card.classList.contains('settings-family-data-card') || card.classList.contains('settings-data-export-card') || card.id === 'eventChangePushSettings' || card.id === 'feedingReminderSettings' || /백업|복원|내보내기|알림|기록/.test(title) },
    { label: '앱과 도움말', matches: () => true },
  ];

  let renderedMatches = [];
  const refreshSettingsSearch = () => {
    if (view.firstElementChild !== searchTools) view.insertBefore(searchTools, view.firstElementChild);
    const query = searchInput.value.trim().toLocaleLowerCase();
    // Measure permission-based visibility without the list/detail presentation rules.
    delete view.dataset.settingsMode;
    const matches = [];
    [...view.querySelectorAll('.settings-card')].forEach((card) => {
      card.classList.remove('settings-search-hidden');
      if (card.hidden || (typeof getComputedStyle === 'function' && getComputedStyle(card).display === 'none')) return;
      const title = card.classList.contains('settings-family-space-card') ? '가족 공간'
        : card.querySelector('h1, h2, h3, h4')?.textContent.trim() || '설정';
      const matched = !query || `${title} ${card.textContent}`.toLocaleLowerCase().includes(query);
      card.classList.toggle('settings-search-hidden', !matched);
      if (matched) matches.push({ card, title });
    });
    if (currentCard && !matches.some(match => match.card === currentCard)) showList();
    view.dataset.settingsMode = currentCard ? 'detail' : 'list';
    searchStatus.hidden = !query;
    const status = query && !matches.length ? '검색 결과가 없어요 (0개). 검색어를 지워 다시 확인해 보세요.' : `${matches.length}개 설정 항목`;
    if (searchStatus.textContent !== status) searchStatus.textContent = status;
    const showReset = Boolean(query && !matches.length);
    if (resetSearch.hidden !== !showReset) resetSearch.hidden = !showReset;
    if (matches.length !== renderedMatches.length || matches.some((match, index) => match.card !== renderedMatches[index].card || match.title !== renderedMatches[index].title)) {
      searchJumps.textContent = '';
      const groupedMatches = new Set();
      jumpGroups.forEach(({ label, matches: belongsToGroup }) => {
        const groupMatches = matches.filter((match) => !groupedMatches.has(match) && belongsToGroup(match));
        if (!groupMatches.length) return;
        const group = document.createElement('div');
        group.className = 'settings-search-group';
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', label);
        const heading = document.createElement('h3');
        heading.textContent = label;
        group.appendChild(heading);
        groupMatches.forEach((match) => {
          const { card, title } = match;
          const jump = document.createElement('button');
          jump.type = 'button';
          jump.textContent = title;
          jump.dataset.icon = /구성원/.test(title) ? 'members' : /가족|공간/.test(title) && label === '가족' ? 'home'
            : /알림/.test(title) ? 'bell' : /테마|화면/.test(title) ? 'theme'
            : /백업|기록|내보내기/.test(title) ? 'data' : 'chat';
          jump.addEventListener('click', () => {
            lastJump = jump;
            currentCard = card;
            view.dataset.settingsMode = 'detail';
            card.dataset.settingsOpen = '';
            card.tabIndex = -1;
            back.scrollIntoView({ block: 'start' });
            card.focus({ preventScroll: true });
          });
          group.appendChild(jump);
          groupedMatches.add(match);
        });
        searchJumps.appendChild(group);
      });
      renderedMatches = matches;
    }
  };
  searchInput.addEventListener('input', refreshSettingsSearch);
  resetSearch.addEventListener('click', () => {
    searchInput.value = '';
    refreshSettingsSearch();
    searchInput.focus();
  });
  window.addEventListener('familycontextchange', refreshSettingsSearch);
  window.addEventListener('familybabychange', refreshSettingsSearch);
  if (typeof MutationObserver === 'function') {
    new MutationObserver((records) => {
      const outsideSearchClass = (value) => String(value || '').split(/\s+/).filter((name) => name && name !== 'settings-search-hidden').sort().join(' ');
      if (!records.length || records.some((record) => {
        const { target } = record;
        if (target === view) return true;
        if (!(target.closest?.('.settings-card') || target.matches?.('.settings-card'))) return false;
        return record.attributeName !== 'class' || outsideSearchClass(record.oldValue) !== outsideSearchClass(target.getAttribute('class'));
      })) refreshSettingsSearch();
    }).observe(view, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['hidden', 'class', 'style'] });
  }
  refreshSettingsSearch();

  const updateControls = (themeId) => {
    const selected = AVAILABLE_THEMES.find((theme) => theme.id === themeId) || AVAILABLE_THEMES[0];
    view.querySelectorAll('[data-theme-option]').forEach((button) => {
      const active = button.dataset.themeOption === selected.id;
      button.classList.toggle('active', active);
      button.setAttribute('aria-checked', String(active));
    });
    currentThemeLabel.textContent = `현재 · ${selected.name}`;
  };

  const applyTheme = (themeId, { persist = true, announce = false } = {}) => {
    const selectedId = validTheme(themeId);
    const selected = AVAILABLE_THEMES.find((theme) => theme.id === selectedId) || AVAILABLE_THEMES[0];
    const cssTheme = selected.cssTheme || selected.id;
    document.documentElement.dataset.familyTheme = cssTheme;
    document.documentElement.dataset.familyThemeChoice = selected.id;
    document.documentElement.style.colorScheme = selected.colorScheme || (cssTheme === 'night' ? 'dark' : 'light');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = selected.themeColor;
    if (persist) {
      try {
        localStorage.setItem(activeThemeStorageKey, selected.id);
        localStorage.setItem(activeThemeChoiceStorageKey, selected.id);
      } catch { /* 현재 화면에는 적용 */ }
    }
    updateControls(selected.id);
    window.dispatchEvent(new CustomEvent('familythemechange', { detail: { theme: selected.id, cssTheme } }));
    if (announce && typeof toast === 'function') toast(`${selected.name} 테마로 바꿨어요 🎨`);
  };

  const installSettingsView = () => {
    if (typeof switchView !== 'function') return false;
    if (switchView.__themeSettingsInstalled) return true;

    const previousSwitchView = switchView;
    const enhancedSwitchView = function (requestedView) {
      const settingsView = document.querySelector('#settingsView');
      const addButton = document.querySelector('#addEventButton');

      if (requestedView !== VIEW_NAME) {
        if (settingsView) settingsView.hidden = true;
        return previousSwitchView(requestedView);
      }

      previousSwitchView('calendar');
      if (typeof state !== 'undefined') state.activeView = VIEW_NAME;
      try { localStorage.setItem(ACTIVE_VIEW_STORAGE_KEY, VIEW_NAME); } catch { /* 현재 화면만 유지 */ }

      ['calendarView', 'growthView', 'englishView', 'privateView', 'featureRequestView'].forEach((id) => {
        const target = document.getElementById(id);
        if (target) target.hidden = true;
      });
      showList();
      if (settingsView) settingsView.hidden = false;
      refreshSettingsSearch();
      document.querySelectorAll('.view-tab').forEach((button) => {
        const active = button.dataset.view === VIEW_NAME;
        button.classList.toggle('active', active);
        button.setAttribute('role', 'tab');
        button.setAttribute('aria-selected', String(active));
      });
      if (addButton) addButton.hidden = true;
    };

    Object.keys(previousSwitchView).forEach((key) => {
      try { enhancedSwitchView[key] = previousSwitchView[key]; } catch { /* 읽기 전용 속성은 건너뜀 */ }
    });
    enhancedSwitchView.__themeSettingsInstalled = true;
    switchView = enhancedSwitchView;
    return true;
  };

  view.addEventListener('click', (event) => {
    const option = event.target.closest('[data-theme-option]');
    if (!option) return;
    applyTheme(option.dataset.themeOption, { announce: true });
  });

  tab.addEventListener('click', () => {
    if (typeof switchView === 'function') switchView(VIEW_NAME);
  });

  applyTheme(storedTheme(), { persist: false });
  installSettingsView();
})();
