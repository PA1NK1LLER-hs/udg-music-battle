(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const loginSection = $('song-login');
  const consoleSection = $('song-console');
  const loginForm = $('song-login-form');
  const loginError = $('song-login-error');
  const loginBtn = $('song-login-btn');
  const usernameInput = $('song-username');
  const passwordInput = $('song-password');
  const logoutBtn = $('song-logout-btn');
  const refreshBtn = $('song-refresh-btn');
  const statsEl = $('song-stats');
  const addForm = $('song-add-form');
  const addInput = $('song-add-input');
  const addBtn = $('song-add-btn');
  const addMessage = $('song-add-message');
  const listMessage = $('song-list-message');
  const searchInput = $('song-search');
  const countEl = $('song-count');
  const listEl = $('song-list');

  let songs = [];
  let admin = null;
  let query = '';
  let adding = false;
  let loading = false;
  let busy = false;

  async function api(url, options = {}) {
    const { body, method = 'GET', headers = {} } = options;
    let response;
    try {
      response = await fetch(url, {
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
    } catch {
      throw new Error('网络异常，请检查连接后重试');
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) {
      const error = new Error(data.error || `请求失败（HTTP ${response.status}）`);
      error.status = response.status;
      error.code = data.code;
      throw error;
    }
    return data;
  }

  function setMessage(el, message, tone = 'info') {
    if (!el) return;
    el.textContent = message || '';
    el.classList.remove('is-error', 'is-success', 'is-info');
    if (message) el.classList.add(`is-${tone}`);
  }

  function setLoginError(message) {
    loginError.textContent = message || '';
  }

  function showLogin(message = '') {
    admin = null;
    consoleSection.classList.add('hidden');
    loginSection.classList.remove('hidden');
    setLoginError(message);
    passwordInput.value = '';
  }

  function showConsole() {
    loginSection.classList.add('hidden');
    consoleSection.classList.remove('hidden');
  }

  function formatDuration(value) {
    const total = Math.max(0, Math.round((Number(value) || 0) / 1000));
    if (!total) return '';
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  }

  function renderSongs() {
    const needle = query.trim().toLowerCase();
    const filtered = songs.filter((song) => {
      if (!needle) return true;
      const haystack = [song.name, song.artistName, song.neteaseId, song.album].join(' ').toLowerCase();
      return haystack.includes(needle);
    });
    const enabledCount = songs.filter((song) => song.enabled).length;
    statsEl.textContent = `共 ${songs.length} 首 · 已启用 ${enabledCount} 首 · 上限 20 首`;
    countEl.textContent = needle ? `${filtered.length} / ${songs.length} 首` : `${songs.length} 首`;
    listEl.replaceChildren();
    if (!filtered.length) {
      const empty = document.createElement('p');
      empty.className = 'admin-empty';
      empty.textContent = needle ? '没有匹配的首页音乐。' : '还没有首页音乐。粘贴一首网易云歌曲链接或分享文本添加第一首，首页 MP3 播放器会立刻显示。';
      listEl.appendChild(empty);
      return;
    }
    for (const song of filtered) {
      const card = document.createElement('article');
      card.className = 'admin-user-card admin-home-bgm-card';
      card.dataset.bgmId = String(song.id);

      const cover = document.createElement('div');
      cover.className = 'admin-home-bgm-cover';
      if (song.cover) {
        const img = document.createElement('img');
        img.src = song.cover;
        img.alt = `${song.name || '歌曲'} 封面`;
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
      meta.textContent = [song.artistName || '未知歌手', song.album || '', formatDuration(song.duration), `网易云 ID ${song.neteaseId || '—'}`].filter(Boolean).join(' · ');
      const status = document.createElement('p');
      status.className = 'admin-user-meta';
      status.textContent = song.enabled ? '状态：已启用（会出现在首页 MP3 播放器中）' : '状态：已停用（不会出现在首页）';
      info.append(name, meta, status);

      const actions = document.createElement('div');
      actions.className = 'admin-user-actions';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'btn btn-small';
      toggle.dataset.action = 'toggle-song';
      toggle.dataset.id = String(song.id);
      toggle.textContent = song.enabled ? '停用' : '启用';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn btn-small admin-delete-btn';
      remove.dataset.action = 'delete-song';
      remove.dataset.id = String(song.id);
      remove.textContent = '删除';
      actions.append(toggle, remove);

      card.append(cover, info, actions);
      listEl.appendChild(card);
    }
  }

  async function loadAll() {
    if (loading) return;
    loading = true;
    statsEl.textContent = '正在读取首页音乐…';
    setMessage(listMessage, '');
    try {
      const data = await api('/api/admin/home-bgm');
      songs = Array.isArray(data.songs) ? data.songs : [];
      renderSongs();
    } catch (error) {
      if (error.status === 401) {
        showLogin(error.message);
        return;
      }
      statsEl.textContent = error.message || '首页音乐读取失败';
      setMessage(listMessage, error.message || '首页音乐读取失败，请稍后重试', 'error');
    } finally {
      loading = false;
    }
  }

  async function toggleSong(song, button) {
    if (busy) return;
    const nextEnabled = !song.enabled;
    busy = true;
    if (button) button.disabled = true;
    try {
      const data = await api(`/api/admin/home-bgm/${encodeURIComponent(String(song.id))}`, {
        method: 'PATCH',
        body: { enabled: nextEnabled },
      });
      songs = Array.isArray(data.songs) ? data.songs : [];
      renderSongs();
      setMessage(listMessage, `《${song.name || '未命名歌曲'}》已${nextEnabled ? '启用' : '停用'}`, 'success');
    } catch (error) {
      if (error.status === 401) {
        showLogin(error.message);
        return;
      }
      setMessage(listMessage, error.message || '更新失败，请稍后重试', 'error');
      if (button) button.disabled = false;
    } finally {
      busy = false;
    }
  }

  async function removeSong(song, button) {
    if (!window.confirm(`确定删除首页音乐《${song.name || '未命名歌曲'}》吗？此操作不可撤销。`)) return;
    if (busy) return;
    busy = true;
    if (button) button.disabled = true;
    try {
      const data = await api(`/api/admin/home-bgm/${encodeURIComponent(String(song.id))}`, { method: 'DELETE' });
      songs = Array.isArray(data.songs) ? data.songs : [];
      renderSongs();
      setMessage(listMessage, `已删除首页音乐《${song.name || '未命名歌曲'}》`, 'success');
    } catch (error) {
      if (error.status === 401) {
        showLogin(error.message);
        return;
      }
      setMessage(listMessage, error.message || '删除失败，请稍后重试', 'error');
      if (button) button.disabled = false;
    } finally {
      busy = false;
    }
  }

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (loginBtn.disabled) return;
    const username = usernameInput.value.trim();
    const password = passwordInput.value;
    if (!username || !password) {
      setLoginError('请输入维护账号和密码。');
      return;
    }
    setLoginError('');
    loginBtn.disabled = true;
    loginBtn.textContent = '登录中…';
    try {
      const data = await api('/api/song-admin/login', {
        method: 'POST',
        body: { username, password },
      });
      admin = data.admin;
      passwordInput.value = '';
      showConsole();
      await loadAll();
    } catch (error) {
      setLoginError(error.message || '登录失败，请稍后再试');
    } finally {
      loginBtn.disabled = false;
      loginBtn.textContent = '进入首页音乐维护台 →';
    }
  });

  logoutBtn.addEventListener('click', async () => {
    try {
      await api('/api/song-admin/logout', { method: 'POST' });
    } catch {
      // 忽略退出请求的网络错误，仍然回到登录界面
    }
    showLogin();
  });

  refreshBtn.addEventListener('click', () => void loadAll());

  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    renderSongs();
  });

  addForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (adding) return;
    const input = addInput.value.trim();
    if (!input) {
      setMessage(addMessage, '请粘贴网易云歌曲分享文本、链接、短链或歌曲 ID。', 'error');
      addInput.focus();
      return;
    }
    adding = true;
    addBtn.disabled = true;
    addBtn.textContent = '正在校验完整播放…';
    setMessage(addMessage, '正在读取歌曲信息并验证可完整播放（至少 90 秒），请稍候…', 'info');
    try {
      const data = await api('/api/admin/home-bgm', {
        method: 'POST',
        body: { input },
      });
      songs = Array.isArray(data.songs) ? data.songs : songs;
      renderSongs();
      addInput.value = '';
      setMessage(addMessage, `已添加首页音乐：${data.song?.name || '歌曲'}`, 'success');
    } catch (error) {
      if (error.status === 401) {
        showLogin(error.message);
        return;
      }
      setMessage(addMessage, error.message || '添加失败，请稍后重试', 'error');
    } finally {
      adding = false;
      addBtn.disabled = false;
      addBtn.textContent = '识别并添加首页音乐 +';
    }
  });

  listEl.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const song = songs.find((item) => String(item.id) === button.dataset.id);
    if (!song) return;
    if (button.dataset.action === 'toggle-song') void toggleSong(song, button);
    if (button.dataset.action === 'delete-song') void removeSong(song, button);
  });

  async function boot() {
    try {
      const data = await api('/api/song-admin/me');
      admin = data.admin;
      showConsole();
      await loadAll();
    } catch {
      showLogin();
    }
  }

  void boot();
})();
