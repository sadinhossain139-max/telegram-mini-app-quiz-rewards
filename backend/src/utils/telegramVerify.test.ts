import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { verifyTelegramInitData } from './telegramVerify';

const TEST_BOT_TOKEN = '123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11';

function buildSignedInitData(
  fields: Record<string, string>,
  botToken = TEST_BOT_TOKEN
): string {
  const sorted = Object.entries(fields).sort(([a], [b]) => a.localeCompare(b));
  const dataCheckString = sorted.map(([k, v]) => `${k}=${v}`).join('\n');
  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();
  const hash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const params = new URLSearchParams({ ...fields, hash });
  return params.toString();
}

test('accepts valid HMAC-SHA256 signed Telegram initData', () => {
  const now = Math.floor(Date.now() / 1000);
  const userJson = JSON.stringify({
    id: 987654321,
    first_name: 'Alice',
    username: 'alice_tg',
  });

  const initData = buildSignedInitData({
    auth_date: String(now),
    query_id: 'AAHdF6IQAAAAAN0XohDhrOrc',
    start_param: 'ref_123456789',
    user: userJson,
  });

  const result = verifyTelegramInitData(initData, TEST_BOT_TOKEN);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.data.user.id, 987654321);
    assert.equal(result.data.user.first_name, 'Alice');
    assert.equal(result.data.user.username, 'alice_tg');
    assert.equal(result.data.startParam, 'ref_123456789');
  }
});

test('rejects tampered initData payload', () => {
  const now = Math.floor(Date.now() / 1000);
  const initData = buildSignedInitData({
    auth_date: String(now),
    user: JSON.stringify({ id: 1, first_name: 'Bob' }),
  });

  const tampered = initData.replace('Bob', 'Mallory');
  const result = verifyTelegramInitData(tampered, TEST_BOT_TOKEN);
  assert.equal(result.ok, false);
});

test('rejects initData signed with wrong bot token', () => {
  const now = Math.floor(Date.now() / 1000);
  const initData = buildSignedInitData(
    {
      auth_date: String(now),
      user: JSON.stringify({ id: 2, first_name: 'Charlie' }),
    },
    'wrong-bot-token'
  );

  const result = verifyTelegramInitData(initData, TEST_BOT_TOKEN);
  assert.equal(result.ok, false);
});

test('rejects expired initData when auth_date exceeds maxAgeSeconds', () => {
  const expiredTimestamp = Math.floor(Date.now() / 1000) - 90000;
  const initData = buildSignedInitData({
    auth_date: String(expiredTimestamp),
    user: JSON.stringify({ id: 3, first_name: 'Dana' }),
  });

  const result = verifyTelegramInitData(initData, TEST_BOT_TOKEN, 3600);
  assert.equal(result.ok, false);
});
