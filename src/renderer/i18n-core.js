// Turns a piece of Battery Hub's English into the chosen language: an exact match in
// i18n-strings.js first, then the patterns below for text with numbers or names in it. Anything
// unknown comes back unchanged, so a missing translation shows English rather than nothing.
// Pure: loaded as a plain script by the windows (after i18n-strings.js) and required by the main
// process for the tray and notifications.
const BH_LANGS = ['en', 'es', 'zh', 'he', 'pt', 'ru', 'ja'];

// 'system' or a missing setting follows the Windows display language.
function resolveLanguage(setting, locale) {
  if (BH_LANGS.includes(setting)) return setting;
  const l = String(locale || '').toLowerCase();
  if (l.startsWith('ja')) return 'ja';
  if (l.startsWith('es')) return 'es';
  if (l.startsWith('ru')) return 'ru';
  if (l.startsWith('zh')) return 'zh';
  if (l.startsWith('he') || l.startsWith('iw')) return 'he';
  if (/^pt(?:[-_]|$)/.test(l)) return 'pt'; // pt-BR, and pt-PT too: better than English
  return 'en';
}

// "1d 16h", "40s", "~7h": the short durations the app writes.
const UNITS = {
  es: { d: ' d', h: ' h', m: ' min', s: ' s' },
  zh: { d: '天', h: '小时', m: '分钟', s: '秒' },
  he: { d: ' ימ׳', h: ' שע׳', m: ' דק׳', s: ' שנ׳' },
  pt: { d: ' d', h: ' h', m: ' min', s: ' s' },
  ru: { d: ' дн.', h: ' ч', m: ' мин', s: ' сек.' },
  ja: { d: '日', h: '時間', m: '分', s: '秒' },
};
function duration(text, lang) {
  return text.replace(/(\d+)([dhms])\b/g, (all, n, unit) => n + UNITS[lang][unit]);
}

// "just now", "5 min ago", "3 h ago", "4 days ago": how diagnostics.js says when a device was last read.
function checkAgo(text, lang = 'pt') {
  if (text === 'just now') return lang === 'ja' ? 'たった今' : 'agora mesmo';
  const m = text.match(/^(\d+) (min|h|days) ago$/);
  if (!m) return text;
  if (lang === 'ja') return m[2] === 'days' ? `${m[1]}日前` : m[2] === 'h' ? `${m[1]}時間前` : `${m[1]}分前`;
  return `há ${m[1]} ${m[2] === 'days' ? (m[1] === '1' ? 'dia' : 'dias') : m[2]}`;
}

// [pattern, { lang: (match) => text }]
const PATTERNS = [
  [/^Updated (\d+[dhms]) ago$/, {
    es: (m, l) => `Actualizado hace ${duration(m[1], l)}`,
    zh: (m, l) => `${duration(m[1], l)}前更新`,
    he: (m, l) => `עודכן לפני ${duration(m[1], l)}`,
    pt: (m, l) => `Atualizado há ${duration(m[1], l)}`,
    ja: (m, l) => `${duration(m[1], l)}前に更新`,
  }],
  [/^(\d+[dhms]) ago$/, {
    es: (m, l) => `hace ${duration(m[1], l)}`,
    zh: (m, l) => `${duration(m[1], l)}前`,
    he: (m, l) => `לפני ${duration(m[1], l)}`,
    pt: (m, l) => `há ${duration(m[1], l)}`,
    ja: (m, l) => `${duration(m[1], l)}前`,
  }],
  [/^~((?:\d+[dhm] ?)+) left$/, {
    es: (m, l) => `Quedan ~${duration(m[1], l)}`,
    zh: (m, l) => `剩余约 ${duration(m[1], l)}`,
    he: (m, l) => `נותרו ~${duration(m[1], l)}`,
    pt: (m, l) => `Restam ~${duration(m[1], l)}`,
    ja: (m, l) => `残り約${duration(m[1], l)}`,
  }],
  [/^~((?:\d+[dhm] ?)+)$/, {
    es: (m, l) => `~${duration(m[1], l)}`,
    zh: (m, l) => `约 ${duration(m[1], l)}`,
    he: (m, l) => `~${duration(m[1], l)}`,
    pt: (m, l) => `~${duration(m[1], l)}`,
    ja: (m, l) => `約${duration(m[1], l)}`,
  }],
  [/^([\d.]+)% a day$/, { es: (m) => `${m[1]}% al día`, zh: (m) => `每天 ${m[1]}%`, he: (m) => `${m[1]}% ביום`, pt: (m) => `${m[1]}% por dia`, ja: (m) => `1日あたり${m[1]}%` }],
  [/^([\d.]+)% an hour$/, { es: (m) => `${m[1]}% por hora`, zh: (m) => `每小时 ${m[1]}%`, he: (m) => `${m[1]}% בשעה`, pt: (m) => `${m[1]}% por hora`, ja: (m) => `1時間あたり${m[1]}%` }],
  [/^Same as Settings \((\d+)%\)$/, {
    es: (m) => `Igual que en Ajustes (${m[1]}%)`,
    zh: (m) => `与设置相同（${m[1]}%）`,
    he: (m) => `כמו בהגדרות (${m[1]}%)`,
    pt: (m) => `Igual às Configurações (${m[1]}%)`,
    ja: (m) => `設定と同じ（${m[1]}%）`,
  }],
  [/^Same as Settings \((\d+) days?\)$/, { pt: (m) => `Igual às Configurações (${m[1]} ${m[1] === '1' ? 'dia' : 'dias'})`, ja: (m) => `設定と同じ（${m[1]}日）` }],
  [/^Charging, (\d+)%$/, { es: (m) => `Cargando, ${m[1]}%`, zh: (m) => `充电中，${m[1]}%`, he: (m) => `בטעינה, ${m[1]}%`, pt: (m) => `Carregando, ${m[1]}%`, ja: (m) => `充電中、${m[1]}%` }],
  [/^(\d+) hidden devices?$/, {
    es: (m) => (m[1] === '1' ? '1 dispositivo oculto' : `${m[1]} dispositivos ocultos`),
    zh: (m) => `${m[1]} 个隐藏的设备`,
    he: (m) => (m[1] === '1' ? 'מכשיר מוסתר אחד' : `${m[1]} מכשירים מוסתרים`),
    pt: (m) => (m[1] === '1' ? '1 dispositivo oculto' : `${m[1]} dispositivos ocultos`),
    ja: (m) => `非表示のデバイス ${m[1]} 台`,
  }],
  [/^(.*) · (\d+) channels?$/, {
    es: (m) => `${m[1]} · ${m[2]} ${m[2] === '1' ? 'canal' : 'canales'}`,
    zh: (m) => `${m[1]} · ${m[2]} 个通道`,
    he: (m) => `${m[1]} · ${m[2] === '1' ? 'ערוץ אחד' : `${m[2]} ערוצים`}`,
    pt: (m) => `${m[1]} · ${m[2]} ${m[2] === '1' ? 'canal' : 'canais'}`,
    ja: (m) => `${m[1]} · ${m[2]} チャンネル`,
  }],
  [/^Version (\S+)$/, { es: (m) => `Versión ${m[1]}`, zh: (m) => `版本 ${m[1]}`, he: (m) => `גרסה ${m[1]}`, pt: (m) => `Versão ${m[1]}`, ja: (m) => `バージョン ${m[1]}` }],
  [/^Update available: (v\S+)$/, {
    es: (m) => `Actualización disponible: ${m[1]}`,
    zh: (m) => `有可用更新：${m[1]}`,
    he: (m) => `עדכון זמין: ${m[1]}`,
    pt: (m) => `Atualização disponível: ${m[1]}`,
    ja: (m) => `アップデートがあります：${m[1]}`,
  }],
  [/^Update ready: (v\S+)$/, {
    es: (m) => `Actualización lista: ${m[1]}`,
    zh: (m) => `更新已就绪：${m[1]}`,
    he: (m) => `העדכון מוכן: ${m[1]}`,
    pt: (m) => `Atualização pronta: ${m[1]}`,
    ja: (m) => `アップデートの準備ができました：${m[1]}`,
  }],
  [/^Set up (.+)$/, { es: (m) => `Configurar ${m[1]}`, zh: (m) => `设置 ${m[1]}`, he: (m) => `הגדרת ${m[1]}`, pt: (m) => `Configurar ${m[1]}`, ja: (m) => `${m[1]}をセットアップ` }],
  [/^(.+): open details$/, {
    es: (m) => `${m[1]}: abrir detalles`,
    zh: (m) => `${m[1]}：打开详情`,
    he: (m) => `${m[1]}: פתיחת פרטים`,
    pt: (m) => `${m[1]}: abrir detalhes`,
    ja: (m) => `${m[1]}：詳細を開く`,
  }],
  // notifications (Portuguese words them so the device's gender never matters)
  [/^(.+) is at (\d+)%\. Time to charge\.$/, {
    es: (m) => `${m[1]} está al ${m[2]}%. Hora de cargarlo.`,
    zh: (m) => `${m[1]} 电量为 ${m[2]}%，该充电了。`,
    he: (m) => `${m[1]} ב-${m[2]}%. הגיע הזמן לטעון.`,
    pt: (m) => `${m[1]} está com ${m[2]}%. Hora de carregar.`,
    ja: (m) => `${m[1]}のバッテリー残量は${m[2]}%です。充電してください。`,
  }],
  [/^(.+) is charging \((\d+)%\)\.$/, {
    es: (m) => `${m[1]} se está cargando (${m[2]}%).`,
    zh: (m) => `${m[1]} 正在充电（${m[2]}%）。`,
    he: (m) => `${m[1]} בטעינה (${m[2]}%).`,
    pt: (m) => `Carregando: ${m[1]} (${m[2]}%).`,
    ja: (m) => `${m[1]}を充電中です（${m[2]}%）。`,
  }],
  [/^(.+) is charged \((\d+)%\)\.$/, {
    es: (m) => `${m[1]} está cargado (${m[2]}%).`,
    zh: (m) => `${m[1]} 已充满（${m[2]}%）。`,
    he: (m) => `${m[1]} טעון (${m[2]}%).`,
    pt: (m) => `Carga completa: ${m[1]} (${m[2]}%).`,
    ja: (m) => `${m[1]}の充電が完了しました（${m[2]}%）。`,
  }],
  // The old reading alert (notifier.js). Only Portuguese so far; the others show the English.
  [/^(.+): last reading (\d+) days? ago\. Connect it in a way Battery Hub can read, like Bluetooth, to update it\.$/, {
    pt: (m) => `${m[1]}: última leitura há ${m[2]} ${m[2] === '1' ? 'dia' : 'dias'}. Conecte-o de um jeito que o Battery Hub consiga ler, como o Bluetooth, para atualizar.`,
    ja: (m) => `${m[1]}：最終測定から${m[2]}日経過しています。Bluetoothなど、Battery Hubが読み取れる方法で接続して更新してください。`,
  }],
  // The check in Settings > Help (diagnostics.js). Only Portuguese has these so far: the others
  // show the English until someone translates them.
  [/^All (\d+) files match what was shipped\.$/, { pt: (m) => `Todos os ${m[1]} arquivos são iguais aos do pacote original.`, ja: (m) => `すべての${m[1]}個のファイルが配布時の内容と一致しています。` }],
  [/^(\d+) of (\d+) files are missing or changed\.$/, { pt: (m) => `${m[1]} de ${m[2]} arquivos estão ausentes ou alterados.`, ja: (m) => `${m[2]}個中${m[1]}個のファイルが見つからないか、変更されています。` }],
  [/^You have (\S+), the latest version\.$/, { pt: (m) => `Você tem a ${m[1]}, a versão mais recente.`, ja: (m) => `現在のバージョン${m[1]}は最新です。` }],
  [/^You have (\S+)\. The latest is (\S+)\.$/, { pt: (m) => `Você tem a ${m[1]}. A mais recente é a ${m[2]}.`, ja: (m) => `現在のバージョンは${m[1]}です。最新バージョンは${m[2]}です。` }],
  [/^You have (\S+)\. Couldn't reach GitHub to compare\.$/, { pt: (m) => `Você tem a ${m[1]}. Não foi possível acessar o GitHub para comparar.`, ja: (m) => `現在のバージョンは${m[1]}です。GitHubに接続できず、最新かどうか確認できませんでした。` }],
  [/^Working: found (\d+) devices? in (\d+) ms\.$/, {
    pt: (m) => `Funcionando: ${m[1] === '1' ? '1 dispositivo encontrado' : `${m[1]} dispositivos encontrados`} em ${m[2]} ms.`,
    ja: (m) => `${m[2]}ミリ秒でデバイスを${m[1]}台検出しました。`,
  }],
  [/^Working: Windows has a battery reading for (\d+) devices?\.$/, {
    pt: (m) => `Funcionando: o Windows tem leitura de bateria de ${m[1] === '1' ? '1 dispositivo' : `${m[1]} dispositivos`}.`,
    ja: (m) => `Windowsから${m[1]}台のデバイスのバッテリー残量を取得できています。`,
  }],
  [/^(\d+) in the last week\.$/, { pt: (m) => `${m[1]} na última semana.`, ja: (m) => `過去1週間に${m[1]}件ありました。` }],
  // Recent errors with whole-app ends from outside left out of the count (diagnostics.js checkCrashes).
  [/^(.+?) The app was ended from outside (\d+) times? \(Windows shutting down, or ended in Task Manager\), which isn't counted\.$/, {
    pt: (m, l) => `${bhTranslate(m[1], l)} O app foi encerrado de fora ${m[2] === '1' ? '1 vez' : `${m[2]} vezes`}`
      + ' (o Windows desligando ou encerrado no Gerenciador de Tarefas), e isso não conta.',
    ja: (m) => `${bhTranslate(m[1], 'ja')} アプリは外部から${m[2]}回終了されました（Windowsのシャットダウン、またはタスクマネージャーからの終了）。この回数はクラッシュに含まれません。`,
  }],
  [/^Last read (.+)\.$/, { pt: (m) => `Última leitura ${checkAgo(m[1])}.`, ja: (m) => `最終測定：${checkAgo(m[1], 'ja')}` }],
  [/^Didn't answer, so it may be asleep\. Last read (.+)\.$/, {
    pt: (m) => `Não respondeu, então pode estar em repouso. Última leitura ${checkAgo(m[1])}.`,
    ja: (m) => `応答がありません。スリープ中の可能性があります。最終測定：${checkAgo(m[1], 'ja')}` ,
  }],
  [/^Can't read it: (.+)$/, { pt: (m) => `Não foi possível ler: ${m[1]}`, ja: (m) => `読み取れません：${m[1]}` }],
  [/^The check couldn't finish: (.+)$/, { pt: (m, l) => `A verificação não pôde terminar: ${bhTranslate(m[1], l)}`, ja: (m, l) => `診断を完了できませんでした：${bhTranslate(m[1], l)}` }],
  [/^(Opens GitHub with the report filled in|Your browser opened with the report filled in)\. Nothing is posted until you submit it there\. You need a free GitHub account\. Issues are public, so your user name, device serials and Bluetooth details are left out\.( This report is too long for a link, so the full version is also copied for you to paste in\.)?$/, {
    pt: (m) => (m[1].startsWith('Opens') ? 'Abre o GitHub com o relatório preenchido.' : 'O navegador abriu com o relatório preenchido.')
      + ' Nada é publicado até você enviá-lo lá. Você precisa de uma conta gratuita no GitHub.'
      + ' As issues são públicas, por isso seu nome de usuário, os números de série dos dispositivos e os dados de Bluetooth ficam de fora.'
      + (m[2] ? ' Este relatório é grande demais para um link, então a versão completa também foi copiada para você colar.' : ''),
    ja: (m) => (m[1].startsWith('Opens') ? 'GitHubでレポートの入力済みフォームを開きます。' : 'ブラウザーでレポートの入力済みフォームを開きました。') + ' GitHubで送信するまでは公開されません。送信には無料のGitHubアカウントが必要です。ユーザー名、デバイスのシリアル番号、Bluetooth情報は公開レポートから除外されます。' + (m[2] ? ' レポートが長すぎるため、全文をコピーしました。フォームに貼り付けてください。' : ''),
  }],
  // The rest of the Help panel (support.js): reports that were already sent, and errors with a reason.
  [/^Open report #(\d+)$/, { pt: (m) => `Abrir relatório #${m[1]}`, ja: (m) => `レポート #${m[1]} を開く` }],
  [/^Sent as report #(\d+)\. Replies show up in Settings → Help → Your reports, and you'll get a notification\.$/, { pt: (m) => `Enviado como relatório #${m[1]}. As respostas aparecem em Configurações → Ajuda → Seus relatórios, e você receberá uma notificação.`, ja: (m) => `レポート #${m[1]} を送信しました。返信は「設定」→「ヘルプ」→「送信したレポート」に表示され、通知も届きます。` }],
  [/^Sent as report #(\d+)\. The device will be added to the list\.$/, { pt: (m) => `Enviado como relatório #${m[1]}. O dispositivo será adicionado à lista.`, ja: (m) => `レポート #${m[1]} を送信しました。このデバイスは対応一覧に追加されます。` }],
  [/^It couldn't be sent: (.+)$/, { pt: (m, l) => `Não foi possível enviar: ${bhTranslate(m[1], l)}`, ja: (m, l) => `送信できませんでした：${bhTranslate(m[1], l)}` }],
  [/^Your reports couldn't be loaded: (.+)$/, { pt: (m, l) => `Não foi possível carregar seus relatórios: ${bhTranslate(m[1], l)}`, ja: (m, l) => `レポートを読み込めませんでした：${bhTranslate(m[1], l)}` }],
  [/^Someone with the same device opened report #(\d+)\. Add yours to it instead of starting a new one\.$/, {
    pt: (m) => `Alguém com o mesmo dispositivo abriu o relatório #${m[1]}. Adicione o seu a ele em vez de começar um novo.`,
    ja: (m) => `同じデバイスについて、すでにレポート #${m[1]} が作成されています。新しいレポートではなく、そちらに情報を追加してください。`,
  }],
  [/^This device was looked at in report #(\d+), which has the answer\. Add yours there if something changed\.$/, {
    pt: (m) => `Este dispositivo foi analisado no relatório #${m[1]}, que tem a resposta. Adicione o seu lá se algo mudou.`,
    ja: (m) => `このデバイスはレポート #${m[1]} で調査済みです。状況が変わった場合は、そちらに情報を追加してください。`,
  }],
  [/^Battery Hub opened a report on it (.+)\. Add anything new as a comment there\.$/, {
    pt: (m) => `O Battery Hub abriu um relatório sobre ele em ${m[1]}. Adicione qualquer novidade como comentário lá.`,
    ja: (m) => `Battery Hubはこのデバイスについて${m[1]}にレポートを作成しました。新しい情報があれば、そちらにコメントしてください。`,
  }],
  [/^(.+) This problem may already be fixed\. Update, then scan again\.$/, {
    pt: (m, l) => `${bhTranslate(m[1], l)} Este problema pode já ter sido corrigido. Atualize e busque de novo.`,
    ja: (m, l) => `${bhTranslate(m[1], l)} この問題はすでに修正されている可能性があります。アップデートしてから、もう一度スキャンしてください。`,
  }],
  [/^The report couldn't be made: (.+)$/, { pt: (m, l) => `Não foi possível criar o relatório: ${bhTranslate(m[1], l)}`, ja: (m, l) => `レポートを作成できませんでした：${bhTranslate(m[1], l)}` }],
  [/^The form couldn't be opened: (.+)$/, { pt: (m, l) => `Não foi possível abrir o formulário: ${bhTranslate(m[1], l)}`, ja: (m, l) => `フォームを開けませんでした：${bhTranslate(m[1], l)}` }],
  [/^Opens GitHub with the device filled in, so it can be listed and built in for everyone\. Nothing is posted until you submit it there\. (.+)$/, {
    pt: (m, l) => `Abre o GitHub com o dispositivo preenchido, para que ele possa ser listado e incluído para todos. Nada é publicado até você enviá-lo lá. ${bhTranslate(m[1], l)}`,
    ja: (m, l) => `GitHubでデバイス情報を入力済みのフォームを開き、対応デバイス一覧に追加できるようにします。GitHubで送信するまでは公開されません。${bhTranslate(m[1], l)}`,
  }],
  // Set up a device: the scan and the choice of the battery value (app.js)
  [/^The scan takes (\d+) seconds\. While it runs, turn the device off and on once or twice, because many devices only report their battery at power on\. If the device has its own app, keep it open\.$/, {
    pt: (m) => `A busca leva ${m[1]} segundos. Enquanto ela roda, desligue e ligue o dispositivo uma ou duas vezes, porque muitos dispositivos só informam a bateria quando são ligados. Se o dispositivo tiver um app próprio, deixe-o aberto.`,
    ja: (m) => `スキャンには${m[1]}秒かかります。実行中にデバイスの電源を1～2回入れ直してください。電源投入時にだけバッテリー残量を通知するデバイスが多いためです。専用アプリがある場合は、開いたままにしてください。`,
  }],
  [/^Scan failed: (.+)$/, { pt: (m, l) => `A busca falhou: ${bhTranslate(m[1], l)}`, ja: (m, l) => `スキャンに失敗しました：${bhTranslate(m[1], l)}` }],
  [/^Channel 0x([0-9a-f]+), (\w+) report (\d+), seen (\d+) times$/, {
    pt: (m) => `Canal 0x${m[1]}, relatório ${({ input: 'de entrada', feature: 'de recurso' })[m[2]] || m[2]} ${m[3]}, visto ${m[4]} ${m[4] === '1' ? 'vez' : 'vezes'}`,
    ja: (m) => `チャンネル 0x${m[1]}、${m[2] === 'input' ? '入力' : '機能'}レポート ${m[3]}（検出回数：${m[4]}回）`,
  }],
  [/^Battery from (\d+)% to (\d+)%, between (\d+)% and (\d+)%\. Use the arrow keys to read each point\.$/, {
    pt: (m) => `Bateria de ${m[1]}% a ${m[2]}%, entre ${m[3]}% e ${m[4]}%. Use as setas do teclado para ler cada ponto.`,
    ja: (m) => `バッテリー残量は${m[1]}%から${m[2]}%へ変化しました。範囲は${m[3]}%～${m[4]}%です。矢印キーで各測定点を確認できます。`,
  }],
];

// Russian dynamic translations with correct plural forms for counts.
function ruPlural(n, one, few, many) {
  const v = Math.abs(Number(n));
  const mod100 = v % 100;
  if (mod100 >= 11 && mod100 <= 14) return many;
  const mod10 = v % 10;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}
// Localized relative-time descriptions used by Windows diagnostics.
function ruDiagnosticAgo(text) {
  if (text === 'just now') return 'только что';
  const match = text.match(/^(\d+) (min|h|days) ago$/);
  if (!match) return text;
  const count = match[1];
  const units = match[2] === 'days' ? ruPlural(count, 'день', 'дня', 'дней') : match[2] === 'h' ? 'ч' : 'мин';
  return `${count} ${units} назад`;
}

const RU_PATTERNS = [
  [/^(.+): last reading (\d+) days? ago\. Connect it in a way Battery Hub can read, like Bluetooth, to update it\.$/, (m) => `Устройство «${m[1]}»: последние данные получены ${m[2]} ${ruPlural(m[2], 'день', 'дня', 'дней')} назад. Подключите его так, чтобы Battery Hub мог прочитать заряд, например по Bluetooth.`],
  [/^All (\d+) files match what was shipped\.$/, (m) => `${m[1]} ${ruPlural(m[1], 'файл соответствует', 'файла соответствуют', 'файлов соответствуют')} исходной поставке.`],
  [/^(\d+) of (\d+) files are missing or changed\.$/, (m) => `${m[1]} из ${m[2]} файлов отсутствуют или изменены.`],
  [/^You have (\S+), the latest version\.$/, (m) => `Установлена актуальная версия ${m[1]}.`],
  [/^You have (\S+)\. The latest is (\S+)\.$/, (m) => `Установлена версия ${m[1]}. Последняя версия — ${m[2]}.`],
  [/^You have (\S+)\. Couldn't reach GitHub to compare\.$/, (m) => `Установлена версия ${m[1]}. Не удалось подключиться к GitHub для проверки.`],
  [/^Working: found (\d+) devices? in (\d+) ms\.$/, (m) => `Работает: найдено ${m[1]} ${ruPlural(m[1], 'устройство', 'устройства', 'устройств')} за ${m[2]} мс.`],
  [/^Working: Windows has a battery reading for (\d+) devices?\.$/, (m) => `Работает: Windows получает данные о заряде ${m[1]} ${ruPlural(m[1], 'устройства', 'устройств', 'устройств')}.`],
  [/^(\d+) in the last week\.$/, (m) => `${m[1]} за последнюю неделю.`],
  [/^(.+?) The app was ended from outside (\d+) times? \(Windows shutting down, or ended in Task Manager\), which isn't counted\.$/, (m) => `${bhTranslate(m[1], 'ru')} Приложение было принудительно завершено ${m[2]} ${ruPlural(m[2], 'раз', 'раза', 'раз')} (при завершении работы Windows или через диспетчер задач). Эти случаи не учитываются.`],
  [/^Sent as report #(\d+)\. Replies show up in Settings → Help → Your reports, and you'll get a notification\.$/, (m) => `Отчёт №${m[1]} отправлен. Ответы появятся в разделе «Настройки → Помощь → Ваши отчёты», и вы получите уведомление.`],
  [/^Sent as report #(\d+)\. The device will be added to the list\.$/, (m) => `Отчёт №${m[1]} отправлен. Устройство будет добавлено в список.`],
  [/^It couldn't be sent: (.+)$/, (m) => `Не удалось отправить: ${bhTranslate(m[1], 'ru')}`],
  [/^Your reports couldn't be loaded: (.+)$/, (m) => `Не удалось загрузить ваши отчёты: ${bhTranslate(m[1], 'ru')}`],
  [/^Last read (.+)\.$/, (m) => `Последние данные: ${ruDiagnosticAgo(m[1])}.`],
  [/^Didn't answer, so it may be asleep\. Last read (.+)\.$/, (m) => `Устройство не отвечает, возможно, оно спит. Последние данные: ${ruDiagnosticAgo(m[1])}.`],
  [/^Can't read it: (.+)$/, (m) => `Не удаётся получить данные: ${bhTranslate(m[1], 'ru')}.`],
  [/^The form couldn't be opened: (.+)$/, (m) => `Не удалось открыть форму: ${bhTranslate(m[1], 'ru')}`],
  [/^Opens GitHub with the device filled in, so it can be listed and built in for everyone\. Nothing is posted until you submit it there\. (.+)$/, (m) => `Откроется GitHub с заполненной формой устройства, чтобы его могли добавить в общую базу. Ничего не будет опубликовано до отправки формы. ${bhTranslate(m[1], 'ru')}`],
  [/^The scan takes (\d+) seconds\. While it runs, turn the device off and on once or twice, because many devices only report their battery at power on\. If the device has its own app, keep it open\.$/, (m) => `Сканирование длится ${m[1]} ${ruPlural(m[1], 'секунду', 'секунды', 'секунд')}. За это время выключите и снова включите устройство один или два раза: некоторые устройства передают заряд только при включении. Если у устройства есть своя программа, не закрывайте её.`],
  [/^Battery from (\d+)% to (\d+)%, between (\d+)% and (\d+)%\. Use the arrow keys to read each point\.$/, (m) => `Заряд изменился с ${m[1]}% до ${m[2]}%, диапазон — от ${m[3]}% до ${m[4]}%. Используйте клавиши со стрелками для просмотра точек графика.`],
  [/^(Opens GitHub with the report filled in|Your browser opened with the report filled in)\. Nothing is posted until you submit it there\. You need a free GitHub account\. Issues are public, so your user name, device serials and Bluetooth details are left out\.( This report is too long for a link, so the full version is also copied for you to paste in\.)?$/, (m) => (m[1].startsWith('Opens') ? 'Откроется GitHub с подготовленным отчётом.' : 'В браузере открыт GitHub с подготовленным отчётом.') + ' Ничего не будет опубликовано, пока вы не отправите отчёт. Для отправки нужен бесплатный аккаунт GitHub. Обращения общедоступны, поэтому имя пользователя, серийные номера и данные Bluetooth исключены.' + (m[2] ? ' Отчёт слишком длинный для ссылки, поэтому полный текст скопирован в буфер обмена.' : '')],
  [/^Scan failed: (.+)$/, (m) => `Ошибка сканирования: ${bhTranslate(m[1], 'ru')}`],
  [/^Channel 0x([0-9a-fA-F]+), (input|output|feature) report (\d+), seen (\d+) times$/, (m) => {
    const kind = { input: 'входящий', output: 'исходящий', feature: 'служебный' }[m[2]];
    return `Канал 0x${m[1]}, ${kind} отчёт ${m[3]}, получен ${m[4]} ${ruPlural(m[4], 'раз', 'раза', 'раз')}`;
  }],
  [/^Open report #(\d+)$/, (m) => `Открыть отчёт №${m[1]}`],
  [/^(.+) This problem may already be fixed\. Update, then scan again\.$/, (m) => `${bhTranslate(m[1], 'ru')} Возможно, проблему уже исправили. Обновите программу и повторите сканирование.`],
  [/^Someone with the same device opened report #(\d+)\. Add yours to it instead of starting a new one\.$/, (m) => `Для такого устройства уже есть обращение №${m[1]}. Добавьте информацию туда, а не создавайте новое.`],
  [/^This device was looked at in report #(\d+), which has the answer\. Add yours there if something changed\.$/, (m) => `Устройство уже рассматривали в обращении №${m[1]}. Если появились новые сведения, добавьте их туда.`],
  [/^Battery Hub opened a report on it (.+)\. Add anything new as a comment there\.$/, (m) => `Battery Hub создал обращение ${m[1]}. Новые сведения можно добавить в комментарий.`],
  [/^The report couldn't be made: (.+)$/, (m) => `Не удалось подготовить отчёт: ${bhTranslate(m[1], 'ru')}`],
  [/^The check couldn't finish: (.+)$/, (m) => `Не удалось завершить проверку: ${bhTranslate(m[1], 'ru')}`],
  [/^Updated (\d+[dhms]) ago$/, (m) => `Обновлено ${duration(m[1], 'ru')} назад`],
  [/^(\d+[dhms]) ago$/, (m) => `${duration(m[1], 'ru')} назад`],
  [/^~((?:\d+[dhm] ?)+) left$/, (m) => `Осталось примерно ${duration(m[1], 'ru')}`],
  [/^~((?:\d+[dhm] ?)+)$/, (m) => `≈${duration(m[1], 'ru')}`],
  [/^([\d.]+)% a day$/, (m) => `${m[1]}% в день`],
  [/^([\d.]+)% an hour$/, (m) => `${m[1]}% в час`],
  [/^Same as Settings \((\d+)%\)$/, (m) => `Как в настройках (${m[1]}%)`],
  [/^Same as Settings \((\d+) days?\)$/, (m) => `Как в настройках (${m[1]} ${ruPlural(m[1], 'день', 'дня', 'дней')})`],
  [/^Charging, (\d+)%$/, (m) => `Заряжается, ${m[1]}%`],
  [/^(\d+) hidden devices?$/, (m) => `${m[1]} ${ruPlural(m[1], 'скрытое устройство', 'скрытых устройства', 'скрытых устройств')}`],
  [/^(.*) · (\d+) channels?$/, (m) => `${m[1]} · ${m[2]} ${ruPlural(m[2], 'канал', 'канала', 'каналов')}`],
  [/^Version (\S+)$/, (m) => `Версия ${m[1]}`],
  [/^Update available: (v\S+)$/, (m) => `Доступно обновление: ${m[1]}`],
  [/^Update ready: (v\S+)$/, (m) => `Обновление готово: ${m[1]}`],
  [/^Set up (.+)$/, (m) => `Настроить ${m[1]}`],
  [/^(.+): open details$/, (m) => `${m[1]}: открыть сведения`],
  [/^(.+) is at (\d+)%\. Time to charge\.$/, (m) => `Устройство «${m[1]}»: заряд ${m[2]}%. Пора заряжать.`],
  [/^(.+) is charging \((\d+)%\)\.$/, (m) => `Устройство «${m[1]}» заряжается (${m[2]}%).`],
  [/^(.+) is charged \((\d+)%\)\.$/, (m) => `Устройство «${m[1]}» заряжено (${m[2]}%).`],
];

function bhTranslate(text, lang) {
  if (lang === 'en' || text == null) return text;
  const s = String(text);
  const trimmed = s.trim();
  if (!trimmed) return s;
  const table = (typeof BH_STRINGS !== 'undefined' ? BH_STRINGS : require('./i18n-strings').BH_STRINGS)[lang];
  if (!table) return s;
  // Collapse internal whitespace for strings split across multiple source lines.
  const normalized = trimmed.replace(/\s+/g, ' ');
  let out = table[trimmed];
  if (out === undefined && normalized !== trimmed) out = table[normalized];
  if (out === undefined) {
    for (const [re, forms] of PATTERNS) {
      const m = normalized.match(re);
      if (m && forms[lang]) { out = forms[lang](m, lang); break; }
    }
  }
  if (out === undefined && lang === 'ru') {
    for (const [re, format] of RU_PATTERNS) {
      const m = normalized.match(re);
      if (m) { out = format(m); break; }
    }
  }
  if (out === undefined) return s;
  return s.slice(0, s.indexOf(trimmed)) + out + s.slice(s.indexOf(trimmed) + trimmed.length);
}

if (typeof module !== 'undefined' && module.exports) module.exports = { BH_LANGS, PATTERNS, UNITS, resolveLanguage, bhTranslate };
