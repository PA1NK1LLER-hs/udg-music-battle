(function () {
  'use strict';

  const players = {
    night: {
      name: '夜航耳机',
      uid: 'UDG-0386',
      avatar: 'av-night',
      online: true,
      busy: false,
      level: 'LV.06 · NIGHT OWL',
      age: '23',
      gender: '男',
      region: '上海',
      games: 46,
      wins: 30,
      rate: '65%',
      streak: 7,
      points: '3,180',
      friendsSince: '2026.11',
      matches: [
        { result: 'W', opponent: 'Koi_7', score: '8 : 6', time: '经典 10 题 · 12-28 20:42' },
        { result: 'W', opponent: '低音猫', score: '9 : 3', time: '经典 10 题 · 12-27 22:05' },
        { result: 'L', opponent: 'MIRA_7', score: '5 : 8', time: '经典 10 题 · 12-27 21:40' }
      ]
    },
    koi: {
      name: 'Koi_7',
      uid: 'UDG-0618',
      avatar: 'av-koi',
      online: true,
      busy: true,
      level: 'LV.08 · BASS DIVER',
      age: '20',
      gender: '女',
      region: '四川',
      games: 61,
      wins: 37,
      rate: '61%',
      streak: 5,
      points: '4,210',
      friendsSince: '2026.11',
      matches: [
        { result: 'L', opponent: '夜航耳机', score: '6 : 8', time: '经典 10 题 · 12-28 20:42' },
        { result: 'W', opponent: 'MIRA_7', score: '7 : 4', time: '经典 10 题 · 12-27 21:52' },
        { result: 'W', opponent: '低音猫', score: '8 : 5', time: '经典 10 题 · 12-26 23:10' }
      ]
    },
    cat: {
      name: '低音猫',
      uid: 'UDG-0472',
      avatar: 'av-cat',
      online: false,
      busy: false,
      level: 'LV.05 · LOW END',
      age: '25',
      gender: '男',
      region: '北京',
      games: 33,
      wins: 16,
      rate: '48%',
      streak: 3,
      points: '1,890',
      friendsSince: '2026.12',
      matches: [
        { result: 'L', opponent: '夜航耳机', score: '3 : 9', time: '经典 10 题 · 12-27 22:05' },
        { result: 'L', opponent: 'MIRA_7', score: '4 : 9', time: '经典 10 题 · 12-27 22:18' },
        { result: 'W', opponent: '唱针', score: '7 : 3', time: '经典 10 题 · 12-26 21:30' }
      ]
    },
    changzhen: {
      name: '唱针',
      uid: 'UDG-0891',
      avatar: 'av-changzhen',
      online: true,
      busy: false,
      level: 'LV.03 · NEEDLE DROP',
      age: '19',
      gender: '女',
      region: '浙江',
      games: 12,
      wins: 5,
      rate: '42%',
      streak: 2,
      points: '760',
      matches: [
        { result: 'L', opponent: '低音猫', score: '3 : 7', time: '经典 10 题 · 12-26 21:30' },
        { result: 'W', opponent: 'MIRA_7', score: '6 : 5', time: '经典 10 题 · 12-26 20:50' },
        { result: 'L', opponent: '小满', score: '4 : 6', time: '经典 10 题 · 12-25 21:15' }
      ]
    },
    miao: {
      name: '小满',
      uid: 'UDG-0555',
      avatar: 'av-miao',
      online: false,
      busy: false,
      level: 'LV.04 · VINYL WAVE',
      age: '22',
      gender: '女',
      region: '江苏',
      games: 24,
      wins: 12,
      rate: '50%',
      streak: 4,
      points: '1,270',
      matches: [
        { result: 'W', opponent: '唱针', score: '6 : 4', time: '经典 10 题 · 12-25 21:15' },
        { result: 'L', opponent: '夜航耳机', score: '3 : 7', time: '经典 10 题 · 12-25 20:40' },
        { result: 'L', opponent: 'Koi_7', score: '5 : 8', time: '经典 10 题 · 12-25 20:10' }
      ]
    }
  };

  const defaultLead = '你的玩家名片与战绩都在这一页。默认只读展示，不会自动弹出输入法；点「编辑资料」才会进入编辑。';
  const editLead = '编辑模式：改完点「保存资料」，或点「取消」回到只读档案。';

  const state = {
    me: {
      name: 'MIRA_7',
      avatar: 'av-mira',
      age: '21',
      gender: '女',
      region: '广东',
      wechat: 'mira_sound'
    },
    friends: ['night', 'koi', 'cat'],
    requests: ['miao'],
    pendingOutgoing: [],
    currentView: 'profile',
    otherId: 'night',
    query: '',
    editing: false,
    invite: null,
    timerId: 0,
    toastId: 0
  };

  const $ = (id) => document.getElementById(id);

  function esc(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function relation(id) {
    if (state.friends.includes(id)) return 'friend';
    if (state.requests.includes(id)) return 'incoming';
    if (state.pendingOutgoing.includes(id)) return 'outgoing';
    return 'stranger';
  }

  function statusInfo(player) {
    if (!player.online) return { dot: 'is-offline', label: '离线' };
    if (player.busy) return { dot: 'is-busy', label: '在线 · 对战中' };
    return { dot: '', label: '在线 · 空闲' };
  }

  function statusMeta(player) {
    const dot = statusInfo(player);
    if (!player.online) return `${dot.label} · 胜率 ${player.rate}`;
    if (player.busy) return `${dot.label} · 胜率 ${player.rate}`;
    return `${dot.label} · 胜率 ${player.rate}`;
  }

  function avatarMarkup(player, sizeClass) {
    return `<div class="${sizeClass}" aria-hidden="true"><svg><use href="#${esc(player.avatar)}"></use></svg></div>`;
  }

  function showToast(message) {
    const toast = $('toast');
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(state.toastId);
    state.toastId = window.setTimeout(function () {
      toast.classList.remove('is-visible');
    }, 2400);
  }

  /* ---------- Profile ---------- */
  function renderProfile() {
    $('chipName').textContent = state.me.name;
    $('chipAvatar').setAttribute('href', '#' + state.me.avatar);
    $('meAvatar').setAttribute('href', '#' + state.me.avatar);
    $('meName').textContent = state.me.name;
    $('meAge').textContent = state.me.age;
    $('meGender').textContent = state.me.gender;
    $('meRegion').textContent = state.me.region;
    $('meWechatValue').textContent = state.me.wechat || '';
    $('meWechatBtn').hidden = !state.me.wechat;
  }

  function toggleEdit(open) {
    state.editing = Boolean(open);
    $('profileReadView').classList.toggle('hidden', state.editing);
    $('profileEditView').classList.toggle('hidden', !state.editing);
    $('profileCardTag').textContent = state.editing ? 'EDITING' : 'READ-ONLY';
    $('profileLead').textContent = state.editing ? editLead : defaultLead;
    $('profileFormError').textContent = '';
    if (state.editing) {
      $('editNick').value = state.me.name;
      $('editAge').value = state.me.age;
      $('editGender').value = state.me.gender;
      $('editWechat').value = state.me.wechat || '';
      // Intentionally no .focus() here: switching into edit mode never opens the keyboard by itself.
    }
  }

  function handleProfileSubmit(event) {
    event.preventDefault();
    const nick = $('editNick').value.trim();
    const ageRaw = $('editAge').value.trim();
    const age = Number(ageRaw);
    const gender = $('editGender').value;
    const wechat = $('editWechat').value.trim();
    if (!nick || nick.length > 12) {
      $('profileFormError').textContent = '昵称不能为空，最多 12 个字符。';
      return;
    }
    if (!Number.isInteger(age) || age < 1 || age > 120) {
      $('profileFormError').textContent = '年龄请输入 1–120 之间的整数。';
      return;
    }
    if (!gender) {
      $('profileFormError').textContent = '请选择性别。';
      return;
    }
    if (wechat.length > 40) {
      $('profileFormError').textContent = '微信号最多 40 个字符。';
      return;
    }
    state.me.name = nick;
    state.me.age = String(age);
    state.me.gender = gender;
    state.me.wechat = wechat;
    renderProfile();
    toggleEdit(false);
    showToast('资料已保存');
  }

  async function copyWechat() {
    const value = state.me.wechat;
    if (!value) {
      showToast('还没有填写微信号');
      return;
    }
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
        copied = true;
      }
    } catch (error) {
      copied = false;
    }
    if (!copied) {
      const area = document.createElement('textarea');
      area.value = value;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      area.style.top = '0';
      document.body.appendChild(area);
      area.select();
      try {
        copied = document.execCommand('copy');
      } catch (error) {
        copied = false;
      }
      area.remove();
    }
    showToast(copied ? '微信号已复制' : '复制失败，请手动选择复制');
  }

  /* ---------- Friends, requests, search ---------- */
  function sortFriends(a, b) {
    const pa = players[a];
    const pb = players[b];
    const rank = (p) => (!p.online ? 2 : p.busy ? 1 : 0);
    return rank(pa) - rank(pb);
  }

  function renderSnapshot() {
    const online = state.friends
      .map((id) => players[id])
      .filter((player) => player.online);
    const summary = online.length
      ? online.slice(0, 2).map((player) => player.name).join('、') + ' 正在线'
      : '好友暂时都不在线';
    $('snapshotOnlineText').textContent = summary;
    $('snapshotWinTag').textContent = online.length + ' ONLINE';
  }

  function renderFriends() {
    const list = $('friendList');
    const sorted = state.friends.slice().sort(sortFriends);
    if (!sorted.length) {
      list.innerHTML = '<div class="empty-note">还没有好友。去左侧搜索昵称，发出第一份好友申请吧。</div>';
    } else {
      list.innerHTML = sorted.map(function (id) {
        const p = players[id];
        const info = statusInfo(p);
        let action;
        if (p.online && !p.busy) {
          action = `<button class="btn btn-primary btn-small friend-action" type="button" data-invite="${id}">邀请对战</button>`;
        } else if (p.online && p.busy) {
          action = `<button class="btn btn-small friend-action" type="button" disabled>对战中</button>`;
        } else {
          action = `<button class="btn btn-small friend-action" type="button" disabled>离线</button>`;
        }
        return `
          <div class="person-row friend-row ${p.online ? '' : 'is-offline'}">
            ${avatarMarkup(p, 'avatar-sm')}
            <div class="person-main">
              <button class="person-name-btn" type="button" data-profile="${id}">${esc(p.name)} <i class="status-dot ${info.dot}" aria-hidden="true"></i></button>
              <div class="person-sub">${esc(statusMeta(p))}</div>
            </div>
            ${action}
          </div>`;
      }).join('');
    }
    const onlineCount = state.friends.filter((id) => players[id].online).length;
    $('friendCountText').textContent = `${state.friends.length} 位好友 · ${onlineCount} 在线`;
    $('onlineFriendChip').textContent = `${onlineCount} 位好友在线`;
    renderSnapshot();
  }

  function renderRequests() {
    const list = $('requestList');
    const requests = state.requests;
    $('requestCount').textContent = requests.length ? `${requests.length} PENDING` : 'CLEAR';
    if (!requests.length) {
      list.innerHTML = '<div class="empty-note">暂无新的好友申请。</div>';
      return;
    }
    list.innerHTML = requests.map(function (id) {
      const p = players[id];
      return `
        <div class="person-row request-row">
          ${avatarMarkup(p, 'avatar-sm')}
          <div class="person-main">
            <button class="person-name-btn" type="button" data-profile="${id}">${esc(p.name)}</button>
            <div class="person-sub">想加你为好友</div>
          </div>
          <div class="request-actions">
            <button class="btn btn-primary btn-small" type="button" data-action="accept-request" data-user="${id}">同意</button>
            <button class="btn btn-outline btn-small" type="button" data-action="ignore-request" data-user="${id}">忽略</button>
          </div>
        </div>`;
    }).join('');
  }

  function searchAction(id) {
    const rel = relation(id);
    if (rel === 'friend') {
      return `<button class="btn btn-outline btn-small" type="button" data-profile="${id}">查看资料</button>`;
    }
    if (rel === 'incoming') {
      return `<button class="btn btn-primary btn-small" type="button" data-action="accept-request" data-user="${id}">同意</button>`;
    }
    if (rel === 'outgoing') {
      return '<button class="btn btn-small" type="button" disabled>已申请</button>';
    }
    return `<button class="btn btn-outline btn-small" type="button" data-action="add-friend" data-user="${id}">添加好友</button>`;
  }

  function renderSearch() {
    const query = state.query.trim();
    const allIds = Object.keys(players);
    const ids = query
      ? allIds.filter((id) => players[id].name.toLowerCase().includes(query.toLowerCase()))
      : ['changzhen', 'miao', 'night'];
    $('searchTitle').textContent = query ? `搜索结果 · “${query}”` : '推荐玩家';
    $('searchCount').textContent = `${ids.length} 位`;
    const list = $('searchResults');
    if (!ids.length) {
      list.innerHTML = `<div class="empty-note">没有找到昵称包含「${esc(query)}」的玩家。换个关键词试试。</div>`;
      return;
    }
    list.innerHTML = ids.map(function (id) {
      const p = players[id];
      const rel = relation(id);
      const sub = rel === 'incoming'
        ? `${statusInfo(p).label} · 已向你申请`
        : statusMeta(p);
      return `
        <div class="person-row ${p.online ? '' : 'is-offline'}">
          ${avatarMarkup(p, 'avatar-sm')}
          <div class="person-main">
            <button class="person-name-btn" type="button" data-profile="${id}">${esc(p.name)} <i class="status-dot ${statusInfo(p).dot}" aria-hidden="true"></i></button>
            <div class="person-sub">${esc(sub)}</div>
          </div>
          ${searchAction(id)}
        </div>`;
    }).join('');
  }

  function renderAll() {
    renderProfile();
    renderFriends();
    renderRequests();
    renderSearch();
    renderOther(state.otherId);
  }

  /* ---------- Other player ---------- */
  function renderOther(id) {
    const key = players[id] ? id : 'night';
    const p = players[key];
    const info = statusInfo(p);
    const rel = relation(key);
    const badgeClass = p.online && !p.busy ? 'badge acid' : 'badge';
    const relationBadge = rel === 'friend' ? '<span class="badge cyan">已是好友</span>' : '';
    $('otherCardBody').innerHTML = `
      <div class="player-head">
        ${avatarMarkup(p, 'avatar-lg')}
        <div class="player-head-main">
          <h2 class="player-name">${esc(p.name)}</h2>
          <div class="badge-row">
            <span class="${badgeClass}"><i class="status-dot ${info.dot}" aria-hidden="true"></i>${esc(info.label)}</span>
            <span class="badge">${esc(p.level)}</span>
            ${relationBadge}
          </div>
        </div>
      </div>
      <dl class="meta-grid">
        <div class="meta-cell"><dt>AGE / 年龄</dt><dd>${esc(p.age)}</dd></div>
        <div class="meta-cell"><dt>GENDER / 性别</dt><dd>${esc(p.gender)}</dd></div>
        <div class="meta-cell"><dt>REGION / 地区</dt><dd>${esc(p.region)}</dd></div>
      </dl>
      <hr class="card-rule">
      <div class="inline-actions">${otherActions(key, p, rel)}</div>
      <p class="action-hint">${otherHint(p, rel)}</p>
      <div class="card-id">
        <span>PLAYER ID // ${esc(p.uid)}</span>
        <span>${rel === 'friend' ? 'FRIEND SINCE ' + esc(p.friendsSince) : 'PUBLIC PROFILE'}</span>
      </div>`;

    $('otherStats').innerHTML = `
      <div class="stat-tile">
        <span class="stat-label">对局 / GAMES</span>
        <strong class="stat-value">${p.games}</strong>
        <span class="stat-sub">全部对局</span>
      </div>
      <div class="stat-tile">
        <span class="stat-label">胜场 / WINS</span>
        <strong class="stat-value">${p.wins}</strong>
        <span class="stat-sub">胜 ${p.wins} · 负 ${p.games - p.wins}</span>
      </div>
      <div class="stat-tile is-acid">
        <span class="stat-label">胜率 / RATE</span>
        <strong class="stat-value">${esc(p.rate)}</strong>
        <span class="stat-sub">公开战绩</span>
      </div>
      <div class="stat-tile">
        <span class="stat-label">最高连胜</span>
        <strong class="stat-value">${p.streak}</strong>
        <span class="stat-sub">BEST STREAK</span>
      </div>`;
    $('otherPoints').textContent = p.points;
    $('otherMatches').innerHTML = p.matches.map(function (match) {
      const win = match.result === 'W';
      return `
        <div class="match-row">
          <span class="result-badge ${win ? 'win' : 'loss'}" aria-label="${win ? '胜' : '负'}">${match.result}</span>
          <div class="match-main">
            <span class="match-opponent">vs ${esc(match.opponent)}</span>
            <span class="match-meta">${esc(match.time)}</span>
          </div>
          <span class="match-score">${esc(match.score)}</span>
        </div>`;
    }).join('');
  }

  function otherActions(id, p, rel) {
    if (rel === 'friend') {
      if (p.online && !p.busy) {
        return `<button class="btn btn-primary" type="button" data-invite="${id}">邀请对战</button>`;
      }
      if (p.online && p.busy) {
        return '<button class="btn" type="button" disabled>对战中 · 稍后再邀请</button>';
      }
      return '<button class="btn" type="button" disabled>离线 · 暂时无法邀请</button>';
    }
    if (rel === 'incoming') {
      return `<button class="btn btn-primary" type="button" data-action="accept-request" data-user="${id}">同意好友申请</button><button class="btn btn-outline" type="button" data-action="ignore-request" data-user="${id}">忽略</button>`;
    }
    if (rel === 'outgoing') {
      return '<button class="btn" type="button" disabled>申请已发送 · 等待同意</button>';
    }
    return `<button class="btn btn-primary" type="button" data-action="add-friend" data-user="${id}">加为好友</button>`;
  }

  function otherHint(p, rel) {
    if (rel === 'friend') {
      if (p.online && !p.busy) return '双方都在线且对方空闲，可以邀请来一局听歌识曲。邀请 30 秒内有效。';
      if (p.online && p.busy) return '对方正在对局中，结束后才能邀请。';
      return '对方当前离线，等 TA 上线且空闲后再来邀请。';
    }
    if (rel === 'incoming') return '对方已经向你发来好友申请，同意后即可互相出现在好友列表。';
    if (rel === 'outgoing') return '好友申请等待对方回应；对方同意后即可邀请对战。';
    if (p.online) return '对方在线，但还不是好友。先发送好友申请，同意后才能邀请对战。';
    return '添加好友不需要对方在线；同意后，等对方上线且空闲才能邀请对战。';
  }

  /* ---------- Actions ---------- */
  function openProfile(id) {
    state.otherId = players[id] ? id : 'night';
    renderOther(state.otherId);
    setView('other');
  }

  function addFriend(id) {
    if (!players[id] || relation(id) !== 'stranger') return;
    state.pendingOutgoing.push(id);
    renderFriends();
    renderSearch();
    renderOther(state.otherId);
    showToast(`已向 ${players[id].name} 发送好友申请`);
  }

  function acceptRequest(id) {
    if (!players[id] || !state.requests.includes(id)) return;
    state.requests = state.requests.filter((item) => item !== id);
    state.pendingOutgoing = state.pendingOutgoing.filter((item) => item !== id);
    if (!state.friends.includes(id)) state.friends.push(id);
    renderFriends();
    renderRequests();
    renderSearch();
    renderOther(state.otherId);
    showToast(`已和 ${players[id].name} 成为好友`);
  }

  function ignoreRequest(id) {
    if (!players[id] || !state.requests.includes(id)) return;
    state.requests = state.requests.filter((item) => item !== id);
    renderRequests();
    renderSearch();
    renderOther(state.otherId);
    showToast(`已忽略 ${players[id].name} 的好友申请`);
  }

  /* ---------- Invite dialog ---------- */
  function inviteFriend(id) {
    const p = players[id];
    if (!p) return;
    const rel = relation(id);
    if (rel !== 'friend') {
      showToast('加为好友后才能邀请对战');
      return;
    }
    if (!p.online) {
      showToast('对方当前离线，暂时不能邀请');
      return;
    }
    if (p.busy) {
      showToast('对方正在对战中，请稍后再邀请');
      return;
    }
    openInvite('outgoing', id);
  }

  function openInvite(type, id) {
    const p = players[id];
    if (!p) return;
    closeInvite();
    const incoming = type === 'incoming';
    state.invite = { type: incoming ? 'incoming' : 'outgoing', userId: id, remaining: 30 };
    $('inviteWinTitle').textContent = incoming ? 'INCOMING_INVITE.EXE' : 'OUTGOING_INVITE.EXE';
    const info = statusInfo(p);
    $('inviteBody').innerHTML = `
      <p class="modal-kicker">${incoming ? 'INCOMING // 对战邀请' : 'OUTGOING // 对战邀请'}</p>
      <h2 class="modal-title" id="inviteTitle">${incoming ? '来一把？' : '邀请已发出'}</h2>
      <p class="modal-desc" id="inviteDesc">${incoming ? `${esc(p.name)} 邀请你来一局听歌识曲。` : `等待 ${esc(p.name)} 接受…`}</p>
      <div class="invite-player">
        ${avatarMarkup(p, 'avatar-md')}
        <div>
          <strong>${esc(p.name)}</strong>
          <span>${esc(info.label)} · 胜率 ${esc(p.rate)}</span>
        </div>
      </div>
      <div class="invite-timer" id="inviteTimer">
        <span id="inviteTimerLabel">${incoming ? '邀请将在倒计时结束后失效' : '等待对方回应'}</span>
        <strong id="inviteTimerValue">00:30</strong>
      </div>
      <div class="modal-actions">
        ${incoming
          ? '<button type="button" class="btn btn-primary" data-modal-action="accept">接受并开始</button><button type="button" class="btn btn-outline" data-modal-action="decline">婉拒</button>'
          : '<button type="button" class="btn btn-outline" data-modal-action="cancel">取消邀请</button>'}
      </div>
      <p class="modal-foot">${incoming
        ? '只有双方同时在线时才能进入对局；30 秒内未回应，邀请自动失效。'
        : '对方接受后会直接进入对局室；若对方离线、拒绝或 30 秒内未回应，邀请自动失效。'}</p>`;
    $('inviteModal').hidden = false;
    document.body.classList.add('modal-open');
    updateInviteTimer();
    state.timerId = window.setInterval(function () {
      if (!state.invite) return;
      state.invite.remaining -= 1;
      updateInviteTimer();
      if (state.invite.remaining <= 0) {
        window.clearInterval(state.timerId);
        state.timerId = 0;
        expireInvite();
      }
    }, 1000);
  }

  function updateInviteTimer() {
    if (!state.invite) return;
    const value = Math.max(0, state.invite.remaining);
    const el = $('inviteTimerValue');
    if (el) el.textContent = '00:' + String(value).padStart(2, '0');
  }

  function expireInvite() {
    if (!state.invite) return;
    const timer = $('inviteTimer');
    if (timer) timer.classList.add('is-expired');
    const label = $('inviteTimerLabel');
    if (label) label.textContent = '邀请已失效';
    const desc = $('inviteDesc');
    if (desc) {
      desc.textContent = state.invite.type === 'incoming'
        ? '邀请已过期，对方需要重新发起。'
        : '对方没有在 30 秒内回应，邀请已失效。';
    }
    const actions = document.querySelector('#inviteBody .modal-actions');
    if (actions) {
      actions.innerHTML = '<button type="button" class="btn btn-outline" data-modal-action="close">关闭</button>';
    }
  }

  function closeInvite() {
    if (state.timerId) {
      window.clearInterval(state.timerId);
      state.timerId = 0;
    }
    state.invite = null;
    $('inviteModal').hidden = true;
    document.body.classList.remove('modal-open');
  }

  /* ---------- View switching ---------- */
  function setView(view) {
    const next = ['profile', 'friends', 'other'].includes(view) ? view : 'profile';
    state.currentView = next;
    document.querySelectorAll('[data-screen]').forEach(function (section) {
      section.classList.toggle('is-active', section.dataset.screen === next);
    });
    if (next === 'profile') {
      if (state.editing) toggleEdit(false);
      renderProfile();
    }
    if (next === 'friends') renderFriends();
    if (next === 'other') renderOther(state.otherId);
    document.querySelectorAll('[data-nav]').forEach(function (nav) {
      const active = nav.dataset.nav === next || (next === 'other' && nav.dataset.nav === 'friends');
      nav.classList.toggle('is-active', active);
      if (active) nav.setAttribute('aria-current', 'page');
      else nav.removeAttribute('aria-current');
    });
    document.querySelectorAll('.proto-bar button[data-view]').forEach(function (button) {
      button.classList.toggle('is-active', button.dataset.view === next);
    });
    window.scrollTo(0, 0);
  }

  /* ---------- Events ---------- */
  document.addEventListener('click', function (event) {
    const el = event.target.closest('[data-view], [data-action], [data-profile], [data-invite]');
    if (!el || el.disabled) return;
    if (el.dataset.view) {
      event.preventDefault();
      const view = el.dataset.view;
      if (view === 'home' || view === 'library') {
        showToast(view === 'home' ? '这是资料/好友页设计预览；对局入口沿用现站。' : '这是资料/好友页设计预览；音乐人名册沿用现站。');
        return;
      }
      if (view === 'other') {
        openProfile(el.dataset.user || state.otherId);
        return;
      }
      setView(view);
      return;
    }
    if (el.dataset.action === 'edit-profile') {
      toggleEdit(true);
      return;
    }
    if (el.dataset.action === 'cancel-edit') {
      toggleEdit(false);
      return;
    }
    if (el.dataset.action === 'copy-wechat') {
      copyWechat();
      return;
    }
    if (el.dataset.action === 'preview-incoming') {
      setView('friends');
      openInvite('incoming', 'night');
      return;
    }
    if (el.dataset.action === 'add-friend') {
      addFriend(el.dataset.user);
      return;
    }
    if (el.dataset.action === 'accept-request') {
      acceptRequest(el.dataset.user);
      return;
    }
    if (el.dataset.action === 'ignore-request') {
      ignoreRequest(el.dataset.user);
      return;
    }
    if (el.dataset.profile) {
      openProfile(el.dataset.profile);
      return;
    }
    if (el.dataset.invite) inviteFriend(el.dataset.invite);
  });

  $('inviteModal').addEventListener('click', function (event) {
    const button = event.target.closest('[data-modal-action]');
    if (!button) {
      if (event.target === $('inviteModal')) closeInvite();
      return;
    }
    const action = button.dataset.modalAction;
    const invite = state.invite;
    if (!invite) return;
    const name = players[invite.userId] ? players[invite.userId].name : '对方';
    if (action === 'accept') {
      closeInvite();
      showToast(`已接受 ${name} 的邀请，正在进入对局室…`);
      return;
    }
    if (action === 'decline') {
      closeInvite();
      showToast(`已婉拒 ${name} 的邀请`);
      return;
    }
    if (action === 'cancel') {
      closeInvite();
      showToast(`已取消对 ${name} 的邀请`);
      return;
    }
    if (action === 'close') closeInvite();
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !$('inviteModal').hidden) closeInvite();
  });

  $('profileForm').addEventListener('submit', handleProfileSubmit);
  $('searchForm').addEventListener('submit', function (event) {
    event.preventDefault();
    state.query = $('searchInput').value.trim();
    renderSearch();
  });
  $('searchInput').addEventListener('input', function () {
    if ($('searchInput').value.trim() === '' && state.query !== '') {
      state.query = '';
      renderSearch();
    }
  });

  /* ---------- Boot ---------- */
  const params = new URLSearchParams(window.location.search);
  if (params.get('clean') === '1') document.body.classList.add('clean');
  renderAll();
  const initialView = params.get('view') || 'profile';
  if (initialView === 'invite') {
    setView('friends');
    openInvite('incoming', 'night');
  } else if (initialView === 'other') {
    openProfile(params.get('user') || 'night');
  } else {
    setView(initialView);
  }
  if (params.get('modal') === 'out') {
    setView('friends');
    openInvite('outgoing', params.get('user') || 'night');
  }
}());
