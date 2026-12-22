

'use strict';

const fs = require('node:fs');

function loadDotEnv(file = '.env') {
  let content = '';

  try {
    content = fs.readFileSync(file, 'utf8');
  } catch {
    return;
  }

  for (const line of content.split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);

    if (!match) continue;

    const [, key, raw] = match;

    if (process.env[key] !== undefined) continue;

    process.env[key] = raw.replace(/^['"]|['"]$/g, '');
  }
}

function loadConfig(env = process.env) {
  loadDotEnv();

  const required = [
    'TELEGRAM_BOT_TOKEN',
    'GEMINI_API_KEY'
  ];

  for (const key of required) {
    if (!env[key]) {
      throw new Error(`Missing ${key}`);
    }
  }

  return {
    telegramToken: env.TELEGRAM_BOT_TOKEN,
    geminiKey: env.GEMINI_API_KEY,
    geminiModel: env.GEMINI_MODEL || 'gemini-2.5-flash',
    timeZone: 'Africa/Cairo',
    dataDir: env.DATA_DIR || './data',

    allowedChatIds: (env.ALLOWED_CHAT_IDS || '')
      .split(',')
      .map(id => id.trim())
      .filter(Boolean),

    webhookUrl: '',
    webhookSecret: '',
    port: Number(env.PORT || 3000)
  };
}

module.exports = { loadConfig };
