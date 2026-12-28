import type { AlertWords } from './index';

export const words: AlertWords = {
  '차에서 보낸 알림':
    'Meldung vom Auto',
  '아직 쉬운 설명이 없는 알림입니다. 차 화면에 안내가 떠 있으면 그대로 따라 주세요. 반복되면 테슬라 서비스에 이 코드를 알려 주세요: {code}':
    'Für diese Meldung gibt es noch keine einfache Erklärung. Zeigt der Bildschirm im Auto Hinweise an, folge ihnen. Tritt sie wiederholt auf, nenne dem Tesla-Service diesen Code: {code}',
  '없음':
    'keiner',
  '지금은 해제된 알림입니다.':
    'Diese Meldung ist nicht mehr aktiv.',
  '차에 떠 있는 알림입니다.':
    'Diese Meldung wird im Auto angezeigt.',
  '주차 중에 배터리가 빨리 줄었습니다':
    'Die Batterie hat sich beim Parken schnell entladen',
  '주차 중 {hours}시간 동안 배터리가 {pct}% 줄었습니다(시간당 {rate}%).':
    'Beim Parken ist die Batterie in {hours} Stunden um {pct} % gesunken ({rate} % pro Stunde).',
  '감시 모드가 평소보다 배터리를 많이 쓰고 있습니다. 필요 없으면 꺼 주세요.':
    'Der Wächter-Modus verbraucht mehr Strom als üblich. Schalte ihn aus, wenn du ihn nicht brauchst.',
  '감시 모드나 실내 과열 방지가 켜져 있는지 확인해 주세요. 차를 자주 확인하는 다른 앱도 배터리를 줄입니다.':
    'Prüfe, ob der Wächter-Modus oder der Überhitzungsschutz an ist. Auch andere Apps, die das Auto oft abfragen, entladen die Batterie.',
  '충전기가 꽂혀 있지 않습니다':
    'Das Ladekabel ist nicht eingesteckt',
  '{place}에 주차 중이고 배터리가 {soc}%입니다. 충전기를 꽂아 주세요.':
    'Das Auto parkt hier: {place}. Die Batterie steht bei {soc} %. Stecke das Ladekabel ein.',
  '충전 구역 제한 시간이 지났습니다':
    'Die Höchstdauer am Ladeplatz ist abgelaufen',
  '{time}까지 차를 옮기세요':
    'Auto umparken bis {time}',
  '급속 충전 구역에는 1시간까지 세울 수 있습니다.':
    'An einem Schnellladeplatz darfst du bis zu 1 Stunde stehen.',
  '완속 충전 구역에는 14시간까지 세울 수 있습니다.':
    'An einem langsamen Ladeplatz darfst du bis zu 14 Stunden stehen.',
  '지금 옮기지 않으면 과태료 10만 원이 나올 수 있습니다.':
    'Wenn du jetzt nicht umparkst, drohen 100.000 ₩ Bußgeld.',
  '충전이 끝났어도 그대로 두면 과태료 10만 원이 나올 수 있습니다.':
    'Auch nach dem Laden drohen 100.000 ₩ Bußgeld, wenn das Auto stehen bleibt.',
  '정비를 맡긴 차가 움직였습니다':
    'Dein Auto in der Werkstatt wurde bewegt',
  '최근 30분 사이에 300m 넘게 이동했습니다. 시험 운전인지 정비소에 확인해 주세요.':
    'Es wurde in den letzten 30 Minuten mehr als 300 m bewegt. Frag die Werkstatt, ob es eine Probefahrt war.',
  '운전석 문이 열린 채 기어가 들어갔습니다':
    'Gang eingelegt, obwohl die Fahrertür offen war',
  '문이 열린 채 기어가 들어갔습니다':
    'Gang eingelegt, obwohl eine Tür offen war',
  '트렁크가 열린 채 기어가 들어갔습니다':
    'Gang eingelegt, obwohl der Kofferraum offen war',
  '앞 트렁크가 열려 있었습니다':
    'Der Frunk war offen',
  '전조등을 켠 채 운전석 문을 열었습니다':
    'Fahrertür bei eingeschaltetem Licht geöffnet',
  '뒷좌석 안전벨트가 풀려 있습니다':
    'Ein Gurt hinten ist nicht angelegt',
  '차가 구르지 않게 스스로 P로 바꿨습니다':
    'Das Auto hat selbst auf P geschaltet, um nicht wegzurollen',
  'P나 N에서 가속 페달을 밟았습니다':
    'Fahrpedal in P oder N gedrückt',
  '가속 페달을 밟은 채 기어를 바꾸려 했습니다':
    'Schaltversuch bei gedrücktem Fahrpedal',
  '브레이크를 밟아야 기어가 바뀝니다':
    'Zum Schalten muss die Bremse gedrückt sein',
  '달리는 중이라 기어를 바꾸지 못했습니다':
    'Während der Fahrt konnte nicht geschaltet werden',
  '기어를 바꾸는 중에 P 버튼이 눌렸습니다':
    'Beim Schalten wurde die P-Taste gedrückt',
  'N으로 바꾸려면 조금 더 길게 눌러야 합니다':
    'Für N etwas länger drücken',
  '브레이크와 가속 페달을 함께 밟았습니다':
    'Bremse und Fahrpedal wurden zusammen gedrückt',
  '가속 페달을 잘못 밟은 것으로 보여 힘을 줄였습니다':
    'Leistung gesenkt, Fahrpedal vermutlich versehentlich gedrückt',
  '페달을 잘못 밟은 것으로 보여 차가 멈췄습니다':
    'Auto angehalten, Pedal vermutlich versehentlich gedrückt',
  '충전 케이블이 꽂혀 있어 출발할 수 없습니다':
    'Losfahren nicht möglich, das Ladekabel steckt noch',
  '아직 출발할 준비가 되지 않았습니다':
    'Noch nicht fahrbereit',
  '문이나 트렁크가 열려 있어 천천히만 움직입니다':
    'Tür oder Kofferraum offen, das Auto fährt nur langsam',
  '오래 멈춰 있어 P로 바뀌었습니다':
    'Nach langem Stehen auf P geschaltet',
  '차가 멈춤 상태를 유지하고 있습니다':
    'Das Auto hält sich selbst im Stand',
  '멈춘 차를 자동으로 잡아 주지 못합니다':
    'Das Auto kann sich nicht selbst im Stand halten',
  '주차 브레이크에 문제가 있습니다':
    'Problem mit der Parkbremse',
  '자동 주차가 중간에 멈췄습니다':
    'Automatisches Einparken abgebrochen',
  '차선을 벗어나려 해서 차가 경고했습니다':
    'Das Auto hat vor dem Verlassen der Spur gewarnt',
  '부딪힐 위험이 있어 차가 스스로 브레이크를 밟았습니다':
    'Das Auto hat wegen Kollisionsgefahr selbst gebremst',
  '충돌 뒤 두 번째 사고를 막으려고 차가 멈췄습니다':
    'Das Auto hielt nach dem Unfall an, um einen zweiten zu verhindern',
  '충돌할 때 가속 페달이 깊게 밟혀 있었습니다':
    'Beim Aufprall war das Fahrpedal stark gedrückt',
  '자동 긴급 제동을 지금 쓸 수 없습니다':
    'Automatische Notbremsung gerade nicht verfügbar',
  '차선 이탈을 막아 주는 기능이 잠시 꺼졌습니다':
    'Spurverlassens-Vermeidung vorübergehend aus',
  '자율주행 보조 기능 일부를 잠시 쓸 수 없습니다':
    'Teile der Fahrassistenz vorübergehend nicht verfügbar',
  '부품 문제로 자율주행 보조 기능을 쓸 수 없습니다':
    'Fahrassistenz wegen eines defekten Teils nicht verfügbar',
  '자율주행 보조를 켜지 못했습니다':
    'Fahrassistenz ließ sich nicht einschalten',
  '길 안내에 맞춰 달리는 기능을 잠시 쓸 수 없습니다':
    'Navigieren mit Autopilot vorübergehend nicht verfügbar',
  '핸들 자동 조작을 잠시 쓸 수 없습니다':
    'Lenkassistent vorübergehend nicht verfügbar',
  '핸들 자동 조작이 설정에서 꺼져 있습니다':
    'Lenkassistent ist in den Einstellungen ausgeschaltet',
  '지금 설정으로는 자율주행 보조를 켤 수 없습니다':
    'Mit den jetzigen Einstellungen geht die Fahrassistenz nicht',
  '이번 주행에서는 자동 차선 변경을 쓸 수 없습니다':
    'Automatischer Spurwechsel auf dieser Fahrt nicht verfügbar',
  '너무 빨라서 핸들 자동 조작이 꺼졌습니다':
    'Lenkassistent wegen zu hoher Geschwindigkeit abgeschaltet',
  '가속 페달을 밟고 있어 차가 스스로 멈추지 않습니다':
    'Das Auto bremst nicht selbst, solange du das Fahrpedal drückst',
  '자동 속도 조절이 멈춰서 기다리고 있습니다':
    'Der Tempomat hat angehalten und wartet',
  '안전벨트가 풀려 차가 속도를 줄였습니다':
    'Gurt gelöst, das Auto wurde langsamer',
  '안전벨트를 매야 자동 속도 조절을 쓸 수 있습니다':
    'Für den Tempomat muss der Gurt angelegt sein',
  '자동 속도 조절(크루즈)을 쓸 수 없습니다':
    'Tempomat nicht verfügbar',
  '앞에 물체가 있어 자동 속도 조절을 켜지 못했습니다':
    'Tempomat startet nicht, vor dem Auto ist etwas',
  '앞쪽 센서가 가려져 자동 속도 조절이 제한됩니다':
    'Tempomat eingeschränkt, vorderer Sensor verdeckt',
  '앞 카메라가 잘 보이지 않습니다':
    'Die Frontkamera sieht schlecht',
  '카메라가 가려져 있습니다':
    'Eine Kamera ist verdeckt',
  '카메라 화면이 끊겼습니다':
    'Das Kamerabild ist ausgefallen',
  '앞유리 안쪽이 더러워 앞 카메라가 흐립니다':
    'Frontscheibe innen schmutzig, die Frontkamera sieht unscharf',
  '카메라가 자리를 맞추는 중입니다':
    'Die Kameras werden kalibriert',
  '앞 카메라 각도가 틀어져 있습니다':
    'Die Frontkamera ist verstellt',
  '자율주행 보조가 점검 상태에 있습니다':
    'Fahrassistenz im Wartungsmodus',
  '옆 사각지대 경고를 잠시 쓸 수 없습니다':
    'Warnung im toten Winkel vorübergehend nicht verfügbar',
  '실내 카메라가 운전자를 잘 보지 못합니다':
    'Die Innenkamera erkennt den Fahrer schlecht',
  '앞 카메라의 열선이 고장 났습니다':
    'Die Heizung der Frontkamera ist defekt',
  '후방 카메라가 가려져 있습니다':
    'Die Rückfahrkamera ist verdeckt',
  '자율주행 보조를 쓰려면 안내 퀴즈를 풀어야 합니다':
    'Für die Fahrassistenz ist zuerst ein Quiz nötig',
  '이 지역에서는 자율주행 보조를 쓸 수 없습니다':
    'Fahrassistenz in dieser Region nicht nutzbar',
  '차가 켠 방향지시등을 직접 껐습니다':
    'Du hast einen vom Auto gesetzten Blinker ausgeschaltet',
  'GPS 안테나 연결이 끊겼습니다':
    'GPS-Antenne nicht verbunden',
  '오토파일럿 체험 기간이 끝났습니다':
    'Der Autopilot-Testzeitraum ist abgelaufen',
  '졸음운전 경고가 작동하지 않습니다':
    'Die Müdigkeitswarnung funktioniert nicht',
  '제한 속도 안내가 제대로 작동하지 않습니다':
    'Die Tempolimit-Anzeige funktioniert nicht richtig',
  '화면에 주변 차와 차선이 보이지 않을 수 있습니다':
    'Autos und Spuren fehlen eventuell auf dem Bildschirm',
  '타이어 공기압이 낮습니다':
    'Reifendruck ist niedrig',
  '타이어 바람이 많이 빠졌습니다':
    'Ein Reifen hat viel Luft verloren',
  '타이어 공기압이 너무 높습니다':
    'Reifendruck ist zu hoch',
  '타이어 공기압을 재지 못하고 있습니다':
    'Reifendruck kann nicht gemessen werden',
  '뒤 타이어가 많이 닳았습니다':
    'Die Hinterreifen sind stark abgefahren',
  '브레이크가 약해져 차가 돕고 있습니다':
    'Bremswirkung schwächer, das Auto hilft mit',
  '핸들이 무거워질 수 있습니다':
    'Die Lenkung kann schwergängig werden',
  '브레이크가 너무 뜨겁습니다':
    'Die Bremsen sind zu heiß',
  '미끄럼을 막아 주는 기능을 쓸 수 없습니다':
    'Stabilitätskontrolle nicht verfügbar',
  '바퀴 헛돎을 막는 기능이 약해졌습니다':
    'Traktionskontrolle eingeschränkt',
  '바퀴 헛돎을 막는 기능이 꺼져 있습니다':
    'Traktionskontrolle ist aus',
  '발을 떼도 평소만큼 속도가 줄지 않습니다':
    'Das Auto verzögert beim Loslassen weniger als sonst',
  '바퀴가 똑바로 맞춰져 있지 않습니다':
    'Die Räder stehen nicht gerade',
  '앞 모터가 꺼졌지만 달릴 수 있습니다':
    'Der vordere Motor ist aus, Fahren ist noch möglich',
  '뒤 모터가 꺼졌습니다':
    'Der hintere Motor ist aus',
  '모터가 모두 꺼져 달릴 수 없습니다':
    'Alle Motoren sind aus, Fahren ist nicht möglich',
  '차가 곧 꺼집니다':
    'Das Auto schaltet sich gleich ab',
  '차가 스스로를 보호하려고 힘을 줄였습니다':
    'Das Auto hat zum Selbstschutz die Leistung gesenkt',
  '가속 페달 센서에 문제가 있습니다':
    'Problem mit dem Fahrpedalsensor',
  '구동 장치에 문제가 발견됐습니다':
    'Problem im Antrieb gefunden',
  '기어 오일을 갈 때가 됐습니다':
    'Das Getriebeöl muss gewechselt werden',
  '주행거리 숫자가 틀릴 수 있습니다':
    'Der Kilometerstand kann falsch sein',
  '배터리가 거의 없습니다':
    'Die Batterie ist fast leer',
  '힘이 줄었고, 세우면 다시 출발하지 못할 수 있습니다':
    'Weniger Leistung, nach dem Anhalten startet das Auto eventuell nicht mehr',
  '차를 세우면 다시 출발하지 못할 수 있습니다':
    'Nach dem Anhalten startet das Auto eventuell nicht mehr',
  '예전만큼 충전되지 않을 수 있습니다':
    'Die Batterie lädt eventuell nicht mehr so voll wie früher',
  '배터리 성능이 떨어졌습니다':
    'Die Batterieleistung ist gesunken',
  '배터리를 점검받아야 합니다':
    'Die Batterie muss geprüft werden',
  '배터리를 끝까지 채울 수 없습니다':
    'Die Batterie lässt sich nicht ganz vollladen',
  '차에 문제가 있어 충전할 수 없습니다':
    'Laden wegen eines Fahrzeugfehlers nicht möglich',
  '출발에 필요한 전기가 준비되지 않았습니다':
    'Der Strom zum Losfahren steht noch nicht bereit',
  '전기가 부족해 차가 갑자기 멈출 수 있습니다':
    'Das Auto kann wegen Strommangel plötzlich stehen bleiben',
  '전기를 아끼려고 일부 기능이 꺼졌습니다':
    'Einige Funktionen sind aus, um Strom zu sparen',
  '전기가 부족해 일부 기능이 꺼졌습니다':
    'Einige Funktionen sind wegen Strommangel aus',
  '보조 배터리를 바꿀 때가 됐습니다':
    'Die Niedervoltbatterie muss ersetzt werden',
  '차가 다시 켜지지 않을 수 있습니다':
    'Das Auto lässt sich eventuell nicht mehr einschalten',
  '전기 장치 문제로 운전할 수 없습니다':
    'Fahren wegen eines Elektrikfehlers nicht möglich',
  '소프트웨어가 맞지 않아 운전과 충전을 할 수 없습니다':
    'Software passt nicht, Fahren und Laden nicht möglich',
  '예비 전원을 쓸 수 없습니다':
    'Notstromversorgung nicht verfügbar',
  '냉각수가 부족합니다':
    'Kühlmittelstand ist niedrig',
  '차가 충전기를 알아보지 못했습니다':
    'Das Auto hat das Ladegerät nicht erkannt',
  '차와 충전기의 연결이 끊겼습니다':
    'Verbindung zwischen Auto und Ladegerät verloren',
  '충전기가 아직 시작하지 않았습니다':
    'Das Ladegerät hat noch nicht begonnen',
  '충전기의 자동 결제 확인이 되지 않았습니다':
    'Automatische Bezahlung am Ladegerät nicht bestätigt',
  '충전기에서 전기가 나오지 않습니다':
    'Das Ladegerät liefert keinen Strom',
  '충전 커넥터가 제대로 잠기지 않았습니다':
    'Der Ladestecker ist nicht richtig verriegelt',
  '충전 중에 커넥터가 빠졌습니다':
    'Der Stecker wurde beim Laden gezogen',
  '완속 충전이 멈춰 차가 곧 다시 시도합니다':
    'AC-Laden gestoppt, das Auto versucht es gleich erneut',
  '커넥터가 덜 꽂혀 충전되지 않습니다':
    'Stecker nicht ganz eingesteckt, es wird nicht geladen',
  '충전기가 고장을 알려 왔습니다':
    'Das Ladegerät meldet einen Fehler',
  '충전 어댑터가 위험합니다':
    'Der Ladeadapter ist unsicher',
  '충전구에 문제가 있어 완속 충전이 안 될 수 있습니다':
    'AC-Laden geht eventuell nicht, Problem am Ladeanschluss',
  '충전 커넥터가 빠지지 않습니다':
    'Der Ladestecker lässt sich nicht abziehen',
  '충전구가 얼어 커넥터가 빠지지 않을 수 있습니다':
    'Ladeanschluss vereist, der Stecker kann festsitzen',
  '충전구가 얼어 충전이 느립니다':
    'Ladeanschluss vereist, das Laden ist langsam',
  '충전구 덮개가 제대로 움직이지 않을 수 있습니다':
    'Die Ladeklappe bewegt sich eventuell nicht richtig',
  '충전구 덮개를 눌러도 열리지 않을 수 있습니다':
    'Die Ladeklappe öffnet auf Druck eventuell nicht',
  '이곳의 전기가 고르지 않아 충전이 어렵습니다':
    'Der Strom hier schwankt, Laden ist schwierig',
  '완속 충전이 제한되고 있습니다':
    'AC-Laden ist eingeschränkt',
  '충전 중에 전기가 끊겼습니다':
    'Beim Laden fiel der Strom aus',
  '전기가 약해 충전 속도를 줄였습니다':
    'Schwacher Strom, langsamer geladen',
  '전기가 약해 충전이 멈췄습니다':
    'Schwacher Strom, Laden gestoppt',
  '충전기 전기가 일부만 들어와 충전이 느립니다':
    'Das Ladegerät bekommt nur teilweise Strom und lädt langsam',
  '벽 쪽 배선이 뜨거워 충전 속도를 줄였습니다':
    'Wandverkabelung heiß, langsamer geladen',
  '벽 쪽 배선이 뜨거워 충전을 멈췄습니다':
    'Wandverkabelung heiß, Laden gestoppt',
  '충전 커넥터가 뜨거워 충전을 멈췄습니다':
    'Ladestecker heiß, Laden gestoppt',
  '충전 커넥터가 뜨거워 충전 속도를 줄였습니다':
    'Ladestecker heiß, langsamer geladen',
  '콘센트나 충전기 접지가 안 돼 충전하지 못합니다':
    'Steckdose oder Ladegerät nicht geerdet, Laden nicht möglich',
  '누전 차단기가 작동해 충전이 멈췄습니다':
    'Fehlerstromschutz ausgelöst, Laden gestoppt',
  '벽걸이 충전기에 문제가 있어 충전되지 않습니다':
    'Problem mit der Wallbox, es wird nicht geladen',
  '전기가 너무 많이 흘러 충전이 멈췄습니다':
    'Zu viel Strom, Laden gestoppt',
  '전압이 너무 높아 충전되지 않습니다':
    'Spannung zum Laden zu hoch',
  '전압이 너무 낮아 충전되지 않습니다':
    'Spannung zum Laden zu niedrig',
  '벽걸이 충전기 설치가 잘못돼 충전되지 않습니다':
    'Wallbox falsch installiert, Laden nicht möglich',
  '벽걸이 충전기가 뜨거워 충전을 멈췄습니다':
    'Wallbox heiß, Laden gestoppt',
  '휴대용 충전기가 뜨거워 충전을 멈췄습니다':
    'Mobiles Ladegerät heiß, Laden gestoppt',
  '휴대용 충전기가 뜨거워 충전 속도를 줄였습니다':
    'Mobiles Ladegerät heiß, langsamer geladen',
  '휴대용 충전기의 어댑터 연결부가 뜨겁습니다':
    'Adapteranschluss des mobilen Ladegeräts ist heiß',
  '휴대용 충전기 어댑터가 덜 끼워져 충전이 느립니다':
    'Adapter des mobilen Ladegeräts sitzt locker, langsames Laden',
  '주행 중에 차 키를 찾지 못했습니다':
    'Während der Fahrt wurde kein Schlüssel gefunden',
  '차 키의 배터리가 얼마 남지 않았습니다':
    'Die Schlüsselbatterie ist fast leer',
  '등록된 차 키 하나가 곧 만료됩니다':
    'Ein registrierter Schlüssel läuft bald ab',
  '폰 키 연결이 끊겼습니다':
    'Verbindung zum Telefonschlüssel verloren',
  '블랙박스 저장 공간이 부족합니다':
    'Speicher der Dashcam wird knapp',
  '블랙박스 USB를 읽지 못합니다':
    'Der USB-Stick der Dashcam ist nicht lesbar',
  '블랙박스 USB가 느려 영상이 빠질 수 있습니다':
    'Der USB-Stick der Dashcam ist langsam, Aufnahmen können fehlen',
  '꽂혀 있는 USB 기기에 문제가 있습니다':
    'Problem mit einem angeschlossenen USB-Gerät',
  '꽂은 USB 기기를 읽지 못합니다':
    'Das angeschlossene USB-Gerät ist nicht lesbar',
  '차 화면 터치에 문제가 있습니다':
    'Problem mit dem Touchscreen des Autos',
  '차에 맞는 지도가 없습니다':
    'Keine passende Karte für dieses Auto',
  '여기서는 차 호출 기능을 쓸 수 없습니다':
    'Herbeirufen ist hier nicht möglich',
  '차의 인터넷이 잠시 끊겼습니다':
    'Die Internetverbindung des Autos war kurz weg',
  '차의 긴급 전화를 쓸 수 없습니다':
    'Der Notruf des Autos ist nicht verfügbar',
  '설정을 바꾸려고 차 화면이 다시 켜집니다':
    'Der Bildschirm startet für eine Einstellung neu',
  '바뀐 설정은 주차한 뒤에 적용됩니다':
    'Die neue Einstellung gilt nach dem Parken',
  '테슬라가 이 차의 점검을 권했습니다':
    'Tesla empfiehlt, dieses Auto prüfen zu lassen',
  '테슬라 서비스가 차를 원격으로 살펴보고 있습니다':
    'Der Tesla-Service prüft das Auto aus der Ferne',
  '실내 감지 센서가 가려져 있습니다':
    'Der Innenraumsensor ist verdeckt',
  '자율주행 보조 관련 알림':
    'Meldung zur Fahrassistenz',
  '주차 센서 관련 알림':
    'Meldung zu den Parksensoren',
  '배터리 관련 알림':
    'Meldung zur Batterie',
  '충전 관련 알림':
    'Meldung zum Laden',
  '충전기 관련 알림':
    'Meldung zum Ladegerät',
  '모터와 주행 관련 알림':
    'Meldung zu Motor und Antrieb',
  '브레이크 관련 알림':
    'Meldung zu den Bremsen',
  '주차 브레이크 관련 알림':
    'Meldung zur Parkbremse',
  '핸들 관련 알림':
    'Meldung zur Lenkung',
  '차 높이 조절 관련 알림':
    'Meldung zur Fahrwerkshöhe',
  '에어백과 안전벨트 관련 알림':
    'Meldung zu Airbag und Gurt',
  '실내 감지 센서 관련 알림':
    'Meldung zum Innenraumsensor',
  '차 키와 타이어 센서 관련 알림':
    'Meldung zu Schlüssel und Reifensensoren',
  '뒷좌석 관련 알림':
    'Meldung zu den Rücksitzen',
  '전기 장치 관련 알림':
    'Meldung zur Elektrik',
  '차 화면과 통신 관련 알림':
    'Meldung zu Bildschirm und Verbindung',
  'P가 아닌 상태에서 운전석 문이 열려 있었습니다. 출발 전에 문을 닫아 주세요.':
    'Die Fahrertür war offen, obwohl das Auto nicht in P war. Bitte vor dem Losfahren schließen.',
  'P가 아닌 상태에서 조수석이나 뒷문이 열려 있었습니다. 출발 전에 문이 모두 닫혔는지 봐 주세요.':
    'Die Beifahrer- oder eine hintere Tür war offen, obwohl das Auto nicht in P war. Prüfe vor dem Losfahren alle Türen.',
  'P가 아닌 상태에서 뒤 트렁크가 열려 있었습니다. 출발 전에 닫아 주세요.':
    'Der Kofferraum war offen, obwohl das Auto nicht in P war. Bitte vor dem Losfahren schließen.',
  '달리는 중에 덮개가 들리면 앞이 가려집니다. 안전한 곳에 세우고 앞 트렁크를 끝까지 눌러 닫아 주세요.':
    'Hebt sich die Haube beim Fahren, siehst du nichts mehr. Halte sicher an und drücke den Frunk ganz zu.',
  '내리기 전에 전조등이 꺼졌는지 봐 주세요.':
    'Prüfe vor dem Aussteigen, ob das Licht aus ist.',
  '뒷좌석에 탄 사람이 안전벨트를 맸는지 봐 주세요.':
    'Prüfe, ob alle auf den Rücksitzen angeschnallt sind.',
  '운전자가 내린 것으로 보고 차가 멈췄습니다. 안전벨트를 매고 문을 닫으면 다시 출발할 수 있습니다.':
    'Das Auto hielt an, weil der Fahrer ausgestiegen schien. Schnalle dich an und schließe die Tür, dann geht es weiter.',
  '차는 움직이지 않습니다. 출발하려면 브레이크를 밟고 D나 R로 바꿔 주세요.':
    'Das Auto bewegt sich nicht. Zum Losfahren Bremse drücken und D oder R einlegen.',
  '안전을 위해 기어가 바뀌지 않았습니다. 가속 페달에서 발을 떼고 다시 바꿔 주세요.':
    'Aus Sicherheitsgründen wurde nicht geschaltet. Fuß vom Fahrpedal nehmen und erneut schalten.',
  '브레이크를 밟은 채로 기어를 다시 바꿔 주세요.':
    'Halte die Bremse gedrückt und schalte erneut.',
  '차를 완전히 세운 뒤 D나 R로 바꿔 주세요.':
    'Halte das Auto ganz an und lege dann D oder R ein.',
  '화면에서 지금 기어를 확인해 주세요.':
    'Prüfe den aktuellen Gang auf dem Bildschirm.',
  '브레이크를 밟고 N을 잠시 누르고 있어 주세요.':
    'Drücke die Bremse und halte N kurz gedrückt.',
  '안전을 위해 차가 힘을 줄였습니다. 페달 하나만 밟아 주세요.':
    'Das Auto hat zur Sicherheit die Leistung gesenkt. Drücke nur ein Pedal.',
  '브레이크 대신 가속 페달을 밟지 않았는지 확인해 주세요.':
    'Prüfe, ob du statt der Bremse das Fahrpedal gedrückt hast.',
  '브레이크 대신 가속 페달을 밟지 않았는지, 주변이 안전한지 확인해 주세요.':
    'Prüfe, ob du statt der Bremse das Fahrpedal gedrückt hast und ob rundherum alles sicher ist.',
  '충전 케이블을 뽑고 충전구를 닫은 뒤 출발해 주세요.':
    'Ziehe das Ladekabel ab und schließe den Ladeanschluss vor dem Losfahren.',
  '브레이크를 밟고 기어를 다시 바꿔 주세요.':
    'Drücke die Bremse und schalte erneut.',
  '문과 트렁크를 모두 닫아 주세요.':
    'Schließe alle Türen und den Kofferraum.',
  '다시 출발하려면 브레이크를 밟고 D로 바꿔 주세요.':
    'Zum Weiterfahren Bremse drücken und D einlegen.',
  '출발하려면 가속 페달을 살짝 밟아 주세요.':
    'Zum Losfahren leicht das Fahrpedal drücken.',
  '신호 대기나 경사로에서는 브레이크를 계속 밟고 있어 주세요. 반복되면 테슬라 앱에서 서비스를 예약해 주세요.':
    'Halte an Ampeln und Steigungen die Bremse gedrückt. Passiert es öfter, buche in der Tesla-App einen Servicetermin.',
  '평평한 곳에 세우고 차가 구르지 않는지 확인해 주세요. 반복되면 테슬라 앱에서 서비스를 예약해 주세요.':
    'Parke auf ebenem Boden und prüfe, ob das Auto rollt. Passiert es öfter, buche in der Tesla-App einen Servicetermin.',
  '직접 핸들을 잡고 주차를 마쳐 주세요.':
    'Nimm das Lenkrad und parke selbst fertig ein.',
  '핸들을 두 손으로 잡고 차선 안으로 달려 주세요. 졸리면 쉬었다 가세요.':
    'Halte das Lenkrad mit beiden Händen und bleibe in der Spur. Mach bei Müdigkeit eine Pause.',
  '앞차와 거리를 넉넉히 두고, 차와 주변에 이상이 없는지 살펴봐 주세요.':
    'Halte viel Abstand und prüfe, ob mit Auto und Umgebung alles in Ordnung ist.',
  '다친 사람이 있으면 119에 먼저 연락해 주세요. 움직일 수 있으면 안전한 곳으로 피해 주세요.':
    'Bei Verletzten zuerst die 119 anrufen. Wenn möglich, an einen sicheren Ort gehen.',
  '다친 사람이 없는지 먼저 살피고, 차를 점검받아 주세요.':
    'Prüfe zuerst, ob jemand verletzt ist, und lass dann das Auto untersuchen.',
  '위험할 때 차가 대신 멈춰 주지 않으니 앞차와 거리를 더 두세요. 다음 주행에도 그대로면 서비스를 예약해 주세요.':
    'Bei Gefahr hält das Auto nicht für dich an. Halte mehr Abstand. Bleibt es bei der nächsten Fahrt so, buche einen Servicetermin.',
  '차선을 직접 잘 지켜 주세요. 보통 다음 주행 때 다시 켜집니다.':
    'Halte selbst die Spur. Meist ist es bei der nächsten Fahrt wieder da.',
  '직접 운전해 주세요. 보통 다음 주행 때 돌아옵니다. 며칠째 그대로면 서비스를 예약해 주세요.':
    'Bitte fahre selbst. Meist geht es bei der nächsten Fahrt wieder. Bleibt es tagelang so, buche einen Servicetermin.',
  '운전은 할 수 있습니다. 고치기 전에는 기능이 돌아오지 않으니 서비스를 예약해 주세요.':
    'Fahren ist möglich. Die Funktion kommt erst nach der Reparatur zurück, buche einen Servicetermin.',
  '지금은 쓸 수 없는 상태입니다. 직접 운전해 주세요.':
    'Gerade nicht nutzbar. Bitte fahre selbst.',
  '차선 변경과 나들목은 직접 운전해 주세요.':
    'Spurwechsel und Ausfahrten bitte selbst fahren.',
  '직접 핸들을 잡고 운전해 주세요. 계속되면 카메라가 가려졌는지 봐 주세요.':
    'Lenke bitte selbst. Bleibt es so, prüfe, ob eine Kamera verdeckt ist.',
  '쓰려면 차를 세우고 차 화면의 오토파일럿 설정에서 켜 주세요.':
    'Halte an und schalte es in den Autopilot-Einstellungen auf dem Bildschirm ein.',
  '차를 세우고 차 화면의 오토파일럿 설정을 확인해 주세요.':
    'Halte an und prüfe die Autopilot-Einstellungen auf dem Bildschirm.',
  '핸들을 잡으라는 안내를 여러 번 놓쳤습니다. 직접 운전해 주세요.':
    'Du hast mehrere Hinweise verpasst, das Lenkrad zu halten. Bitte fahre selbst.',
  '핸들을 직접 잡고 속도를 줄여 주세요.':
    'Halte das Lenkrad und fahre langsamer.',
  '핸들을 직접 잡고 속도를 줄여 주세요. 차를 세워 P로 바꾼 뒤에 다시 쓸 수 있습니다.':
    'Halte das Lenkrad und fahre langsamer. Nach dem Anhalten in P geht es wieder.',
  '자동 속도 조절(크루즈) 중에 페달을 밟으면 브레이크는 직접 밟아야 합니다. 맡기려면 발을 떼 주세요.':
    'Drückst du beim Tempomat das Pedal, musst du selbst bremsen. Nimm den Fuß weg, damit das Auto es übernimmt.',
  '다시 출발하려면 가속 페달을 살짝 밟아 주세요.':
    'Zum Weiterfahren leicht das Fahrpedal drücken.',
  '안전벨트를 다시 매 주세요.':
    'Bitte schnalle dich wieder an.',
  '운전석 안전벨트를 맨 뒤 다시 켜 주세요.':
    'Lege den Fahrergurt an und schalte es erneut ein.',
  '직접 페달을 밟아 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Bitte Pedale selbst bedienen. Bleibt es so, buche einen Servicetermin.',
  '앞을 확인하고 직접 운전해 주세요.':
    'Achte auf die Straße vor dir und fahre selbst.',
  '직접 운전하고, 차를 세운 뒤 앞 범퍼의 눈이나 흙을 닦아 주세요.':
    'Fahre selbst und wische nach dem Anhalten Schnee oder Schmutz von der Frontstoßstange.',
  '직접 운전해 주세요. 차를 세운 뒤 앞유리 위쪽을 닦고 김이나 성에를 없애 주세요.':
    'Bitte fahre selbst. Reinige nach dem Anhalten die Frontscheibe oben und entferne Beschlag oder Eis.',
  '비, 햇빛, 먼지 때문일 수 있고 대개 저절로 풀립니다. 계속되면 차를 세우고 카메라를 닦아 주세요.':
    'Regen, Sonne oder Staub können der Grund sein, meist geht es von selbst weg. Sonst anhalten und die Kamera abwischen.',
  '차선 보조 기능이 멈출 수 있으니 직접 운전해 주세요. 반복되면 서비스를 예약해 주세요.':
    'Die Spurassistenz kann ausfallen, fahre bitte selbst. Passiert es öfter, buche einen Servicetermin.',
  '카메라 앞 유리 안쪽은 직접 닦기 어렵습니다. 서비스에 청소를 예약해 주세요.':
    'Das Glas vor der Kamera ist innen schwer zu erreichen. Buche eine Reinigung beim Service.',
  '평소처럼 직접 운전하면 저절로 끝납니다. 160km 넘게 달려도 그대로면 서비스를 예약해 주세요.':
    'Fahre normal weiter, dann endet es von selbst. Wenn es nach 160 km noch läuft, buche einen Servicetermin.',
  '자동 속도 조절이 제한될 수 있습니다. 직접 운전하고 서비스를 예약해 주세요.':
    'Der Tempomat kann eingeschränkt sein. Fahre selbst und buche einen Servicetermin.',
  '끝날 때까지 직접 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Fahre selbst, bis es fertig ist. Bleibt es so, buche einen Servicetermin.',
  '차선을 바꿀 때 고개를 돌려 옆을 직접 확인해 주세요.':
    'Schau beim Spurwechsel selbst über die Schulter.',
  '룸미러 위 카메라를 가린 물건이 없는지, 렌즈가 깨끗한지 봐 주세요.':
    'Prüfe, ob etwas die Kamera über dem Spiegel verdeckt und ob die Linse sauber ist.',
  '춥거나 습한 날 카메라에 김이 서릴 수 있습니다. 서비스를 예약해 주세요.':
    'An kalten oder feuchten Tagen kann die Kamera beschlagen. Bitte buche einen Servicetermin.',
  '차를 세우고 번호판 위쪽 카메라를 부드러운 천으로 닦아 주세요.':
    'Halte an und wische die Kamera über dem Kennzeichen mit einem weichen Tuch ab.',
  '차를 세우고 차 화면에서 퀴즈를 마쳐 주세요.':
    'Halte an und beende das Quiz auf dem Bildschirm.',
  '직접 운전해 주세요.':
    'Bitte fahre selbst.',
  '따로 할 일은 없습니다.':
    'Du musst nichts tun.',
  '지도에서 차 위치가 틀릴 수 있습니다. 서비스를 예약해 주세요.':
    'Die Position auf der Karte kann falsch sein. Bitte buche einen Servicetermin.',
  '계속 쓰려면 테슬라 앱에서 구매해 주세요.':
    'Zum Weiternutzen kannst du es in der Tesla-App kaufen.',
  '졸리면 꼭 쉬었다 가세요. 계속되면 서비스를 예약해 주세요.':
    'Mach bei Müdigkeit unbedingt eine Pause. Bleibt es so, buche einen Servicetermin.',
  '도로 표지판을 직접 확인해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Achte selbst auf die Verkehrsschilder. Bleibt es so, buche einen Servicetermin.',
  '화면 대신 주변을 직접 확인하며 운전해 주세요.':
    'Achte beim Fahren direkt auf die Umgebung statt auf den Bildschirm.',
  '운전석 문 안쪽에 적힌 압력까지 공기를 넣어 주세요. 금방 또 낮아지면 바람이 새는지 점검받아 주세요.':
    'Fülle bis zu dem Druck auf, der innen an der Fahrertür steht. Sinkt er bald wieder, lass den Reifen auf Lecks prüfen.',
  '펑크일 수 있습니다. 급하게 꺾거나 멈추지 말고 안전한 곳에 세운 뒤 타이어를 확인해 주세요.':
    'Es kann eine Reifenpanne sein. Nicht scharf lenken oder bremsen, sicher anhalten und die Reifen prüfen.',
  '타이어가 식은 뒤 운전석 문 안쪽에 적힌 압력까지 공기를 빼 주세요.':
    'Lass bei kalten Reifen Luft ab, bis zu dem Druck innen an der Fahrertür.',
  '바람이 빠져도 차가 알려 주지 못합니다. 타이어를 눈으로 살피고 서비스를 예약해 주세요.':
    'Das Auto kann Luftverlust nicht melden. Sieh dir die Reifen an und buche einen Servicetermin.',
  '빗길에 미끄러지기 쉽습니다. 앞뒤 타이어를 바꿔 끼우거나 새 타이어로 갈아 주세요.':
    'Auf nasser Straße rutscht das Auto leicht. Tausche die Reifen vorn und hinten oder kaufe neue.',
  '멈출 때 브레이크를 세게, 떼지 말고 계속 밟아 주세요. 계속되면 바로 점검받아 주세요.':
    'Drücke zum Anhalten die Bremse fest und durchgehend. Bleibt es so, sofort prüfen lassen.',
  '두 손으로 힘주어 핸들을 돌려 안전한 곳에 세우고, 테슬라 서비스에 연락해 주세요.':
    'Lenke kräftig mit beiden Händen an einen sicheren Ort, halte an und kontaktiere den Tesla-Service.',
  '속도를 줄이고 브레이크를 덜 쓰면서 식혀 주세요.':
    'Fahre langsamer und bremse weniger, damit sie abkühlen.',
  '급하게 돌거나 멈추지 말고 천천히 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Fahre langsam, ohne scharf zu lenken oder zu bremsen. Bleibt es so, buche einen Servicetermin.',
  '젖은 길에서 급가속을 피해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Beschleunige auf nasser Straße nicht stark. Bleibt es so, buche einen Servicetermin.',
  '눈길이나 진흙에서 빠져나온 뒤에는 차 화면에서 다시 켜 주세요.':
    'Schalte es nach Schnee oder Schlamm auf dem Bildschirm wieder ein.',
  '배터리가 가득 찼거나 차가울 때 흔한 일입니다. 브레이크를 더 써 주세요.':
    'Das ist bei voller oder kalter Batterie normal. Nutze öfter die Bremse.',
  '핸들을 바로 해도 차가 한쪽으로 쏠릴 수 있습니다. 바퀴 정렬을 점검받아 주세요.':
    'Das Auto kann trotz geradem Lenkrad zur Seite ziehen. Lass die Achsen vermessen.',
  '힘이 약할 수 있으니 여유 있게 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Die Leistung kann schwach sein, fahre mit Reserve. Bleibt es so, buche einen Servicetermin.',
  '힘이 약할 수 있으니 여유 있게 운전하고 서비스를 예약해 주세요.':
    'Die Leistung kann schwach sein. Fahre mit Reserve und buche einen Servicetermin.',
  '안전한 곳에 세우고 비상등을 켠 뒤 테슬라 긴급출동을 불러 주세요.':
    'Halte sicher an, schalte den Warnblinker ein und rufe die Tesla-Pannenhilfe.',
  '바로 안전한 곳에 세우고 비상등을 켠 뒤 테슬라 긴급출동을 불러 주세요.':
    'Halte sofort sicher an, schalte den Warnblinker ein und rufe die Tesla-Pannenhilfe.',
  '속도가 잘 나지 않을 수 있으니 여유 있게 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Das Auto beschleunigt eventuell schlecht, fahre mit Reserve. Bleibt es so, buche einen Servicetermin.',
  '가속이 평소와 다르면 안전한 곳에 세우고 서비스를 예약해 주세요.':
    'Fühlt sich das Beschleunigen anders an, halte sicher an und buche einen Servicetermin.',
  '지금 괜찮아 보여도 다시 생길 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'Es wirkt vielleicht normal, kann aber wieder auftreten. Buche möglichst bald einen Servicetermin.',
  '테슬라 앱에서 서비스를 예약해 주세요.':
    'Buche in der Tesla-App einen Servicetermin.',
  '계속되면 서비스를 예약해 주세요.':
    'Bleibt es so, buche einen Servicetermin.',
  '가까운 충전소에서 바로 충전해 주세요.':
    'Lade sofort an einer Ladestation in der Nähe.',
  '목적지까지 간 뒤에는 더 운전하지 말고 바로 서비스를 예약해 주세요.':
    'Fahre nach der Ankunft nicht weiter und buche sofort einen Servicetermin.',
  '안전하고 머물기 편한 곳에 세워 주세요. 알림이 계속되면 서비스를 예약해 주세요.':
    'Halte an einem sicheren Ort, an dem du gut warten kannst. Bleibt die Meldung, buche einen Servicetermin.',
  '충전하지 말고 서비스를 예약해 주세요. 타는 냄새나 이상한 소리가 나면 차에서 떨어져 긴급출동을 불러 주세요.':
    'Nicht laden, buche einen Servicetermin. Bei Brandgeruch oder seltsamen Geräuschen vom Auto weggehen und die Pannenhilfe rufen.',
  '갈 수 있는 거리가 줄 수 있습니다. 서비스를 예약해 주세요.':
    'Die Reichweite kann kürzer sein. Bitte buche einen Servicetermin.',
  '운전은 할 수 있습니다. 배터리를 30% 이상으로 유지하고 곧 서비스를 예약해 주세요.':
    'Fahren ist möglich. Halte die Batterie über 30 % und buche bald einen Servicetermin.',
  '운전은 할 수 있지만 가속과 충전이 느려집니다. 30% 이상으로 유지하고 빨리 서비스를 예약해 주세요.':
    'Fahren ist möglich, aber Beschleunigen und Laden sind langsamer. Bleibe über 30 % und buche schnell einen Servicetermin.',
  '운전은 할 수 있습니다. 50% 아래로 내려갔을 때 충전하고 서비스를 예약해 주세요.':
    'Fahren ist möglich. Lade, wenn die Batterie unter 50 % fällt, und buche einen Servicetermin.',
  '충전을 다시 시도하지 말고 서비스를 예약해 주세요. 타는 냄새가 나면 차에서 떨어져 긴급출동을 불러 주세요.':
    'Nicht erneut laden, buche einen Servicetermin. Bei Brandgeruch vom Auto weggehen und die Pannenhilfe rufen.',
  '잠시 뒤 브레이크를 밟고 다시 시도해 주세요. 그래도 안 되면 테슬라 서비스에 연락해 주세요.':
    'Warte kurz, drücke die Bremse und versuche es erneut. Klappt es nicht, kontaktiere den Tesla-Service.',
  '히터나 열선처럼 꼭 필요하지 않은 것은 끄고, 안전한 곳에 세운 뒤 바로 서비스를 예약해 주세요.':
    'Schalte Unnötiges wie die Heizung aus, halte sicher an und buche sofort einen Servicetermin.',
  '히터나 화면 일부가 꺼질 수 있습니다. 차 화면에 다른 경고가 함께 떴는지 봐 주세요.':
    'Heizung oder Teile des Bildschirms können ausgehen. Prüfe, ob dort weitere Warnungen stehen.',
  '히터나 열선처럼 꼭 필요하지 않은 것은 끄고 바로 서비스를 예약해 주세요.':
    'Schalte Unnötiges wie die Heizung aus und buche sofort einen Servicetermin.',
  '그대로 두면 차가 켜지지 않을 수 있습니다. 테슬라 앱에서 교체를 예약해 주세요.':
    'Sonst startet das Auto eventuell nicht mehr. Buche den Austausch in der Tesla-App.',
  '전기 장치에 문제가 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'Es gibt ein Problem in der Elektrik. Buche möglichst bald einen Servicetermin.',
  '세워 둔 동안 배터리가 더 빨리 줄 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'Die Batterie kann beim Parken schneller sinken. Buche möglichst bald einen Servicetermin.',
  '히터와 에어컨이 약해질 수 있습니다. 직접 채우지 말고 서비스를 예약해 주세요.':
    'Heizung und Kühlung können schwächer werden. Nicht selbst nachfüllen, buche einen Servicetermin.',
  '커넥터를 뺐다가 끝까지 다시 꽂아 주세요. 안 되면 다른 충전기를 써 주세요.':
    'Ziehe den Stecker und stecke ihn wieder ganz ein. Klappt es nicht, nutze ein anderes Ladegerät.',
  '충전기가 켜져 있는지 보고 커넥터를 다시 꽂아 주세요. 안 되면 다른 충전기를 써 주세요.':
    'Prüfe, ob das Ladegerät an ist, und stecke den Stecker neu ein. Klappt es nicht, nutze ein anderes.',
  '카드를 대거나 충전 앱에서 시작을 눌러야 할 수 있습니다. 충전기 화면의 안내를 따라 주세요.':
    'Eventuell musst du eine Karte vorhalten oder in der Lade-App starten. Folge dem Bildschirm des Ladegeräts.',
  '카드나 충전 앱으로 충전을 시작해 주세요.':
    'Starte das Laden mit Karte oder Lade-App.',
  '충전기 전원을 확인하거나 다른 충전기를 써 주세요.':
    'Prüfe die Stromversorgung des Ladegeräts oder nutze ein anderes.',
  '커넥터를 끝까지 밀어 넣어 주세요. 충전구에 이물질이 없는지도 봐 주세요.':
    'Drücke den Stecker ganz hinein. Prüfe auch, ob Schmutz im Ladeanschluss ist.',
  '다시 충전하려면 커넥터를 꽂아 주세요. 뺄 때는 충전을 먼저 멈춰 주세요.':
    'Zum Weiterladen den Stecker einstecken. Vor dem Abziehen zuerst das Laden stoppen.',
  '기다리면 됩니다. 급하면 커넥터를 뺐다가 다시 꽂아 주세요.':
    'Einfach warten. Wenn es eilt, Stecker ziehen und neu einstecken.',
  '충전기 화면을 확인하고 다른 충전기를 써 주세요.':
    'Sieh auf den Bildschirm des Ladegeräts und nutze ein anderes.',
  '충전을 완전히 멈춘 뒤에 어댑터를 빼 주세요. 이 어댑터는 다시 쓰지 마세요.':
    'Stoppe das Laden ganz, bevor du den Adapter abziehst. Benutze diesen Adapter nicht mehr.',
  '슈퍼차저는 쓸 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'Supercharger kannst du weiter nutzen. Buche möglichst bald einen Servicetermin.',
  '차 화면에서 잠금을 다시 풀어 주세요. 그래도 안 빠지면 트렁크 안쪽의 충전구 수동 해제 끈을 당겨 주세요.':
    'Entriegele erneut auf dem Bildschirm. Klappt es nicht, ziehe innen im Kofferraum an der manuellen Entriegelung des Ladeanschlusses.',
  '테슬라 앱에서 성에 제거를 켜고 잠시 뒤 다시 빼 주세요.':
    'Schalte in der Tesla-App das Enteisen ein, warte kurz und versuche es erneut.',
  '테슬라 앱에서 성에 제거를 켜고 커넥터를 다시 꽂아 주세요.':
    'Schalte in der Tesla-App das Enteisen ein und stecke den Stecker neu ein.',
  '덮개를 닫았다가 다시 열어 주세요. 반복되면 서비스를 예약해 주세요.':
    'Schließe die Klappe und öffne sie erneut. Passiert es öfter, buche einen Servicetermin.',
  '차 화면이나 테슬라 앱에서 열어 주세요.':
    'Öffne sie über den Bildschirm oder die Tesla-App.',
  '다른 콘센트나 다른 충전소를 써 주세요.':
    'Nutze eine andere Steckdose oder Ladestation.',
  '커넥터를 뺐다가 다른 곳에서 충전해 주세요. 여러 곳에서 그러면 서비스를 예약해 주세요.':
    'Ziehe den Stecker und lade woanders. Passiert es an mehreren Orten, buche einen Servicetermin.',
  '충전기와 차단기가 내려가지 않았는지 확인해 주세요.':
    'Prüfe, ob Ladegerät und Sicherung ausgelöst haben.',
  '연장선을 쓰고 있다면 빼 주세요. 계속되면 전기 기술자에게 배선 점검을 맡겨 주세요.':
    'Entferne ein Verlängerungskabel, falls vorhanden. Bleibt es so, lass die Leitung von einer Elektrofachkraft prüfen.',
  '급하면 다른 충전기를 써 주세요.':
    'Wenn es eilt, nutze ein anderes Ladegerät.',
  '콘센트나 충전기 배선이 헐거울 수 있습니다. 전기 기술자에게 점검을 맡겨 주세요.':
    'Die Verkabelung von Steckdose oder Ladegerät kann locker sein. Lass sie von einer Elektrofachkraft prüfen.',
  '이 콘센트나 충전기를 쓰지 말고 전기 기술자에게 점검을 맡겨 주세요.':
    'Benutze diese Steckdose oder dieses Ladegerät nicht und lass es von einer Elektrofachkraft prüfen.',
  '식은 뒤 커넥터와 충전구에 이물질이나 물기가 없는지 보고 다시 꽂아 주세요.':
    'Prüfe nach dem Abkühlen Stecker und Ladeanschluss auf Schmutz oder Nässe und stecke neu ein.',
  '커넥터와 충전구에 이물질이나 물기가 없는지 봐 주세요.':
    'Prüfe Stecker und Ladeanschluss auf Schmutz oder Nässe.',
  '감전을 막으려고 멈춘 것입니다. 다른 곳에서 충전하고 전기 기술자에게 접지 점검을 맡겨 주세요.':
    'Gestoppt, um einen Stromschlag zu verhindern. Lade woanders und lass die Erdung von einer Elektrofachkraft prüfen.',
  '커넥터가 젖거나 상하지 않았는지 보고 다시 꽂아 주세요. 반복되면 쓰지 말고 점검받아 주세요.':
    'Prüfe, ob der Stecker nass oder beschädigt ist, und stecke ihn neu ein. Passiert es öfter, nicht mehr benutzen und prüfen lassen.',
  '커넥터를 빼고 충전기 차단기를 껐다가 켜 주세요. 그래도 안 되면 충전기 점검을 맡겨 주세요.':
    'Ziehe den Stecker und schalte die Sicherung des Ladegeräts aus und ein. Klappt es nicht, lass es prüfen.',
  '차 화면에서 충전 전류를 낮추고 다시 꽂아 주세요.':
    'Senke auf dem Bildschirm den Ladestrom und stecke neu ein.',
  '다른 곳에서 충전하고 전기 기술자에게 점검을 맡겨 주세요.':
    'Lade woanders und lass es von einer Elektrofachkraft prüfen.',
  '충전기를 설치한 곳이나 관리실에 점검을 맡겨 주세요.':
    'Lass das Ladegerät vom Installateur oder der Hausverwaltung prüfen.',
  '충전기가 식은 뒤 다시 시도해 주세요. 반복되면 충전기 점검을 맡겨 주세요.':
    'Versuche es nach dem Abkühlen erneut. Passiert es öfter, lass das Ladegerät prüfen.',
  '그늘에서 식힌 뒤 다시 꽂아 주세요. 반복되면 서비스를 예약해 주세요.':
    'Lass es im Schatten abkühlen und stecke neu ein. Passiert es öfter, buche einen Servicetermin.',
  '충전기를 덮은 물건을 치우고 햇볕을 피해 주세요.':
    'Entferne alles, was das Ladegerät bedeckt, und meide direkte Sonne.',
  '식힌 뒤 어댑터를 끝까지 다시 끼워 주세요. 반복되면 서비스를 예약해 주세요.':
    'Lass es abkühlen und stecke den Adapter ganz ein. Passiert es öfter, buche einen Servicetermin.',
  '어댑터를 뺐다가 끝까지 다시 끼워 주세요.':
    'Ziehe den Adapter ab und stecke ihn wieder ganz ein.',
  '시동을 끄면 다시 출발하지 못할 수 있습니다. 폰이나 카드 키가 차 안에 있는지 확인해 주세요.':
    'Nach dem Ausschalten startet das Auto eventuell nicht mehr. Prüfe, ob Telefon oder Schlüsselkarte im Auto sind.',
  '키 배터리를 바꾸거나 충전해 주세요. 카드 키도 챙겨 두세요.':
    'Tausche oder lade die Schlüsselbatterie. Nimm auch die Schlüsselkarte mit.',
  '10분 뒤 지워집니다. 계속 쓰려면 키를 다시 등록해 주세요.':
    'Er wird in 10 Minuten gelöscht. Registriere ihn neu, um ihn weiter zu nutzen.',
  '폰의 블루투스가 켜져 있는지 보고, 안 되면 카드 키를 써 주세요.':
    'Prüfe, ob Bluetooth am Telefon an ist. Sonst nutze die Schlüsselkarte.',
  '새 영상이 저장되지 않을 수 있습니다. 차 화면에서 오래된 영상을 지우거나 더 큰 USB로 바꿔 주세요.':
    'Neue Videos werden eventuell nicht gespeichert. Lösche alte auf dem Bildschirm oder nutze einen größeren USB-Stick.',
  '영상이 저장되지 않습니다. USB를 다시 꽂고, 그래도 안 되면 차 화면에서 포맷하거나 새것으로 바꿔 주세요. 포맷하면 영상이 지워집니다.':
    'Videos werden nicht gespeichert. Stecke den USB-Stick neu ein, sonst formatiere ihn auf dem Bildschirm oder ersetze ihn. Formatieren löscht die Videos.',
  '더 빠른 USB로 바꾸고 글로브박스 안의 단자에 꽂아 주세요.':
    'Nutze einen schnelleren USB-Stick am Anschluss im Handschuhfach.',
  '차 화면이 꺼졌다 켜질 수 있습니다. USB 기기를 빼 주세요.':
    'Der Bildschirm kann aus- und angehen. Ziehe das USB-Gerät ab.',
  '뺐다가 다시 꽂아 주세요. 안 되면 다른 USB를 써 주세요.':
    'Ziehe es ab und stecke es neu ein. Sonst nutze ein anderes USB-Gerät.',
  '차를 세우고 핸들의 양쪽 휠을 함께 길게 눌러 화면을 다시 켜 주세요.':
    'Halte an und drücke beide Rädchen am Lenkrad lange, um den Bildschirm neu zu starten.',
  '와이파이에 연결해 지도를 새로 받아 주세요.':
    'Verbinde das Auto mit WLAN und lade die Karte neu.',
  '사유지에서만 쓸 수 있는 기능입니다.':
    'Diese Funktion geht nur auf Privatgelände.',
  '통신이 되는 지역으로 돌아오면 다시 연결됩니다.':
    'Sobald du wieder Empfang hast, verbindet es sich neu.',
  '사고가 나면 폰으로 직접 119에 전화해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Rufe bei einem Unfall mit dem Telefon die 119 an. Bleibt es so, buche einen Servicetermin.',
  '잠시 기다려 주세요.':
    'Bitte warte einen Moment.',
  '따로 할 일은 없습니다. 하루가 지나도 그대로면 테슬라에 문의해 주세요.':
    'Du musst nichts tun. Ist es nach einem Tag noch da, frage bei Tesla nach.',
  '실내등 근처에 붙이거나 걸어 둔 물건을 치워 주세요.':
    'Entferne alles, was nahe der Innenleuchte klebt oder hängt.',
  '같은 이상이 {days}일 나타났습니다':
    'Dasselbe Problem trat an {days} Tagen auf',
  '{fault}. 날짜와 횟수를 보증 지킴이에 모아 두었습니다. 그대로 서비스에 보낼 수 있습니다.':
    '{fault}. Datum und Anzahl stehen gesammelt im Garantie-Wächter. Du kannst sie so an den Service schicken.',
  '새 차 교환·환불 기간이 곧 끝납니다':
    'Die Frist für Umtausch oder Erstattung des Neuwagens endet bald',
  '기본 보증이 곧 끝납니다':
    'Die Basisgarantie endet bald',
  '배터리와 모터 보증이 곧 끝납니다':
    'Die Garantie für Batterie und Motor endet bald',
  '지금처럼 타면 {date}에 끝납니다. 불편한 곳이 있으면 그 전에 서비스에 접수해 주세요.':
    'Wenn du so weiterfährst, endet sie am {date}. Melde dem Service vorher alles, was dich stört.',
  '수리 기간이 모두 합쳐 30일을 넘었습니다':
    'Die Reparaturen haben zusammen mehr als 30 Tage gedauert',
  '{fault}: 교환이나 환불을 신청할 수 있는 조건일 수 있습니다. 보증 지킴이에서 확인해 주세요.':
    '{fault}: Möglicherweise kannst du Umtausch oder Erstattung beantragen. Sieh im Garantie-Wächter nach.',
  '티맵을 켜고 출발하세요':
    'Öffne TMAP, bevor du losfährst',
  '네이버지도를 켜고 출발하세요':
    'Öffne Naver Map, bevor du losfährst',
  '누르면 {place}까지 길 안내가 열립니다. 보험 할인에 필요한 500km 중 약 {km}km를 달렸습니다.':
    'Tippe für die Route nach: {place}. Von den 500 km für den Versicherungsrabatt bist du etwa {km} km gefahren.',
  '차에 찍은 목적지':
    'im Auto eingestelltes Ziel',
  '보험 할인에 필요한 거리를 채운 것 같습니다':
    'Die Strecke für den Versicherungsrabatt ist wohl erreicht',
  '내비 앱에서 운전점수와 거리를 확인하고 보험료 지킴이에 적어 주세요.':
    'Sieh in der Navi-App nach Fahrpunkten und Strecke und trage sie im Versicherungswächter ein.',
  '자동차보험 만기가 {days}일 남았습니다':
    'Deine Autoversicherung endet in {days} Tagen',
  '점수와 거리를 채웠습니다. 갱신 견적을 받을 때 안전운전 할인을 꼭 넣으세요.':
    'Punkte und Strecke reichen. Nimm den Rabatt für sicheres Fahren unbedingt in dein Verlängerungsangebot auf.',
  '안전운전 할인에 필요한 거리가 약 {km}km 남았습니다. 갱신 전까지 내비 앱을 켜고 달려 주세요.':
    'Für den Rabatt für sicheres Fahren fehlen noch etwa {km} km. Lass die Navi-App bis zur Verlängerung mitlaufen.',
  '내비 앱에서 운전점수와 거리를 확인하고, 갱신 견적에 안전운전 할인을 넣으세요.':
    'Sieh in der Navi-App nach Fahrpunkten und Strecke und nimm den Rabatt für sicheres Fahren in dein Verlängerungsangebot auf.',
};
