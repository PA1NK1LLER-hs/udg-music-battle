'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

// MFC reads this file at module load time. In a clean container/systemd
// environment it may not exist yet, so create an empty placeholder first.
const anonymousTokenPath = path.join(os.tmpdir(), 'anonymous_token');
if (!fs.existsSync(anonymousTokenPath)) {
  fs.writeFileSync(anonymousTokenPath, '', 'utf-8');
}

const config = require('./config');

// MFC only initializes global.cnIp inside generateConfig(), not in serveNcmApi().
// When deployed outside mainland China, enable random CN client IP headers.
if (process.env.ENABLE_RANDOM_CN_IP === 'true' && !global.cnIp) {
  try {
    const { generateRandomChineseIP } = require('@mf-creations/neteasecloudmusicapi/util/index');
    global.cnIp = generateRandomChineseIP();
  } catch (error) {
    console.warn('[music] 随机国内 IP 初始化失败，继续启动 MFC：', error.message);
  }
}

const { serveNcmApi } = require('@mf-creations/neteasecloudmusicapi/server');

function parseBase() {
  try {
    const url = new URL(config.MUSIC_API_BASE);
    const host = url.hostname === 'localhost' ? '127.0.0.1' : url.hostname;
    const port = Number(url.port) || 3456;
    return { host, port };
  } catch {
    return { host: '127.0.0.1', port: 3456 };
  }
}

(async () => {
  const { host, port } = parseBase();
  try {
    await serveNcmApi({ port, host, checkVersion: false });
    console.log(`[music] MFC 音乐接口已启动：http://${host}:${port}`);
  } catch (error) {
    console.error('[music] MFC 启动失败', error);
    process.exit(1);
  }
})();
