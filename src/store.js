'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const queues = new Map();

function fileFor(dataDir, chatId) {
  return path.join(dataDir, 'users', `${chatId}.json`);
}

function defaultState(chatId) {
  return {
    chatId: String(chatId),
    createdAt: new Date().toISOString(),
    settings: {
      monthlyLimit: 100000,
      dailyTarget: 20000,
      stopAtUsed: 80000,
      countUnconfirmed: true,
    },
    lines: [],
    transfers: [],
    rebases: [],
    pendingBatch: null,
    lastListAt: null,
  };
}

async function readState(dataDir, chatId) {
  try {
    const raw = await fs.readFile(fileFor(dataDir, chatId), 'utf8');
    const parsed = JSON.parse(raw);

    return {
      ...defaultState(chatId),
      ...parsed,
      settings: {
        ...defaultState(chatId).settings,
        ...(parsed.settings || {}),
      },
    };
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return defaultState(chatId);
  }
}

async function writeState(dataDir, state) {
  const file = fileFor(dataDir, state.chatId);

  await fs.mkdir(path.dirname(file), { recursive: true });

  const tmp = `${file}.${process.pid}.tmp`;

  await fs.writeFile(
    tmp,
    JSON.stringify(state, null, 2),
    'utf8'
  );

  await fs.rename(tmp, file);
}

function updateState(dataDir, chatId, mutate) {
  const key = `${dataDir}:${chatId}`;

  const previous = queues.get(key) || Promise.resolve();

  const next = previous.then(async () => {
    const state = await readState(dataDir, chatId);
    const result = await mutate(state);

    await writeState(dataDir, state);

    return result;
  });

  queues.set(key, next.catch(() => {}));

  return next;
}

module.exports = {
  readState,
  writeState,
  updateState,
  defaultState,
  fileFor,
};
