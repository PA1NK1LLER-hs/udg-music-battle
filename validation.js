'use strict';

const defaultConfig = require('./config');

function validateNickname(value, config = defaultConfig) {
  const nickname = typeof value === 'string' ? value.trim() : '';
  const nickLength = Array.from(nickname).length;
  if (nickLength < 1 || nickLength > config.NICKNAME_MAX) {
    throw Object.assign(new Error(`昵称长度需为 1–${config.NICKNAME_MAX} 个字符`), { code: 'INVALID_PROFILE' });
  }
  if (/[\u0000-\u001f\u007f]/.test(nickname)) {
    throw Object.assign(new Error('昵称包含不支持的控制字符'), { code: 'INVALID_PROFILE' });
  }
  return nickname;
}

function validateProfile(input, config = defaultConfig) {
  if (!input || typeof input !== 'object') {
    throw Object.assign(new Error('请填写昵称和年龄'), { code: 'INVALID_PROFILE' });
  }
  const nickname = validateNickname(input.nickname, config);
  const age = Number(input.age);
  if (!Number.isInteger(age) || age < config.AGE_MIN || age > config.AGE_MAX) {
    throw Object.assign(new Error(`年龄需为 ${config.AGE_MIN}–${config.AGE_MAX} 的整数`), { code: 'INVALID_PROFILE' });
  }
  const gender = typeof input.gender === 'string' ? input.gender.trim() : '';
  if (!config.GENDERS.includes(gender)) {
    throw Object.assign(new Error('请选择性别'), { code: 'INVALID_PROFILE' });
  }
  let wechat = '';
  if (input.wechat !== undefined && input.wechat !== null) {
    if (typeof input.wechat !== 'string') {
      throw Object.assign(new Error('微信号格式不正确'), { code: 'INVALID_PROFILE' });
    }
    wechat = input.wechat.trim();
    if (Array.from(wechat).length > config.WECHAT_MAX) {
      throw Object.assign(new Error(`微信号最多 ${config.WECHAT_MAX} 个字符`), { code: 'INVALID_PROFILE' });
    }
    if (/[\u0000-\u001f\u007f]/.test(wechat)) {
      throw Object.assign(new Error('微信号包含不支持的控制字符'), { code: 'INVALID_PROFILE' });
    }
  }
  return { nickname, age, gender, wechat };
}

function validatePassword(password, config = defaultConfig) {
  if (typeof password !== 'string') {
    throw Object.assign(new Error('请填写密码'), { code: 'INVALID_PASSWORD' });
  }
  const length = Array.from(password).length;
  if (length < config.PASSWORD_MIN || length > config.PASSWORD_MAX) {
    throw Object.assign(new Error(`密码长度需为 ${config.PASSWORD_MIN}–${config.PASSWORD_MAX} 个字符`), {
      code: 'INVALID_PASSWORD',
    });
  }
  if (/[\u0000-\u001f\u007f]/.test(password)) {
    throw Object.assign(new Error('密码包含不支持的控制字符'), { code: 'INVALID_PASSWORD' });
  }
  return password;
}

module.exports = { validateNickname, validateProfile, validatePassword };
