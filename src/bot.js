

'use strict';

const { loadConfig } = require('./config');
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
  console.log(`Connected as @${me.username}`);

  await telegram.startPolling(async (update) => {
  const message = update.message;
  if (!message) return;
      const chatId = message.chat.id;
      const text = message.text || '';

      if (text === '/start' || text === '/help') {
        await telegram.sendMessage(
          chatId,
          reply.helpText()
        );
        return;
      }

      if (text === '/status') {
        const state = await store.readState(chatId);
        await telegram.sendMessage(
          chatId,
          reply.statusText(state)
        );
        return;
      }

      if (text === '/total') {
        const state = await store.readState(chatId);
        await telegram.sendMessage(
          chatId,
          reply.dailyTotal(state)
        );
        return;
      }

      if (text) {
        const result = await gemini.classify(text);
        await telegram.sendMessage(
          chatId,
          `تم استلام رسالتك.\nنوع الأمر: ${result.intent || 'غير محدد'}`
        );
        return;
      }

      await telegram.sendMessage(
        chatId,
        'وصلتني الرسالة. ابعت /help لمعرفة الأوامر.'
      );

    } catch (error) {
      console.error('Message error:', error);
    }
  });
}

main().catch((error) => {
  console.error('Startup error:', error);
  process.exit(1);
});
