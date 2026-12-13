// Чистая логика расписания — без обращений к сети и KV, поэтому легко тестируется.

// Часы по местному времени устройства: 1 утром + 4 вечером.
export const SLOTS = [11, 17, 19, 21, 23];

// Сколько минут после начала слота ещё можно отправить напоминание
// (на случай, если cron сработал с задержкой).
export const WINDOW_MIN = 30;

// Если список задач пуст: true — молчим, false — напоминаем добавить задачу.
export const SKIP_WHEN_EMPTY = false;

export function isValidTimeZone(tz) {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// Местные дата/время в заданном часовом поясе.
export function localParts(date, tz) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type).value;
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    hour: Number(get('hour')),
    minute: Number(get('minute')),
  };
}

// Решает, нужно ли сейчас слать напоминание этой подписке.
// sub: { tz, date, total, done, streak, lastSlot }
export function decide(sub, now = new Date()) {
  const tz = sub.tz && isValidTimeZone(sub.tz) ? sub.tz : 'UTC';
  const p = localParts(now, tz);
  const mins = p.hour * 60 + p.minute;

  const hour = SLOTS.find((h) => mins >= h * 60 && mins < h * 60 + WINDOW_MIN);
  if (hour === undefined) return { send: false, reason: 'not-slot-time' };

  const slotKey = `${p.date}T${String(hour).padStart(2, '0')}`;
  if (sub.lastSlot === slotKey) return { send: false, reason: 'already-sent', slotKey };

  // Приложение сбрасывает отметки в новый день только при открытии.
  // Если последняя синхронизация была не сегодня — считаем, что ничего не сделано.
  const total = Number(sub.total) || 0;
  const done = sub.date === p.date ? Number(sub.done) || 0 : 0;
  const lit = sub.date === p.date && sub.lit === true;

  if (lit) return { send: false, reason: 'light-lit', slotKey };
  if (total === 0 && SKIP_WHEN_EMPTY) return { send: false, reason: 'empty-list', slotKey };

  return { send: true, slotKey, hour, total, remaining: total - done, streak: Number(sub.streak) || 0 };
}

export function plural(n, forms) {
  const m = n % 10;
  const mm = n % 100;
  if (mm >= 11 && mm <= 14) return forms[2];
  if (m === 1) return forms[0];
  if (m >= 2 && m <= 4) return forms[1];
  return forms[2];
}

// Тексты уведомлений в тоне Листика.
export function buildMessage({ hour, total, remaining, streak }) {
  const left = `${remaining} ${plural(remaining, ['дело', 'дела', 'дел'])}`;

  if (total > 0 && remaining === 0) {
    return { title: 'Остался последний штрих ✨', body: 'Все дела выполнены! Зажги сегодняшний свет, чтобы отметить день и продолжить серию.' };
  }

  if (total === 0) {
    return {
      title: 'Листик 🌱',
      body: 'Список на сегодня пока пуст. Добавь один маленький шаг — с него и начнём.',
    };
  }

  const streakLine =
    streak > 0 ? ` Серия в ${streak} ${plural(streak, ['день', 'дня', 'дней'])} 🔥 ждёт тебя.` : '';

  switch (hour) {
    case 11:
      return {
        title: 'Доброе утро! 🌱',
        body: `Сегодня у тебя ${total} ${plural(total, ['дело', 'дела', 'дел'])}. Начнём с одного маленького шага?`,
      };
    case 17:
      return { title: 'Листик на связи 🍃', body: `Осталось ${left}. Выбери самое лёгкое и начни с него.` };
    case 19:
      return { title: 'Вечер уже близко ✨', body: `Ещё ${left} ждут тебя. Совсем чуть-чуть — ты справишься.` };
    case 21:
      return { title: 'Не забудь про дела 🌿', body: `Осталось ${left}.${streakLine}` };
    case 23:
    default:
      return { title: 'Последний шанс на сегодня 🔥', body: `Осталось ${left}.${streakLine || ' Один шаг — и день засчитан.'}` };
  }
}
