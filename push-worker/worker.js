import { buildPushPayload } from '@block65/webcrypto-web-push';
import { decide, buildMessage, isValidTimeZone } from './schedule.js';

const MAX_BODY = 8 * 1024;

async function keyFor(endpoint) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `sub:${hex}`;
}

function cors(env, req) {
  const origin = req.headers.get('Origin');
  const allowed = env.ALLOWED_ORIGIN;
  const h = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && (allowed === '*' || origin === allowed)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}

function json(env, req, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...cors(env, req) },
  });
}

function cleanState(s = {}) {
  const num = (v) => Math.max(0, Math.min(999, Number.parseInt(v, 10) || 0));
  return {
    date: /^\d{4}-\d{2}-\d{2}$/.test(s.date || '') ? s.date : null,
    total: num(s.total),
    done: num(s.done),
    streak: num(s.streak),
    lit: s.lit === true,
  };
}

async function handle(req, env) {
  const url = new URL(req.url);

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env, req) });
  if (req.method === 'GET') return json(env, req, { ok: true, service: 'listik-push' });
  if (req.method !== 'POST') return json(env, req, { error: 'method' }, 405);

  // Браузерные запросы разрешаем только с нашего сайта.
  const origin = req.headers.get('Origin');
  if (env.ALLOWED_ORIGIN !== '*' && origin !== env.ALLOWED_ORIGIN) {
    return json(env, req, { error: 'forbidden' }, 403);
  }

  const raw = await req.text();
  if (raw.length > MAX_BODY) return json(env, req, { error: 'too-large' }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(env, req, { error: 'bad-json' }, 400);
  }

  if (url.pathname === '/subscribe') {
    const sub = body.subscription;
    if (
      !sub ||
      typeof sub.endpoint !== 'string' ||
      !sub.endpoint.startsWith('https://') ||
      !sub.keys?.p256dh ||
      !sub.keys?.auth
    ) {
      return json(env, req, { error: 'bad-subscription' }, 400);
    }
    const tz = isValidTimeZone(body.tz) ? body.tz : 'UTC';
    const key = await keyFor(sub.endpoint);
    const prev = await env.KV.get(key, 'json');
    const record = {
      subscription: { endpoint: sub.endpoint, expirationTime: null, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
      tz,
      ...cleanState(body.state),
      lastSlot: prev?.lastSlot || null,
    };
    await env.KV.put(key, JSON.stringify(record));
    return json(env, req, { ok: true });
  }

  if (url.pathname === '/sync') {
    if (typeof body.endpoint !== 'string') return json(env, req, { error: 'bad-endpoint' }, 400);
    const key = await keyFor(body.endpoint);
    const rec = await env.KV.get(key, 'json');
    if (!rec) return json(env, req, { error: 'not-subscribed' }, 404);
    if (isValidTimeZone(body.tz)) rec.tz = body.tz;
    Object.assign(rec, cleanState(body.state));
    await env.KV.put(key, JSON.stringify(rec));
    return json(env, req, { ok: true });
  }

  if (url.pathname === '/unsubscribe') {
    if (typeof body.endpoint !== 'string') return json(env, req, { error: 'bad-endpoint' }, 400);
    await env.KV.delete(await keyFor(body.endpoint));
    return json(env, req, { ok: true });
  }

  return json(env, req, { error: 'not-found' }, 404);
}

async function sendReminder(env, key, rec, d) {
  const message = buildMessage(d);
  const payload = await buildPushPayload(
    {
      data: JSON.stringify({ ...message, tag: 'listik-reminder', url: './' }),
      options: { ttl: 60 * 60, urgency: 'normal' },
    },
    rec.subscription,
    { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY },
  );
  const res = await fetch(rec.subscription.endpoint, payload);

  if (res.status === 404 || res.status === 410) {
    await env.KV.delete(key); // подписка протухла
    return 'gone';
  }
  if (!res.ok) {
    console.warn('push failed', res.status, await res.text().catch(() => ''));
    return 'failed'; // lastSlot не ставим — следующий запуск cron попробует снова в рамках окна
  }

  // Перечитываем запись, чтобы не затереть свежую синхронизацию из приложения.
  const fresh = (await env.KV.get(key, 'json')) || rec;
  fresh.lastSlot = d.slotKey;
  await env.KV.put(key, JSON.stringify(fresh));
  return 'sent';
}

async function runReminders(env, now = new Date()) {
  let cursor;
  const stats = { checked: 0, sent: 0, skipped: 0, failed: 0 };
  do {
    const page = await env.KV.list({ prefix: 'sub:', cursor });
    for (const { name } of page.keys) {
      const rec = await env.KV.get(name, 'json');
      if (!rec?.subscription) continue;
      stats.checked++;
      const d = decide(rec, now);
      if (!d.send) {
        stats.skipped++;
        continue;
      }
      try {
        const r = await sendReminder(env, name, rec, d);
        if (r === 'sent') stats.sent++;
        else if (r === 'failed') stats.failed++;
      } catch (e) {
        stats.failed++;
        console.error('send error', e);
      }
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  console.log('reminders', JSON.stringify(stats));
}

export default {
  fetch: (req, env) => handle(req, env).catch((e) => {
    console.error(e);
    return json(env, req, { error: 'server' }, 500);
  }),
  scheduled: (_event, env, ctx) => {
    ctx.waitUntil(runReminders(env));
  },
};
