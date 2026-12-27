// The words of the page. HTML elements name theirs with data-say, or data-label for a spoken name.
// 'unit' stands behind the big number; most languages need none, because the line below says what is counted.
export const WORDS = {
  ko: {
    page: '내가 켠 도시', view: '내 차가 달린 길을 다시 달리는 3D 도시', sample: '예시 주행입니다. 실제 서울 지도 위에 지어낸 기록입니다.', noMap: '지도를 불러오지 못해 길만 보여 드립니다.',
    unit: '채', lit: '달려서 불을 켠 건물', play: '재생', pause: '멈추기', seek: '주행 위치', mute: '소리 끄기', unmute: '소리 켜기', map: '지도',
    readyTitle: '달린 길에만\n불이 켜집니다', readyText: '주행을 다시 달립니다. 화면을 끌면 둘러볼 수 있습니다.', start: '달리기',
    done: '이번 주행으로 불을 켠 건물입니다.', again: '다시 보기', save: '영상으로 저장', saving: '영상을 만드는 중입니다. 출발지와 도착지 근처 350 m는 빼고 담습니다.', stop: '그만두기',
    loadingTitle: '도시를\n짓는 중', loadingText: '달린 길 주변의 건물을 하나씩 세우고 있습니다.', failedTitle: '도시를 만들지 못했습니다', failedText: '인터넷 연결을 확인하고 다시 열어 주세요.',
    knownMost: '대부분 최근에도 지나간 건물입니다.', fresh: '그중 {n}채는 최근에 지나지 않은 건물입니다.', noFilm: '이 기기에서는 영상을 만들 수 없습니다.',
    tooShort: '출발지와 도착지 근처를 빼면 남는 길이 너무 짧아 영상을 만들지 않았습니다.', saved: '영상을 저장했습니다.', sampleShort: '예시 주행',
  },
  en: {
    page: 'The city I lit', view: 'A 3D city where your car drives its route again', sample: 'This is a sample drive, made up on a real map of Seoul.', noMap: "The map couldn't be loaded, so only the road is shown.",
    unit: '', lit: 'buildings lit by driving', play: 'Play', pause: 'Pause', seek: 'Position in the drive', mute: 'Sound off', unmute: 'Sound on', map: 'Map',
    readyTitle: 'Only the roads\nyou drove light up', readyText: 'Your drive runs again. Drag to look around.', start: 'Drive',
    done: 'Buildings lit by this drive.', again: 'Watch again', save: 'Save as video', saving: 'Making the video. It leaves out 350 m around the start and the destination.', stop: 'Cancel',
    loadingTitle: 'Building\nthe city', loadingText: 'Putting up the buildings along your route one by one.', failedTitle: "The city couldn't be built", failedText: 'Check your internet connection and open it again.',
    knownMost: 'You passed most of them recently too.', fresh: "You hadn't passed {n} of them recently.", noFilm: "This device can't make videos.",
    tooShort: 'Without the start and destination, too little road is left for a video.', saved: 'The video is saved.', sampleShort: 'Sample drive',
  },
  ja: {
    page: '私が灯した街', view: '車が走った道をもう一度走る3Dの街', sample: 'サンプルの走行です。実際のソウルの地図に作った架空の記録です。', noMap: '地図を読み込めなかったため、道だけを表示します。',
    unit: '棟', lit: '走って灯した建物', play: '再生', pause: '一時停止', seek: '走行の位置', mute: '音を消す', unmute: '音を出す', map: '地図',
    readyTitle: '走った道だけに\n明かりが灯ります', readyText: '走行をもう一度走ります。画面をドラッグすると見回せます。', start: '走る',
    done: '今回の走行で灯した建物です。', again: 'もう一度見る', save: '動画で保存', saving: '動画を作っています。出発地と到着地の周辺350 mは含めません。', stop: 'やめる',
    loadingTitle: '街を\n建てています', loadingText: '走った道沿いの建物を一つずつ建てています。', failedTitle: '街を作れませんでした', failedText: 'インターネット接続を確認して、もう一度開いてください。',
    knownMost: 'ほとんどは最近も通った建物です。', fresh: 'そのうち{n}棟は最近通っていない建物です。', noFilm: 'この端末では動画を作れません。',
    tooShort: '出発地と到着地の周辺を除くと残りの道が短すぎるため、動画を作りませんでした。', saved: '動画を保存しました。', sampleShort: 'サンプル走行',
  },
  zh: {
    page: '我点亮的城市', view: '车辆重新驶过原路线的 3D 城市', sample: '这是示例行程，是在真实首尔地图上虚构的记录。', noMap: '无法加载地图，仅显示道路。',
    unit: '栋', lit: '驶过后点亮的建筑', play: '播放', pause: '暂停', seek: '行程位置', mute: '关闭声音', unmute: '开启声音', map: '地图',
    readyTitle: '只有驶过的路\n会亮起灯光', readyText: '重新驶过这段行程。拖动屏幕可环顾四周。', start: '出发',
    done: '本次行程点亮的建筑。', again: '再看一次', save: '保存为视频', saving: '正在制作视频。不会包含起点和终点附近 350 m。', stop: '取消',
    loadingTitle: '正在\n建造城市', loadingText: '正在逐一建起沿途的建筑。', failedTitle: '无法建造城市', failedText: '请检查网络连接后重新打开。',
    knownMost: '其中大部分最近也曾经过。', fresh: '其中 {n} 栋最近没有经过。', noFilm: '此设备无法制作视频。',
    tooShort: '去掉起点和终点附近后，剩余路段太短，未制作视频。', saved: '视频已保存。', sampleShort: '示例行程',
  },
  'zh-Hant': {
    page: '我點亮的城市', view: '車輛重新駛過原路線的 3D 城市', sample: '這是範例行程，是在真實首爾地圖上虛構的紀錄。', noMap: '無法載入地圖，僅顯示道路。',
    unit: '棟', lit: '駛過後點亮的建築', play: '播放', pause: '暫停', seek: '行程位置', mute: '關閉聲音', unmute: '開啟聲音', map: '地圖',
    readyTitle: '只有駛過的路\n會亮起燈光', readyText: '重新駛過這段行程。拖曳畫面可環顧四周。', start: '出發',
    done: '這次行程點亮的建築。', again: '再看一次', save: '儲存為影片', saving: '正在製作影片。不會包含起點和終點附近 350 m。', stop: '取消',
    loadingTitle: '正在\n建造城市', loadingText: '正在逐一建起沿途的建築。', failedTitle: '無法建造城市', failedText: '請檢查網路連線後重新開啟。',
    knownMost: '其中大部分最近也曾經過。', fresh: '其中 {n} 棟最近沒有經過。', noFilm: '此裝置無法製作影片。',
    tooShort: '去掉起點和終點附近後，剩餘路段太短，未製作影片。', saved: '影片已儲存。', sampleShort: '範例行程',
  },
  de: {
    page: 'Meine erleuchtete Stadt', view: 'Eine 3D-Stadt, in der dein Auto seine Strecke noch einmal fährt', sample: 'Das ist eine Beispielfahrt, erfunden auf einer echten Karte von Seoul.', noMap: 'Die Karte konnte nicht geladen werden. Du siehst nur die Strecke.',
    unit: '', lit: 'Gebäude zum Leuchten gebracht', play: 'Abspielen', pause: 'Anhalten', seek: 'Stelle der Fahrt', mute: 'Ton aus', unmute: 'Ton an', map: 'Karte',
    readyTitle: 'Nur wo du fährst,\ngeht das Licht an', readyText: 'Deine Fahrt läuft noch einmal. Ziehe, um dich umzusehen.', start: 'Losfahren',
    done: 'Gebäude, die diese Fahrt erleuchtet hat.', again: 'Noch einmal', save: 'Als Video speichern', saving: 'Das Video wird erstellt. 350 m um Start und Ziel bleiben weg.', stop: 'Abbrechen',
    loadingTitle: 'Die Stadt\nentsteht', loadingText: 'Die Gebäude an deiner Strecke werden einzeln aufgebaut.', failedTitle: 'Die Stadt konnte nicht gebaut werden', failedText: 'Prüfe die Internetverbindung und öffne sie noch einmal.',
    knownMost: 'An den meisten bist du auch kürzlich vorbeigefahren.', fresh: 'An {n} davon bist du in letzter Zeit nicht vorbeigekommen.', noFilm: 'Dieses Gerät kann keine Videos erstellen.',
    tooShort: 'Ohne Start und Ziel bleibt zu wenig Strecke für ein Video.', saved: 'Das Video ist gespeichert.', sampleShort: 'Beispielfahrt',
  },
  fr: {
    page: 'La ville que j’ai allumée', view: 'Une ville en 3D où la voiture refait son trajet', sample: 'Ceci est un trajet d’exemple, inventé sur une vraie carte de Séoul.', noMap: 'La carte n’a pas pu être chargée, seule la route est affichée.',
    unit: '', lit: 'bâtiments allumés en roulant', play: 'Lire', pause: 'Pause', seek: 'Position dans le trajet', mute: 'Couper le son', unmute: 'Activer le son', map: 'Carte',
    readyTitle: 'Seules vos routes\ns’illuminent', readyText: 'Votre trajet recommence. Faites glisser pour regarder autour.', start: 'Rouler',
    done: 'Bâtiments allumés par ce trajet.', again: 'Revoir', save: 'Enregistrer en vidéo', saving: 'Création de la vidéo, sans les 350 m autour du départ et de l’arrivée.', stop: 'Annuler',
    loadingTitle: 'La ville\nse construit', loadingText: 'Les bâtiments le long de votre route apparaissent un à un.', failedTitle: 'La ville n’a pas pu être construite', failedText: 'Vérifiez la connexion Internet et rouvrez-la.',
    knownMost: 'Vous êtes aussi passé récemment devant la plupart.', fresh: 'Pour {n} d’entre eux, aucun passage récent.', noFilm: 'Cet appareil ne peut pas créer de vidéo.',
    tooShort: 'Sans le départ et l’arrivée, il reste trop peu de route pour une vidéo.', saved: 'La vidéo est enregistrée.', sampleShort: 'Trajet d’exemple',
  },
  es: {
    page: 'La ciudad que encendí', view: 'Una ciudad 3D donde tu coche repite su recorrido', sample: 'Es un viaje de ejemplo, inventado sobre un mapa real de Seúl.', noMap: 'No se pudo cargar el mapa, solo se muestra la carretera.',
    unit: '', lit: 'edificios encendidos al pasar', play: 'Reproducir', pause: 'Pausar', seek: 'Posición en el viaje', mute: 'Quitar sonido', unmute: 'Poner sonido', map: 'Mapa',
    readyTitle: 'Solo se enciende\npor donde pasas', readyText: 'Tu viaje se repite. Arrastra para mirar alrededor.', start: 'Conducir',
    done: 'Edificios encendidos en este viaje.', again: 'Ver otra vez', save: 'Guardar como vídeo', saving: 'Creando el vídeo. Se omiten 350 m alrededor de la salida y del destino.', stop: 'Cancelar',
    loadingTitle: 'Construyendo\nla ciudad', loadingText: 'Levantando uno a uno los edificios de tu recorrido.', failedTitle: 'No se pudo construir la ciudad', failedText: 'Comprueba la conexión a internet y ábrela de nuevo.',
    knownMost: 'Por la mayoría también pasaste hace poco.', fresh: 'Por {n} de ellos no habías pasado últimamente.', noFilm: 'Este dispositivo no puede crear vídeos.',
    tooShort: 'Sin la salida y el destino queda muy poca carretera para un vídeo.', saved: 'El vídeo se ha guardado.', sampleShort: 'Viaje de ejemplo',
  },
  it: {
    page: 'La città che ho acceso', view: "Una città 3D dove l'auto rifà il suo percorso", sample: 'È un viaggio di esempio, inventato su una vera mappa di Seul.', noMap: 'Impossibile caricare la mappa, si vede solo la strada.',
    unit: '', lit: 'edifici accesi guidando', play: 'Riproduci', pause: 'Pausa', seek: 'Punto del viaggio', mute: 'Disattiva audio', unmute: 'Attiva audio', map: 'Mappa',
    readyTitle: 'Si accendono solo\nle tue strade', readyText: 'Il tuo viaggio riparte. Trascina per guardarti intorno.', start: 'Guida',
    done: 'Edifici accesi da questo viaggio.', again: 'Rivedi', save: 'Salva come video', saving: "Creazione del video, senza i 350 m intorno a partenza e arrivo.", stop: 'Annulla',
    loadingTitle: 'Costruzione\ndella città', loadingText: 'Gli edifici lungo il percorso sorgono uno alla volta.', failedTitle: 'Impossibile costruire la città', failedText: 'Controlla la connessione a Internet e riaprila.',
    knownMost: 'Davanti alla maggior parte sei passato anche di recente.', fresh: 'Davanti a {n} di questi non passavi da un po’.', noFilm: 'Questo dispositivo non può creare video.',
    tooShort: 'Senza partenza e arrivo resta troppa poca strada per un video.', saved: 'Il video è salvato.', sampleShort: 'Viaggio di esempio',
  },
  nl: {
    page: 'De stad die ik verlichtte', view: 'Een 3D-stad waarin je auto zijn route opnieuw rijdt', sample: 'Dit is een voorbeeldrit, verzonnen op een echte kaart van Seoul.', noMap: 'De kaart kon niet worden geladen. Je ziet alleen de weg.',
    unit: '', lit: 'gebouwen verlicht door te rijden', play: 'Afspelen', pause: 'Pauzeren', seek: 'Plek in de rit', mute: 'Geluid uit', unmute: 'Geluid aan', map: 'Kaart',
    readyTitle: 'Alleen waar je rijdt\ngaat het licht aan', readyText: 'Je rit begint opnieuw. Sleep om rond te kijken.', start: 'Rijden',
    done: 'Gebouwen verlicht door deze rit.', again: 'Nog een keer', save: 'Opslaan als video', saving: 'De video wordt gemaakt, zonder de 350 m rond vertrek en bestemming.', stop: 'Annuleren',
    loadingTitle: 'De stad\nwordt gebouwd', loadingText: 'De gebouwen langs je route verrijzen een voor een.', failedTitle: 'De stad kon niet worden gebouwd', failedText: 'Controleer je internetverbinding en open hem opnieuw.',
    knownMost: 'Langs de meeste kwam je onlangs ook.', fresh: 'Langs {n} ervan kwam je de laatste tijd niet.', noFilm: 'Dit apparaat kan geen video’s maken.',
    tooShort: 'Zonder vertrek en bestemming blijft er te weinig weg over voor een video.', saved: 'De video is opgeslagen.', sampleShort: 'Voorbeeldrit',
  },
};

/** The language of the page for a wish like 'de-AT' or 'zh-TW', or English. */
export function languageOf(tag) {
  const [language, ...rest] = String(tag ?? '').toLowerCase().split('-');
  if (language === 'zh') return rest.includes('hant') || (!rest.includes('hans') && rest.some((r) => ['tw', 'hk', 'mo'].includes(r))) ? 'zh-Hant' : 'zh';
  return Object.hasOwn(WORDS, language) ? language : 'en';
}
