(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const KEYS = {
    app: 'listik-pwa-v1',
    breath: 'listik-breath-v1',
    reminders: 'listik-reminders-on',
    worlds: 'listik-worlds-v1'
  };
  const FORMAT = 'listik-backup';
  const VERSION = 1;
  const MAX_FILE_BYTES = 20 * 1024 * 1024;
  const input = $('#backupFileInput');
  const exportButton = $('#exportBackupButton');
  const chooseButton = $('#chooseBackupButton');
  const status = $('#backupStatus');
  const dialog = $('#backupImportDialog');
  if (!input || !exportButton || !chooseButton || !dialog) return;

  let pendingBackup = null;
  let pendingFileName = '';
  let restoreReady = false;

  function announce(message, isError) {
    status.textContent = message;
    status.classList.toggle('error', !!isError);
  }

  function parseStored(raw, key) {
    if (raw === null) return null;
    try {
      return JSON.parse(raw);
    } catch {
      throw new Error('В текущих данных повреждён раздел «' + key + '».');
    }
  }

  function freezeActiveFocus(rawWorlds) {
    if (rawWorlds === null) return null;
    const worlds = parseStored(rawWorlds, 'планеты');
    if (!worlds || !Array.isArray(worlds.planets)) return rawWorlds;
    const now = Date.now();
    worlds.planets.forEach((planet) => {
      if (planet && Number(planet.activeSince) > 0) {
        planet.focusMs = Math.max(0, Number(planet.focusMs) || 0) + Math.max(0, now - Number(planet.activeSince));
        planet.activeSince = null;
      }
    });
    return JSON.stringify(worlds);
  }

  function makeBackup() {
    const data = {};
    Object.entries(KEYS).forEach(([name, key]) => {
      data[name] = localStorage.getItem(key);
    });
    if(data.app){try{const appData=JSON.parse(data.app);delete appData.chat;data.app=JSON.stringify(appData);}catch{}}
    // Копия фиксирует запущенную концентрацию на момент экспорта и не продолжает её во время передачи файла.
    if(data.app===null){try{data.app=localStorage.getItem('listik-pwa-v1-safe');}catch{}}
    if(data.worlds===null){try{data.worlds=localStorage.getItem('listik-worlds-v1-safe');}catch{}}
    data.worlds = freezeActiveFocus(data.worlds);
    return {
      format: FORMAT,
      version: VERSION,
      app: 'listik-pwa',
      exportedAt: new Date().toISOString(),
      data
    };
  }

  function downloadBackup() {
    try {
      const backup = makeBackup();
      const json = JSON.stringify(backup, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const date = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = 'listik-backup-' + date + '.json';
      link.style.display = 'none';
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);

      const taskData = parseStored(backup.data.app, 'задачи');
      const worldData = parseStored(backup.data.worlds, 'планеты');
      const taskCount = taskData && Array.isArray(taskData.tasks) ? taskData.tasks.length : 0;
      const planetCount = worldData && Array.isArray(worldData.planets) ? worldData.planets.length : 0;
      announce('Копия подготовлена: ' + taskCount + ' задач, ' + planetCount + ' планет и остальные данные Listik.');
    } catch (error) {
      console.error(error);
      announce(error && error.message ? error.message : 'Не получилось создать резервную копию.', true);
    }
  }

  function validateObject(value, label) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Файл содержит некорректный раздел «' + label + '».');
    }
    return value;
  }

  function readAndValidateBackup(raw) {
    const backup = validateObject(raw, 'резервная копия');
    if (backup.format !== FORMAT || backup.app !== 'listik-pwa' || backup.version !== VERSION) {
      throw new Error('Это не резервная копия Listik подходящего формата.');
    }
    const data = validateObject(backup.data, 'данные');
    Object.entries(KEYS).forEach(([name]) => {
      if (!Object.prototype.hasOwnProperty.call(data, name)) {
        throw new Error('В файле отсутствует раздел «' + name + '». Копия может быть неполной.');
      }
      if (data[name] !== null && typeof data[name] !== 'string') {
        throw new Error('Раздел «' + name + '» записан в неверном формате.');
      }
    });

    const appData = validateObject(parseStored(data.app, 'задачи и серия'), 'задачи и серия');
    if (!Array.isArray(appData.tasks) || !Number.isFinite(Number(appData.streak))) {
      throw new Error('Раздел задач или серии повреждён.');
    }

    if (data.breath !== null) {
      const breath = validateObject(parseStored(data.breath, 'дыхание'), 'дыхание');
      const limits = { h: [0, 23], m: [0, 59], s: [0, 59], bpm: [3, 12] };
      Object.entries(limits).forEach(([key, range]) => {
        if (breath[key] !== undefined && (!Number.isFinite(Number(breath[key])) || Number(breath[key]) < range[0] || Number(breath[key]) > range[1])) {
          throw new Error('Настройки дыхания содержат неверное значение.');
        }
      });
    }

    if (data.worlds !== null) {
      const worlds = validateObject(parseStored(data.worlds, 'планеты и жители'), 'планеты и жители');
      if (!Array.isArray(worlds.planets) || !worlds.inventory || typeof worlds.inventory !== 'object') {
        throw new Error('Раздел планет и жителей повреждён.');
      }
      worlds.planets.forEach((planet) => {
        if (!planet || !Array.isArray(planet.residents)) throw new Error('В файле найден некорректный список жителей.');
      });
    }
    if (data.reminders !== null && data.reminders !== '1') {
      throw new Error('Настройка напоминаний имеет неверный формат.');
    }

    const worlds = data.worlds ? JSON.parse(data.worlds) : { planets: [] };
    const residents = (worlds.planets || []).reduce((total, planet) => total + planet.residents.length, 0);
    return {
      backup,
      summary: {
        tasks: appData.tasks.length,
        completed: appData.tasks.filter((task) => task && task.done).length,
        streak: Number(appData.streak) || 0,
        planets: (worlds.planets || []).length,
        residents
      }
    };
  }

  function fileText(file) {
    if (typeof file.text === 'function') return file.text();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Не удалось прочитать файл.'));
      reader.readAsText(file);
    });
  }

  function renderPreview(summary) {
    const preview = $('#backupPreview');
    const items = [
      ['Задачи', summary.tasks],
      ['Выполнено', summary.completed],
      ['Дней серии', summary.streak],
      ['Планеты', summary.planets],
      ['Жители', summary.residents]
    ];
    preview.textContent = '';
    items.forEach(([label, value]) => {
      const item = document.createElement('div');
      item.className = 'backup-preview-item';
      const strong = document.createElement('strong');
      strong.textContent = String(value);
      const small = document.createElement('span');
      small.textContent = label;
      item.append(strong, small);
      preview.append(item);
    });
  }

  async function chooseBackup(file) {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      announce('Файл слишком большой. Максимальный размер резервной копии — 20 МБ.', true);
      input.value = '';
      return;
    }
    try {
      const contents = await fileText(file);
      const parsed = JSON.parse(contents);
      const result = readAndValidateBackup(parsed);
      pendingBackup = result.backup;
      pendingFileName = file.name;
      renderPreview(result.summary);
      dialog.showModal();
      announce('Файл «' + file.name + '» проверен. Проверь сводку перед восстановлением.');
    } catch (error) {
      console.error(error);
      pendingBackup = null;
      announce(error && error.message ? error.message : 'Не удалось прочитать эту резервную копию.', true);
    } finally {
      input.value = '';
    }
  }

  function canRestorePushPreference() {
    return Promise.resolve().then(async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return false;
      if (Notification.permission !== 'granted') return false;
      try {
        const registration = await navigator.serviceWorker.ready;
        return !!(registration && registration.pushManager && await registration.pushManager.getSubscription());
      } catch {
        return false;
      }
    });
  }

  async function restoreBackup() {
    const button = $('#confirmBackupImport');
    const warning = dialog.querySelector('.backup-import-warning');

    // После успешной записи второй клик только перезапускает приложение.
    if (restoreReady) {
      window.location.reload();
      return;
    }
    if (!pendingBackup) {
      warning.textContent = 'Файл больше не выбран. Закрой окно и выбери резервную копию ещё раз.';
      return;
    }

    const backupToRestore = pendingBackup;
    const fileName = pendingFileName;
    const previous = {};
    button.disabled = true;
    button.textContent = 'Сохраняем…';
    warning.textContent = 'Шаг 1/3: проверяем доступ к хранилищу устройства…';

    try {
      Object.values(KEYS).forEach((key) => { previous[key] = localStorage.getItem(key); });

      warning.textContent = 'Шаг 2/3: записываем резервную копию…';
      Object.entries(KEYS).forEach(([name, key]) => {
        if (name === 'reminders') return;
        const value = backupToRestore.data[name];
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      });
      if(backupToRestore.data.app===null)localStorage.removeItem('listik-pwa-v1-safe');
      else localStorage.setItem('listik-pwa-v1-safe',backupToRestore.data.app);
      // Дублируем миры в отдельный ключ: planet.js восстановит его, если основная запись пропадёт.
      if(backupToRestore.data.worlds===null)localStorage.removeItem('listik-worlds-v1-safe');
      else localStorage.setItem('listik-worlds-v1-safe',backupToRestore.data.worlds);

      warning.textContent = 'Шаг 3/3: проверяем сохранённые данные…';
      Object.entries(KEYS).forEach(([name, key]) => {
        if (name === 'reminders') return;
        if (localStorage.getItem(key) !== backupToRestore.data[name]) {
          throw new Error('Хранилище не подтвердило запись раздела «' + name + '».');
        }
      });
      if(localStorage.getItem('listik-pwa-v1-safe')!==backupToRestore.data.app){
        throw new Error('Резервная копия задач не прошла проверку.');
      }
      if(localStorage.getItem('listik-worlds-v1-safe')!==backupToRestore.data.worlds){
        throw new Error('Резервная копия планет не прошла проверку.');
      }

      const restoredWorlds = JSON.parse(localStorage.getItem(KEYS.worlds) || 'null');
      const expectedWorlds = JSON.parse(backupToRestore.data.worlds || 'null');
      if (!restoredWorlds || !Array.isArray(restoredWorlds.planets) ||
          !expectedWorlds || restoredWorlds.planets.length !== expectedWorlds.planets.length) {
        throw new Error('После записи количество планет не совпадает с резервной копией.');
      }
      const residentCount = restoredWorlds.planets.reduce(
        (n, planet) => n + (Array.isArray(planet.residents) ? planet.residents.length : 0), 0
      );
      const expectedResidents = expectedWorlds.planets.reduce(
        (n, planet) => n + (Array.isArray(planet.residents) ? planet.residents.length : 0), 0
      );
      if (residentCount !== expectedResidents) {
        throw new Error('После записи количество жителей не совпадает с резервной копией.');
      }

      // Настройка push-напоминаний не должна блокировать импорт.
      if (backupToRestore.data.reminders === '1') {
        canRestorePushPreference().then((available) => {
          try {
            if (available) localStorage.setItem(KEYS.reminders, '1');
            else localStorage.removeItem(KEYS.reminders);
          } catch {}
        }).catch(() => {});
      } else {
        localStorage.removeItem(KEYS.reminders);
      }

      restoreReady = true;
      pendingBackup = null;
      warning.textContent = 'Данные сохранены и проверены: ' + restoredWorlds.planets.length +
        ' планеты, ' + residentCount + ' жителей. Нажми «Перезапустить Listik», чтобы открыть восстановленный мир.';
      announce('Резервная копия «' + fileName + '» записана в хранилище устройства.');
      button.disabled = false;
      button.textContent = 'Перезапустить Listik';
    } catch (error) {
      try{if(previous[KEYS.app]===null)localStorage.removeItem('listik-pwa-v1-safe');else if(previous[KEYS.app]!==undefined)localStorage.setItem('listik-pwa-v1-safe',previous[KEYS.app]);}catch{}
      try{if(previous[KEYS.worlds]===null)localStorage.removeItem('listik-worlds-v1-safe');else if(previous[KEYS.worlds]!==undefined)localStorage.setItem('listik-worlds-v1-safe',previous[KEYS.worlds]);}catch{}
      Object.entries(previous).forEach(([key, value]) => {
        try {
          if (value === null) localStorage.removeItem(key);
          else localStorage.setItem(key, value);
        } catch {}
      });
      console.error('[Listik backup restore]', error);
      warning.textContent = 'Импорт не выполнен: ' + (error && error.message ? error.message : 'неизвестная ошибка') +
        ' Текущие данные оставлены без изменений.';
      announce(warning.textContent, true);
      button.disabled = false;
      button.textContent = 'Повторить восстановление';
    }
  }

  exportButton.addEventListener('click', downloadBackup);
  chooseButton.addEventListener('click', () => input.click());
  input.addEventListener('change', () => chooseBackup(input.files && input.files[0]));
  $('#confirmBackupImport').addEventListener('click', restoreBackup);
  const closeDialog = () => { dialog.close(); pendingBackup = null; };
  $('#cancelBackupImport').addEventListener('click', closeDialog);
  $('#cancelBackupImportBottom').addEventListener('click', closeDialog);
  dialog.addEventListener('cancel', () => { pendingBackup = null; });

  try {
    const notice = sessionStorage.getItem('listik-backup-restore-notice');
    if (notice) {
      announce(notice);
      sessionStorage.removeItem('listik-backup-restore-notice');
    }
  } catch {}
})();