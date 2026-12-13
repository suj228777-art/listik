// Напоминания Листика: Web Push + синхронизация состояния дня с сервером.
(() => {
  // ====== НАСТРОЙКИ — заполни после деплоя воркера (см. README) ======
  const PUSH_API = 'https://listik-push.ТВОЙ-ПОДДОМЕН.workers.dev';
  const VAPID_PUBLIC_KEY = 'ВСТАВЬ_ПУБЛИЧНЫЙ_VAPID_КЛЮЧ';
  // ===================================================================

  const STATE_KEY = 'listik-pwa-v1';
  const FLAG_KEY = 'listik-reminders-on';
  const $ = (s) => document.querySelector(s);
  const configured = !PUSH_API.includes('ТВОЙ') && !VAPID_PUBLIC_KEY.includes('ВСТАВЬ');
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  const isOn = () => localStorage.getItem(FLAG_KEY) === '1';
  const setOn = (v) => (v ? localStorage.setItem(FLAG_KEY, '1') : localStorage.removeItem(FLAG_KEY));

  function localToday() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // Снимок «как дела сегодня» из localStorage приложения.
  function snapshot() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(STATE_KEY)); } catch {}
    const tasks = (s && s.tasks) || [];
    return {
      date: localToday(),
      total: tasks.length,
      done: tasks.filter((t) => t.done).length,
      streak: (s && s.streak) || 0,
      lit: !!(s && s.sealedDate === localToday()),
    };
  }

  function b64uToBytes(b64u) {
    const pad = '='.repeat((4 - (b64u.length % 4)) % 4);
    const raw = atob((b64u + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  }

  async function post(path, body) {
    const res = await fetch(PUSH_API + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    });
    if (!res.ok) throw new Error(path + ' ' + res.status);
    return res.json();
  }

  async function currentSubscription() {
    const reg = await navigator.serviceWorker.ready;
    return reg.pushManager.getSubscription();
  }

  // ---------- синхронизация ----------
  let timer = null;
  let dirty = false;

  async function pushStateNow() {
    if (!isOn() || !configured || !supported) return;
    try {
      const sub = await currentSubscription();
      if (!sub) return;
      await post('/sync', { endpoint: sub.endpoint, tz: tz(), state: snapshot() });
      dirty = false;
    } catch {
      dirty = true; // повторим при появлении сети / следующем открытии
    }
  }

  // Вызывается из app.js при каждом сохранении.
  window.listikSync = () => {
    if (!isOn()) return;
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(pushStateNow, 1200);
  };

  window.addEventListener('online', () => { if (dirty) pushStateNow(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && dirty) pushStateNow();
  });

  // ---------- включение / выключение ----------
  async function enable() {
    if (!configured) return hint('Напоминания ещё не настроены: заполни PUSH_API и VAPID_PUBLIC_KEY в reminders.js.');
    if (!supported) {
      return hint('На iPhone напоминания работают только из приложения на экране «Домой» (iOS 16.4+). Добавь Листика через «Поделиться → На экран Домой».');
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      return hint('Уведомления запрещены. Разреши их в настройках браузера или телефона и попробуй снова.');
    }
    try {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: b64uToBytes(VAPID_PUBLIC_KEY),
        });
      }
      await post('/subscribe', { subscription: sub.toJSON(), tz: tz(), state: snapshot() });
      setOn(true);
      hint('Готово! Листик напомнит в 11:00, 17:00, 19:00, 21:00 и 23:00, пока не зажжён сегодняшний свет. 🌱');
    } catch (e) {
      console.error(e);
      setOn(false);
      hint('Не получилось включить напоминания. Проверь интернет и настройки воркера.');
    }
    paint();
  }

  async function disable() {
    try {
      const sub = await currentSubscription();
      if (sub) {
        await post('/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
        await sub.unsubscribe();
      }
    } catch {}
    setOn(false);
    hint('Напоминания выключены.');
    paint();
  }

  // ---------- интерфейс ----------
  let hintTimer = null;
  function hint(text) {
    const el = $('#remindNote');
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => (el.hidden = true), 7000);
  }

  function paint() {
    const b = $('#bellButton');
    if (!b) return;
    const on = isOn() && (!('Notification' in window) || Notification.permission === 'granted');
    b.classList.toggle('on', on);
    b.textContent = on ? '🔔' : '🔕';
    const label = on ? 'Напоминания включены. Нажми, чтобы выключить' : 'Включить напоминания';
    b.title = label;
    b.setAttribute('aria-label', label);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const b = $('#bellButton');
    if (b) b.addEventListener('click', () => (isOn() ? disable() : enable()));
    paint();
    // Если разрешение отозвали в настройках — не притворяемся, что всё работает.
    if (isOn() && 'Notification' in window && Notification.permission !== 'granted') setOn(false);
    paint();
    // Обновляем состояние и часовой пояс при каждом открытии.
    if (isOn()) pushStateNow();
  });
})();
