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

  let artists = [];
  let stats = { total: 0, seed: 0, admin: 0, user: 0 };
  let admin = null;
  let query = '';
  let importing = false;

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

  // 供调试/测试确认脚本已挂载。
  window.__udgAdmin = {
    getState: () => ({ admin, artistsCount: artists.length, stats }),
    showLogin,
    showConsole,
  };

  checkSession();
})();
