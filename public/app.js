'use strict';

(() => {
  const $ = (id) => document.getElementById(id);
  const screens = Array.from(document.querySelectorAll('.screen'));

  const connDot = $('conn-dot');
  const connText = $('conn-text');
  const onlineCountEl = $('online-count');
  const altchaWidget = $('altcha');
  const verifyStatus = $('verify-status');
  const profileForm = $('profile-form');
  const nicknameInput = $('nickname');
  const passwordInput = $('password');
  const ageInput = $('age');
  const genderSelect = $('gender');
  const wechatInput = $('wechat');
  const startBtn = $('start-btn');
  const startBtnLabel = $('start-btn-label');
  const tabLogin = $('tab-login');
  const tabRegister = $('tab-register');
  const authFields = $('auth-fields');
  const registerFields = $('register-fields');
  const loginHint = $('login-hint');
  const registerHint = $('register-hint');
  const formError = $('form-error');
  const regionValue = $('region-value');
  const loggedPanel = $('logged-panel');
  const loggedNickname = $('logged-nickname');
  const loggedMeta = $('logged-meta');
  const loggedRegion = $('logged-region');
  const loggedStats = $('logged-stats');
  const matchBtn = $('match-btn');
  const editProfileBtn = $('edit-profile-btn');
  const logoutBtn = $('logout-btn');
  const feedbackBtn = $('feedback-btn');
  const friendsBtn = $('friends-btn');
  const leaderboardBtn = $('leaderboard-btn');

  const leaderboardModal = $('leaderboard-modal');
  const leaderboardList = $('leaderboard-list');
  const leaderboardDesc = $('leaderboard-desc');
  const leaderboardCloseBtn = $('leaderboard-close-btn');

  const artistsBtn = $('artists-btn');
  const artistsScreen = $('screen-artists');
  const artistsList = $('artists-list');
  const artistsStats = $('artists-stats');
  const artistsSearch = $('artists-search');
  const artistsCloseBtn = $('artists-close-btn');

  // 问题反馈页
  const feedbackBackBtn = $('feedback-back-btn');
  const feedbackForm = $('feedback-form');
  const feedbackCategory = $('feedback-category');
  const feedbackContent = $('feedback-content');
  const feedbackCount = $('feedback-count');
  const feedbackSubmitBtn = $('feedback-submit-btn');
  const feedbackError = $('feedback-error');
  const feedbackSummary = $('feedback-summary');
  const feedbackListEl = $('feedback-list');

  // 首页背景音乐
  const bgmPlayer = $('bgm-player');
  const bgmToggleBtn = $('bgm-toggle-btn');
  const bgmTitle = $('bgm-title');
  const bgmStatus = $('bgm-status');
  const bgmNextBtn = $('bgm-next-btn');
  const bgmPrevBtn = $('bgm-prev-btn');
  const bgmListBtn = $('bgm-list-btn');
  const bgmPopover = $('bgm-popover');
  const bgmPopoverClose = $('bgm-popover-close');
  const bgmPlaylistEl = $('bgm-playlist');
  const bgmIndexEl = $('bgm-index');
  const bgmStateBadge = $('bgm-state');
  const bgmCurrentEl = $('bgm-current');
  const bgmTotalEl = $('bgm-total');
  const bgmProgressEl = $('bgm-progress');
  const bgmVolumeEl = $('bgm-volume');
  const bgmVolumeNum = $('bgm-volume-num');
  const sfxToggleBtn = $('bgm-sfx-btn');

  // 独立个人资料页
  const profileBackBtn = $('profile-back-btn');
  const profileFriendsBtn = $('profile-friends-btn');
  const profileFriendsBtn2 = $('profile-friends-btn-2');
  const profileLoading = $('profile-loading');
  const profileError = $('profile-error');
  const profileView = $('profile-view');
  const profileAvatar = $('profile-avatar');
  const profileNickname = $('profile-nickname');
  const profileMeta = $('profile-meta');
  const profileRegion = $('profile-region');
  const profileGames = $('profile-games');
  const profileWins = $('profile-wins');
  const profileRate = $('profile-rate');
  const profileStreak = $('profile-streak');
  const profilePoints = $('profile-points');
  const profileEditToggleBtn = $('profile-edit-toggle-btn');
  const profileHistory = $('profile-history');
  const profileEditCard = $('profile-edit-card');
  const profileEditForm = $('profile-edit-form');
  const editNickname = $('edit-nickname');
  const editAge = $('edit-age');
  const editGender = $('edit-gender');
  const editWechat = $('edit-wechat');
  const editProfileError = $('edit-profile-error');
  const editSaveBtn = $('edit-save-btn');
  const editCancelBtn = $('edit-cancel-btn');

  // 好友页
  const friendsBackBtn = $('friends-back-btn');
  const friendsRefreshBtn = $('friends-refresh-btn');
  const friendsCount = $('friends-count');
  const friendOnlineCount = $('friend-online-count');
  const friendsBadge = $('friends-badge');
  const requestsBadge = $('requests-badge');
  const friendsError = $('friends-error');
  const friendsListEl = $('friends-list');
  const friendsPanelList = $('friends-panel-list');
  const friendsPanelSearch = $('friends-panel-search');
  const friendsPanelRequests = $('friends-panel-requests');
  const socialTabs = Array.from(document.querySelectorAll('.social-tab'));
  const friendSearchForm = $('friend-search-form');
  const friendSearchInput = $('friend-search-input');
  const friendSearchSubmit = $('friend-search-submit');
  const friendSearchStatus = $('friend-search-status');
  const friendSearchResults = $('friend-search-results');
  const friendRequestList = $('friend-request-list');
  const friendOutgoingList = $('friend-outgoing-list');

  // 他人资料页
  const userBackBtn = $('user-back-btn');
  const userMyProfileBtn = $('user-my-profile-btn');
  const userProfileLoading = $('user-profile-loading');
  const userProfileError = $('user-profile-error');
  const userProfileView = $('user-profile-view');
  const userAvatar = $('user-avatar');
  const userProfileName = $('user-profile-name');
  const userMeta = $('user-meta');
  const userRegion = $('user-region');
  const userFriendsSince = $('user-friends-since');
  const userGames = $('user-games');
  const userWins = $('user-wins');
  const userRate = $('user-rate');
  const userStreak = $('user-streak');
  const userPoints = $('user-points');
  const userRelationshipBtn = $('user-relationship-btn');
  const userInviteBtn = $('user-invite-btn');
  const userActionHint = $('user-action-hint');
  const userHistory = $('user-history');

  // 邀请弹窗
  const inviteModal = $('invite-modal');
  const inviteTag = $('invite-tag');
  const inviteAvatar = $('invite-avatar');
  const inviteTitle = $('invite-title');
  const inviteMeta = $('invite-meta');
  const inviteMessage = $('invite-message');
  const inviteCountdown = $('invite-countdown');
  const inviteAcceptBtn = $('invite-accept-btn');
  const inviteDeclineBtn = $('invite-decline-btn');

  const queueNickname = $('queue-nickname');
  const queueMeta = $('queue-meta');
  const queueCount = $('queue-count');
  const queueHint = $('queue-hint');
  const cancelQueueBtn = $('cancel-queue-btn');

  const youName = $('you-name');
  const oppName = $('opp-name');
  const youMeta = $('you-meta');
  const oppMeta = $('opp-meta');
  const youScore = $('you-score');
  const oppScore = $('opp-score');
  const oppAvatarBtn = $('opp-avatar-btn');
  const oppAvatar = $('opp-avatar');
  const oppFriendPopover = $('opp-friend-popover');
  const oppFriendPopoverAvatar = $('opp-friend-popover-avatar');
  const oppFriendPopoverName = $('opp-friend-popover-name');
  const oppFriendPopoverRelation = $('opp-friend-popover-relation');
  const oppFriendPopoverHint = $('opp-friend-popover-hint');
  const oppFriendActionBtn = $('opp-friend-action-btn');
  const oppFriendCloseBtn = $('opp-friend-close-btn');
  const youWechat = $('you-wechat');
  const oppWechat = $('opp-wechat');
  const youWechatLine = $('you-wechat-line');
  const oppWechatLine = $('opp-wechat-line');
  const questionProgress = $('question-progress');
  const timerText = $('timer-text');
  const timerBar = $('timer-bar');
  const equalizer = $('equalizer');
  const listenStatus = $('listen-status');
  const playBtn = $('play-btn');
  const questionKicker = $('question-kicker');
  const questionTitle = $('question-title');
  const optionsEl = $('options');
  const answerStatus = $('answer-status');
  const revealOverlay = $('reveal-overlay');
  const revealSong = $('reveal-song');
  const revealArtist = $('reveal-artist');
  const revealYou = $('reveal-you');
  const revealOpp = $('reveal-opp');
  const revealNext = $('reveal-next');

  const chatMessages = $('chat-messages');
  const chatHint = $('chat-hint');
  const chatSubmitBtn = $('chat-submit-btn');
  const showResultBtn = $('show-result-btn');
  const chatForm = $('chat-form');
  const chatInput = $('chat-input');

  const resultOverlay = $('result-overlay');
  const resultTitle = $('result-title');
  const resultSub = $('result-sub');
  const resultYouScore = $('result-you-score');
  const resultOppScore = $('result-opp-score');
  const resultYouName = $('result-you-name');
  const resultOppName = $('result-opp-name');
  const resultYouWechatLine = $('result-you-wechat-line');
  const resultWechatLine = $('result-wechat-line');
  const resultYouWechat = $('result-you-wechat');
  const resultWechat = $('result-wechat');
  const resultSummary = $('result-summary');
  const againBtn = $('again-btn');
  const resultShareBtn = $('result-share-btn');
  const resultChatBtn = $('result-chat-btn');
  const resultRoomHint = $('result-room-hint');
  const homeBtn = $('home-btn');

  const rematchBanner = $('rematch-banner');
  const rematchBannerText = $('rematch-banner-text');
  const rematchCountdown = $('rematch-countdown');
  const rematchAcceptBtn = $('rematch-accept-btn');
  const rematchDeclineBtn = $('rematch-decline-btn');
  const rematchCancelBtn = $('rematch-cancel-btn');

  const shareBtn = $('share-btn');
  const shareModal = $('share-modal');
  const shareImage = $('share-image');
  const shareLoading = $('share-loading');
  const shareHint = $('share-hint');
  const shareSaveBtn = $('share-save-btn');
  const shareCloseBtn = $('share-close-btn');

  const noticeEl = $('notice');
  const noticeTitle = $('notice-title');
  const noticeMessage = $('notice-message');
  const noticeActions = $('notice-actions');
  const toastEl = $('toast');

  const WS_OPEN = 1;
  const WS_CONNECTING = 0;
  const ONLINE_DISPLAY_OFFSET = 10;

  let verified = false;
  let devSkipCaptcha = false;
  let verificationInFlight = false;
  let formBusy = false;
  let authMode = 'login';
  let currentUser = null;
  let region = '';
  let profile = null;
  let opponentName = '';
  let opponentGender = '';
  let opponentWechat = '';
  let opponentId = null;
  let opponentIsBot = false;
  let opponentRelationship = 'unknown';
  let opponentFriendBusy = false;
  let opponentRelationshipSeq = 0;
  let inPostgame = false;
  let postgameChatAvailable = false;
  let postgameRematchAvailable = false;
  let postgameStarting = false;
  let postgameRoomClosed = false;
  let rematchInvite = null;
  let rematchTicker = null;
  let lastResult = null;
  let shareInfo = null;
  let sharePosterBlob = null;
  let sharePosterUrl = '';
  let shareRequestId = 0;
  let ws = null;
  let connectPromise = null;
  let toastTimer = null;
  let lastChatSentAt = 0;
  let chatCount = 0;
  let artistRoster = [];
  let artistsLoaded = false;
  let artistsBusy = false;
  let artistsQuery = '';
  const artistSongsCache = new Map();

  const feedbackState = {
    list: [],
    loaded: false,
    loading: false,
    busy: false,
  };

  const bgmState = {
    songs: [],
    index: 0,
    audio: null,
    audioIndex: -1,
    playSeq: 0,
    userPlaying: false,
    loading: false,
    failCount: 0,
    statusText: '',
    enabled: true,
    volume: 0.6,
    currentTime: 0,
    duration: 0,
    popoverOpen: false,
    history: [],
  };

  const sfxState = {
    enabled: true,
    ctx: null,
    master: null,
  };

  const friendsState = {
    loading: false,
    reloadQueued: false,
    loaded: false,
    friends: [],
    incoming: [],
    outgoing: [],
    counts: { friends: 0, online: 0, incoming: 0 },
    activeTab: 'list',
    pendingTab: null,
    searchQuery: '',
    searchResults: [],
    searching: false,
    actionBusy: new Set(),
  };
  const userProfileState = {
    id: null,
    data: null,
    requestSeq: 0,
    loading: false,
    actionBusy: false,
    returnTo: 'entry',
  };
  const inviteState = {
    active: null,
    sent: null,
    sending: false,
  };
  let socialRefreshTimer = null;

  let timerHandle = null;
  let audio = null;
  let audioUnlocked = false;
  let audioUnlocking = null;
  let audioUnlockToken = 0;
  let audioGeneration = 0;
  let audioInfo = null;
  let audioErrorSent = false;
  let audioReadySent = false;
  let audioStarted = false;
  let audioFinished = false;
  let audioPrepareTimer = null;
  let audioReadyFallbackTimer = null;
  let audioPlayTimer = null;
  // 10ms 的静音 WAV：只用于在第一次真实点击时解锁 iOS / 微信的同一个 Audio 元素。
  const SILENT_AUDIO_SRC = 'data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';

  const questionState = {
    index: null,
    attempt: null,
    total: 0,
    phase: 'idle',
    accepting: false,
    answered: false,
    selectedOptionId: null,
    correctOptionId: null,
    resultReceived: false,
    startPerf: 0,
    deadlinePerf: 0,
    durationMs: 0,
  };

  const GENDERS = ['男', '女', '其他', '保密'];

  /* ---------- 通用 UI ---------- */

  function showScreen(name) {
    for (const screen of screens) {
      screen.classList.toggle('hidden', screen.id !== `screen-${name}`);
    }
    document.body.dataset.screen = name;
    syncBgmForScreen(name);
  }

  function setConn(state, text) {
    connDot.className = 'conn-dot';
    if (state === 'offline') connDot.classList.add('offline');
    else if (state === 'busy') connDot.classList.add('busy');
    if (text) connText.textContent = text;
  }

  function setVerifyStatus(text, kind = '') {
    verifyStatus.textContent = text;
    verifyStatus.className = `verify-status${kind ? ` ${kind}` : ''}`;
  }

  function setOnlineCount(value) {
    const count = Number(value);
    const displayed = Number.isFinite(count) && count >= 0 ? count + ONLINE_DISPLAY_OFFSET : ONLINE_DISPLAY_OFFSET;
    onlineCountEl.textContent = `在线 ${displayed}`;
    onlineCountEl.dataset.realOnline = Number.isFinite(count) && count >= 0 ? String(count) : '0';
  }

  function setAuthMode(mode) {
    authMode = mode === 'register' ? 'register' : 'login';
    const isRegister = authMode === 'register';
    tabLogin.classList.toggle('is-active', !isRegister);
    tabRegister.classList.toggle('is-active', isRegister);
    tabLogin.setAttribute('aria-selected', String(!isRegister));
    tabRegister.setAttribute('aria-selected', String(isRegister));
    authFields.setAttribute('aria-labelledby', isRegister ? 'tab-register' : 'tab-login');
    registerFields.classList.toggle('hidden', !isRegister);
    loginHint.classList.toggle('hidden', isRegister);
    registerHint.classList.toggle('hidden', !isRegister);
    passwordInput.setAttribute('autocomplete', isRegister ? 'new-password' : 'current-password');
    startBtnLabel.textContent = isRegister ? '注册并登录' : '登录';
    formError.textContent = '';
    updateStartButton();
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2800);
  }

  function setWechatLine(lineEl, textEl, value) {
    const text = typeof value === 'string' ? value.trim() : '';
    if (lineEl) lineEl.classList.toggle('hidden', !text);
    if (textEl) textEl.textContent = text;
    if (lineEl && lineEl.tagName === 'BUTTON') {
      lineEl.disabled = !text;
      lineEl.setAttribute('aria-label', text ? `复制微信号：${text}` : '复制微信号');
    }
  }

  async function copyTextToClipboard(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // 某些浏览器拒绝 Clipboard API 时走下面的兼容方案。
    }
    let textarea = null;
    try {
      textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.opacity = '0';
      textarea.style.fontSize = '16px';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      textarea.setSelectionRange(0, textarea.value.length);
      return document.execCommand && document.execCommand('copy');
    } catch {
      return false;
    } finally {
      if (textarea) textarea.remove();
    }
  }

  function bindWechatCopy(lineEl, textEl) {
    if (!lineEl) return;
    lineEl.addEventListener('click', async () => {
      const text = String(textEl?.textContent || '').trim();
      if (!text || lineEl.classList.contains('hidden') || lineEl.disabled) return;
      const copied = await copyTextToClipboard(text);
      showToast(copied ? '微信号已复制' : '复制失败，请长按微信号手动复制');
      if (copied) playSfx('copy');
    });
  }

  function renderAuthUI() {
    const loggedIn = Boolean(currentUser);
    loggedPanel.classList.toggle('hidden', !loggedIn);
    profileForm.classList.toggle('hidden', loggedIn);
    if (loggedIn) {
      profile = currentUser;
      loggedNickname.textContent = currentUser.nickname;
      loggedMeta.textContent = `${currentUser.age} 岁 · ${currentUser.gender}${currentUser.wechat ? ' · 已填写微信号' : ' · 未填写微信号'}`;
      loggedRegion.textContent = currentUser.region || region || '未知';
      loggedStats.textContent = `已玩 ${currentUser.gamesPlayed} 局 · 胜率 ${currentUser.winRate}%`;
    } else {
      profile = null;
    }
    regionValue.textContent = currentUser?.region || region || '检测中…';
    updateStartButton();
  }

  async function refreshMe() {
    const response = await fetch('/api/me', { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) return null;
    currentUser = data.user || null;
    profile = currentUser;
    region = data.region || currentUser?.region || '';
    devSkipCaptcha = Boolean(data.devSkipCaptcha);
    setOnlineCount(data.presence?.online);
    renderAuthUI();
    return data;
  }

  function hideNotice() {
    noticeEl.classList.add('hidden');
    noticeActions.replaceChildren();
  }

  function showNotice(title, message, actions) {
    noticeTitle.textContent = title;
    noticeMessage.textContent = message;
    noticeActions.replaceChildren();
    for (const action of actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `btn btn-small ${action.primary ? 'btn-primary' : 'btn-ghost'}`;
      button.textContent = action.label;
      button.addEventListener('click', () => {
        hideNotice();
        action.onClick?.();
      });
      noticeActions.appendChild(button);
    }
    noticeEl.classList.remove('hidden');
    const first = noticeActions.querySelector('button');
    if (first) first.focus();
  }

  function goHome() {
    if (inPostgame && ws && ws.readyState === WS_OPEN) send('postgame:leave', {});
    hideOpponentFriendPopover();
    resetPostgameState();
    stopTimer();
    stopAudio();
    hideNotice();
    clearInvites();
    if (location.pathname !== '/') history.replaceState({}, '', '/');
    lastResult = null;
    questionState.phase = 'idle';
    questionState.accepting = false;
    questionState.answered = false;
    hideReveal();
    showScreen('entry');
    renderAuthUI();
    if (verified) setConn('online', '已连接 · 双人实时对战');
    else setConn('offline', '等待人机校验');
  }

  function setFormBusy(busy) {
    formBusy = busy;
    updateStartButton();
  }

  function updateStartButton() {
    const disabled = !verified || formBusy;
    startBtn.disabled = disabled;
    matchBtn.disabled = disabled || !currentUser;
    startBtn.setAttribute('aria-busy', formBusy ? 'true' : 'false');
    matchBtn.setAttribute('aria-busy', formBusy ? 'true' : 'false');
  }

  /* ---------- 人机校验 ---------- */

  async function runDevSkipVerification() {
    if (verified || verificationInFlight) return;
    verificationInFlight = true;
    setVerifyStatus('开发模式：正在跳过人机校验…');
    try {
      const response = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload: '' }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) throw new Error(data?.error || '开发模式校验失败');
      verified = true;
      verificationInFlight = false;
      setVerifyStatus('开发模式：已跳过人机校验。', 'ok');
      updateStartButton();
      if (currentUser) {
        connectSocket().catch(() => {
          if (!verified) return;
          setConn('offline', '连接失败，提交时会重试');
        });
      }
    } catch (error) {
      verificationInFlight = false;
      verified = false;
      updateStartButton();
      setVerifyStatus(error?.message || '开发模式校验失败', 'error');
    }
  }

  function resetVerification() {
    verified = false;
    verificationInFlight = false;
    updateStartButton();
    if (devSkipCaptcha) {
      void runDevSkipVerification();
      return;
    }
    setVerifyStatus('正在重新校验…');
    if (altchaWidget && typeof altchaWidget.reset === 'function') {
      altchaWidget.reset();
    }
    setTimeout(() => {
      if (!verified && altchaWidget && typeof altchaWidget.verify === 'function') {
        altchaWidget.verify();
      }
    }, 120);
  }

  async function onAltchaVerified(event) {
    const payload = event?.detail?.payload;
    if (typeof payload !== 'string' || !payload) {
      setVerifyStatus('人机校验返回异常，请重试', 'error');
      return;
    }
    if (verified || verificationInFlight) return;
    verificationInFlight = true;
    setVerifyStatus('正在确认校验结果…');
    try {
      const response = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload }),
      });
      let data = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }
      if (!response.ok || !data?.ok) {
        throw new Error(data?.error || '人机校验失败，请重试');
      }
      verified = true;
      verificationInFlight = false;
      setVerifyStatus(currentUser ? '校验通过，可以开始匹配。' : '校验通过，填好信息就能开始。', 'ok');
      updateStartButton();
      if (currentUser) {
        setConn('offline', '正在连接对局服务器…');
        connectSocket().catch(() => {
          if (!verified) return;
          setConn('offline', '连接失败，提交时会重试');
        });
      }
    } catch (error) {
      verificationInFlight = false;
      verified = false;
      updateStartButton();
      setVerifyStatus(error?.message || '人机校验失败，请重试', 'error');
      if (altchaWidget && typeof altchaWidget.reset === 'function') altchaWidget.reset();
    }
  }

  function bindAltcha() {
    if (!altchaWidget) return;
    altchaWidget.addEventListener('verified', onAltchaVerified);
    altchaWidget.addEventListener('statechange', (event) => {
      const state = event?.detail?.state;
      if (state === 'verifying') setVerifyStatus('正在完成人机校验…');
      else if (state === 'error') setVerifyStatus('人机校验失败，请点击上方重试', 'error');
      else if (state === 'expired') {
        verified = false;
        updateStartButton();
        setVerifyStatus('校验已过期，请点击上方重新校验', 'error');
      } else if (state === 'unverified') {
        if (!verified) setVerifyStatus('请完成上方人机校验');
      }
    });
    altchaWidget.addEventListener('expired', () => {
      verified = false;
      updateStartButton();
      setVerifyStatus('校验已过期，请点击上方重新校验', 'error');
    });
  }

  /* ---------- 表单 ---------- */

  function readProfile() {
    return {
      nickname: nicknameInput.value.trim(),
      password: passwordInput.value,
      age: ageInput.value.trim(),
      gender: genderSelect.value,
      wechat: wechatInput.value.trim(),
    };
  }

  function validateClientProfile(input, { requireAgeGender = true } = {}) {
    const nickname = typeof input.nickname === 'string' ? input.nickname.trim() : '';
    const nicknameLength = Array.from(nickname).length;
    if (nicknameLength < 1 || nicknameLength > 12) {
      return { ok: false, error: '昵称长度需为 1–12 个字符' };
    }
    if (/[\u0000-\u001f\u007f]/.test(nickname)) {
      return { ok: false, error: '昵称包含不支持的字符' };
    }
    if (typeof input.password !== 'string' || input.password.length < 4 || input.password.length > 64) {
      return { ok: false, error: '密码长度需为 4–64 位' };
    }
    if (/[\u0000-\u001f\u007f]/.test(input.password)) {
      return { ok: false, error: '密码包含不支持的字符' };
    }
    const ageRaw = input.age === undefined || input.age === null ? '' : String(input.age).trim();
    const ageNumber = ageRaw === '' ? null : Number(ageRaw);
    if (ageRaw !== '' && (!Number.isInteger(ageNumber) || ageNumber < 1 || ageNumber > 120)) {
      return { ok: false, error: '年龄需为 1–120 的整数' };
    }
    if (requireAgeGender && ageNumber === null) {
      return { ok: false, error: '请填写年龄' };
    }
    const gender = typeof input.gender === 'string' ? input.gender.trim() : '';
    if (requireAgeGender && !GENDERS.includes(gender)) {
      return { ok: false, error: '请选择性别' };
    }
    if (gender && !GENDERS.includes(gender)) {
      return { ok: false, error: '请选择性别' };
    }
    const wechat = typeof input.wechat === 'string' ? input.wechat.trim() : '';
    if (Array.from(wechat).length > 40) {
      return { ok: false, error: '微信号最多 40 个字符' };
    }
    if (/[\u0000-\u001f\u007f]/.test(wechat)) {
      return { ok: false, error: '微信号包含不支持的字符' };
    }
    return {
      ok: true,
      profile: { nickname, password: input.password, age: ageNumber, gender, wechat },
    };
  }

  tabLogin.addEventListener('click', () => setAuthMode('login'));
  tabRegister.addEventListener('click', () => setAuthMode('register'));
  profileForm.querySelector('.auth-tabs').addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const nextMode = authMode === 'login' ? 'register' : 'login';
    setAuthMode(nextMode);
    (nextMode === 'register' ? tabRegister : tabLogin).focus();
  });

  profileForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (formBusy) return;
    formError.textContent = '';
    if (!verified) {
      formError.textContent = '请先完成上方的人机校验';
      return;
    }
    const isRegister = authMode === 'register';
    const rawInput = isRegister
      ? readProfile()
      : { nickname: nicknameInput.value.trim(), password: passwordInput.value };
    const checked = validateClientProfile(rawInput, { requireAgeGender: isRegister });
    if (!checked.ok) {
      formError.textContent = checked.error;
      return;
    }
    const payload = {
      mode: authMode,
      nickname: checked.profile.nickname,
      password: checked.profile.password,
    };
    if (isRegister) {
      payload.age = checked.profile.age;
      payload.gender = checked.profile.gender;
      payload.wechat = checked.profile.wechat;
    }
    setFormBusy(true);
    try {
      const response = await fetch('/api/enter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) {
        throw new Error(data.error || (isRegister ? '注册失败，请稍后重试' : '登录失败，请稍后重试'));
      }
      currentUser = data.user;
      profile = currentUser;
      region = currentUser.region || region;
      passwordInput.value = '';
      renderAuthUI();
      showToast(isRegister ? '注册成功，已自动登录。' : '欢迎回来，耳机已就位。');
      playSfx('confirm');
      connectSocket().catch(() => {
        setConn('offline', '连接失败，点击开始匹配会重试');
      });
      return;
    } catch (error) {
      formError.textContent = error?.message || (isRegister ? '注册失败，请稍后重试' : '登录失败，请稍后重试');
      if (/请先完成人机校验/.test(formError.textContent)) {
        resetVerification();
      }
    } finally {
      setFormBusy(false);
    }
  });

  for (const input of [nicknameInput, passwordInput, ageInput, genderSelect, wechatInput]) {
    input.addEventListener('input', () => {
      if (formError.textContent) formError.textContent = '';
    });
  }

  /* ---------- 独立资料页 / 好友 / 玩家资料 / 邀请 ---------- */

  let myProfileRequestSeq = 0;
  let bootRouteDone = false;

  function initialOf(name) {
    const text = typeof name === 'string' ? name.trim() : '';
    return text ? Array.from(text)[0].toUpperCase() : '?';
  }

  function formatWinRate(value) {
    const rate = Number(value);
    return Number.isFinite(rate) ? `${rate}%` : '0%';
  }

  function formatDate(timestamp) {
    const ts = Number(timestamp) || 0;
    if (ts <= 0) return '—';
    const date = new Date(ts);
    if (Number.isNaN(date.getTime())) return '—';
    return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
  }

  function formatRelativeTime(timestamp) {
    const ts = Number(timestamp) || 0;
    if (ts <= 0) return '时间未知';
    const diff = Date.now() - ts;
    if (diff < 60 * 1000) return '刚刚';
    if (diff < 60 * 60 * 1000) return `${Math.floor(diff / (60 * 1000))} 分钟前`;
    if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / (60 * 60 * 1000))} 小时前`;
    if (diff < 30 * 24 * 60 * 60 * 1000) return `${Math.floor(diff / (24 * 60 * 60 * 1000))} 天前`;
    return formatDate(ts);
  }

  function createEmptyState(text) {
    const empty = document.createElement('p');
    empty.className = 'social-empty';
    empty.textContent = text;
    return empty;
  }

  function createButton(label, className, onClick, { disabled = false } = {}) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.disabled = Boolean(disabled);
    if (onClick) button.addEventListener('click', onClick);
    return button;
  }

  function createPresencePill(presence) {
    const info = presence && typeof presence === 'object' ? presence : {};
    const pill = document.createElement('span');
    if (!info.online) {
      pill.className = 'presence-pill';
      pill.textContent = '离线';
    } else if (info.busy) {
      pill.className = 'presence-pill busy';
      pill.textContent = '对局中';
    } else {
      pill.className = 'presence-pill online';
      pill.textContent = '在线';
    }
    return pill;
  }

  function ensureSocialSocket() {
    if (currentUser && verified) {
      connectSocket().catch(() => {
        if (verified) setConn('offline', '连接失败，稍后会重试');
      });
    }
  }

  async function apiRequest(url, { method = 'GET', body } = {}) {
    const options = { method, cache: 'no-store', headers: { Accept: 'application/json' } };
    if (body !== undefined) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    let response;
    try {
      response = await fetch(url, options);
    } catch {
      throw new Error('网络异常，请检查连接后重试');
    }
    const data = await response.json().catch(() => null);
    if (response.status === 401) handleApiUnauthorized();
    if (!response.ok || !data?.ok) {
      const error = new Error(data?.error || '请求失败，请稍后重试');
      error.status = response.status;
      error.code = data?.code;
      throw error;
    }
    return data;
  }

  function handleApiUnauthorized() {
    if (!currentUser) return;
    currentUser = null;
    profile = null;
    resetSocialState();
    renderAuthUI();
    if (location.pathname !== '/') history.replaceState({}, '', '/');
    const screen = document.body.dataset.screen;
    if (screen !== 'game' && screen !== 'queue') showScreen('entry');
    showToast('登录状态已失效，请重新登录');
  }

  function resetSocialState() {
    friendsState.loading = false;
    friendsState.reloadQueued = false;
    friendsState.loaded = false;
    friendsState.friends = [];
    friendsState.incoming = [];
    friendsState.outgoing = [];
    friendsState.counts = { friends: 0, online: 0, incoming: 0 };
    friendsState.activeTab = 'list';
    friendsState.pendingTab = null;
    friendsState.searchQuery = '';
    friendsState.searchResults = [];
    friendsState.searching = false;
    friendsState.searchSeq = 0;
    friendsState.actionBusy.clear();

    userProfileState.id = null;
    userProfileState.data = null;
    userProfileState.requestSeq += 1;
    userProfileState.loading = false;
    userProfileState.actionBusy = false;
    userProfileState.returnTo = '/friends';
    myProfileRequestSeq += 1;
    clearTimeout(socialRefreshTimer);
    socialRefreshTimer = null;

    friendSearchInput.value = '';
    friendSearchResults.replaceChildren();
    friendSearchStatus.textContent = '输入昵称，找到你的听歌搭子。';
    friendSearchSubmit.disabled = false;
    friendRequestList.replaceChildren();
    friendOutgoingList.replaceChildren();
    friendsListEl.replaceChildren();
    friendsError.classList.add('hidden');
    friendsError.textContent = '';
    friendsCount.textContent = '0';
    friendOnlineCount.textContent = '0';
    friendsBadge.textContent = '0';
    requestsBadge.textContent = '0';
    closeProfileEditor();
    clearInvites();
  }

  /* ---------- 个人资料页 ---------- */

  function closeProfileEditor() {
    profileEditCard.classList.add('hidden');
    editProfileError.textContent = '';
    profileEditToggleBtn.disabled = false;
    profileEditToggleBtn.textContent = '编辑资料';
  }

  function openProfileEditor() {
    if (!currentUser) return;
    editNickname.value = currentUser.nickname || '';
    editAge.value = currentUser.age ?? '';
    editGender.value = currentUser.gender || '';
    editWechat.value = currentUser.wechat || '';
    editProfileError.textContent = '';
    profileEditCard.classList.remove('hidden');
    profileEditToggleBtn.disabled = false;
    profileEditToggleBtn.textContent = '收起编辑';
  }

  function renderMyProfile(data) {
    const user = data.user || currentUser;
    if (!user) return;
    if (currentUser) currentUser = { ...currentUser, ...user };
    profile = currentUser;
    renderAuthUI();
    profileAvatar.textContent = initialOf(user.nickname);
    profileNickname.textContent = user.nickname || '—';
    profileMeta.textContent = `${user.age ?? '—'} 岁 · ${user.gender || '—'}`;
    profileRegion.textContent = `IP 属地：${user.region || '未知'}`;
    const stats = data.stats && typeof data.stats === 'object' ? data.stats : {};
    profileGames.textContent = String(Number(stats.gamesPlayed) || 0);
    profileWins.textContent = String(Number(stats.wins) || 0);
    profileRate.textContent = formatWinRate(stats.winRate);
    profileStreak.textContent = String(Number(stats.bestStreak) || 0);
    profilePoints.textContent = String(Number(stats.totalPoints) || 0);
    renderMatchHistory(profileHistory, data.recentMatches, '还没有完成的对局，先去打一局吧。');
    profileLoading.classList.add('hidden');
    profileError.classList.add('hidden');
    profileView.classList.remove('hidden');
  }

  async function openMyProfilePage() {
    showScreen('profile');
    closeProfileEditor();
    profileLoading.classList.remove('hidden');
    profileError.classList.add('hidden');
    profileError.textContent = '';
    profileView.classList.add('hidden');
    const seq = ++myProfileRequestSeq;
    ensureSocialSocket();
    try {
      const data = await apiRequest('/api/profile');
      if (seq !== myProfileRequestSeq) return;
      renderMyProfile(data);
    } catch (error) {
      if (seq !== myProfileRequestSeq) return;
      profileLoading.classList.add('hidden');
      profileError.textContent = error.message || '读取资料失败，请稍后重试';
      profileError.classList.remove('hidden');
    }
  }

  profileEditToggleBtn.addEventListener('click', () => {
    if (profileEditCard.classList.contains('hidden')) openProfileEditor();
    else closeProfileEditor();
  });
  editCancelBtn.addEventListener('click', closeProfileEditor);

  profileEditForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!currentUser) return;
    editProfileError.textContent = '';
    const checked = validateClientProfile({
      nickname: editNickname.value.trim(),
      password: '1234',
      age: editAge.value.trim(),
      gender: editGender.value,
      wechat: editWechat.value.trim(),
    });
    if (!checked.ok) {
      editProfileError.textContent = checked.error;
      return;
    }
    const { password: _password, ...patch } = checked.profile;
    editSaveBtn.disabled = true;
    try {
      const data = await apiRequest('/api/profile', { method: 'PATCH', body: patch });
      currentUser = { ...currentUser, ...data.user };
      profile = currentUser;
      region = currentUser.region || region;
      renderAuthUI();
      closeProfileEditor();
      showToast('资料已更新');
      await openMyProfilePage();
    } catch (error) {
      editProfileError.textContent = error.message || '保存失败，请稍后重试';
    } finally {
      editSaveBtn.disabled = false;
    }
  });

  for (const input of [editNickname, editAge, editGender, editWechat]) {
    input.addEventListener('input', () => {
      if (editProfileError.textContent) editProfileError.textContent = '';
    });
  }

  profileBackBtn.addEventListener('click', () => navigate('/', { replace: true }));
  profileFriendsBtn.addEventListener('click', () => navigate('/friends'));
  profileFriendsBtn2.addEventListener('click', () => navigate('/friends'));

  /* ---------- 战绩列表 ---------- */

  function renderMatchHistory(container, matches, emptyText) {
    container.replaceChildren();
    const list = Array.isArray(matches) ? matches : [];
    if (!list.length) {
      container.appendChild(createEmptyState(emptyText || '还没有战绩。'));
      return;
    }
    for (const match of list) {
      const row = document.createElement('div');
      row.className = 'match-row';
      const result = document.createElement('span');
      const resultKey = match.result === 'win' ? 'win' : match.result === 'loss' ? 'loss' : 'draw';
      result.className = `match-result ${resultKey}`;
      result.textContent = resultKey === 'win' ? '胜' : resultKey === 'loss' ? '负' : '平';

      const opponent = document.createElement('div');
      opponent.className = 'match-opponent';
      const opponentNameEl = document.createElement('strong');
      opponentNameEl.textContent = match.opponentName || '对手';
      const meta = document.createElement('small');
      meta.textContent = `${formatRelativeTime(match.createdAt)}${match.forfeit ? ' · 对手离场' : ''}`;
      opponent.append(opponentNameEl, meta);

      const score = document.createElement('span');
      score.className = 'match-score';
      score.textContent = `${Number(match.yourScore) || 0} : ${Number(match.opponentScore) || 0}`;
      row.append(result, opponent, score);
      if (match.opponentId) {
        const view = createButton('查看', 'match-view', () => openUserProfile(match.opponentId));
        view.setAttribute('aria-label', `查看 ${match.opponentName || '对手'} 的资料`);
        row.appendChild(view);
      }
      container.appendChild(row);
    }
  }

  /* ---------- 好友页 ---------- */

  function setFriendsTab(tab) {
    const next = ['list', 'search', 'requests'].includes(tab) ? tab : 'list';
    friendsState.activeTab = next;
    for (const button of socialTabs) {
      const active = button.dataset.friendsTab === next;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    }
    friendsPanelList.classList.toggle('hidden', next !== 'list');
    friendsPanelSearch.classList.toggle('hidden', next !== 'search');
    friendsPanelRequests.classList.toggle('hidden', next !== 'requests');
  }

  function renderFriendsPage() {
    const friends = friendsState.friends || [];
    const incoming = friendsState.incoming || [];
    const outgoing = friendsState.outgoing || [];
    friendsCount.textContent = String(friends.length);
    friendOnlineCount.textContent = String(friends.filter((friend) => friend.presence?.online).length);
    friendsBadge.textContent = String(friends.length);
    requestsBadge.textContent = String(incoming.length);

    friendsListEl.replaceChildren();
    if (!friends.length) {
      friendsListEl.appendChild(createEmptyState('还没有好友。切到「找好友」搜索昵称，添加第一位听歌搭子。'));
    } else {
      for (const friend of friends) friendsListEl.appendChild(makeFriendCard(friend));
    }
    renderFriendRequests();
  }

  function createPersonCard(user, metaText) {
    const player = user && typeof user === 'object' ? user : {};
    const card = document.createElement('article');
    card.className = 'friend-card';
    const avatar = document.createElement('span');
    avatar.className = 'avatar friend-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = initialOf(player.nickname);
    const main = document.createElement('div');
    main.className = 'friend-main';
    const nameRow = document.createElement('div');
    nameRow.className = 'friend-name-row';
    const name = document.createElement('strong');
    name.textContent = player.nickname || '未知玩家';
    nameRow.appendChild(name);
    if (player.presence) nameRow.appendChild(createPresencePill(player.presence));
    main.appendChild(nameRow);
    const meta = document.createElement('div');
    meta.className = 'friend-meta';
    meta.textContent = metaText || '';
    main.appendChild(meta);
    const actions = document.createElement('div');
    actions.className = 'friend-actions';
    main.appendChild(actions);
    card.append(avatar, main);
    return { card, actions };
  }

  function makeFriendCard(friend) {
    const meta = `已玩 ${Number(friend.gamesPlayed) || 0} 局 · 胜率 ${formatWinRate(friend.winRate)}${friend.region ? ` · ${friend.region}` : ''}`;
    const { card, actions } = createPersonCard(friend, meta);
    actions.append(
      createButton('查看战绩', 'btn btn-small btn-ghost', () => openUserProfile(friend.id)),
      createInviteButton(friend)
    );
    return card;
  }

  function renderFriendRequests() {
    const incoming = friendsState.incoming || [];
    const outgoing = friendsState.outgoing || [];
    friendRequestList.replaceChildren();
    friendOutgoingList.replaceChildren();
    incoming.forEach((request) => {
      const user = request.user || {};
      const { card, actions } = createPersonCard(
        user,
        `申请于 ${formatRelativeTime(request.createdAt)} · ${Number(user.gamesPlayed) || 0} 局 · 胜率 ${formatWinRate(user.winRate)}`
      );
      const key = `request:${request.id}`;
      const busy = friendsState.actionBusy.has(key);
      actions.append(
        createButton(busy ? '处理中…' : '同意', 'btn btn-small btn-primary', () => respondFriendRequest(request.id, true), { disabled: busy }),
        createButton('拒绝', 'btn btn-small btn-ghost', () => respondFriendRequest(request.id, false), { disabled: busy }),
        createButton('查看', 'btn btn-small btn-ghost', () => openUserProfile(user.id))
      );
      friendRequestList.appendChild(card);
    });
    if (!incoming.length) friendRequestList.appendChild(createEmptyState('暂时没有收到新的好友申请。'));

    outgoing.forEach((request) => {
      const user = request.user || {};
      const { card, actions } = createPersonCard(
        user,
        `申请于 ${formatRelativeTime(request.createdAt)} · 等待对方回应`
      );
      actions.appendChild(createButton('查看战绩', 'btn btn-small btn-ghost', () => openUserProfile(user.id)));
      friendOutgoingList.appendChild(card);
    });
    if (!outgoing.length) friendOutgoingList.appendChild(createEmptyState('还没有等待回应的申请。'));
  }

  function renderSearchResults() {
    const results = friendsState.searchResults || [];
    friendSearchResults.replaceChildren();
    for (const result of results) {
      const { card, actions } = createPersonCard(
        result,
        `已玩 ${Number(result.gamesPlayed) || 0} 局 · 胜率 ${formatWinRate(result.winRate)}`
      );
      const key = `user:${result.id}`;
      const busy = friendsState.actionBusy.has(key);
      if (result.relationship === 'self') {
        actions.appendChild(createButton('我的资料', 'btn btn-small btn-ghost', () => navigate('/profile')));
      } else {
        actions.appendChild(createButton('查看战绩', 'btn btn-small btn-ghost', () => openUserProfile(result.id)));
        if (result.relationship === 'friend') {
          actions.appendChild(createInviteButton(result));
        } else if (result.relationship === 'outgoing') {
          actions.appendChild(createButton('申请已发送', 'btn btn-small btn-ghost', null, { disabled: true }));
        } else if (result.relationship === 'incoming') {
          actions.appendChild(createButton('处理申请', 'btn btn-small btn-primary', () => {
            friendsState.pendingTab = 'requests';
            navigate('/friends');
          }));
        } else {
          actions.appendChild(createButton(busy ? '发送中…' : '添加好友', 'btn btn-small btn-primary', () => sendFriendRequest(result), { disabled: busy }));
        }
      }
      friendSearchResults.appendChild(card);
    }
  }

  async function loadFriends() {
    if (!currentUser || friendsState.loading) {
      if (friendsState.loading) friendsState.reloadQueued = true;
      return;
    }
    friendsState.loading = true;
    friendsError.classList.add('hidden');
    friendsError.textContent = '';
    try {
      const data = await apiRequest('/api/friends');
      if (!currentUser) return;
      friendsState.friends = Array.isArray(data.friends) ? data.friends : [];
      friendsState.incoming = Array.isArray(data.incoming) ? data.incoming : [];
      friendsState.outgoing = Array.isArray(data.outgoing) ? data.outgoing : [];
      friendsState.counts = data.counts && typeof data.counts === 'object' ? data.counts : friendsState.counts;
      friendsState.loaded = true;
      renderFriendsPage();
      renderSearchResults();
    } catch (error) {
      if (error?.status === 401) return;
      friendsError.textContent = error?.message || '读取好友列表失败，请稍后重试';
      friendsError.classList.remove('hidden');
    } finally {
      friendsState.loading = false;
      if (friendsState.reloadQueued) {
        friendsState.reloadQueued = false;
        scheduleSocialRefresh(0);
      }
    }
  }

  async function openFriendsPage(requestedTab) {
    if (!currentUser) return;
    showScreen('friends');
    const tab = requestedTab || friendsState.pendingTab || friendsState.activeTab || 'list';
    friendsState.pendingTab = null;
    setFriendsTab(tab);
    if (!friendsState.loaded) {
      friendsListEl.replaceChildren(createEmptyState('正在读取好友列表…'));
    }
    ensureSocialSocket();
    await loadFriends();
  }

  async function runUserSearch(query) {
    const q = String(query || '').trim();
    friendsState.searchQuery = q;
    if (!q) {
      friendsState.searchSeq = (friendsState.searchSeq || 0) + 1;
      friendsState.searching = false;
      friendsState.searchResults = [];
      friendSearchSubmit.disabled = false;
      friendSearchStatus.textContent = '输入昵称，找到你的听歌搭子。';
      renderSearchResults();
      return;
    }
    const seq = (friendsState.searchSeq = (friendsState.searchSeq || 0) + 1);
    friendsState.searching = true;
    friendsState.searchResults = [];
    friendSearchSubmit.disabled = true;
    friendSearchStatus.textContent = '正在搜索…';
    renderSearchResults();
    try {
      const data = await apiRequest(`/api/users/search?q=${encodeURIComponent(q)}`);
      if (seq !== friendsState.searchSeq) return;
      friendsState.searchResults = Array.isArray(data.results) ? data.results : [];
      friendSearchStatus.textContent = friendsState.searchResults.length
        ? `找到 ${friendsState.searchResults.length} 位玩家`
        : `没有找到昵称包含「${q}」的玩家`;
    } catch (error) {
      if (seq !== friendsState.searchSeq) return;
      if (error?.status === 401) return;
      friendsState.searchResults = [];
      friendSearchStatus.textContent = error?.message || '搜索失败，请稍后重试';
    } finally {
      if (seq === friendsState.searchSeq) {
        friendsState.searching = false;
        friendSearchSubmit.disabled = false;
        renderSearchResults();
      }
    }
  }

  friendSearchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    void runUserSearch(friendSearchInput.value);
  });

  for (const button of socialTabs) {
    button.addEventListener('click', () => {
      friendsState.pendingTab = null;
      setFriendsTab(button.dataset.friendsTab);
    });
  }

  async function sendFriendRequest(target) {
    if (!currentUser || !target?.id) return;
    const key = `user:${target.id}`;
    if (friendsState.actionBusy.has(key)) return;
    friendsState.actionBusy.add(key);
    renderFriendsPage();
    renderSearchResults();
    updateUserRelationshipUI();
    try {
      const data = await apiRequest('/api/friends/requests', { method: 'POST', body: { userId: target.id } });
      showToast(data.autoAccepted ? '你们已成为好友' : '好友申请已发送，等待对方回应');
      const relationship = data.autoAccepted ? 'friend' : 'outgoing';
      for (const item of friendsState.searchResults) {
        if (Number(item.id) === Number(target.id)) item.relationship = relationship;
      }
      if (userProfileState.data && Number(userProfileState.data.user?.id) === Number(target.id)) {
        userProfileState.data.relationship = relationship;
        if (data.autoAccepted) userProfileState.data.friendsSince = Date.now();
        if (data.user) userProfileState.data.user = { ...userProfileState.data.user, ...data.user };
      }
      scheduleSocialRefresh(0);
    } catch (error) {
      showToast(error?.message || '发送好友申请失败');
    } finally {
      friendsState.actionBusy.delete(key);
      renderFriendsPage();
      renderSearchResults();
      updateUserRelationshipUI();
    }
  }

  async function respondFriendRequest(requestId, accept) {
    if (!currentUser) return;
    const key = `request:${requestId}`;
    if (friendsState.actionBusy.has(key)) return;
    friendsState.actionBusy.add(key);
    renderFriendRequests();
    try {
      const data = await apiRequest(`/api/friends/requests/${requestId}/${accept ? 'accept' : 'decline'}`, { method: 'POST' });
      showToast(accept ? '已同意好友申请' : '已拒绝好友申请');
      friendsState.incoming = friendsState.incoming.filter((request) => Number(request.id) !== Number(requestId));
      if (accept && data.user) {
        for (const item of friendsState.searchResults) {
          if (Number(item.id) === Number(data.user.id)) item.relationship = 'friend';
        }
        if (userProfileState.data && Number(userProfileState.data.user?.id) === Number(data.user.id)) {
          userProfileState.data.relationship = 'friend';
          userProfileState.data.friendsSince = Date.now();
        }
      }
      renderFriendsPage();
      renderSearchResults();
      updateUserRelationshipUI();
      scheduleSocialRefresh(0);
    } catch (error) {
      showToast(error?.message || '操作失败，请稍后重试');
    } finally {
      friendsState.actionBusy.delete(key);
      renderFriendsPage();
      updateUserRelationshipUI();
    }
  }

  friendsRefreshBtn.addEventListener('click', () => { void loadFriends(); });
  friendsBackBtn.addEventListener('click', () => navigate('/', { replace: true }));

  /* ---------- 他人资料页 ---------- */

  async function loadUserProfile(id, { quiet = false } = {}) {
    if (!currentUser || !id) return;
    if (!quiet) {
      showScreen('user');
      userProfileLoading.classList.remove('hidden');
      userProfileError.classList.add('hidden');
      userProfileError.textContent = '';
      userProfileView.classList.add('hidden');
    }
    const seq = ++userProfileState.requestSeq;
    userProfileState.id = Number(id);
    userProfileState.loading = !quiet;
    ensureSocialSocket();
    try {
      const data = await apiRequest(`/api/users/${encodeURIComponent(id)}`);
      if (seq !== userProfileState.requestSeq) return;
      userProfileState.data = data;
      renderUserProfile(data);
    } catch (error) {
      if (seq !== userProfileState.requestSeq) return;
      if (error?.status === 401) return;
      if (quiet) return;
      userProfileLoading.classList.add('hidden');
      userProfileError.textContent = error?.message || '读取玩家资料失败，请稍后重试';
      userProfileError.classList.remove('hidden');
    } finally {
      if (seq === userProfileState.requestSeq) userProfileState.loading = false;
    }
  }

  function renderUserProfile(data) {
    const user = data.user || {};
    userProfileState.data = data;
    userAvatar.textContent = initialOf(user.nickname);
    userProfileName.textContent = user.nickname || '未知玩家';
    userMeta.textContent = `${user.age ?? '—'} 岁 · ${user.gender || '—'}`;
    userRegion.textContent = `IP 属地：${user.region || '未知'}`;
    userFriendsSince.textContent = data.relationship === 'friend' && data.friendsSince
      ? `好友自 ${formatDate(data.friendsSince)}`
      : '—';
    const stats = data.stats && typeof data.stats === 'object' ? data.stats : {};
    userGames.textContent = String(Number(stats.gamesPlayed) || 0);
    userWins.textContent = String(Number(stats.wins) || 0);
    userRate.textContent = formatWinRate(stats.winRate);
    userStreak.textContent = String(Number(stats.bestStreak) || 0);
    userPoints.textContent = String(Number(stats.totalPoints) || 0);
    renderMatchHistory(userHistory, data.recentMatches, '这位玩家还没有完成的对局。');
    userProfileLoading.classList.add('hidden');
    userProfileError.classList.add('hidden');
    userProfileView.classList.remove('hidden');
    updateUserRelationshipUI();
  }

  function updateUserRelationshipUI() {
    const data = userProfileState.data;
    if (!data || !data.user) return;
    const target = data.user;
    const relationship = data.relationship || 'none';
    if (relationship === 'friend') {
      userRelationshipBtn.classList.add('hidden');
      userInviteBtn.classList.remove('hidden');
      updateInviteButton(userInviteBtn, target);
      const presence = target.presence && typeof target.presence === 'object' ? target.presence : {};
      if (!presence.online) userActionHint.textContent = '对方离线，上线后才能发送邀请。';
      else if (presence.busy) userActionHint.textContent = '对方正在对局中，结束后且在线时才能邀请。';
      else if (inviteState.sending) userActionHint.textContent = '正在发送邀请…';
      else if (inviteState.sent && Number(inviteState.sent.to?.id) === Number(target.id)) userActionHint.textContent = '邀请已发送，等待对方回应。';
      else if (inviteState.sent || inviteState.active) userActionHint.textContent = '请先处理当前邀请。';
      else userActionHint.textContent = '对方在线且空闲，可以发送邀请。';
      return;
    }
    userInviteBtn.classList.add('hidden');
    userRelationshipBtn.classList.remove('hidden');
    const busy = userProfileState.actionBusy || friendsState.actionBusy.has(`user:${target.id}`);
    if (relationship === 'outgoing') {
      userRelationshipBtn.textContent = '申请已发送';
      userRelationshipBtn.className = 'btn btn-ghost';
      userRelationshipBtn.disabled = true;
      userActionHint.textContent = '好友申请已发送，等待对方回应。';
    } else if (relationship === 'incoming') {
      userRelationshipBtn.textContent = '处理好友申请';
      userRelationshipBtn.className = 'btn btn-primary';
      userRelationshipBtn.disabled = false;
      userActionHint.textContent = '对方想添加你为好友，去「申请」中同意或拒绝。';
    } else if (relationship === 'self') {
      userRelationshipBtn.classList.add('hidden');
      userInviteBtn.classList.add('hidden');
      userActionHint.textContent = '这是你自己的资料。';
    } else {
      userRelationshipBtn.textContent = busy ? '发送中…' : '添加好友';
      userRelationshipBtn.className = 'btn btn-primary';
      userRelationshipBtn.disabled = busy;
      userActionHint.textContent = '添加好友后，对方在线且空闲时才能邀请对战。';
    }
  }

  async function handleUserRelationshipClick() {
    const data = userProfileState.data;
    if (!data || !data.user || userProfileState.actionBusy) return;
    if (data.relationship === 'none') {
      userProfileState.actionBusy = true;
      updateUserRelationshipUI();
      try {
        const result = await apiRequest('/api/friends/requests', { method: 'POST', body: { userId: data.user.id } });
        showToast(result.autoAccepted ? '你们已成为好友' : '好友申请已发送，等待对方回应');
        data.relationship = result.autoAccepted ? 'friend' : 'outgoing';
        if (result.autoAccepted) data.friendsSince = Date.now();
        if (result.user) data.user = { ...data.user, ...result.user };
        scheduleSocialRefresh(0);
      } catch (error) {
        showToast(error?.message || '发送好友申请失败');
      } finally {
        userProfileState.actionBusy = false;
        updateUserRelationshipUI();
      }
    } else if (data.relationship === 'incoming') {
      friendsState.pendingTab = 'requests';
      navigate('/friends');
    }
  }

  userRelationshipBtn.addEventListener('click', () => { void handleUserRelationshipClick(); });
  userInviteBtn.addEventListener('click', () => { void sendInvite(userProfileState.data?.user); });
  userBackBtn.addEventListener('click', () => navigate(userProfileState.returnTo || '/friends', { replace: true }));
  userMyProfileBtn.addEventListener('click', () => navigate('/profile'));

  function openUserProfile(id) {
    if (!currentUser || !id) return;
    const screen = document.body.dataset.screen;
    userProfileState.returnTo = screen === 'friends' || screen === 'profile' ? location.pathname : '/friends';
    navigate(`/user/${Number(id)}`);
  }

  /* ---------- 对战邀请 ---------- */

  function inviteSecondsLeft(expiresAt) {
    return Math.max(0, Math.ceil(((Number(expiresAt) || 0) - Date.now()) / 1000));
  }

  function clearInviteSendTimer() {
    if (inviteState.sendTimer) {
      clearTimeout(inviteState.sendTimer);
      inviteState.sendTimer = null;
    }
  }

  function stopInviteTicker() {
    if (inviteState.ticker) {
      clearInterval(inviteState.ticker);
      inviteState.ticker = null;
    }
  }

  function updateInviteButton(button, user) {
    if (!button) return;
    if (user) button._inviteUser = user;
    const target = user || button._inviteUser;
    if (!target) {
      button.disabled = true;
      return;
    }
    const presence = target.presence && typeof target.presence === 'object' ? target.presence : {};
    const sentToThis = inviteState.sent && Number(inviteState.sent.to?.id) === Number(target.id);
    const otherBusy = Boolean(inviteState.sending || inviteState.sent || inviteState.active);
    if (sentToThis) {
      const remaining = inviteSecondsLeft(inviteState.sent.expiresAt);
      button.textContent = remaining > 0 ? `等待回应 ${remaining}s` : '邀请已过期';
      button.disabled = true;
      button.title = '等待对方回应邀请';
    } else if (!presence.online) {
      button.textContent = '对方离线';
      button.disabled = true;
      button.title = '对方不在线，上线后才能邀请';
    } else if (presence.busy) {
      button.textContent = '对局中';
      button.disabled = true;
      button.title = '对方正在对局中，结束后才能邀请';
    } else if (inviteState.sending) {
      button.textContent = '发送中…';
      button.disabled = true;
    } else if (otherBusy) {
      button.textContent = '邀请中';
      button.disabled = true;
      button.title = '请先处理当前邀请';
    } else {
      button.textContent = '邀请对战';
      button.disabled = false;
      button.title = `邀请 ${target.nickname || '好友'} 来一局`;
    }
  }

  function createInviteButton(user) {
    const button = createButton('邀请对战', 'btn btn-small btn-primary js-invite-btn', () => { void sendInvite(user); });
    button.dataset.userId = String(user.id);
    updateInviteButton(button, user);
    return button;
  }

  function ensureInviteTicker() {
    const active = Boolean(inviteState.sent || inviteState.active);
    if (active && !inviteState.ticker) inviteState.ticker = setInterval(refreshInviteUi, 500);
    if (!active && inviteState.ticker) {
      clearInterval(inviteState.ticker);
      inviteState.ticker = null;
    }
    refreshInviteUi();
  }

  function refreshInviteUi() {
    if (inviteState.active) {
      const remaining = inviteSecondsLeft(inviteState.active.expiresAt);
      inviteCountdown.textContent = remaining > 0 ? `邀请将在 ${remaining} 秒后失效` : '邀请已失效';
    } else if (!inviteModal.classList.contains('hidden')) {
      inviteModal.classList.add('hidden');
    }
    for (const button of document.querySelectorAll('.js-invite-btn')) {
      updateInviteButton(button, button._inviteUser);
    }
    if (userProfileState.data) updateUserRelationshipUI();
  }

  function clearInvites() {
    clearInviteSendTimer();
    inviteState.sending = false;
    inviteState.sent = null;
    inviteState.active = null;
    inviteModal.classList.add('hidden');
    inviteAcceptBtn.disabled = false;
    inviteDeclineBtn.disabled = false;
    inviteAcceptBtn.textContent = '接受并开战';
    stopInviteTicker();
    refreshInviteUi();
  }

  function showInviteModal(invite) {
    const from = invite.from || {};
    inviteTag.textContent = 'INCOMING';
    inviteAvatar.textContent = initialOf(from.nickname);
    inviteTitle.textContent = from.nickname || '好友';
    inviteMeta.textContent = `${from.age ?? '—'} 岁 · ${from.gender || '—'} · ${from.region || '未知'}`;
    inviteMessage.textContent = '想邀请你来一局听歌抢答。10 题，每题 10 秒。';
    inviteAcceptBtn.disabled = false;
    inviteDeclineBtn.disabled = false;
    inviteAcceptBtn.textContent = '接受并开战';
    inviteModal.classList.remove('hidden');
  }

  async function sendInvite(user) {
    if (!currentUser || !user?.id) return;
    if (!verified) {
      showToast('请先完成人机校验');
      return;
    }
    if (inviteState.sending || inviteState.sent || inviteState.active) {
      showToast('请先等待或处理当前的对战邀请');
      return;
    }
    inviteState.sending = true;
    clearInviteSendTimer();
    refreshInviteUi();
    try {
      await unlockAudio();
      await connectSocket();
      if (!send('invite:send', { userId: Number(user.id) })) {
        throw new Error('连接已断开，请稍后重试');
      }
      inviteState.sendTimer = setTimeout(() => {
        if (inviteState.sending) {
          inviteState.sending = false;
          showToast('邀请发送超时，请重试');
          refreshInviteUi();
        }
      }, 4000);
    } catch (error) {
      inviteState.sending = false;
      clearInviteSendTimer();
      showToast(error?.message || '发送邀请失败，请稍后重试');
      refreshInviteUi();
    }
  }

  async function acceptInvite() {
    const active = inviteState.active;
    if (!active || inviteAcceptBtn.disabled) return;
    inviteAcceptBtn.disabled = true;
    inviteDeclineBtn.disabled = true;
    inviteAcceptBtn.textContent = '正在进入…';
    try {
      await unlockAudio();
    } catch {
      // 解锁失败时仍尝试接受，真正播放前会提示用户手动点击。
    }
    if (!send('invite:accept', { inviteId: active.inviteId })) {
      inviteAcceptBtn.disabled = false;
      inviteDeclineBtn.disabled = false;
      inviteAcceptBtn.textContent = '接受并开战';
      showToast('连接已断开，无法接受邀请');
    }
  }

  function declineInvite() {
    const active = inviteState.active;
    if (!active) return;
    if (!send('invite:decline', { inviteId: active.inviteId })) {
      showToast('连接已断开，无法拒绝邀请');
      return;
    }
    inviteState.active = null;
    inviteModal.classList.add('hidden');
    ensureInviteTicker();
  }

  function handleInviteSent(payload) {
    clearInviteSendTimer();
    inviteState.sending = false;
    inviteState.sent = {
      inviteId: payload.inviteId,
      to: payload.to || null,
      expiresAt: payload.expiresAt,
    };
    ensureInviteTicker();
  }

  function handleInviteReceived(payload) {
    if (!currentUser) return;
    const screen = document.body.dataset.screen;
    if (screen === 'game' || screen === 'queue') {
      send('invite:decline', { inviteId: payload.inviteId });
      return;
    }
    if (inviteState.active) {
      send('invite:decline', { inviteId: payload.inviteId });
      return;
    }
    inviteState.active = {
      inviteId: payload.inviteId,
      from: payload.from || null,
      expiresAt: payload.expiresAt,
    };
    showInviteModal(inviteState.active);
    ensureInviteTicker();
  }

  function handleInviteClosed(payload) {
    const inviteId = payload.inviteId;
    const reason = payload.reason || '';
    const wasOutgoing = Boolean(inviteState.sent && inviteState.sent.inviteId === inviteId);
    const wasIncoming = Boolean(inviteState.active && inviteState.active.inviteId === inviteId);
    if (wasOutgoing) {
      inviteState.sent = null;
      if (reason === 'declined') showToast('对方拒绝了你的对战邀请');
      else if (reason === 'expired') showToast('邀请已过期');
      else if (reason === 'unavailable') showToast('对方暂时无法接受邀请');
    }
    if (wasIncoming) {
      inviteState.active = null;
      inviteModal.classList.add('hidden');
      if (reason === 'cancelled') showToast('对方撤回了邀请');
      else if (reason === 'expired') showToast('邀请已过期');
      else if (reason === 'unavailable') showToast('邀请已失效');
    }
    if (reason === 'accepted') {
      if (inviteState.sent && inviteState.sent.inviteId === inviteId) inviteState.sent = null;
      if (inviteState.active && inviteState.active.inviteId === inviteId) {
        inviteState.active = null;
        inviteModal.classList.add('hidden');
      }
    }
    ensureInviteTicker();
  }

  function handleInviteError(code, message) {
    clearInviteSendTimer();
    inviteState.sending = false;
    if (['INVITE_EXPIRED', 'INVITE_NOT_FOUND', 'INVITE_UNAVAILABLE'].includes(code) && inviteState.active) {
      inviteState.active = null;
      inviteModal.classList.add('hidden');
    }
    ensureInviteTicker();
    showToast(message);
  }

  inviteAcceptBtn.addEventListener('click', () => { void acceptInvite(); });
  inviteDeclineBtn.addEventListener('click', declineInvite);

  /* ---------- 路由与存量账号按钮 ---------- */

  function navigate(path, { replace = false } = {}) {
    if (location.pathname !== path) {
      if (replace) history.replaceState({}, '', path);
      else history.pushState({}, '', path);
    }
    void handleRoute();
  }

  function requireLoginForRoute(message) {
    if (currentUser) return true;
    history.replaceState({}, '', '/');
    showScreen('entry');
    renderAuthUI();
    showToast(message);
    return false;
  }

  async function handleRoute() {
    let path = location.pathname || '/';
    if (path.length > 1) path = path.replace(/\/+$/, '');
    const screen = document.body.dataset.screen;
    const inLiveRoom = screen === 'game' || screen === 'queue';
    if (inLiveRoom && path !== '/') {
      history.replaceState({}, '', '/');
      return;
    }
    if (path === '/profile') {
      if (!requireLoginForRoute('请先登录后查看个人资料')) return;
      await openMyProfilePage();
      return;
    }
    if (path === '/friends') {
      if (!requireLoginForRoute('请先登录后查看好友')) return;
      await openFriendsPage();
      return;
    }
    if (path === '/artists') {
      await openArtistsPage();
      return;
    }
    if (path === '/feedback') {
      if (!requireLoginForRoute('请先登录后查看问题反馈')) return;
      await openFeedbackPage();
      return;
    }
    const userMatch = path.match(/^\/user\/(\d+)$/);
    if (userMatch) {
      if (!requireLoginForRoute('请先登录后查看玩家资料')) return;
      const targetId = Number(userMatch[1]);
      if (Number(targetId) === Number(currentUser.id)) {
        history.replaceState({}, '', '/profile');
        await openMyProfilePage();
        return;
      }
      await loadUserProfile(targetId);
      return;
    }
    if (path !== '/') history.replaceState({}, '', '/');
    if (!inLiveRoom) {
      showScreen('entry');
      renderAuthUI();
    }
  }

  function scheduleSocialRefresh(delay = 200) {
    if (socialRefreshTimer) return;
    socialRefreshTimer = setTimeout(() => {
      socialRefreshTimer = null;
      if (!currentUser) return;
      const screen = document.body.dataset.screen;
      if (screen === 'friends') void loadFriends();
      else if (screen === 'user' && userProfileState.id) void loadUserProfile(userProfileState.id, { quiet: true });
      if (screen === 'game' && opponentId && !opponentIsBot) void refreshOpponentRelationship();
    }, delay);
  }

  function refreshSocialAfterConnect() {
    if (!currentUser) return;
    const screen = document.body.dataset.screen;
    if (screen === 'friends') void loadFriends();
    else if (screen === 'user' && userProfileState.id) void loadUserProfile(userProfileState.id, { quiet: true });
    if (screen === 'game' && opponentId && !opponentIsBot) void refreshOpponentRelationship();
  }

  feedbackBtn.addEventListener('click', () => {
    if (!currentUser) {
      showToast('请先登录后提交问题反馈');
      nicknameInput.focus();
      return;
    }
    navigate('/feedback');
  });
  editProfileBtn.addEventListener('click', () => {
    if (!currentUser) {
      showToast('请先登录后查看个人资料');
      nicknameInput.focus();
      return;
    }
    navigate('/profile');
  });
  friendsBtn.addEventListener('click', () => {
    if (!currentUser) {
      showToast('请先登录后查看好友');
      nicknameInput.focus();
      return;
    }
    navigate('/friends');
  });
  window.addEventListener('popstate', () => { void handleRoute(); });

  /* ---------- 排行榜 / 艺术家 ---------- */

  logoutBtn.addEventListener('click', async () => {
    try {
      await fetch('/api/logout', { method: 'POST' });
    } catch {
      // 即使请求失败也清理本地状态。
    }
    if (ws) {
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
    currentUser = null;
    profile = null;
    resetSocialState();
    if (location.pathname !== '/') history.replaceState({}, '', '/');
    passwordInput.value = '';
    setAuthMode('login');
    renderAuthUI();
    showScreen('entry');
    setConn(verified ? 'offline' : 'offline', verified ? '等待开始匹配' : '等待人机校验');
    showToast('已退出登录');
  });

  async function openLeaderboard() {
    leaderboardModal.classList.remove('hidden');
    leaderboardDesc.textContent = '正在读取排行榜…';
    leaderboardList.replaceChildren();
    try {
      const response = await fetch('/api/leaderboard', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || '排行榜加载失败');
      const rows = Array.isArray(data.leaderboard) ? data.leaderboard : [];
      const minGames = Number(data.minGames) || 1;
      const sampleWeight = Number.isFinite(Number(data.sampleWeight)) ? Number(data.sampleWeight) : 2;
      leaderboardDesc.textContent = `按综合分排序：胜率 × 局数 ÷ (局数 + ${sampleWeight})；至少完成 ${minGames} 局，共 ${rows.length} 人上榜。`;
      if (rows.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'leaderboard-empty';
        empty.textContent = '还没有人上榜，打完第一局就是你的位置。';
        leaderboardList.appendChild(empty);
        return;
      }
      const header = document.createElement('div');
      header.className = 'leaderboard-row leaderboard-head';
      header.innerHTML = '<span>#</span><span>玩家</span><span>局数</span><span>胜率</span><span>综合</span>';
      leaderboardList.appendChild(header);
      for (const row of rows) {
        const item = document.createElement('div');
        item.className = `leaderboard-row${data.currentUser === row.nickname ? ' me' : ''}`;
        const rank = document.createElement('span');
        rank.className = 'rank';
        rank.textContent = String(row.rank);
        const player = document.createElement('span');
        player.className = 'player-cell';
        const nick = document.createElement('strong');
        nick.textContent = row.nickname;
        const meta = document.createElement('small');
        meta.textContent = `${row.age} 岁 · ${row.gender} · ${row.region || '未知'}`;
        player.append(nick, meta);
        const games = document.createElement('span');
        games.textContent = `${row.gamesPlayed} 局`;
        const rate = document.createElement('span');
        rate.className = 'rate';
        rate.textContent = `${row.winRate}%`;
        const score = document.createElement('span');
        score.className = 'score';
        score.textContent = Number(row.rankScore || 0).toFixed(1);
        item.append(rank, player, games, rate, score);
        leaderboardList.appendChild(item);
      }
    } catch (error) {
      leaderboardDesc.textContent = error?.message || '排行榜加载失败';
    }
  }

  leaderboardBtn.addEventListener('click', openLeaderboard);
  leaderboardCloseBtn.addEventListener('click', () => leaderboardModal.classList.add('hidden'));
  leaderboardModal.addEventListener('click', (event) => {
    if (event.target === leaderboardModal) leaderboardModal.classList.add('hidden');
  });

  /* ---------- 音乐人名册 ---------- */

  function makeArtistAvatar(artist, extraClass = '') {
    const wrap = document.createElement('span');
    wrap.className = `artist-avatar${extraClass ? ` ${extraClass}` : ''}`;
    const fallback = document.createElement('span');
    fallback.className = 'artist-avatar-fallback';
    fallback.textContent = String(artist?.name || '?').trim().slice(0, 1) || '?';
    const url = String(artist?.avatar || '').trim();
    if (!url) {
      wrap.append(fallback);
      return wrap;
    }
    const img = document.createElement('img');
    img.src = url;
    img.alt = `${artist?.name || '音乐人'} 头像`;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => {
      img.remove();
      fallback.hidden = false;
    });
    fallback.hidden = true;
    wrap.append(img, fallback);
    return wrap;
  }

  function renderArtistsList() {
    const query = artistsQuery.trim().toLowerCase();
    const rows = artistRoster.filter((artist) => {
      if (!query) return true;
      const haystack = [
        artist.name,
        artist.neteaseId,
        ...(Array.isArray(artist.alias) ? artist.alias : []),
      ].join(' ').toLowerCase();
      return haystack.includes(query);
    });
    artistsList.replaceChildren();
    if (rows.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'artists-empty';
      empty.textContent = query ? '名册里没有匹配的音乐人。' : '名册暂时是空的。';
      artistsList.appendChild(empty);
      return;
    }
    for (const artist of rows) {
      const card = document.createElement('article');
      card.className = 'artist-card';
      card.appendChild(makeArtistAvatar(artist, 'artist-card-avatar'));

      const body = document.createElement('div');
      body.className = 'artist-card-body';

      const name = document.createElement('h3');
      name.className = 'artist-card-name';
      name.textContent = artist.name || '未命名';
      name.title = artist.name || '';
      body.appendChild(name);

      const meta = document.createElement('p');
      meta.className = 'artist-card-meta';
      meta.textContent = `ID ${artist.neteaseId || '—'}`;
      body.appendChild(meta);

      const aliases = Array.isArray(artist.alias) ? artist.alias.filter(Boolean) : [];
      const alias = document.createElement('p');
      alias.className = 'artist-card-alias';
      alias.textContent = `别名：${aliases.length ? aliases.slice(0, 3).join(' / ') : '—'}`;
      alias.title = aliases.join(' / ');
      body.appendChild(alias);

      const facts = document.createElement('p');
      facts.className = 'artist-card-facts';
      facts.textContent = `${Number(artist.musicSize) || 0} 首歌曲 · ${Number(artist.albumSize) || 0} 张专辑`;
      body.appendChild(facts);

      const songsWrap = document.createElement('div');
      songsWrap.className = 'artist-songs hidden';
      body.appendChild(songsWrap);
      card.appendChild(body);

      const actions = document.createElement('div');
      actions.className = 'artist-card-actions';
      if (artist.neteaseId) {
        const link = document.createElement('a');
        link.className = 'artist-link';
        link.href = `https://music.163.com/#/artist?id=${encodeURIComponent(String(artist.neteaseId))}`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = '网易云音乐人专页 ↗';
        actions.appendChild(link);
      } else {
        const unavailable = document.createElement('span');
        unavailable.className = 'artist-link artist-link-disabled';
        unavailable.textContent = '暂无音乐人专页';
        actions.appendChild(unavailable);
      }
      const songsBtn = document.createElement('button');
      songsBtn.type = 'button';
      songsBtn.className = 'btn btn-small btn-ghost artist-songs-btn';
      songsBtn.textContent = '查看歌曲';
      songsBtn.setAttribute('aria-expanded', 'false');
      songsBtn.addEventListener('click', () => {
        void toggleArtistSongs(artist, songsBtn, songsWrap);
      });
      actions.appendChild(songsBtn);
      card.appendChild(actions);
      artistsList.appendChild(card);
    }
  }

  function artistSongLine(song) {
    const row = document.createElement('li');
    row.className = 'artist-song-row';
    const title = song.name || song.title || '未命名歌曲';
    const artistsText = Array.isArray(song.artists)
      ? song.artists.map((item) => (typeof item === 'string' ? item : item?.name)).filter(Boolean).join(' / ')
      : String(song.artists || song.artistName || '');
    const albumText = typeof song.album === 'object' && song.album ? song.album.name : String(song.album || '');
    const link = document.createElement('a');
    link.href = `https://music.163.com/#/song?id=${encodeURIComponent(String(song.id))}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = title;
    row.appendChild(link);
    const meta = document.createElement('span');
    meta.textContent = [artistsText, albumText].filter(Boolean).join(' · ');
    row.appendChild(meta);
    return row;
  }

  async function toggleArtistSongs(artist, button, wrap) {
    const isOpen = !wrap.classList.contains('hidden');
    if (isOpen) {
      wrap.classList.add('hidden');
      button.textContent = '查看歌曲';
      button.setAttribute('aria-expanded', 'false');
      return;
    }
    wrap.classList.remove('hidden');
    button.textContent = '收起歌曲';
    button.setAttribute('aria-expanded', 'true');
    if (artistSongsCache.has(String(artist.id))) {
      renderArtistSongs(wrap, artistSongsCache.get(String(artist.id)));
      return;
    }
    wrap.replaceChildren();
    const loading = document.createElement('p');
    loading.className = 'artist-songs-empty';
    loading.textContent = '正在读取歌曲…';
    wrap.appendChild(loading);
    button.disabled = true;
    try {
      const response = await fetch(`/api/artists/${encodeURIComponent(String(artist.id))}/songs`, { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || '歌曲列表暂时不可用');
      const payload = { songs: Array.isArray(data.songs) ? data.songs : [], source: data.source || '' };
      artistSongsCache.set(String(artist.id), payload);
      if (!wrap.classList.contains('hidden')) renderArtistSongs(wrap, payload);
    } catch (error) {
      if (!wrap.classList.contains('hidden')) {
        wrap.replaceChildren();
        const failed = document.createElement('p');
        failed.className = 'artist-songs-empty';
        failed.textContent = error?.message || '歌曲列表暂时不可用';
        wrap.appendChild(failed);
      }
    } finally {
      button.disabled = false;
    }
  }

  function renderArtistSongs(wrap, payload) {
    wrap.replaceChildren();
    const songs = payload.songs;
    if (!songs.length) {
      const empty = document.createElement('p');
      empty.className = 'artist-songs-empty';
      empty.textContent = '这位音乐人暂时没有可展示的歌曲。';
      wrap.appendChild(empty);
      return;
    }
    const head = document.createElement('p');
    head.className = 'artist-songs-head';
    head.textContent = payload.source === 'local'
      ? `本站曲库已收录 ${songs.length} 首`
      : `网易云热门前 ${songs.length} 首`;
    wrap.appendChild(head);
    const list = document.createElement('ul');
    list.className = 'artist-songs-list';
    for (const song of songs) list.appendChild(artistSongLine(song));
    wrap.appendChild(list);
  }

  async function loadArtists(force = false) {
    if (artistsBusy) return;
    if (artistsLoaded && !force) {
      renderArtistsList();
      return;
    }
    artistsBusy = true;
    artistsStats.textContent = '正在读取名册…';
    if (artistRoster.length === 0) {
      artistsList.replaceChildren();
      const loading = document.createElement('p');
      loading.className = 'artists-empty';
      loading.textContent = '正在同步音乐人名册…';
      artistsList.appendChild(loading);
    }
    try {
      const response = await fetch('/api/artists', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || '音乐人名册加载失败');
      artistRoster = Array.isArray(data.artists) ? data.artists : [];
      artistsLoaded = true;
      artistsStats.textContent = `共 ${artistRoster.length} 位音乐人`;
      renderArtistsList();
    } catch (error) {
      artistsStats.textContent = error?.message || '音乐人名册加载失败';
      artistsList.replaceChildren();
      const failed = document.createElement('p');
      failed.className = 'artists-empty';
      failed.textContent = '读取失败，请关闭后重试。';
      artistsList.appendChild(failed);
    } finally {
      artistsBusy = false;
    }
  }

  async function openArtistsPage() {
    showScreen('artists');
    await loadArtists();
  }

  artistsBtn.addEventListener('click', () => navigate('/artists'));
  artistsCloseBtn.addEventListener('click', goHome);
  artistsSearch.addEventListener('input', () => {
    artistsQuery = artistsSearch.value;
    renderArtistsList();
  });

  /* ---------- 问题反馈 ---------- */

  function formatDateTime(ts) {
    const time = Number(ts);
    if (!Number.isFinite(time) || time <= 0) return '';
    const date = new Date(time);
    const pad = (value) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function updateFeedbackCount() {
    if (!feedbackCount || !feedbackContent) return;
    feedbackCount.textContent = `${Array.from(feedbackContent.value || '').length} / 1000`;
  }

  function setFeedbackBusy(busy) {
    feedbackState.busy = busy;
    if (feedbackSubmitBtn) {
      feedbackSubmitBtn.disabled = busy;
      feedbackSubmitBtn.textContent = busy ? '提交中…' : '提交反馈';
    }
  }

  function renderFeedbackList() {
    if (!feedbackListEl) return;
    const items = feedbackState.list || [];
    const replied = items.filter((item) => item.adminReply).length;
    feedbackSummary.textContent = items.length ? `共 ${items.length} 条 · 已回复 ${replied} 条` : '';
    feedbackListEl.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'feedback-empty';
      empty.textContent = '还没有提交过反馈。遇到问题或有什么建议，可以写在上面。';
      feedbackListEl.appendChild(empty);
      return;
    }
    for (const item of items) {
      const row = document.createElement('article');
      row.className = 'feedback-item';
      const head = document.createElement('div');
      head.className = 'feedback-item-head';
      const cat = document.createElement('span');
      cat.className = 'feedback-cat';
      cat.textContent = item.category || '问题';
      const status = document.createElement('span');
      status.className = `feedback-status ${item.adminReply ? 'is-replied' : 'is-pending'}`;
      status.textContent = item.adminReply ? '已回复' : '待处理';
      const time = document.createElement('time');
      time.textContent = formatDateTime(item.createdAt);
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'feedback-delete-btn';
      del.textContent = '删除';
      del.addEventListener('click', () => void deleteFeedback(item.id, del));
      head.append(cat, status, time, del);
      row.appendChild(head);
      const text = document.createElement('p');
      text.className = 'feedback-text';
      text.textContent = item.content || '';
      row.appendChild(text);
      if (item.adminReply) {
        const reply = document.createElement('div');
        reply.className = 'feedback-reply';
        const replyHead = document.createElement('strong');
        replyHead.textContent = '管理员回复';
        const replyText = document.createElement('p');
        replyText.textContent = item.adminReply;
        reply.appendChild(replyHead);
        reply.appendChild(replyText);
        if (item.repliedAt) {
          const replyTime = document.createElement('time');
          replyTime.textContent = formatDateTime(item.repliedAt);
          reply.appendChild(replyTime);
        }
        row.appendChild(reply);
      }
      feedbackListEl.appendChild(row);
    }
  }

  async function loadFeedback() {
    if (!feedbackListEl) return;
    if (feedbackState.loading) return;
    feedbackState.loading = true;
    if (!feedbackState.loaded) {
      feedbackListEl.replaceChildren();
      const loading = document.createElement('p');
      loading.className = 'feedback-empty';
      loading.textContent = '正在读取反馈…';
      feedbackListEl.appendChild(loading);
    }
    try {
      const data = await apiRequest('/api/feedback/mine');
      feedbackState.list = Array.isArray(data.feedback) ? data.feedback : [];
      feedbackState.loaded = true;
      renderFeedbackList();
    } catch (error) {
      feedbackListEl.replaceChildren();
      const failed = document.createElement('p');
      failed.className = 'feedback-empty';
      failed.textContent = error?.message || '反馈读取失败，请稍后再试';
      feedbackListEl.appendChild(failed);
    } finally {
      feedbackState.loading = false;
    }
  }

  async function openFeedbackPage() {
    showScreen('feedback');
    if (feedbackError) feedbackError.textContent = '';
    await loadFeedback();
  }

  async function deleteFeedback(id, button) {
    if (button) button.disabled = true;
    try {
      await apiRequest(`/api/feedback/${encodeURIComponent(String(id))}`, { method: 'DELETE' });
      feedbackState.list = feedbackState.list.filter((item) => Number(item.id) !== Number(id));
      renderFeedbackList();
      showToast('反馈已删除');
    } catch (error) {
      if (button) button.disabled = false;
      showToast(error?.message || '删除失败，请稍后再试');
    }
  }

  if (feedbackForm) {
    feedbackContent.addEventListener('input', updateFeedbackCount);
    feedbackForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (feedbackState.busy) return;
      const content = feedbackContent.value.trim();
      const length = Array.from(content).length;
      if (length < 5) {
        feedbackError.textContent = '反馈内容至少写 5 个字。';
        feedbackContent.focus();
        return;
      }
      if (length > 1000) {
        feedbackError.textContent = '反馈内容最多 1000 个字。';
        feedbackContent.focus();
        return;
      }
      feedbackError.textContent = '';
      setFeedbackBusy(true);
      try {
        await apiRequest('/api/feedback', {
          method: 'POST',
          body: { category: feedbackCategory.value, content },
        });
        feedbackContent.value = '';
        updateFeedbackCount();
        showToast('反馈已提交，感谢你的建议');
        feedbackState.loaded = false;
        await loadFeedback();
      } catch (error) {
        feedbackError.textContent = error?.message || '提交失败，请稍后再试';
      } finally {
        setFeedbackBusy(false);
      }
    });
  }
  if (feedbackBackBtn) feedbackBackBtn.addEventListener('click', goHome);

  /* ---------- 首页背景音乐 ---------- */

  function loadAudioPrefs() {
    try {
      // 顶部音乐总开关已移除，首页背景音乐常开，由 MP3 播放键控制播放/暂停。
      bgmState.enabled = true;
      sfxState.enabled = localStorage.getItem('udg_sfx_enabled') !== '0';
      const savedVolumeRaw = localStorage.getItem('udg_bgm_volume');
      const savedVolume = savedVolumeRaw === null || savedVolumeRaw === '' ? NaN : Number(savedVolumeRaw);
      if (Number.isFinite(savedVolume) && savedVolume >= 0 && savedVolume <= 1) bgmState.volume = savedVolume;
    } catch {
      // 隐私模式/测试环境禁用 localStorage 时按默认开启处理。
    }
  }

  function saveAudioPref(key, value) {
    try {
      localStorage.setItem(key, value ? '1' : '0');
    } catch {
      // ignore
    }
  }

  function renderSfxToggle() {
    if (!sfxToggleBtn) return;
    sfxToggleBtn.textContent = sfxState.enabled ? 'SFX' : 'OFF';
    sfxToggleBtn.setAttribute('aria-pressed', sfxState.enabled ? 'true' : 'false');
    sfxToggleBtn.classList.toggle('is-off', !sfxState.enabled);
  }

  function setBgmPopover(open) {
    bgmState.popoverOpen = Boolean(open) && bgmState.enabled && bgmState.songs.length > 0;
    if (bgmPopover) {
      bgmPopover.hidden = !bgmState.popoverOpen;
      bgmPopover.classList.toggle('hidden', !bgmState.popoverOpen);
    }
    if (bgmListBtn) bgmListBtn.setAttribute('aria-expanded', bgmState.popoverOpen ? 'true' : 'false');
    if (bgmState.popoverOpen) renderBgmPlaylist();
  }

  function renderBgmPlaylist() {
    if (!bgmPlaylistEl) return;
    bgmPlaylistEl.replaceChildren();
    bgmState.songs.forEach((song, index) => {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'bgm-playlist-btn';
      if (index === bgmState.index) button.classList.add('is-current');
      button.dataset.bgmIndex = String(index);
      const title = document.createElement('span');
      title.textContent = `${index + 1}. ${song.name || '未命名歌曲'}${song.artistName ? ` — ${song.artistName}` : ''}`;
      const length = document.createElement('small');
      const total = Math.max(0, Math.round((Number(song.duration) || 0) / 1000));
      length.textContent = total ? `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}` : '';
      button.append(title, length);
      li.appendChild(button);
      bgmPlaylistEl.appendChild(li);
    });
  }

  const BGM_PROGRESS_SEGMENTS = 20;
  const BGM_VOLUME_SEGMENTS = 10;

  function formatBgmTime(seconds) {
    const value = Math.max(0, Math.round(Number(seconds) || 0));
    return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
  }

  function initBgmSegments() {
    if (bgmProgressEl && !bgmProgressEl.children.length) {
      for (let i = 0; i < BGM_PROGRESS_SEGMENTS; i += 1) bgmProgressEl.appendChild(document.createElement('i'));
    }
    if (bgmVolumeEl && !bgmVolumeEl.children.length) {
      for (let i = 0; i < BGM_VOLUME_SEGMENTS; i += 1) bgmVolumeEl.appendChild(document.createElement('i'));
    }
  }

  function renderBgmTime() {
    const duration = Math.max(0, Number(bgmState.duration) || 0);
    const current = Math.max(0, Number(bgmState.currentTime) || 0);
    const ratio = duration > 0 ? Math.max(0, Math.min(1, current / duration)) : 0;
    if (bgmProgressEl) {
      const lit = Math.ceil(ratio * BGM_PROGRESS_SEGMENTS);
      for (let i = 0; i < bgmProgressEl.children.length; i += 1) {
        bgmProgressEl.children[i].classList.toggle('is-on', i < lit);
      }
      bgmProgressEl.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    }
    if (bgmCurrentEl) bgmCurrentEl.textContent = formatBgmTime(current);
    if (bgmTotalEl) bgmTotalEl.textContent = formatBgmTime(duration);
  }

  function renderBgmVolume() {
    const volume = Math.max(0, Math.min(1, Number(bgmState.volume) || 0));
    const level = Math.round(volume * BGM_VOLUME_SEGMENTS);
    if (bgmVolumeEl) {
      for (let i = 0; i < bgmVolumeEl.children.length; i += 1) {
        bgmVolumeEl.children[i].classList.toggle('is-on', i < level);
      }
      bgmVolumeEl.setAttribute('aria-valuenow', String(level));
    }
    if (bgmVolumeNum) bgmVolumeNum.textContent = String(level).padStart(2, '0');
    if (bgmState.audio) bgmState.audio.volume = volume;
  }

  function renderBgm() {
    if (!bgmPlayer) return;
    const songs = bgmState.songs;
    const empty = songs.length === 0;
    const usable = !empty && bgmState.enabled;
    const song = songs[bgmState.index] || songs[0];
    // 首页 MP3 始终占位显示：没有歌曲或音乐关闭时显示空态/关闭态，不再整块消失。
    bgmPlayer.hidden = false;
    bgmPlayer.classList.remove('hidden');
    bgmPlayer.classList.toggle('is-empty', empty);
    bgmPlayer.classList.toggle('is-disabled', !empty && !bgmState.enabled);
    bgmPlayer.classList.toggle('is-playing', !empty && bgmState.enabled && bgmState.userPlaying);
    if (!songs.length) {
      if (bgmState.popoverOpen) setBgmPopover(false);
      if (bgmIndexEl) bgmIndexEl.textContent = '--';
      if (bgmTitle) bgmTitle.textContent = '暂无首页音乐';
      if (bgmStateBadge) {
        bgmStateBadge.textContent = 'EMPTY';
        bgmStateBadge.classList.remove('is-on');
      }
      bgmState.currentTime = 0;
      bgmState.duration = 0;
      renderBgmTime();
      renderBgmVolume();
      if (bgmToggleBtn) {
        bgmToggleBtn.textContent = '▶';
        bgmToggleBtn.disabled = true;
        bgmToggleBtn.setAttribute('aria-label', '暂无首页音乐');
        bgmToggleBtn.setAttribute('aria-pressed', 'false');
      }
      for (const button of [bgmPrevBtn, bgmNextBtn, bgmListBtn]) {
        if (button) button.disabled = true;
      }
      if (bgmStatus) bgmStatus.textContent = '暂无首页音乐 · 到歌曲维护台添加';
      return;
    }
    if (bgmIndexEl) bgmIndexEl.textContent = String(bgmState.index + 1).padStart(2, '0');
    if (bgmTitle) {
      const titleText = `${song.name || '未命名歌曲'}${song.artistName ? ` — ${song.artistName}` : ''}`;
      bgmTitle.textContent = titleText;
      bgmTitle.title = titleText;
    }
    if (bgmStateBadge) {
      let stateText = 'STOP';
      if (!bgmState.enabled) stateText = 'OFF';
      else if (bgmState.loading) stateText = 'LOAD';
      else if (bgmState.userPlaying) {
        stateText = bgmState.audio && bgmState.audio.paused ? 'PAUSE' : 'PLAY';
      } else if (bgmState.currentTime > 0.3) stateText = 'PAUSE';
      bgmStateBadge.textContent = stateText;
      bgmStateBadge.classList.toggle('is-on', usable && bgmState.userPlaying);
    }
    if (bgmToggleBtn) {
      bgmToggleBtn.textContent = bgmState.userPlaying ? '⏸' : '▶';
      bgmToggleBtn.setAttribute('aria-label', bgmState.userPlaying ? '暂停背景音乐' : '播放背景音乐');
      bgmToggleBtn.setAttribute('aria-pressed', bgmState.userPlaying ? 'true' : 'false');
      bgmToggleBtn.disabled = bgmState.loading || !bgmState.enabled;
    }
    for (const button of [bgmPrevBtn, bgmNextBtn, bgmListBtn]) {
      if (button) button.disabled = bgmState.loading || !bgmState.enabled;
    }
    renderBgmTime();
    renderBgmVolume();
    if (bgmStatus) {
      let status = bgmState.statusText;
      if (!bgmState.enabled) status = '背景音乐已关闭 · 点击顶部“音乐”重新开启';
      else if (!status) {
        if (bgmState.userPlaying) {
          status = bgmState.audio && bgmState.audio.paused ? '已暂停 · 点击继续' : '正在播放 · 点击暂停';
        } else {
          status = bgmState.audio && bgmState.audio.src ? '已暂停 · 点击继续' : '点击播放';
        }
      }
      bgmStatus.textContent = status;
    }
    if (bgmState.popoverOpen) {
      renderBgmPlaylist();
      if (bgmPopover) {
        bgmPopover.hidden = false;
        bgmPopover.classList.remove('hidden');
      }
    } else if (bgmPopover) {
      bgmPopover.hidden = true;
      bgmPopover.classList.add('hidden');
    }
  }

  function getBgmAudio() {
    if (bgmState.audio) return bgmState.audio;
    const audio = new Audio();
    audio.preload = 'none';
    audio.volume = bgmState.volume;
    audio.addEventListener('timeupdate', () => {
      const duration = Number(audio.duration);
      const current = Number(audio.currentTime);
      bgmState.currentTime = Number.isFinite(current) ? Math.max(0, current) : 0;
      if (Number.isFinite(duration) && duration > 0) bgmState.duration = duration;
      renderBgmTime();
    });
    audio.addEventListener('loadedmetadata', () => {
      const duration = Number(audio.duration);
      if (Number.isFinite(duration) && duration > 0) bgmState.duration = duration;
      renderBgmTime();
    });
    audio.addEventListener('play', () => {
      if (bgmState.audioIndex !== bgmState.index) return;
      bgmState.userPlaying = true;
      bgmState.statusText = '';
      renderBgm();
    });
    audio.addEventListener('pause', () => {
      if (!bgmState.userPlaying) return;
      if (bgmState.audioIndex === bgmState.index) renderBgm();
    });
    audio.addEventListener('ended', () => {
      if (!bgmState.songs.length) return;
      bgmState.currentTime = 0;
      renderBgmTime();
      if (bgmState.songs.length > 1) {
        changeBgm(1, true);
      } else {
        audio.currentTime = 0;
        audio.play().catch(() => {
          bgmState.userPlaying = false;
          bgmState.statusText = '点击播放';
          renderBgm();
        });
      }
    });
    audio.addEventListener('error', () => {
      if (!audio.src) return;
      bgmState.userPlaying = false;
      bgmState.statusText = '播放失败，点击重试';
      renderBgm();
    });
    bgmState.audio = audio;
    return audio;
  }

  function pickRandomBgmIndex(exclude = bgmState.index) {
    const songs = bgmState.songs;
    if (!songs.length) return 0;
    if (songs.length === 1) return 0;
    let next = exclude;
    for (let attempt = 0; attempt < 8 && next === exclude; attempt += 1) {
      next = Math.floor(Math.random() * songs.length);
    }
    if (next === exclude) next = (exclude + 1) % songs.length;
    return next;
  }

  async function loadBgmList() {
    if (!bgmPlayer) return;
    try {
      const response = await fetch('/api/home-bgm', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok || !Array.isArray(data.songs)) throw new Error('背景音乐列表不可用');
      bgmState.songs = data.songs;
      const startIndex = Number(data.startIndex);
      bgmState.index = Number.isInteger(startIndex) && startIndex >= 0 && startIndex < data.songs.length ? startIndex : 0;
      bgmState.failCount = 0;
      bgmState.history = [];
      bgmState.audioIndex = -1;
      bgmState.currentTime = 0;
      bgmState.duration = 0;
      initBgmSegments();
      renderBgm();
      if (bgmState.enabled && data.songs.length && document.body.dataset.screen === 'entry') {
        bgmState.userPlaying = true;
        void playBgmIndex(bgmState.index);
      }
    } catch {
      bgmState.songs = [];
      bgmState.currentTime = 0;
      bgmState.duration = 0;
      renderBgm();
    }
  }

  async function playBgmIndex(index) {
    const songs = bgmState.songs;
    if (!songs.length) return;
    const song = songs[index] || songs[0];
    const seq = ++bgmState.playSeq;
    bgmState.loading = true;
    bgmState.statusText = '正在加载…';
    renderBgm();
    try {
      const response = await fetch(`/api/home-bgm/${encodeURIComponent(String(song.id))}`, { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (seq !== bgmState.playSeq) {
        bgmState.loading = false;
        return;
      }
      if (!response.ok || !data.ok || !data.url) throw new Error(data.error || '获取音乐地址失败');
      const audio = getBgmAudio();
      audio.src = data.url;
      audio.loop = false;
      bgmState.currentTime = 0;
      bgmState.duration = Math.max(0, (Number(song.duration) || 0) / 1000);
      renderBgmTime();
      bgmState.audioIndex = index;
      try {
        await audio.play();
      } catch (error) {
        if (seq !== bgmState.playSeq) return;
        if (error?.name === 'NotAllowedError') {
          bgmState.userPlaying = false;
          bgmState.loading = false;
          bgmState.statusText = '点击播放';
          renderBgm();
          return;
        }
        throw error;
      }
      if (seq !== bgmState.playSeq) return;
      bgmState.userPlaying = true;
      bgmState.failCount = 0;
      bgmState.statusText = '';
      bgmState.loading = false;
      renderBgm();
    } catch {
      if (seq !== bgmState.playSeq) return;
      bgmState.loading = false;
      if (bgmState.failCount < Math.min(songs.length, 3)) {
        bgmState.failCount += 1;
        const next = pickRandomBgmIndex(index);
        if (next !== index) {
          bgmState.index = next;
          renderBgm();
          return playBgmIndex(next);
        }
      }
      bgmState.userPlaying = false;
      bgmState.statusText = '播放失败，点击重试';
      renderBgm();
    }
  }

  async function toggleBgm() {
    if (!bgmState.songs.length || bgmState.loading || !bgmState.enabled) return;
    if (bgmState.userPlaying) {
      bgmState.userPlaying = false;
      bgmState.playSeq += 1;
      bgmState.loading = false;
      bgmState.statusText = '';
      if (bgmState.audio) bgmState.audio.pause();
      renderBgm();
      return;
    }
    const audio = bgmState.audio;
    if (audio && audio.src && bgmState.audioIndex === bgmState.index) {
      bgmState.userPlaying = true;
      bgmState.statusText = '';
      try {
        await audio.play();
        bgmState.userPlaying = true;
        renderBgm();
      } catch {
        bgmState.userPlaying = false;
        bgmState.statusText = '点击播放';
        renderBgm();
      }
      return;
    }
    bgmState.userPlaying = true;
    await playBgmIndex(bgmState.index);
  }

  function changeBgm(direction, auto = false) {
    const songs = bgmState.songs;
    if (!songs.length) return;
    if (songs.length <= 1) {
      if (!auto) showToast('当前只有一首首页音乐');
      return;
    }
    const wasPlaying = bgmState.userPlaying || auto;
    const current = bgmState.index;
    let next;
    if (direction < 0) {
      next = bgmState.history.length ? bgmState.history.pop() : pickRandomBgmIndex(current);
    } else {
      bgmState.history.push(current);
      if (bgmState.history.length > 30) bgmState.history.shift();
      next = pickRandomBgmIndex(current);
    }
    const audio = bgmState.audio;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      if (typeof audio.load === 'function') audio.load();
    }
    bgmState.index = next;
    bgmState.audioIndex = -1;
    bgmState.statusText = '';
    bgmState.failCount = 0;
    bgmState.userPlaying = wasPlaying;
    bgmState.currentTime = 0;
    bgmState.duration = Math.max(0, (Number(songs[next].duration) || 0) / 1000);
    renderBgm();
    if (wasPlaying) void playBgmIndex(bgmState.index);
  }

  function syncBgmForScreen(name) {
    if (!bgmPlayer || !bgmState.songs.length) return;
    // 只在匹配进入对局时暂停；切到排行榜/名册/好友/反馈/资料等页面时继续播放。
    if (name === 'game') {
      if (bgmState.audio && !bgmState.audio.paused) bgmState.audio.pause();
      renderBgm();
      return;
    }
    if (bgmState.enabled && bgmState.userPlaying) {
      const audio = bgmState.audio;
      if (audio && audio.src && bgmState.audioIndex === bgmState.index) {
        if (audio.paused) {
          audio.play().then(() => {
            bgmState.statusText = '';
            renderBgm();
          }).catch(() => {
            bgmState.userPlaying = false;
            bgmState.statusText = '点击播放';
            renderBgm();
          });
        }
      } else if (!bgmState.loading) {
        void playBgmIndex(bgmState.index);
      }
    }
    renderBgm();
  }

  if (bgmToggleBtn) bgmToggleBtn.addEventListener('click', () => { void toggleBgm(); });
  if (bgmNextBtn) bgmNextBtn.addEventListener('click', () => changeBgm(1, false));
  if (bgmPrevBtn) bgmPrevBtn.addEventListener('click', () => changeBgm(-1, false));
  if (bgmListBtn) bgmListBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    setBgmPopover(!bgmState.popoverOpen);
  });
  if (bgmProgressEl) bgmProgressEl.addEventListener('click', (event) => {
    const audio = bgmState.audio;
    if (!audio || !audio.src || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const rect = bgmProgressEl.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    try {
      audio.currentTime = ratio * audio.duration;
      bgmState.currentTime = audio.currentTime;
      renderBgmTime();
    } catch {
      // 某些移动端在元数据就绪前不允许跳转，忽略即可。
    }
  });
  if (bgmVolumeEl) bgmVolumeEl.addEventListener('click', (event) => {
    const rect = bgmVolumeEl.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    bgmState.volume = Math.round(ratio * BGM_VOLUME_SEGMENTS) / BGM_VOLUME_SEGMENTS;
    try {
      localStorage.setItem('udg_bgm_volume', String(bgmState.volume));
    } catch {
      // ignore
    }
    renderBgmVolume();
  });
  if (bgmVolumeEl) bgmVolumeEl.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 0.1 : -0.1;
    bgmState.volume = Math.max(0, Math.min(1, Math.round((bgmState.volume + step) * 10) / 10));
    try {
      localStorage.setItem('udg_bgm_volume', String(bgmState.volume));
    } catch {
      // ignore
    }
    renderBgmVolume();
  });
  if (bgmPopoverClose) bgmPopoverClose.addEventListener('click', (event) => {
    event.stopPropagation();
    setBgmPopover(false);
  });
  if (bgmPlaylistEl) bgmPlaylistEl.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-bgm-index]');
    if (!button) return;
    const index = Number(button.dataset.bgmIndex);
    if (!Number.isInteger(index) || index < 0 || index >= bgmState.songs.length) return;
    setBgmPopover(false);
    if (index === bgmState.index) {
      // 点当前歌曲：正在播放就只收起弹窗；已暂停则继续播放，不反向暂停。
      if (!bgmState.userPlaying) void toggleBgm();
      return;
    }
    bgmState.history.push(bgmState.index);
    bgmState.index = index;
    bgmState.audioIndex = -1;
    if (bgmState.audio) {
      bgmState.audio.pause();
      bgmState.audio.removeAttribute('src');
      if (typeof bgmState.audio.load === 'function') bgmState.audio.load();
    }
    bgmState.currentTime = 0;
    bgmState.duration = Math.max(0, (Number(bgmState.songs[index]?.duration) || 0) / 1000);
    bgmState.userPlaying = true;
    bgmState.statusText = '';
    bgmState.failCount = 0;
    renderBgm();
    void playBgmIndex(bgmState.index);
  });
  document.addEventListener('click', (event) => {
    if (!bgmState.popoverOpen) return;
    if (bgmPopover && bgmPopover.contains(event.target)) return;
    if (bgmListBtn && bgmListBtn.contains(event.target)) return;
    setBgmPopover(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && bgmState.popoverOpen) setBgmPopover(false);
  });

  /* ---------- 轻量像素音效（Web Audio，无外部素材） ---------- */

  const SFX_TONES = {
    click: [[620, 0.045, 'square', 0.10, 0]],
    confirm: [[660, 0.07, 'square', 0.12, 0], [880, 0.10, 'square', 0.12, 0.07]],
    correct: [[660, 0.08, 'triangle', 0.16, 0], [990, 0.14, 'triangle', 0.16, 0.08]],
    wrong: [[220, 0.13, 'sawtooth', 0.10, 0], [160, 0.18, 'sawtooth', 0.10, 0.11]],
    match: [[523, 0.08, 'square', 0.12, 0], [659, 0.08, 'square', 0.12, 0.08], [784, 0.16, 'square', 0.12, 0.16]],
    win: [[523, 0.10, 'triangle', 0.15, 0], [659, 0.10, 'triangle', 0.15, 0.10], [784, 0.10, 'triangle', 0.15, 0.20], [1047, 0.26, 'triangle', 0.15, 0.30]],
    lose: [[392, 0.15, 'triangle', 0.12, 0], [330, 0.15, 'triangle', 0.12, 0.15], [262, 0.30, 'triangle', 0.12, 0.30]],
    invite: [[880, 0.08, 'sine', 0.12, 0], [1100, 0.13, 'sine', 0.12, 0.09]],
    message: [[740, 0.04, 'sine', 0.06, 0]],
    copy: [[700, 0.05, 'sine', 0.08, 0], [1000, 0.06, 'sine', 0.08, 0.05]],
    error: [[200, 0.12, 'square', 0.10, 0], [160, 0.16, 'square', 0.10, 0.11]],
  };

  function ensureSfxContext() {
    if (sfxState.ctx) return sfxState.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      sfxState.ctx = new AudioCtx();
      sfxState.master = sfxState.ctx.createGain();
      sfxState.master.gain.value = 0.42;
      sfxState.master.connect(sfxState.ctx.destination);
    } catch {
      sfxState.ctx = null;
      sfxState.master = null;
    }
    return sfxState.ctx;
  }

  function resumeSfx() {
    const ctx = ensureSfxContext();
    if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        const result = ctx.resume();
        if (result && typeof result.catch === 'function') result.catch(() => {});
      } catch {
        // ignore
      }
    }
  }

  function playSfx(name) {
    if (!sfxState.enabled) return;
    const tones = SFX_TONES[name];
    if (!tones) return;
    const ctx = ensureSfxContext();
    if (!ctx || !sfxState.master) return;
    resumeSfx();
    try {
      const base = ctx.currentTime;
      for (const [frequency, duration, type, volume, delay] of tones) {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, base + delay);
        gain.gain.setValueAtTime(0.0001, base + delay);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), base + delay + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, base + delay + duration);
        oscillator.connect(gain);
        gain.connect(sfxState.master);
        oscillator.start(base + delay);
        oscillator.stop(base + delay + duration + 0.03);
      }
    } catch {
      // 音效失败不能影响游戏流程。
    }
  }

  function toggleSfxEnabled() {
    sfxState.enabled = !sfxState.enabled;
    saveAudioPref('udg_sfx_enabled', sfxState.enabled);
    renderSfxToggle();
    if (sfxState.enabled) {
      resumeSfx();
      playSfx('confirm');
    }
  }

  if (sfxToggleBtn) sfxToggleBtn.addEventListener('click', toggleSfxEnabled);
  document.addEventListener('pointerdown', () => {
    if (sfxState.enabled) resumeSfx();
  }, { passive: true });
  document.addEventListener('keydown', () => {
    if (sfxState.enabled) resumeSfx();
  });
  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest('#bgm-sfx-btn, .pixel-mp3, .bgm-popover')) return;
    const control = target.closest('button, [role="button"], .option');
    if (!control || control.disabled || control.getAttribute('aria-disabled') === 'true') return;
    playSfx('click');
  }, true);

  /* ---------- 队列 ---------- */

  function showQueueScreen() {
    if (!profile) return;
    queueNickname.textContent = profile.nickname;
    queueMeta.textContent = `${profile.age} 岁 · ${profile.gender} · ${profile.wechat ? '已填写微信号' : '未填写微信号'}`;
    queueCount.textContent = '正在排队，等待对手加入…';
    queueHint.textContent = '正在寻找对手，请稍候…';
    cancelQueueBtn.disabled = false;
    cancelQueueBtn.textContent = '取消匹配';
    showScreen('queue');
    setConn('busy', '已连接 · 匹配中');
  }

  async function startMatching() {
    if (!currentUser) {
      goHome();
      return;
    }
    if (!verified) {
      formError.textContent = '请先完成上方的人机校验';
      resetVerification();
      return;
    }
    if (formBusy) return;
    setFormBusy(true);
    try {
      // 必须在这次真实点击的同步调用栈里调用 play()；解锁完成后再进入队列。
      await unlockAudio();
      await connectSocket();
      if (!send('queue:join', {})) throw new Error('连接已断开，请重试');
      showQueueScreen();
    } catch (error) {
      showNotice('无法开始匹配', error?.message || '无法连接对局服务器，请稍后重试。', [
        { label: '重试', primary: true, onClick: () => startMatching() },
        { label: '返回首页', onClick: () => goHome() },
      ]);
    } finally {
      setFormBusy(false);
    }
  }

  matchBtn.addEventListener('click', () => startMatching());

  cancelQueueBtn.addEventListener('click', () => {
    if (!send('queue:cancel', {})) {
      showToast('连接已断开，无法取消匹配');
      return;
    }
    cancelQueueBtn.disabled = true;
    cancelQueueBtn.textContent = '正在取消…';
  });

  function onQueueCancelled() {
    cancelQueueBtn.disabled = false;
    cancelQueueBtn.textContent = '取消匹配';
    lastResult = null;
    questionState.phase = 'idle';
    questionState.accepting = false;
    questionState.answered = false;
    hideReveal();
    hideResultOverlay();
    showScreen('entry');
    renderAuthUI();
    setConn('online', '已连接 · 双人实时对战');
    showToast('已取消匹配');
  }

  /* ---------- 音频 ---------- */

  function setEqualizer(playing) {
    equalizer.classList.toggle('playing', Boolean(playing));
  }

  function hidePlayButton() {
    playBtn.classList.add('hidden');
  }

  function showPlayButton(label = '▶ 点击播放') {
    playBtn.textContent = label;
    playBtn.classList.remove('hidden');
  }

  function getAudioElement() {
    if (!audio) {
      audio = new Audio();
      audio.preload = 'auto';
    }
    return audio;
  }

  function detachAudioHandlers(element) {
    if (!element) return;
    element.onplaying = null;
    element.onpause = null;
    element.ontimeupdate = null;
    element.onended = null;
    element.onerror = null;
    element.onloadedmetadata = null;
    element.oncanplay = null;
    element.oncanplaythrough = null;
  }

  // iOS / 微信要求每一次“新播放器”都重新获得用户手势。这里只保留一个全局 Audio，
  // 在第一次真实点击（开始匹配）时用静音片段解锁；之后只换 src，复用同一个元素。
  function unlockAudio() {
    if (audioUnlocked) return Promise.resolve(true);
    if (audioUnlocking) return audioUnlocking;
    if (audioInfo || audioStarted) return Promise.resolve(audioUnlocked);
    const element = getAudioElement();
    detachAudioHandlers(element);
    try {
      element.pause();
    } catch {
      // ignore
    }
    const token = ++audioUnlockToken;
    try {
      element.src = SILENT_AUDIO_SRC;
    } catch {
      return Promise.resolve(false);
    }
    let playResult;
    try {
      playResult = element.play();
    } catch {
      try {
        element.pause();
      } catch {
        // ignore
      }
      return Promise.resolve(false);
    }
    const attempt = Promise.resolve(playResult).then(() => {
      if (token !== audioUnlockToken) return false;
      audioUnlocked = true;
      if (!audioInfo && !audioStarted) {
        try {
          element.pause();
          element.currentTime = 0;
        } catch {
          // ignore
        }
      }
      return true;
    }, () => {
      if (token !== audioUnlockToken) return false;
      if (!audioInfo && !audioStarted) {
        try {
          element.pause();
        } catch {
          // ignore
        }
      }
      return audioUnlocked;
    }).finally(() => {
      if (audioUnlocking === attempt) audioUnlocking = null;
    });
    audioUnlocking = attempt;
    return attempt;
  }

  function stopAudio() {
    audioGeneration += 1;
    if (audioPrepareTimer) {
      clearTimeout(audioPrepareTimer);
      audioPrepareTimer = null;
    }
    if (audioReadyFallbackTimer) {
      clearTimeout(audioReadyFallbackTimer);
      audioReadyFallbackTimer = null;
    }
    if (audioPlayTimer) {
      clearTimeout(audioPlayTimer);
      audioPlayTimer = null;
    }
    audioInfo = null;
    audioErrorSent = false;
    audioReadySent = false;
    audioStarted = false;
    audioFinished = false;
    hidePlayButton();
    setEqualizer(false);
    if (audio) {
      const old = audio;
      try {
        detachAudioHandlers(old);
        old.pause();
        old.currentTime = 0;
      } catch {
        // ignore
      }
    }
  }

  function markAudioReady() {
    if (audioReadySent || !audio || !audioInfo) return;
    if (audioErrorSent) return;
    if (audioInfo.attempt !== questionState.attempt) return;
    audioReadySent = true;
    if (audioPrepareTimer) {
      clearTimeout(audioPrepareTimer);
      audioPrepareTimer = null;
    }
    if (audioReadyFallbackTimer) {
      clearTimeout(audioReadyFallbackTimer);
      audioReadyFallbackTimer = null;
    }
    listenStatus.textContent = '已进入准备，等待对手…';
    if (questionState.index !== null) {
      send('question:ready', { index: questionState.index, attempt: audioInfo.attempt });
    }
  }

  function beginPlayback() {
    if (!audio || !audioInfo) return;
    const current = audio;
    const generation = audioGeneration;
    if (audioFinished) return;
    if (!audioStarted) {
      try {
        current.currentTime = audioInfo.clipStart;
      } catch {
        // 某些浏览器在元数据就绪前无法设置 currentTime，播放后再尝试。
      }
      audioStarted = true;
    }
    let playResult;
    try {
      playResult = current.play();
    } catch (error) {
      if (error && error.name === 'NotAllowedError') {
        audioStarted = false;
        audioUnlocked = false;
        listenStatus.textContent = '点击右侧按钮播放片段';
        showPlayButton();
      } else {
        handleAudioFailure(generation, error);
      }
      return;
    }
    if (playResult && typeof playResult.catch === 'function') {
      playResult.then(() => {
        if (generation !== audioGeneration) return;
        audioUnlocked = true;
      }).catch((error) => {
        if (generation !== audioGeneration) return;
        if (error && error.name === 'NotAllowedError') {
          audioStarted = false;
          audioUnlocked = false;
          listenStatus.textContent = '点击右侧按钮播放片段';
          showPlayButton();
        } else if (error && error.name !== 'AbortError') {
          handleAudioFailure(generation);
        }
      });
    } else {
      audioUnlocked = true;
    }
  }

  function handleAudioFailure(generation, error) {
    if (generation !== audioGeneration || audioErrorSent) return;
    // 自动播放被拦截不是音源坏了；用户主动点击即可。MEDIA_ERR_ABORTED 也不应换歌。
    if (error && (error.name === 'AbortError' || error.name === 'NotAllowedError' || error.code === 1)) return;
    audioErrorSent = true;
    if (audioPrepareTimer) {
      clearTimeout(audioPrepareTimer);
      audioPrepareTimer = null;
    }
    if (audioReadyFallbackTimer) {
      clearTimeout(audioReadyFallbackTimer);
      audioReadyFallbackTimer = null;
    }
    setEqualizer(false);
    hidePlayButton();
    listenStatus.textContent = '音频准备失败，正在自动重试…';
    send('question:audio_error', {
      index: questionState.index,
      attempt: audioInfo?.attempt ?? questionState.attempt,
      reason: error?.name || error?.message || 'audio_error',
    });
  }

  function prepareAudio(payload) {
    stopAudio();
    const generation = audioGeneration;
    const clipStart = Math.max(0, Number(payload.clipStart) || 0);
    const clipSeconds = Math.max(1, Number(payload.clipSeconds) || 10);
    const attempt = Number.isFinite(Number(payload.attempt)) ? Number(payload.attempt) : questionState.attempt;
    const waitMs = Math.max(1000, Number(payload.waitMs) || 8000);
    audioInfo = {
      index: payload.index,
      attempt,
      clipStart,
      clipEnd: clipStart + clipSeconds,
    };
    listenStatus.textContent = '正在加载试听片段…';
    hidePlayButton();
    setEqualizer(false);

    const element = getAudioElement();
    element.preload = 'auto';
    element.src = payload.audio;
    // 客户端兜底超时：比服务端看门狗略早一点上报，让服务端走自动刷新/重试。
    audioPrepareTimer = setTimeout(() => {
      if (generation !== audioGeneration || audioReadySent) return;
      handleAudioFailure(generation, { name: 'PrepareTimeout', message: `音频 ${waitMs}ms 内未就绪` });
    }, Math.max(500, waitMs - 300));

    element.onloadedmetadata = () => {
      if (generation !== audioGeneration) return;
      const duration = Number(element.duration);
      const minDuration = clipStart + clipSeconds;
      // 客户端最后一道校验：音频总时长必须覆盖 8s 起点 + 10s 片段（约 18s）。
      // 不信任服务端探测的“可访问”，因为试听片段/损坏文件可能只有几秒。
      if (Number.isFinite(duration) && duration > 0 && duration + 0.1 < minDuration) {
        handleAudioFailure(generation, { name: 'DurationTooShort', message: `音频时长 ${duration}s 不足 ${minDuration}s` });
        return;
      }
      try {
        element.currentTime = clipStart;
      } catch {
        // ignore
      }
      markAudioReady();
    };

    element.oncanplay = () => {
      if (generation !== audioGeneration) return;
      markAudioReady();
    };

    element.oncanplaythrough = () => {
      if (generation !== audioGeneration) return;
      markAudioReady();
    };

    element.onplaying = () => {
      if (generation !== audioGeneration) return;
      hidePlayButton();
      setEqualizer(true);
      listenStatus.textContent = '正在播放试听片段…';
    };

    element.onpause = () => {
      if (generation !== audioGeneration) return;
      setEqualizer(false);
    };

    element.ontimeupdate = () => {
      if (generation !== audioGeneration || !audioInfo) return;
      if (element.currentTime >= audioInfo.clipEnd - 0.04) {
        audioFinished = true;
        try {
          element.pause();
        } catch {
          // ignore
        }
        setEqualizer(false);
        listenStatus.textContent = '片段播放完毕，等待揭晓';
      }
    };

    element.onended = () => {
      if (generation !== audioGeneration) return;
      audioFinished = true;
      setEqualizer(false);
      listenStatus.textContent = '片段播放完毕，等待揭晓';
    };

    element.onerror = () => {
      if (generation !== audioGeneration) return;
      handleAudioFailure(generation, element.error);
    };

    // Safari / 微信内置浏览器不会因为 preload="auto" 就提前缓冲新音频，
    // 此时 readyState 会一直停在 0/1，永不触发 canplay。旧逻辑要求 readyState>=3
    // 才发 question:ready，而服务端又要等 ready 才发 question:start，双方死锁。
    // 这里只等一个很短的窗口：能播放就先报 ready；不能预加载也让 play() 去驱动加载，
    // 真正被自动播放策略拦截时由 beginPlayback() 显示“点击播放”按钮。
    const readyFallbackMs = Math.min(700, Math.max(200, Math.floor(waitMs * 0.25)));
    audioReadyFallbackTimer = setTimeout(() => {
      if (generation !== audioGeneration || !audio) return;
      markAudioReady();
    }, readyFallbackMs);
  }

  playBtn.addEventListener('click', () => {
    if (!audio || !audioInfo) return;
    if (audioFinished) {
      audioFinished = false;
      audioStarted = false;
      try {
        audio.currentTime = audioInfo.clipStart;
      } catch {
        // ignore
      }
    }
    beginPlayback();
  });

  /* ---------- 计时 ---------- */

  function stopTimer() {
    if (timerHandle !== null) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function tickTimer() {
    if (questionState.phase !== 'playing') return;
    const now = performance.now();
    const remaining = Math.max(0, questionState.deadlinePerf - now);
    const ratio = questionState.durationMs > 0 ? remaining / questionState.durationMs : 0;
    timerText.textContent = `${(remaining / 1000).toFixed(1)}s`;
    timerBar.style.width = `${Math.max(0, Math.min(100, ratio * 100))}%`;

    if (!questionState.accepting && !questionState.answered && now >= questionState.startPerf) {
      questionState.accepting = true;
      answerStatus.textContent = '请选择一个歌名';
      setOptionsDisabled(false);
    }
    if (remaining <= 0) {
      stopTimer();
      if (!questionState.answered) {
        questionState.accepting = false;
        questionState.answered = true;
        setOptionsDisabled(true);
        answerStatus.textContent = '时间到，等待揭晓…';
      }
      timerText.textContent = '0.0s';
      timerBar.style.width = '0%';
    }
  }

  function startTimer(startPerf, deadlinePerf, durationMs) {
    stopTimer();
    questionState.startPerf = startPerf;
    questionState.deadlinePerf = deadlinePerf;
    questionState.durationMs = durationMs;
    timerText.textContent = `${(durationMs / 1000).toFixed(1)}s`;
    timerBar.style.width = '100%';
    tickTimer();
    timerHandle = setInterval(tickTimer, 50);
  }

  /* ---------- 选项 / 揭晓 ---------- */

  function setOptionsDisabled(disabled) {
    for (const button of optionsEl.querySelectorAll('button.option')) {
      button.disabled = disabled;
    }
  }

  function renderOptions(options) {
    optionsEl.replaceChildren();
    options.forEach((option, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'option';
      button.dataset.optionId = option.id;
      button.dataset.key = String.fromCharCode(65 + index);
      const cover = document.createElement('img');
      cover.className = 'option-cover';
      cover.alt = '';
      cover.loading = 'lazy';
      cover.referrerPolicy = 'no-referrer';
      if (option.cover) {
        cover.src = option.cover;
      } else {
        cover.classList.add('option-cover-empty');
      }
      const copy = document.createElement('span');
      copy.className = 'option-copy';
      const title = document.createElement('strong');
      title.className = 'option-title';
      title.textContent = option.text;
      const artist = document.createElement('small');
      artist.className = 'option-artist';
      artist.textContent = option.artistName || '—';
      copy.append(title, artist);
      button.append(cover, copy);
      button.disabled = true;
      button.addEventListener('click', () => submitAnswer(button));
      optionsEl.appendChild(button);
    });
  }

  function submitAnswer(button) {
    if (questionState.phase !== 'playing' || !questionState.accepting || questionState.answered) return;
    const optionId = button.dataset.optionId;
    if (!optionId) return;
    questionState.accepting = false;
    questionState.answered = true;
    questionState.selectedOptionId = optionId;
    for (const item of optionsEl.querySelectorAll('button.option')) {
      item.disabled = true;
      item.classList.toggle('selected', item === button);
    }
    answerStatus.textContent = '已提交，等待结果…';
    if (!send('answer', { index: questionState.index, optionId })) {
      questionState.accepting = true;
      questionState.answered = false;
      questionState.selectedOptionId = null;
      button.classList.remove('selected');
      setOptionsDisabled(false);
      answerStatus.textContent = '连接已断开，答案未发送';
      showToast('连接已断开，请重新匹配');
    }
  }

  function hideReveal() {
    revealOverlay.classList.add('hidden');
  }

  function handleAnswerResult(payload) {
    if (questionState.index === null || Number(payload.index) !== questionState.index) return;
    if (questionState.phase === 'reveal') return;
    questionState.resultReceived = true;
    const optionId = typeof payload.optionId === 'string' ? payload.optionId : '';
    const chosen = Array.from(optionsEl.querySelectorAll('button.option')).find(
      (button) => button.dataset.optionId === optionId
    );
    const isCorrect = Boolean(payload.correct);
    playSfx(isCorrect ? 'correct' : 'wrong');
    if (chosen) {
      chosen.classList.remove('selected');
      chosen.classList.toggle('correct', isCorrect);
      chosen.classList.toggle('wrong', !isCorrect);
    }
    const delta = Number(payload.delta) || 0;
    if (Number.isFinite(Number(payload.yourScore))) {
      youScore.textContent = String(Number(payload.yourScore));
    }
    const waiting = Boolean(payload.waitingForOpponent);
    if (isCorrect) {
      answerStatus.textContent = `答对了！+${delta} 分${waiting ? '；正确答案稍后揭晓…' : ''}`;
    } else {
      answerStatus.textContent = `答错了，本题 ${delta} 分${waiting ? '；正确答案稍后揭晓…' : ''}`;
    }
  }

  function handleQuestionPrepare(payload) {
    const index = Number(payload.index);
    const total = Number(payload.total);
    const attempt = Number.isFinite(Number(payload.attempt)) ? Number(payload.attempt) : 0;
    if (questionState.index === index && questionState.attempt !== null && attempt < questionState.attempt) return;
    questionState.index = index;
    questionState.attempt = attempt;
    questionState.total = total;
    questionState.phase = 'prepare';
    questionState.accepting = false;
    questionState.answered = false;
    questionState.selectedOptionId = null;
    questionState.correctOptionId = null;
    questionState.resultReceived = false;
    stopTimer();
    hideReveal();
    optionsEl.replaceChildren();
    questionKicker.textContent = `第 ${index + 1} 题`;
    questionProgress.textContent = `第 ${index + 1} / ${total} 题`;
    questionTitle.textContent = '听 10 秒，选出歌名。';
    timerText.textContent = '准备中';
    timerBar.style.width = '100%';
    answerStatus.textContent = '音频准备中…';
    prepareAudio(payload);
  }

  function handleQuestionRetry(payload) {
    const index = Number(payload.index);
    if (questionState.index !== null && index !== questionState.index) return;
    if (Number.isFinite(index)) questionState.index = index;
    if (Number.isFinite(Number(payload.attempt))) questionState.attempt = Number(payload.attempt);
    questionState.phase = 'prepare';
    questionState.accepting = false;
    questionState.answered = false;
    questionState.selectedOptionId = null;
    questionState.correctOptionId = null;
    questionState.resultReceived = false;
    stopTimer();
    hideReveal();
    stopAudio();
    timerText.textContent = '准备中';
    timerBar.style.width = '100%';
    answerStatus.textContent = '音频准备中，正在重新确认…';
    listenStatus.textContent = payload.message || '正在重新确认音频…';
  }

  function handleQuestionStart(payload) {
    const index = Number(payload.index);
    const total = Number(payload.total);
    const durationMs = Math.max(1000, Number(payload.durationMs) || 10000);
    const attempt = Number.isFinite(Number(payload.attempt)) ? Number(payload.attempt) : questionState.attempt;
    if (questionState.index === index && questionState.attempt !== null && attempt !== questionState.attempt) return;
    if (questionState.index === index) questionState.attempt = attempt;
    questionState.index = index;
    questionState.total = total;
    questionState.phase = 'playing';
    questionState.accepting = false;
    questionState.answered = false;
    questionState.selectedOptionId = null;
    questionState.correctOptionId = null;
    questionState.resultReceived = false;
    hideReveal();
    questionKicker.textContent = `第 ${index + 1} 题`;
    questionProgress.textContent = `第 ${index + 1} / ${total} 题`;
    questionTitle.textContent = '听 10 秒，选出歌名。';
    renderOptions(Array.isArray(payload.options) ? payload.options : []);
    answerStatus.textContent = '准备作答…';
    const receivedPerf = performance.now();
    // 服务端在发送 question:start 前 300ms 设定 startAt，这里用本地时钟重建同一时间轴。
    const localStartPerf = receivedPerf + 300;
    startTimer(localStartPerf, localStartPerf + durationMs, durationMs);
    // 等双方音频就绪后服务端才发 question:start；到本地起跑点再播放，避免先听到音频。
    if (audioPlayTimer) clearTimeout(audioPlayTimer);
    audioPlayTimer = setTimeout(() => {
      audioPlayTimer = null;
      if (questionState.phase !== 'playing' || questionState.index !== index) return;
      if (questionState.attempt !== attempt) return;
      beginPlayback();
    }, 300);
  }

  function handleReveal(payload) {
    if (questionState.index !== null && Number(payload.index) !== questionState.index) return;
    questionState.phase = 'reveal';
    questionState.accepting = false;
    questionState.answered = true;
    questionState.correctOptionId = payload.correctOptionId;
    stopTimer();
    timerText.textContent = '已揭晓';
    timerBar.style.width = '0%';
    stopAudio();
    listenStatus.textContent = '本题已揭晓';
    for (const button of optionsEl.querySelectorAll('button.option')) {
      button.disabled = true;
      button.classList.remove('selected');
      const optionId = button.dataset.optionId;
      const isCorrect = optionId === payload.correctOptionId;
      const isYourWrong = optionId === payload.yourChoice && !isCorrect;
      button.classList.toggle('correct', isCorrect);
      button.classList.toggle('wrong', isYourWrong);
      button.classList.toggle('dim', !isCorrect && !isYourWrong);
    }
    answerStatus.textContent = payload.youCorrect ? '答对了，漂亮。' : '这题没答对，看下一题。';
    revealSong.textContent = payload.correctText || payload.song?.name || '—';
    revealArtist.textContent = payload.song?.artistName || '—';
    revealYou.textContent = `你 +${payload.yourDelta}`;
    revealOpp.textContent = `对手 +${payload.opponentDelta}`;
    const isLastQuestion = Number(payload.index) + 1 >= Number(payload.total);
    revealNext.textContent = payload.timedOut
      ? (isLastQuestion ? '时间到，正在结算…' : '时间到，下一题马上开始')
      : (isLastQuestion ? '正在结算…' : '下一题马上开始');
    youScore.textContent = String(payload.yourScore);
    oppScore.textContent = String(payload.opponentScore);
    revealOverlay.classList.remove('hidden');
  }

  /* ---------- 对局 / 结算 ---------- */

  function clearChat() {
    chatMessages.replaceChildren();
    chatCount = 0;
    lastChatSentAt = 0;
    const empty = document.createElement('div');
    empty.className = 'chat-empty';
    empty.textContent = '对局中可以简单聊两句，请文明交流。';
    chatMessages.appendChild(empty);
  }

  function appendChat(payload) {
    const placeholder = chatMessages.querySelector('.chat-empty');
    if (placeholder) placeholder.remove();
    const bubble = document.createElement('div');
    bubble.className = `chat-msg${payload.from === 'you' ? ' you' : ''}`;
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = payload.from === 'you' ? '你' : opponentName || '对手';
    bubble.appendChild(who);
    bubble.appendChild(document.createTextNode(String(payload.text ?? '')));
    chatMessages.appendChild(bubble);
    chatCount += 1;
    while (chatCount > 120) {
      const first = chatMessages.firstElementChild;
      if (!first) break;
      first.remove();
      chatCount -= 1;
    }
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function appendChatSystem(text) {
    const placeholder = chatMessages.querySelector('.chat-empty');
    if (placeholder) placeholder.remove();
    const notice = document.createElement('div');
    notice.className = 'chat-system';
    notice.textContent = text;
    chatMessages.appendChild(notice);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function setChatAvailability(open, placeholder = '', hint = '') {
    const available = Boolean(open);
    chatInput.disabled = !available;
    chatSubmitBtn.disabled = !available;
    chatForm.classList.toggle('chat-disabled', !available);
    chatInput.placeholder = placeholder || (available ? '发送一条弹幕…' : '聊天已关闭');
    if (hint) chatHint.textContent = hint;
  }

  function resetPostgameState() {
    resetRematchInvite();
    inPostgame = false;
    postgameChatAvailable = false;
    postgameRematchAvailable = false;
    postgameStarting = false;
    postgameRoomClosed = false;
    hideResultOverlay();
    setChatAvailability(false, '聊天已关闭', '每 2 秒 1 条 · 最多 100 字');
    updatePostgameUi();
  }

  function hideResultOverlay() {
    resultOverlay.classList.add('hidden');
    showResultBtn.classList.add('hidden');
  }

  function hideOpponentFriendPopover() {
    oppFriendPopover.classList.add('hidden');
    oppAvatarBtn.setAttribute('aria-expanded', 'false');
  }

  function renderOpponentFriendPopover() {
    const name = opponentName || '对手';
    const initial = initialOf(name);
    oppAvatar.textContent = initial;
    oppFriendPopoverAvatar.textContent = initial;
    oppFriendPopoverName.textContent = name;
    let relation = '对手';
    let hint = '添加好友后，可以邀请对方一起对战。';
    let label = '添加好友';
    let disabled = false;
    if (opponentIsBot) {
      if (opponentRelationship === 'bot-pending') {
        hint = '好友申请已发送，等待对方验证。';
        label = '等待验证';
        disabled = true;
      } else {
        hint = '点击添加好友，对方验证通过后会出现在好友列表。';
      }
    } else if (opponentRelationship === 'friend') {
      relation = '已是好友';
      hint = '你们已经是好友，本局结束后可以继续聊天或邀请再来一局。';
      label = '已是好友';
      disabled = true;
    } else if (opponentRelationship === 'outgoing') {
      relation = '申请已发送';
      hint = '好友申请已发送，等待对方回应。';
      label = '等待验证';
      disabled = true;
    } else if (opponentRelationship === 'incoming') {
      relation = '对方想加你为好友';
      hint = '同意后即可在好友列表中看到对方。';
      label = '同意好友申请';
      disabled = opponentFriendBusy;
    } else if (opponentRelationship === 'unknown') {
      hint = '正在读取好友关系…';
      label = '读取中…';
      disabled = true;
    } else if (opponentRelationship === 'self') {
      relation = '自己';
      hint = '这是你自己的资料。';
      disabled = true;
    } else {
      label = opponentFriendBusy ? '发送中…' : '添加好友';
      disabled = opponentFriendBusy;
    }
    oppFriendPopoverRelation.textContent = relation;
    oppFriendPopoverHint.textContent = hint;
    oppFriendActionBtn.textContent = label;
    oppFriendActionBtn.disabled = disabled;
  }

  async function refreshOpponentRelationship() {
    if (!currentUser || !opponentId || opponentIsBot) return;
    const targetId = Number(opponentId);
    const seq = ++opponentRelationshipSeq;
    try {
      const data = await apiRequest(`/api/users/${encodeURIComponent(targetId)}`);
      if (seq !== opponentRelationshipSeq || Number(opponentId) !== targetId) return;
      opponentRelationship = data.relationship || 'none';
      renderOpponentFriendPopover();
    } catch (error) {
      if (seq !== opponentRelationshipSeq) return;
      if (opponentRelationship === 'unknown') opponentRelationship = 'none';
      renderOpponentFriendPopover();
      if (error?.status === 401) return;
    }
  }

  function toggleOpponentFriendPopover() {
    if (oppFriendPopover.classList.contains('hidden')) {
      oppFriendPopover.classList.remove('hidden');
      oppAvatarBtn.setAttribute('aria-expanded', 'true');
      renderOpponentFriendPopover();
      if (!opponentIsBot && opponentId) void refreshOpponentRelationship();
    } else {
      hideOpponentFriendPopover();
    }
  }

  async function handleOpponentFriendAction() {
    if (opponentFriendBusy) return;
    if (opponentIsBot) {
      if (opponentRelationship !== 'bot-pending') {
        opponentRelationship = 'bot-pending';
        renderOpponentFriendPopover();
        showToast('好友申请已发送，等待对方验证');
      }
      return;
    }
    if (!opponentId) return;
    if (opponentRelationship === 'unknown') {
      await refreshOpponentRelationship();
      return;
    }
    if (opponentRelationship === 'none') {
      opponentFriendBusy = true;
      renderOpponentFriendPopover();
      try {
        const data = await apiRequest('/api/friends/requests', {
          method: 'POST',
          body: { userId: Number(opponentId) },
        });
        opponentRelationship = data.autoAccepted ? 'friend' : 'outgoing';
        showToast(data.autoAccepted ? '你们已成为好友' : '好友申请已发送，等待对方验证');
        scheduleSocialRefresh(0);
      } catch (error) {
        showToast(error?.message || '发送好友申请失败');
        if (error?.status === 409) void refreshOpponentRelationship();
      } finally {
        opponentFriendBusy = false;
        renderOpponentFriendPopover();
      }
      return;
    }
    if (opponentRelationship === 'incoming') {
      opponentFriendBusy = true;
      renderOpponentFriendPopover();
      try {
        const data = await apiRequest('/api/friends');
        const incoming = Array.isArray(data.incoming)
          ? data.incoming.find((request) => Number(request.user?.id) === Number(opponentId))
          : null;
        if (!incoming) throw new Error('好友申请已失效');
        await apiRequest(`/api/friends/requests/${incoming.id}/accept`, { method: 'POST' });
        opponentRelationship = 'friend';
        showToast('你们已成为好友');
        scheduleSocialRefresh(0);
      } catch (error) {
        showToast(error?.message || '操作失败，请稍后重试');
        void refreshOpponentRelationship();
      } finally {
        opponentFriendBusy = false;
        renderOpponentFriendPopover();
      }
    }
  }

  function updateAgainButton() {
    if (!againBtn) return;
    if (!inPostgame) {
      againBtn.disabled = false;
      againBtn.textContent = '再来一局';
      return;
    }
    if (postgameStarting) {
      againBtn.disabled = true;
      againBtn.textContent = '正在准备下一局…';
      return;
    }
    if (!postgameRematchAvailable) {
      againBtn.disabled = false;
      againBtn.textContent = '再来一局';
      return;
    }
    const role = rematchInvite?.role || '';
    if (role === 'received') {
      againBtn.disabled = false;
      againBtn.textContent = '接受再战';
    } else if (role === 'sent') {
      againBtn.disabled = true;
      againBtn.textContent = '等待对方接受…';
    } else if (role === 'sending') {
      againBtn.disabled = true;
      againBtn.textContent = '发送邀请中…';
    } else if (role === 'accepting' || role === 'starting') {
      againBtn.disabled = true;
      againBtn.textContent = '正在准备下一局…';
    } else if (role === 'declining') {
      againBtn.disabled = true;
      againBtn.textContent = '已拒绝邀请';
    } else {
      againBtn.disabled = false;
      againBtn.textContent = '再来一局';
    }
  }

  function updateResultRoomHint() {
    if (!resultRoomHint) return;
    if (!inPostgame) {
      resultRoomHint.textContent = '本局已结束，可点击「再来一局」重新匹配。';
    } else if (postgameRoomClosed || !postgameChatAvailable) {
      resultRoomHint.textContent = '对方已离开，仅可查看聊天记录；可点击「再来一局」重新匹配。';
    } else if (postgameRematchAvailable) {
      resultRoomHint.textContent = '双方都还在房间，可以继续聊天，也可以邀请对方再来一局。';
    } else {
      resultRoomHint.textContent = '本局已结束，可点击「再来一局」重新匹配。';
    }
  }

  function updatePostgameUi() {
    updateAgainButton();
    updateResultRoomHint();
    const canViewHistory = inPostgame;
    resultChatBtn.classList.toggle('hidden', !canViewHistory);
    resultChatBtn.textContent = postgameChatAvailable ? '去聊天 ✕' : '查看聊天记录';
    resultChatBtn.setAttribute('aria-label', postgameChatAvailable ? '收起结算并继续聊天' : '收起结算并查看聊天记录');
    const canViewResult = questionState.phase === 'ended' && document.body.dataset.screen === 'game';
    showResultBtn.classList.toggle('hidden', !(canViewResult && resultOverlay.classList.contains('hidden')));
  }

  function showResultOverlay() {
    resultOverlay.classList.remove('hidden');
    showResultBtn.classList.add('hidden');
    updatePostgameUi();
  }

  function closeResultOverlay() {
    if (!inPostgame) return;
    resultOverlay.classList.add('hidden');
    updatePostgameUi();
  }

  function resetRematchInvite() {
    if (rematchTicker) {
      clearInterval(rematchTicker);
      rematchTicker = null;
    }
    rematchInvite = null;
    rematchBanner.classList.add('hidden');
    updateAgainButton();
  }

  function rematchSecondsLeft() {
    if (!rematchInvite) return 0;
    return Math.max(0, Math.ceil(((Number(rematchInvite.expiresAt) || 0) - Date.now()) / 1000));
  }

  function updateRematchUi() {
    const role = rematchInvite?.role || '';
    if (!rematchInvite || !inPostgame) {
      rematchBanner.classList.add('hidden');
      updateAgainButton();
      return;
    }
    rematchBanner.classList.remove('hidden');
    rematchAcceptBtn.classList.add('hidden');
    rematchDeclineBtn.classList.add('hidden');
    rematchCancelBtn.classList.add('hidden');
    let text = '';
    let countdown = '';
    if (role === 'sending') {
      text = '正在发送再战邀请…';
    } else if (role === 'sent') {
      text = '已邀请对手再来一局';
      countdown = `剩 ${rematchSecondsLeft()}s`;
      rematchCancelBtn.classList.remove('hidden');
    } else if (role === 'received') {
      text = '对手邀请你再来一局';
      countdown = `剩 ${rematchSecondsLeft()}s`;
      rematchAcceptBtn.classList.remove('hidden');
      rematchDeclineBtn.classList.remove('hidden');
    } else if (role === 'accepting' || role === 'starting') {
      text = '正在进入下一局…';
    } else if (role === 'declining') {
      text = '已拒绝再战邀请';
    }
    rematchBannerText.textContent = text;
    rematchCountdown.textContent = countdown;
    rematchCancelBtn.disabled = role !== 'sent';
    rematchAcceptBtn.disabled = role !== 'received';
    rematchDeclineBtn.disabled = role !== 'received';
    updateAgainButton();
  }

  function startRematchTicker() {
    if (rematchTicker) clearInterval(rematchTicker);
    rematchTicker = setInterval(() => {
      if (!rematchInvite) {
        clearInterval(rematchTicker);
        rematchTicker = null;
        return;
      }
      if (Date.now() > (Number(rematchInvite.expiresAt) || 0) + 2000) {
        const role = rematchInvite.role;
        resetRematchInvite();
        if (role === 'sent' || role === 'received') showToast('再战邀请已过期，可以重新邀请');
        updatePostgameUi();
        return;
      }
      updateRematchUi();
    }, 250);
  }

  function respondRematch(accept) {
    if (!rematchInvite || rematchInvite.role !== 'received') return;
    if (!send('rematch:respond', { accept: Boolean(accept) })) {
      showToast('连接已断开，无法回应再战邀请');
      return;
    }
    rematchInvite.role = accept ? 'accepting' : 'declining';
    updateRematchUi();
  }

  function handleRematchSent(payload) {
    if (!inPostgame) return;
    rematchInvite = { role: 'sent', expiresAt: Number(payload.expiresAt) || Date.now() + 30000 };
    updateRematchUi();
    startRematchTicker();
  }

  function handleRematchInvited(payload) {
    if (!inPostgame) return;
    if (opponentId && payload.fromId != null && Number(payload.fromId) !== Number(opponentId)) return;
    if (rematchInvite?.role === 'sending' || rematchInvite?.role === 'sent') return;
    rematchInvite = { role: 'received', expiresAt: Number(payload.expiresAt) || Date.now() + 30000 };
    updateRematchUi();
    startRematchTicker();
    showToast('对手邀请你再来一局');
  }

  function handleRematchDeclined() {
    const role = rematchInvite?.role;
    resetRematchInvite();
    updatePostgameUi();
    showToast(role === 'declining' ? '已拒绝再战邀请' : '对方拒绝了再战邀请');
  }

  function handleRematchCancelled() {
    const role = rematchInvite?.role;
    resetRematchInvite();
    updatePostgameUi();
    showToast(role === 'sent' || role === 'sending' ? '已取消再战邀请' : '对方取消了再战邀请');
  }

  function handleRematchExpired() {
    resetRematchInvite();
    updatePostgameUi();
    showToast('再战邀请已过期，可以重新邀请');
  }

  function handleRematchStarted(payload) {
    resetPostgameState();
    lastResult = null;
    stopTimer();
    stopAudio();
    hideReveal();
    questionState.phase = 'waiting';
    questionState.index = null;
    questionState.total = Number(payload.total) || 10;
    questionState.accepting = false;
    questionState.answered = false;
    opponentName = opponentName || '对手';
    youName.textContent = currentUser?.nickname || profile?.nickname || '你';
    oppName.textContent = opponentName;
    youScore.textContent = '0';
    oppScore.textContent = '0';
    questionKicker.textContent = '第 1 题';
    questionProgress.textContent = `第 1 / ${questionState.total} 题`;
    questionTitle.textContent = '听 10 秒，选出歌名。';
    timerText.textContent = '准备中';
    timerBar.style.width = '100%';
    optionsEl.replaceChildren();
    answerStatus.textContent = '';
    listenStatus.textContent = '正在准备音频…';
    hidePlayButton();
    setEqualizer(false);
    clearChat();
    setChatAvailability(true, '发送一条弹幕…', '每 2 秒 1 条 · 最多 100 字');
    showScreen('game');
    setConn('busy', '已连接 · 对局中');
    updatePostgameUi();
  }

  function handleRematchError(code, message) {
    showToast(message);
    if (code === 'REMATCH_STARTING') {
      postgameStarting = true;
      if (rematchInvite) rematchInvite.role = 'starting';
      updateRematchUi();
      return;
    }
    postgameStarting = false;
    resetRematchInvite();
    updatePostgameUi();
  }

  function handlePostgameClosed(payload) {
    if (!inPostgame) return;
    const hadChat = postgameChatAvailable;
    postgameChatAvailable = false;
    postgameRematchAvailable = false;
    postgameRoomClosed = true;
    postgameStarting = false;
    resetRematchInvite();
    setChatAvailability(false, '对方已离开，仅可查看聊天记录', '仅可查看聊天记录');
    if (document.body.dataset.screen === 'game') {
      appendChatSystem('对方已离开，仅可查看聊天记录。');
      if (hadChat) showToast('对方已离开，仅可查看聊天记录');
      // 保留当前界面：不自动弹结算，聊天记录和结算入口仍然可用。
    }
    updatePostgameUi();
  }

  function handlePostgameExpired(payload) {
    if (!inPostgame) return;
    const wasGame = document.body.dataset.screen === 'game';
    resetPostgameState();
    if (wasGame) {
      goHome();
      showToast(payload?.reason === 'idle_timeout' ? '房间空闲超时，已自动关闭' : '房间已关闭');
    }
  }

  function handleMatchFound(payload) {
    clearInvites();
    if (location.pathname !== '/') history.replaceState({}, '', '/');
    stopTimer();
    stopAudio();
    hideReveal();
    questionState.phase = 'waiting';
    questionState.index = null;
    questionState.total = Number(payload.total) || 10;
    questionState.accepting = false;
    questionState.answered = false;
    opponentName = payload.opponent?.nickname || '对手';
    opponentGender = typeof payload.opponent?.gender === 'string' ? payload.opponent.gender : '';
    opponentWechat = typeof payload.opponent?.wechat === 'string' ? payload.opponent.wechat.trim() : '';
    opponentId = payload.opponentId != null && Number.isFinite(Number(payload.opponentId))
      ? Number(payload.opponentId)
      : null;
    opponentIsBot = Boolean(payload.opponentIsBot);
    opponentRelationship = opponentIsBot ? 'bot' : 'unknown';
    opponentFriendBusy = false;
    opponentRelationshipSeq += 1;
    hideOpponentFriendPopover();
    resetPostgameState();
    lastResult = null;
    youName.textContent = currentUser?.nickname || profile?.nickname || '你';
    oppName.textContent = opponentName;
    youMeta.textContent = `${currentUser?.age ?? '—'} 岁 · ${currentUser?.gender || '—'} · ${currentUser?.region || '未知'}`;
    oppMeta.textContent = `${Number(payload.opponent?.age) || '—'} 岁 · ${opponentGender || '—'} · ${payload.opponent?.region || '未知'}`;
    setWechatLine(youWechatLine, youWechat, currentUser?.wechat || '');
    setWechatLine(oppWechatLine, oppWechat, opponentWechat);
    youScore.textContent = '0';
    oppScore.textContent = '0';
    questionKicker.textContent = '第 1 题';
    questionProgress.textContent = `第 1 / ${questionState.total} 题`;
    questionTitle.textContent = '听 10 秒，选出歌名。';
    timerText.textContent = '准备中';
    timerBar.style.width = '100%';
    optionsEl.replaceChildren();
    answerStatus.textContent = '';
    listenStatus.textContent = '正在准备音频…';
    hidePlayButton();
    setEqualizer(false);
    clearChat();
    showScreen('game');
    setConn('busy', '已连接 · 对局中');
    playSfx('match');
    setChatAvailability(true, '发送一条弹幕…', '每 2 秒 1 条 · 最多 100 字');
    renderOpponentFriendPopover();
    updatePostgameUi();
  }

  function renderResult(payload) {
    const yourScore = Number(payload.yourScore) || 0;
    const oppScore = Number(payload.opponentScore) || 0;
    const summary = Array.isArray(payload.summary) ? payload.summary : [];
    const yourCorrect = summary.filter((item) => item.youCorrect).length;
    const oppCorrect = summary.filter((item) => item.opponentCorrect).length;
    resultYouScore.textContent = String(yourScore);
    resultOppScore.textContent = String(oppScore);
    resultYouName.textContent = currentUser?.nickname || profile?.nickname || '你';
    resultOppName.textContent = opponentName || '对手';
    setWechatLine(resultYouWechatLine, resultYouWechat, currentUser?.wechat || '');
    setWechatLine(resultWechatLine, resultWechat, opponentWechat);
    if (payload.winner === 'you') resultTitle.textContent = '这局你赢了。';
    else if (payload.winner === 'opponent') resultTitle.textContent = '这局惜败。';
    else resultTitle.textContent = '势均力敌。';
    resultSub.textContent = `共 ${Number(payload.total) || summary.length} 题 · 你答对 ${yourCorrect} 题，对手答对 ${oppCorrect} 题 · 先答对 +10，后答对 +6`;
    resultSummary.replaceChildren();
    for (const entry of summary) {
      const row = document.createElement('div');
      row.className = 'summary-row';

      const idx = document.createElement('span');
      idx.className = 'idx';
      idx.textContent = String(entry.index).padStart(2, '0');

      const song = document.createElement('div');
      song.className = 'song';
      const songName = document.createElement('strong');
      songName.textContent = entry.song?.name || '—';
      const artist = document.createElement('span');
      artist.textContent = entry.song?.artistName || '—';
      song.append(songName, artist);

      const yourDelta = document.createElement('span');
      yourDelta.className = `delta ${entry.yourDelta > 0 ? 'plus' : 'zero'}`;
      yourDelta.textContent = entry.yourDelta > 0 ? `+${entry.yourDelta}` : '0';
      yourDelta.title = '你的得分';

      const oppDelta = document.createElement('span');
      oppDelta.className = `delta ${entry.opponentDelta > 0 ? 'plus' : 'zero'}`;
      oppDelta.textContent = entry.opponentDelta > 0 ? `+${entry.opponentDelta}` : '0';
      oppDelta.title = '对手的得分';

      row.append(idx, song, yourDelta, oppDelta);
      resultSummary.appendChild(row);
    }
    if (summary.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'summary-row';
      empty.textContent = '本局没有题目记录。';
      resultSummary.appendChild(empty);
    }
  }

  function handleGameEnd(payload) {
    questionState.phase = 'ended';
    questionState.accepting = false;
    stopTimer();
    stopAudio();
    hideReveal();
    hideOpponentFriendPopover();
    inPostgame = Boolean(payload.postgame);
    postgameChatAvailable = Boolean(payload.chatAvailable);
    postgameRematchAvailable = Boolean(payload.rematchAvailable);
    postgameStarting = false;
    postgameRoomClosed = false;
    if (payload.opponentId != null && Number.isFinite(Number(payload.opponentId))) {
      opponentId = Number(payload.opponentId);
    }
    if (typeof payload.opponentIsBot === 'boolean') opponentIsBot = payload.opponentIsBot;
    if (opponentIsBot && opponentRelationship !== 'bot-pending') opponentRelationship = 'bot';
    resetRematchInvite();
    lastResult = payload;
    renderResult(payload);
    showScreen('game');
    resultOverlay.classList.remove('hidden');
    showResultBtn.classList.add('hidden');
    if (postgameChatAvailable) {
      setChatAvailability(true, '对局结束，继续聊两句吧…', '赛后继续聊 · 每 2 秒 1 条 · 最多 100 字');
    } else {
      const placeholder = inPostgame ? '对方已离开，仅可查看聊天记录' : '本局聊天已结束';
      const hint = inPostgame ? '仅可查看聊天记录' : '本局聊天已结束';
      setChatAvailability(false, placeholder, hint);
    }
    updatePostgameUi();
    setConn('online', '已连接 · 对局结束');
    if (payload.winner === 'you') playSfx('win');
    else if (payload.winner === 'opponent') playSfx('lose');
    else playSfx('confirm');
    updateStartButton();
    refreshMe().catch(() => {});
  }

  function handleOpponentLeft(payload) {
    stopTimer();
    stopAudio();
    hideReveal();
    hideOpponentFriendPopover();
    resetPostgameState();
    setChatAvailability(false, '对手已离开，聊天已关闭', '本局聊天已结束');
    questionState.phase = 'ended';
    questionState.accepting = false;
    showNotice('对手离开了', payload.message || '对手已离开，本局结束。', [
      { label: '再来一局', primary: true, onClick: () => requestAgain() },
      { label: '返回首页', onClick: () => goHome() },
    ]);
  }

  async function requestAgain() {
    if (!currentUser) {
      goHome();
      return;
    }
    if (!verified) {
      goHome();
      resetVerification();
      showToast('人机校验已过期，请重新校验');
      return;
    }
    if (inPostgame) {
      if (ws && ws.readyState === WS_OPEN) send('postgame:leave', {});
      resetPostgameState();
    }
    hideResultOverlay();
    await startMatching();
  }

  async function handleAgainClick() {
    if (!inPostgame) {
      await requestAgain();
      return;
    }
    if (postgameStarting || rematchInvite?.role === 'sending' || rematchInvite?.role === 'accepting' || rematchInvite?.role === 'declining') return;
    if (postgameRematchAvailable) {
      if (rematchInvite?.role === 'received') {
        respondRematch(true);
        return;
      }
      if (rematchInvite?.role === 'sent') return;
      if (!send('rematch:invite', {})) {
        showToast('连接已断开，无法发送再战邀请');
        return;
      }
      rematchInvite = { role: 'sending', expiresAt: Date.now() + 30000 };
      updateRematchUi();
      return;
    }
    await requestAgain();
  }

  againBtn.addEventListener('click', () => { void handleAgainClick(); });
  resultChatBtn.addEventListener('click', closeResultOverlay);
  showResultBtn.addEventListener('click', showResultOverlay);
  rematchAcceptBtn.addEventListener('click', () => respondRematch(true));
  rematchDeclineBtn.addEventListener('click', () => respondRematch(false));
  rematchCancelBtn.addEventListener('click', () => {
    if (!rematchInvite || rematchInvite.role !== 'sent') return;
    if (!send('rematch:cancel', {})) showToast('连接已断开，无法取消邀请');
  });
  oppAvatarBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleOpponentFriendPopover();
  });
  oppFriendCloseBtn.addEventListener('click', hideOpponentFriendPopover);
  oppFriendActionBtn.addEventListener('click', () => { void handleOpponentFriendAction(); });
  document.addEventListener('click', (event) => {
    if (oppFriendPopover.classList.contains('hidden')) return;
    const target = event.target;
    if (target instanceof Element && (target.closest('#opp-friend-popover') || target.closest('#opp-avatar-btn'))) return;
    hideOpponentFriendPopover();
  });
  homeBtn.addEventListener('click', () => goHome());

  /* ---------- 聊天 ---------- */

  chatForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;
    if (Array.from(text).length > 100) {
      showToast('聊天最多 100 个字符');
      return;
    }
    const now = Date.now();
    if (lastChatSentAt && now - lastChatSentAt < 2000) {
      showToast('发送太快，请稍后再试');
      return;
    }
    if (!send('chat:send', { text })) {
      showToast('连接已断开，消息未发送');
      return;
    }
    lastChatSentAt = now;
    chatInput.value = '';
  });

  /* ---------- 分享海报 ---------- */

  const SHARE_FONT = '"Fusion Pixel", "Microsoft YaHei", "PingFang SC", sans-serif';

  function setCanvasFont(ctx, size, weight = 700) {
    ctx.font = `${weight} ${size}px ${SHARE_FONT}`;
  }

  function drawShareText(ctx, text, x, y, options = {}) {
    const {
      size = 32,
      weight = 700,
      color = '#f4f0ff',
      align = 'left',
      maxWidth = 0,
      shadow = false,
    } = options;
    let fontSize = size;
    setCanvasFont(ctx, fontSize, weight);
    if (maxWidth) {
      while (fontSize > 12 && ctx.measureText(text).width > maxWidth) {
        fontSize -= 2;
        setCanvasFont(ctx, fontSize, weight);
      }
    }
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    if (shadow) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
      ctx.fillText(text, x + 5, y + 5);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function loadShareImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('二维码图片加载失败'));
      image.src = src;
    });
  }

  function renderShareCanvas(qrImage, siteUrl) {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#08040f';
    ctx.fillRect(0, 0, 900, 1200);
    ctx.strokeStyle = 'rgba(167, 123, 255, 0.11)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= 900; x += 45) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 1200);
      ctx.stroke();
    }
    for (let y = 0; y <= 1200; y += 45) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(900, y);
      ctx.stroke();
    }

    ctx.fillStyle = '#d7ff3f';
    ctx.fillRect(0, 0, 900, 64);
    drawShareText(ctx, 'UDGLINK // FREQUENCY DUEL', 40, 42, { size: 24, color: '#0a0614' });
    drawShareText(ctx, '2000.∞', 860, 42, { size: 24, color: '#0a0614', align: 'right' });

    drawShareText(ctx, lastResult ? '听歌抢答 · 战绩海报' : '听歌抢答 · 双人实时对战', 60, 140, {
      size: 26,
      color: '#5cf2ff',
      maxWidth: 780,
    });

    const hasResult = Boolean(lastResult);
    const winner = lastResult?.winner;
    const headline = hasResult
      ? winner === 'you' ? '这局你赢了。' : winner === 'opponent' ? '这局惜败。' : '势均力敌。'
      : '来听歌抢答。';
    drawShareText(ctx, headline, 60, 260, {
      size: 86,
      color: '#d7ff3f',
      maxWidth: 780,
      shadow: true,
    });

    const summary = Array.isArray(lastResult?.summary) ? lastResult.summary : [];
    const yourCorrect = summary.filter((item) => item.youCorrect).length;
    const oppCorrect = summary.filter((item) => item.opponentCorrect).length;
    const subline = hasResult
      ? `共 ${Number(lastResult?.total) || summary.length} 题 · 你答对 ${yourCorrect} 题 · 对手答对 ${oppCorrect} 题`
      : '10 首歌 · 每题 10 秒 · 先答对 +10 / 后答对 +6';
    drawShareText(ctx, subline, 60, 322, {
      size: 28,
      color: '#f4f0ff',
      weight: 400,
      maxWidth: 780,
    });

    if (hasResult) {
      ctx.fillStyle = '#130a26';
      ctx.fillRect(60, 360, 780, 240);
      ctx.strokeStyle = '#a77bff';
      ctx.lineWidth = 4;
      ctx.strokeRect(60, 360, 780, 240);
      ctx.fillStyle = '#d7ff3f';
      ctx.fillRect(60, 360, 780, 8);

      drawShareText(ctx, '你', 190, 415, { size: 26, color: '#5cf2ff', align: 'center' });
      drawShareText(ctx, profile?.nickname || '你', 190, 450, {
        size: 24,
        align: 'center',
        maxWidth: 240,
      });
      drawShareText(ctx, String(Number(lastResult?.yourScore) || 0), 190, 575, {
        size: 100,
        color: '#d7ff3f',
        align: 'center',
      });
      drawShareText(ctx, ':', 450, 545, { size: 72, align: 'center' });
      drawShareText(ctx, '对手', 710, 415, { size: 26, color: '#ff7ad9', align: 'center' });
      drawShareText(ctx, opponentName || '对手', 710, 450, {
        size: 24,
        align: 'center',
        maxWidth: 240,
      });
      drawShareText(ctx, String(Number(lastResult?.opponentScore) || 0), 710, 575, {
        size: 100,
        color: '#ff7ad9',
        align: 'center',
      });
    } else {
      const features = [['10', '题一局'], ['10s', '每题限时'], ['+10', '先答对']];
      features.forEach(([big, small], index) => {
        const x = 60 + index * 270;
        const y = 380;
        const w = 240;
        const h = 170;
        ctx.fillStyle = '#130a26';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = '#5a3b8f';
        ctx.lineWidth = 4;
        ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = '#d7ff3f';
        ctx.fillRect(x, y, w, 8);
        drawShareText(ctx, big, x + w / 2, y + 96, {
          size: 64,
          color: '#d7ff3f',
          align: 'center',
        });
        drawShareText(ctx, small, x + w / 2, y + 140, {
          size: 24,
          color: '#f4f0ff',
          align: 'center',
          weight: 400,
        });
      });
    }

    const qrHeadingY = hasResult ? 668 : 635;
    drawShareText(ctx, '扫码来战，下一局见。', 450, qrHeadingY, {
      size: 44,
      align: 'center',
      maxWidth: 780,
      shadow: true,
    });
    drawShareText(ctx, '手机扫码 · 打开本站首页', 450, qrHeadingY + 40, {
      size: 24,
      color: '#5cf2ff',
      align: 'center',
      weight: 400,
    });

    const qrSize = 330;
    const qrX = (900 - qrSize) / 2;
    const qrY = hasResult ? 745 : 710;
    ctx.fillStyle = '#f4f0ff';
    ctx.fillRect(qrX - 12, qrY - 12, qrSize + 24, qrSize + 24);
    ctx.fillStyle = '#0a0614';
    ctx.fillRect(qrX - 6, qrY - 6, qrSize + 12, qrSize + 12);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrImage, qrX, qrY, qrSize, qrSize);

    drawShareText(ctx, siteUrl, 450, hasResult ? 1128 : 1105, {
      size: 24,
      color: '#a77bff',
      align: 'center',
      weight: 400,
      maxWidth: 780,
    });
    drawShareText(ctx, 'UDGLINK RADIO 2000 · 听歌抢答', 450, hasResult ? 1170 : 1155, {
      size: 18,
      color: '#8b82a8',
      align: 'center',
      weight: 400,
    });

    ctx.fillStyle = '#d7ff3f';
    ctx.fillRect(42, 340, 10, 10);
    ctx.fillStyle = '#ff7ad9';
    ctx.fillRect(848, 340, 10, 10);
    return canvas;
  }

  async function generateSharePoster() {
    const requestId = ++shareRequestId;
    try {
      if (!shareInfo) {
        const response = await fetch('/api/share', { cache: 'no-store' });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.ok || !data.qr) {
          throw new Error(data.error || '生成二维码失败');
        }
        shareInfo = data;
      }
      const [qrImage] = await Promise.all([
        loadShareImage(shareInfo.qr),
        document.fonts?.ready || Promise.resolve(),
      ]);
      if (requestId !== shareRequestId) return;
      const canvas = renderShareCanvas(qrImage, shareInfo.url);
      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((result) => {
          if (result) resolve(result);
          else reject(new Error('生成图片失败'));
        }, 'image/png');
      });
      if (requestId !== shareRequestId) return;
      if (sharePosterUrl) URL.revokeObjectURL(sharePosterUrl);
      sharePosterBlob = blob;
      sharePosterUrl = URL.createObjectURL(blob);
      shareImage.src = sharePosterUrl;
      shareLoading.classList.add('hidden');
      shareSaveBtn.disabled = false;
    } catch (error) {
      if (requestId !== shareRequestId) return;
      shareLoading.textContent = '海报生成失败，请稍后重试';
      shareLoading.classList.remove('hidden');
      shareHint.textContent = error?.message || '生成失败';
      shareSaveBtn.disabled = true;
    }
  }

  function openShareModal() {
    shareModal.classList.remove('hidden');
    shareImage.removeAttribute('src');
    sharePosterBlob = null;
    if (sharePosterUrl) {
      URL.revokeObjectURL(sharePosterUrl);
      sharePosterUrl = '';
    }
    shareSaveBtn.disabled = true;
    shareLoading.textContent = '正在生成海报…';
    shareLoading.classList.remove('hidden');
    shareHint.textContent = lastResult
      ? '手机端也可以长按图片保存；二维码指向本站首页。'
      : '扫码就能进站开一局；手机端也可以长按图片保存。';
    void generateSharePoster();
  }

  function closeShareModal() {
    shareRequestId += 1;
    shareModal.classList.add('hidden');
    sharePosterBlob = null;
    if (sharePosterUrl) {
      URL.revokeObjectURL(sharePosterUrl);
      sharePosterUrl = '';
    }
    shareImage.removeAttribute('src');
  }

  function saveShareImage() {
    if (!sharePosterBlob || !sharePosterUrl) {
      showToast('海报还在生成，请稍等');
      return;
    }
    const link = document.createElement('a');
    link.href = sharePosterUrl;
    link.download = lastResult ? 'UDGLINK-战绩.png' : 'UDGLINK-分享.png';
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast('已触发保存，若未开始下载请长按图片保存');
  }

  shareBtn.addEventListener('click', openShareModal);
  resultShareBtn.addEventListener('click', openShareModal);
  shareSaveBtn.addEventListener('click', saveShareImage);
  shareCloseBtn.addEventListener('click', closeShareModal);
  shareModal.addEventListener('click', (event) => {
    if (event.target === shareModal) closeShareModal();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    hideOpponentFriendPopover();
    if (!shareModal.classList.contains('hidden')) closeShareModal();
    if (!leaderboardModal.classList.contains('hidden')) leaderboardModal.classList.add('hidden');
  });

  /* ---------- WebSocket ---------- */

  function send(type, payload) {
    if (!ws || ws.readyState !== WS_OPEN) return false;
    try {
      ws.send(JSON.stringify({ type, payload }));
      return true;
    } catch {
      return false;
    }
  }

  function handleDisconnected() {
    clearInvites();
    hideOpponentFriendPopover();
    resetPostgameState();
    scheduleSocialRefresh(500);
    const screen = document.body.dataset.screen;
    if (screen === 'queue') {
      cancelQueueBtn.disabled = false;
      cancelQueueBtn.textContent = '取消匹配';
      showNotice('连接已断开', '与服务器的连接断开了。重新连接后会重新进入匹配队列。', [
        { label: '重新连接', primary: true, onClick: () => requestAgain() },
        { label: '返回首页', onClick: () => goHome() },
      ]);
    } else if (screen === 'game') {
      stopTimer();
      stopAudio();
      showNotice('连接已断开', '与服务器的连接断开了，本局无法继续。可以重新匹配开始新的一局。', [
        { label: '重新匹配', primary: true, onClick: () => requestAgain() },
        { label: '返回首页', onClick: () => goHome() },
      ]);
    }
  }

  function handleMessage(message) {
    if (!message || typeof message !== 'object' || typeof message.type !== 'string') return;
    const payload = message.payload && typeof message.payload === 'object' ? message.payload : {};
    switch (message.type) {
      case 'queue:waiting':
        if (document.body.dataset.screen !== 'game') {
          if (document.body.dataset.screen !== 'queue') showQueueScreen();
          queueCount.textContent = payload.count > 1
            ? `当前 ${payload.count} 人在队列中，正在为你配对…`
            : '正在排队，等待对手加入…';
          queueHint.textContent = '正在寻找对手，请稍候…';
        }
        break;
      case 'queue:cancelled':
        onQueueCancelled();
        break;
      case 'match:found':
        handleMatchFound(payload);
        break;
      case 'question:prepare':
        handleQuestionPrepare(payload);
        break;
      case 'question:retry':
        handleQuestionRetry(payload);
        break;
      case 'question:start':
        handleQuestionStart(payload);
        break;
      case 'answer:ack':
        if (Number(payload.index) === questionState.index && questionState.answered && !questionState.resultReceived) {
          answerStatus.textContent = '答案已送达，等待揭晓…';
        }
        break;
      case 'answer:result':
        handleAnswerResult(payload);
        break;
      case 'question:complete':
        handleReveal(payload);
        break;
      case 'presence':
        setOnlineCount(payload.online);
        break;
      case 'friend:updated':
      case 'friend:removed':
        scheduleSocialRefresh(200);
        break;
      case 'friend:request':
        playSfx('invite');
        scheduleSocialRefresh(200);
        break;
      case 'invite:sent':
        handleInviteSent(payload);
        break;
      case 'invite:received':
        playSfx('invite');
        handleInviteReceived(payload);
        break;
      case 'invite:closed':
        handleInviteClosed(payload);
        break;
      case 'rematch:sent':
        handleRematchSent(payload);
        break;
      case 'rematch:invited':
        handleRematchInvited(payload);
        break;
      case 'rematch:declined':
        handleRematchDeclined();
        break;
      case 'rematch:cancelled':
        handleRematchCancelled();
        break;
      case 'rematch:expired':
        handleRematchExpired();
        break;
      case 'rematch:started':
        handleRematchStarted(payload);
        break;
      case 'postgame:closed':
        handlePostgameClosed(payload);
        break;
      case 'postgame:expired':
        handlePostgameExpired(payload);
        break;
      case 'postgame:left':
        resetPostgameState();
        break;
      case 'game:end':
        handleGameEnd(payload);
        break;
      case 'chat:message':
        if (payload.from !== 'you') playSfx('message');
        appendChat(payload);
        break;
      case 'opponent:left':
        handleOpponentLeft(payload);
        break;
      case 'error':
        handleServerError(payload);
        break;
      default:
        break;
    }
  }

  function handleServerError(payload) {
    const code = payload.code || '';
    const message = payload.message || '服务暂时不可用，请稍后重试';
    if (payload.fatal) {
      stopTimer();
      stopAudio();
      showNotice('对局中断', message, [
        { label: '重新匹配', primary: true, onClick: () => requestAgain() },
        { label: '返回首页', onClick: () => goHome() },
      ]);
      return;
    }
    if (code.startsWith('INVITE_') || code === 'INVALID_INVITE_TARGET' || code === 'NOT_FRIENDS' || code === 'ALREADY_IN_GAME') {
      handleInviteError(code, message);
      return;
    }
    if (code.startsWith('REMATCH_') || code.startsWith('POSTGAME_')) {
      handleRematchError(code, message);
      return;
    }
    switch (code) {
      case 'MATCH_FAILED':
        showNotice('匹配失败', message, [
          { label: '重新匹配', primary: true, onClick: () => requestAgain() },
          { label: '返回首页', onClick: () => goHome() },
        ]);
        break;
      case 'INVALID_PROFILE':
        if (document.body.dataset.screen === 'entry') {
          formError.textContent = message;
        } else {
          showNotice('资料有误', message, [{ label: '返回首页', primary: true, onClick: () => goHome() }]);
        }
        break;
      case 'NOT_QUEUED':
        cancelQueueBtn.disabled = false;
        cancelQueueBtn.textContent = '取消匹配';
        if (document.body.dataset.screen === 'queue') goHome();
        break;
      case 'ANSWER_TOO_LATE':
      case 'ALREADY_ANSWERED':
        if (Number(payload.index) === questionState.index || questionState.phase === 'playing') {
          questionState.accepting = false;
          questionState.answered = true;
          setOptionsDisabled(true);
          answerStatus.textContent = code === 'ANSWER_TOO_LATE' ? '答题时间已到，等待揭晓…' : '本题已提交，等待揭晓…';
        }
        break;
      case 'WRONG_QUESTION':
      case 'NOT_ANSWERING':
        showToast(message);
        break;
      case 'INVALID_OPTION':
        if (questionState.phase === 'playing') {
          questionState.answered = false;
          questionState.accepting = performance.now() >= questionState.startPerf && performance.now() <= questionState.deadlinePerf;
          questionState.selectedOptionId = null;
          for (const button of optionsEl.querySelectorAll('button.option')) {
            button.classList.remove('selected');
            button.disabled = !questionState.accepting;
          }
        }
        showToast(message);
        break;
      case 'CHAT_TOO_FAST':
      case 'CHAT_LIMIT_REACHED':
      case 'INVALID_CHAT':
      case 'NOT_IN_ROOM':
      case 'INTERNAL_ERROR':
        showToast(message);
        break;
      default:
        showToast(message);
        break;
    }
  }

  function connectSocket() {
    if (ws && ws.readyState === WS_OPEN) return Promise.resolve(ws);
    if (ws && ws.readyState === WS_CONNECTING && connectPromise) return connectPromise;
    if (connectPromise) return connectPromise;

    connectPromise = new Promise((resolve, reject) => {
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${location.host}/ws`);
      ws = socket;
      let opened = false;
      let settled = false;

      socket.addEventListener('open', () => {
        opened = true;
        settled = true;
        connectPromise = null;
        const screen = document.body.dataset.screen;
        if (screen === 'queue') setConn('busy', '已连接 · 匹配中');
        else if (screen === 'game') setConn('busy', '已连接 · 对局中');
        else setConn('online', '已连接 · 双人实时对战');
        refreshSocialAfterConnect();
        resolve(socket);
      });

      socket.addEventListener('message', (event) => {
        let message;
        try {
          message = JSON.parse(event.data);
        } catch {
          return;
        }
        handleMessage(message);
      });

      socket.addEventListener('error', () => {
        if (!opened && !settled) {
          settled = true;
          connectPromise = null;
          reject(new Error('无法连接对局服务器，请检查网络后重试。'));
        }
      });

      socket.addEventListener('close', () => {
        if (ws === socket) ws = null;
        if (!settled) {
          settled = true;
          connectPromise = null;
          reject(new Error('无法连接对局服务器，请检查网络后重试。'));
        }
        if (opened) {
          setConn('offline', '连接已断开');
          handleDisconnected();
        }
      });
    });
    return connectPromise;
  }

  /* ---------- 启动 ---------- */

  async function boot() {
    setConn('offline', '正在读取登录状态…');
    setVerifyStatus('正在准备校验…');
    try {
      await refreshMe();
    } catch {
      regionValue.textContent = '未知';
    }
    loadAudioPrefs();
    renderSfxToggle();
    initBgmSegments();
    renderAuthUI();
    await handleRoute();
    void loadBgmList();
    setConn('offline', currentUser ? '等待人机校验' : '等待人机校验');
    if (devSkipCaptcha) {
      await runDevSkipVerification();
      return;
    }
    bindAltcha();
    const startAltcha = () => {
      if (!verified && altchaWidget && typeof altchaWidget.verify === 'function') {
        altchaWidget.verify();
      }
    };
    if (document.readyState === 'complete') startAltcha();
    else window.addEventListener('load', startAltcha, { once: true });
  }

  window.addEventListener('beforeunload', () => {
    if (ws) {
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
  });

  bindWechatCopy(youWechatLine, youWechat);
  bindWechatCopy(oppWechatLine, oppWechat);
  boot();
})();
