const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { BH_STRINGS } = require('../src/renderer/i18n-strings');
const { BH_LANGS, PATTERNS, UNITS, bhTranslate, resolveLanguage } = require('../src/renderer/i18n-core');

test('the language follows Windows unless one is chosen', () => {
  assert.equal(resolveLanguage('system', 'es-MX'), 'es');
  assert.equal(resolveLanguage('system', 'zh-TW'), 'zh');
  assert.equal(resolveLanguage('system', 'he'), 'he');
  assert.equal(resolveLanguage('system', 'ru-RU'), 'ru');
  assert.equal(resolveLanguage('ru', 'en-US'), 'ru');
  assert.equal(resolveLanguage('system', 'fr-FR'), 'en');
  assert.equal(resolveLanguage(undefined, 'he-IL'), 'he');
  assert.equal(resolveLanguage('es', 'he-IL'), 'es');
});

test('Portuguese is chosen for pt-BR, pt-PT and plain pt', () => {
  assert.equal(resolveLanguage('system', 'pt-BR'), 'pt');
  assert.equal(resolveLanguage('system', 'pt-PT'), 'pt');
  assert.equal(resolveLanguage('system', 'pt'), 'pt');
  assert.equal(resolveLanguage(undefined, 'pt-BR'), 'pt');
  assert.equal(resolveLanguage('pt', 'he-IL'), 'pt');
  assert.equal(resolveLanguage('es', 'pt-BR'), 'es');
  assert.equal(resolveLanguage('system', 'ps-AF'), 'en', 'only pt itself, not any language starting with p');
});

test('exact text and text with numbers or names are translated, the rest stays English', () => {
  assert.equal(bhTranslate('Settings', 'he'), 'הגדרות');
  assert.equal(bhTranslate('  Settings  ', 'es'), '  Ajustes  ', 'surrounding spaces are kept');
  assert.equal(bhTranslate('Updated 40s ago', 'es'), 'Actualizado hace 40 s');
  assert.equal(bhTranslate('~1d 16h left', 'zh'), '剩余约 1天 16小时');
  assert.equal(bhTranslate('12.0% an hour', 'he'), '12.0% בשעה');
  assert.equal(bhTranslate('MX Master 4 is at 15%. Time to charge.', 'es'), 'MX Master 4 está al 15%. Hora de cargarlo.');
  assert.equal(bhTranslate('Set up AULA F87 Pro', 'zh'), '设置 AULA F87 Pro');
  assert.equal(bhTranslate('Something new', 'he'), 'Something new');
  assert.equal(bhTranslate('Settings', 'en'), 'Settings');
  assert.equal(bhTranslate('Settings', 'ru'), 'Настройки');
  assert.equal(bhTranslate('~1d 16h left', 'ru'), 'Осталось примерно 1 дн. 16 ч');
  assert.equal(bhTranslate('MX Master 4 is at 15%. Time to charge.', 'ru'), 'Устройство «MX Master 4»: заряд 15%. Пора заряжать.');
  assert.equal(bhTranslate('1 hidden device', 'ru'), '1 скрытое устройство');
  assert.equal(bhTranslate('2 hidden devices', 'ru'), '2 скрытых устройства');
  assert.equal(bhTranslate('5 hidden devices', 'ru'), '5 скрытых устройств');
  assert.equal(bhTranslate('11 hidden devices', 'ru'), '11 скрытых устройств');
  assert.equal(bhTranslate('21 hidden devices', 'ru'), '21 скрытое устройство');
});

test('Brazilian Portuguese: exact text uses the Windows wording', () => {
  assert.equal(bhTranslate('Settings', 'pt'), 'Configurações');
  assert.equal(bhTranslate('  Settings  ', 'pt'), '  Configurações  ');
  assert.equal(bhTranslate('Charging', 'pt'), 'Carregando');
  assert.equal(bhTranslate('Something new', 'pt'), 'Something new');
});

test('Brazilian Portuguese: durations and text with numbers or names', () => {
  assert.equal(bhTranslate('Updated 40s ago', 'pt'), 'Atualizado há 40 s');
  assert.equal(bhTranslate('3h ago', 'pt'), 'há 3 h');
  assert.equal(bhTranslate('5m ago', 'pt'), 'há 5 min');
  assert.equal(bhTranslate('2d ago', 'pt'), 'há 2 d');
  assert.equal(bhTranslate('~1d 16h left', 'pt'), 'Restam ~1 d 16 h');
  assert.equal(bhTranslate('~7h', 'pt'), '~7 h');
  assert.equal(bhTranslate('12.0% an hour', 'pt'), '12.0% por hora');
  assert.equal(bhTranslate('3.5% a day', 'pt'), '3.5% por dia');
  assert.equal(bhTranslate('Same as Settings (20%)', 'pt'), 'Igual às Configurações (20%)');
  assert.equal(bhTranslate('Charging, 80%', 'pt'), 'Carregando, 80%');
  assert.equal(bhTranslate('1 hidden device', 'pt'), '1 dispositivo oculto');
  assert.equal(bhTranslate('2 hidden devices', 'pt'), '2 dispositivos ocultos');
  assert.equal(bhTranslate('Dongle · 1 channel', 'pt'), 'Dongle · 1 canal');
  assert.equal(bhTranslate('Dongle · 3 channels', 'pt'), 'Dongle · 3 canais');
  assert.equal(bhTranslate('Version 2.0.5', 'pt'), 'Versão 2.0.5');
  assert.equal(bhTranslate('Update available: v2.1.0', 'pt'), 'Atualização disponível: v2.1.0');
  assert.equal(bhTranslate('Update ready: v2.1.0', 'pt'), 'Atualização pronta: v2.1.0');
  assert.equal(bhTranslate('Set up AULA F87 Pro', 'pt'), 'Configurar AULA F87 Pro');
  assert.equal(bhTranslate('AULA F87 Pro: open details', 'pt'), 'AULA F87 Pro: abrir detalhes');
});

test('Brazilian Portuguese notifications do not depend on the gender of the device', () => {
  assert.equal(bhTranslate('MX Master 4 is at 15%. Time to charge.', 'pt'), 'MX Master 4 está com 15%. Hora de carregar.');
  assert.equal(bhTranslate('MX Master 4 is charging (15%).', 'pt'), 'Carregando: MX Master 4 (15%).');
  assert.equal(bhTranslate('MX Master 4 is charged (100%).', 'pt'), 'Carga completa: MX Master 4 (100%).');
});

test('the old reading alert reads well in Portuguese', () => {
  const { ALERTS } = require('../src/main/notifier');
  const pt = (t) => bhTranslate(t, 'pt');
  const three = ALERTS.stale('Fuxi-H6', 3);
  assert.equal(pt(three.title), 'Leitura antiga');
  assert.equal(pt(three.body), 'Fuxi-H6: última leitura há 3 dias. Conecte-o de um jeito que o Battery Hub consiga ler, como o Bluetooth, para atualizar.');
  assert.equal(pt('Same as Settings (2 days)'), 'Igual às Configurações (2 dias)');
  assert.equal(pt('Same as Settings (1 day)'), 'Igual às Configurações (1 dia)');
  assert.equal(bhTranslate('Same as Settings (2 days)', 'ru'), 'Как в настройках (2 дня)');
  assert.equal(pt(ALERTS.stale('MX Keys Mini', 1).body), 'MX Keys Mini: última leitura há 1 dia. Conecte-o de um jeito que o Battery Hub consiga ler, como o Bluetooth, para atualizar.');
});

test('every language has the same keys', () => {
  const keys = (l) => Object.keys(BH_STRINGS[l]).sort().join('|');
  assert.equal(keys('es'), keys('zh'));
  assert.equal(keys('es'), keys('he'));
  // Russian includes extra strings used by the device calibration wizard.
  for (const key of Object.keys(BH_STRINGS.es)) assert.ok(Object.hasOwn(BH_STRINGS.ru, key), `Missing Russian key: ${key}`);
  const missing = Object.keys(BH_STRINGS.es).filter((k) => !(k in BH_STRINGS.pt));
  assert.deepEqual(missing, [], 'Portuguese has every text the others have (it may also have more: the Help panel)');
  const missingJapanese = Object.keys(BH_STRINGS.pt).filter((k) => !(k in BH_STRINGS.ja));
  assert.deepEqual(missingJapanese, [], 'Japanese has every Portuguese UI string');
});

test('every language but English has a table and duration units; every pattern has Portuguese', () => {
  for (const lang of BH_LANGS.filter((l) => l !== 'en')) {
    assert.ok(BH_STRINGS[lang], `${lang} has a table`);
    assert.ok(UNITS[lang], `${lang} has duration units`);
    for (const unit of ['d', 'h', 'm', 's']) assert.ok(UNITS[lang][unit], `${lang} has a unit for ${unit}`);
  }
  for (const [re, forms] of PATTERNS) {
    assert.equal(typeof forms.pt, 'function', `pt has a form of ${re}`);
    assert.equal(typeof forms.ja, 'function', `ja has a form of ${re}`);
  }
});

test('es, zh and he cover the same patterns', () => {
  const covered = (lang) => PATTERNS.filter(([, forms]) => forms[lang]).map(([re]) => String(re)).join('|');
  assert.equal(covered('es'), covered('zh'));
  assert.equal(covered('es'), covered('he'));
});

test('every language in the settings list is one the app knows', () => {
  const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
  const select = html.match(/<select[^>]*data-setting="language"[^>]*>([\s\S]*?)<\/select>/);
  assert.ok(select, 'the language selector is in index.html');
  const values = [...select[1].matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(values.includes('pt'), 'Portuguese can be chosen');
  for (const v of values) assert.ok(v === 'system' || BH_LANGS.includes(v), `${v} is a known language`);
  for (const l of BH_LANGS) assert.ok(values.includes(l), `${l} can be chosen`);
});

test('Russian calibration, support and compact labels', () => {
  assert.equal(bhTranslate('1. Scan the device', 'ru'), '1. Сканирование устройства');
  assert.equal(bhTranslate('Scan again', 'ru'), 'Повторить сканирование');
  assert.equal(bhTranslate('Still not working?', 'ru'), 'Всё ещё не работает?');
  assert.equal(bhTranslate('Real battery level, e.g. 62% (or "don\'t know")', 'ru'),
    'Фактический заряд, например 62% (или «не знаю»)');
  assert.equal(bhTranslate('Scan failed: timeout', 'ru'), 'Ошибка сканирования: timeout');
  assert.equal(bhTranslate('Channel 0xff00, input report 85, seen 3 times', 'ru'),
    'Канал 0xff00, входящий отчёт 85, получен 3 раза');
  assert.equal(bhTranslate('System', 'ru'), 'Система');
  assert.equal(bhTranslate('Most urgent', 'ru'), 'По заряду');
  assert.equal(bhTranslate('My order', 'ru'), 'Вручную');
  assert.equal(bhTranslate('Per device', 'ru'), 'Отдельно');
  assert.equal(bhTranslate('Single list', 'ru'), 'Списком');
  assert.equal(bhTranslate('Add', 'ru'), 'Добавить');
  assert.equal(bhTranslate('  The scan takes 30 seconds. While it runs, turn the device off and on once or twice, because\n    many devices only report their battery at power on. If the device has its own app, keep it open.  ', 'ru'),
    '  Сканирование длится 30 секунд. За это время выключите и снова включите устройство один или два раза: некоторые устройства передают заряд только при включении. Если у устройства есть своя программа, не закрывайте её.  ');
});


test('Japanese is selected from Windows and can be chosen explicitly', () => {
  assert.equal(resolveLanguage('system', 'ja-JP'), 'ja');
  assert.equal(resolveLanguage('system', 'ja'), 'ja');
  assert.equal(resolveLanguage('ja', 'en-US'), 'ja');
  assert.ok(BH_LANGS.includes('ja'));
  assert.deepEqual(UNITS.ja, { d: '日', h: '時間', m: '分', s: '秒' });
});

test('Japanese translates the main screens, scan flow and dynamic labels', () => {
  const ja = (text) => bhTranslate(text, 'ja');
  for (const english of [
    'Devices', 'Add device', 'Settings', 'Refresh', 'Rescan', 'Appearance',
    'Notifications', 'System tray', 'Startup and monitoring', 'Help', 'About',
    'Choose an icon', 'Notification test (this PC only)', 'Still not working?',
    'Send without a GitHub account', 'Send support request', 'New reply to your report',
    'Low battery alerts are off in Settings', 'The replies couldn\'t be loaded right now.',
    'No replies yet. You will get a notification when there is one.',
  ]) assert.notEqual(ja(english), english, english);

  assert.equal(ja('Updated 40s ago'), '40秒前に更新');
  assert.equal(ja('~1d 16h left'), '残り約1日 16時間');
  assert.equal(ja('Set up AULA F87 Pro'), 'AULA F87 Proをセットアップ');
  assert.equal(ja('AULA F87 Pro: open details'), 'AULA F87 Pro：詳細を開く');
  assert.equal(ja('Same as Settings (20%)'), '設定と同じ（20%）');
  assert.equal(ja('Update available: v2.1.1'), 'アップデートがあります：v2.1.1');
  assert.equal(ja('Update ready: v2.1.1'), 'アップデートの準備ができました：v2.1.1');
  assert.equal(ja('MX Master 4 is at 15%. Time to charge.'), 'MX Master 4のバッテリー残量は15%です。充電してください。');
  assert.equal(ja('MX Master 4 is charging (15%).'), 'MX Master 4を充電中です（15%）。');
  assert.equal(ja('MX Master 4 is charged (100%).'), 'MX Master 4の充電が完了しました（100%）。');
  assert.equal(ja('MX Master 4: last reading 3 days ago. Connect it in a way Battery Hub can read, like Bluetooth, to update it.'),
    'MX Master 4：最終測定から3日経過しています。Bluetoothなど、Battery Hubが読み取れる方法で接続して更新してください。');
});

test('Japanese translates diagnostics and scan messages with changing values', () => {
  const ja = (text) => bhTranslate(text, 'ja');
  assert.equal(ja('All 312 files match what was shipped.'), 'すべての312個のファイルが配布時の内容と一致しています。');
  assert.equal(ja('3 of 312 files are missing or changed.'), '312個中3個のファイルが見つからないか、変更されています。');
  assert.equal(ja('Working: found 4 devices in 5 ms.'), '5ミリ秒でデバイスを4台検出しました。');
  assert.equal(ja('Working: Windows has a battery reading for 1 device.'), 'Windowsから1台のデバイスのバッテリー残量を取得できています。');
  assert.equal(ja('Last read just now.'), '最終測定：たった今');
  assert.equal(ja('Last read 5 min ago.'), '最終測定：5分前');
  assert.equal(ja('Last read 3 h ago.'), '最終測定：3時間前');
  assert.equal(ja('Last read 4 days ago.'), '最終測定：4日前');
  assert.equal(ja("Didn't answer, so it may be asleep. Last read 5 min ago."),
    '応答がありません。スリープ中の可能性があります。最終測定：5分前');
  assert.equal(ja('Scan failed: device not connected'), 'スキャンに失敗しました：device not connected');
  assert.equal(ja('Channel 0xff00, input report 85, seen 3 times'), 'チャンネル 0xff00、入力レポート 85（検出回数：3回）');
  assert.equal(ja('Battery from 80% to 40%, between 35% and 90%. Use the arrow keys to read each point.'),
    'バッテリー残量は80%から40%へ変化しました。範囲は35%～90%です。矢印キーで各測定点を確認できます。');
  assert.notEqual(ja('The scan takes 45 seconds. While it runs, turn the device off and on once or twice, because many devices only report their battery at power on. If the device has its own app, keep it open.'),
    'The scan takes 45 seconds. While it runs, turn the device off and on once or twice, because many devices only report their battery at power on. If the device has its own app, keep it open.');
});


test('Japanese translates notifications and direct-report messages', () => {
  const ja = (text) => bhTranslate(text, 'ja');
  assert.equal(ja('Low battery'), 'バッテリー残量低下');
  assert.equal(ja('Fully charged'), '充電完了');
  assert.equal(ja('Old reading'), '古い測定値');
  assert.equal(ja('Sent as report #12. Replies show up in Settings → Help → Your reports, and you\'ll get a notification.'),
    'レポート #12 を送信しました。返信は「設定」→「ヘルプ」→「送信したレポート」に表示され、通知も届きます。');
  assert.equal(ja('Sent as report #12. The device will be added to the list.'),
    'レポート #12 を送信しました。このデバイスは対応一覧に追加されます。');
  assert.equal(ja("It couldn't be sent: offline"), '送信できませんでした：offline');
  assert.equal(ja("Your reports couldn't be loaded: offline"), 'レポートを読み込めませんでした：offline');
});
