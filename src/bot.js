
'use strict';

const http = require('node:http');

const { loadConfig } = require('./config');
const { createTelegram } = require('./telegram');
const { createGemini } = require('./gemini');
const store = require('./store');
const reply = require('./reply');

// Open Render port immediately
const port = Number(process.env.PORT || 3000);

const server = http.createServer((req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/plain'
  });
  res.end('Seif AI Bot is running');
});

server.listen(port, '0.0.0.0', () => {
  console.log('PORT OPEN: ' + port);
});

async function main() {
  const config = loadConfig();

  const telegram = createTelegram({
    token: config.telegramToken,
    webhookSecret: config.webhookSecret
  });

  const gemini = createGemini(config);

  console.log('Seif AI starting...');

  const me = await telegram.call('getMe');
  console.log('Connected as @' + me.username);

  telegram.startPolling(async (update) => {
    const message = update.message;

    if (!message || !message.chat) return;

    const chatId = message.chat.id;
    const text = (message.text || '').trim();

    try {
      await telegram.sendTyping(chatId);

      if (text === '/start' || text === '/help') {
        await telegram.sendMessage(chatId, reply.helpText());
        return;
      }

      if (text === '/status') {
        const state = await store.readState(chatId);
        await telegram.sendMessage(chatId, reply.statusText(state));
        return;
      }

      if (text === '/total') {
        const state = await store.readState(chatId);
        await telegram.sendMessage(chatId, reply.helpText);
        return;
      }

      if (text) {
        const result = await gemini.classify(text);
await telegram.sendMessage(chatId, reply.helpText);
        await telegram.sendMessage(
          chatId,
          'تم استلام رسالتك.\nنوع الأمر: ' +
          (result.intent || 'غير محدد')
        );
        return;
      }

      if (message.photo) {
        await telegram.sendMessage(
          chatId,
          'وصلت الصورة. معالجة التحويلات لم تُفعّل بعد.'
        );
      }
    } catch (error) {
      console.error('MESSAGE ERROR FULL:', error.stack || error);

      await telegram.sendMessage(
        chatId,
        'حصل خطأ أثناء معالجة الرسالة.'
      ).catch(() => {});
    }
  });

  console.log('Telegram polling started.');
}

main().catch((error) => {
  console.error('Startup error:', error);
  process.exit(1);
});
