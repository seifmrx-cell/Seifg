
const http = require("http");

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const GEMINI_KEY = process.env.GEMINI_API_KEY;

const MODEL = "gemini-2.5-flash";

const API =
  `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${GEMINI_KEY}`;

const TELEGRAM =
  `https://api.telegram.org/bot${BOT_TOKEN}`;

const conversations = new Map();

const SYSTEM_PROMPT = `
أنت Seif AI، مساعد ذكاء اصطناعي ذكي.
تحدث باللغة العربية المصرية العامية.
كن مباشرًا وذكيًا وخفيف الظل.
افهم سياق الكلام السابق ولا تكرر نفسك.
قدم إجابات مفيدة وواضحة.
`;

async function askGemini(chatKey, message) {
  let history = conversations.get(chatKey) || [];

  history.push({
    role: "user",
    parts: [{ text: message }]
  });

  if (history.length > 20) {
    history = history.slice(-20);
  }

  const response = await fetch(API, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }]
      },
      contents: history,
      generationConfig: {
        temperature: 0.8,
        maxOutputTokens: 2048
      }
    })
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message || "Gemini API error");
  }

  const answer =
    data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

  if (!answer) {
    throw new Error("Gemini returned an empty response");
  }

  history.push({
    role: "model",
    parts: [{ text: answer }]
  });

  conversations.set(chatKey, history);

  return answer;
}

async function sendMessage(chatId, text, replyTo) {
  const chunks = text.match(/[\s\S]{1,4000}/g) || [""];

  for (const chunk of chunks) {
    await fetch(`${TELEGRAM}/sendMessage`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        chat_id: chatId,
        text: chunk,
        reply_to_message_id: replyTo
      })
    });
  }
}

async function handleMessage(message) {
  if (!message.text || message.from?.is_bot) return;

  const text = message.text.trim();

  const chatId = message.chat.id;
  const userId = message.from.id;
  const chatKey = `${chatId}:${userId}`;

  if (text === "/start") {
    return sendMessage(
      chatId,
      "أهلاً! أنا Seif AI 🤖 جاهز أساعدك.",
      message.message_id
    );
  }

  if (text === "/reset") {
    conversations.delete(chatKey);
    return sendMessage(
      chatId,
      "تم بدء محادثة جديدة 🧠",
      message.message_id
    );
  }

  try {
    await fetch(`${TELEGRAM}/sendChatAction`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        action: "typing"
      })
    });

    const answer = await askGemini(chatKey, text);

    await sendMessage(chatId, answer, message.message_id);

  } catch (error) {
    console.error(error);
    await sendMessage(
      chatId,
      "حصل خطأ، حاول تاني بعد شوية.",
      message.message_id
    );
  }
}

async function startBot() {
  if (!BOT_TOKEN || !GEMINI_KEY) {
    throw new Error("Missing API keys");
  }

  let offset = 0;

  console.log("Seif AI is running!");

  while (true) {
    try {
      const response = await fetch(
        `${TELEGRAM}/getUpdates?offset=${offset}&timeout=30`
      );

      const data = await response.json();

      if (!data.ok) {
        throw new Error(data.description);
      }

      for (const update of data.result) {
        offset = update.update_id + 1;

        if (update.message) {
          await handleMessage(update.message);
        }
      }

    } catch (error) {
      console.error("Polling error:", error.message);
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
}

http.createServer((req, res) => {
  res.writeHead(200);
  res.end("Seif AI is alive!");
}).listen(process.env.PORT || 3000, "0.0.0.0");

startBot();
