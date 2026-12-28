import type { AlertWords } from './index';

export const words: AlertWords = {
  '차에서 보낸 알림':
    'Avviso dall\'auto',
  '아직 쉬운 설명이 없는 알림입니다. 차 화면에 안내가 떠 있으면 그대로 따라 주세요. 반복되면 테슬라 서비스에 이 코드를 알려 주세요: {code}':
    'Per questo avviso non c\'è ancora una spiegazione semplice. Se lo schermo dell\'auto mostra istruzioni, seguile. Se si ripete, comunica questo codice all\'assistenza Tesla: {code}',
  '없음':
    'nessuno',
  '지금은 해제된 알림입니다.':
    'Questo avviso non è più attivo.',
  '차에 떠 있는 알림입니다.':
    'Questo avviso è visibile nell\'auto.',
  '주차 중에 배터리가 빨리 줄었습니다':
    'La batteria è calata in fretta da ferma',
  '주차 중 {hours}시간 동안 배터리가 {pct}% 줄었습니다(시간당 {rate}%).':
    'La batteria è calata del {pct}% in {hours} ore di sosta ({rate}% all\'ora).',
  '감시 모드가 평소보다 배터리를 많이 쓰고 있습니다. 필요 없으면 꺼 주세요.':
    'La modalità Sentinella consuma più del solito. Disattivala se non ti serve.',
  '감시 모드나 실내 과열 방지가 켜져 있는지 확인해 주세요. 차를 자주 확인하는 다른 앱도 배터리를 줄입니다.':
    'Controlla se è attiva la modalità Sentinella o la protezione dal surriscaldamento. Anche altre app che interrogano spesso l\'auto consumano batteria.',
  '충전기가 꽂혀 있지 않습니다':
    'L\'auto non è collegata al caricatore',
  '{place}에 주차 중이고 배터리가 {soc}%입니다. 충전기를 꽂아 주세요.':
    'Auto parcheggiata qui: {place}. Batteria al {soc}%. Collega il caricatore.',
  '충전 구역 제한 시간이 지났습니다':
    'Il tempo massimo nel posto di ricarica è scaduto',
  '{time}까지 차를 옮기세요':
    'Sposta l\'auto entro: {time}',
  '급속 충전 구역에는 1시간까지 세울 수 있습니다.':
    'In un posto di ricarica rapida puoi restare fino a 1 ora.',
  '완속 충전 구역에는 14시간까지 세울 수 있습니다.':
    'In un posto di ricarica lenta puoi restare fino a 14 ore.',
  '지금 옮기지 않으면 과태료 10만 원이 나올 수 있습니다.':
    'Se non la sposti ora, rischi una multa di 100.000 ₩.',
  '충전이 끝났어도 그대로 두면 과태료 10만 원이 나올 수 있습니다.':
    'Anche a ricarica finita, lasciarla lì può costarti una multa di 100.000 ₩.',
  '정비를 맡긴 차가 움직였습니다':
    'L\'auto lasciata in officina si è mossa',
  '최근 30분 사이에 300m 넘게 이동했습니다. 시험 운전인지 정비소에 확인해 주세요.':
    'Si è spostata di oltre 300 m negli ultimi 30 minuti. Chiedi all\'officina se era un giro di prova.',
  '운전석 문이 열린 채 기어가 들어갔습니다':
    'Marcia inserita con la portiera del conducente aperta',
  '문이 열린 채 기어가 들어갔습니다':
    'Marcia inserita con una portiera aperta',
  '트렁크가 열린 채 기어가 들어갔습니다':
    'Marcia inserita con il bagagliaio aperto',
  '앞 트렁크가 열려 있었습니다':
    'Il bagagliaio anteriore era aperto',
  '전조등을 켠 채 운전석 문을 열었습니다':
    'Portiera del conducente aperta con i fari accesi',
  '뒷좌석 안전벨트가 풀려 있습니다':
    'Una cintura posteriore è slacciata',
  '차가 구르지 않게 스스로 P로 바꿨습니다':
    'L\'auto è passata da sola in P per non muoversi',
  'P나 N에서 가속 페달을 밟았습니다':
    'Acceleratore premuto in P o N',
  '가속 페달을 밟은 채 기어를 바꾸려 했습니다':
    'Tentato cambio marcia con l\'acceleratore premuto',
  '브레이크를 밟아야 기어가 바뀝니다':
    'Per cambiare marcia bisogna premere il freno',
  '달리는 중이라 기어를 바꾸지 못했습니다':
    'Impossibile cambiare marcia in movimento',
  '기어를 바꾸는 중에 P 버튼이 눌렸습니다':
    'Pulsante P premuto durante il cambio marcia',
  'N으로 바꾸려면 조금 더 길게 눌러야 합니다':
    'Tieni premuto un po\' di più per passare in N',
  '브레이크와 가속 페달을 함께 밟았습니다':
    'Freno e acceleratore premuti insieme',
  '가속 페달을 잘못 밟은 것으로 보여 힘을 줄였습니다':
    'Potenza ridotta: acceleratore premuto forse per errore',
  '페달을 잘못 밟은 것으로 보여 차가 멈췄습니다':
    'Auto fermata: pedale premuto forse per errore',
  '충전 케이블이 꽂혀 있어 출발할 수 없습니다':
    'Impossibile partire con il cavo di ricarica collegato',
  '아직 출발할 준비가 되지 않았습니다':
    'Non ancora pronta a partire',
  '문이나 트렁크가 열려 있어 천천히만 움직입니다':
    'Portiera o bagagliaio aperto: l\'auto va solo piano',
  '오래 멈춰 있어 P로 바뀌었습니다':
    'Passata in P dopo una lunga sosta',
  '차가 멈춤 상태를 유지하고 있습니다':
    'L\'auto si mantiene ferma da sola',
  '멈춘 차를 자동으로 잡아 주지 못합니다':
    'L\'auto non riesce a mantenersi ferma da sola',
  '주차 브레이크에 문제가 있습니다':
    'Problema al freno di stazionamento',
  '자동 주차가 중간에 멈췄습니다':
    'Il parcheggio automatico si è interrotto',
  '차선을 벗어나려 해서 차가 경고했습니다':
    'L\'auto ti ha avvisato dell\'uscita dalla corsia',
  '부딪힐 위험이 있어 차가 스스로 브레이크를 밟았습니다':
    'L\'auto ha frenato da sola per rischio di urto',
  '충돌 뒤 두 번째 사고를 막으려고 차가 멈췄습니다':
    'L\'auto si è fermata dopo l\'urto per evitarne un altro',
  '충돌할 때 가속 페달이 깊게 밟혀 있었습니다':
    'Durante l\'urto l\'acceleratore era molto premuto',
  '자동 긴급 제동을 지금 쓸 수 없습니다':
    'Frenata automatica di emergenza non disponibile ora',
  '차선 이탈을 막아 주는 기능이 잠시 꺼졌습니다':
    'Prevenzione dell\'uscita di corsia disattivata per ora',
  '자율주행 보조 기능 일부를 잠시 쓸 수 없습니다':
    'Parte dell\'assistenza alla guida non disponibile per ora',
  '부품 문제로 자율주행 보조 기능을 쓸 수 없습니다':
    'Assistenza alla guida non disponibile per un componente guasto',
  '자율주행 보조를 켜지 못했습니다':
    'Impossibile attivare l\'assistenza alla guida',
  '길 안내에 맞춰 달리는 기능을 잠시 쓸 수 없습니다':
    'Navigazione con Autopilot non disponibile per ora',
  '핸들 자동 조작을 잠시 쓸 수 없습니다':
    'Sterzata automatica non disponibile per ora',
  '핸들 자동 조작이 설정에서 꺼져 있습니다':
    'La sterzata automatica è disattivata nelle impostazioni',
  '지금 설정으로는 자율주행 보조를 켤 수 없습니다':
    'Con le impostazioni attuali l\'assistenza non si attiva',
  '이번 주행에서는 자동 차선 변경을 쓸 수 없습니다':
    'Cambio corsia automatico non disponibile in questo viaggio',
  '너무 빨라서 핸들 자동 조작이 꺼졌습니다':
    'Sterzata automatica disattivata: velocità troppo alta',
  '가속 페달을 밟고 있어 차가 스스로 멈추지 않습니다':
    'L\'auto non frena da sola mentre premi l\'acceleratore',
  '자동 속도 조절이 멈춰서 기다리고 있습니다':
    'Il cruise control si è fermato e attende',
  '안전벨트가 풀려 차가 속도를 줄였습니다':
    'Cintura slacciata: l\'auto ha rallentato',
  '안전벨트를 매야 자동 속도 조절을 쓸 수 있습니다':
    'Allaccia la cintura per usare il cruise control',
  '자동 속도 조절(크루즈)을 쓸 수 없습니다':
    'Cruise control non disponibile',
  '앞에 물체가 있어 자동 속도 조절을 켜지 못했습니다':
    'Cruise control non attivato: c\'è qualcosa davanti',
  '앞쪽 센서가 가려져 자동 속도 조절이 제한됩니다':
    'Cruise control limitato: sensore anteriore coperto',
  '앞 카메라가 잘 보이지 않습니다':
    'La telecamera anteriore vede male',
  '카메라가 가려져 있습니다':
    'Una telecamera è coperta',
  '카메라 화면이 끊겼습니다':
    'Immagine della telecamera persa',
  '앞유리 안쪽이 더러워 앞 카메라가 흐립니다':
    'Parabrezza sporco all\'interno: telecamera anteriore sfocata',
  '카메라가 자리를 맞추는 중입니다':
    'Le telecamere si stanno calibrando',
  '앞 카메라 각도가 틀어져 있습니다':
    'La telecamera anteriore è fuori posizione',
  '자율주행 보조가 점검 상태에 있습니다':
    'Assistenza alla guida in modalità di manutenzione',
  '옆 사각지대 경고를 잠시 쓸 수 없습니다':
    'Avviso angolo cieco non disponibile per ora',
  '실내 카메라가 운전자를 잘 보지 못합니다':
    'La telecamera interna vede male il conducente',
  '앞 카메라의 열선이 고장 났습니다':
    'Il riscaldamento della telecamera anteriore è guasto',
  '후방 카메라가 가려져 있습니다':
    'La telecamera posteriore è coperta',
  '자율주행 보조를 쓰려면 안내 퀴즈를 풀어야 합니다':
    'Completa il quiz per usare l\'assistenza alla guida',
  '이 지역에서는 자율주행 보조를 쓸 수 없습니다':
    'L\'assistenza alla guida non si può usare in questa regione',
  '차가 켠 방향지시등을 직접 껐습니다':
    'Hai spento una freccia attivata dall\'auto',
  'GPS 안테나 연결이 끊겼습니다':
    'Antenna GPS scollegata',
  '오토파일럿 체험 기간이 끝났습니다':
    'La prova di Autopilot è terminata',
  '졸음운전 경고가 작동하지 않습니다':
    'L\'avviso di sonnolenza non funziona',
  '제한 속도 안내가 제대로 작동하지 않습니다':
    'Le informazioni sui limiti di velocità non funzionano bene',
  '화면에 주변 차와 차선이 보이지 않을 수 있습니다':
    'Auto e corsie potrebbero non apparire sullo schermo',
  '타이어 공기압이 낮습니다':
    'Pressione degli pneumatici bassa',
  '타이어 바람이 많이 빠졌습니다':
    'Uno pneumatico ha perso molta aria',
  '타이어 공기압이 너무 높습니다':
    'Pressione degli pneumatici troppo alta',
  '타이어 공기압을 재지 못하고 있습니다':
    'Impossibile misurare la pressione degli pneumatici',
  '뒤 타이어가 많이 닳았습니다':
    'Gli pneumatici posteriori sono molto consumati',
  '브레이크가 약해져 차가 돕고 있습니다':
    'Frenata più debole: l\'auto ti sta aiutando',
  '핸들이 무거워질 수 있습니다':
    'Lo sterzo può diventare pesante',
  '브레이크가 너무 뜨겁습니다':
    'I freni sono troppo caldi',
  '미끄럼을 막아 주는 기능을 쓸 수 없습니다':
    'Controllo della stabilità non disponibile',
  '바퀴 헛돎을 막는 기능이 약해졌습니다':
    'Controllo della trazione ridotto',
  '바퀴 헛돎을 막는 기능이 꺼져 있습니다':
    'Controllo della trazione disattivato',
  '발을 떼도 평소만큼 속도가 줄지 않습니다':
    'L\'auto rallenta meno del solito quando alzi il piede',
  '바퀴가 똑바로 맞춰져 있지 않습니다':
    'Le ruote non sono allineate',
  '앞 모터가 꺼졌지만 달릴 수 있습니다':
    'Motore anteriore spento, ma si può guidare',
  '뒤 모터가 꺼졌습니다':
    'Il motore posteriore è spento',
  '모터가 모두 꺼져 달릴 수 없습니다':
    'Tutti i motori sono spenti: impossibile guidare',
  '차가 곧 꺼집니다':
    'L\'auto si spegnerà tra poco',
  '차가 스스로를 보호하려고 힘을 줄였습니다':
    'L\'auto ha ridotto la potenza per proteggersi',
  '가속 페달 센서에 문제가 있습니다':
    'Problema al sensore dell\'acceleratore',
  '구동 장치에 문제가 발견됐습니다':
    'Problema rilevato nella trazione',
  '기어 오일을 갈 때가 됐습니다':
    'L\'olio della trasmissione è da cambiare',
  '주행거리 숫자가 틀릴 수 있습니다':
    'Il contachilometri potrebbe essere errato',
  '배터리가 거의 없습니다':
    'La batteria è quasi scarica',
  '힘이 줄었고, 세우면 다시 출발하지 못할 수 있습니다':
    'Potenza ridotta: se ti fermi, l\'auto potrebbe non ripartire',
  '차를 세우면 다시 출발하지 못할 수 있습니다':
    'Se ti fermi, l\'auto potrebbe non ripartire',
  '예전만큼 충전되지 않을 수 있습니다':
    'La batteria potrebbe non caricarsi più come prima',
  '배터리 성능이 떨어졌습니다':
    'Le prestazioni della batteria sono calate',
  '배터리를 점검받아야 합니다':
    'La batteria va controllata',
  '배터리를 끝까지 채울 수 없습니다':
    'La batteria non si può caricare del tutto',
  '차에 문제가 있어 충전할 수 없습니다':
    'Impossibile ricaricare per un guasto dell\'auto',
  '출발에 필요한 전기가 준비되지 않았습니다':
    'L\'energia per partire non è ancora pronta',
  '전기가 부족해 차가 갑자기 멈출 수 있습니다':
    'L\'auto può fermarsi all\'improvviso per mancanza di energia',
  '전기를 아끼려고 일부 기능이 꺼졌습니다':
    'Alcune funzioni sono spente per risparmiare energia',
  '전기가 부족해 일부 기능이 꺼졌습니다':
    'Alcune funzioni sono spente per mancanza di energia',
  '보조 배터리를 바꿀 때가 됐습니다':
    'La batteria a bassa tensione è da sostituire',
  '차가 다시 켜지지 않을 수 있습니다':
    'L\'auto potrebbe non riaccendersi',
  '전기 장치 문제로 운전할 수 없습니다':
    'Impossibile guidare per un guasto elettrico',
  '소프트웨어가 맞지 않아 운전과 충전을 할 수 없습니다':
    'Software non compatibile: impossibile guidare e ricaricare',
  '예비 전원을 쓸 수 없습니다':
    'Alimentazione di riserva non disponibile',
  '냉각수가 부족합니다':
    'Liquido di raffreddamento basso',
  '차가 충전기를 알아보지 못했습니다':
    'L\'auto non ha riconosciuto il caricatore',
  '차와 충전기의 연결이 끊겼습니다':
    'Collegamento tra auto e caricatore perso',
  '충전기가 아직 시작하지 않았습니다':
    'Il caricatore non è ancora partito',
  '충전기의 자동 결제 확인이 되지 않았습니다':
    'Pagamento automatico non confermato dal caricatore',
  '충전기에서 전기가 나오지 않습니다':
    'Il caricatore non eroga corrente',
  '충전 커넥터가 제대로 잠기지 않았습니다':
    'Il connettore di ricarica non è bloccato bene',
  '충전 중에 커넥터가 빠졌습니다':
    'Il connettore si è staccato durante la ricarica',
  '완속 충전이 멈춰 차가 곧 다시 시도합니다':
    'Ricarica AC interrotta: l\'auto riproverà tra poco',
  '커넥터가 덜 꽂혀 충전되지 않습니다':
    'Connettore non inserito a fondo: non si ricarica',
  '충전기가 고장을 알려 왔습니다':
    'Il caricatore ha segnalato un guasto',
  '충전 어댑터가 위험합니다':
    'L\'adattatore di ricarica è pericoloso',
  '충전구에 문제가 있어 완속 충전이 안 될 수 있습니다':
    'La ricarica AC può non funzionare per un problema alla presa',
  '충전 커넥터가 빠지지 않습니다':
    'Il connettore di ricarica non si stacca',
  '충전구가 얼어 커넥터가 빠지지 않을 수 있습니다':
    'Presa di ricarica ghiacciata: il connettore può bloccarsi',
  '충전구가 얼어 충전이 느립니다':
    'Presa di ricarica ghiacciata: ricarica lenta',
  '충전구 덮개가 제대로 움직이지 않을 수 있습니다':
    'Lo sportello di ricarica può non muoversi bene',
  '충전구 덮개를 눌러도 열리지 않을 수 있습니다':
    'Lo sportello di ricarica può non aprirsi premendolo',
  '이곳의 전기가 고르지 않아 충전이 어렵습니다':
    'Qui la corrente è instabile e ricaricare è difficile',
  '완속 충전이 제한되고 있습니다':
    'La ricarica AC è limitata',
  '충전 중에 전기가 끊겼습니다':
    'La corrente è mancata durante la ricarica',
  '전기가 약해 충전 속도를 줄였습니다':
    'Corrente debole: ricarica rallentata',
  '전기가 약해 충전이 멈췄습니다':
    'Corrente debole: ricarica interrotta',
  '충전기 전기가 일부만 들어와 충전이 느립니다':
    'Il caricatore riceve solo parte della corrente: ricarica lenta',
  '벽 쪽 배선이 뜨거워 충전 속도를 줄였습니다':
    'Cavi a muro caldi: ricarica rallentata',
  '벽 쪽 배선이 뜨거워 충전을 멈췄습니다':
    'Cavi a muro caldi: ricarica interrotta',
  '충전 커넥터가 뜨거워 충전을 멈췄습니다':
    'Connettore caldo: ricarica interrotta',
  '충전 커넥터가 뜨거워 충전 속도를 줄였습니다':
    'Connettore caldo: ricarica rallentata',
  '콘센트나 충전기 접지가 안 돼 충전하지 못합니다':
    'Presa o caricatore senza messa a terra: impossibile ricaricare',
  '누전 차단기가 작동해 충전이 멈췄습니다':
    'È scattato il salvavita: ricarica interrotta',
  '벽걸이 충전기에 문제가 있어 충전되지 않습니다':
    'Problema alla wallbox: non si ricarica',
  '전기가 너무 많이 흘러 충전이 멈췄습니다':
    'Troppa corrente: ricarica interrotta',
  '전압이 너무 높아 충전되지 않습니다':
    'Tensione troppo alta per ricaricare',
  '전압이 너무 낮아 충전되지 않습니다':
    'Tensione troppo bassa per ricaricare',
  '벽걸이 충전기 설치가 잘못돼 충전되지 않습니다':
    'Wallbox installata male: impossibile ricaricare',
  '벽걸이 충전기가 뜨거워 충전을 멈췄습니다':
    'Wallbox calda: ricarica interrotta',
  '휴대용 충전기가 뜨거워 충전을 멈췄습니다':
    'Caricatore portatile caldo: ricarica interrotta',
  '휴대용 충전기가 뜨거워 충전 속도를 줄였습니다':
    'Caricatore portatile caldo: ricarica rallentata',
  '휴대용 충전기의 어댑터 연결부가 뜨겁습니다':
    'L\'attacco dell\'adattatore del caricatore portatile è caldo',
  '휴대용 충전기 어댑터가 덜 끼워져 충전이 느립니다':
    'Adattatore del caricatore portatile allentato: ricarica lenta',
  '주행 중에 차 키를 찾지 못했습니다':
    'Chiave non trovata durante la guida',
  '차 키의 배터리가 얼마 남지 않았습니다':
    'La batteria della chiave si sta scaricando',
  '등록된 차 키 하나가 곧 만료됩니다':
    'Una chiave registrata sta per scadere',
  '폰 키 연결이 끊겼습니다':
    'La chiave del telefono si è scollegata',
  '블랙박스 저장 공간이 부족합니다':
    'Lo spazio della dashcam sta finendo',
  '블랙박스 USB를 읽지 못합니다':
    'Impossibile leggere la chiavetta USB della dashcam',
  '블랙박스 USB가 느려 영상이 빠질 수 있습니다':
    'La chiavetta USB della dashcam è lenta: possono mancare video',
  '꽂혀 있는 USB 기기에 문제가 있습니다':
    'Problema con un dispositivo USB collegato',
  '꽂은 USB 기기를 읽지 못합니다':
    'Impossibile leggere il dispositivo USB collegato',
  '차 화면 터치에 문제가 있습니다':
    'Problema al touchscreen dell\'auto',
  '차에 맞는 지도가 없습니다':
    'Nessuna mappa adatta a questa auto',
  '여기서는 차 호출 기능을 쓸 수 없습니다':
    'La funzione Richiama non si può usare qui',
  '차의 인터넷이 잠시 끊겼습니다':
    'L\'auto ha perso internet per un momento',
  '차의 긴급 전화를 쓸 수 없습니다':
    'La chiamata di emergenza dell\'auto non è disponibile',
  '설정을 바꾸려고 차 화면이 다시 켜집니다':
    'Lo schermo si riavvia per cambiare un\'impostazione',
  '바뀐 설정은 주차한 뒤에 적용됩니다':
    'La nuova impostazione vale dopo il parcheggio',
  '테슬라가 이 차의 점검을 권했습니다':
    'Tesla consiglia di far controllare questa auto',
  '테슬라 서비스가 차를 원격으로 살펴보고 있습니다':
    'L\'assistenza Tesla sta controllando l\'auto a distanza',
  '실내 감지 센서가 가려져 있습니다':
    'Il sensore dell\'abitacolo è coperto',
  '자율주행 보조 관련 알림':
    'Avviso assistenza alla guida',
  '주차 센서 관련 알림':
    'Avviso sensori di parcheggio',
  '배터리 관련 알림':
    'Avviso batteria',
  '충전 관련 알림':
    'Avviso ricarica',
  '충전기 관련 알림':
    'Avviso caricatore',
  '모터와 주행 관련 알림':
    'Avviso motore e trazione',
  '브레이크 관련 알림':
    'Avviso freni',
  '주차 브레이크 관련 알림':
    'Avviso freno di stazionamento',
  '핸들 관련 알림':
    'Avviso sterzo',
  '차 높이 조절 관련 알림':
    'Avviso altezza sospensioni',
  '에어백과 안전벨트 관련 알림':
    'Avviso airbag e cinture',
  '실내 감지 센서 관련 알림':
    'Avviso sensore dell\'abitacolo',
  '차 키와 타이어 센서 관련 알림':
    'Avviso chiave e sensori pneumatici',
  '뒷좌석 관련 알림':
    'Avviso sedili posteriori',
  '전기 장치 관련 알림':
    'Avviso impianto elettrico',
  '차 화면과 통신 관련 알림':
    'Avviso schermo e connessione',
  'P가 아닌 상태에서 운전석 문이 열려 있었습니다. 출발 전에 문을 닫아 주세요.':
    'La portiera del conducente era aperta e l\'auto non era in P. Chiudila prima di partire.',
  'P가 아닌 상태에서 조수석이나 뒷문이 열려 있었습니다. 출발 전에 문이 모두 닫혔는지 봐 주세요.':
    'La portiera del passeggero o una posteriore era aperta e l\'auto non era in P. Controlla tutte le portiere prima di partire.',
  'P가 아닌 상태에서 뒤 트렁크가 열려 있었습니다. 출발 전에 닫아 주세요.':
    'Il bagagliaio era aperto e l\'auto non era in P. Chiudilo prima di partire.',
  '달리는 중에 덮개가 들리면 앞이 가려집니다. 안전한 곳에 세우고 앞 트렁크를 끝까지 눌러 닫아 주세요.':
    'Se il cofano si alza in marcia copre la vista. Fermati in un luogo sicuro e premi a fondo il bagagliaio anteriore.',
  '내리기 전에 전조등이 꺼졌는지 봐 주세요.':
    'Controlla che i fari siano spenti prima di scendere.',
  '뒷좌석에 탄 사람이 안전벨트를 맸는지 봐 주세요.':
    'Controlla che i passeggeri dietro abbiano la cintura.',
  '운전자가 내린 것으로 보고 차가 멈췄습니다. 안전벨트를 매고 문을 닫으면 다시 출발할 수 있습니다.':
    'L\'auto si è fermata perché il conducente sembrava sceso. Allaccia la cintura e chiudi la portiera per ripartire.',
  '차는 움직이지 않습니다. 출발하려면 브레이크를 밟고 D나 R로 바꿔 주세요.':
    'L\'auto non si muove. Per partire premi il freno e passa in D o R.',
  '안전을 위해 기어가 바뀌지 않았습니다. 가속 페달에서 발을 떼고 다시 바꿔 주세요.':
    'Per sicurezza la marcia non è cambiata. Alza il piede dall\'acceleratore e riprova.',
  '브레이크를 밟은 채로 기어를 다시 바꿔 주세요.':
    'Tieni premuto il freno e cambia di nuovo marcia.',
  '차를 완전히 세운 뒤 D나 R로 바꿔 주세요.':
    'Ferma del tutto l\'auto, poi passa in D o R.',
  '화면에서 지금 기어를 확인해 주세요.':
    'Controlla sullo schermo la marcia attuale.',
  '브레이크를 밟고 N을 잠시 누르고 있어 주세요.':
    'Premi il freno e tieni premuto N per un momento.',
  '안전을 위해 차가 힘을 줄였습니다. 페달 하나만 밟아 주세요.':
    'L\'auto ha ridotto la potenza per sicurezza. Premi un solo pedale.',
  '브레이크 대신 가속 페달을 밟지 않았는지 확인해 주세요.':
    'Controlla di non aver premuto l\'acceleratore invece del freno.',
  '브레이크 대신 가속 페달을 밟지 않았는지, 주변이 안전한지 확인해 주세요.':
    'Controlla di non aver premuto l\'acceleratore invece del freno e che intorno sia tutto sicuro.',
  '충전 케이블을 뽑고 충전구를 닫은 뒤 출발해 주세요.':
    'Stacca il cavo e chiudi la presa di ricarica prima di partire.',
  '브레이크를 밟고 기어를 다시 바꿔 주세요.':
    'Premi il freno e cambia di nuovo marcia.',
  '문과 트렁크를 모두 닫아 주세요.':
    'Chiudi tutte le portiere e il bagagliaio.',
  '다시 출발하려면 브레이크를 밟고 D로 바꿔 주세요.':
    'Per ripartire premi il freno e passa in D.',
  '출발하려면 가속 페달을 살짝 밟아 주세요.':
    'Per partire premi leggermente l\'acceleratore.',
  '신호 대기나 경사로에서는 브레이크를 계속 밟고 있어 주세요. 반복되면 테슬라 앱에서 서비스를 예약해 주세요.':
    'Tieni premuto il freno ai semafori e in pendenza. Se si ripete, prenota l\'assistenza nell\'app Tesla.',
  '평평한 곳에 세우고 차가 구르지 않는지 확인해 주세요. 반복되면 테슬라 앱에서 서비스를 예약해 주세요.':
    'Parcheggia in piano e controlla che l\'auto non si muova. Se si ripete, prenota l\'assistenza nell\'app Tesla.',
  '직접 핸들을 잡고 주차를 마쳐 주세요.':
    'Prendi il volante e finisci tu di parcheggiare.',
  '핸들을 두 손으로 잡고 차선 안으로 달려 주세요. 졸리면 쉬었다 가세요.':
    'Tieni il volante con due mani e resta in corsia. Se hai sonno, fai una pausa.',
  '앞차와 거리를 넉넉히 두고, 차와 주변에 이상이 없는지 살펴봐 주세요.':
    'Tieni una buona distanza e controlla che auto e dintorni siano a posto.',
  '다친 사람이 있으면 119에 먼저 연락해 주세요. 움직일 수 있으면 안전한 곳으로 피해 주세요.':
    'Se ci sono feriti, chiama prima il 119. Se puoi muoverti, vai in un luogo sicuro.',
  '다친 사람이 없는지 먼저 살피고, 차를 점검받아 주세요.':
    'Controlla prima che nessuno sia ferito, poi fai controllare l\'auto.',
  '위험할 때 차가 대신 멈춰 주지 않으니 앞차와 거리를 더 두세요. 다음 주행에도 그대로면 서비스를 예약해 주세요.':
    'In caso di pericolo l\'auto non frenerà al posto tuo, tieni più distanza. Se succede ancora al prossimo viaggio, prenota l\'assistenza.',
  '차선을 직접 잘 지켜 주세요. 보통 다음 주행 때 다시 켜집니다.':
    'Resta tu in corsia. Di solito torna al prossimo viaggio.',
  '직접 운전해 주세요. 보통 다음 주행 때 돌아옵니다. 며칠째 그대로면 서비스를 예약해 주세요.':
    'Guida tu. Di solito torna al prossimo viaggio. Se dura giorni, prenota l\'assistenza.',
  '운전은 할 수 있습니다. 고치기 전에는 기능이 돌아오지 않으니 서비스를 예약해 주세요.':
    'Puoi guidare. La funzione torna solo dopo la riparazione, prenota l\'assistenza.',
  '지금은 쓸 수 없는 상태입니다. 직접 운전해 주세요.':
    'Al momento non si può usare. Guida tu.',
  '차선 변경과 나들목은 직접 운전해 주세요.':
    'Gestisci tu cambi di corsia e svincoli.',
  '직접 핸들을 잡고 운전해 주세요. 계속되면 카메라가 가려졌는지 봐 주세요.':
    'Tieni il volante e guida tu. Se continua, controlla se una telecamera è coperta.',
  '쓰려면 차를 세우고 차 화면의 오토파일럿 설정에서 켜 주세요.':
    'Per usarla ferma l\'auto e attivala nelle impostazioni Autopilot dello schermo.',
  '차를 세우고 차 화면의 오토파일럿 설정을 확인해 주세요.':
    'Ferma l\'auto e controlla le impostazioni Autopilot sullo schermo.',
  '핸들을 잡으라는 안내를 여러 번 놓쳤습니다. 직접 운전해 주세요.':
    'Non hai risposto a più avvisi di tenere il volante. Guida tu.',
  '핸들을 직접 잡고 속도를 줄여 주세요.':
    'Tieni il volante e rallenta.',
  '핸들을 직접 잡고 속도를 줄여 주세요. 차를 세워 P로 바꾼 뒤에 다시 쓸 수 있습니다.':
    'Tieni il volante e rallenta. Potrai riusarla dopo esserti fermato in P.',
  '자동 속도 조절(크루즈) 중에 페달을 밟으면 브레이크는 직접 밟아야 합니다. 맡기려면 발을 떼 주세요.':
    'Se premi il pedale con il cruise control, devi frenare tu. Alza il piede per lasciare fare all\'auto.',
  '다시 출발하려면 가속 페달을 살짝 밟아 주세요.':
    'Per ripartire premi leggermente l\'acceleratore.',
  '안전벨트를 다시 매 주세요.':
    'Riallaccia la cintura.',
  '운전석 안전벨트를 맨 뒤 다시 켜 주세요.':
    'Allaccia la cintura del conducente e riattiva.',
  '직접 페달을 밟아 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Usa tu i pedali. Se continua, prenota l\'assistenza.',
  '앞을 확인하고 직접 운전해 주세요.':
    'Guarda avanti e guida tu.',
  '직접 운전하고, 차를 세운 뒤 앞 범퍼의 눈이나 흙을 닦아 주세요.':
    'Guida tu e, da fermo, pulisci neve o sporco dal paraurti anteriore.',
  '직접 운전해 주세요. 차를 세운 뒤 앞유리 위쪽을 닦고 김이나 성에를 없애 주세요.':
    'Guida tu. Da fermo pulisci la parte alta del parabrezza e togli condensa o brina.',
  '비, 햇빛, 먼지 때문일 수 있고 대개 저절로 풀립니다. 계속되면 차를 세우고 카메라를 닦아 주세요.':
    'Può dipendere da pioggia, sole o polvere e di solito passa da solo. Se continua, fermati e pulisci la telecamera.',
  '차선 보조 기능이 멈출 수 있으니 직접 운전해 주세요. 반복되면 서비스를 예약해 주세요.':
    'L\'assistenza di corsia può fermarsi, guida tu. Se si ripete, prenota l\'assistenza.',
  '카메라 앞 유리 안쪽은 직접 닦기 어렵습니다. 서비스에 청소를 예약해 주세요.':
    'L\'interno del vetro davanti alla telecamera è difficile da raggiungere. Prenota la pulizia in assistenza.',
  '평소처럼 직접 운전하면 저절로 끝납니다. 160km 넘게 달려도 그대로면 서비스를 예약해 주세요.':
    'Guida normalmente e finirà da solo. Se dopo 160 km non cambia, prenota l\'assistenza.',
  '자동 속도 조절이 제한될 수 있습니다. 직접 운전하고 서비스를 예약해 주세요.':
    'Il cruise control può essere limitato. Guida tu e prenota l\'assistenza.',
  '끝날 때까지 직접 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Guida tu finché non termina. Se continua, prenota l\'assistenza.',
  '차선을 바꿀 때 고개를 돌려 옆을 직접 확인해 주세요.':
    'Quando cambi corsia gira la testa e controlla tu di lato.',
  '룸미러 위 카메라를 가린 물건이 없는지, 렌즈가 깨끗한지 봐 주세요.':
    'Controlla che nulla copra la telecamera sopra lo specchietto e che la lente sia pulita.',
  '춥거나 습한 날 카메라에 김이 서릴 수 있습니다. 서비스를 예약해 주세요.':
    'Con freddo o umidità la telecamera può appannarsi. Prenota l\'assistenza.',
  '차를 세우고 번호판 위쪽 카메라를 부드러운 천으로 닦아 주세요.':
    'Ferma l\'auto e pulisci la telecamera sopra la targa con un panno morbido.',
  '차를 세우고 차 화면에서 퀴즈를 마쳐 주세요.':
    'Ferma l\'auto e completa il quiz sullo schermo.',
  '직접 운전해 주세요.':
    'Guida tu.',
  '따로 할 일은 없습니다.':
    'Non devi fare nulla.',
  '지도에서 차 위치가 틀릴 수 있습니다. 서비스를 예약해 주세요.':
    'La posizione sulla mappa può essere errata. Prenota l\'assistenza.',
  '계속 쓰려면 테슬라 앱에서 구매해 주세요.':
    'Per continuare a usarlo, acquistalo nell\'app Tesla.',
  '졸리면 꼭 쉬었다 가세요. 계속되면 서비스를 예약해 주세요.':
    'Se hai sonno fai assolutamente una pausa. Se continua, prenota l\'assistenza.',
  '도로 표지판을 직접 확인해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Controlla tu i segnali stradali. Se continua, prenota l\'assistenza.',
  '화면 대신 주변을 직접 확인하며 운전해 주세요.':
    'Guarda direttamente intorno a te invece dello schermo.',
  '운전석 문 안쪽에 적힌 압력까지 공기를 넣어 주세요. 금방 또 낮아지면 바람이 새는지 점검받아 주세요.':
    'Gonfia alla pressione indicata nella portiera del conducente. Se cala di nuovo presto, fai cercare una perdita.',
  '펑크일 수 있습니다. 급하게 꺾거나 멈추지 말고 안전한 곳에 세운 뒤 타이어를 확인해 주세요.':
    'Può essere una foratura. Evita sterzate e frenate brusche, fermati in un luogo sicuro e controlla gli pneumatici.',
  '타이어가 식은 뒤 운전석 문 안쪽에 적힌 압력까지 공기를 빼 주세요.':
    'A pneumatici freddi sgonfia fino alla pressione indicata nella portiera del conducente.',
  '바람이 빠져도 차가 알려 주지 못합니다. 타이어를 눈으로 살피고 서비스를 예약해 주세요.':
    'L\'auto non può avvisarti se perdono aria. Guarda gli pneumatici e prenota l\'assistenza.',
  '빗길에 미끄러지기 쉽습니다. 앞뒤 타이어를 바꿔 끼우거나 새 타이어로 갈아 주세요.':
    'Sul bagnato è facile slittare. Inverti gli pneumatici o montane di nuovi.',
  '멈출 때 브레이크를 세게, 떼지 말고 계속 밟아 주세요. 계속되면 바로 점검받아 주세요.':
    'Per fermarti premi forte il freno senza lasciarlo. Se continua, fallo controllare subito.',
  '두 손으로 힘주어 핸들을 돌려 안전한 곳에 세우고, 테슬라 서비스에 연락해 주세요.':
    'Gira con forza il volante con due mani verso un luogo sicuro, fermati e contatta l\'assistenza Tesla.',
  '속도를 줄이고 브레이크를 덜 쓰면서 식혀 주세요.':
    'Rallenta e frena meno per farli raffreddare.',
  '급하게 돌거나 멈추지 말고 천천히 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Guida piano, senza sterzate o frenate brusche. Se continua, prenota l\'assistenza.',
  '젖은 길에서 급가속을 피해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Evita forti accelerazioni sul bagnato. Se continua, prenota l\'assistenza.',
  '눈길이나 진흙에서 빠져나온 뒤에는 차 화면에서 다시 켜 주세요.':
    'Uscito da neve o fango, riattivalo dallo schermo.',
  '배터리가 가득 찼거나 차가울 때 흔한 일입니다. 브레이크를 더 써 주세요.':
    'È comune con la batteria piena o fredda. Usa di più il freno.',
  '핸들을 바로 해도 차가 한쪽으로 쏠릴 수 있습니다. 바퀴 정렬을 점검받아 주세요.':
    'L\'auto può tirare da un lato anche a volante dritto. Fai controllare la convergenza.',
  '힘이 약할 수 있으니 여유 있게 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'La potenza può essere scarsa, guida con margine. Se continua, prenota l\'assistenza.',
  '힘이 약할 수 있으니 여유 있게 운전하고 서비스를 예약해 주세요.':
    'La potenza può essere scarsa, guida con margine e prenota l\'assistenza.',
  '안전한 곳에 세우고 비상등을 켠 뒤 테슬라 긴급출동을 불러 주세요.':
    'Fermati in un luogo sicuro, accendi le quattro frecce e chiama il soccorso stradale Tesla.',
  '바로 안전한 곳에 세우고 비상등을 켠 뒤 테슬라 긴급출동을 불러 주세요.':
    'Fermati subito in un luogo sicuro, accendi le quattro frecce e chiama il soccorso stradale Tesla.',
  '속도가 잘 나지 않을 수 있으니 여유 있게 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'L\'auto può accelerare poco, guida con margine. Se continua, prenota l\'assistenza.',
  '가속이 평소와 다르면 안전한 곳에 세우고 서비스를 예약해 주세요.':
    'Se l\'accelerazione è diversa dal solito, fermati in un luogo sicuro e prenota l\'assistenza.',
  '지금 괜찮아 보여도 다시 생길 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'Ora sembra a posto, ma può ricapitare. Prenota l\'assistenza appena puoi.',
  '테슬라 앱에서 서비스를 예약해 주세요.':
    'Prenota l\'assistenza nell\'app Tesla.',
  '계속되면 서비스를 예약해 주세요.':
    'Se continua, prenota l\'assistenza.',
  '가까운 충전소에서 바로 충전해 주세요.':
    'Ricarica subito a una colonnina vicina.',
  '목적지까지 간 뒤에는 더 운전하지 말고 바로 서비스를 예약해 주세요.':
    'Arrivato a destinazione non guidare oltre e prenota subito l\'assistenza.',
  '안전하고 머물기 편한 곳에 세워 주세요. 알림이 계속되면 서비스를 예약해 주세요.':
    'Fermati in un luogo sicuro e comodo per aspettare. Se l\'avviso continua, prenota l\'assistenza.',
  '충전하지 말고 서비스를 예약해 주세요. 타는 냄새나 이상한 소리가 나면 차에서 떨어져 긴급출동을 불러 주세요.':
    'Non ricaricare e prenota l\'assistenza. Se senti odore di bruciato o rumori strani, allontanati e chiama il soccorso.',
  '갈 수 있는 거리가 줄 수 있습니다. 서비스를 예약해 주세요.':
    'L\'autonomia può essere minore. Prenota l\'assistenza.',
  '운전은 할 수 있습니다. 배터리를 30% 이상으로 유지하고 곧 서비스를 예약해 주세요.':
    'Puoi guidare. Tieni la batteria sopra il 30% e prenota presto l\'assistenza.',
  '운전은 할 수 있지만 가속과 충전이 느려집니다. 30% 이상으로 유지하고 빨리 서비스를 예약해 주세요.':
    'Puoi guidare, ma accelerazione e ricarica sono più lente. Resta sopra il 30% e prenota in fretta l\'assistenza.',
  '운전은 할 수 있습니다. 50% 아래로 내려갔을 때 충전하고 서비스를 예약해 주세요.':
    'Puoi guidare. Ricarica sotto il 50% e prenota l\'assistenza.',
  '충전을 다시 시도하지 말고 서비스를 예약해 주세요. 타는 냄새가 나면 차에서 떨어져 긴급출동을 불러 주세요.':
    'Non riprovare a ricaricare e prenota l\'assistenza. Se senti odore di bruciato, allontanati e chiama il soccorso.',
  '잠시 뒤 브레이크를 밟고 다시 시도해 주세요. 그래도 안 되면 테슬라 서비스에 연락해 주세요.':
    'Aspetta un po\', premi il freno e riprova. Se non funziona, contatta l\'assistenza Tesla.',
  '히터나 열선처럼 꼭 필요하지 않은 것은 끄고, 안전한 곳에 세운 뒤 바로 서비스를 예약해 주세요.':
    'Spegni ciò che non serve, come il riscaldamento, fermati in un luogo sicuro e prenota subito l\'assistenza.',
  '히터나 화면 일부가 꺼질 수 있습니다. 차 화면에 다른 경고가 함께 떴는지 봐 주세요.':
    'Riscaldamento o parte dello schermo possono spegnersi. Controlla se ci sono altri avvisi.',
  '히터나 열선처럼 꼭 필요하지 않은 것은 끄고 바로 서비스를 예약해 주세요.':
    'Spegni ciò che non serve, come il riscaldamento, e prenota subito l\'assistenza.',
  '그대로 두면 차가 켜지지 않을 수 있습니다. 테슬라 앱에서 교체를 예약해 주세요.':
    'Se la lasci così, l\'auto potrebbe non accendersi. Prenota la sostituzione nell\'app Tesla.',
  '전기 장치에 문제가 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'C\'è un problema elettrico. Prenota l\'assistenza appena puoi.',
  '세워 둔 동안 배터리가 더 빨리 줄 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'Da ferma la batteria può calare più in fretta. Prenota l\'assistenza appena puoi.',
  '히터와 에어컨이 약해질 수 있습니다. 직접 채우지 말고 서비스를 예약해 주세요.':
    'Riscaldamento e aria fredda possono indebolirsi. Non rabboccare da solo e prenota l\'assistenza.',
  '커넥터를 뺐다가 끝까지 다시 꽂아 주세요. 안 되면 다른 충전기를 써 주세요.':
    'Stacca il connettore e reinseriscilo a fondo. Se non va, usa un altro caricatore.',
  '충전기가 켜져 있는지 보고 커넥터를 다시 꽂아 주세요. 안 되면 다른 충전기를 써 주세요.':
    'Controlla che il caricatore sia acceso e ricollega. Se non va, usane un altro.',
  '카드를 대거나 충전 앱에서 시작을 눌러야 할 수 있습니다. 충전기 화면의 안내를 따라 주세요.':
    'Forse devi avvicinare una tessera o avviare dall\'app di ricarica. Segui lo schermo del caricatore.',
  '카드나 충전 앱으로 충전을 시작해 주세요.':
    'Avvia la ricarica con una tessera o con l\'app.',
  '충전기 전원을 확인하거나 다른 충전기를 써 주세요.':
    'Controlla che il caricatore abbia corrente o usane un altro.',
  '커넥터를 끝까지 밀어 넣어 주세요. 충전구에 이물질이 없는지도 봐 주세요.':
    'Inserisci il connettore a fondo. Controlla anche che la presa sia pulita.',
  '다시 충전하려면 커넥터를 꽂아 주세요. 뺄 때는 충전을 먼저 멈춰 주세요.':
    'Per ricaricare di nuovo collega il connettore. Prima di staccarlo ferma la ricarica.',
  '기다리면 됩니다. 급하면 커넥터를 뺐다가 다시 꽂아 주세요.':
    'Basta aspettare. Se hai fretta, stacca e ricollega.',
  '충전기 화면을 확인하고 다른 충전기를 써 주세요.':
    'Guarda lo schermo del caricatore e usane un altro.',
  '충전을 완전히 멈춘 뒤에 어댑터를 빼 주세요. 이 어댑터는 다시 쓰지 마세요.':
    'Ferma del tutto la ricarica prima di togliere l\'adattatore. Non usarlo più.',
  '슈퍼차저는 쓸 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'Puoi usare i Supercharger. Prenota l\'assistenza appena puoi.',
  '차 화면에서 잠금을 다시 풀어 주세요. 그래도 안 빠지면 트렁크 안쪽의 충전구 수동 해제 끈을 당겨 주세요.':
    'Sbloccalo di nuovo dallo schermo. Se non esce, tira lo sblocco manuale della presa dentro il bagagliaio.',
  '테슬라 앱에서 성에 제거를 켜고 잠시 뒤 다시 빼 주세요.':
    'Attiva lo sbrinamento nell\'app Tesla, aspetta un po\' e riprova.',
  '테슬라 앱에서 성에 제거를 켜고 커넥터를 다시 꽂아 주세요.':
    'Attiva lo sbrinamento nell\'app Tesla e ricollega.',
  '덮개를 닫았다가 다시 열어 주세요. 반복되면 서비스를 예약해 주세요.':
    'Chiudi lo sportello e riaprilo. Se si ripete, prenota l\'assistenza.',
  '차 화면이나 테슬라 앱에서 열어 주세요.':
    'Aprilo dallo schermo o dall\'app Tesla.',
  '다른 콘센트나 다른 충전소를 써 주세요.':
    'Usa un\'altra presa o un\'altra stazione.',
  '커넥터를 뺐다가 다른 곳에서 충전해 주세요. 여러 곳에서 그러면 서비스를 예약해 주세요.':
    'Stacca e ricarica altrove. Se succede in più luoghi, prenota l\'assistenza.',
  '충전기와 차단기가 내려가지 않았는지 확인해 주세요.':
    'Controlla che caricatore e interruttore non siano scattati.',
  '연장선을 쓰고 있다면 빼 주세요. 계속되면 전기 기술자에게 배선 점검을 맡겨 주세요.':
    'Se usi una prolunga, toglila. Se continua, fai controllare i cavi da un elettricista.',
  '급하면 다른 충전기를 써 주세요.':
    'Se hai fretta, usa un altro caricatore.',
  '콘센트나 충전기 배선이 헐거울 수 있습니다. 전기 기술자에게 점검을 맡겨 주세요.':
    'I cavi della presa o del caricatore possono essere allentati. Falli controllare da un elettricista.',
  '이 콘센트나 충전기를 쓰지 말고 전기 기술자에게 점검을 맡겨 주세요.':
    'Non usare questa presa o caricatore e falla controllare da un elettricista.',
  '식은 뒤 커넥터와 충전구에 이물질이나 물기가 없는지 보고 다시 꽂아 주세요.':
    'Quando si è raffreddato, controlla che connettore e presa siano puliti e asciutti e ricollega.',
  '커넥터와 충전구에 이물질이나 물기가 없는지 봐 주세요.':
    'Controlla che connettore e presa siano puliti e asciutti.',
  '감전을 막으려고 멈춘 것입니다. 다른 곳에서 충전하고 전기 기술자에게 접지 점검을 맡겨 주세요.':
    'Si è fermata per evitare una scossa. Ricarica altrove e fai controllare la messa a terra da un elettricista.',
  '커넥터가 젖거나 상하지 않았는지 보고 다시 꽂아 주세요. 반복되면 쓰지 말고 점검받아 주세요.':
    'Controlla che il connettore non sia bagnato o rovinato e ricollega. Se si ripete, non usarlo e fallo controllare.',
  '커넥터를 빼고 충전기 차단기를 껐다가 켜 주세요. 그래도 안 되면 충전기 점검을 맡겨 주세요.':
    'Stacca il connettore, spegni e riaccendi l\'interruttore del caricatore. Se non va, fallo controllare.',
  '차 화면에서 충전 전류를 낮추고 다시 꽂아 주세요.':
    'Riduci la corrente di ricarica sullo schermo e ricollega.',
  '다른 곳에서 충전하고 전기 기술자에게 점검을 맡겨 주세요.':
    'Ricarica altrove e fai controllare da un elettricista.',
  '충전기를 설치한 곳이나 관리실에 점검을 맡겨 주세요.':
    'Chiedi all\'installatore o all\'amministrazione di controllare il caricatore.',
  '충전기가 식은 뒤 다시 시도해 주세요. 반복되면 충전기 점검을 맡겨 주세요.':
    'Riprova quando il caricatore si è raffreddato. Se si ripete, fallo controllare.',
  '그늘에서 식힌 뒤 다시 꽂아 주세요. 반복되면 서비스를 예약해 주세요.':
    'Lascialo raffreddare all\'ombra e ricollega. Se si ripete, prenota l\'assistenza.',
  '충전기를 덮은 물건을 치우고 햇볕을 피해 주세요.':
    'Togli ciò che copre il caricatore ed evita il sole diretto.',
  '식힌 뒤 어댑터를 끝까지 다시 끼워 주세요. 반복되면 서비스를 예약해 주세요.':
    'Lascia raffreddare, poi inserisci a fondo l\'adattatore. Se si ripete, prenota l\'assistenza.',
  '어댑터를 뺐다가 끝까지 다시 끼워 주세요.':
    'Togli l\'adattatore e reinseriscilo a fondo.',
  '시동을 끄면 다시 출발하지 못할 수 있습니다. 폰이나 카드 키가 차 안에 있는지 확인해 주세요.':
    'Se spegni l\'auto, potrebbe non ripartire. Controlla che telefono o tessera chiave siano a bordo.',
  '키 배터리를 바꾸거나 충전해 주세요. 카드 키도 챙겨 두세요.':
    'Cambia o ricarica la batteria della chiave. Porta con te anche la tessera chiave.',
  '10분 뒤 지워집니다. 계속 쓰려면 키를 다시 등록해 주세요.':
    'Verrà cancellata tra 10 minuti. Per continuare a usarla, registrala di nuovo.',
  '폰의 블루투스가 켜져 있는지 보고, 안 되면 카드 키를 써 주세요.':
    'Controlla che il Bluetooth del telefono sia attivo. Se non va, usa la tessera chiave.',
  '새 영상이 저장되지 않을 수 있습니다. 차 화면에서 오래된 영상을 지우거나 더 큰 USB로 바꿔 주세요.':
    'I nuovi video potrebbero non essere salvati. Cancella i vecchi dallo schermo o usa una chiavetta più grande.',
  '영상이 저장되지 않습니다. USB를 다시 꽂고, 그래도 안 되면 차 화면에서 포맷하거나 새것으로 바꿔 주세요. 포맷하면 영상이 지워집니다.':
    'I video non vengono salvati. Reinserisci la chiavetta; se non va, formattala dallo schermo o cambiala. La formattazione cancella i video.',
  '더 빠른 USB로 바꾸고 글로브박스 안의 단자에 꽂아 주세요.':
    'Usa una chiavetta più veloce nella porta del vano portaoggetti.',
  '차 화면이 꺼졌다 켜질 수 있습니다. USB 기기를 빼 주세요.':
    'Lo schermo può spegnersi e riaccendersi. Togli il dispositivo USB.',
  '뺐다가 다시 꽂아 주세요. 안 되면 다른 USB를 써 주세요.':
    'Staccalo e ricollegalo. Se non va, usa un altro dispositivo USB.',
  '차를 세우고 핸들의 양쪽 휠을 함께 길게 눌러 화면을 다시 켜 주세요.':
    'Ferma l\'auto e tieni premute le due rotelle del volante per riavviare lo schermo.',
  '와이파이에 연결해 지도를 새로 받아 주세요.':
    'Collegati al Wi-Fi e scarica di nuovo la mappa.',
  '사유지에서만 쓸 수 있는 기능입니다.':
    'Questa funzione vale solo su proprietà privata.',
  '통신이 되는 지역으로 돌아오면 다시 연결됩니다.':
    'Si ricollega quando torna il segnale.',
  '사고가 나면 폰으로 직접 119에 전화해 주세요. 계속되면 서비스를 예약해 주세요.':
    'In caso di incidente chiama il 119 dal telefono. Se continua, prenota l\'assistenza.',
  '잠시 기다려 주세요.':
    'Attendi un momento.',
  '따로 할 일은 없습니다. 하루가 지나도 그대로면 테슬라에 문의해 주세요.':
    'Non devi fare nulla. Se dopo un giorno c\'è ancora, contatta Tesla.',
  '실내등 근처에 붙이거나 걸어 둔 물건을 치워 주세요.':
    'Togli ciò che è attaccato o appeso vicino alla luce interna.',
  '같은 이상이 {days}일 나타났습니다':
    'Lo stesso problema è comparso in {days} giorni',
  '{fault}. 날짜와 횟수를 보증 지킴이에 모아 두었습니다. 그대로 서비스에 보낼 수 있습니다.':
    '{fault}. Date e numero di volte sono raccolti in Controllo garanzia, pronti da inviare all’assistenza.',
  '새 차 교환·환불 기간이 곧 끝납니다':
    'Il periodo di cambio o rimborso dell’auto nuova sta per finire',
  '기본 보증이 곧 끝납니다':
    'La garanzia di base sta per finire',
  '배터리와 모터 보증이 곧 끝납니다':
    'La garanzia di batteria e motori sta per finire',
  '지금처럼 타면 {date}에 끝납니다. 불편한 곳이 있으면 그 전에 서비스에 접수해 주세요.':
    'Al ritmo attuale finisce il {date}. Se qualcosa non va, segnalalo all’assistenza prima.',
  '수리 기간이 모두 합쳐 30일을 넘었습니다':
    'Le riparazioni sono durate più di 30 giorni in totale',
  '{fault}: 교환이나 환불을 신청할 수 있는 조건일 수 있습니다. 보증 지킴이에서 확인해 주세요.':
    '{fault}: forse hai i requisiti per chiedere un cambio o un rimborso. Controlla in Controllo garanzia.',
  '티맵을 켜고 출발하세요':
    'Apri TMAP prima di partire',
  '네이버지도를 켜고 출발하세요':
    'Apri Naver Map prima di partire',
  '누르면 {place}까지 길 안내가 열립니다. 보험 할인에 필요한 500km 중 약 {km}km를 달렸습니다.':
    'Tocca per aprire il percorso verso: {place}. Hai percorso circa {km} dei 500 km richiesti per lo sconto assicurativo.',
  '차에 찍은 목적지':
    'destinazione impostata in auto',
  '보험 할인에 필요한 거리를 채운 것 같습니다':
    'Sembra che tu abbia raggiunto la distanza per lo sconto assicurativo',
  '내비 앱에서 운전점수와 거리를 확인하고 보험료 지킴이에 적어 주세요.':
    'Controlla punteggio di guida e distanza nell\'app di navigazione e scrivili in Guardiano assicurazione.',
  '자동차보험 만기가 {days}일 남았습니다':
    'La tua assicurazione auto scade tra {days} giorni',
  '점수와 거리를 채웠습니다. 갱신 견적을 받을 때 안전운전 할인을 꼭 넣으세요.':
    'Punteggio e distanza ci sono. Ricorda di aggiungere lo sconto guida sicura al preventivo di rinnovo.',
  '안전운전 할인에 필요한 거리가 약 {km}km 남았습니다. 갱신 전까지 내비 앱을 켜고 달려 주세요.':
    'Mancano circa {km} km per lo sconto guida sicura. Tieni aperta l\'app di navigazione fino al rinnovo.',
  '내비 앱에서 운전점수와 거리를 확인하고, 갱신 견적에 안전운전 할인을 넣으세요.':
    'Controlla punteggio di guida e distanza nell\'app di navigazione e aggiungi lo sconto guida sicura al preventivo di rinnovo.',
};
