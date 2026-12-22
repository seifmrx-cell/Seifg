

'use strict';

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

const RECEIPT_SCHEMA = {
  type: 'object',
  properties: {
    receipts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kind: {
            type: 'string',
            enum: ['confirmed', 'unconfirmed', 'other']
          },
          line: { type: 'string' },
          amount: { type: 'number' },
          fee: { type: 'number' },
          date: { type: 'string' },
          time: { type: 'string' },
          ref: { type: 'string' },
          confidence: { type: 'number' },
          note: { type: 'string' }
        },
        required: ['kind', 'line', 'amount', 'confidence']
      }
    }
  },
  required: ['receipts']
};

const INTENT_SCHEMA = {
  type: 'object',
  properties: {
    intent: {
      type: 'string',
      enum: [
        'list_lines',
        'start_batch',
        'daily_total',
        'self_report',
        'add_lines',
        'remove_lines',
        'status',
        'duplicates',
        'set_limit',
        'help',
        'unknown'
      ]
    },
    count: { type: 'number' },
    excludeLines: {
      type: 'array',
      items: { type: 'string' }
    },
    excludeUsedToday: { type: 'boolean' },
    requireFullLimit: { type: 'boolean' },
    monthlyLimit: { type: 'number' },
    confidence: { type: 'number' }
  },
  required: ['intent', 'confidence']
};

const LINE_SCHEMA = {
  type: 'object',
  properties: {
    numbers: {
      type: 'array',
      items: { type: 'string' }
    }
  },
  required: ['numbers']
};

const LINE_PROMPT = `
You read screenshots containing Egyptian mobile phone numbers.
Extract every visible 11-digit number starting with 010, 011, 012 or 015.
Never guess missing digits.
Return JSON only.
`;

const RECEIPT_PROMPT = `
You read Egyptian mobile wallet transfer screenshots.
Extract every visible transfer.

Rules:
- Copy the receiving phone number exactly.
- Never guess missing digits.
- amount is the transferred amount only.
- fee is separate from amount.
- confirmed means the transfer succeeded.
- unconfirmed means draft or incomplete.
- other means not a transfer.
- Extract date, time and reference when visible.
- If uncertain, lower confidence.
Return JSON only.
`;

const INTENT_PROMPT = `
Classify the user's Egyptian Arabic message into one intent.

list_lines: wants available phone lines.
start_batch: confirms counting with ابدأ or احسب.
daily_total: asks today's total.
self_report: reports remaining amount on a line.
add_lines: adds phone lines.
remove_lines: removes phone lines.
status: asks remaining balances.
duplicates: asks about duplicate transfers.
set_limit: changes monthly limit.
help: asks for instructions.
unknown: none of the above.

Default count is 10 when asking for lines.
Never invent phone numbers.
Return JSON only.
`;

function createGemini({ apiKey, model }) {
  async function generate({
    systemInstruction,
    parts,
    schema,
    temperature = 0
  }) {
    const body = {
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      },
      contents: [{
        role: 'user',
        parts
      }],
      generationConfig: {
        temperature,
        responseMimeType: 'application/json',
        responseSchema: schema
      }
    };

    for (let attempt = 0; attempt < 3; attempt++) {
      const response = await fetch(
        `${ENDPOINT}/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(90000)
        }
      );

      if (response.status === 429 || response.status >= 500) {
        await new Promise(resolve =>
          setTimeout(resolve, 1500 * (attempt + 1))
        );
        continue;
      }

      if (!response.ok) {
        throw new Error(
          `Gemini ${response.status}: ${(await response.text()).slice(0, 400)}`
        );
      }

      const data = await response.json();

      const result =
        data.candidates?.[0]?.content?.parts
          ?.map(part => part.text || '')
          .join('') || '';

      if (!result.trim()) {
        throw new Error('Gemini returned an empty answer');
      }

      return JSON.parse(result);
    }

    throw new Error('Gemini request failed after retries');
  }

  async function readReceipts({ base64, mimeType }) {
    const result = await generate({
      systemInstruction: RECEIPT_PROMPT,
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64
          }
        },
        {
          text: 'Read this screenshot and extract all transfers.'
        }
      ],
      schema: RECEIPT_SCHEMA
    });

    return Array.isArray(result.receipts)
      ? result.receipts
      : [];
  }

  async function readLineNumbers({ base64, mimeType }) {
    const result = await generate({
      systemInstruction: LINE_PROMPT,
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64
          }
        },
        {
          text: 'Extract all phone numbers.'
        }
      ],
      schema: LINE_SCHEMA
    });

    return Array.isArray(result.numbers)
      ? result.numbers
      : [];
  }

  async function classify(text) {
    return generate({
      systemInstruction: INTENT_PROMPT,
      parts: [{
        text: `Message: ${text}`
      }],
      schema: INTENT_SCHEMA
    });
  }

  return {
    readReceipts,
    readLineNumbers,
    classify
  };
}

module.exports = {
  createGemini,
  RECEIPT_SCHEMA,
  INTENT_SCHEMA,
  LINE_SCHEMA
};
