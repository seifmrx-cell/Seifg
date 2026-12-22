

'use strict';

function createTelegram({ token, webhookSecret }) {
  const api = (method) =>
    `https://api.telegram.org/bot${token}/${method}`;

  async function call(method, payload = {}) {
    const response = await fetch(api(method), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(70000)
    });

    const data = await response.json().catch(() => ({}));

    if (!data.ok) {
      throw new Error(
        `Telegram ${method} failed: ${
          data.description || response.status
        }`
      );
    }

    return data.result;
  }

  async function getUpdates(offset, timeoutSeconds = 30) {
    try {
      return await call('getUpdates', {
        offset,
        timeout: timeoutSeconds,
        allowed_updates: ['message']
      });
    } catch (error) {
      if (String(error.message).includes('409')) {
        throw new Error(
          'getUpdates 409: a webhook is set. Delete webhook first.'
        );
      }
      throw error;
    }
  }

  async function sendMessage(chatId, text, extra = {}) {
    return call('sendMessage', {
      chat_id: chatId,
      text,
      link_preview_options: {
        is_disabled: true
      },
      ...extra
    });
  }

  async function sendTyping(chatId) {
    return call('sendChatAction', {
      chat_id: chatId,
      action: 'typing'
    }).catch(() => {});
  }

  async function downloadFile(fileId) {
    const file = await call('getFile', {
      file_id: fileId
    });

    const url =
      `https://api.telegram.org/file/bot${token}/${file.file_path}`;

    const response = await fetch(url, {
      signal: AbortSignal.timeout(60000)
    });

    if (!response.ok) {
      throw new Error(`Download failed: ${response.status}`);
    }

    const buffer = Buffer.from(
      await response.arrayBuffer()
    );

    return {
      buffer,
      filePath: file.file_path
    };
  }

  function startPolling(onUpdate, {
    timeoutSeconds = 30
  } = {}) {
    let offset = 0;
    let stopped = false;

    async function loop() {
      while (!stopped) {
        try {
          const updates = await getUpdates(
            offset,
            timeoutSeconds
          );

          for (const update of updates) {
            offset = update.update_id + 1;

            try {
              await onUpdate(update);
            } catch (error) {
              console.error(
                'handler error:',
                error.message
              );
            }
          }
        } catch (error) {
          console.error(
            'polling error:',
            error.message
          );

          await new Promise(resolve =>
            setTimeout(resolve, 3000)
          );
        }
      }
    }

    loop();

    return {
      stop: () => {
        stopped = true;
      }
    };
  }

  function startWebhook(onUpdate, { port, url }) {
    const http = require('node:http');

    const server = http.createServer((req, res) => {
      if (req.method !== 'POST') {
        res.writeHead(405).end();
        return;
      }

      if (
        webhookSecret &&
        req.headers[
          'x-telegram-bot-api-secret-token'
        ] !== webhookSecret
      ) {
        res.writeHead(401).end();
        return;
      }

      let body = '';

      req.on('data', chunk => {
        body += chunk;

        if (body.length > 1024 * 1024) {
          req.destroy();
        }
      });

      req.on('end', () => {
        try {
          const update = JSON.parse(body);

          res.writeHead(200, {
            'Content-Type': 'application/json'
          }).end('{"ok":true}');

          onUpdate(update).catch(error =>
            console.error(
              'handler error:',
              error.message
            )
          );
        } catch (error) {
          res.writeHead(400).end();
          console.error(
            'bad update:',
            error.message
          );
        }
      });
    });

    server.listen(port, () => {
      call('setWebhook', {
        url,
        secret_token: webhookSecret || undefined,
        allowed_updates: ['message']
      })
        .then(() => {
          console.log(`Webhook set to ${url}`);
        })
        .catch(error => {
          console.error(
            'setWebhook failed:',
            error.message
          );
        });
    });

    return {
      stop: () => server.close()
    };
  }

  return {
    call,
    getUpdates,
    sendMessage,
    sendTyping,
    downloadFile,
    startPolling,
    startWebhook
  };
}

module.exports = {
  createTelegram
};
