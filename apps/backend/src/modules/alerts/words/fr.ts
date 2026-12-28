import type { AlertWords } from './index';

export const words: AlertWords = {
  '차에서 보낸 알림':
    'Alerte de la voiture',
  '아직 쉬운 설명이 없는 알림입니다. 차 화면에 안내가 떠 있으면 그대로 따라 주세요. 반복되면 테슬라 서비스에 이 코드를 알려 주세요: {code}':
    'Il n\'y a pas encore d\'explication simple pour cette alerte. Si l\'écran de la voiture affiche des consignes, suivez-les. Si elle revient, donnez ce code au service Tesla : {code}',
  '없음':
    'aucun',
  '지금은 해제된 알림입니다.':
    'Cette alerte n\'est plus active.',
  '차에 떠 있는 알림입니다.':
    'Cette alerte est affichée dans la voiture.',
  '주차 중에 배터리가 빨리 줄었습니다':
    'La batterie a vite baissé en stationnement',
  '주차 중 {hours}시간 동안 배터리가 {pct}% 줄었습니다(시간당 {rate}%).':
    'La batterie a baissé de {pct} % en {hours} heures de stationnement ({rate} % par heure).',
  '감시 모드가 평소보다 배터리를 많이 쓰고 있습니다. 필요 없으면 꺼 주세요.':
    'Le mode Sentinelle consomme plus que d\'habitude. Désactivez-le si vous n\'en avez pas besoin.',
  '감시 모드나 실내 과열 방지가 켜져 있는지 확인해 주세요. 차를 자주 확인하는 다른 앱도 배터리를 줄입니다.':
    'Vérifiez si le mode Sentinelle ou la protection contre la surchauffe est activé. D\'autres applications qui interrogent souvent la voiture vident aussi la batterie.',
  '충전기가 꽂혀 있지 않습니다':
    'La voiture n\'est pas branchée',
  '{place}에 주차 중이고 배터리가 {soc}%입니다. 충전기를 꽂아 주세요.':
    'Voiture garée ici : {place}. Batterie à {soc} %. Branchez le chargeur.',
  '충전 구역 제한 시간이 지났습니다':
    'La durée autorisée sur la place de recharge est dépassée',
  '{time}까지 차를 옮기세요':
    'Déplacez la voiture avant : {time}',
  '급속 충전 구역에는 1시간까지 세울 수 있습니다.':
    'Vous pouvez rester 1 heure au plus sur une place de recharge rapide.',
  '완속 충전 구역에는 14시간까지 세울 수 있습니다.':
    'Vous pouvez rester 14 heures au plus sur une place de recharge lente.',
  '지금 옮기지 않으면 과태료 10만 원이 나올 수 있습니다.':
    'Sans la déplacer maintenant, vous risquez une amende de 100 000 ₩.',
  '충전이 끝났어도 그대로 두면 과태료 10만 원이 나올 수 있습니다.':
    'Même la recharge finie, la laisser là peut coûter une amende de 100 000 ₩.',
  '정비를 맡긴 차가 움직였습니다':
    'La voiture confiée au garage a bougé',
  '최근 30분 사이에 300m 넘게 이동했습니다. 시험 운전인지 정비소에 확인해 주세요.':
    'Elle a parcouru plus de 300 m au cours des 30 dernières minutes. Demandez au garage s\'il s\'agissait d\'un essai.',
  '운전석 문이 열린 채 기어가 들어갔습니다':
    'Rapport engagé avec la porte conducteur ouverte',
  '문이 열린 채 기어가 들어갔습니다':
    'Rapport engagé avec une porte ouverte',
  '트렁크가 열린 채 기어가 들어갔습니다':
    'Rapport engagé avec le coffre ouvert',
  '앞 트렁크가 열려 있었습니다':
    'Le coffre avant était ouvert',
  '전조등을 켠 채 운전석 문을 열었습니다':
    'Porte conducteur ouverte avec les phares allumés',
  '뒷좌석 안전벨트가 풀려 있습니다':
    'Une ceinture arrière n\'est pas attachée',
  '차가 구르지 않게 스스로 P로 바꿨습니다':
    'La voiture est passée seule en P pour ne pas rouler',
  'P나 N에서 가속 페달을 밟았습니다':
    'Accélérateur enfoncé en P ou N',
  '가속 페달을 밟은 채 기어를 바꾸려 했습니다':
    'Changement de rapport tenté avec l\'accélérateur enfoncé',
  '브레이크를 밟아야 기어가 바뀝니다':
    'Il faut freiner pour changer de rapport',
  '달리는 중이라 기어를 바꾸지 못했습니다':
    'Changement de rapport impossible en roulant',
  '기어를 바꾸는 중에 P 버튼이 눌렸습니다':
    'Bouton P enfoncé pendant le changement de rapport',
  'N으로 바꾸려면 조금 더 길게 눌러야 합니다':
    'Appuyez un peu plus longtemps pour passer en N',
  '브레이크와 가속 페달을 함께 밟았습니다':
    'Frein et accélérateur enfoncés ensemble',
  '가속 페달을 잘못 밟은 것으로 보여 힘을 줄였습니다':
    'Puissance réduite, appui sur l\'accélérateur sans doute involontaire',
  '페달을 잘못 밟은 것으로 보여 차가 멈췄습니다':
    'Voiture arrêtée, appui sur la pédale sans doute involontaire',
  '충전 케이블이 꽂혀 있어 출발할 수 없습니다':
    'Départ impossible, le câble de recharge est branché',
  '아직 출발할 준비가 되지 않았습니다':
    'La voiture n\'est pas encore prête à partir',
  '문이나 트렁크가 열려 있어 천천히만 움직입니다':
    'Porte ou coffre ouvert, la voiture avance lentement',
  '오래 멈춰 있어 P로 바뀌었습니다':
    'Passage en P après un long arrêt',
  '차가 멈춤 상태를 유지하고 있습니다':
    'La voiture se maintient à l\'arrêt',
  '멈춘 차를 자동으로 잡아 주지 못합니다':
    'La voiture ne peut pas se maintenir seule à l\'arrêt',
  '주차 브레이크에 문제가 있습니다':
    'Problème de frein de stationnement',
  '자동 주차가 중간에 멈췄습니다':
    'Le stationnement automatique s\'est interrompu',
  '차선을 벗어나려 해서 차가 경고했습니다':
    'La voiture vous a averti d\'une sortie de voie',
  '부딪힐 위험이 있어 차가 스스로 브레이크를 밟았습니다':
    'La voiture a freiné seule face à un risque de collision',
  '충돌 뒤 두 번째 사고를 막으려고 차가 멈췄습니다':
    'La voiture s\'est arrêtée après le choc pour en éviter un second',
  '충돌할 때 가속 페달이 깊게 밟혀 있었습니다':
    'L\'accélérateur était fortement enfoncé lors du choc',
  '자동 긴급 제동을 지금 쓸 수 없습니다':
    'Freinage d\'urgence automatique indisponible pour le moment',
  '차선 이탈을 막아 주는 기능이 잠시 꺼졌습니다':
    'Prévention de sortie de voie désactivée temporairement',
  '자율주행 보조 기능 일부를 잠시 쓸 수 없습니다':
    'Certaines aides à la conduite sont temporairement indisponibles',
  '부품 문제로 자율주행 보조 기능을 쓸 수 없습니다':
    'Aide à la conduite indisponible à cause d\'une pièce défectueuse',
  '자율주행 보조를 켜지 못했습니다':
    'L\'aide à la conduite n\'a pas pu être activée',
  '길 안내에 맞춰 달리는 기능을 잠시 쓸 수 없습니다':
    'Navigation en Autopilot temporairement indisponible',
  '핸들 자동 조작을 잠시 쓸 수 없습니다':
    'Direction assistée automatique temporairement indisponible',
  '핸들 자동 조작이 설정에서 꺼져 있습니다':
    'La direction assistée automatique est désactivée dans les réglages',
  '지금 설정으로는 자율주행 보조를 켤 수 없습니다':
    'Aide à la conduite impossible avec les réglages actuels',
  '이번 주행에서는 자동 차선 변경을 쓸 수 없습니다':
    'Changement de voie automatique indisponible pour ce trajet',
  '너무 빨라서 핸들 자동 조작이 꺼졌습니다':
    'Direction assistée automatique coupée, vitesse trop élevée',
  '가속 페달을 밟고 있어 차가 스스로 멈추지 않습니다':
    'La voiture ne freine pas seule tant que vous accélérez',
  '자동 속도 조절이 멈춰서 기다리고 있습니다':
    'Le régulateur s\'est arrêté et attend',
  '안전벨트가 풀려 차가 속도를 줄였습니다':
    'Ceinture détachée, la voiture a ralenti',
  '안전벨트를 매야 자동 속도 조절을 쓸 수 있습니다':
    'Attachez la ceinture pour utiliser le régulateur',
  '자동 속도 조절(크루즈)을 쓸 수 없습니다':
    'Régulateur de vitesse indisponible',
  '앞에 물체가 있어 자동 속도 조절을 켜지 못했습니다':
    'Régulateur impossible à activer, obstacle devant',
  '앞쪽 센서가 가려져 자동 속도 조절이 제한됩니다':
    'Régulateur limité, capteur avant masqué',
  '앞 카메라가 잘 보이지 않습니다':
    'La caméra avant voit mal',
  '카메라가 가려져 있습니다':
    'Une caméra est masquée',
  '카메라 화면이 끊겼습니다':
    'L\'image de la caméra a été perdue',
  '앞유리 안쪽이 더러워 앞 카메라가 흐립니다':
    'Pare-brise sale à l\'intérieur, caméra avant floue',
  '카메라가 자리를 맞추는 중입니다':
    'Les caméras sont en cours d\'étalonnage',
  '앞 카메라 각도가 틀어져 있습니다':
    'La caméra avant est mal orientée',
  '자율주행 보조가 점검 상태에 있습니다':
    'Aide à la conduite en mode entretien',
  '옆 사각지대 경고를 잠시 쓸 수 없습니다':
    'Alerte d\'angle mort temporairement indisponible',
  '실내 카메라가 운전자를 잘 보지 못합니다':
    'La caméra intérieure voit mal le conducteur',
  '앞 카메라의 열선이 고장 났습니다':
    'Le chauffage de la caméra avant est en panne',
  '후방 카메라가 가려져 있습니다':
    'La caméra arrière est masquée',
  '자율주행 보조를 쓰려면 안내 퀴즈를 풀어야 합니다':
    'Terminez le quiz pour utiliser l\'aide à la conduite',
  '이 지역에서는 자율주행 보조를 쓸 수 없습니다':
    'Aide à la conduite inutilisable dans cette région',
  '차가 켠 방향지시등을 직접 껐습니다':
    'Vous avez coupé un clignotant activé par la voiture',
  'GPS 안테나 연결이 끊겼습니다':
    'Antenne GPS déconnectée',
  '오토파일럿 체험 기간이 끝났습니다':
    'L\'essai d\'Autopilot est terminé',
  '졸음운전 경고가 작동하지 않습니다':
    'L\'alerte de somnolence ne fonctionne pas',
  '제한 속도 안내가 제대로 작동하지 않습니다':
    'L\'affichage des limites de vitesse fonctionne mal',
  '화면에 주변 차와 차선이 보이지 않을 수 있습니다':
    'Voitures et voies peuvent manquer à l\'écran',
  '타이어 공기압이 낮습니다':
    'Pression des pneus basse',
  '타이어 바람이 많이 빠졌습니다':
    'Un pneu a perdu beaucoup d\'air',
  '타이어 공기압이 너무 높습니다':
    'Pression des pneus trop élevée',
  '타이어 공기압을 재지 못하고 있습니다':
    'La pression des pneus ne peut pas être mesurée',
  '뒤 타이어가 많이 닳았습니다':
    'Les pneus arrière sont très usés',
  '브레이크가 약해져 차가 돕고 있습니다':
    'Freinage affaibli, la voiture vous aide',
  '핸들이 무거워질 수 있습니다':
    'La direction peut devenir lourde',
  '브레이크가 너무 뜨겁습니다':
    'Les freins sont trop chauds',
  '미끄럼을 막아 주는 기능을 쓸 수 없습니다':
    'Contrôle de stabilité indisponible',
  '바퀴 헛돎을 막는 기능이 약해졌습니다':
    'Antipatinage réduit',
  '바퀴 헛돎을 막는 기능이 꺼져 있습니다':
    'Antipatinage désactivé',
  '발을 떼도 평소만큼 속도가 줄지 않습니다':
    'La voiture ralentit moins que d\'habitude au lever de pied',
  '바퀴가 똑바로 맞춰져 있지 않습니다':
    'Les roues ne sont pas alignées',
  '앞 모터가 꺼졌지만 달릴 수 있습니다':
    'Moteur avant arrêté, la voiture peut encore rouler',
  '뒤 모터가 꺼졌습니다':
    'Le moteur arrière est arrêté',
  '모터가 모두 꺼져 달릴 수 없습니다':
    'Tous les moteurs sont arrêtés, conduite impossible',
  '차가 곧 꺼집니다':
    'La voiture va bientôt s\'éteindre',
  '차가 스스로를 보호하려고 힘을 줄였습니다':
    'La voiture a réduit sa puissance pour se protéger',
  '가속 페달 센서에 문제가 있습니다':
    'Problème du capteur d\'accélérateur',
  '구동 장치에 문제가 발견됐습니다':
    'Problème détecté dans la transmission',
  '기어 오일을 갈 때가 됐습니다':
    'L\'huile de transmission doit être changée',
  '주행거리 숫자가 틀릴 수 있습니다':
    'Le kilométrage peut être faux',
  '배터리가 거의 없습니다':
    'La batterie est presque vide',
  '힘이 줄었고, 세우면 다시 출발하지 못할 수 있습니다':
    'Puissance réduite, la voiture risque de ne pas repartir après un arrêt',
  '차를 세우면 다시 출발하지 못할 수 있습니다':
    'La voiture risque de ne pas repartir après un arrêt',
  '예전만큼 충전되지 않을 수 있습니다':
    'La batterie se rechargera peut-être moins qu\'avant',
  '배터리 성능이 떨어졌습니다':
    'Les performances de la batterie ont baissé',
  '배터리를 점검받아야 합니다':
    'La batterie doit être contrôlée',
  '배터리를 끝까지 채울 수 없습니다':
    'La batterie ne peut pas être chargée entièrement',
  '차에 문제가 있어 충전할 수 없습니다':
    'Recharge impossible à cause d\'un défaut de la voiture',
  '출발에 필요한 전기가 준비되지 않았습니다':
    'L\'énergie nécessaire au départ n\'est pas prête',
  '전기가 부족해 차가 갑자기 멈출 수 있습니다':
    'La voiture peut s\'arrêter soudainement, énergie insuffisante',
  '전기를 아끼려고 일부 기능이 꺼졌습니다':
    'Certaines fonctions sont coupées pour économiser l\'énergie',
  '전기가 부족해 일부 기능이 꺼졌습니다':
    'Certaines fonctions sont coupées, énergie insuffisante',
  '보조 배터리를 바꿀 때가 됐습니다':
    'La batterie basse tension doit être remplacée',
  '차가 다시 켜지지 않을 수 있습니다':
    'La voiture risque de ne plus s\'allumer',
  '전기 장치 문제로 운전할 수 없습니다':
    'Conduite impossible à cause d\'un défaut électrique',
  '소프트웨어가 맞지 않아 운전과 충전을 할 수 없습니다':
    'Logiciel incompatible, conduite et recharge impossibles',
  '예비 전원을 쓸 수 없습니다':
    'Alimentation de secours indisponible',
  '냉각수가 부족합니다':
    'Niveau de liquide de refroidissement bas',
  '차가 충전기를 알아보지 못했습니다':
    'La voiture n\'a pas reconnu la borne',
  '차와 충전기의 연결이 끊겼습니다':
    'Liaison entre la voiture et la borne perdue',
  '충전기가 아직 시작하지 않았습니다':
    'La borne n\'a pas encore démarré',
  '충전기의 자동 결제 확인이 되지 않았습니다':
    'Paiement automatique non confirmé par la borne',
  '충전기에서 전기가 나오지 않습니다':
    'La borne ne fournit pas de courant',
  '충전 커넥터가 제대로 잠기지 않았습니다':
    'Le connecteur de recharge n\'est pas bien verrouillé',
  '충전 중에 커넥터가 빠졌습니다':
    'Le connecteur s\'est retiré pendant la recharge',
  '완속 충전이 멈춰 차가 곧 다시 시도합니다':
    'Recharge AC arrêtée, la voiture va réessayer',
  '커넥터가 덜 꽂혀 충전되지 않습니다':
    'Connecteur mal enfoncé, pas de recharge',
  '충전기가 고장을 알려 왔습니다':
    'La borne signale une panne',
  '충전 어댑터가 위험합니다':
    'L\'adaptateur de recharge est dangereux',
  '충전구에 문제가 있어 완속 충전이 안 될 수 있습니다':
    'Recharge AC peut-être impossible, problème de port de recharge',
  '충전 커넥터가 빠지지 않습니다':
    'Le connecteur de recharge ne sort pas',
  '충전구가 얼어 커넥터가 빠지지 않을 수 있습니다':
    'Port de recharge gelé, le connecteur peut rester bloqué',
  '충전구가 얼어 충전이 느립니다':
    'Port de recharge gelé, recharge lente',
  '충전구 덮개가 제대로 움직이지 않을 수 있습니다':
    'La trappe de recharge peut mal bouger',
  '충전구 덮개를 눌러도 열리지 않을 수 있습니다':
    'La trappe de recharge peut ne pas s\'ouvrir en appuyant',
  '이곳의 전기가 고르지 않아 충전이 어렵습니다':
    'Le courant est instable ici, recharge difficile',
  '완속 충전이 제한되고 있습니다':
    'La recharge AC est limitée',
  '충전 중에 전기가 끊겼습니다':
    'Coupure de courant pendant la recharge',
  '전기가 약해 충전 속도를 줄였습니다':
    'Courant faible, recharge ralentie',
  '전기가 약해 충전이 멈췄습니다':
    'Courant faible, recharge arrêtée',
  '충전기 전기가 일부만 들어와 충전이 느립니다':
    'La borne reçoit peu de courant, recharge lente',
  '벽 쪽 배선이 뜨거워 충전 속도를 줄였습니다':
    'Câblage mural chaud, recharge ralentie',
  '벽 쪽 배선이 뜨거워 충전을 멈췄습니다':
    'Câblage mural chaud, recharge arrêtée',
  '충전 커넥터가 뜨거워 충전을 멈췄습니다':
    'Connecteur chaud, recharge arrêtée',
  '충전 커넥터가 뜨거워 충전 속도를 줄였습니다':
    'Connecteur chaud, recharge ralentie',
  '콘센트나 충전기 접지가 안 돼 충전하지 못합니다':
    'Prise ou borne sans mise à la terre, recharge impossible',
  '누전 차단기가 작동해 충전이 멈췄습니다':
    'Disjoncteur différentiel déclenché, recharge arrêtée',
  '벽걸이 충전기에 문제가 있어 충전되지 않습니다':
    'Problème de borne murale, pas de recharge',
  '전기가 너무 많이 흘러 충전이 멈췄습니다':
    'Courant trop élevé, recharge arrêtée',
  '전압이 너무 높아 충전되지 않습니다':
    'Tension trop élevée pour recharger',
  '전압이 너무 낮아 충전되지 않습니다':
    'Tension trop basse pour recharger',
  '벽걸이 충전기 설치가 잘못돼 충전되지 않습니다':
    'Borne murale mal installée, recharge impossible',
  '벽걸이 충전기가 뜨거워 충전을 멈췄습니다':
    'Borne murale chaude, recharge arrêtée',
  '휴대용 충전기가 뜨거워 충전을 멈췄습니다':
    'Chargeur mobile chaud, recharge arrêtée',
  '휴대용 충전기가 뜨거워 충전 속도를 줄였습니다':
    'Chargeur mobile chaud, recharge ralentie',
  '휴대용 충전기의 어댑터 연결부가 뜨겁습니다':
    'La prise d\'adaptateur du chargeur mobile est chaude',
  '휴대용 충전기 어댑터가 덜 끼워져 충전이 느립니다':
    'Adaptateur du chargeur mobile mal enfoncé, recharge lente',
  '주행 중에 차 키를 찾지 못했습니다':
    'Clé introuvable pendant le trajet',
  '차 키의 배터리가 얼마 남지 않았습니다':
    'La pile de la clé est faible',
  '등록된 차 키 하나가 곧 만료됩니다':
    'Une clé enregistrée expire bientôt',
  '폰 키 연결이 끊겼습니다':
    'La clé du téléphone s\'est déconnectée',
  '블랙박스 저장 공간이 부족합니다':
    'L\'espace de la dashcam est presque plein',
  '블랙박스 USB를 읽지 못합니다':
    'La clé USB de la dashcam est illisible',
  '블랙박스 USB가 느려 영상이 빠질 수 있습니다':
    'La clé USB de la dashcam est lente, des vidéos peuvent manquer',
  '꽂혀 있는 USB 기기에 문제가 있습니다':
    'Problème avec un appareil USB branché',
  '꽂은 USB 기기를 읽지 못합니다':
    'L\'appareil USB branché est illisible',
  '차 화면 터치에 문제가 있습니다':
    'Problème avec l\'écran tactile de la voiture',
  '차에 맞는 지도가 없습니다':
    'Aucune carte ne convient à cette voiture',
  '여기서는 차 호출 기능을 쓸 수 없습니다':
    'La sortie automatique est impossible ici',
  '차의 인터넷이 잠시 끊겼습니다':
    'La voiture a perdu internet un instant',
  '차의 긴급 전화를 쓸 수 없습니다':
    'L\'appel d\'urgence de la voiture est indisponible',
  '설정을 바꾸려고 차 화면이 다시 켜집니다':
    'L\'écran redémarre pour changer un réglage',
  '바뀐 설정은 주차한 뒤에 적용됩니다':
    'Le nouveau réglage s\'applique après le stationnement',
  '테슬라가 이 차의 점검을 권했습니다':
    'Tesla conseille de faire contrôler cette voiture',
  '테슬라 서비스가 차를 원격으로 살펴보고 있습니다':
    'Le service Tesla examine la voiture à distance',
  '실내 감지 센서가 가려져 있습니다':
    'Le capteur intérieur est masqué',
  '자율주행 보조 관련 알림':
    'Alerte d\'aide à la conduite',
  '주차 센서 관련 알림':
    'Alerte des capteurs de stationnement',
  '배터리 관련 알림':
    'Alerte de batterie',
  '충전 관련 알림':
    'Alerte de recharge',
  '충전기 관련 알림':
    'Alerte de borne de recharge',
  '모터와 주행 관련 알림':
    'Alerte de moteur et de conduite',
  '브레이크 관련 알림':
    'Alerte de freins',
  '주차 브레이크 관련 알림':
    'Alerte de frein de stationnement',
  '핸들 관련 알림':
    'Alerte de direction',
  '차 높이 조절 관련 알림':
    'Alerte de hauteur de suspension',
  '에어백과 안전벨트 관련 알림':
    'Alerte d\'airbag et de ceinture',
  '실내 감지 센서 관련 알림':
    'Alerte de capteur intérieur',
  '차 키와 타이어 센서 관련 알림':
    'Alerte de clé et de capteurs de pneus',
  '뒷좌석 관련 알림':
    'Alerte de sièges arrière',
  '전기 장치 관련 알림':
    'Alerte de système électrique',
  '차 화면과 통신 관련 알림':
    'Alerte d\'écran et de connexion',
  'P가 아닌 상태에서 운전석 문이 열려 있었습니다. 출발 전에 문을 닫아 주세요.':
    'La porte conducteur était ouverte alors que la voiture n\'était pas en P. Fermez-la avant de partir.',
  'P가 아닌 상태에서 조수석이나 뒷문이 열려 있었습니다. 출발 전에 문이 모두 닫혔는지 봐 주세요.':
    'La porte passager ou une porte arrière était ouverte alors que la voiture n\'était pas en P. Vérifiez toutes les portes avant de partir.',
  'P가 아닌 상태에서 뒤 트렁크가 열려 있었습니다. 출발 전에 닫아 주세요.':
    'Le coffre était ouvert alors que la voiture n\'était pas en P. Fermez-le avant de partir.',
  '달리는 중에 덮개가 들리면 앞이 가려집니다. 안전한 곳에 세우고 앞 트렁크를 끝까지 눌러 닫아 주세요.':
    'Si le capot se soulève en roulant, il cache la vue. Arrêtez-vous en lieu sûr et appuyez à fond sur le coffre avant.',
  '내리기 전에 전조등이 꺼졌는지 봐 주세요.':
    'Vérifiez que les phares sont éteints avant de descendre.',
  '뒷좌석에 탄 사람이 안전벨트를 맸는지 봐 주세요.':
    'Vérifiez que les passagers arrière sont attachés.',
  '운전자가 내린 것으로 보고 차가 멈췄습니다. 안전벨트를 매고 문을 닫으면 다시 출발할 수 있습니다.':
    'La voiture s\'est arrêtée en pensant que le conducteur était sorti. Attachez la ceinture et fermez la porte pour repartir.',
  '차는 움직이지 않습니다. 출발하려면 브레이크를 밟고 D나 R로 바꿔 주세요.':
    'La voiture ne bouge pas. Pour partir, freinez et passez en D ou R.',
  '안전을 위해 기어가 바뀌지 않았습니다. 가속 페달에서 발을 떼고 다시 바꿔 주세요.':
    'Par sécurité, le rapport n\'a pas changé. Levez le pied de l\'accélérateur et recommencez.',
  '브레이크를 밟은 채로 기어를 다시 바꿔 주세요.':
    'Gardez le frein enfoncé et changez à nouveau de rapport.',
  '차를 완전히 세운 뒤 D나 R로 바꿔 주세요.':
    'Arrêtez complètement la voiture, puis passez en D ou R.',
  '화면에서 지금 기어를 확인해 주세요.':
    'Vérifiez le rapport actuel à l\'écran.',
  '브레이크를 밟고 N을 잠시 누르고 있어 주세요.':
    'Freinez et maintenez N un instant.',
  '안전을 위해 차가 힘을 줄였습니다. 페달 하나만 밟아 주세요.':
    'La voiture a réduit la puissance par sécurité. N\'appuyez que sur une pédale.',
  '브레이크 대신 가속 페달을 밟지 않았는지 확인해 주세요.':
    'Vérifiez que vous n\'avez pas accéléré au lieu de freiner.',
  '브레이크 대신 가속 페달을 밟지 않았는지, 주변이 안전한지 확인해 주세요.':
    'Vérifiez que vous n\'avez pas accéléré au lieu de freiner et que tout est sûr autour de vous.',
  '충전 케이블을 뽑고 충전구를 닫은 뒤 출발해 주세요.':
    'Débranchez le câble et fermez le port de recharge avant de partir.',
  '브레이크를 밟고 기어를 다시 바꿔 주세요.':
    'Freinez et changez à nouveau de rapport.',
  '문과 트렁크를 모두 닫아 주세요.':
    'Fermez toutes les portes et le coffre.',
  '다시 출발하려면 브레이크를 밟고 D로 바꿔 주세요.':
    'Pour repartir, freinez et passez en D.',
  '출발하려면 가속 페달을 살짝 밟아 주세요.':
    'Pour partir, appuyez légèrement sur l\'accélérateur.',
  '신호 대기나 경사로에서는 브레이크를 계속 밟고 있어 주세요. 반복되면 테슬라 앱에서 서비스를 예약해 주세요.':
    'Gardez le frein enfoncé aux feux et en pente. Si cela se répète, prenez rendez-vous dans l\'app Tesla.',
  '평평한 곳에 세우고 차가 구르지 않는지 확인해 주세요. 반복되면 테슬라 앱에서 서비스를 예약해 주세요.':
    'Garez-vous à plat et vérifiez que la voiture ne roule pas. Si cela se répète, prenez rendez-vous dans l\'app Tesla.',
  '직접 핸들을 잡고 주차를 마쳐 주세요.':
    'Prenez le volant et terminez la manœuvre vous-même.',
  '핸들을 두 손으로 잡고 차선 안으로 달려 주세요. 졸리면 쉬었다 가세요.':
    'Tenez le volant à deux mains et restez dans votre voie. En cas de fatigue, faites une pause.',
  '앞차와 거리를 넉넉히 두고, 차와 주변에 이상이 없는지 살펴봐 주세요.':
    'Gardez une bonne distance et vérifiez que tout va bien sur la voiture et autour.',
  '다친 사람이 있으면 119에 먼저 연락해 주세요. 움직일 수 있으면 안전한 곳으로 피해 주세요.':
    'S\'il y a un blessé, appelez d\'abord le 119. Si vous pouvez bouger, mettez-vous en lieu sûr.',
  '다친 사람이 없는지 먼저 살피고, 차를 점검받아 주세요.':
    'Vérifiez d\'abord que personne n\'est blessé, puis faites contrôler la voiture.',
  '위험할 때 차가 대신 멈춰 주지 않으니 앞차와 거리를 더 두세요. 다음 주행에도 그대로면 서비스를 예약해 주세요.':
    'La voiture ne s\'arrêtera pas pour vous en cas de danger, gardez plus de distance. Si cela dure au prochain trajet, prenez rendez-vous.',
  '차선을 직접 잘 지켜 주세요. 보통 다음 주행 때 다시 켜집니다.':
    'Restez vous-même dans la voie. Cela revient en général au prochain trajet.',
  '직접 운전해 주세요. 보통 다음 주행 때 돌아옵니다. 며칠째 그대로면 서비스를 예약해 주세요.':
    'Conduisez vous-même. Cela revient en général au prochain trajet. Si cela dure des jours, prenez rendez-vous.',
  '운전은 할 수 있습니다. 고치기 전에는 기능이 돌아오지 않으니 서비스를 예약해 주세요.':
    'Vous pouvez rouler. La fonction ne reviendra qu\'après réparation, prenez rendez-vous.',
  '지금은 쓸 수 없는 상태입니다. 직접 운전해 주세요.':
    'Inutilisable pour le moment. Conduisez vous-même.',
  '차선 변경과 나들목은 직접 운전해 주세요.':
    'Gérez vous-même les changements de voie et les échangeurs.',
  '직접 핸들을 잡고 운전해 주세요. 계속되면 카메라가 가려졌는지 봐 주세요.':
    'Tenez le volant et conduisez vous-même. Si cela dure, vérifiez qu\'aucune caméra n\'est masquée.',
  '쓰려면 차를 세우고 차 화면의 오토파일럿 설정에서 켜 주세요.':
    'Pour l\'utiliser, arrêtez-vous et activez-la dans les réglages Autopilot de l\'écran.',
  '차를 세우고 차 화면의 오토파일럿 설정을 확인해 주세요.':
    'Arrêtez-vous et vérifiez les réglages Autopilot à l\'écran.',
  '핸들을 잡으라는 안내를 여러 번 놓쳤습니다. 직접 운전해 주세요.':
    'Vous avez manqué plusieurs rappels de tenir le volant. Conduisez vous-même.',
  '핸들을 직접 잡고 속도를 줄여 주세요.':
    'Tenez le volant et ralentissez.',
  '핸들을 직접 잡고 속도를 줄여 주세요. 차를 세워 P로 바꾼 뒤에 다시 쓸 수 있습니다.':
    'Tenez le volant et ralentissez. Vous pourrez la réutiliser après un arrêt en P.',
  '자동 속도 조절(크루즈) 중에 페달을 밟으면 브레이크는 직접 밟아야 합니다. 맡기려면 발을 떼 주세요.':
    'Si vous accélérez pendant le régulateur, c\'est à vous de freiner. Levez le pied pour laisser faire la voiture.',
  '다시 출발하려면 가속 페달을 살짝 밟아 주세요.':
    'Pour repartir, appuyez légèrement sur l\'accélérateur.',
  '안전벨트를 다시 매 주세요.':
    'Rattachez votre ceinture.',
  '운전석 안전벨트를 맨 뒤 다시 켜 주세요.':
    'Attachez la ceinture conducteur, puis réactivez.',
  '직접 페달을 밟아 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Utilisez les pédales vous-même. Si cela dure, prenez rendez-vous.',
  '앞을 확인하고 직접 운전해 주세요.':
    'Regardez devant vous et conduisez vous-même.',
  '직접 운전하고, 차를 세운 뒤 앞 범퍼의 눈이나 흙을 닦아 주세요.':
    'Conduisez vous-même, puis arrêtez-vous et essuyez neige ou saleté sur le pare-chocs avant.',
  '직접 운전해 주세요. 차를 세운 뒤 앞유리 위쪽을 닦고 김이나 성에를 없애 주세요.':
    'Conduisez vous-même. À l\'arrêt, nettoyez le haut du pare-brise et enlevez buée ou givre.',
  '비, 햇빛, 먼지 때문일 수 있고 대개 저절로 풀립니다. 계속되면 차를 세우고 카메라를 닦아 주세요.':
    'Pluie, soleil ou poussière peuvent en être la cause, cela passe en général seul. Sinon, arrêtez-vous et essuyez la caméra.',
  '차선 보조 기능이 멈출 수 있으니 직접 운전해 주세요. 반복되면 서비스를 예약해 주세요.':
    'L\'aide au maintien de voie peut s\'arrêter, conduisez vous-même. Si cela se répète, prenez rendez-vous.',
  '카메라 앞 유리 안쪽은 직접 닦기 어렵습니다. 서비스에 청소를 예약해 주세요.':
    'L\'intérieur de la vitre devant la caméra est difficile à atteindre. Prenez rendez-vous pour un nettoyage.',
  '평소처럼 직접 운전하면 저절로 끝납니다. 160km 넘게 달려도 그대로면 서비스를 예약해 주세요.':
    'Conduisez normalement, cela se termine seul. Si rien ne change après 160 km, prenez rendez-vous.',
  '자동 속도 조절이 제한될 수 있습니다. 직접 운전하고 서비스를 예약해 주세요.':
    'Le régulateur peut être limité. Conduisez vous-même et prenez rendez-vous.',
  '끝날 때까지 직접 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Conduisez vous-même jusqu\'à la fin. Si cela dure, prenez rendez-vous.',
  '차선을 바꿀 때 고개를 돌려 옆을 직접 확인해 주세요.':
    'En changeant de voie, tournez la tête et vérifiez vous-même le côté.',
  '룸미러 위 카메라를 가린 물건이 없는지, 렌즈가 깨끗한지 봐 주세요.':
    'Vérifiez que rien ne cache la caméra au-dessus du rétroviseur et que l\'objectif est propre.',
  '춥거나 습한 날 카메라에 김이 서릴 수 있습니다. 서비스를 예약해 주세요.':
    'La caméra peut s\'embuer par temps froid ou humide. Prenez rendez-vous.',
  '차를 세우고 번호판 위쪽 카메라를 부드러운 천으로 닦아 주세요.':
    'Arrêtez-vous et essuyez la caméra au-dessus de la plaque avec un chiffon doux.',
  '차를 세우고 차 화면에서 퀴즈를 마쳐 주세요.':
    'Arrêtez-vous et terminez le quiz à l\'écran.',
  '직접 운전해 주세요.':
    'Conduisez vous-même.',
  '따로 할 일은 없습니다.':
    'Vous n\'avez rien à faire.',
  '지도에서 차 위치가 틀릴 수 있습니다. 서비스를 예약해 주세요.':
    'La position sur la carte peut être fausse. Prenez rendez-vous.',
  '계속 쓰려면 테슬라 앱에서 구매해 주세요.':
    'Pour continuer à l\'utiliser, achetez-le dans l\'app Tesla.',
  '졸리면 꼭 쉬었다 가세요. 계속되면 서비스를 예약해 주세요.':
    'En cas de fatigue, faites absolument une pause. Si cela dure, prenez rendez-vous.',
  '도로 표지판을 직접 확인해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Vérifiez vous-même les panneaux. Si cela dure, prenez rendez-vous.',
  '화면 대신 주변을 직접 확인하며 운전해 주세요.':
    'Regardez directement autour de vous plutôt que l\'écran.',
  '운전석 문 안쪽에 적힌 압력까지 공기를 넣어 주세요. 금방 또 낮아지면 바람이 새는지 점검받아 주세요.':
    'Gonflez à la pression indiquée dans la porte conducteur. Si elle rebaisse vite, faites rechercher une fuite.',
  '펑크일 수 있습니다. 급하게 꺾거나 멈추지 말고 안전한 곳에 세운 뒤 타이어를 확인해 주세요.':
    'C\'est peut-être une crevaison. Évitez virages et freinages brusques, arrêtez-vous en lieu sûr et vérifiez les pneus.',
  '타이어가 식은 뒤 운전석 문 안쪽에 적힌 압력까지 공기를 빼 주세요.':
    'Pneus froids, dégonflez jusqu\'à la pression indiquée dans la porte conducteur.',
  '바람이 빠져도 차가 알려 주지 못합니다. 타이어를 눈으로 살피고 서비스를 예약해 주세요.':
    'La voiture ne peut pas signaler une perte d\'air. Regardez les pneus et prenez rendez-vous.',
  '빗길에 미끄러지기 쉽습니다. 앞뒤 타이어를 바꿔 끼우거나 새 타이어로 갈아 주세요.':
    'La voiture peut glisser sur route mouillée. Permutez les pneus ou remplacez-les.',
  '멈출 때 브레이크를 세게, 떼지 말고 계속 밟아 주세요. 계속되면 바로 점검받아 주세요.':
    'Pour vous arrêter, freinez fort sans relâcher. Si cela dure, faites contrôler tout de suite.',
  '두 손으로 힘주어 핸들을 돌려 안전한 곳에 세우고, 테슬라 서비스에 연락해 주세요.':
    'Tournez fermement le volant à deux mains vers un lieu sûr, arrêtez-vous et contactez le service Tesla.',
  '속도를 줄이고 브레이크를 덜 쓰면서 식혀 주세요.':
    'Ralentissez et freinez moins pour les laisser refroidir.',
  '급하게 돌거나 멈추지 말고 천천히 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Roulez doucement, sans virage ni freinage brusque. Si cela dure, prenez rendez-vous.',
  '젖은 길에서 급가속을 피해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Évitez les fortes accélérations sur route mouillée. Si cela dure, prenez rendez-vous.',
  '눈길이나 진흙에서 빠져나온 뒤에는 차 화면에서 다시 켜 주세요.':
    'Une fois sorti de la neige ou de la boue, réactivez-le à l\'écran.',
  '배터리가 가득 찼거나 차가울 때 흔한 일입니다. 브레이크를 더 써 주세요.':
    'C\'est courant quand la batterie est pleine ou froide. Utilisez davantage le frein.',
  '핸들을 바로 해도 차가 한쪽으로 쏠릴 수 있습니다. 바퀴 정렬을 점검받아 주세요.':
    'La voiture peut tirer d\'un côté même volant droit. Faites contrôler la géométrie.',
  '힘이 약할 수 있으니 여유 있게 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'La puissance peut être faible, gardez de la marge. Si cela dure, prenez rendez-vous.',
  '힘이 약할 수 있으니 여유 있게 운전하고 서비스를 예약해 주세요.':
    'La puissance peut être faible, gardez de la marge et prenez rendez-vous.',
  '안전한 곳에 세우고 비상등을 켠 뒤 테슬라 긴급출동을 불러 주세요.':
    'Arrêtez-vous en lieu sûr, allumez les feux de détresse et appelez l\'assistance routière Tesla.',
  '바로 안전한 곳에 세우고 비상등을 켠 뒤 테슬라 긴급출동을 불러 주세요.':
    'Arrêtez-vous tout de suite en lieu sûr, allumez les feux de détresse et appelez l\'assistance routière Tesla.',
  '속도가 잘 나지 않을 수 있으니 여유 있게 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'La voiture peut mal accélérer, gardez de la marge. Si cela dure, prenez rendez-vous.',
  '가속이 평소와 다르면 안전한 곳에 세우고 서비스를 예약해 주세요.':
    'Si l\'accélération est inhabituelle, arrêtez-vous en lieu sûr et prenez rendez-vous.',
  '지금 괜찮아 보여도 다시 생길 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'Tout semble aller, mais cela peut revenir. Prenez rendez-vous dès que possible.',
  '테슬라 앱에서 서비스를 예약해 주세요.':
    'Prenez rendez-vous dans l\'app Tesla.',
  '계속되면 서비스를 예약해 주세요.':
    'Si cela dure, prenez rendez-vous.',
  '가까운 충전소에서 바로 충전해 주세요.':
    'Rechargez tout de suite à une borne proche.',
  '목적지까지 간 뒤에는 더 운전하지 말고 바로 서비스를 예약해 주세요.':
    'Une fois à destination, ne roulez plus et prenez rendez-vous tout de suite.',
  '안전하고 머물기 편한 곳에 세워 주세요. 알림이 계속되면 서비스를 예약해 주세요.':
    'Arrêtez-vous dans un lieu sûr où attendre. Si l\'alerte dure, prenez rendez-vous.',
  '충전하지 말고 서비스를 예약해 주세요. 타는 냄새나 이상한 소리가 나면 차에서 떨어져 긴급출동을 불러 주세요.':
    'Ne rechargez pas et prenez rendez-vous. En cas d\'odeur de brûlé ou de bruit étrange, éloignez-vous et appelez l\'assistance.',
  '갈 수 있는 거리가 줄 수 있습니다. 서비스를 예약해 주세요.':
    'L\'autonomie peut être réduite. Prenez rendez-vous.',
  '운전은 할 수 있습니다. 배터리를 30% 이상으로 유지하고 곧 서비스를 예약해 주세요.':
    'Vous pouvez rouler. Restez au-dessus de 30 % et prenez bientôt rendez-vous.',
  '운전은 할 수 있지만 가속과 충전이 느려집니다. 30% 이상으로 유지하고 빨리 서비스를 예약해 주세요.':
    'Vous pouvez rouler, mais accélération et recharge sont plus lentes. Restez au-dessus de 30 % et prenez vite rendez-vous.',
  '운전은 할 수 있습니다. 50% 아래로 내려갔을 때 충전하고 서비스를 예약해 주세요.':
    'Vous pouvez rouler. Rechargez sous 50 % et prenez rendez-vous.',
  '충전을 다시 시도하지 말고 서비스를 예약해 주세요. 타는 냄새가 나면 차에서 떨어져 긴급출동을 불러 주세요.':
    'Ne retentez pas la recharge et prenez rendez-vous. En cas d\'odeur de brûlé, éloignez-vous et appelez l\'assistance.',
  '잠시 뒤 브레이크를 밟고 다시 시도해 주세요. 그래도 안 되면 테슬라 서비스에 연락해 주세요.':
    'Attendez un peu, freinez et réessayez. Sinon, contactez le service Tesla.',
  '히터나 열선처럼 꼭 필요하지 않은 것은 끄고, 안전한 곳에 세운 뒤 바로 서비스를 예약해 주세요.':
    'Coupez ce qui n\'est pas indispensable, comme le chauffage, arrêtez-vous en lieu sûr et prenez rendez-vous tout de suite.',
  '히터나 화면 일부가 꺼질 수 있습니다. 차 화면에 다른 경고가 함께 떴는지 봐 주세요.':
    'Le chauffage ou une partie de l\'écran peut s\'éteindre. Vérifiez si d\'autres alertes s\'affichent.',
  '히터나 열선처럼 꼭 필요하지 않은 것은 끄고 바로 서비스를 예약해 주세요.':
    'Coupez ce qui n\'est pas indispensable, comme le chauffage, et prenez rendez-vous tout de suite.',
  '그대로 두면 차가 켜지지 않을 수 있습니다. 테슬라 앱에서 교체를 예약해 주세요.':
    'Sinon, la voiture risque de ne plus s\'allumer. Réservez le remplacement dans l\'app Tesla.',
  '전기 장치에 문제가 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'Il y a un problème électrique. Prenez rendez-vous dès que possible.',
  '세워 둔 동안 배터리가 더 빨리 줄 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'La batterie peut baisser plus vite à l\'arrêt. Prenez rendez-vous dès que possible.',
  '히터와 에어컨이 약해질 수 있습니다. 직접 채우지 말고 서비스를 예약해 주세요.':
    'Chauffage et clim peuvent faiblir. Ne faites pas l\'appoint vous-même et prenez rendez-vous.',
  '커넥터를 뺐다가 끝까지 다시 꽂아 주세요. 안 되면 다른 충전기를 써 주세요.':
    'Retirez le connecteur et enfoncez-le à fond. Sinon, utilisez une autre borne.',
  '충전기가 켜져 있는지 보고 커넥터를 다시 꽂아 주세요. 안 되면 다른 충전기를 써 주세요.':
    'Vérifiez que la borne est allumée et rebranchez. Sinon, utilisez une autre borne.',
  '카드를 대거나 충전 앱에서 시작을 눌러야 할 수 있습니다. 충전기 화면의 안내를 따라 주세요.':
    'Il faut peut-être passer une carte ou démarrer dans l\'app de recharge. Suivez l\'écran de la borne.',
  '카드나 충전 앱으로 충전을 시작해 주세요.':
    'Démarrez la recharge avec une carte ou l\'app.',
  '충전기 전원을 확인하거나 다른 충전기를 써 주세요.':
    'Vérifiez l\'alimentation de la borne ou utilisez-en une autre.',
  '커넥터를 끝까지 밀어 넣어 주세요. 충전구에 이물질이 없는지도 봐 주세요.':
    'Enfoncez le connecteur à fond. Vérifiez aussi que le port est propre.',
  '다시 충전하려면 커넥터를 꽂아 주세요. 뺄 때는 충전을 먼저 멈춰 주세요.':
    'Pour recharger, rebranchez le connecteur. Arrêtez d\'abord la recharge avant de le retirer.',
  '기다리면 됩니다. 급하면 커넥터를 뺐다가 다시 꽂아 주세요.':
    'Il suffit d\'attendre. Si c\'est urgent, débranchez et rebranchez.',
  '충전기 화면을 확인하고 다른 충전기를 써 주세요.':
    'Regardez l\'écran de la borne et utilisez-en une autre.',
  '충전을 완전히 멈춘 뒤에 어댑터를 빼 주세요. 이 어댑터는 다시 쓰지 마세요.':
    'Arrêtez complètement la recharge avant de retirer l\'adaptateur. Ne l\'utilisez plus.',
  '슈퍼차저는 쓸 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'Les Superchargeurs restent utilisables. Prenez rendez-vous dès que possible.',
  '차 화면에서 잠금을 다시 풀어 주세요. 그래도 안 빠지면 트렁크 안쪽의 충전구 수동 해제 끈을 당겨 주세요.':
    'Déverrouillez à nouveau à l\'écran. Sinon, tirez la commande manuelle du port de recharge dans le coffre.',
  '테슬라 앱에서 성에 제거를 켜고 잠시 뒤 다시 빼 주세요.':
    'Activez le dégivrage dans l\'app Tesla, attendez un peu et réessayez.',
  '테슬라 앱에서 성에 제거를 켜고 커넥터를 다시 꽂아 주세요.':
    'Activez le dégivrage dans l\'app Tesla et rebranchez.',
  '덮개를 닫았다가 다시 열어 주세요. 반복되면 서비스를 예약해 주세요.':
    'Fermez la trappe et rouvrez-la. Si cela se répète, prenez rendez-vous.',
  '차 화면이나 테슬라 앱에서 열어 주세요.':
    'Ouvrez-la depuis l\'écran ou l\'app Tesla.',
  '다른 콘센트나 다른 충전소를 써 주세요.':
    'Utilisez une autre prise ou une autre station.',
  '커넥터를 뺐다가 다른 곳에서 충전해 주세요. 여러 곳에서 그러면 서비스를 예약해 주세요.':
    'Débranchez et rechargez ailleurs. Si cela arrive à plusieurs endroits, prenez rendez-vous.',
  '충전기와 차단기가 내려가지 않았는지 확인해 주세요.':
    'Vérifiez que la borne et le disjoncteur n\'ont pas sauté.',
  '연장선을 쓰고 있다면 빼 주세요. 계속되면 전기 기술자에게 배선 점검을 맡겨 주세요.':
    'Retirez la rallonge si vous en utilisez une. Si cela dure, faites vérifier le câblage par un électricien.',
  '급하면 다른 충전기를 써 주세요.':
    'Si c\'est urgent, utilisez une autre borne.',
  '콘센트나 충전기 배선이 헐거울 수 있습니다. 전기 기술자에게 점검을 맡겨 주세요.':
    'Le câblage de la prise ou de la borne est peut-être desserré. Faites-le vérifier par un électricien.',
  '이 콘센트나 충전기를 쓰지 말고 전기 기술자에게 점검을 맡겨 주세요.':
    'N\'utilisez plus cette prise ou borne et faites-la vérifier par un électricien.',
  '식은 뒤 커넥터와 충전구에 이물질이나 물기가 없는지 보고 다시 꽂아 주세요.':
    'Une fois refroidis, vérifiez que connecteur et port sont propres et secs, puis rebranchez.',
  '커넥터와 충전구에 이물질이나 물기가 없는지 봐 주세요.':
    'Vérifiez que connecteur et port sont propres et secs.',
  '감전을 막으려고 멈춘 것입니다. 다른 곳에서 충전하고 전기 기술자에게 접지 점검을 맡겨 주세요.':
    'Arrêt pour éviter une électrocution. Rechargez ailleurs et faites vérifier la terre par un électricien.',
  '커넥터가 젖거나 상하지 않았는지 보고 다시 꽂아 주세요. 반복되면 쓰지 말고 점검받아 주세요.':
    'Vérifiez que le connecteur n\'est ni mouillé ni abîmé, puis rebranchez. Si cela se répète, ne l\'utilisez plus et faites-le vérifier.',
  '커넥터를 빼고 충전기 차단기를 껐다가 켜 주세요. 그래도 안 되면 충전기 점검을 맡겨 주세요.':
    'Débranchez, puis coupez et remettez le disjoncteur de la borne. Sinon, faites vérifier la borne.',
  '차 화면에서 충전 전류를 낮추고 다시 꽂아 주세요.':
    'Baissez le courant de recharge à l\'écran et rebranchez.',
  '다른 곳에서 충전하고 전기 기술자에게 점검을 맡겨 주세요.':
    'Rechargez ailleurs et faites vérifier par un électricien.',
  '충전기를 설치한 곳이나 관리실에 점검을 맡겨 주세요.':
    'Demandez à l\'installateur ou au gestionnaire de vérifier la borne.',
  '충전기가 식은 뒤 다시 시도해 주세요. 반복되면 충전기 점검을 맡겨 주세요.':
    'Réessayez une fois la borne refroidie. Si cela se répète, faites-la vérifier.',
  '그늘에서 식힌 뒤 다시 꽂아 주세요. 반복되면 서비스를 예약해 주세요.':
    'Laissez refroidir à l\'ombre et rebranchez. Si cela se répète, prenez rendez-vous.',
  '충전기를 덮은 물건을 치우고 햇볕을 피해 주세요.':
    'Retirez ce qui couvre le chargeur et évitez le soleil direct.',
  '식힌 뒤 어댑터를 끝까지 다시 끼워 주세요. 반복되면 서비스를 예약해 주세요.':
    'Laissez refroidir, puis enfoncez l\'adaptateur à fond. Si cela se répète, prenez rendez-vous.',
  '어댑터를 뺐다가 끝까지 다시 끼워 주세요.':
    'Retirez l\'adaptateur et enfoncez-le à fond.',
  '시동을 끄면 다시 출발하지 못할 수 있습니다. 폰이나 카드 키가 차 안에 있는지 확인해 주세요.':
    'Si vous éteignez la voiture, elle risque de ne pas repartir. Vérifiez que le téléphone ou la carte-clé est à bord.',
  '키 배터리를 바꾸거나 충전해 주세요. 카드 키도 챙겨 두세요.':
    'Changez ou rechargez la pile de la clé. Gardez aussi la carte-clé sur vous.',
  '10분 뒤 지워집니다. 계속 쓰려면 키를 다시 등록해 주세요.':
    'Elle sera effacée dans 10 minutes. Pour la garder, enregistrez-la à nouveau.',
  '폰의 블루투스가 켜져 있는지 보고, 안 되면 카드 키를 써 주세요.':
    'Vérifiez que le Bluetooth du téléphone est activé. Sinon, utilisez la carte-clé.',
  '새 영상이 저장되지 않을 수 있습니다. 차 화면에서 오래된 영상을 지우거나 더 큰 USB로 바꿔 주세요.':
    'Les nouvelles vidéos risquent de ne pas être enregistrées. Supprimez les anciennes à l\'écran ou prenez une clé USB plus grande.',
  '영상이 저장되지 않습니다. USB를 다시 꽂고, 그래도 안 되면 차 화면에서 포맷하거나 새것으로 바꿔 주세요. 포맷하면 영상이 지워집니다.':
    'Les vidéos ne sont pas enregistrées. Rebranchez la clé USB, sinon formatez-la à l\'écran ou remplacez-la. Le formatage efface les vidéos.',
  '더 빠른 USB로 바꾸고 글로브박스 안의 단자에 꽂아 주세요.':
    'Utilisez une clé USB plus rapide sur la prise de la boîte à gants.',
  '차 화면이 꺼졌다 켜질 수 있습니다. USB 기기를 빼 주세요.':
    'L\'écran peut s\'éteindre et se rallumer. Retirez l\'appareil USB.',
  '뺐다가 다시 꽂아 주세요. 안 되면 다른 USB를 써 주세요.':
    'Débranchez et rebranchez. Sinon, utilisez un autre appareil USB.',
  '차를 세우고 핸들의 양쪽 휠을 함께 길게 눌러 화면을 다시 켜 주세요.':
    'Arrêtez-vous et maintenez les deux molettes du volant pour redémarrer l\'écran.',
  '와이파이에 연결해 지도를 새로 받아 주세요.':
    'Connectez-vous au Wi-Fi et retéléchargez la carte.',
  '사유지에서만 쓸 수 있는 기능입니다.':
    'Cette fonction ne marche que sur une propriété privée.',
  '통신이 되는 지역으로 돌아오면 다시 연결됩니다.':
    'La connexion revient dès que le réseau est disponible.',
  '사고가 나면 폰으로 직접 119에 전화해 주세요. 계속되면 서비스를 예약해 주세요.':
    'En cas d\'accident, appelez le 119 avec votre téléphone. Si cela dure, prenez rendez-vous.',
  '잠시 기다려 주세요.':
    'Patientez un instant.',
  '따로 할 일은 없습니다. 하루가 지나도 그대로면 테슬라에 문의해 주세요.':
    'Vous n\'avez rien à faire. Si c\'est encore là après un jour, contactez Tesla.',
  '실내등 근처에 붙이거나 걸어 둔 물건을 치워 주세요.':
    'Retirez ce qui est collé ou accroché près du plafonnier.',
  '같은 이상이 {days}일 나타났습니다':
    'Le même problème est apparu sur {days} jours',
  '{fault}. 날짜와 횟수를 보증 지킴이에 모아 두었습니다. 그대로 서비스에 보낼 수 있습니다.':
    '{fault}. Les dates et le nombre de fois sont réunis dans Suivi de garantie, prêts à être envoyés au service.',
  '새 차 교환·환불 기간이 곧 끝납니다':
    'La période d’échange ou de remboursement du véhicule neuf se termine bientôt',
  '기본 보증이 곧 끝납니다':
    'La garantie de base se termine bientôt',
  '배터리와 모터 보증이 곧 끝납니다':
    'La garantie de la batterie et des moteurs se termine bientôt',
  '지금처럼 타면 {date}에 끝납니다. 불편한 곳이 있으면 그 전에 서비스에 접수해 주세요.':
    'À votre rythme actuel, elle se termine le {date}. Si quelque chose vous gêne, signalez-le au service avant cette date.',
  '수리 기간이 모두 합쳐 30일을 넘었습니다':
    'Les réparations ont duré plus de 30 jours au total',
  '{fault}: 교환이나 환불을 신청할 수 있는 조건일 수 있습니다. 보증 지킴이에서 확인해 주세요.':
    '{fault} : vous remplissez peut-être les conditions pour demander un échange ou un remboursement. Vérifiez dans Suivi de garantie.',
  '티맵을 켜고 출발하세요':
    'Ouvrez TMAP avant de partir',
  '네이버지도를 켜고 출발하세요':
    'Ouvrez Naver Map avant de partir',
  '누르면 {place}까지 길 안내가 열립니다. 보험 할인에 필요한 500km 중 약 {km}km를 달렸습니다.':
    'Touchez pour ouvrir l\'itinéraire vers : {place}. Vous avez parcouru environ {km} des 500 km requis pour la remise d\'assurance.',
  '차에 찍은 목적지':
    'destination réglée dans la voiture',
  '보험 할인에 필요한 거리를 채운 것 같습니다':
    'La distance requise pour la remise d\'assurance semble atteinte',
  '내비 앱에서 운전점수와 거리를 확인하고 보험료 지킴이에 적어 주세요.':
    'Vérifiez votre score de conduite et la distance dans l\'appli de navigation, puis notez-les dans Gardien d\'assurance.',
  '자동차보험 만기가 {days}일 남았습니다':
    'Votre assurance auto se termine dans {days} jours',
  '점수와 거리를 채웠습니다. 갱신 견적을 받을 때 안전운전 할인을 꼭 넣으세요.':
    'Le score et la distance y sont. Pensez à ajouter la remise de conduite prudente à votre devis de renouvellement.',
  '안전운전 할인에 필요한 거리가 약 {km}km 남았습니다. 갱신 전까지 내비 앱을 켜고 달려 주세요.':
    'Il reste environ {km} km pour la remise de conduite prudente. Gardez l\'appli de navigation ouverte jusqu\'au renouvellement.',
  '내비 앱에서 운전점수와 거리를 확인하고, 갱신 견적에 안전운전 할인을 넣으세요.':
    'Vérifiez votre score de conduite et la distance dans l\'appli de navigation, puis ajoutez la remise de conduite prudente à votre devis de renouvellement.',
};
