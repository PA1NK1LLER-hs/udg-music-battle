(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const loginSection = $('admin-login');
  const consoleSection = $('admin-console');
  const loginForm = $('admin-login-form');
  const loginError = $('admin-login-error');
  const loginBtn = $('admin-login-btn');
  const usernameInput = $('admin-username');
  const passwordInput = $('admin-password');
  const logoutBtn = $('admin-logout-btn');
  const refreshBtn = $('admin-refresh-btn');
  const statsEl = $('admin-stats');
  const importInput = $('admin-import-input');
  const importBtn = $('admin-import-btn');
  const importMessage = $('admin-import-message');
  const searchInput = $('admin-search');
  const countEl = $('admin-count');
  const listEl = $('admin-artists-list');
  const tabButtons = Array.from(document.querySelectorAll('.admin-tab'));
  const tabPanels = {
    roster: $('admin-tab-roster'),
    users: $('admin-tab-users'),
    feedback: $('admin-tab-feedback'),
    settings: $('admin-tab-settings'),
    'home-bgm': $('admin-tab-home-bgm'),
  };
  const userSearchInput = $('admin-user-search');
  const userStatusSelect = $('admin-user-status');
  const usersRefreshBtn = $('admin-users-refresh-btn');
  const usersStatsEl = $('admin-users-stats');
  const usersMessageEl = $('admin-users-message');
  const usersListEl = $('admin-users-list');
  const feedbackStatusSelect = $('admin-feedback-status');
  const feedbackCategorySelect = $('admin-feedback-category');
  const feedbackRefreshBtn = $('admin-feedback-refresh-btn');
  const feedbackStatsEl = $('admin-feedback-stats');
  const feedbackMessageEl = $('admin-feedback-message');
  const feedbackListEl = $('admin-feedback-list');
  const botRefreshBtn = $('admin-bot-refresh-btn');
  const botPresetsEl = $('admin-bot-presets');
  const botMessageEl = $('admin-bot-message');
  const botSaveBtn = $('admin-bot-save-btn');
  const homeBgmInput = $('admin-home-bgm-input');
  const homeBgmAddBtn = $('admin-home-bgm-add-btn');
  const homeBgmRefreshBtn = $('admin-home-bgm-refresh-btn');
  const homeBgmMessageEl = $('admin-home-bgm-message');
  const homeBgmStatsEl = $('admin-home-bgm-stats');
  const homeBgmListEl = $('admin-home-bgm-list');

  let artists = [];
  let stats = { total: 0, seed: 0, admin: 0, user: 0 };
  let admin = null;
  let query = '';
  let importing = false;
  let activeTab = 'roster';
  let users = [];
  let usersBusy = false;
  let feedback = [];
  let feedbackBusy = false;
  let botView = null;
  let botBusy = false;
  let homeBgm = [];
  let homeBgmBusy = false;
  let userSearchTimer = null;

  async function api(url, options = {}) {
    const { body, method = 'GET', headers = {} } = options;
    const response = await fetch(url, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        accept: 'application/json',
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) {
      const error = new Error(data.error || `请求失败（HTTP ${response.status}）`);
      error.status = response.status;
      error.code = data.code;
      throw error;
    }
    return data;
  }

  function setLoginError(message) {
    loginError.textContent = message || '';
  }

  function setImportMessage(message, tone = 'info') {
    importMessage.textContent = message || '';
    importMessage.classList.remove('is-error', 'is-success', 'is-info');
    if (message) importMessage.classList.add(`is-${tone}`);
  }

  function showLogin(message = '') {
    admin = null;
    setAdminTab('roster', false);
    consoleSection.classList.add('hidden');
    loginSection.classList.remove('hidden');
    setLoginError(message);
    usernameInput.value = '';
    passwordInput.value = '';
    usernameInput.focus();
  }

  function showConsole() {
    loginSection.classList.add('hidden');
    consoleSection.classList.remove('hidden');
    setAdminTab('roster', false);
  }

  function avatarNode(artist) {
    const box = document.createElement('div');
    box.className = 'admin-avatar';
    const fallback = document.createElement('span');
    fallback.className = 'admin-avatar-fallback';
    fallback.textContent = String(artist.name || '?').trim().slice(0, 1) || '?';
    const url = String(artist.avatar || '').trim();
    if (!url) {
      box.append(fallback);
      return box;
    }
    const img = document.createElement('img');
    img.src = url;
    img.alt = `${artist.name} 头像`;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    fallback.hidden = true;
    img.addEventListener('error', () => {
      img.remove();
      fallback.hidden = false;
    });
    box.append(img, fallback);
    return box;
  }

  function sourceLabel(source) {
    if (source === 'seed') return '初始种子';
    if (source === 'admin') return '管理员导入';
    if (source === 'user') return '旧版提交';
    return source || '未知来源';
  }

  function renderStats() {
    const parts = [
      `当前名册 ${Number(stats.total) || artists.length} 位`,
      `初始种子 ${Number(stats.seed) || 0} 位`,
      `管理员导入 ${Number(stats.admin) || 0} 位`,
    ];
    if (Number(stats.user) > 0) parts.push(`旧版提交 ${Number(stats.user)} 位`);
    statsEl.textContent = parts.join(' · ');
  }

  function renderArtists() {
    const needle = query.trim().toLowerCase();
    const rows = artists.filter((artist) => {
      if (!needle) return true;
      const haystack = [artist.name, String(artist.neteaseId || ''), ...(Array.isArray(artist.alias) ? artist.alias : [])]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
    listEl.replaceChildren();
    countEl.textContent = `显示 ${rows.length} / ${artists.length} 位`;
    if (rows.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'admin-empty';
      empty.textContent = needle ? '名册里没有匹配的音乐人。' : '名册暂时是空的，先在上方导入一位歌手。';
      listEl.appendChild(empty);
      return;
    }
    for (const artist of rows) {
      const card = document.createElement('article');
      card.className = 'admin-artist-card';
      card.appendChild(avatarNode(artist));

      const body = document.createElement('div');
      body.className = 'admin-artist-body';

      const name = document.createElement('h3');
      name.className = 'admin-artist-name';
      name.textContent = artist.name || '未命名';
      name.title = artist.name || '';
      body.appendChild(name);

      const meta = document.createElement('p');
      meta.className = 'admin-artist-meta';
      meta.textContent = `ID ${artist.neteaseId || '—'} · ${sourceLabel(artist.source)}`;
      body.appendChild(meta);

      const aliases = Array.isArray(artist.alias) ? artist.alias.filter(Boolean) : [];
      if (aliases.length > 0) {
        const alias = document.createElement('p');
        alias.className = 'admin-artist-alias';
        alias.textContent = `别名：${aliases.slice(0, 3).join(' / ')}`;
        alias.title = aliases.join(' / ');
        body.appendChild(alias);
      }

      const facts = document.createElement('p');
      facts.className = 'admin-artist-facts';
      const factParts = [];
      if (Number(artist.musicSize) > 0) factParts.push(`${artist.musicSize} 首歌`);
      if (Number(artist.albumSize) > 0) factParts.push(`${artist.albumSize} 张专辑`);
      if (!artist.avatar) factParts.push('头像待补齐');
      facts.textContent = factParts.length ? factParts.join(' · ') : '资料已同步';
      body.appendChild(facts);

      card.appendChild(body);

      const actions = document.createElement('div');
      actions.className = 'admin-artist-actions';
      const avatarHint = document.createElement('span');
      avatarHint.className = `admin-avatar-state${artist.avatar ? ' is-ready' : ''}`;
      avatarHint.textContent = artist.avatar ? '头像已同步' : '暂无头像';
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'admin-delete-btn';
      removeBtn.dataset.id = String(artist.id);
      removeBtn.dataset.name = artist.name || '';
      removeBtn.textContent = '从名册移除';
      actions.append(avatarHint, removeBtn);
      card.appendChild(actions);

      listEl.appendChild(card);
    }
  }

  async function loadRoster() {
    statsEl.textContent = '正在读取名册…';
    try {
      const data = await api('/api/admin/artists');
      artists = Array.isArray(data.artists) ? data.artists : [];
      stats = data.stats || { total: artists.length, seed: 0, admin: 0, user: 0 };
      renderStats();
      renderArtists();
    } catch (error) {
      if (error.status === 401) return showLogin('管理员会话已过期，请重新登录');
      statsEl.textContent = error.message || '读取名册失败';
      listEl.replaceChildren();
      const failed = document.createElement('p');
      failed.className = 'admin-empty';
      failed.textContent = '读取失败，请确认后台服务后重试。';
      listEl.appendChild(failed);
    }
  }

  function setAdminTab(name, load = true) {
    const next = tabPanels[name] ? name : 'roster';
    activeTab = next;
    for (const button of tabButtons) {
      const active = button.dataset.tab === next;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    }
    for (const [key, panel] of Object.entries(tabPanels)) {
      if (panel) panel.classList.toggle('hidden', key !== next);
    }
    if (!load) return;
    if (next === 'users') void loadUsers();
    else if (next === 'feedback') void loadFeedback();
    else if (next === 'settings') void loadBotSettings();
    else if (next === 'home-bgm') void loadHomeBgm();
  }

  function formatAdminTime(ts) {
    const time = Number(ts);
    if (!Number.isFinite(time) || time <= 0) return '';
    const date = new Date(time);
    const pad = (value) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function setAdminMessage(el, message, tone = 'info') {
    if (!el) return;
    el.textContent = message || '';
    el.classList.remove('is-error', 'is-success', 'is-info');
    if (message) el.classList.add(`is-${tone}`);
  }

  function presenceText(status) {
    if (status === 'online') return '在线';
    if (status === 'busy') return '游戏中';
    return '离线';
  }

  function renderUsers() {
    usersListEl.replaceChildren();
    if (!users.length) {
      const empty = document.createElement('p');
      empty.className = 'admin-empty';
      empty.textContent = '没有符合条件的用户。';
      usersListEl.appendChild(empty);
      return;
    }
    for (const user of users) {
      const card = document.createElement('article');
      card.className = 'admin-user-card';
      const head = document.createElement('div');
      head.className = 'admin-user-head';
      const name = document.createElement('h3');
      name.textContent = user.nickname || '未命名用户';
      const id = document.createElement('span');
      id.className = 'admin-user-id';
      id.textContent = `#${user.id}`;
      const status = document.createElement('span');
      status.className = `admin-status-badge is-${user.status || 'offline'}`;
      status.textContent = presenceText(user.status);
      head.append(name, id, status);
      card.appendChild(head);

      const meta = document.createElement('p');
      meta.className = 'admin-user-meta';
      meta.textContent = [user.age ? `${user.age} 岁` : '', user.gender || '', user.region ? `IP 属地：${user.region}` : 'IP 属地：未知'].filter(Boolean).join(' · ');
      card.appendChild(meta);

      const statsLine = document.createElement('p');
      statsLine.className = 'admin-user-stats';
      const games = Number(user.gamesPlayed) || 0;
      const wins = Number(user.wins) || 0;
      const rate = games > 0 ? Math.round((wins / games) * 100) : 0;
      statsLine.textContent = `已玩 ${games} 局 · 胜场 ${wins} · 胜率 ${rate}% · 微信号：${user.wechat ? user.wechat : '未填写'}`;
      card.appendChild(statsLine);
      usersListEl.appendChild(card);
    }
  }

  async function loadUsers() {
    if (usersBusy) return;
    usersBusy = true;
    usersStatsEl.textContent = '正在读取用户…';
    setAdminMessage(usersMessageEl, '');
    try {
      const params = new URLSearchParams();
      const q = userSearchInput.value.trim();
      const status = userStatusSelect.value;
      if (q) params.set('q', q);
      if (status) params.set('status', status);
      const data = await api(`/api/admin/users${params.toString() ? `?${params}` : ''}`);
      users = Array.isArray(data.users) ? data.users : [];
      const online = users.filter((user) => user.status === 'online').length;
      const busy = users.filter((user) => user.status === 'busy').length;
      const offline = users.filter((user) => user.status === 'offline').length;
      usersStatsEl.textContent = `共 ${users.length} 位用户 · 在线 ${online} · 游戏中 ${busy} · 离线 ${offline}`;
      renderUsers();
    } catch (error) {
      if (error.status === 401) return showLogin('管理员会话已过期，请重新登录');
      usersStatsEl.textContent = error.message || '读取用户失败';
      setAdminMessage(usersMessageEl, error.message || '读取用户失败，请稍后重试', 'error');
    } finally {
      usersBusy = false;
    }
  }

  function renderFeedbackAdmin() {
    feedbackListEl.replaceChildren();
    if (!feedback.length) {
      const empty = document.createElement('p');
      empty.className = 'admin-empty';
      empty.textContent = '没有符合条件的反馈。';
      feedbackListEl.appendChild(empty);
      return;
    }
    for (const item of feedback) {
      const card = document.createElement('article');
      card.className = 'admin-feedback-card';
      const head = document.createElement('div');
      head.className = 'admin-feedback-head';
      const who = document.createElement('strong');
      who.textContent = item.nickname || '用户';
      const uid = document.createElement('span');
      uid.className = 'admin-user-id';
      uid.textContent = item.userId ? `#${item.userId}` : '';
      const cat = document.createElement('span');
      cat.className = 'admin-feedback-cat';
      cat.textContent = item.category || '问题';
      const status = document.createElement('span');
      status.className = `admin-status-badge ${item.adminReply ? 'is-online' : 'is-busy'}`;
      status.textContent = item.adminReply ? '已回复' : '待处理';
      const time = document.createElement('time');
      time.textContent = formatAdminTime(item.createdAt);
      head.append(who, uid, cat, status, time);
      card.appendChild(head);

      const content = document.createElement('p');
      content.className = 'admin-feedback-content';
      content.textContent = item.content || '';
      card.appendChild(content);

      if (item.adminReply) {
        const replied = document.createElement('p');
        replied.className = 'admin-feedback-replied';
        replied.textContent = `已回复（${item.repliedBy || 'admin'}${item.repliedAt ? ` · ${formatAdminTime(item.repliedAt)}` : ''}）：${item.adminReply}`;
        card.appendChild(replied);
      }

      const replyArea = document.createElement('textarea');
      replyArea.rows = 2;
      replyArea.maxLength = 1000;
      replyArea.placeholder = '写下管理员回复，用户会在“问题反馈”页看到…';
      replyArea.value = item.adminReply || '';
      replyArea.setAttribute('aria-label', `回复 ${item.nickname || '用户'} 的反馈`);
      card.appendChild(replyArea);

      const actions = document.createElement('div');
      actions.className = 'admin-feedback-actions';
      const replyBtn = document.createElement('button');
      replyBtn.type = 'button';
      replyBtn.className = 'btn btn-primary btn-small';
      replyBtn.textContent = item.adminReply ? '更新回复' : '提交回复';
      replyBtn.addEventListener('click', () => void replyFeedbackAdmin(item, replyArea, replyBtn));
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-ghost btn-small song-delete-btn';
      delBtn.textContent = '删除反馈';
      delBtn.addEventListener('click', () => void deleteFeedbackAdmin(item, delBtn));
      actions.append(replyBtn, delBtn);
      card.appendChild(actions);
      feedbackListEl.appendChild(card);
    }
  }

  async function loadFeedback() {
    if (feedbackBusy) return;
    feedbackBusy = true;
    feedbackStatsEl.textContent = '正在读取反馈…';
    setAdminMessage(feedbackMessageEl, '');
    try {
      const params = new URLSearchParams();
      if (feedbackStatusSelect.value) params.set('status', feedbackStatusSelect.value);
      if (feedbackCategorySelect.value) params.set('category', feedbackCategorySelect.value);
      const data = await api(`/api/admin/feedback${params.toString() ? `?${params}` : ''}`);
      feedback = Array.isArray(data.feedback) ? data.feedback : [];
      const stats = data.stats || { pending: 0, replied: 0, total: 0 };
      feedbackStatsEl.textContent = `待处理 ${Number(stats.pending) || 0} 条 · 已回复 ${Number(stats.replied) || 0} 条 · 共 ${Number(stats.total) || 0} 条`;
      renderFeedbackAdmin();
    } catch (error) {
      if (error.status === 401) return showLogin('管理员会话已过期，请重新登录');
      feedbackStatsEl.textContent = error.message || '读取反馈失败';
      setAdminMessage(feedbackMessageEl, error.message || '读取反馈失败，请稍后重试', 'error');
    } finally {
      feedbackBusy = false;
    }
  }

  async function replyFeedbackAdmin(item, textarea, button) {
    const reply = textarea.value.trim();
    if (!reply) {
      setAdminMessage(feedbackMessageEl, '回复内容不能为空。', 'error');
      textarea.focus();
      return;
    }
    if (button) button.disabled = true;
    try {
      await api(`/api/admin/feedback/${encodeURIComponent(String(item.id))}/reply`, {
        method: 'POST',
        body: { reply },
      });
      setAdminMessage(feedbackMessageEl, '回复已保存，用户现在可以看到。', 'success');
      await loadFeedback();
    } catch (error) {
      if (error.status === 401) return showLogin('管理员会话已过期，请重新登录');
      setAdminMessage(feedbackMessageEl, error.message || '回复失败，请稍后重试', 'error');
      if (button) button.disabled = false;
    }
  }

  async function deleteFeedbackAdmin(item, button) {
    if (!window.confirm(`确定删除 ${item.nickname || '用户'} 的这条反馈吗？`)) return;
    if (button) button.disabled = true;
    try {
      await api(`/api/admin/feedback/${encodeURIComponent(String(item.id))}`, { method: 'DELETE' });
      setAdminMessage(feedbackMessageEl, '反馈已删除。', 'success');
      await loadFeedback();
    } catch (error) {
      if (error.status === 401) return showLogin('管理员会话已过期，请重新登录');
      setAdminMessage(feedbackMessageEl, error.message || '删除失败，请稍后重试', 'error');
      if (button) button.disabled = false;
    }
  }

  function renderBotSettings() {
    botPresetsEl.replaceChildren();
    if (!botView || !Array.isArray(botView.presets)) return;
    for (const preset of botView.presets) {
      const label = document.createElement('label');
      label.className = 'admin-bot-preset';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'admin-bot-difficulty';
      radio.value = preset.key;
      radio.checked = preset.key === botView.key;
      const body = document.createElement('span');
      const title = document.createElement('strong');
      title.textContent = preset.label || preset.key;
      const detail = document.createElement('span');
      detail.textContent = `答对概率 ${Math.round((Number(preset.accuracy) || 0) * 100)}% · 作答窗口 ${Number(preset.minMs) / 1000}–${Number(preset.maxMs) / 1000} 秒 · 跟答延迟 ${Number(preset.followUpMs) / 1000} 秒`;
      body.append(title, detail);
      label.append(radio, body);
      botPresetsEl.appendChild(label);
    }
    if (botView.saved) {
      setAdminMessage(botMessageEl, `当前已保存自定义人机难度：${botView.presets.find((item) => item.key === botView.key)?.label || botView.key}`, 'info');
    } else if (!botMessageEl.textContent) {
      setAdminMessage(botMessageEl, '尚未保存自定义难度，当前按默认“普通”运行。', 'info');
    }
  }

  async function loadBotSettings() {
    if (botBusy) return;
    botBusy = true;
    setAdminMessage(botMessageEl, '');
    try {
      const data = await api('/api/admin/settings/bot');
      botView = data;
      renderBotSettings();
    } catch (error) {
      if (error.status === 401) return showLogin('管理员会话已过期，请重新登录');
      setAdminMessage(botMessageEl, error.message || '读取人机设置失败', 'error');
    } finally {
      botBusy = false;
    }
  }

  async function saveBotSettings() {
    if (botBusy) return;
    const checked = botPresetsEl.querySelector('input[name="admin-bot-difficulty"]:checked');
    if (!checked) {
      setAdminMessage(botMessageEl, '请先选择一个人机难度。', 'error');
      return;
    }
    botBusy = true;
    botSaveBtn.disabled = true;
    botSaveBtn.textContent = '正在保存…';
    try {
      const data = await api('/api/admin/settings/bot', { method: 'PUT', body: { key: checked.value } });
      botView = data;
      renderBotSettings();
      const label = (data.presets || []).find((item) => item.key === data.key)?.label || data.key;
      setAdminMessage(botMessageEl, `已保存人机难度：${label}。新匹配的人机会立即使用该设置。`, 'success');
    } catch (error) {
      if (error.status === 401) return showLogin('管理员会话已过期，请重新登录');
      setAdminMessage(botMessageEl, error.message || '保存人机设置失败', 'error');
    } finally {
      botBusy = false;
      botSaveBtn.disabled = false;
      botSaveBtn.textContent = '保存人机难度';
    }
  }

  function formatBgmDuration(ms) {
    const total = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  }

  function renderHomeBgm() {
    homeBgmListEl.replaceChildren();
    const enabledCount = homeBgm.filter((song) => song.enabled).length;
    homeBgmStatsEl.textContent = `共 ${homeBgm.length} 首 · 已启用 ${enabledCount} 首 · 上限 20 首`;
    if (!homeBgm.length) {
      const empty = document.createElement('p');
      empty.className = 'admin-empty';
      empty.textContent = '还没有首页音乐。粘贴一首网易云歌曲链接或分享文本添加第一首。';
      homeBgmListEl.appendChild(empty);
      return;
    }
    for (const song of homeBgm) {
      const card = document.createElement('article');
      card.className = 'admin-user-card admin-home-bgm-card';
      const cover = document.createElement('div');
      cover.className = 'admin-home-bgm-cover';
      if (song.cover) {
        const img = document.createElement('img');
        img.src = song.cover;
        img.alt = `${song.name} 封面`;
        img.loading = 'eager';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', () => img.remove());
        cover.appendChild(img);
      }
      const info = document.createElement('div');
      info.className = 'admin-user-info';
      const name = document.createElement('h3');
      name.textContent = song.name || '未命名歌曲';
      const meta = document.createElement('p');
      meta.className = 'admin-user-meta';
      meta.textContent = `${song.artistName || '未知歌手'} · ${formatBgmDuration(song.duration)} · 网易云 ID ${song.neteaseId}`;
      const status = document.createElement('p');
      status.className = 'admin-user-meta';
      status.textContent = song.enabled ? '状态：已启用（会出现在首页随机播放）' : '状态：已停用（不会出现在首页）';
      info.append(name, meta, status);
      const actions = document.createElement('div');
      actions.className = 'admin-user-actions';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'btn btn-small';
      toggle.dataset.action = 'toggle-home-bgm';
      toggle.dataset.id = String(song.id);
      toggle.textContent = song.enabled ? '停用' : '启用';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn btn-small admin-delete-btn';
      remove.dataset.action = 'delete-home-bgm';
      remove.dataset.id = String(song.id);
      remove.textContent = '删除';
      actions.append(toggle, remove);
      card.append(cover, info, actions);
      homeBgmListEl.appendChild(card);
    }
  }

  async function loadHomeBgm() {
    if (homeBgmBusy) return;
    homeBgmBusy = true;
    setAdminMessage(homeBgmMessageEl, '');
    try {
      const data = await api('/api/admin/home-bgm');
      homeBgm = Array.isArray(data.songs) ? data.songs : [];
      renderHomeBgm();
    } catch (error) {
      if (error.status === 401) return showLogin('管理员会话已过期，请重新登录');
      homeBgmStatsEl.textContent = '读取首页音乐失败';
      setAdminMessage(homeBgmMessageEl, error.message || '读取首页音乐失败，请稍后重试', 'error');
    } finally {
      homeBgmBusy = false;
    }
  }

  async function addHomeBgm() {
    if (homeBgmBusy) return;
    const input = homeBgmInput.value.trim();
    if (!input) {
      setAdminMessage(homeBgmMessageEl, '请先粘贴网易云歌曲分享文本或链接。', 'error');
      homeBgmInput.focus();
      return;
    }
    homeBgmBusy = true;
    homeBgmAddBtn.disabled = true;
    homeBgmAddBtn.textContent = '正在校验完整播放…';
    setAdminMessage(homeBgmMessageEl, '正在读取歌曲信息并验证可完整播放（至少 90 秒），请稍候…', 'info');
    try {
      const data = await api('/api/admin/home-bgm', { method: 'POST', body: { input } });
      homeBgmInput.value = '';
      homeBgm = Array.isArray(data.songs) ? data.songs : [];
      renderHomeBgm();
      setAdminMessage(homeBgmMessageEl, `已添加首页音乐：${data.song?.name || '歌曲'}。`, 'success');
    } catch (error) {
      if (error.status === 401) return showLogin('管理员会话已过期，请重新登录');
      setAdminMessage(homeBgmMessageEl, error.message || '添加失败，请稍后重试', 'error');
    } finally {
      homeBgmBusy = false;
      homeBgmAddBtn.disabled = false;
      homeBgmAddBtn.textContent = '识别并添加';
    }
  }

  async function toggleHomeBgm(song, button) {
    if (homeBgmBusy) return;
    homeBgmBusy = true;
    if (button) button.disabled = true;
    try {
      const data = await api(`/api/admin/home-bgm/${encodeURIComponent(String(song.id))}`, {
        method: 'PATCH',
        body: { enabled: !song.enabled },
      });
      homeBgm = Array.isArray(data.songs) ? data.songs : [];
      renderHomeBgm();
      setAdminMessage(homeBgmMessageEl, `${song.name} 已${song.enabled ? '停用' : '启用'}。`, 'success');
    } catch (error) {
      if (error.status === 401) return showLogin('管理员会话已过期，请重新登录');
      setAdminMessage(homeBgmMessageEl, error.message || '更新失败，请稍后重试', 'error');
      if (button) button.disabled = false;
    } finally {
      homeBgmBusy = false;
    }
  }

  async function deleteHomeBgm(song, button) {
    if (!window.confirm(`确定删除首页音乐「${song.name}」吗？`)) return;
    if (homeBgmBusy) return;
    homeBgmBusy = true;
    if (button) button.disabled = true;
    try {
      const data = await api(`/api/admin/home-bgm/${encodeURIComponent(String(song.id))}`, { method: 'DELETE' });
      homeBgm = Array.isArray(data.songs) ? data.songs : [];
      renderHomeBgm();
      setAdminMessage(homeBgmMessageEl, `已删除：${song.name}。`, 'success');
    } catch (error) {
      if (error.status === 401) return showLogin('管理员会话已过期，请重新登录');
      setAdminMessage(homeBgmMessageEl, error.message || '删除失败，请稍后重试', 'error');
      if (button) button.disabled = false;
    } finally {
      homeBgmBusy = false;
    }
  }

  async function checkSession() {
    try {
      const data = await api('/api/admin/me');
      admin = data.admin;
      showConsole();
      await loadRoster();
    } catch (error) {
      showLogin();
    }
  }

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const username = usernameInput.value.trim();
    const password = passwordInput.value;
    if (!username || !password) {
      setLoginError('请输入管理员账号和密码');
      return;
    }
    setLoginError('');
    loginBtn.disabled = true;
    loginBtn.textContent = '正在登录…';
    try {
      const data = await api('/api/admin/login', { method: 'POST', body: { username, password } });
      admin = data.admin;
      passwordInput.value = '';
      showConsole();
      await loadRoster();
    } catch (error) {
      setLoginError(error.message || '管理员登录失败');
    } finally {
      loginBtn.disabled = false;
      loginBtn.textContent = '进入后台 →';
    }
  });

  logoutBtn.addEventListener('click', async () => {
    logoutBtn.disabled = true;
    try {
      await api('/api/admin/logout', { method: 'POST' });
    } catch {
      // 即使网络失败也清理前端状态并回到登录页
    } finally {
      logoutBtn.disabled = false;
      showLogin();
    }
  });

  importBtn.addEventListener('click', async () => {
    if (importing) return;
    const input = importInput.value.trim();
    if (!input) {
      setImportMessage('请先粘贴网易云分享文本或歌手链接', 'error');
      importInput.focus();
      return;
    }
    importing = true;
    importBtn.disabled = true;
    importBtn.textContent = '正在识别并校验…';
    setImportMessage('正在解析链接、抓取歌手头像与资料并校验可用歌曲，请稍候…', 'info');
    try {
      const data = await api('/api/admin/artists', { method: 'POST', body: { input } });
      const artist = data.artist || {};
      importInput.value = '';
      setImportMessage(
        `已加入名册：${artist.name || '歌手'}（${Number(artist.songCount) || 0} 首可用歌曲${artist.avatar ? '，头像已同步' : '，暂无头像'}）`,
        'success'
      );
      await loadRoster();
    } catch (error) {
      if (error.status === 401) {
        showLogin('管理员会话已过期，请重新登录');
      } else {
        setImportMessage(error.message || '导入失败，请稍后重试', 'error');
      }
    } finally {
      importing = false;
      importBtn.disabled = false;
      importBtn.textContent = '识别并加入名册 +';
    }
  });

  listEl.addEventListener('click', async (event) => {
    const button = event.target.closest('.admin-delete-btn');
    if (!button) return;
    const id = button.dataset.id;
    const name = button.dataset.name || id;
    if (!id) return;
    if (!window.confirm(`确定从名册删除「${name}」吗？\n用户端将不再展示这位歌手，后续题包也不再抽到该歌手。`)) return;
    button.disabled = true;
    const originalText = button.textContent;
    button.textContent = '正在移除…';
    try {
      const data = await api(`/api/admin/artists/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setImportMessage(`已从名册移除：${data.artist?.name || name}`, 'success');
      await loadRoster();
    } catch (error) {
      if (error.status === 401) {
        showLogin('管理员会话已过期，请重新登录');
      } else {
        setImportMessage(error.message || '移除失败，请稍后重试', 'error');
        button.disabled = false;
        button.textContent = originalText;
      }
    }
  });

  refreshBtn.addEventListener('click', async () => {
    refreshBtn.disabled = true;
    const original = refreshBtn.textContent;
    refreshBtn.textContent = '正在刷新头像资料…';
    setImportMessage(`正在向网易云刷新 ${artists.length} 位歌手的头像和资料，请稍候…`, 'info');
    try {
      const data = await api('/api/admin/artists/refresh', { method: 'POST' });
      const result = data.result || {};
      setImportMessage(`头像资料刷新完成：成功 ${Number(result.updated) || 0} 位，失败 ${Number(result.failed) || 0} 位。`, 'success');
      await loadRoster();
    } catch (error) {
      if (error.status === 401) {
        showLogin('管理员会话已过期，请重新登录');
      } else {
        setImportMessage(error.message || '刷新失败，请稍后重试', 'error');
      }
    } finally {
      refreshBtn.disabled = false;
      refreshBtn.textContent = original;
    }
  });

  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    renderArtists();
  });

  for (const button of tabButtons) {
    button.addEventListener('click', () => setAdminTab(button.dataset.tab));
  }

  userSearchInput.addEventListener('input', () => {
    clearTimeout(userSearchTimer);
    userSearchTimer = setTimeout(() => void loadUsers(), 250);
  });
  userStatusSelect.addEventListener('change', () => void loadUsers());
  usersRefreshBtn.addEventListener('click', () => void loadUsers());

  feedbackStatusSelect.addEventListener('change', () => void loadFeedback());
  feedbackCategorySelect.addEventListener('change', () => void loadFeedback());
  feedbackRefreshBtn.addEventListener('click', () => void loadFeedback());

  botRefreshBtn.addEventListener('click', () => void loadBotSettings());
  botSaveBtn.addEventListener('click', () => void saveBotSettings());

  homeBgmRefreshBtn.addEventListener('click', () => void loadHomeBgm());
  homeBgmAddBtn.addEventListener('click', () => void addHomeBgm());
  homeBgmListEl.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const song = homeBgm.find((item) => String(item.id) === String(button.dataset.id));
    if (!song) return;
    if (button.dataset.action === 'toggle-home-bgm') void toggleHomeBgm(song, button);
    if (button.dataset.action === 'delete-home-bgm') void deleteHomeBgm(song, button);
  });

  // 供调试/测试确认脚本已挂载。
  window.__udgAdmin = {
    getState: () => ({ admin, artistsCount: artists.length, stats, activeTab, usersCount: users.length, feedbackCount: feedback.length, homeBgmCount: homeBgm.length }),
    showLogin,
    showConsole,
  };

  checkSession();
})();
