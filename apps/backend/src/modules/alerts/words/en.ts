import type { AlertWords } from './index';

export const words: AlertWords = {
  '차에서 보낸 알림':
    'Alert from the car',
  '아직 쉬운 설명이 없는 알림입니다. 차 화면에 안내가 떠 있으면 그대로 따라 주세요. 반복되면 테슬라 서비스에 이 코드를 알려 주세요: {code}':
    'We don\'t have a plain explanation for this alert yet. If the car\'s screen shows instructions, follow them. If it keeps happening, give Tesla Service this code: {code}',
  '없음':
    'none',
  '지금은 해제된 알림입니다.':
    'This alert has cleared.',
  '차에 떠 있는 알림입니다.':
    'This alert is showing in the car.',
  '주차 중에 배터리가 빨리 줄었습니다':
    'The battery dropped fast while parked',
  '주차 중 {hours}시간 동안 배터리가 {pct}% 줄었습니다(시간당 {rate}%).':
    'The battery dropped {pct}% in {hours} hours while parked ({rate}% per hour).',
  '감시 모드가 평소보다 배터리를 많이 쓰고 있습니다. 필요 없으면 꺼 주세요.':
    'Sentry Mode is using more battery than usual. Turn it off if you don\'t need it.',
  '감시 모드나 실내 과열 방지가 켜져 있는지 확인해 주세요. 차를 자주 확인하는 다른 앱도 배터리를 줄입니다.':
    'Check whether Sentry Mode or Cabin Overheat Protection is on. Other apps that check the car often also drain the battery.',
  '충전기가 꽂혀 있지 않습니다':
    'The charger isn\'t plugged in',
  '{place}에 주차 중이고 배터리가 {soc}%입니다. 충전기를 꽂아 주세요.':
    'The car is parked at {place} with {soc}% battery. Plug in the charger.',
  '충전 구역 제한 시간이 지났습니다':
    'The charging bay time limit has passed',
  '{time}까지 차를 옮기세요':
    'Move the car by {time}',
  '급속 충전 구역에는 1시간까지 세울 수 있습니다.':
    'You can stay in a fast charging bay for up to 1 hour.',
  '완속 충전 구역에는 14시간까지 세울 수 있습니다.':
    'You can stay in a slow charging bay for up to 14 hours.',
  '지금 옮기지 않으면 과태료 10만 원이 나올 수 있습니다.':
    'If you don\'t move it now, you may be fined ₩100,000.',
  '충전이 끝났어도 그대로 두면 과태료 10만 원이 나올 수 있습니다.':
    'Even after charging ends, leaving it there may cost you a ₩100,000 fine.',
  '정비를 맡긴 차가 움직였습니다':
    'The car you left for service has moved',
  '최근 30분 사이에 300m 넘게 이동했습니다. 시험 운전인지 정비소에 확인해 주세요.':
    'It moved more than 300 m in the last 30 minutes. Ask the workshop whether it was a test drive.',
  '운전석 문이 열린 채 기어가 들어갔습니다':
    'Shifted into gear with the driver\'s door open',
  '문이 열린 채 기어가 들어갔습니다':
    'Shifted into gear with a door open',
  '트렁크가 열린 채 기어가 들어갔습니다':
    'Shifted into gear with the trunk open',
  '앞 트렁크가 열려 있었습니다':
    'The front trunk was open',
  '전조등을 켠 채 운전석 문을 열었습니다':
    'The driver\'s door was opened with the headlights on',
  '뒷좌석 안전벨트가 풀려 있습니다':
    'A rear seat belt is unbuckled',
  '차가 구르지 않게 스스로 P로 바꿨습니다':
    'The car shifted to P by itself so it wouldn\'t roll',
  'P나 N에서 가속 페달을 밟았습니다':
    'The accelerator was pressed in P or N',
  '가속 페달을 밟은 채 기어를 바꾸려 했습니다':
    'Tried to shift while pressing the accelerator',
  '브레이크를 밟아야 기어가 바뀝니다':
    'Press the brake to shift',
  '달리는 중이라 기어를 바꾸지 못했습니다':
    'Couldn\'t shift because the car was moving',
  '기어를 바꾸는 중에 P 버튼이 눌렸습니다':
    'The P button was pressed while shifting',
  'N으로 바꾸려면 조금 더 길게 눌러야 합니다':
    'Hold a little longer to shift into N',
  '브레이크와 가속 페달을 함께 밟았습니다':
    'The brake and accelerator were pressed together',
  '가속 페달을 잘못 밟은 것으로 보여 힘을 줄였습니다':
    'Power was cut because the accelerator seemed to be pressed by mistake',
  '페달을 잘못 밟은 것으로 보여 차가 멈췄습니다':
    'The car stopped because a pedal seemed to be pressed by mistake',
  '충전 케이블이 꽂혀 있어 출발할 수 없습니다':
    'Can\'t drive off while the charging cable is plugged in',
  '아직 출발할 준비가 되지 않았습니다':
    'Not ready to drive yet',
  '문이나 트렁크가 열려 있어 천천히만 움직입니다':
    'A door or trunk is open, so the car only moves slowly',
  '오래 멈춰 있어 P로 바뀌었습니다':
    'Shifted to P after standing for a long time',
  '차가 멈춤 상태를 유지하고 있습니다':
    'The car is holding itself in place',
  '멈춘 차를 자동으로 잡아 주지 못합니다':
    'The car can\'t hold itself in place automatically',
  '주차 브레이크에 문제가 있습니다':
    'There is a problem with the parking brake',
  '자동 주차가 중간에 멈췄습니다':
    'Automatic parking stopped partway',
  '차선을 벗어나려 해서 차가 경고했습니다':
    'The car warned you about leaving the lane',
  '부딪힐 위험이 있어 차가 스스로 브레이크를 밟았습니다':
    'The car braked by itself to avoid a collision',
  '충돌 뒤 두 번째 사고를 막으려고 차가 멈췄습니다':
    'The car stopped after a crash to prevent a second one',
  '충돌할 때 가속 페달이 깊게 밟혀 있었습니다':
    'The accelerator was pressed hard during the crash',
  '자동 긴급 제동을 지금 쓸 수 없습니다':
    'Automatic emergency braking isn\'t available right now',
  '차선 이탈을 막아 주는 기능이 잠시 꺼졌습니다':
    'Lane departure avoidance is temporarily off',
  '자율주행 보조 기능 일부를 잠시 쓸 수 없습니다':
    'Some driver assistance is temporarily unavailable',
  '부품 문제로 자율주행 보조 기능을 쓸 수 없습니다':
    'Driver assistance is unavailable because of a faulty part',
  '자율주행 보조를 켜지 못했습니다':
    'Driver assistance couldn\'t be turned on',
  '길 안내에 맞춰 달리는 기능을 잠시 쓸 수 없습니다':
    'Navigate on Autopilot is temporarily unavailable',
  '핸들 자동 조작을 잠시 쓸 수 없습니다':
    'Autosteer is temporarily unavailable',
  '핸들 자동 조작이 설정에서 꺼져 있습니다':
    'Autosteer is turned off in the settings',
  '지금 설정으로는 자율주행 보조를 켤 수 없습니다':
    'Driver assistance can\'t be turned on with the current settings',
  '이번 주행에서는 자동 차선 변경을 쓸 수 없습니다':
    'Auto lane change isn\'t available for this drive',
  '너무 빨라서 핸들 자동 조작이 꺼졌습니다':
    'Autosteer turned off because the car was going too fast',
  '가속 페달을 밟고 있어 차가 스스로 멈추지 않습니다':
    'The car won\'t brake by itself while you press the accelerator',
  '자동 속도 조절이 멈춰서 기다리고 있습니다':
    'Cruise control has stopped and is waiting',
  '안전벨트가 풀려 차가 속도를 줄였습니다':
    'The car slowed down because a seat belt was unbuckled',
  '안전벨트를 매야 자동 속도 조절을 쓸 수 있습니다':
    'Buckle up to use cruise control',
  '자동 속도 조절(크루즈)을 쓸 수 없습니다':
    'Cruise control isn\'t available',
  '앞에 물체가 있어 자동 속도 조절을 켜지 못했습니다':
    'Cruise control couldn\'t start because something is ahead',
  '앞쪽 센서가 가려져 자동 속도 조절이 제한됩니다':
    'Cruise control is limited because the front sensor is blocked',
  '앞 카메라가 잘 보이지 않습니다':
    'The front camera can\'t see well',
  '카메라가 가려져 있습니다':
    'A camera is blocked',
  '카메라 화면이 끊겼습니다':
    'The camera image was lost',
  '앞유리 안쪽이 더러워 앞 카메라가 흐립니다':
    'The inside of the windshield is dirty and blurs the front camera',
  '카메라가 자리를 맞추는 중입니다':
    'The cameras are calibrating',
  '앞 카메라 각도가 틀어져 있습니다':
    'The front camera is out of position',
  '자율주행 보조가 점검 상태에 있습니다':
    'Driver assistance is in service mode',
  '옆 사각지대 경고를 잠시 쓸 수 없습니다':
    'Blind spot warnings are temporarily unavailable',
  '실내 카메라가 운전자를 잘 보지 못합니다':
    'The cabin camera can\'t see the driver well',
  '앞 카메라의 열선이 고장 났습니다':
    'The front camera\'s heater has failed',
  '후방 카메라가 가려져 있습니다':
    'The rear camera is blocked',
  '자율주행 보조를 쓰려면 안내 퀴즈를 풀어야 합니다':
    'Finish the tutorial quiz to use driver assistance',
  '이 지역에서는 자율주행 보조를 쓸 수 없습니다':
    'Driver assistance can\'t be used in this region',
  '차가 켠 방향지시등을 직접 껐습니다':
    'You cancelled a turn signal the car had turned on',
  'GPS 안테나 연결이 끊겼습니다':
    'The GPS antenna is disconnected',
  '오토파일럿 체험 기간이 끝났습니다':
    'The Autopilot trial has ended',
  '졸음운전 경고가 작동하지 않습니다':
    'The drowsiness warning isn\'t working',
  '제한 속도 안내가 제대로 작동하지 않습니다':
    'Speed limit information isn\'t working properly',
  '화면에 주변 차와 차선이 보이지 않을 수 있습니다':
    'Nearby cars and lanes may be missing from the screen',
  '타이어 공기압이 낮습니다':
    'Tire pressure is low',
  '타이어 바람이 많이 빠졌습니다':
    'A tire has lost a lot of air',
  '타이어 공기압이 너무 높습니다':
    'Tire pressure is too high',
  '타이어 공기압을 재지 못하고 있습니다':
    'Tire pressure can\'t be measured',
  '뒤 타이어가 많이 닳았습니다':
    'The rear tires are badly worn',
  '브레이크가 약해져 차가 돕고 있습니다':
    'Braking is weaker, so the car is assisting',
  '핸들이 무거워질 수 있습니다':
    'Steering may become heavy',
  '브레이크가 너무 뜨겁습니다':
    'The brakes are too hot',
  '미끄럼을 막아 주는 기능을 쓸 수 없습니다':
    'Stability control isn\'t available',
  '바퀴 헛돎을 막는 기능이 약해졌습니다':
    'Traction control is reduced',
  '바퀴 헛돎을 막는 기능이 꺼져 있습니다':
    'Traction control is off',
  '발을 떼도 평소만큼 속도가 줄지 않습니다':
    'The car slows down less than usual when you lift off',
  '바퀴가 똑바로 맞춰져 있지 않습니다':
    'The wheels aren\'t aligned',
  '앞 모터가 꺼졌지만 달릴 수 있습니다':
    'The front motor is off, but the car can still drive',
  '뒤 모터가 꺼졌습니다':
    'The rear motor is off',
  '모터가 모두 꺼져 달릴 수 없습니다':
    'All motors are off and the car can\'t drive',
  '차가 곧 꺼집니다':
    'The car is about to shut down',
  '차가 스스로를 보호하려고 힘을 줄였습니다':
    'The car reduced power to protect itself',
  '가속 페달 센서에 문제가 있습니다':
    'There is a problem with the accelerator sensor',
  '구동 장치에 문제가 발견됐습니다':
    'A problem was found in the drive system',
  '기어 오일을 갈 때가 됐습니다':
    'The gear oil is due for a change',
  '주행거리 숫자가 틀릴 수 있습니다':
    'The odometer may be wrong',
  '배터리가 거의 없습니다':
    'The battery is almost empty',
  '힘이 줄었고, 세우면 다시 출발하지 못할 수 있습니다':
    'Power is reduced, and the car may not start again once stopped',
  '차를 세우면 다시 출발하지 못할 수 있습니다':
    'The car may not start again once stopped',
  '예전만큼 충전되지 않을 수 있습니다':
    'The battery may not charge as much as before',
  '배터리 성능이 떨어졌습니다':
    'Battery performance has dropped',
  '배터리를 점검받아야 합니다':
    'The battery needs to be inspected',
  '배터리를 끝까지 채울 수 없습니다':
    'The battery can\'t be fully charged',
  '차에 문제가 있어 충전할 수 없습니다':
    'The car can\'t charge because of a fault',
  '출발에 필요한 전기가 준비되지 않았습니다':
    'The power needed to drive isn\'t ready',
  '전기가 부족해 차가 갑자기 멈출 수 있습니다':
    'The car may stop suddenly because power is low',
  '전기를 아끼려고 일부 기능이 꺼졌습니다':
    'Some features were turned off to save power',
  '전기가 부족해 일부 기능이 꺼졌습니다':
    'Some features were turned off because power is low',
  '보조 배터리를 바꿀 때가 됐습니다':
    'The low-voltage battery is due for replacement',
  '차가 다시 켜지지 않을 수 있습니다':
    'The car may not turn on again',
  '전기 장치 문제로 운전할 수 없습니다':
    'The car can\'t be driven because of an electrical fault',
  '소프트웨어가 맞지 않아 운전과 충전을 할 수 없습니다':
    'The software doesn\'t match, so the car can\'t drive or charge',
  '예비 전원을 쓸 수 없습니다':
    'Backup power isn\'t available',
  '냉각수가 부족합니다':
    'Coolant is low',
  '차가 충전기를 알아보지 못했습니다':
    'The car didn\'t recognize the charger',
  '차와 충전기의 연결이 끊겼습니다':
    'The connection between the car and the charger was lost',
  '충전기가 아직 시작하지 않았습니다':
    'The charger hasn\'t started yet',
  '충전기의 자동 결제 확인이 되지 않았습니다':
    'The charger couldn\'t confirm automatic payment',
  '충전기에서 전기가 나오지 않습니다':
    'The charger isn\'t supplying power',
  '충전 커넥터가 제대로 잠기지 않았습니다':
    'The charging connector isn\'t locked properly',
  '충전 중에 커넥터가 빠졌습니다':
    'The connector came out while charging',
  '완속 충전이 멈춰 차가 곧 다시 시도합니다':
    'AC charging stopped and the car will try again soon',
  '커넥터가 덜 꽂혀 충전되지 않습니다':
    'The connector isn\'t fully in, so the car isn\'t charging',
  '충전기가 고장을 알려 왔습니다':
    'The charger reported a fault',
  '충전 어댑터가 위험합니다':
    'The charging adapter is unsafe',
  '충전구에 문제가 있어 완속 충전이 안 될 수 있습니다':
    'AC charging may not work because of a charge port problem',
  '충전 커넥터가 빠지지 않습니다':
    'The charging connector won\'t come out',
  '충전구가 얼어 커넥터가 빠지지 않을 수 있습니다':
    'The charge port is frozen and the connector may be stuck',
  '충전구가 얼어 충전이 느립니다':
    'The charge port is frozen, so charging is slow',
  '충전구 덮개가 제대로 움직이지 않을 수 있습니다':
    'The charge port door may not move properly',
  '충전구 덮개를 눌러도 열리지 않을 수 있습니다':
    'The charge port door may not open when pressed',
  '이곳의 전기가 고르지 않아 충전이 어렵습니다':
    'The power here is unstable, so charging is difficult',
  '완속 충전이 제한되고 있습니다':
    'AC charging is limited',
  '충전 중에 전기가 끊겼습니다':
    'The power went out while charging',
  '전기가 약해 충전 속도를 줄였습니다':
    'Charging was slowed because the power is weak',
  '전기가 약해 충전이 멈췄습니다':
    'Charging stopped because the power is weak',
  '충전기 전기가 일부만 들어와 충전이 느립니다':
    'The charger gets only part of its power, so charging is slow',
  '벽 쪽 배선이 뜨거워 충전 속도를 줄였습니다':
    'Charging was slowed because the wall wiring is hot',
  '벽 쪽 배선이 뜨거워 충전을 멈췄습니다':
    'Charging stopped because the wall wiring is hot',
  '충전 커넥터가 뜨거워 충전을 멈췄습니다':
    'Charging stopped because the connector is hot',
  '충전 커넥터가 뜨거워 충전 속도를 줄였습니다':
    'Charging was slowed because the connector is hot',
  '콘센트나 충전기 접지가 안 돼 충전하지 못합니다':
    'The outlet or charger isn\'t grounded, so the car can\'t charge',
  '누전 차단기가 작동해 충전이 멈췄습니다':
    'Charging stopped because a ground fault protector tripped',
  '벽걸이 충전기에 문제가 있어 충전되지 않습니다':
    'The wall charger has a problem and isn\'t charging',
  '전기가 너무 많이 흘러 충전이 멈췄습니다':
    'Charging stopped because the current was too high',
  '전압이 너무 높아 충전되지 않습니다':
    'The voltage is too high to charge',
  '전압이 너무 낮아 충전되지 않습니다':
    'The voltage is too low to charge',
  '벽걸이 충전기 설치가 잘못돼 충전되지 않습니다':
    'The wall charger is installed incorrectly and can\'t charge',
  '벽걸이 충전기가 뜨거워 충전을 멈췄습니다':
    'Charging stopped because the wall charger is hot',
  '휴대용 충전기가 뜨거워 충전을 멈췄습니다':
    'Charging stopped because the mobile charger is hot',
  '휴대용 충전기가 뜨거워 충전 속도를 줄였습니다':
    'Charging was slowed because the mobile charger is hot',
  '휴대용 충전기의 어댑터 연결부가 뜨겁습니다':
    'The mobile charger\'s adapter connection is hot',
  '휴대용 충전기 어댑터가 덜 끼워져 충전이 느립니다':
    'The mobile charger\'s adapter is loose, so charging is slow',
  '주행 중에 차 키를 찾지 못했습니다':
    'No key was found while driving',
  '차 키의 배터리가 얼마 남지 않았습니다':
    'The key\'s battery is running low',
  '등록된 차 키 하나가 곧 만료됩니다':
    'One of your registered keys expires soon',
  '폰 키 연결이 끊겼습니다':
    'The phone key was disconnected',
  '블랙박스 저장 공간이 부족합니다':
    'Dashcam storage is running out',
  '블랙박스 USB를 읽지 못합니다':
    'The dashcam USB drive can\'t be read',
  '블랙박스 USB가 느려 영상이 빠질 수 있습니다':
    'The dashcam USB drive is slow and may miss footage',
  '꽂혀 있는 USB 기기에 문제가 있습니다':
    'There is a problem with a connected USB device',
  '꽂은 USB 기기를 읽지 못합니다':
    'The connected USB device can\'t be read',
  '차 화면 터치에 문제가 있습니다':
    'There is a problem with the car\'s touchscreen',
  '차에 맞는 지도가 없습니다':
    'There is no map that fits this car',
  '여기서는 차 호출 기능을 쓸 수 없습니다':
    'Summon can\'t be used here',
  '차의 인터넷이 잠시 끊겼습니다':
    'The car lost its internet connection for a moment',
  '차의 긴급 전화를 쓸 수 없습니다':
    'The car\'s emergency call isn\'t available',
  '설정을 바꾸려고 차 화면이 다시 켜집니다':
    'The car\'s screen is restarting to change a setting',
  '바뀐 설정은 주차한 뒤에 적용됩니다':
    'The changed setting takes effect after you park',
  '테슬라가 이 차의 점검을 권했습니다':
    'Tesla recommends having this car checked',
  '테슬라 서비스가 차를 원격으로 살펴보고 있습니다':
    'Tesla Service is looking at the car remotely',
  '실내 감지 센서가 가려져 있습니다':
    'The cabin sensor is blocked',
  '자율주행 보조 관련 알림':
    'Driver assistance alert',
  '주차 센서 관련 알림':
    'Parking sensor alert',
  '배터리 관련 알림':
    'Battery alert',
  '충전 관련 알림':
    'Charging alert',
  '충전기 관련 알림':
    'Charger alert',
  '모터와 주행 관련 알림':
    'Motor and drive alert',
  '브레이크 관련 알림':
    'Brake alert',
  '주차 브레이크 관련 알림':
    'Parking brake alert',
  '핸들 관련 알림':
    'Steering alert',
  '차 높이 조절 관련 알림':
    'Suspension height alert',
  '에어백과 안전벨트 관련 알림':
    'Airbag and seat belt alert',
  '실내 감지 센서 관련 알림':
    'Cabin sensor alert',
  '차 키와 타이어 센서 관련 알림':
    'Key and tire sensor alert',
  '뒷좌석 관련 알림':
    'Rear seat alert',
  '전기 장치 관련 알림':
    'Electrical system alert',
  '차 화면과 통신 관련 알림':
    'Screen and connectivity alert',
  'P가 아닌 상태에서 운전석 문이 열려 있었습니다. 출발 전에 문을 닫아 주세요.':
    'The driver\'s door was open while the car wasn\'t in P. Close it before you drive off.',
  'P가 아닌 상태에서 조수석이나 뒷문이 열려 있었습니다. 출발 전에 문이 모두 닫혔는지 봐 주세요.':
    'A passenger or rear door was open while the car wasn\'t in P. Check that all doors are closed before you drive off.',
  'P가 아닌 상태에서 뒤 트렁크가 열려 있었습니다. 출발 전에 닫아 주세요.':
    'The trunk was open while the car wasn\'t in P. Close it before you drive off.',
  '달리는 중에 덮개가 들리면 앞이 가려집니다. 안전한 곳에 세우고 앞 트렁크를 끝까지 눌러 닫아 주세요.':
    'If the hood lifts while driving, it blocks your view. Stop somewhere safe and press the front trunk fully shut.',
  '내리기 전에 전조등이 꺼졌는지 봐 주세요.':
    'Check that the headlights are off before you get out.',
  '뒷좌석에 탄 사람이 안전벨트를 맸는지 봐 주세요.':
    'Check that everyone in the rear seats is buckled up.',
  '운전자가 내린 것으로 보고 차가 멈췄습니다. 안전벨트를 매고 문을 닫으면 다시 출발할 수 있습니다.':
    'The car stopped because it thought the driver had left. Buckle up and close the door to drive again.',
  '차는 움직이지 않습니다. 출발하려면 브레이크를 밟고 D나 R로 바꿔 주세요.':
    'The car doesn\'t move. To drive off, press the brake and shift into D or R.',
  '안전을 위해 기어가 바뀌지 않았습니다. 가속 페달에서 발을 떼고 다시 바꿔 주세요.':
    'The car didn\'t shift, for safety. Take your foot off the accelerator and shift again.',
  '브레이크를 밟은 채로 기어를 다시 바꿔 주세요.':
    'Keep the brake pressed and shift again.',
  '차를 완전히 세운 뒤 D나 R로 바꿔 주세요.':
    'Stop the car completely, then shift into D or R.',
  '화면에서 지금 기어를 확인해 주세요.':
    'Check the current gear on the screen.',
  '브레이크를 밟고 N을 잠시 누르고 있어 주세요.':
    'Press the brake and hold N for a moment.',
  '안전을 위해 차가 힘을 줄였습니다. 페달 하나만 밟아 주세요.':
    'The car reduced power for safety. Press only one pedal.',
  '브레이크 대신 가속 페달을 밟지 않았는지 확인해 주세요.':
    'Check that you didn\'t press the accelerator instead of the brake.',
  '브레이크 대신 가속 페달을 밟지 않았는지, 주변이 안전한지 확인해 주세요.':
    'Check that you didn\'t press the accelerator instead of the brake and that it\'s safe around you.',
  '충전 케이블을 뽑고 충전구를 닫은 뒤 출발해 주세요.':
    'Unplug the charging cable and close the charge port before driving off.',
  '브레이크를 밟고 기어를 다시 바꿔 주세요.':
    'Press the brake and shift again.',
  '문과 트렁크를 모두 닫아 주세요.':
    'Close all doors and the trunk.',
  '다시 출발하려면 브레이크를 밟고 D로 바꿔 주세요.':
    'To drive off again, press the brake and shift into D.',
  '출발하려면 가속 페달을 살짝 밟아 주세요.':
    'To drive off, press the accelerator lightly.',
  '신호 대기나 경사로에서는 브레이크를 계속 밟고 있어 주세요. 반복되면 테슬라 앱에서 서비스를 예약해 주세요.':
    'Keep the brake pressed at lights and on slopes. If it keeps happening, book service in the Tesla app.',
  '평평한 곳에 세우고 차가 구르지 않는지 확인해 주세요. 반복되면 테슬라 앱에서 서비스를 예약해 주세요.':
    'Park on level ground and check that the car doesn\'t roll. If it keeps happening, book service in the Tesla app.',
  '직접 핸들을 잡고 주차를 마쳐 주세요.':
    'Take the wheel and finish parking yourself.',
  '핸들을 두 손으로 잡고 차선 안으로 달려 주세요. 졸리면 쉬었다 가세요.':
    'Hold the wheel with both hands and stay in your lane. If you\'re sleepy, take a break.',
  '앞차와 거리를 넉넉히 두고, 차와 주변에 이상이 없는지 살펴봐 주세요.':
    'Keep plenty of distance from the car ahead, and check that the car and surroundings are fine.',
  '다친 사람이 있으면 119에 먼저 연락해 주세요. 움직일 수 있으면 안전한 곳으로 피해 주세요.':
    'If anyone is hurt, call 119 first. If you can move, get to a safe place.',
  '다친 사람이 없는지 먼저 살피고, 차를 점검받아 주세요.':
    'First check that nobody is hurt, then have the car inspected.',
  '위험할 때 차가 대신 멈춰 주지 않으니 앞차와 거리를 더 두세요. 다음 주행에도 그대로면 서비스를 예약해 주세요.':
    'The car won\'t stop for you in danger, so keep more distance from the car ahead. If it\'s the same on your next drive, book service.',
  '차선을 직접 잘 지켜 주세요. 보통 다음 주행 때 다시 켜집니다.':
    'Stay in your lane yourself. It usually comes back on your next drive.',
  '직접 운전해 주세요. 보통 다음 주행 때 돌아옵니다. 며칠째 그대로면 서비스를 예약해 주세요.':
    'Please drive yourself. It usually returns on the next drive. If it stays this way for days, book service.',
  '운전은 할 수 있습니다. 고치기 전에는 기능이 돌아오지 않으니 서비스를 예약해 주세요.':
    'You can still drive. The feature won\'t return until it\'s repaired, so book service.',
  '지금은 쓸 수 없는 상태입니다. 직접 운전해 주세요.':
    'It can\'t be used right now. Please drive yourself.',
  '차선 변경과 나들목은 직접 운전해 주세요.':
    'Handle lane changes and interchanges yourself.',
  '직접 핸들을 잡고 운전해 주세요. 계속되면 카메라가 가려졌는지 봐 주세요.':
    'Hold the wheel and drive yourself. If it continues, check whether a camera is blocked.',
  '쓰려면 차를 세우고 차 화면의 오토파일럿 설정에서 켜 주세요.':
    'To use it, stop the car and turn it on in the Autopilot settings on the car\'s screen.',
  '차를 세우고 차 화면의 오토파일럿 설정을 확인해 주세요.':
    'Stop the car and check the Autopilot settings on the car\'s screen.',
  '핸들을 잡으라는 안내를 여러 번 놓쳤습니다. 직접 운전해 주세요.':
    'You missed several reminders to hold the wheel. Please drive yourself.',
  '핸들을 직접 잡고 속도를 줄여 주세요.':
    'Hold the wheel and slow down.',
  '핸들을 직접 잡고 속도를 줄여 주세요. 차를 세워 P로 바꾼 뒤에 다시 쓸 수 있습니다.':
    'Hold the wheel and slow down. You can use it again after stopping and shifting into P.',
  '자동 속도 조절(크루즈) 중에 페달을 밟으면 브레이크는 직접 밟아야 합니다. 맡기려면 발을 떼 주세요.':
    'If you press the pedal during cruise control, you have to brake yourself. Lift your foot to let the car do it.',
  '다시 출발하려면 가속 페달을 살짝 밟아 주세요.':
    'To drive off again, press the accelerator lightly.',
  '안전벨트를 다시 매 주세요.':
    'Buckle your seat belt again.',
  '운전석 안전벨트를 맨 뒤 다시 켜 주세요.':
    'Buckle the driver\'s seat belt, then turn it on again.',
  '직접 페달을 밟아 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Use the pedals yourself. If it continues, book service.',
  '앞을 확인하고 직접 운전해 주세요.':
    'Look ahead and drive yourself.',
  '직접 운전하고, 차를 세운 뒤 앞 범퍼의 눈이나 흙을 닦아 주세요.':
    'Drive yourself, then stop the car and wipe snow or dirt off the front bumper.',
  '직접 운전해 주세요. 차를 세운 뒤 앞유리 위쪽을 닦고 김이나 성에를 없애 주세요.':
    'Please drive yourself. After stopping, clean the top of the windshield and clear any fog or frost.',
  '비, 햇빛, 먼지 때문일 수 있고 대개 저절로 풀립니다. 계속되면 차를 세우고 카메라를 닦아 주세요.':
    'Rain, sunlight or dust can cause this and it usually clears by itself. If it continues, stop and wipe the camera.',
  '차선 보조 기능이 멈출 수 있으니 직접 운전해 주세요. 반복되면 서비스를 예약해 주세요.':
    'Lane assistance may stop, so drive yourself. If it keeps happening, book service.',
  '카메라 앞 유리 안쪽은 직접 닦기 어렵습니다. 서비스에 청소를 예약해 주세요.':
    'The inside of the glass in front of the camera is hard to reach. Book a cleaning with Tesla Service.',
  '평소처럼 직접 운전하면 저절로 끝납니다. 160km 넘게 달려도 그대로면 서비스를 예약해 주세요.':
    'It finishes by itself as you drive normally. If it isn\'t done after 160 km, book service.',
  '자동 속도 조절이 제한될 수 있습니다. 직접 운전하고 서비스를 예약해 주세요.':
    'Cruise control may be limited. Drive yourself and book service.',
  '끝날 때까지 직접 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Drive yourself until it\'s finished. If it continues, book service.',
  '차선을 바꿀 때 고개를 돌려 옆을 직접 확인해 주세요.':
    'When changing lanes, turn your head and check the side yourself.',
  '룸미러 위 카메라를 가린 물건이 없는지, 렌즈가 깨끗한지 봐 주세요.':
    'Check that nothing covers the camera above the mirror and that the lens is clean.',
  '춥거나 습한 날 카메라에 김이 서릴 수 있습니다. 서비스를 예약해 주세요.':
    'The camera may fog up on cold or humid days. Please book service.',
  '차를 세우고 번호판 위쪽 카메라를 부드러운 천으로 닦아 주세요.':
    'Stop the car and wipe the camera above the license plate with a soft cloth.',
  '차를 세우고 차 화면에서 퀴즈를 마쳐 주세요.':
    'Stop the car and finish the quiz on the car\'s screen.',
  '직접 운전해 주세요.':
    'Please drive yourself.',
  '따로 할 일은 없습니다.':
    'You don\'t need to do anything.',
  '지도에서 차 위치가 틀릴 수 있습니다. 서비스를 예약해 주세요.':
    'The car\'s position on the map may be wrong. Please book service.',
  '계속 쓰려면 테슬라 앱에서 구매해 주세요.':
    'To keep using it, buy it in the Tesla app.',
  '졸리면 꼭 쉬었다 가세요. 계속되면 서비스를 예약해 주세요.':
    'If you\'re sleepy, be sure to take a break. If it continues, book service.',
  '도로 표지판을 직접 확인해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Check the road signs yourself. If it continues, book service.',
  '화면 대신 주변을 직접 확인하며 운전해 주세요.':
    'Watch your surroundings directly instead of the screen.',
  '운전석 문 안쪽에 적힌 압력까지 공기를 넣어 주세요. 금방 또 낮아지면 바람이 새는지 점검받아 주세요.':
    'Inflate to the pressure shown inside the driver\'s door. If it drops again soon, have the tire checked for a leak.',
  '펑크일 수 있습니다. 급하게 꺾거나 멈추지 말고 안전한 곳에 세운 뒤 타이어를 확인해 주세요.':
    'It may be a puncture. Avoid sharp turns or stops, pull over somewhere safe and check the tires.',
  '타이어가 식은 뒤 운전석 문 안쪽에 적힌 압력까지 공기를 빼 주세요.':
    'Once the tires have cooled, let out air to the pressure shown inside the driver\'s door.',
  '바람이 빠져도 차가 알려 주지 못합니다. 타이어를 눈으로 살피고 서비스를 예약해 주세요.':
    'The car can\'t tell you if a tire loses air. Look at the tires yourself and book service.',
  '빗길에 미끄러지기 쉽습니다. 앞뒤 타이어를 바꿔 끼우거나 새 타이어로 갈아 주세요.':
    'The car can slide easily on wet roads. Rotate the tires or fit new ones.',
  '멈출 때 브레이크를 세게, 떼지 말고 계속 밟아 주세요. 계속되면 바로 점검받아 주세요.':
    'To stop, press the brake hard and keep it pressed. If it continues, have it checked right away.',
  '두 손으로 힘주어 핸들을 돌려 안전한 곳에 세우고, 테슬라 서비스에 연락해 주세요.':
    'Steer firmly with both hands to a safe place, stop, and contact Tesla Service.',
  '속도를 줄이고 브레이크를 덜 쓰면서 식혀 주세요.':
    'Slow down and use the brakes less to let them cool.',
  '급하게 돌거나 멈추지 말고 천천히 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Drive slowly without sharp turns or stops. If it continues, book service.',
  '젖은 길에서 급가속을 피해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Avoid hard acceleration on wet roads. If it continues, book service.',
  '눈길이나 진흙에서 빠져나온 뒤에는 차 화면에서 다시 켜 주세요.':
    'Once you\'re out of the snow or mud, turn it back on using the car\'s screen.',
  '배터리가 가득 찼거나 차가울 때 흔한 일입니다. 브레이크를 더 써 주세요.':
    'This is common when the battery is full or cold. Use the brake more.',
  '핸들을 바로 해도 차가 한쪽으로 쏠릴 수 있습니다. 바퀴 정렬을 점검받아 주세요.':
    'The car may pull to one side even with the wheel straight. Have the wheel alignment checked.',
  '힘이 약할 수 있으니 여유 있게 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Power may be low, so drive with extra room. If it continues, book service.',
  '힘이 약할 수 있으니 여유 있게 운전하고 서비스를 예약해 주세요.':
    'Power may be low, so drive with extra room and book service.',
  '안전한 곳에 세우고 비상등을 켠 뒤 테슬라 긴급출동을 불러 주세요.':
    'Stop somewhere safe, turn on the hazard lights and call Tesla Roadside Assistance.',
  '바로 안전한 곳에 세우고 비상등을 켠 뒤 테슬라 긴급출동을 불러 주세요.':
    'Stop somewhere safe right away, turn on the hazard lights and call Tesla Roadside Assistance.',
  '속도가 잘 나지 않을 수 있으니 여유 있게 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'The car may be slow to speed up, so drive with extra room. If it continues, book service.',
  '가속이 평소와 다르면 안전한 곳에 세우고 서비스를 예약해 주세요.':
    'If acceleration feels different from usual, stop somewhere safe and book service.',
  '지금 괜찮아 보여도 다시 생길 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'It may seem fine now but can happen again. Book service as soon as you can.',
  '테슬라 앱에서 서비스를 예약해 주세요.':
    'Book service in the Tesla app.',
  '계속되면 서비스를 예약해 주세요.':
    'If it continues, book service.',
  '가까운 충전소에서 바로 충전해 주세요.':
    'Charge right away at a nearby charger.',
  '목적지까지 간 뒤에는 더 운전하지 말고 바로 서비스를 예약해 주세요.':
    'Once you reach your destination, don\'t drive any further and book service right away.',
  '안전하고 머물기 편한 곳에 세워 주세요. 알림이 계속되면 서비스를 예약해 주세요.':
    'Stop somewhere safe and comfortable to wait. If the alert continues, book service.',
  '충전하지 말고 서비스를 예약해 주세요. 타는 냄새나 이상한 소리가 나면 차에서 떨어져 긴급출동을 불러 주세요.':
    'Don\'t charge the car, and book service. If you notice a burning smell or strange noise, move away and call for roadside assistance.',
  '갈 수 있는 거리가 줄 수 있습니다. 서비스를 예약해 주세요.':
    'Your range may be shorter. Please book service.',
  '운전은 할 수 있습니다. 배터리를 30% 이상으로 유지하고 곧 서비스를 예약해 주세요.':
    'You can still drive. Keep the battery above 30% and book service soon.',
  '운전은 할 수 있지만 가속과 충전이 느려집니다. 30% 이상으로 유지하고 빨리 서비스를 예약해 주세요.':
    'You can still drive, but acceleration and charging are slower. Stay above 30% and book service quickly.',
  '운전은 할 수 있습니다. 50% 아래로 내려갔을 때 충전하고 서비스를 예약해 주세요.':
    'You can still drive. Charge when it drops below 50% and book service.',
  '충전을 다시 시도하지 말고 서비스를 예약해 주세요. 타는 냄새가 나면 차에서 떨어져 긴급출동을 불러 주세요.':
    'Don\'t try to charge again, and book service. If you notice a burning smell, move away and call for roadside assistance.',
  '잠시 뒤 브레이크를 밟고 다시 시도해 주세요. 그래도 안 되면 테슬라 서비스에 연락해 주세요.':
    'Wait a moment, press the brake and try again. If it still doesn\'t work, contact Tesla Service.',
  '히터나 열선처럼 꼭 필요하지 않은 것은 끄고, 안전한 곳에 세운 뒤 바로 서비스를 예약해 주세요.':
    'Turn off anything you don\'t need, such as heating, stop somewhere safe and book service right away.',
  '히터나 화면 일부가 꺼질 수 있습니다. 차 화면에 다른 경고가 함께 떴는지 봐 주세요.':
    'The heater or parts of the screen may turn off. Check whether other warnings appear on the car\'s screen.',
  '히터나 열선처럼 꼭 필요하지 않은 것은 끄고 바로 서비스를 예약해 주세요.':
    'Turn off anything you don\'t need, such as heating, and book service right away.',
  '그대로 두면 차가 켜지지 않을 수 있습니다. 테슬라 앱에서 교체를 예약해 주세요.':
    'If left, the car may not turn on. Book a replacement in the Tesla app.',
  '전기 장치에 문제가 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'There is an electrical problem. Book service as soon as you can.',
  '세워 둔 동안 배터리가 더 빨리 줄 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'The battery may drain faster while parked. Book service as soon as you can.',
  '히터와 에어컨이 약해질 수 있습니다. 직접 채우지 말고 서비스를 예약해 주세요.':
    'Heating and cooling may get weaker. Don\'t refill it yourself, and book service.',
  '커넥터를 뺐다가 끝까지 다시 꽂아 주세요. 안 되면 다른 충전기를 써 주세요.':
    'Take the connector out and push it all the way in again. If that fails, use another charger.',
  '충전기가 켜져 있는지 보고 커넥터를 다시 꽂아 주세요. 안 되면 다른 충전기를 써 주세요.':
    'Check that the charger is on and plug the connector in again. If that fails, use another charger.',
  '카드를 대거나 충전 앱에서 시작을 눌러야 할 수 있습니다. 충전기 화면의 안내를 따라 주세요.':
    'You may need to tap a card or press start in the charging app. Follow the charger\'s screen.',
  '카드나 충전 앱으로 충전을 시작해 주세요.':
    'Start charging with a card or the charging app.',
  '충전기 전원을 확인하거나 다른 충전기를 써 주세요.':
    'Check that the charger has power, or use another one.',
  '커넥터를 끝까지 밀어 넣어 주세요. 충전구에 이물질이 없는지도 봐 주세요.':
    'Push the connector all the way in. Also check the charge port for debris.',
  '다시 충전하려면 커넥터를 꽂아 주세요. 뺄 때는 충전을 먼저 멈춰 주세요.':
    'Plug the connector in to charge again. Stop charging first before taking it out.',
  '기다리면 됩니다. 급하면 커넥터를 뺐다가 다시 꽂아 주세요.':
    'Just wait. If you\'re in a hurry, unplug the connector and plug it in again.',
  '충전기 화면을 확인하고 다른 충전기를 써 주세요.':
    'Check the charger\'s screen and use another charger.',
  '충전을 완전히 멈춘 뒤에 어댑터를 빼 주세요. 이 어댑터는 다시 쓰지 마세요.':
    'Stop charging completely before removing the adapter. Don\'t use this adapter again.',
  '슈퍼차저는 쓸 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'You can still use Superchargers. Book service as soon as you can.',
  '차 화면에서 잠금을 다시 풀어 주세요. 그래도 안 빠지면 트렁크 안쪽의 충전구 수동 해제 끈을 당겨 주세요.':
    'Unlock it again on the car\'s screen. If it still won\'t come out, pull the manual charge port release inside the trunk.',
  '테슬라 앱에서 성에 제거를 켜고 잠시 뒤 다시 빼 주세요.':
    'Turn on defrost in the Tesla app, wait a moment and try again.',
  '테슬라 앱에서 성에 제거를 켜고 커넥터를 다시 꽂아 주세요.':
    'Turn on defrost in the Tesla app and plug the connector in again.',
  '덮개를 닫았다가 다시 열어 주세요. 반복되면 서비스를 예약해 주세요.':
    'Close the door and open it again. If it keeps happening, book service.',
  '차 화면이나 테슬라 앱에서 열어 주세요.':
    'Open it from the car\'s screen or the Tesla app.',
  '다른 콘센트나 다른 충전소를 써 주세요.':
    'Use another outlet or charging station.',
  '커넥터를 뺐다가 다른 곳에서 충전해 주세요. 여러 곳에서 그러면 서비스를 예약해 주세요.':
    'Unplug the connector and charge somewhere else. If it happens in several places, book service.',
  '충전기와 차단기가 내려가지 않았는지 확인해 주세요.':
    'Check that the charger and breaker haven\'t tripped.',
  '연장선을 쓰고 있다면 빼 주세요. 계속되면 전기 기술자에게 배선 점검을 맡겨 주세요.':
    'If you\'re using an extension cord, remove it. If it continues, have an electrician check the wiring.',
  '급하면 다른 충전기를 써 주세요.':
    'If you\'re in a hurry, use another charger.',
  '콘센트나 충전기 배선이 헐거울 수 있습니다. 전기 기술자에게 점검을 맡겨 주세요.':
    'The outlet or charger wiring may be loose. Have an electrician check it.',
  '이 콘센트나 충전기를 쓰지 말고 전기 기술자에게 점검을 맡겨 주세요.':
    'Don\'t use this outlet or charger, and have an electrician check it.',
  '식은 뒤 커넥터와 충전구에 이물질이나 물기가 없는지 보고 다시 꽂아 주세요.':
    'Once cool, check the connector and charge port for debris or water, then plug in again.',
  '커넥터와 충전구에 이물질이나 물기가 없는지 봐 주세요.':
    'Check the connector and charge port for debris or water.',
  '감전을 막으려고 멈춘 것입니다. 다른 곳에서 충전하고 전기 기술자에게 접지 점검을 맡겨 주세요.':
    'It stopped to prevent an electric shock. Charge elsewhere and have an electrician check the grounding.',
  '커넥터가 젖거나 상하지 않았는지 보고 다시 꽂아 주세요. 반복되면 쓰지 말고 점검받아 주세요.':
    'Check that the connector isn\'t wet or damaged, then plug it in again. If it keeps happening, stop using it and have it checked.',
  '커넥터를 빼고 충전기 차단기를 껐다가 켜 주세요. 그래도 안 되면 충전기 점검을 맡겨 주세요.':
    'Unplug the connector and turn the charger\'s breaker off and on. If that fails, have the charger checked.',
  '차 화면에서 충전 전류를 낮추고 다시 꽂아 주세요.':
    'Lower the charging current on the car\'s screen and plug in again.',
  '다른 곳에서 충전하고 전기 기술자에게 점검을 맡겨 주세요.':
    'Charge elsewhere and have an electrician check it.',
  '충전기를 설치한 곳이나 관리실에 점검을 맡겨 주세요.':
    'Ask the installer or building management to check the charger.',
  '충전기가 식은 뒤 다시 시도해 주세요. 반복되면 충전기 점검을 맡겨 주세요.':
    'Try again once the charger has cooled. If it keeps happening, have the charger checked.',
  '그늘에서 식힌 뒤 다시 꽂아 주세요. 반복되면 서비스를 예약해 주세요.':
    'Let it cool in the shade and plug in again. If it keeps happening, book service.',
  '충전기를 덮은 물건을 치우고 햇볕을 피해 주세요.':
    'Remove anything covering the charger and keep it out of direct sun.',
  '식힌 뒤 어댑터를 끝까지 다시 끼워 주세요. 반복되면 서비스를 예약해 주세요.':
    'Let it cool, then push the adapter all the way in. If it keeps happening, book service.',
  '어댑터를 뺐다가 끝까지 다시 끼워 주세요.':
    'Take the adapter out and push it all the way in again.',
  '시동을 끄면 다시 출발하지 못할 수 있습니다. 폰이나 카드 키가 차 안에 있는지 확인해 주세요.':
    'If you turn the car off, it may not start again. Check that your phone or key card is in the car.',
  '키 배터리를 바꾸거나 충전해 주세요. 카드 키도 챙겨 두세요.':
    'Replace or charge the key\'s battery. Keep your key card with you too.',
  '10분 뒤 지워집니다. 계속 쓰려면 키를 다시 등록해 주세요.':
    'It will be removed in 10 minutes. To keep using it, register the key again.',
  '폰의 블루투스가 켜져 있는지 보고, 안 되면 카드 키를 써 주세요.':
    'Check that your phone\'s Bluetooth is on. If it doesn\'t work, use your key card.',
  '새 영상이 저장되지 않을 수 있습니다. 차 화면에서 오래된 영상을 지우거나 더 큰 USB로 바꿔 주세요.':
    'New footage may not be saved. Delete old videos on the car\'s screen or use a larger USB drive.',
  '영상이 저장되지 않습니다. USB를 다시 꽂고, 그래도 안 되면 차 화면에서 포맷하거나 새것으로 바꿔 주세요. 포맷하면 영상이 지워집니다.':
    'Footage isn\'t being saved. Plug the USB drive in again. If that fails, format it on the car\'s screen or replace it. Formatting erases the videos.',
  '더 빠른 USB로 바꾸고 글로브박스 안의 단자에 꽂아 주세요.':
    'Use a faster USB drive and plug it into the port in the glovebox.',
  '차 화면이 꺼졌다 켜질 수 있습니다. USB 기기를 빼 주세요.':
    'The car\'s screen may turn off and on. Remove the USB device.',
  '뺐다가 다시 꽂아 주세요. 안 되면 다른 USB를 써 주세요.':
    'Take it out and plug it in again. If that fails, use another USB device.',
  '차를 세우고 핸들의 양쪽 휠을 함께 길게 눌러 화면을 다시 켜 주세요.':
    'Stop the car and hold down both scroll wheels on the steering wheel to restart the screen.',
  '와이파이에 연결해 지도를 새로 받아 주세요.':
    'Connect to Wi-Fi and download the map again.',
  '사유지에서만 쓸 수 있는 기능입니다.':
    'This feature only works on private property.',
  '통신이 되는 지역으로 돌아오면 다시 연결됩니다.':
    'It reconnects once you\'re back in an area with coverage.',
  '사고가 나면 폰으로 직접 119에 전화해 주세요. 계속되면 서비스를 예약해 주세요.':
    'In an accident, call 119 from your phone. If it continues, book service.',
  '잠시 기다려 주세요.':
    'Please wait a moment.',
  '따로 할 일은 없습니다. 하루가 지나도 그대로면 테슬라에 문의해 주세요.':
    'You don\'t need to do anything. If it\'s still there after a day, contact Tesla.',
  '실내등 근처에 붙이거나 걸어 둔 물건을 치워 주세요.':
    'Remove anything attached or hung near the cabin light.',
  '같은 이상이 {days}일 나타났습니다':
    'The same problem showed up on {days} days',
  '{fault}. 날짜와 횟수를 보증 지킴이에 모아 두었습니다. 그대로 서비스에 보낼 수 있습니다.':
    '{fault}. The dates and counts are collected in Warranty guard, ready to send to service.',
  '새 차 교환·환불 기간이 곧 끝납니다':
    'The exchange and refund period for new cars ends soon',
  '기본 보증이 곧 끝납니다':
    'The basic warranty ends soon',
  '배터리와 모터 보증이 곧 끝납니다':
    'The battery and motor warranty ends soon',
  '지금처럼 타면 {date}에 끝납니다. 불편한 곳이 있으면 그 전에 서비스에 접수해 주세요.':
    'At your present pace it ends on {date}. If anything bothers you, report it to service before then.',
  '수리 기간이 모두 합쳐 30일을 넘었습니다':
    'Repairs have taken more than 30 days in total',
  '{fault}: 교환이나 환불을 신청할 수 있는 조건일 수 있습니다. 보증 지킴이에서 확인해 주세요.':
    '{fault}: You may meet the conditions to ask for an exchange or refund. Check in Warranty guard.',
  '티맵을 켜고 출발하세요':
    'Open TMAP before you drive off',
  '네이버지도를 켜고 출발하세요':
    'Open Naver Map before you drive off',
  '누르면 {place}까지 길 안내가 열립니다. 보험 할인에 필요한 500km 중 약 {km}km를 달렸습니다.':
    'Tap for directions to {place}. You have driven about {km} of the 500 km needed for the insurance discount.',
  '차에 찍은 목적지':
    'the destination set in your car',
  '보험 할인에 필요한 거리를 채운 것 같습니다':
    'You have probably driven far enough for the insurance discount',
  '내비 앱에서 운전점수와 거리를 확인하고 보험료 지킴이에 적어 주세요.':
    'Check your driving score and distance in the navigation app and enter them in Insurance guard.',
  '자동차보험 만기가 {days}일 남았습니다':
    'Your car insurance ends in {days} days',
  '점수와 거리를 채웠습니다. 갱신 견적을 받을 때 안전운전 할인을 꼭 넣으세요.':
    'You have the score and the distance. Be sure to add the safe-driving discount to your renewal quote.',
  '안전운전 할인에 필요한 거리가 약 {km}km 남았습니다. 갱신 전까지 내비 앱을 켜고 달려 주세요.':
    'About {km} km to go for the safe-driving discount. Keep the navigation app on until you renew.',
  '내비 앱에서 운전점수와 거리를 확인하고, 갱신 견적에 안전운전 할인을 넣으세요.':
    'Check your driving score and distance in the navigation app, then add the safe-driving discount to your renewal quote.',
};
