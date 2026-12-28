import type { AlertWords } from './index';

export const words: AlertWords = {
  '차에서 보낸 알림':
    'Melding van de auto',
  '아직 쉬운 설명이 없는 알림입니다. 차 화면에 안내가 떠 있으면 그대로 따라 주세요. 반복되면 테슬라 서비스에 이 코드를 알려 주세요: {code}':
    'Voor deze melding is er nog geen eenvoudige uitleg. Toont het scherm van de auto aanwijzingen, volg die dan. Komt het vaker voor, geef Tesla Service dan deze code: {code}',
  '없음':
    'geen',
  '지금은 해제된 알림입니다.':
    'Deze melding is niet meer actief.',
  '차에 떠 있는 알림입니다.':
    'Deze melding staat op het scherm van de auto.',
  '주차 중에 배터리가 빨리 줄었습니다':
    'De batterij liep snel leeg tijdens het parkeren',
  '주차 중 {hours}시간 동안 배터리가 {pct}% 줄었습니다(시간당 {rate}%).':
    'De batterij daalde {pct}% in {hours} uur parkeren ({rate}% per uur).',
  '감시 모드가 평소보다 배터리를 많이 쓰고 있습니다. 필요 없으면 꺼 주세요.':
    'De Bewakingsmodus verbruikt meer dan normaal. Zet hem uit als je hem niet nodig hebt.',
  '감시 모드나 실내 과열 방지가 켜져 있는지 확인해 주세요. 차를 자주 확인하는 다른 앱도 배터리를 줄입니다.':
    'Kijk of de Bewakingsmodus of de bescherming tegen oververhitting aan staat. Ook andere apps die de auto vaak opvragen verbruiken stroom.',
  '충전기가 꽂혀 있지 않습니다':
    'De lader is niet aangesloten',
  '{place}에 주차 중이고 배터리가 {soc}%입니다. 충전기를 꽂아 주세요.':
    'De auto staat hier: {place}. Batterij op {soc}%. Sluit de lader aan.',
  '충전 구역 제한 시간이 지났습니다':
    'De maximale tijd op de laadplek is voorbij',
  '{time}까지 차를 옮기세요':
    'Verplaats de auto vóór: {time}',
  '급속 충전 구역에는 1시간까지 세울 수 있습니다.':
    'Op een snellaadplek mag je maximaal 1 uur staan.',
  '완속 충전 구역에는 14시간까지 세울 수 있습니다.':
    'Op een langzame laadplek mag je maximaal 14 uur staan.',
  '지금 옮기지 않으면 과태료 10만 원이 나올 수 있습니다.':
    'Verplaats je de auto nu niet, dan riskeer je een boete van ₩100.000.',
  '충전이 끝났어도 그대로 두면 과태료 10만 원이 나올 수 있습니다.':
    'Ook na het laden riskeer je een boete van ₩100.000 als de auto blijft staan.',
  '정비를 맡긴 차가 움직였습니다':
    'Je auto in de werkplaats is verplaatst',
  '최근 30분 사이에 300m 넘게 이동했습니다. 시험 운전인지 정비소에 확인해 주세요.':
    'Hij is in de afgelopen 30 minuten meer dan 300 m verplaatst. Vraag de werkplaats of het een proefrit was.',
  '운전석 문이 열린 채 기어가 들어갔습니다':
    'Geschakeld met het bestuurdersportier open',
  '문이 열린 채 기어가 들어갔습니다':
    'Geschakeld met een portier open',
  '트렁크가 열린 채 기어가 들어갔습니다':
    'Geschakeld met de kofferbak open',
  '앞 트렁크가 열려 있었습니다':
    'De frunk stond open',
  '전조등을 켠 채 운전석 문을 열었습니다':
    'Bestuurdersportier geopend met de koplampen aan',
  '뒷좌석 안전벨트가 풀려 있습니다':
    'Een gordel achterin is los',
  '차가 구르지 않게 스스로 P로 바꿨습니다':
    'De auto schakelde zelf naar P om niet weg te rollen',
  'P나 N에서 가속 페달을 밟았습니다':
    'Gaspedaal ingetrapt in P of N',
  '가속 페달을 밟은 채 기어를 바꾸려 했습니다':
    'Geprobeerd te schakelen met het gaspedaal ingetrapt',
  '브레이크를 밟아야 기어가 바뀝니다':
    'Trap op de rem om te schakelen',
  '달리는 중이라 기어를 바꾸지 못했습니다':
    'Schakelen lukte niet tijdens het rijden',
  '기어를 바꾸는 중에 P 버튼이 눌렸습니다':
    'De P-knop werd ingedrukt tijdens het schakelen',
  'N으로 바꾸려면 조금 더 길게 눌러야 합니다':
    'Houd iets langer ingedrukt voor N',
  '브레이크와 가속 페달을 함께 밟았습니다':
    'Rem en gaspedaal tegelijk ingetrapt',
  '가속 페달을 잘못 밟은 것으로 보여 힘을 줄였습니다':
    'Minder vermogen: gaspedaal waarschijnlijk per ongeluk ingetrapt',
  '페달을 잘못 밟은 것으로 보여 차가 멈췄습니다':
    'De auto stopte: pedaal waarschijnlijk per ongeluk ingetrapt',
  '충전 케이블이 꽂혀 있어 출발할 수 없습니다':
    'Wegrijden kan niet, de laadkabel zit er nog in',
  '아직 출발할 준비가 되지 않았습니다':
    'Nog niet klaar om te rijden',
  '문이나 트렁크가 열려 있어 천천히만 움직입니다':
    'Portier of kofferbak open, de auto rijdt alleen langzaam',
  '오래 멈춰 있어 P로 바뀌었습니다':
    'Na lang stilstaan naar P geschakeld',
  '차가 멈춤 상태를 유지하고 있습니다':
    'De auto houdt zichzelf stil',
  '멈춘 차를 자동으로 잡아 주지 못합니다':
    'De auto kan zichzelf niet stilhouden',
  '주차 브레이크에 문제가 있습니다':
    'Er is een probleem met de parkeerrem',
  '자동 주차가 중간에 멈췄습니다':
    'Automatisch parkeren stopte halverwege',
  '차선을 벗어나려 해서 차가 경고했습니다':
    'De auto waarschuwde dat je de rijstrook verliet',
  '부딪힐 위험이 있어 차가 스스로 브레이크를 밟았습니다':
    'De auto remde zelf vanwege botsgevaar',
  '충돌 뒤 두 번째 사고를 막으려고 차가 멈췄습니다':
    'De auto stopte na de botsing om een tweede te voorkomen',
  '충돌할 때 가속 페달이 깊게 밟혀 있었습니다':
    'Tijdens de botsing was het gaspedaal diep ingetrapt',
  '자동 긴급 제동을 지금 쓸 수 없습니다':
    'Automatisch noodremmen is nu niet beschikbaar',
  '차선 이탈을 막아 주는 기능이 잠시 꺼졌습니다':
    'Rijstrookbewaking staat tijdelijk uit',
  '자율주행 보조 기능 일부를 잠시 쓸 수 없습니다':
    'Een deel van de rijhulp is tijdelijk niet beschikbaar',
  '부품 문제로 자율주행 보조 기능을 쓸 수 없습니다':
    'Rijhulp niet beschikbaar door een defect onderdeel',
  '자율주행 보조를 켜지 못했습니다':
    'De rijhulp kon niet worden aangezet',
  '길 안내에 맞춰 달리는 기능을 잠시 쓸 수 없습니다':
    'Navigeren op Autopilot is tijdelijk niet beschikbaar',
  '핸들 자동 조작을 잠시 쓸 수 없습니다':
    'Automatisch sturen is tijdelijk niet beschikbaar',
  '핸들 자동 조작이 설정에서 꺼져 있습니다':
    'Automatisch sturen staat uit in de instellingen',
  '지금 설정으로는 자율주행 보조를 켤 수 없습니다':
    'Met deze instellingen kan de rijhulp niet aan',
  '이번 주행에서는 자동 차선 변경을 쓸 수 없습니다':
    'Automatisch van rijstrook wisselen kan deze rit niet',
  '너무 빨라서 핸들 자동 조작이 꺼졌습니다':
    'Automatisch sturen ging uit door te hoge snelheid',
  '가속 페달을 밟고 있어 차가 스스로 멈추지 않습니다':
    'De auto remt niet zelf zolang je gas geeft',
  '자동 속도 조절이 멈춰서 기다리고 있습니다':
    'De cruisecontrol is gestopt en wacht',
  '안전벨트가 풀려 차가 속도를 줄였습니다':
    'Gordel los, de auto ging langzamer rijden',
  '안전벨트를 매야 자동 속도 조절을 쓸 수 있습니다':
    'Doe je gordel om voor de cruisecontrol',
  '자동 속도 조절(크루즈)을 쓸 수 없습니다':
    'De cruisecontrol is niet beschikbaar',
  '앞에 물체가 있어 자동 속도 조절을 켜지 못했습니다':
    'Cruisecontrol startte niet, er staat iets voor de auto',
  '앞쪽 센서가 가려져 자동 속도 조절이 제한됩니다':
    'Cruisecontrol beperkt, de voorste sensor is bedekt',
  '앞 카메라가 잘 보이지 않습니다':
    'De voorcamera ziet slecht',
  '카메라가 가려져 있습니다':
    'Een camera is bedekt',
  '카메라 화면이 끊겼습니다':
    'Het camerabeeld viel weg',
  '앞유리 안쪽이 더러워 앞 카메라가 흐립니다':
    'Voorruit vies aan de binnenkant, voorcamera ziet wazig',
  '카메라가 자리를 맞추는 중입니다':
    'De camera\'s worden gekalibreerd',
  '앞 카메라 각도가 틀어져 있습니다':
    'De voorcamera staat scheef',
  '자율주행 보조가 점검 상태에 있습니다':
    'De rijhulp staat in de servicemodus',
  '옆 사각지대 경고를 잠시 쓸 수 없습니다':
    'Dodehoekwaarschuwing tijdelijk niet beschikbaar',
  '실내 카메라가 운전자를 잘 보지 못합니다':
    'De binnencamera ziet de bestuurder slecht',
  '앞 카메라의 열선이 고장 났습니다':
    'De verwarming van de voorcamera is defect',
  '후방 카메라가 가려져 있습니다':
    'De achteruitrijcamera is bedekt',
  '자율주행 보조를 쓰려면 안내 퀴즈를 풀어야 합니다':
    'Maak eerst de quiz af om de rijhulp te gebruiken',
  '이 지역에서는 자율주행 보조를 쓸 수 없습니다':
    'De rijhulp kan in deze regio niet worden gebruikt',
  '차가 켠 방향지시등을 직접 껐습니다':
    'Je zette een richtingaanwijzer van de auto uit',
  'GPS 안테나 연결이 끊겼습니다':
    'De gps-antenne is losgekoppeld',
  '오토파일럿 체험 기간이 끝났습니다':
    'De proefperiode van Autopilot is afgelopen',
  '졸음운전 경고가 작동하지 않습니다':
    'De vermoeidheidswaarschuwing werkt niet',
  '제한 속도 안내가 제대로 작동하지 않습니다':
    'De snelheidslimiet wordt niet goed getoond',
  '화면에 주변 차와 차선이 보이지 않을 수 있습니다':
    'Auto\'s en rijstroken ontbreken misschien op het scherm',
  '타이어 공기압이 낮습니다':
    'De bandenspanning is laag',
  '타이어 바람이 많이 빠졌습니다':
    'Een band heeft veel lucht verloren',
  '타이어 공기압이 너무 높습니다':
    'De bandenspanning is te hoog',
  '타이어 공기압을 재지 못하고 있습니다':
    'De bandenspanning kan niet worden gemeten',
  '뒤 타이어가 많이 닳았습니다':
    'De achterbanden zijn erg versleten',
  '브레이크가 약해져 차가 돕고 있습니다':
    'De remmen zijn zwakker, de auto helpt mee',
  '핸들이 무거워질 수 있습니다':
    'Het sturen kan zwaar worden',
  '브레이크가 너무 뜨겁습니다':
    'De remmen zijn te heet',
  '미끄럼을 막아 주는 기능을 쓸 수 없습니다':
    'Stabiliteitscontrole niet beschikbaar',
  '바퀴 헛돎을 막는 기능이 약해졌습니다':
    'De tractiecontrole is beperkt',
  '바퀴 헛돎을 막는 기능이 꺼져 있습니다':
    'De tractiecontrole staat uit',
  '발을 떼도 평소만큼 속도가 줄지 않습니다':
    'De auto remt minder af dan normaal als je gas loslaat',
  '바퀴가 똑바로 맞춰져 있지 않습니다':
    'De wielen staan niet recht',
  '앞 모터가 꺼졌지만 달릴 수 있습니다':
    'De voormotor is uit, maar rijden kan nog',
  '뒤 모터가 꺼졌습니다':
    'De achtermotor is uit',
  '모터가 모두 꺼져 달릴 수 없습니다':
    'Alle motoren zijn uit, rijden kan niet',
  '차가 곧 꺼집니다':
    'De auto gaat zo uit',
  '차가 스스로를 보호하려고 힘을 줄였습니다':
    'De auto verlaagde het vermogen om zichzelf te beschermen',
  '가속 페달 센서에 문제가 있습니다':
    'Er is een probleem met de gaspedaalsensor',
  '구동 장치에 문제가 발견됐습니다':
    'Er is een probleem gevonden in de aandrijving',
  '기어 오일을 갈 때가 됐습니다':
    'De transmissieolie moet worden ververst',
  '주행거리 숫자가 틀릴 수 있습니다':
    'De kilometerstand kan verkeerd zijn',
  '배터리가 거의 없습니다':
    'De batterij is bijna leeg',
  '힘이 줄었고, 세우면 다시 출발하지 못할 수 있습니다':
    'Minder vermogen, na stoppen start de auto misschien niet meer',
  '차를 세우면 다시 출발하지 못할 수 있습니다':
    'Na stoppen start de auto misschien niet meer',
  '예전만큼 충전되지 않을 수 있습니다':
    'De batterij laadt misschien minder vol dan vroeger',
  '배터리 성능이 떨어졌습니다':
    'De batterijprestaties zijn gedaald',
  '배터리를 점검받아야 합니다':
    'De batterij moet worden nagekeken',
  '배터리를 끝까지 채울 수 없습니다':
    'De batterij kan niet helemaal vol',
  '차에 문제가 있어 충전할 수 없습니다':
    'Laden kan niet door een storing in de auto',
  '출발에 필요한 전기가 준비되지 않았습니다':
    'De stroom om te rijden is nog niet klaar',
  '전기가 부족해 차가 갑자기 멈출 수 있습니다':
    'De auto kan plots stoppen door te weinig stroom',
  '전기를 아끼려고 일부 기능이 꺼졌습니다':
    'Enkele functies zijn uit om stroom te sparen',
  '전기가 부족해 일부 기능이 꺼졌습니다':
    'Enkele functies zijn uit door te weinig stroom',
  '보조 배터리를 바꿀 때가 됐습니다':
    'De laagspanningsbatterij moet worden vervangen',
  '차가 다시 켜지지 않을 수 있습니다':
    'De auto gaat misschien niet meer aan',
  '전기 장치 문제로 운전할 수 없습니다':
    'Rijden kan niet door een elektrische storing',
  '소프트웨어가 맞지 않아 운전과 충전을 할 수 없습니다':
    'Software past niet, rijden en laden kan niet',
  '예비 전원을 쓸 수 없습니다':
    'Noodvoeding niet beschikbaar',
  '냉각수가 부족합니다':
    'Er is te weinig koelvloeistof',
  '차가 충전기를 알아보지 못했습니다':
    'De auto herkende de lader niet',
  '차와 충전기의 연결이 끊겼습니다':
    'De verbinding tussen auto en lader is weg',
  '충전기가 아직 시작하지 않았습니다':
    'De lader is nog niet begonnen',
  '충전기의 자동 결제 확인이 되지 않았습니다':
    'De lader kon de automatische betaling niet bevestigen',
  '충전기에서 전기가 나오지 않습니다':
    'De lader geeft geen stroom',
  '충전 커넥터가 제대로 잠기지 않았습니다':
    'De laadstekker is niet goed vergrendeld',
  '충전 중에 커넥터가 빠졌습니다':
    'De stekker ging los tijdens het laden',
  '완속 충전이 멈춰 차가 곧 다시 시도합니다':
    'AC-laden stopte, de auto probeert het zo opnieuw',
  '커넥터가 덜 꽂혀 충전되지 않습니다':
    'De stekker zit er niet goed in, er wordt niet geladen',
  '충전기가 고장을 알려 왔습니다':
    'De lader meldt een storing',
  '충전 어댑터가 위험합니다':
    'De laadadapter is gevaarlijk',
  '충전구에 문제가 있어 완속 충전이 안 될 수 있습니다':
    'AC-laden lukt misschien niet door een probleem met de laadpoort',
  '충전 커넥터가 빠지지 않습니다':
    'De laadstekker gaat er niet uit',
  '충전구가 얼어 커넥터가 빠지지 않을 수 있습니다':
    'Laadpoort bevroren, de stekker kan vastzitten',
  '충전구가 얼어 충전이 느립니다':
    'Laadpoort bevroren, het laden gaat langzaam',
  '충전구 덮개가 제대로 움직이지 않을 수 있습니다':
    'Het laadklepje beweegt misschien niet goed',
  '충전구 덮개를 눌러도 열리지 않을 수 있습니다':
    'Het laadklepje gaat misschien niet open als je drukt',
  '이곳의 전기가 고르지 않아 충전이 어렵습니다':
    'De stroom is hier onstabiel, laden gaat moeilijk',
  '완속 충전이 제한되고 있습니다':
    'AC-laden is beperkt',
  '충전 중에 전기가 끊겼습니다':
    'De stroom viel uit tijdens het laden',
  '전기가 약해 충전 속도를 줄였습니다':
    'Zwakke stroom, langzamer geladen',
  '전기가 약해 충전이 멈췄습니다':
    'Zwakke stroom, laden gestopt',
  '충전기 전기가 일부만 들어와 충전이 느립니다':
    'De lader krijgt maar deels stroom en laadt langzaam',
  '벽 쪽 배선이 뜨거워 충전 속도를 줄였습니다':
    'Bedrading in de muur heet, langzamer geladen',
  '벽 쪽 배선이 뜨거워 충전을 멈췄습니다':
    'Bedrading in de muur heet, laden gestopt',
  '충전 커넥터가 뜨거워 충전을 멈췄습니다':
    'Laadstekker heet, laden gestopt',
  '충전 커넥터가 뜨거워 충전 속도를 줄였습니다':
    'Laadstekker heet, langzamer geladen',
  '콘센트나 충전기 접지가 안 돼 충전하지 못합니다':
    'Stopcontact of lader niet geaard, laden kan niet',
  '누전 차단기가 작동해 충전이 멈췄습니다':
    'Aardlekschakelaar sprong, laden gestopt',
  '벽걸이 충전기에 문제가 있어 충전되지 않습니다':
    'De wandlader heeft een probleem en laadt niet',
  '전기가 너무 많이 흘러 충전이 멈췄습니다':
    'Te veel stroom, laden gestopt',
  '전압이 너무 높아 충전되지 않습니다':
    'De spanning is te hoog om te laden',
  '전압이 너무 낮아 충전되지 않습니다':
    'De spanning is te laag om te laden',
  '벽걸이 충전기 설치가 잘못돼 충전되지 않습니다':
    'Wandlader verkeerd geïnstalleerd, laden kan niet',
  '벽걸이 충전기가 뜨거워 충전을 멈췄습니다':
    'Wandlader heet, laden gestopt',
  '휴대용 충전기가 뜨거워 충전을 멈췄습니다':
    'Mobiele lader heet, laden gestopt',
  '휴대용 충전기가 뜨거워 충전 속도를 줄였습니다':
    'Mobiele lader heet, langzamer geladen',
  '휴대용 충전기의 어댑터 연결부가 뜨겁습니다':
    'De adapteraansluiting van de mobiele lader is heet',
  '휴대용 충전기 어댑터가 덜 끼워져 충전이 느립니다':
    'De adapter van de mobiele lader zit los, laden gaat langzaam',
  '주행 중에 차 키를 찾지 못했습니다':
    'Geen sleutel gevonden tijdens het rijden',
  '차 키의 배터리가 얼마 남지 않았습니다':
    'De batterij van de sleutel is bijna leeg',
  '등록된 차 키 하나가 곧 만료됩니다':
    'Een geregistreerde sleutel verloopt binnenkort',
  '폰 키 연결이 끊겼습니다':
    'De telefoonsleutel is losgekoppeld',
  '블랙박스 저장 공간이 부족합니다':
    'De opslag van de dashcam raakt vol',
  '블랙박스 USB를 읽지 못합니다':
    'De usb-stick van de dashcam is niet te lezen',
  '블랙박스 USB가 느려 영상이 빠질 수 있습니다':
    'De usb-stick van de dashcam is traag, beelden kunnen ontbreken',
  '꽂혀 있는 USB 기기에 문제가 있습니다':
    'Er is een probleem met een aangesloten usb-apparaat',
  '꽂은 USB 기기를 읽지 못합니다':
    'Het aangesloten usb-apparaat is niet te lezen',
  '차 화면 터치에 문제가 있습니다':
    'Er is een probleem met het aanraakscherm van de auto',
  '차에 맞는 지도가 없습니다':
    'Er is geen kaart die bij deze auto past',
  '여기서는 차 호출 기능을 쓸 수 없습니다':
    'Oproepen kan hier niet worden gebruikt',
  '차의 인터넷이 잠시 끊겼습니다':
    'De auto had even geen internet',
  '차의 긴급 전화를 쓸 수 없습니다':
    'De noodoproep van de auto is niet beschikbaar',
  '설정을 바꾸려고 차 화면이 다시 켜집니다':
    'Het scherm start opnieuw om een instelling te wijzigen',
  '바뀐 설정은 주차한 뒤에 적용됩니다':
    'De nieuwe instelling geldt na het parkeren',
  '테슬라가 이 차의 점검을 권했습니다':
    'Tesla raadt aan deze auto te laten nakijken',
  '테슬라 서비스가 차를 원격으로 살펴보고 있습니다':
    'Tesla Service bekijkt de auto op afstand',
  '실내 감지 센서가 가려져 있습니다':
    'De interieursensor is bedekt',
  '자율주행 보조 관련 알림':
    'Melding over rijhulp',
  '주차 센서 관련 알림':
    'Melding over parkeersensoren',
  '배터리 관련 알림':
    'Melding over de batterij',
  '충전 관련 알림':
    'Melding over het laden',
  '충전기 관련 알림':
    'Melding over de lader',
  '모터와 주행 관련 알림':
    'Melding over motor en aandrijving',
  '브레이크 관련 알림':
    'Melding over de remmen',
  '주차 브레이크 관련 알림':
    'Melding over de parkeerrem',
  '핸들 관련 알림':
    'Melding over de besturing',
  '차 높이 조절 관련 알림':
    'Melding over de rijhoogte',
  '에어백과 안전벨트 관련 알림':
    'Melding over airbag en gordels',
  '실내 감지 센서 관련 알림':
    'Melding over de interieursensor',
  '차 키와 타이어 센서 관련 알림':
    'Melding over sleutel en bandensensoren',
  '뒷좌석 관련 알림':
    'Melding over de achterbank',
  '전기 장치 관련 알림':
    'Melding over de elektronica',
  '차 화면과 통신 관련 알림':
    'Melding over scherm en verbinding',
  'P가 아닌 상태에서 운전석 문이 열려 있었습니다. 출발 전에 문을 닫아 주세요.':
    'Het bestuurdersportier stond open terwijl de auto niet in P stond. Doe het dicht voor je wegrijdt.',
  'P가 아닌 상태에서 조수석이나 뒷문이 열려 있었습니다. 출발 전에 문이 모두 닫혔는지 봐 주세요.':
    'Het passagiersportier of een achterportier stond open terwijl de auto niet in P stond. Controleer alle portieren voor je wegrijdt.',
  'P가 아닌 상태에서 뒤 트렁크가 열려 있었습니다. 출발 전에 닫아 주세요.':
    'De kofferbak stond open terwijl de auto niet in P stond. Doe hem dicht voor je wegrijdt.',
  '달리는 중에 덮개가 들리면 앞이 가려집니다. 안전한 곳에 세우고 앞 트렁크를 끝까지 눌러 닫아 주세요.':
    'Als de klep tijdens het rijden omhoogkomt, zie je niets meer. Stop op een veilige plek en druk de frunk helemaal dicht.',
  '내리기 전에 전조등이 꺼졌는지 봐 주세요.':
    'Controleer of de koplampen uit zijn voor je uitstapt.',
  '뒷좌석에 탄 사람이 안전벨트를 맸는지 봐 주세요.':
    'Controleer of iedereen achterin de gordel om heeft.',
  '운전자가 내린 것으로 보고 차가 멈췄습니다. 안전벨트를 매고 문을 닫으면 다시 출발할 수 있습니다.':
    'De auto stopte omdat de bestuurder leek uitgestapt. Doe je gordel om en het portier dicht om verder te rijden.',
  '차는 움직이지 않습니다. 출발하려면 브레이크를 밟고 D나 R로 바꿔 주세요.':
    'De auto beweegt niet. Trap op de rem en kies D of R om weg te rijden.',
  '안전을 위해 기어가 바뀌지 않았습니다. 가속 페달에서 발을 떼고 다시 바꿔 주세요.':
    'Voor de veiligheid is er niet geschakeld. Haal je voet van het gaspedaal en probeer het opnieuw.',
  '브레이크를 밟은 채로 기어를 다시 바꿔 주세요.':
    'Houd de rem ingetrapt en schakel opnieuw.',
  '차를 완전히 세운 뒤 D나 R로 바꿔 주세요.':
    'Zet de auto helemaal stil en kies dan D of R.',
  '화면에서 지금 기어를 확인해 주세요.':
    'Controleer de huidige stand op het scherm.',
  '브레이크를 밟고 N을 잠시 누르고 있어 주세요.':
    'Trap op de rem en houd N even ingedrukt.',
  '안전을 위해 차가 힘을 줄였습니다. 페달 하나만 밟아 주세요.':
    'De auto verlaagde het vermogen voor de veiligheid. Trap maar één pedaal in.',
  '브레이크 대신 가속 페달을 밟지 않았는지 확인해 주세요.':
    'Controleer of je niet het gaspedaal in plaats van de rem intrapte.',
  '브레이크 대신 가속 페달을 밟지 않았는지, 주변이 안전한지 확인해 주세요.':
    'Controleer of je niet het gaspedaal in plaats van de rem intrapte en of de omgeving veilig is.',
  '충전 케이블을 뽑고 충전구를 닫은 뒤 출발해 주세요.':
    'Haal de laadkabel eruit en sluit de laadpoort voor je wegrijdt.',
  '브레이크를 밟고 기어를 다시 바꿔 주세요.':
    'Trap op de rem en schakel opnieuw.',
  '문과 트렁크를 모두 닫아 주세요.':
    'Sluit alle portieren en de kofferbak.',
  '다시 출발하려면 브레이크를 밟고 D로 바꿔 주세요.':
    'Trap op de rem en kies D om verder te rijden.',
  '출발하려면 가속 페달을 살짝 밟아 주세요.':
    'Trap licht op het gaspedaal om weg te rijden.',
  '신호 대기나 경사로에서는 브레이크를 계속 밟고 있어 주세요. 반복되면 테슬라 앱에서 서비스를 예약해 주세요.':
    'Houd de rem ingetrapt bij stoplichten en hellingen. Gebeurt het vaker, maak dan een serviceafspraak in de Tesla-app.',
  '평평한 곳에 세우고 차가 구르지 않는지 확인해 주세요. 반복되면 테슬라 앱에서 서비스를 예약해 주세요.':
    'Parkeer op vlakke grond en controleer of de auto niet rolt. Gebeurt het vaker, maak dan een serviceafspraak in de Tesla-app.',
  '직접 핸들을 잡고 주차를 마쳐 주세요.':
    'Pak het stuur en parkeer zelf verder.',
  '핸들을 두 손으로 잡고 차선 안으로 달려 주세요. 졸리면 쉬었다 가세요.':
    'Houd het stuur met twee handen vast en blijf in je rijstrook. Neem pauze als je slaperig bent.',
  '앞차와 거리를 넉넉히 두고, 차와 주변에 이상이 없는지 살펴봐 주세요.':
    'Houd ruim afstand en controleer of alles goed is met de auto en eromheen.',
  '다친 사람이 있으면 119에 먼저 연락해 주세요. 움직일 수 있으면 안전한 곳으로 피해 주세요.':
    'Bel bij gewonden eerst 119. Ga naar een veilige plek als je je kunt verplaatsen.',
  '다친 사람이 없는지 먼저 살피고, 차를 점검받아 주세요.':
    'Controleer eerst of er niemand gewond is en laat daarna de auto nakijken.',
  '위험할 때 차가 대신 멈춰 주지 않으니 앞차와 거리를 더 두세요. 다음 주행에도 그대로면 서비스를 예약해 주세요.':
    'Bij gevaar stopt de auto niet voor je, dus houd meer afstand. Is het de volgende rit nog zo, maak dan een serviceafspraak.',
  '차선을 직접 잘 지켜 주세요. 보통 다음 주행 때 다시 켜집니다.':
    'Blijf zelf in je rijstrook. Meestal is het er de volgende rit weer.',
  '직접 운전해 주세요. 보통 다음 주행 때 돌아옵니다. 며칠째 그대로면 서비스를 예약해 주세요.':
    'Rijd zelf. Meestal werkt het de volgende rit weer. Duurt het dagen, maak dan een serviceafspraak.',
  '운전은 할 수 있습니다. 고치기 전에는 기능이 돌아오지 않으니 서비스를 예약해 주세요.':
    'Je kunt rijden. De functie werkt pas weer na reparatie, maak een serviceafspraak.',
  '지금은 쓸 수 없는 상태입니다. 직접 운전해 주세요.':
    'Dit kan nu niet worden gebruikt. Rijd zelf.',
  '차선 변경과 나들목은 직접 운전해 주세요.':
    'Wissel zelf van rijstrook en neem zelf de afritten.',
  '직접 핸들을 잡고 운전해 주세요. 계속되면 카메라가 가려졌는지 봐 주세요.':
    'Stuur en rijd zelf. Blijft het zo, kijk dan of een camera bedekt is.',
  '쓰려면 차를 세우고 차 화면의 오토파일럿 설정에서 켜 주세요.':
    'Zet de auto stil en zet het aan in de Autopilot-instellingen op het scherm.',
  '차를 세우고 차 화면의 오토파일럿 설정을 확인해 주세요.':
    'Zet de auto stil en controleer de Autopilot-instellingen op het scherm.',
  '핸들을 잡으라는 안내를 여러 번 놓쳤습니다. 직접 운전해 주세요.':
    'Je miste meerdere meldingen om het stuur vast te houden. Rijd zelf.',
  '핸들을 직접 잡고 속도를 줄여 주세요.':
    'Houd het stuur vast en ga langzamer rijden.',
  '핸들을 직접 잡고 속도를 줄여 주세요. 차를 세워 P로 바꾼 뒤에 다시 쓸 수 있습니다.':
    'Houd het stuur vast en ga langzamer rijden. Na stoppen in P kan het weer.',
  '자동 속도 조절(크루즈) 중에 페달을 밟으면 브레이크는 직접 밟아야 합니다. 맡기려면 발을 떼 주세요.':
    'Geef je gas tijdens cruisecontrol, dan moet je zelf remmen. Haal je voet weg om het de auto te laten doen.',
  '다시 출발하려면 가속 페달을 살짝 밟아 주세요.':
    'Trap licht op het gaspedaal om verder te rijden.',
  '안전벨트를 다시 매 주세요.':
    'Doe je gordel weer om.',
  '운전석 안전벨트를 맨 뒤 다시 켜 주세요.':
    'Doe de bestuurdersgordel om en zet het opnieuw aan.',
  '직접 페달을 밟아 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Bedien zelf de pedalen. Blijft het zo, maak dan een serviceafspraak.',
  '앞을 확인하고 직접 운전해 주세요.':
    'Kijk vooruit en rijd zelf.',
  '직접 운전하고, 차를 세운 뒤 앞 범퍼의 눈이나 흙을 닦아 주세요.':
    'Rijd zelf, stop daarna en veeg sneeuw of vuil van de voorbumper.',
  '직접 운전해 주세요. 차를 세운 뒤 앞유리 위쪽을 닦고 김이나 성에를 없애 주세요.':
    'Rijd zelf. Maak na het stoppen de voorruit bovenaan schoon en verwijder condens of ijs.',
  '비, 햇빛, 먼지 때문일 수 있고 대개 저절로 풀립니다. 계속되면 차를 세우고 카메라를 닦아 주세요.':
    'Regen, zon of stof kan de oorzaak zijn en meestal gaat het vanzelf over. Blijft het, stop dan en veeg de camera schoon.',
  '차선 보조 기능이 멈출 수 있으니 직접 운전해 주세요. 반복되면 서비스를 예약해 주세요.':
    'De rijstrookhulp kan stoppen, dus rijd zelf. Gebeurt het vaker, maak dan een serviceafspraak.',
  '카메라 앞 유리 안쪽은 직접 닦기 어렵습니다. 서비스에 청소를 예약해 주세요.':
    'De binnenkant van het glas voor de camera is moeilijk bereikbaar. Maak een afspraak om het te laten reinigen.',
  '평소처럼 직접 운전하면 저절로 끝납니다. 160km 넘게 달려도 그대로면 서비스를 예약해 주세요.':
    'Rijd gewoon door, dan is het vanzelf klaar. Is het na 160 km nog zo, maak dan een serviceafspraak.',
  '자동 속도 조절이 제한될 수 있습니다. 직접 운전하고 서비스를 예약해 주세요.':
    'De cruisecontrol kan beperkt zijn. Rijd zelf en maak een serviceafspraak.',
  '끝날 때까지 직접 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Rijd zelf tot het klaar is. Blijft het zo, maak dan een serviceafspraak.',
  '차선을 바꿀 때 고개를 돌려 옆을 직접 확인해 주세요.':
    'Kijk bij het wisselen van rijstrook zelf over je schouder.',
  '룸미러 위 카메라를 가린 물건이 없는지, 렌즈가 깨끗한지 봐 주세요.':
    'Controleer of niets de camera boven de spiegel bedekt en of de lens schoon is.',
  '춥거나 습한 날 카메라에 김이 서릴 수 있습니다. 서비스를 예약해 주세요.':
    'Op koude of vochtige dagen kan de camera beslaan. Maak een serviceafspraak.',
  '차를 세우고 번호판 위쪽 카메라를 부드러운 천으로 닦아 주세요.':
    'Stop en veeg de camera boven de kentekenplaat schoon met een zachte doek.',
  '차를 세우고 차 화면에서 퀴즈를 마쳐 주세요.':
    'Stop en maak de quiz op het scherm af.',
  '직접 운전해 주세요.':
    'Rijd zelf.',
  '따로 할 일은 없습니다.':
    'Je hoeft niets te doen.',
  '지도에서 차 위치가 틀릴 수 있습니다. 서비스를 예약해 주세요.':
    'De plek op de kaart kan verkeerd zijn. Maak een serviceafspraak.',
  '계속 쓰려면 테슬라 앱에서 구매해 주세요.':
    'Koop het in de Tesla-app om het te blijven gebruiken.',
  '졸리면 꼭 쉬었다 가세요. 계속되면 서비스를 예약해 주세요.':
    'Neem altijd pauze als je slaperig bent. Blijft het zo, maak dan een serviceafspraak.',
  '도로 표지판을 직접 확인해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Let zelf op de verkeersborden. Blijft het zo, maak dan een serviceafspraak.',
  '화면 대신 주변을 직접 확인하며 운전해 주세요.':
    'Kijk zelf om je heen in plaats van op het scherm.',
  '운전석 문 안쪽에 적힌 압력까지 공기를 넣어 주세요. 금방 또 낮아지면 바람이 새는지 점검받아 주세요.':
    'Pomp op tot de spanning die in het bestuurdersportier staat. Zakt die snel weer, laat de band dan op een lek controleren.',
  '펑크일 수 있습니다. 급하게 꺾거나 멈추지 말고 안전한 곳에 세운 뒤 타이어를 확인해 주세요.':
    'Het kan een lekke band zijn. Niet scherp sturen of remmen, stop veilig en controleer de banden.',
  '타이어가 식은 뒤 운전석 문 안쪽에 적힌 압력까지 공기를 빼 주세요.':
    'Laat bij koude banden lucht weglopen tot de spanning in het bestuurdersportier.',
  '바람이 빠져도 차가 알려 주지 못합니다. 타이어를 눈으로 살피고 서비스를 예약해 주세요.':
    'De auto kan luchtverlies niet melden. Bekijk de banden zelf en maak een serviceafspraak.',
  '빗길에 미끄러지기 쉽습니다. 앞뒤 타이어를 바꿔 끼우거나 새 타이어로 갈아 주세요.':
    'Op natte wegen glijd je snel weg. Wissel de banden of neem nieuwe.',
  '멈출 때 브레이크를 세게, 떼지 말고 계속 밟아 주세요. 계속되면 바로 점검받아 주세요.':
    'Trap hard op de rem en laat niet los om te stoppen. Blijft het zo, laat het dan meteen nakijken.',
  '두 손으로 힘주어 핸들을 돌려 안전한 곳에 세우고, 테슬라 서비스에 연락해 주세요.':
    'Stuur stevig met twee handen naar een veilige plek, stop en neem contact op met Tesla Service.',
  '속도를 줄이고 브레이크를 덜 쓰면서 식혀 주세요.':
    'Ga langzamer rijden en rem minder zodat ze afkoelen.',
  '급하게 돌거나 멈추지 말고 천천히 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Rijd rustig, zonder scherp te sturen of remmen. Blijft het zo, maak dan een serviceafspraak.',
  '젖은 길에서 급가속을 피해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Geef op natte wegen niet te veel gas. Blijft het zo, maak dan een serviceafspraak.',
  '눈길이나 진흙에서 빠져나온 뒤에는 차 화면에서 다시 켜 주세요.':
    'Zet het na de sneeuw of modder weer aan op het scherm.',
  '배터리가 가득 찼거나 차가울 때 흔한 일입니다. 브레이크를 더 써 주세요.':
    'Dit is normaal bij een volle of koude batterij. Gebruik de rem vaker.',
  '핸들을 바로 해도 차가 한쪽으로 쏠릴 수 있습니다. 바퀴 정렬을 점검받아 주세요.':
    'De auto kan naar één kant trekken met het stuur recht. Laat de wieluitlijning controleren.',
  '힘이 약할 수 있으니 여유 있게 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Het vermogen kan laag zijn, rijd met ruimte. Blijft het zo, maak dan een serviceafspraak.',
  '힘이 약할 수 있으니 여유 있게 운전하고 서비스를 예약해 주세요.':
    'Het vermogen kan laag zijn, rijd met ruimte en maak een serviceafspraak.',
  '안전한 곳에 세우고 비상등을 켠 뒤 테슬라 긴급출동을 불러 주세요.':
    'Stop op een veilige plek, zet de alarmlichten aan en bel de Tesla-pechhulp.',
  '바로 안전한 곳에 세우고 비상등을 켠 뒤 테슬라 긴급출동을 불러 주세요.':
    'Stop meteen op een veilige plek, zet de alarmlichten aan en bel de Tesla-pechhulp.',
  '속도가 잘 나지 않을 수 있으니 여유 있게 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'De auto trekt misschien traag op, rijd met ruimte. Blijft het zo, maak dan een serviceafspraak.',
  '가속이 평소와 다르면 안전한 곳에 세우고 서비스를 예약해 주세요.':
    'Voelt het optrekken anders dan normaal, stop dan veilig en maak een serviceafspraak.',
  '지금 괜찮아 보여도 다시 생길 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'Het lijkt nu goed, maar het kan terugkomen. Maak zo snel mogelijk een serviceafspraak.',
  '테슬라 앱에서 서비스를 예약해 주세요.':
    'Maak een serviceafspraak in de Tesla-app.',
  '계속되면 서비스를 예약해 주세요.':
    'Blijft het zo, maak dan een serviceafspraak.',
  '가까운 충전소에서 바로 충전해 주세요.':
    'Laad meteen op bij een lader in de buurt.',
  '목적지까지 간 뒤에는 더 운전하지 말고 바로 서비스를 예약해 주세요.':
    'Rijd na aankomst niet verder en maak meteen een serviceafspraak.',
  '안전하고 머물기 편한 곳에 세워 주세요. 알림이 계속되면 서비스를 예약해 주세요.':
    'Stop op een veilige plek waar je goed kunt wachten. Blijft de melding, maak dan een serviceafspraak.',
  '충전하지 말고 서비스를 예약해 주세요. 타는 냄새나 이상한 소리가 나면 차에서 떨어져 긴급출동을 불러 주세요.':
    'Laad niet en maak een serviceafspraak. Ruik je brand of hoor je rare geluiden, ga dan weg van de auto en bel de pechhulp.',
  '갈 수 있는 거리가 줄 수 있습니다. 서비스를 예약해 주세요.':
    'De actieradius kan korter zijn. Maak een serviceafspraak.',
  '운전은 할 수 있습니다. 배터리를 30% 이상으로 유지하고 곧 서비스를 예약해 주세요.':
    'Je kunt rijden. Houd de batterij boven 30% en maak snel een serviceafspraak.',
  '운전은 할 수 있지만 가속과 충전이 느려집니다. 30% 이상으로 유지하고 빨리 서비스를 예약해 주세요.':
    'Je kunt rijden, maar optrekken en laden gaan trager. Blijf boven 30% en maak snel een serviceafspraak.',
  '운전은 할 수 있습니다. 50% 아래로 내려갔을 때 충전하고 서비스를 예약해 주세요.':
    'Je kunt rijden. Laad op als de batterij onder 50% komt en maak een serviceafspraak.',
  '충전을 다시 시도하지 말고 서비스를 예약해 주세요. 타는 냄새가 나면 차에서 떨어져 긴급출동을 불러 주세요.':
    'Probeer niet opnieuw te laden en maak een serviceafspraak. Ruik je brand, ga dan weg van de auto en bel de pechhulp.',
  '잠시 뒤 브레이크를 밟고 다시 시도해 주세요. 그래도 안 되면 테슬라 서비스에 연락해 주세요.':
    'Wacht even, trap op de rem en probeer het opnieuw. Lukt het niet, neem dan contact op met Tesla Service.',
  '히터나 열선처럼 꼭 필요하지 않은 것은 끄고, 안전한 곳에 세운 뒤 바로 서비스를 예약해 주세요.':
    'Zet uit wat je niet nodig hebt, zoals de verwarming, stop veilig en maak meteen een serviceafspraak.',
  '히터나 화면 일부가 꺼질 수 있습니다. 차 화면에 다른 경고가 함께 떴는지 봐 주세요.':
    'De verwarming of delen van het scherm kunnen uitgaan. Kijk of er nog andere waarschuwingen staan.',
  '히터나 열선처럼 꼭 필요하지 않은 것은 끄고 바로 서비스를 예약해 주세요.':
    'Zet uit wat je niet nodig hebt, zoals de verwarming, en maak meteen een serviceafspraak.',
  '그대로 두면 차가 켜지지 않을 수 있습니다. 테슬라 앱에서 교체를 예약해 주세요.':
    'Anders gaat de auto misschien niet meer aan. Plan de vervanging in de Tesla-app.',
  '전기 장치에 문제가 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'Er is een elektrisch probleem. Maak zo snel mogelijk een serviceafspraak.',
  '세워 둔 동안 배터리가 더 빨리 줄 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'De batterij kan bij parkeren sneller leeglopen. Maak zo snel mogelijk een serviceafspraak.',
  '히터와 에어컨이 약해질 수 있습니다. 직접 채우지 말고 서비스를 예약해 주세요.':
    'Verwarming en airco kunnen zwakker worden. Vul niet zelf bij en maak een serviceafspraak.',
  '커넥터를 뺐다가 끝까지 다시 꽂아 주세요. 안 되면 다른 충전기를 써 주세요.':
    'Haal de stekker eruit en duw hem er weer helemaal in. Lukt het niet, gebruik dan een andere lader.',
  '충전기가 켜져 있는지 보고 커넥터를 다시 꽂아 주세요. 안 되면 다른 충전기를 써 주세요.':
    'Controleer of de lader aan is en steek de stekker er opnieuw in. Lukt het niet, gebruik dan een andere lader.',
  '카드를 대거나 충전 앱에서 시작을 눌러야 할 수 있습니다. 충전기 화면의 안내를 따라 주세요.':
    'Misschien moet je een pas aanbieden of starten in de laadapp. Volg het scherm van de lader.',
  '카드나 충전 앱으로 충전을 시작해 주세요.':
    'Start het laden met een pas of de laadapp.',
  '충전기 전원을 확인하거나 다른 충전기를 써 주세요.':
    'Controleer of de lader stroom heeft of gebruik een andere.',
  '커넥터를 끝까지 밀어 넣어 주세요. 충전구에 이물질이 없는지도 봐 주세요.':
    'Duw de stekker er helemaal in. Kijk ook of er vuil in de laadpoort zit.',
  '다시 충전하려면 커넥터를 꽂아 주세요. 뺄 때는 충전을 먼저 멈춰 주세요.':
    'Steek de stekker erin om weer te laden. Stop eerst het laden voor je hem eruit haalt.',
  '기다리면 됩니다. 급하면 커넥터를 뺐다가 다시 꽂아 주세요.':
    'Wachten is genoeg. Heb je haast, haal de stekker er dan uit en steek hem er weer in.',
  '충전기 화면을 확인하고 다른 충전기를 써 주세요.':
    'Kijk op het scherm van de lader en gebruik een andere.',
  '충전을 완전히 멈춘 뒤에 어댑터를 빼 주세요. 이 어댑터는 다시 쓰지 마세요.':
    'Stop het laden helemaal voor je de adapter eruit haalt. Gebruik deze adapter niet meer.',
  '슈퍼차저는 쓸 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'Superchargers kun je blijven gebruiken. Maak zo snel mogelijk een serviceafspraak.',
  '차 화면에서 잠금을 다시 풀어 주세요. 그래도 안 빠지면 트렁크 안쪽의 충전구 수동 해제 끈을 당겨 주세요.':
    'Ontgrendel opnieuw op het scherm. Lukt het niet, trek dan aan de handmatige ontgrendeling van de laadpoort in de kofferbak.',
  '테슬라 앱에서 성에 제거를 켜고 잠시 뒤 다시 빼 주세요.':
    'Zet ontdooien aan in de Tesla-app, wacht even en probeer het opnieuw.',
  '테슬라 앱에서 성에 제거를 켜고 커넥터를 다시 꽂아 주세요.':
    'Zet ontdooien aan in de Tesla-app en steek de stekker er opnieuw in.',
  '덮개를 닫았다가 다시 열어 주세요. 반복되면 서비스를 예약해 주세요.':
    'Sluit het klepje en open het opnieuw. Gebeurt het vaker, maak dan een serviceafspraak.',
  '차 화면이나 테슬라 앱에서 열어 주세요.':
    'Open het via het scherm of de Tesla-app.',
  '다른 콘센트나 다른 충전소를 써 주세요.':
    'Gebruik een ander stopcontact of laadstation.',
  '커넥터를 뺐다가 다른 곳에서 충전해 주세요. 여러 곳에서 그러면 서비스를 예약해 주세요.':
    'Haal de stekker eruit en laad ergens anders. Gebeurt het op meer plekken, maak dan een serviceafspraak.',
  '충전기와 차단기가 내려가지 않았는지 확인해 주세요.':
    'Controleer of de lader en de zekering niet zijn uitgevallen.',
  '연장선을 쓰고 있다면 빼 주세요. 계속되면 전기 기술자에게 배선 점검을 맡겨 주세요.':
    'Gebruik je een verlengsnoer, haal dat dan weg. Blijft het zo, laat de bedrading dan controleren door een elektricien.',
  '급하면 다른 충전기를 써 주세요.':
    'Gebruik een andere lader als je haast hebt.',
  '콘센트나 충전기 배선이 헐거울 수 있습니다. 전기 기술자에게 점검을 맡겨 주세요.':
    'De bedrading van het stopcontact of de lader zit misschien los. Laat een elektricien ernaar kijken.',
  '이 콘센트나 충전기를 쓰지 말고 전기 기술자에게 점검을 맡겨 주세요.':
    'Gebruik dit stopcontact of deze lader niet en laat een elektricien ernaar kijken.',
  '식은 뒤 커넥터와 충전구에 이물질이나 물기가 없는지 보고 다시 꽂아 주세요.':
    'Controleer na het afkoelen of stekker en laadpoort schoon en droog zijn en steek hem er weer in.',
  '커넥터와 충전구에 이물질이나 물기가 없는지 봐 주세요.':
    'Controleer of stekker en laadpoort schoon en droog zijn.',
  '감전을 막으려고 멈춘 것입니다. 다른 곳에서 충전하고 전기 기술자에게 접지 점검을 맡겨 주세요.':
    'Gestopt om een schok te voorkomen. Laad ergens anders en laat een elektricien de aarding controleren.',
  '커넥터가 젖거나 상하지 않았는지 보고 다시 꽂아 주세요. 반복되면 쓰지 말고 점검받아 주세요.':
    'Controleer of de stekker niet nat of kapot is en steek hem er weer in. Gebeurt het vaker, gebruik hem dan niet en laat hem nakijken.',
  '커넥터를 빼고 충전기 차단기를 껐다가 켜 주세요. 그래도 안 되면 충전기 점검을 맡겨 주세요.':
    'Haal de stekker eruit en zet de zekering van de lader uit en aan. Lukt het niet, laat de lader dan nakijken.',
  '차 화면에서 충전 전류를 낮추고 다시 꽂아 주세요.':
    'Verlaag de laadstroom op het scherm en steek de stekker er weer in.',
  '다른 곳에서 충전하고 전기 기술자에게 점검을 맡겨 주세요.':
    'Laad ergens anders en laat een elektricien ernaar kijken.',
  '충전기를 설치한 곳이나 관리실에 점검을 맡겨 주세요.':
    'Vraag de installateur of beheerder om de lader na te kijken.',
  '충전기가 식은 뒤 다시 시도해 주세요. 반복되면 충전기 점검을 맡겨 주세요.':
    'Probeer het opnieuw als de lader is afgekoeld. Gebeurt het vaker, laat hem dan nakijken.',
  '그늘에서 식힌 뒤 다시 꽂아 주세요. 반복되면 서비스를 예약해 주세요.':
    'Laat hem in de schaduw afkoelen en sluit hem weer aan. Gebeurt het vaker, maak dan een serviceafspraak.',
  '충전기를 덮은 물건을 치우고 햇볕을 피해 주세요.':
    'Haal weg wat de lader bedekt en vermijd direct zonlicht.',
  '식힌 뒤 어댑터를 끝까지 다시 끼워 주세요. 반복되면 서비스를 예약해 주세요.':
    'Laat hem afkoelen en duw de adapter er helemaal in. Gebeurt het vaker, maak dan een serviceafspraak.',
  '어댑터를 뺐다가 끝까지 다시 끼워 주세요.':
    'Haal de adapter eruit en duw hem er weer helemaal in.',
  '시동을 끄면 다시 출발하지 못할 수 있습니다. 폰이나 카드 키가 차 안에 있는지 확인해 주세요.':
    'Zet je de auto uit, dan start hij misschien niet meer. Controleer of je telefoon of sleutelkaart in de auto ligt.',
  '키 배터리를 바꾸거나 충전해 주세요. 카드 키도 챙겨 두세요.':
    'Vervang of laad de batterij van de sleutel. Neem ook je sleutelkaart mee.',
  '10분 뒤 지워집니다. 계속 쓰려면 키를 다시 등록해 주세요.':
    'Hij wordt over 10 minuten gewist. Registreer de sleutel opnieuw om hem te blijven gebruiken.',
  '폰의 블루투스가 켜져 있는지 보고, 안 되면 카드 키를 써 주세요.':
    'Controleer of bluetooth op je telefoon aanstaat. Gebruik anders je sleutelkaart.',
  '새 영상이 저장되지 않을 수 있습니다. 차 화면에서 오래된 영상을 지우거나 더 큰 USB로 바꿔 주세요.':
    'Nieuwe beelden worden misschien niet bewaard. Wis oude op het scherm of gebruik een grotere usb-stick.',
  '영상이 저장되지 않습니다. USB를 다시 꽂고, 그래도 안 되면 차 화면에서 포맷하거나 새것으로 바꿔 주세요. 포맷하면 영상이 지워집니다.':
    'Beelden worden niet bewaard. Steek de usb-stick er opnieuw in, formatteer hem anders op het scherm of vervang hem. Formatteren wist de beelden.',
  '더 빠른 USB로 바꾸고 글로브박스 안의 단자에 꽂아 주세요.':
    'Gebruik een snellere usb-stick in de poort van het dashboardkastje.',
  '차 화면이 꺼졌다 켜질 수 있습니다. USB 기기를 빼 주세요.':
    'Het scherm kan uit- en aangaan. Haal het usb-apparaat eruit.',
  '뺐다가 다시 꽂아 주세요. 안 되면 다른 USB를 써 주세요.':
    'Haal het eruit en steek het er weer in. Gebruik anders een ander usb-apparaat.',
  '차를 세우고 핸들의 양쪽 휠을 함께 길게 눌러 화면을 다시 켜 주세요.':
    'Stop en houd beide wieltjes op het stuur lang ingedrukt om het scherm opnieuw te starten.',
  '와이파이에 연결해 지도를 새로 받아 주세요.':
    'Maak verbinding met wifi en download de kaart opnieuw.',
  '사유지에서만 쓸 수 있는 기능입니다.':
    'Deze functie werkt alleen op privéterrein.',
  '통신이 되는 지역으로 돌아오면 다시 연결됩니다.':
    'Zodra je weer bereik hebt, komt de verbinding terug.',
  '사고가 나면 폰으로 직접 119에 전화해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Bel bij een ongeluk met je telefoon 119. Blijft het zo, maak dan een serviceafspraak.',
  '잠시 기다려 주세요.':
    'Wacht even.',
  '따로 할 일은 없습니다. 하루가 지나도 그대로면 테슬라에 문의해 주세요.':
    'Je hoeft niets te doen. Is het er na een dag nog, neem dan contact op met Tesla.',
  '실내등 근처에 붙이거나 걸어 둔 물건을 치워 주세요.':
    'Haal weg wat bij de binnenverlichting is geplakt of opgehangen.',
  '같은 이상이 {days}일 나타났습니다':
    'Hetzelfde probleem kwam op {days} dagen voor',
  '{fault}. 날짜와 횟수를 보증 지킴이에 모아 두었습니다. 그대로 서비스에 보낼 수 있습니다.':
    '{fault}. De datums en aantallen staan bij elkaar in Garantiebewaker, klaar om naar de service te sturen.',
  '새 차 교환·환불 기간이 곧 끝납니다':
    'De periode voor omruil of terugbetaling van de nieuwe auto loopt bijna af',
  '기본 보증이 곧 끝납니다':
    'De basisgarantie loopt bijna af',
  '배터리와 모터 보증이 곧 끝납니다':
    'De garantie op batterij en motoren loopt bijna af',
  '지금처럼 타면 {date}에 끝납니다. 불편한 곳이 있으면 그 전에 서비스에 접수해 주세요.':
    'In je huidige tempo loopt die af op {date}. Meld wat je stoort vóór die tijd bij de service.',
  '수리 기간이 모두 합쳐 30일을 넘었습니다':
    'De reparaties duurden samen meer dan 30 dagen',
  '{fault}: 교환이나 환불을 신청할 수 있는 조건일 수 있습니다. 보증 지킴이에서 확인해 주세요.':
    '{fault}: mogelijk voldoe je aan de voorwaarden voor omruil of terugbetaling. Kijk in Garantiebewaker.',
  '티맵을 켜고 출발하세요':
    'Open TMAP voordat je vertrekt',
  '네이버지도를 켜고 출발하세요':
    'Open Naver Map voordat je vertrekt',
  '누르면 {place}까지 길 안내가 열립니다. 보험 할인에 필요한 500km 중 약 {km}km를 달렸습니다.':
    'Tik voor de route naar: {place}. Je hebt ongeveer {km} van de 500 km gereden die nodig zijn voor de verzekeringskorting.',
  '차에 찍은 목적지':
    'bestemming die in de auto is ingesteld',
  '보험 할인에 필요한 거리를 채운 것 같습니다':
    'Je hebt waarschijnlijk genoeg gereden voor de verzekeringskorting',
  '내비 앱에서 운전점수와 거리를 확인하고 보험료 지킴이에 적어 주세요.':
    'Bekijk je rijscore en afstand in de navigatie-app en vul ze in bij Verzekeringswacht.',
  '자동차보험 만기가 {days}일 남았습니다':
    'Je autoverzekering loopt over {days} dagen af',
  '점수와 거리를 채웠습니다. 갱신 견적을 받을 때 안전운전 할인을 꼭 넣으세요.':
    'Je score en afstand zijn genoeg. Zet de korting voor veilig rijden zeker in je verlengingsofferte.',
  '안전운전 할인에 필요한 거리가 약 {km}km 남았습니다. 갱신 전까지 내비 앱을 켜고 달려 주세요.':
    'Nog ongeveer {km} km voor de korting voor veilig rijden. Houd de navigatie-app aan tot je verlengt.',
  '내비 앱에서 운전점수와 거리를 확인하고, 갱신 견적에 안전운전 할인을 넣으세요.':
    'Bekijk je rijscore en afstand in de navigatie-app en zet de korting voor veilig rijden in je verlengingsofferte.',
};
