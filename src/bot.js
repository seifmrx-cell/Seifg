
'use strict';
const http = require('node:http');
const { loadConfig } = require('./config');
const port = Number(process.env.PORT) || 3000;

const server = http.createServer((req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/plain'
  });
  res.end('Seif AI Bot is running');
});

server.listen(port, '0.0.0.0', () => {
  console.log('Server listening on port ' + port);
});
const { createTelegram } = require('./telegram');
const { createGemini } = require('./gemini');
const store = require('./store');
const reply = require('./reply');

async function main() {
  const config = loadConfig();

  const telegram = createTelegram({
    token: config.telegramToken,
    webhookSecret: config.webhookSecret
  });

  const gemini = createGemini(config);

  console.log('Seif AI starting...');

  // Verify Telegram connection
  const me = await telegram.call('getMe');
  console.log('Connected as @' + me.username);

  // Start receiving Telegram updates
  telegram.startPolling(async (update) => {
    const message = update.message;

    if (!message || !message.chat) {
      return;
    }

    const chatId = message.chat.id;
    const text = (message.text || '').trim();

    try {
      await telegram.sendTyping(chatId);

      // Start and help
      if (text === '/start' || text === '/help') {
        await telegram.sendMessage(
          chatId,
          reply.helpText()
        );
        return;
      }

      // Account status
      if (text === '/status') {
        const state = await store.readState(chatId);

        await telegram.sendMessage(
          chatId,
          reply.statusText(state)
        );
        return;
      }

      // Today's total
      if (text === '/total') {
        const state = await store.readState(chatId);

        await telegram.sendMessage(
          chatId,
          reply.dailyTotal(state)
        );
        return;
      }

      // Empty message
      if (!text && !message.photo) {
        await telegram.sendMessage(
          chatId,
          'ابعت رسالة نصية أو صورة تحويل.'
        );
        return;
      }

      // Text classification
      if (text) {
        const result = await gemini.classify(text);

        await telegram.sendMessage(
          chatId,
          'تم استلام رسالتك.\nنوع الأمر: ' +
          (result.intent || 'غير محدد')
        );
        return;
      }

      // Image handling will be added after verifying
      // the exact Gemini receipt-reading interface.
      if (message.photo) {
        await telegram.sendMessage(
          chatId,
          'وصلت الصورة. معالجة التحويلات لم تُفعّل بعد.'
        );
        return;
      }

    } catch (error) {
      console.error('Message error:', error);

      await telegram.sendMessage(
        chatId,
        'حصل خطأ أثناء معالجة الرسالة. راجع Logs.'
      ).catch(() => {});
    }
  });

  console.log('Telegram polling started.');
}

main().catch((error) => {
  console.error('Startup error:', error);
  process.exit(1);
});
