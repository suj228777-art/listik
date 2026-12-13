import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { decide, buildMessage, localParts } from './schedule.js';
import worker from './worker.js';

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const rawPub = (jwk) => Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]);

// ---------- 1. Логика расписания ----------
const TZ = 'Europe/Paris'; // зима: UTC+1
const at = (iso) => new Date(iso);
const sub = (o = {}) => ({ tz: TZ, date: '2026-12-12', total: 3, done: 1, streak: 4, lastSlot: null, ...o });

// 11:00 по Парижу = 10:00 UTC
assert.equal(decide(sub(), at('2026-12-12T10:00:00Z')).send, true, '11:00 отправляем');
assert.equal(decide(sub(), at('2026-12-12T10:29:00Z')).send, true, 'внутри окна 30 мин');
assert.equal(decide(sub(), at('2026-12-12T10:30:00Z')).send, false, 'окно закрыто');
assert.equal(decide(sub(), at('2026-12-12T09:50:00Z')).send, false, '10:50 — рано');

for (const h of [17, 19, 21, 23]) {
  const utc = `2026-12-12T${String(h - 1).padStart(2, '0')}:10:00Z`;
  assert.equal(decide(sub(), at(utc)).send, true, `${h}:00 отправляем`);
}
for (const h of [12, 15, 18, 20, 22]) {
  const utc = `2026-12-12T${String(h - 1).padStart(2, '0')}:00:00Z`;
  assert.equal(decide(sub(), at(utc)).send, false, `${h}:00 — не слот`);
}

// Все дела готовы, но свет ещё не зажжён — напоминаем о завершении дня.
assert.equal(decide(sub({ done: 3 }), at('2026-12-12T16:00:00Z')).send, true);
assert.equal(decide(sub({ done: 3, lit: true }), at('2026-12-12T16:00:00Z')).reason, 'light-lit');
// выполнено, но данные со вчера -> новый день, отметки сброшены -> шлём
assert.equal(decide(sub({ date: '2026-12-11', done: 3 }), at('2026-12-12T10:00:00Z')).send, true);
// уже отправляли в этом слоте
const first = decide(sub(), at('2026-12-12T16:00:00Z'));
assert.equal(decide(sub({ lastSlot: first.slotKey }), at('2026-12-12T16:10:00Z')).reason, 'already-sent');
// другой слот в тот же день — снова можно
assert.equal(decide(sub({ lastSlot: first.slotKey }), at('2026-12-12T18:00:00Z')).send, true);
// пустой список
assert.equal(decide(sub({ total: 0, done: 0 }), at('2026-12-12T10:00:00Z')).send, true);
// часовой пояс: 11:00 в Нью-Йорке = 16:00 UTC
assert.equal(decide(sub({ tz: 'America/New_York' }), at('2026-12-12T16:00:00Z')).send, true);
assert.equal(decide(sub({ tz: 'America/New_York' }), at('2026-12-12T10:00:00Z')).send, false);
// получасовой пояс (Индия UTC+5:30): 11:00 IST = 05:30 UTC
assert.equal(decide(sub({ tz: 'Asia/Kolkata' }), at('2026-12-12T05:30:00Z')).send, true);
// полночь не превращается в 24
assert.equal(localParts(at('2026-12-12T23:30:00Z'), TZ).hour, 0);

// тексты
assert.match(buildMessage({ hour: 17, total: 5, remaining: 2, streak: 0 }).body, /2 дела/);
assert.match(buildMessage({ hour: 23, total: 5, remaining: 1, streak: 4 }).body, /1 дело.*4 дня/);
assert.match(buildMessage({ hour: 11, total: 5, remaining: 5, streak: 0 }).body, /5 дел/);
console.log('✓ schedule');

// ---------- 2. Воркер целиком: подписка -> sync -> cron ----------
const vapidKeys = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' });
const client = generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ format: 'jwk' });

const store = new Map();
const KV = {
  get: async (k, t) => (store.has(k) ? (t === 'json' ? JSON.parse(store.get(k)) : store.get(k)) : null),
  put: async (k, v) => void store.set(k, v),
  delete: async (k) => void store.delete(k),
  list: async ({ prefix }) => ({ keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
};
const ORIGIN = 'https://me.github.io';
const env = {
  KV,
  ALLOWED_ORIGIN: ORIGIN,
  VAPID_SUBJECT: 'mailto:test@example.com',
  VAPID_PUBLIC_KEY: b64u(rawPub({ x: vapidKeys.x, y: vapidKeys.y })),
  VAPID_PRIVATE_KEY: vapidKeys.d,
};

const pushes = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith('https://push.example/')) {
    pushes.push({ url: String(url), headers: init.headers, size: init.body?.byteLength ?? init.body?.length });
    return new Response(null, { status: 201 });
  }
  return realFetch(url, init);
};

const call = (path, body, origin = ORIGIN) =>
  worker.fetch(new Request('https://w.dev' + path, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env);

const endpoint = 'https://push.example/abc123';
const subscription = { endpoint, keys: { p256dh: b64u(rawPub(client)), auth: b64u(randomBytes(16)) } };

assert.equal((await call('/subscribe', { subscription, tz: TZ, state: { date: '2026-12-12', total: 3, done: 1, streak: 2 } }, 'https://evil.example')).status, 403, 'чужой origin');
assert.equal((await call('/subscribe', { subscription, tz: TZ, state: { date: '2026-12-12', total: 3, done: 1, streak: 2 } })).status, 200);
assert.equal((await call('/sync', { endpoint: 'https://push.example/unknown', state: {} })).status, 404);

const RealDate = Date;
const runAt = async (iso) => {
  // подменяем «сейчас» только для планировщика
  globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [iso])); } static now() { return new RealDate(iso).getTime(); } };
  try { worker.scheduled({}, env, { waitUntil: (p) => (runAt.p = p) }); await runAt.p; } finally { globalThis.Date = RealDate; }
};

await runAt('2026-12-12T10:00:00Z');             // 11:00 — не всё сделано -> push
assert.equal(pushes.length, 1, 'утренний push ушёл');
await runAt('2026-12-12T10:10:00Z');             // тот же слот -> дубликата нет
assert.equal(pushes.length, 1, 'дубликатов нет');

await call('/sync', { endpoint, tz: TZ, state: { date: '2026-12-12', total: 3, done: 3, streak: 2, lit: false } });
await runAt('2026-12-12T16:00:00Z');
assert.equal(pushes.length, 2, 'после выполнения задач напоминаем зажечь свет');
await call('/sync', { endpoint, tz: TZ, state: { date: '2026-12-12', total: 3, done: 3, streak: 2, lit: true } });
await runAt('2026-12-12T18:00:00Z');
await runAt('2026-12-12T20:00:00Z');
await runAt('2026-12-12T22:00:00Z');
assert.equal(pushes.length, 2, 'после зажжения света push не отправляются');

await call('/sync', { endpoint, tz: TZ, state: { date: '2026-12-12', total: 3, done: 2, streak: 2 } }); // снял галочку
await runAt('2026-12-12T22:00:00Z');
assert.equal(pushes.length, 3, '23:00 после снятой галочки — push ушёл');

// следующий день, приложение не открывали -> отметки считаются сброшенными
await runAt('2026-12-13T10:00:00Z');
assert.equal(pushes.length, 4, 'новый день без открытия приложения — push ушёл');

// подписка протухла
globalThis.fetch = async () => new Response(null, { status: 410 });
await runAt('2026-12-13T16:00:00Z');
assert.equal([...store.keys()].length, 0, 'протухшая подписка удалена');

console.log('✓ worker (pushes sent: %d)', pushes.length);
