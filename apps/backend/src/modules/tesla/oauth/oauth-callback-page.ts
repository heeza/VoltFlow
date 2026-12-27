import type { Language } from '../../common/language';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface CallbackWords { connected: string; back: string; next: string; failed: string; code: string; again: string }

const WORDS: Record<Language, CallbackWords> = {
  ko: {
    connected: '테슬라 계정이 연결되었습니다', back: '이 창을 닫고 VoltFlow 앱으로 돌아가 주세요.',
    next: '다음 단계는 차량 옆에서 Tesla 앱으로 Virtual Key를 승인하는 것입니다. VoltFlow는 이 단계에서 차량 명령을 보내지 않습니다.',
    failed: '테슬라 계정 연결에 실패했습니다', code: '오류 코드: ', again: '앱에서 계정 연결을 다시 시작해 주세요.',
  },
  en: {
    connected: 'Your Tesla account is connected', back: 'Close this window and return to the VoltFlow app.',
    next: "The next step is to approve the virtual key with the Tesla app next to your car. VoltFlow doesn't send any commands to the car in this step.",
    failed: "Your Tesla account couldn't be connected", code: 'Error code: ', again: 'Start connecting the account again in the app.',
  },
  ja: {
    connected: 'Teslaアカウントを接続しました', back: 'この画面を閉じてVoltFlowアプリに戻ってください。',
    next: '次に、車のそばでTeslaアプリを使ってバーチャルキーを承認してください。この段階でVoltFlowが車に操作を送ることはありません。',
    failed: 'Teslaアカウントを接続できませんでした', code: 'エラーコード: ', again: 'アプリでアカウントの接続をやり直してください。',
  },
  zh: {
    connected: '已连接特斯拉账户', back: '请关闭此窗口并返回 VoltFlow 应用。',
    next: '下一步是在车旁用特斯拉应用批准虚拟钥匙。此步骤中 VoltFlow 不会向车辆发送任何指令。',
    failed: '未能连接特斯拉账户', code: '错误代码：', again: '请在应用中重新开始连接账户。',
  },
  'zh-Hant': {
    connected: '已連接特斯拉帳號', back: '請關閉此視窗並返回 VoltFlow App。',
    next: '下一步是在車旁用特斯拉App核准虛擬鑰匙。此步驟中 VoltFlow 不會向車輛傳送任何指令。',
    failed: '未能連接特斯拉帳號', code: '錯誤代碼：', again: '請在App中重新開始連接帳號。',
  },
  de: {
    connected: 'Dein Tesla-Konto ist verbunden', back: 'Schließe dieses Fenster und kehre zur VoltFlow-App zurück.',
    next: 'Als Nächstes bestätigst du neben dem Auto den virtuellen Schlüssel in der Tesla-App. VoltFlow sendet dabei keine Befehle an das Auto.',
    failed: 'Dein Tesla-Konto konnte nicht verbunden werden', code: 'Fehlercode: ', again: 'Starte die Verbindung in der App noch einmal.',
  },
  fr: {
    connected: 'Votre compte Tesla est connecté', back: "Fermez cette fenêtre et revenez dans l'application VoltFlow.",
    next: "L'étape suivante consiste à approuver la clé virtuelle dans l'application Tesla, à côté de la voiture. VoltFlow n'envoie aucune commande à la voiture à cette étape.",
    failed: "Votre compte Tesla n'a pas pu être connecté", code: "Code d'erreur : ", again: "Recommencez la connexion du compte dans l'application.",
  },
  es: {
    connected: 'Tu cuenta de Tesla está conectada', back: 'Cierra esta ventana y vuelve a la app VoltFlow.',
    next: 'El siguiente paso es aprobar la llave virtual con la app de Tesla junto al coche. VoltFlow no envía órdenes al coche en este paso.',
    failed: 'No se pudo conectar tu cuenta de Tesla', code: 'Código de error: ', again: 'Vuelve a empezar la conexión de la cuenta en la app.',
  },
  it: {
    connected: 'Il tuo account Tesla è collegato', back: "Chiudi questa finestra e torna all'app VoltFlow.",
    next: "Il prossimo passo è approvare la chiave virtuale con l'app Tesla vicino all'auto. In questa fase VoltFlow non invia comandi all'auto.",
    failed: 'Non è stato possibile collegare il tuo account Tesla', code: 'Codice di errore: ', again: "Riavvia il collegamento dell'account nell'app.",
  },
  nl: {
    connected: 'Je Tesla-account is gekoppeld', back: 'Sluit dit venster en ga terug naar de VoltFlow-app.',
    next: 'De volgende stap is de virtuele sleutel goedkeuren met de Tesla-app naast je auto. VoltFlow stuurt in deze stap geen opdrachten naar de auto.',
    failed: 'Je Tesla-account kon niet worden gekoppeld', code: 'Foutcode: ', again: 'Begin in de app opnieuw met koppelen.',
  },
};

export function renderOauthCallbackHtml(
  result: { kind: 'connected' } | { kind: 'error'; error: string }, language: Language = 'ko',
): string {
  const words = WORDS[language];
  const body =
    result.kind === 'connected'
      ? `<h1>${words.connected}</h1>
<p>${words.back}</p>
<p>${words.next}</p>`
      : `<h1>${words.failed}</h1>
<p>${words.code}${escapeHtml(result.error.slice(0, 64))}</p>
<p>${words.again}</p>`;

  return `<!DOCTYPE html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex">
<title>VoltFlow</title>
</head>
<body>
${body}
</body>
</html>`;
}
