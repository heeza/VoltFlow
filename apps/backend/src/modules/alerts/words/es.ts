import type { AlertWords } from './index';

export const words: AlertWords = {
  '차에서 보낸 알림':
    'Aviso del coche',
  '아직 쉬운 설명이 없는 알림입니다. 차 화면에 안내가 떠 있으면 그대로 따라 주세요. 반복되면 테슬라 서비스에 이 코드를 알려 주세요: {code}':
    'Todavía no hay una explicación sencilla de este aviso. Si la pantalla del coche muestra instrucciones, síguelas. Si se repite, da este código al servicio de Tesla: {code}',
  '없음':
    'ninguno',
  '지금은 해제된 알림입니다.':
    'Este aviso ya no está activo.',
  '차에 떠 있는 알림입니다.':
    'Este aviso aparece en el coche.',
  '주차 중에 배터리가 빨리 줄었습니다':
    'La batería bajó rápido con el coche aparcado',
  '주차 중 {hours}시간 동안 배터리가 {pct}% 줄었습니다(시간당 {rate}%).':
    'La batería bajó un {pct} % en {hours} horas aparcado ({rate} % por hora).',
  '감시 모드가 평소보다 배터리를 많이 쓰고 있습니다. 필요 없으면 꺼 주세요.':
    'El modo Centinela gasta más batería de lo normal. Desactívalo si no lo necesitas.',
  '감시 모드나 실내 과열 방지가 켜져 있는지 확인해 주세요. 차를 자주 확인하는 다른 앱도 배터리를 줄입니다.':
    'Comprueba si está activado el modo Centinela o la protección contra el sobrecalentamiento. Otras apps que consultan mucho el coche también gastan batería.',
  '충전기가 꽂혀 있지 않습니다':
    'El cargador no está enchufado',
  '{place}에 주차 중이고 배터리가 {soc}%입니다. 충전기를 꽂아 주세요.':
    'Coche aparcado aquí: {place}. Batería al {soc} %. Enchufa el cargador.',
  '충전 구역 제한 시간이 지났습니다':
    'Se ha superado el tiempo en la plaza de carga',
  '{time}까지 차를 옮기세요':
    'Mueve el coche antes de: {time}',
  '급속 충전 구역에는 1시간까지 세울 수 있습니다.':
    'En una plaza de carga rápida puedes estar hasta 1 hora.',
  '완속 충전 구역에는 14시간까지 세울 수 있습니다.':
    'En una plaza de carga lenta puedes estar hasta 14 horas.',
  '지금 옮기지 않으면 과태료 10만 원이 나올 수 있습니다.':
    'Si no lo mueves ahora, puede haber una multa de 100.000 ₩.',
  '충전이 끝났어도 그대로 두면 과태료 10만 원이 나올 수 있습니다.':
    'Aunque la carga haya terminado, dejarlo ahí puede costar una multa de 100.000 ₩.',
  '정비를 맡긴 차가 움직였습니다':
    'El coche que dejaste en el taller se ha movido',
  '최근 30분 사이에 300m 넘게 이동했습니다. 시험 운전인지 정비소에 확인해 주세요.':
    'Se movió más de 300 m en los últimos 30 minutos. Pregunta al taller si era una prueba.',
  '운전석 문이 열린 채 기어가 들어갔습니다':
    'Marcha puesta con la puerta del conductor abierta',
  '문이 열린 채 기어가 들어갔습니다':
    'Marcha puesta con una puerta abierta',
  '트렁크가 열린 채 기어가 들어갔습니다':
    'Marcha puesta con el maletero abierto',
  '앞 트렁크가 열려 있었습니다':
    'El maletero delantero estaba abierto',
  '전조등을 켠 채 운전석 문을 열었습니다':
    'Puerta del conductor abierta con los faros encendidos',
  '뒷좌석 안전벨트가 풀려 있습니다':
    'Un cinturón trasero está desabrochado',
  '차가 구르지 않게 스스로 P로 바꿨습니다':
    'El coche pasó solo a P para no rodar',
  'P나 N에서 가속 페달을 밟았습니다':
    'Se pisó el acelerador en P o N',
  '가속 페달을 밟은 채 기어를 바꾸려 했습니다':
    'Se intentó cambiar de marcha pisando el acelerador',
  '브레이크를 밟아야 기어가 바뀝니다':
    'Hay que pisar el freno para cambiar de marcha',
  '달리는 중이라 기어를 바꾸지 못했습니다':
    'No se pudo cambiar de marcha en movimiento',
  '기어를 바꾸는 중에 P 버튼이 눌렸습니다':
    'Se pulsó el botón P al cambiar de marcha',
  'N으로 바꾸려면 조금 더 길게 눌러야 합니다':
    'Mantén pulsado un poco más para pasar a N',
  '브레이크와 가속 페달을 함께 밟았습니다':
    'Se pisaron el freno y el acelerador a la vez',
  '가속 페달을 잘못 밟은 것으로 보여 힘을 줄였습니다':
    'Potencia reducida: el acelerador parecía pisado por error',
  '페달을 잘못 밟은 것으로 보여 차가 멈췄습니다':
    'El coche se detuvo: un pedal parecía pisado por error',
  '충전 케이블이 꽂혀 있어 출발할 수 없습니다':
    'No puede arrancar con el cable de carga enchufado',
  '아직 출발할 준비가 되지 않았습니다':
    'Aún no está listo para salir',
  '문이나 트렁크가 열려 있어 천천히만 움직입니다':
    'Puerta o maletero abierto: el coche solo avanza despacio',
  '오래 멈춰 있어 P로 바뀌었습니다':
    'Pasó a P tras mucho tiempo parado',
  '차가 멈춤 상태를 유지하고 있습니다':
    'El coche se mantiene detenido',
  '멈춘 차를 자동으로 잡아 주지 못합니다':
    'El coche no puede mantenerse detenido por sí solo',
  '주차 브레이크에 문제가 있습니다':
    'Hay un problema con el freno de estacionamiento',
  '자동 주차가 중간에 멈췄습니다':
    'El aparcamiento automático se interrumpió',
  '차선을 벗어나려 해서 차가 경고했습니다':
    'El coche avisó de una salida de carril',
  '부딪힐 위험이 있어 차가 스스로 브레이크를 밟았습니다':
    'El coche frenó solo por riesgo de choque',
  '충돌 뒤 두 번째 사고를 막으려고 차가 멈췄습니다':
    'El coche se detuvo tras el choque para evitar otro',
  '충돌할 때 가속 페달이 깊게 밟혀 있었습니다':
    'El acelerador estaba muy pisado durante el choque',
  '자동 긴급 제동을 지금 쓸 수 없습니다':
    'El frenado automático de emergencia no está disponible ahora',
  '차선 이탈을 막아 주는 기능이 잠시 꺼졌습니다':
    'La prevención de salida de carril está desactivada por ahora',
  '자율주행 보조 기능 일부를 잠시 쓸 수 없습니다':
    'Parte de la asistencia a la conducción no está disponible por ahora',
  '부품 문제로 자율주행 보조 기능을 쓸 수 없습니다':
    'Asistencia a la conducción no disponible por una pieza averiada',
  '자율주행 보조를 켜지 못했습니다':
    'No se pudo activar la asistencia a la conducción',
  '길 안내에 맞춰 달리는 기능을 잠시 쓸 수 없습니다':
    'Navegar en Autopilot no está disponible por ahora',
  '핸들 자동 조작을 잠시 쓸 수 없습니다':
    'La dirección automática no está disponible por ahora',
  '핸들 자동 조작이 설정에서 꺼져 있습니다':
    'La dirección automática está desactivada en los ajustes',
  '지금 설정으로는 자율주행 보조를 켤 수 없습니다':
    'No se puede activar la asistencia con los ajustes actuales',
  '이번 주행에서는 자동 차선 변경을 쓸 수 없습니다':
    'El cambio de carril automático no está disponible en este viaje',
  '너무 빨라서 핸들 자동 조작이 꺼졌습니다':
    'La dirección automática se desactivó por exceso de velocidad',
  '가속 페달을 밟고 있어 차가 스스로 멈추지 않습니다':
    'El coche no frena solo mientras pisas el acelerador',
  '자동 속도 조절이 멈춰서 기다리고 있습니다':
    'El control de crucero se detuvo y está esperando',
  '안전벨트가 풀려 차가 속도를 줄였습니다':
    'Cinturón desabrochado: el coche redujo la velocidad',
  '안전벨트를 매야 자동 속도 조절을 쓸 수 있습니다':
    'Abróchate el cinturón para usar el control de crucero',
  '자동 속도 조절(크루즈)을 쓸 수 없습니다':
    'El control de crucero no está disponible',
  '앞에 물체가 있어 자동 속도 조절을 켜지 못했습니다':
    'No se activó el control de crucero: hay algo delante',
  '앞쪽 센서가 가려져 자동 속도 조절이 제한됩니다':
    'Control de crucero limitado: sensor delantero tapado',
  '앞 카메라가 잘 보이지 않습니다':
    'La cámara delantera no ve bien',
  '카메라가 가려져 있습니다':
    'Hay una cámara tapada',
  '카메라 화면이 끊겼습니다':
    'Se perdió la imagen de la cámara',
  '앞유리 안쪽이 더러워 앞 카메라가 흐립니다':
    'Parabrisas sucio por dentro: la cámara delantera ve borroso',
  '카메라가 자리를 맞추는 중입니다':
    'Las cámaras se están calibrando',
  '앞 카메라 각도가 틀어져 있습니다':
    'La cámara delantera está desviada',
  '자율주행 보조가 점검 상태에 있습니다':
    'La asistencia a la conducción está en modo de servicio',
  '옆 사각지대 경고를 잠시 쓸 수 없습니다':
    'El aviso de ángulo muerto no está disponible por ahora',
  '실내 카메라가 운전자를 잘 보지 못합니다':
    'La cámara interior no ve bien al conductor',
  '앞 카메라의 열선이 고장 났습니다':
    'La calefacción de la cámara delantera falló',
  '후방 카메라가 가려져 있습니다':
    'La cámara trasera está tapada',
  '자율주행 보조를 쓰려면 안내 퀴즈를 풀어야 합니다':
    'Completa el cuestionario para usar la asistencia a la conducción',
  '이 지역에서는 자율주행 보조를 쓸 수 없습니다':
    'La asistencia a la conducción no se puede usar en esta región',
  '차가 켠 방향지시등을 직접 껐습니다':
    'Apagaste un intermitente que puso el coche',
  'GPS 안테나 연결이 끊겼습니다':
    'La antena GPS está desconectada',
  '오토파일럿 체험 기간이 끝났습니다':
    'La prueba de Autopilot ha terminado',
  '졸음운전 경고가 작동하지 않습니다':
    'El aviso de somnolencia no funciona',
  '제한 속도 안내가 제대로 작동하지 않습니다':
    'La información del límite de velocidad no funciona bien',
  '화면에 주변 차와 차선이 보이지 않을 수 있습니다':
    'Puede que no se vean coches y carriles en la pantalla',
  '타이어 공기압이 낮습니다':
    'La presión de los neumáticos es baja',
  '타이어 바람이 많이 빠졌습니다':
    'Un neumático ha perdido mucho aire',
  '타이어 공기압이 너무 높습니다':
    'La presión de los neumáticos es demasiado alta',
  '타이어 공기압을 재지 못하고 있습니다':
    'No se puede medir la presión de los neumáticos',
  '뒤 타이어가 많이 닳았습니다':
    'Los neumáticos traseros están muy gastados',
  '브레이크가 약해져 차가 돕고 있습니다':
    'La frenada es más débil y el coche está ayudando',
  '핸들이 무거워질 수 있습니다':
    'La dirección puede volverse dura',
  '브레이크가 너무 뜨겁습니다':
    'Los frenos están demasiado calientes',
  '미끄럼을 막아 주는 기능을 쓸 수 없습니다':
    'El control de estabilidad no está disponible',
  '바퀴 헛돎을 막는 기능이 약해졌습니다':
    'El control de tracción está reducido',
  '바퀴 헛돎을 막는 기능이 꺼져 있습니다':
    'El control de tracción está desactivado',
  '발을 떼도 평소만큼 속도가 줄지 않습니다':
    'El coche frena menos de lo normal al levantar el pie',
  '바퀴가 똑바로 맞춰져 있지 않습니다':
    'Las ruedas no están alineadas',
  '앞 모터가 꺼졌지만 달릴 수 있습니다':
    'El motor delantero está apagado, pero se puede conducir',
  '뒤 모터가 꺼졌습니다':
    'El motor trasero está apagado',
  '모터가 모두 꺼져 달릴 수 없습니다':
    'Todos los motores están apagados y no se puede conducir',
  '차가 곧 꺼집니다':
    'El coche se apagará en breve',
  '차가 스스로를 보호하려고 힘을 줄였습니다':
    'El coche redujo la potencia para protegerse',
  '가속 페달 센서에 문제가 있습니다':
    'Hay un problema con el sensor del acelerador',
  '구동 장치에 문제가 발견됐습니다':
    'Se detectó un problema en el sistema de tracción',
  '기어 오일을 갈 때가 됐습니다':
    'Toca cambiar el aceite de la transmisión',
  '주행거리 숫자가 틀릴 수 있습니다':
    'El cuentakilómetros puede ser incorrecto',
  '배터리가 거의 없습니다':
    'La batería está casi vacía',
  '힘이 줄었고, 세우면 다시 출발하지 못할 수 있습니다':
    'Menos potencia: si paras, quizá no vuelva a arrancar',
  '차를 세우면 다시 출발하지 못할 수 있습니다':
    'Si paras, quizá el coche no vuelva a arrancar',
  '예전만큼 충전되지 않을 수 있습니다':
    'La batería quizá no cargue tanto como antes',
  '배터리 성능이 떨어졌습니다':
    'El rendimiento de la batería ha bajado',
  '배터리를 점검받아야 합니다':
    'Hay que revisar la batería',
  '배터리를 끝까지 채울 수 없습니다':
    'La batería no se puede cargar del todo',
  '차에 문제가 있어 충전할 수 없습니다':
    'No se puede cargar por una avería del coche',
  '출발에 필요한 전기가 준비되지 않았습니다':
    'La energía para arrancar aún no está lista',
  '전기가 부족해 차가 갑자기 멈출 수 있습니다':
    'El coche puede pararse de golpe por falta de energía',
  '전기를 아끼려고 일부 기능이 꺼졌습니다':
    'Se apagaron algunas funciones para ahorrar energía',
  '전기가 부족해 일부 기능이 꺼졌습니다':
    'Se apagaron algunas funciones por falta de energía',
  '보조 배터리를 바꿀 때가 됐습니다':
    'Toca cambiar la batería de bajo voltaje',
  '차가 다시 켜지지 않을 수 있습니다':
    'Puede que el coche no vuelva a encenderse',
  '전기 장치 문제로 운전할 수 없습니다':
    'No se puede conducir por un fallo eléctrico',
  '소프트웨어가 맞지 않아 운전과 충전을 할 수 없습니다':
    'Software incompatible: no se puede conducir ni cargar',
  '예비 전원을 쓸 수 없습니다':
    'La alimentación de reserva no está disponible',
  '냉각수가 부족합니다':
    'Hay poco refrigerante',
  '차가 충전기를 알아보지 못했습니다':
    'El coche no reconoció el cargador',
  '차와 충전기의 연결이 끊겼습니다':
    'Se perdió la conexión entre el coche y el cargador',
  '충전기가 아직 시작하지 않았습니다':
    'El cargador aún no ha empezado',
  '충전기의 자동 결제 확인이 되지 않았습니다':
    'El cargador no confirmó el pago automático',
  '충전기에서 전기가 나오지 않습니다':
    'El cargador no da corriente',
  '충전 커넥터가 제대로 잠기지 않았습니다':
    'El conector de carga no está bien bloqueado',
  '충전 중에 커넥터가 빠졌습니다':
    'El conector se salió durante la carga',
  '완속 충전이 멈춰 차가 곧 다시 시도합니다':
    'La carga AC se detuvo y el coche lo intentará pronto',
  '커넥터가 덜 꽂혀 충전되지 않습니다':
    'El conector no está bien metido y no carga',
  '충전기가 고장을 알려 왔습니다':
    'El cargador avisó de una avería',
  '충전 어댑터가 위험합니다':
    'El adaptador de carga es peligroso',
  '충전구에 문제가 있어 완속 충전이 안 될 수 있습니다':
    'Puede fallar la carga AC por un problema en el puerto',
  '충전 커넥터가 빠지지 않습니다':
    'El conector de carga no sale',
  '충전구가 얼어 커넥터가 빠지지 않을 수 있습니다':
    'Puerto de carga helado: el conector puede quedarse atascado',
  '충전구가 얼어 충전이 느립니다':
    'Puerto de carga helado: carga lenta',
  '충전구 덮개가 제대로 움직이지 않을 수 있습니다':
    'La tapa de carga puede no moverse bien',
  '충전구 덮개를 눌러도 열리지 않을 수 있습니다':
    'La tapa de carga puede no abrirse al pulsarla',
  '이곳의 전기가 고르지 않아 충전이 어렵습니다':
    'La corriente aquí es inestable y cuesta cargar',
  '완속 충전이 제한되고 있습니다':
    'La carga AC está limitada',
  '충전 중에 전기가 끊겼습니다':
    'Se fue la corriente durante la carga',
  '전기가 약해 충전 속도를 줄였습니다':
    'Corriente débil: se redujo la velocidad de carga',
  '전기가 약해 충전이 멈췄습니다':
    'Corriente débil: la carga se detuvo',
  '충전기 전기가 일부만 들어와 충전이 느립니다':
    'El cargador recibe solo parte de la corriente y carga lento',
  '벽 쪽 배선이 뜨거워 충전 속도를 줄였습니다':
    'Cableado de pared caliente: carga más lenta',
  '벽 쪽 배선이 뜨거워 충전을 멈췄습니다':
    'Cableado de pared caliente: carga detenida',
  '충전 커넥터가 뜨거워 충전을 멈췄습니다':
    'Conector caliente: carga detenida',
  '충전 커넥터가 뜨거워 충전 속도를 줄였습니다':
    'Conector caliente: carga más lenta',
  '콘센트나 충전기 접지가 안 돼 충전하지 못합니다':
    'Enchufe o cargador sin toma de tierra: no se puede cargar',
  '누전 차단기가 작동해 충전이 멈췄습니다':
    'Saltó el diferencial y la carga se detuvo',
  '벽걸이 충전기에 문제가 있어 충전되지 않습니다':
    'El cargador de pared tiene un problema y no carga',
  '전기가 너무 많이 흘러 충전이 멈췄습니다':
    'Demasiada corriente: la carga se detuvo',
  '전압이 너무 높아 충전되지 않습니다':
    'Voltaje demasiado alto para cargar',
  '전압이 너무 낮아 충전되지 않습니다':
    'Voltaje demasiado bajo para cargar',
  '벽걸이 충전기 설치가 잘못돼 충전되지 않습니다':
    'Cargador de pared mal instalado: no se puede cargar',
  '벽걸이 충전기가 뜨거워 충전을 멈췄습니다':
    'Cargador de pared caliente: carga detenida',
  '휴대용 충전기가 뜨거워 충전을 멈췄습니다':
    'Cargador portátil caliente: carga detenida',
  '휴대용 충전기가 뜨거워 충전 속도를 줄였습니다':
    'Cargador portátil caliente: carga más lenta',
  '휴대용 충전기의 어댑터 연결부가 뜨겁습니다':
    'La conexión del adaptador del cargador portátil está caliente',
  '휴대용 충전기 어댑터가 덜 끼워져 충전이 느립니다':
    'Adaptador del cargador portátil flojo: carga lenta',
  '주행 중에 차 키를 찾지 못했습니다':
    'No se encontró la llave durante el viaje',
  '차 키의 배터리가 얼마 남지 않았습니다':
    'La pila de la llave se está agotando',
  '등록된 차 키 하나가 곧 만료됩니다':
    'Una llave registrada caduca pronto',
  '폰 키 연결이 끊겼습니다':
    'La llave del teléfono se desconectó',
  '블랙박스 저장 공간이 부족합니다':
    'Queda poco espacio en la dashcam',
  '블랙박스 USB를 읽지 못합니다':
    'No se puede leer el USB de la dashcam',
  '블랙박스 USB가 느려 영상이 빠질 수 있습니다':
    'El USB de la dashcam es lento y puede perder vídeos',
  '꽂혀 있는 USB 기기에 문제가 있습니다':
    'Hay un problema con un dispositivo USB conectado',
  '꽂은 USB 기기를 읽지 못합니다':
    'No se puede leer el dispositivo USB conectado',
  '차 화면 터치에 문제가 있습니다':
    'Hay un problema con la pantalla táctil del coche',
  '차에 맞는 지도가 없습니다':
    'No hay un mapa adecuado para este coche',
  '여기서는 차 호출 기능을 쓸 수 없습니다':
    'La función Convocar no se puede usar aquí',
  '차의 인터넷이 잠시 끊겼습니다':
    'El coche perdió internet un momento',
  '차의 긴급 전화를 쓸 수 없습니다':
    'La llamada de emergencia del coche no está disponible',
  '설정을 바꾸려고 차 화면이 다시 켜집니다':
    'La pantalla se reinicia para cambiar un ajuste',
  '바뀐 설정은 주차한 뒤에 적용됩니다':
    'El nuevo ajuste se aplicará al aparcar',
  '테슬라가 이 차의 점검을 권했습니다':
    'Tesla recomienda revisar este coche',
  '테슬라 서비스가 차를 원격으로 살펴보고 있습니다':
    'El servicio de Tesla está revisando el coche a distancia',
  '실내 감지 센서가 가려져 있습니다':
    'El sensor interior está tapado',
  '자율주행 보조 관련 알림':
    'Aviso de asistencia a la conducción',
  '주차 센서 관련 알림':
    'Aviso de sensores de aparcamiento',
  '배터리 관련 알림':
    'Aviso de batería',
  '충전 관련 알림':
    'Aviso de carga',
  '충전기 관련 알림':
    'Aviso de cargador',
  '모터와 주행 관련 알림':
    'Aviso de motor y conducción',
  '브레이크 관련 알림':
    'Aviso de frenos',
  '주차 브레이크 관련 알림':
    'Aviso de freno de estacionamiento',
  '핸들 관련 알림':
    'Aviso de dirección',
  '차 높이 조절 관련 알림':
    'Aviso de altura de suspensión',
  '에어백과 안전벨트 관련 알림':
    'Aviso de airbag y cinturón',
  '실내 감지 센서 관련 알림':
    'Aviso de sensor interior',
  '차 키와 타이어 센서 관련 알림':
    'Aviso de llave y sensores de neumáticos',
  '뒷좌석 관련 알림':
    'Aviso de asientos traseros',
  '전기 장치 관련 알림':
    'Aviso de sistema eléctrico',
  '차 화면과 통신 관련 알림':
    'Aviso de pantalla y conexión',
  'P가 아닌 상태에서 운전석 문이 열려 있었습니다. 출발 전에 문을 닫아 주세요.':
    'La puerta del conductor estaba abierta sin estar en P. Ciérrala antes de salir.',
  'P가 아닌 상태에서 조수석이나 뒷문이 열려 있었습니다. 출발 전에 문이 모두 닫혔는지 봐 주세요.':
    'La puerta del acompañante o una trasera estaba abierta sin estar en P. Comprueba todas las puertas antes de salir.',
  'P가 아닌 상태에서 뒤 트렁크가 열려 있었습니다. 출발 전에 닫아 주세요.':
    'El maletero estaba abierto sin estar en P. Ciérralo antes de salir.',
  '달리는 중에 덮개가 들리면 앞이 가려집니다. 안전한 곳에 세우고 앞 트렁크를 끝까지 눌러 닫아 주세요.':
    'Si el capó se levanta en marcha, tapa la vista. Para en un lugar seguro y aprieta del todo el maletero delantero.',
  '내리기 전에 전조등이 꺼졌는지 봐 주세요.':
    'Comprueba que los faros estén apagados antes de bajar.',
  '뒷좌석에 탄 사람이 안전벨트를 맸는지 봐 주세요.':
    'Comprueba que los pasajeros de atrás lleven el cinturón.',
  '운전자가 내린 것으로 보고 차가 멈췄습니다. 안전벨트를 매고 문을 닫으면 다시 출발할 수 있습니다.':
    'El coche se detuvo porque parecía que el conductor había bajado. Ponte el cinturón y cierra la puerta para seguir.',
  '차는 움직이지 않습니다. 출발하려면 브레이크를 밟고 D나 R로 바꿔 주세요.':
    'El coche no se mueve. Para salir, pisa el freno y pon D o R.',
  '안전을 위해 기어가 바뀌지 않았습니다. 가속 페달에서 발을 떼고 다시 바꿔 주세요.':
    'Por seguridad no cambió de marcha. Levanta el pie del acelerador e inténtalo de nuevo.',
  '브레이크를 밟은 채로 기어를 다시 바꿔 주세요.':
    'Mantén pisado el freno y cambia de marcha otra vez.',
  '차를 완전히 세운 뒤 D나 R로 바꿔 주세요.':
    'Detén del todo el coche y pon D o R.',
  '화면에서 지금 기어를 확인해 주세요.':
    'Comprueba la marcha actual en la pantalla.',
  '브레이크를 밟고 N을 잠시 누르고 있어 주세요.':
    'Pisa el freno y mantén pulsado N un momento.',
  '안전을 위해 차가 힘을 줄였습니다. 페달 하나만 밟아 주세요.':
    'El coche redujo la potencia por seguridad. Pisa solo un pedal.',
  '브레이크 대신 가속 페달을 밟지 않았는지 확인해 주세요.':
    'Comprueba que no pisaste el acelerador en vez del freno.',
  '브레이크 대신 가속 페달을 밟지 않았는지, 주변이 안전한지 확인해 주세요.':
    'Comprueba que no pisaste el acelerador en vez del freno y que el entorno es seguro.',
  '충전 케이블을 뽑고 충전구를 닫은 뒤 출발해 주세요.':
    'Desenchufa el cable y cierra el puerto de carga antes de salir.',
  '브레이크를 밟고 기어를 다시 바꿔 주세요.':
    'Pisa el freno y cambia de marcha otra vez.',
  '문과 트렁크를 모두 닫아 주세요.':
    'Cierra todas las puertas y el maletero.',
  '다시 출발하려면 브레이크를 밟고 D로 바꿔 주세요.':
    'Para volver a salir, pisa el freno y pon D.',
  '출발하려면 가속 페달을 살짝 밟아 주세요.':
    'Para salir, pisa suavemente el acelerador.',
  '신호 대기나 경사로에서는 브레이크를 계속 밟고 있어 주세요. 반복되면 테슬라 앱에서 서비스를 예약해 주세요.':
    'Mantén el freno pisado en semáforos y cuestas. Si se repite, pide cita en la app de Tesla.',
  '평평한 곳에 세우고 차가 구르지 않는지 확인해 주세요. 반복되면 테슬라 앱에서 서비스를 예약해 주세요.':
    'Aparca en llano y comprueba que el coche no se mueva. Si se repite, pide cita en la app de Tesla.',
  '직접 핸들을 잡고 주차를 마쳐 주세요.':
    'Toma el volante y termina de aparcar tú.',
  '핸들을 두 손으로 잡고 차선 안으로 달려 주세요. 졸리면 쉬었다 가세요.':
    'Sujeta el volante con las dos manos y sigue en tu carril. Si tienes sueño, descansa.',
  '앞차와 거리를 넉넉히 두고, 차와 주변에 이상이 없는지 살펴봐 주세요.':
    'Deja bastante distancia y comprueba que el coche y el entorno estén bien.',
  '다친 사람이 있으면 119에 먼저 연락해 주세요. 움직일 수 있으면 안전한 곳으로 피해 주세요.':
    'Si hay heridos, llama primero al 119. Si puedes moverte, ve a un lugar seguro.',
  '다친 사람이 없는지 먼저 살피고, 차를 점검받아 주세요.':
    'Primero comprueba que no haya heridos y luego haz revisar el coche.',
  '위험할 때 차가 대신 멈춰 주지 않으니 앞차와 거리를 더 두세요. 다음 주행에도 그대로면 서비스를 예약해 주세요.':
    'El coche no frenará por ti en caso de peligro, deja más distancia. Si sigue en el próximo viaje, pide cita.',
  '차선을 직접 잘 지켜 주세요. 보통 다음 주행 때 다시 켜집니다.':
    'Mantente tú en el carril. Suele volver en el próximo viaje.',
  '직접 운전해 주세요. 보통 다음 주행 때 돌아옵니다. 며칠째 그대로면 서비스를 예약해 주세요.':
    'Conduce tú. Suele volver en el próximo viaje. Si dura varios días, pide cita.',
  '운전은 할 수 있습니다. 고치기 전에는 기능이 돌아오지 않으니 서비스를 예약해 주세요.':
    'Puedes conducir. La función no volverá hasta repararlo, pide cita.',
  '지금은 쓸 수 없는 상태입니다. 직접 운전해 주세요.':
    'Ahora no se puede usar. Conduce tú.',
  '차선 변경과 나들목은 직접 운전해 주세요.':
    'Haz tú los cambios de carril y las salidas.',
  '직접 핸들을 잡고 운전해 주세요. 계속되면 카메라가 가려졌는지 봐 주세요.':
    'Sujeta el volante y conduce tú. Si continúa, mira si hay una cámara tapada.',
  '쓰려면 차를 세우고 차 화면의 오토파일럿 설정에서 켜 주세요.':
    'Para usarla, detén el coche y actívala en los ajustes de Autopilot de la pantalla.',
  '차를 세우고 차 화면의 오토파일럿 설정을 확인해 주세요.':
    'Detén el coche y revisa los ajustes de Autopilot en la pantalla.',
  '핸들을 잡으라는 안내를 여러 번 놓쳤습니다. 직접 운전해 주세요.':
    'No atendiste varios avisos de sujetar el volante. Conduce tú.',
  '핸들을 직접 잡고 속도를 줄여 주세요.':
    'Sujeta el volante y reduce la velocidad.',
  '핸들을 직접 잡고 속도를 줄여 주세요. 차를 세워 P로 바꾼 뒤에 다시 쓸 수 있습니다.':
    'Sujeta el volante y reduce la velocidad. Podrás usarla de nuevo tras parar en P.',
  '자동 속도 조절(크루즈) 중에 페달을 밟으면 브레이크는 직접 밟아야 합니다. 맡기려면 발을 떼 주세요.':
    'Si pisas el pedal con el control de crucero, tendrás que frenar tú. Levanta el pie para dejárselo al coche.',
  '다시 출발하려면 가속 페달을 살짝 밟아 주세요.':
    'Para volver a salir, pisa suavemente el acelerador.',
  '안전벨트를 다시 매 주세요.':
    'Vuelve a abrocharte el cinturón.',
  '운전석 안전벨트를 맨 뒤 다시 켜 주세요.':
    'Abrocha el cinturón del conductor y actívalo de nuevo.',
  '직접 페달을 밟아 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Usa tú los pedales. Si continúa, pide cita.',
  '앞을 확인하고 직접 운전해 주세요.':
    'Mira al frente y conduce tú.',
  '직접 운전하고, 차를 세운 뒤 앞 범퍼의 눈이나 흙을 닦아 주세요.':
    'Conduce tú y, al parar, limpia la nieve o suciedad del parachoques delantero.',
  '직접 운전해 주세요. 차를 세운 뒤 앞유리 위쪽을 닦고 김이나 성에를 없애 주세요.':
    'Conduce tú. Al parar, limpia la parte alta del parabrisas y quita el vaho o el hielo.',
  '비, 햇빛, 먼지 때문일 수 있고 대개 저절로 풀립니다. 계속되면 차를 세우고 카메라를 닦아 주세요.':
    'Puede ser por lluvia, sol o polvo y suele pasar solo. Si continúa, para y limpia la cámara.',
  '차선 보조 기능이 멈출 수 있으니 직접 운전해 주세요. 반복되면 서비스를 예약해 주세요.':
    'La ayuda de carril puede detenerse, conduce tú. Si se repite, pide cita.',
  '카메라 앞 유리 안쪽은 직접 닦기 어렵습니다. 서비스에 청소를 예약해 주세요.':
    'El interior del cristal ante la cámara es difícil de alcanzar. Pide cita para limpiarlo.',
  '평소처럼 직접 운전하면 저절로 끝납니다. 160km 넘게 달려도 그대로면 서비스를 예약해 주세요.':
    'Conduce con normalidad y terminará solo. Si sigue tras 160 km, pide cita.',
  '자동 속도 조절이 제한될 수 있습니다. 직접 운전하고 서비스를 예약해 주세요.':
    'El control de crucero puede estar limitado. Conduce tú y pide cita.',
  '끝날 때까지 직접 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Conduce tú hasta que termine. Si continúa, pide cita.',
  '차선을 바꿀 때 고개를 돌려 옆을 직접 확인해 주세요.':
    'Al cambiar de carril, gira la cabeza y comprueba tú el lateral.',
  '룸미러 위 카메라를 가린 물건이 없는지, 렌즈가 깨끗한지 봐 주세요.':
    'Comprueba que nada tape la cámara sobre el retrovisor y que la lente esté limpia.',
  '춥거나 습한 날 카메라에 김이 서릴 수 있습니다. 서비스를 예약해 주세요.':
    'La cámara puede empañarse con frío o humedad. Pide cita.',
  '차를 세우고 번호판 위쪽 카메라를 부드러운 천으로 닦아 주세요.':
    'Detén el coche y limpia la cámara sobre la matrícula con un paño suave.',
  '차를 세우고 차 화면에서 퀴즈를 마쳐 주세요.':
    'Detén el coche y completa el cuestionario en la pantalla.',
  '직접 운전해 주세요.':
    'Conduce tú.',
  '따로 할 일은 없습니다.':
    'No tienes que hacer nada.',
  '지도에서 차 위치가 틀릴 수 있습니다. 서비스를 예약해 주세요.':
    'La posición en el mapa puede ser incorrecta. Pide cita.',
  '계속 쓰려면 테슬라 앱에서 구매해 주세요.':
    'Para seguir usándolo, cómpralo en la app de Tesla.',
  '졸리면 꼭 쉬었다 가세요. 계속되면 서비스를 예약해 주세요.':
    'Si tienes sueño, descansa sin falta. Si continúa, pide cita.',
  '도로 표지판을 직접 확인해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Fíjate tú en las señales. Si continúa, pide cita.',
  '화면 대신 주변을 직접 확인하며 운전해 주세요.':
    'Mira directamente a tu alrededor en vez de la pantalla.',
  '운전석 문 안쪽에 적힌 압력까지 공기를 넣어 주세요. 금방 또 낮아지면 바람이 새는지 점검받아 주세요.':
    'Infla hasta la presión indicada en la puerta del conductor. Si vuelve a bajar pronto, comprueba si hay una fuga.',
  '펑크일 수 있습니다. 급하게 꺾거나 멈추지 말고 안전한 곳에 세운 뒤 타이어를 확인해 주세요.':
    'Puede ser un pinchazo. Evita giros y frenazos, para en un lugar seguro y revisa los neumáticos.',
  '타이어가 식은 뒤 운전석 문 안쪽에 적힌 압력까지 공기를 빼 주세요.':
    'Con los neumáticos fríos, saca aire hasta la presión indicada en la puerta del conductor.',
  '바람이 빠져도 차가 알려 주지 못합니다. 타이어를 눈으로 살피고 서비스를 예약해 주세요.':
    'El coche no puede avisar si pierden aire. Mira los neumáticos y pide cita.',
  '빗길에 미끄러지기 쉽습니다. 앞뒤 타이어를 바꿔 끼우거나 새 타이어로 갈아 주세요.':
    'Es fácil patinar en mojado. Rota los neumáticos o pon unos nuevos.',
  '멈출 때 브레이크를 세게, 떼지 말고 계속 밟아 주세요. 계속되면 바로 점검받아 주세요.':
    'Para parar, pisa fuerte el freno sin soltarlo. Si continúa, revísalo de inmediato.',
  '두 손으로 힘주어 핸들을 돌려 안전한 곳에 세우고, 테슬라 서비스에 연락해 주세요.':
    'Gira con fuerza el volante con las dos manos hasta un lugar seguro, para y contacta con el servicio de Tesla.',
  '속도를 줄이고 브레이크를 덜 쓰면서 식혀 주세요.':
    'Reduce la velocidad y frena menos para que se enfríen.',
  '급하게 돌거나 멈추지 말고 천천히 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Conduce despacio, sin giros ni frenazos. Si continúa, pide cita.',
  '젖은 길에서 급가속을 피해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Evita acelerar fuerte en mojado. Si continúa, pide cita.',
  '눈길이나 진흙에서 빠져나온 뒤에는 차 화면에서 다시 켜 주세요.':
    'Cuando salgas de la nieve o el barro, vuelve a activarlo en la pantalla.',
  '배터리가 가득 찼거나 차가울 때 흔한 일입니다. 브레이크를 더 써 주세요.':
    'Es habitual con la batería llena o fría. Usa más el freno.',
  '핸들을 바로 해도 차가 한쪽으로 쏠릴 수 있습니다. 바퀴 정렬을 점검받아 주세요.':
    'El coche puede irse a un lado con el volante recto. Revisa la alineación.',
  '힘이 약할 수 있으니 여유 있게 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Puede haber poca potencia, conduce con margen. Si continúa, pide cita.',
  '힘이 약할 수 있으니 여유 있게 운전하고 서비스를 예약해 주세요.':
    'Puede haber poca potencia, conduce con margen y pide cita.',
  '안전한 곳에 세우고 비상등을 켠 뒤 테슬라 긴급출동을 불러 주세요.':
    'Para en un lugar seguro, enciende las luces de emergencia y llama a la asistencia en carretera de Tesla.',
  '바로 안전한 곳에 세우고 비상등을 켠 뒤 테슬라 긴급출동을 불러 주세요.':
    'Para de inmediato en un lugar seguro, enciende las luces de emergencia y llama a la asistencia en carretera de Tesla.',
  '속도가 잘 나지 않을 수 있으니 여유 있게 운전해 주세요. 계속되면 서비스를 예약해 주세요.':
    'Puede costarle acelerar, conduce con margen. Si continúa, pide cita.',
  '가속이 평소와 다르면 안전한 곳에 세우고 서비스를 예약해 주세요.':
    'Si la aceleración es distinta, para en un lugar seguro y pide cita.',
  '지금 괜찮아 보여도 다시 생길 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'Aunque parezca bien, puede volver a pasar. Pide cita cuanto antes.',
  '테슬라 앱에서 서비스를 예약해 주세요.':
    'Pide cita en la app de Tesla.',
  '계속되면 서비스를 예약해 주세요.':
    'Si continúa, pide cita.',
  '가까운 충전소에서 바로 충전해 주세요.':
    'Carga ahora mismo en un cargador cercano.',
  '목적지까지 간 뒤에는 더 운전하지 말고 바로 서비스를 예약해 주세요.':
    'Al llegar a tu destino, no conduzcas más y pide cita de inmediato.',
  '안전하고 머물기 편한 곳에 세워 주세요. 알림이 계속되면 서비스를 예약해 주세요.':
    'Para en un lugar seguro y cómodo para esperar. Si el aviso sigue, pide cita.',
  '충전하지 말고 서비스를 예약해 주세요. 타는 냄새나 이상한 소리가 나면 차에서 떨어져 긴급출동을 불러 주세요.':
    'No cargues y pide cita. Si huele a quemado o hay ruidos extraños, aléjate y llama a la asistencia.',
  '갈 수 있는 거리가 줄 수 있습니다. 서비스를 예약해 주세요.':
    'La autonomía puede ser menor. Pide cita.',
  '운전은 할 수 있습니다. 배터리를 30% 이상으로 유지하고 곧 서비스를 예약해 주세요.':
    'Puedes conducir. Mantén la batería por encima del 30 % y pide cita pronto.',
  '운전은 할 수 있지만 가속과 충전이 느려집니다. 30% 이상으로 유지하고 빨리 서비스를 예약해 주세요.':
    'Puedes conducir, pero acelera y carga más despacio. No bajes del 30 % y pide cita rápido.',
  '운전은 할 수 있습니다. 50% 아래로 내려갔을 때 충전하고 서비스를 예약해 주세요.':
    'Puedes conducir. Carga cuando baje del 50 % y pide cita.',
  '충전을 다시 시도하지 말고 서비스를 예약해 주세요. 타는 냄새가 나면 차에서 떨어져 긴급출동을 불러 주세요.':
    'No intentes cargar de nuevo y pide cita. Si huele a quemado, aléjate y llama a la asistencia.',
  '잠시 뒤 브레이크를 밟고 다시 시도해 주세요. 그래도 안 되면 테슬라 서비스에 연락해 주세요.':
    'Espera un poco, pisa el freno e inténtalo de nuevo. Si no va, contacta con el servicio de Tesla.',
  '히터나 열선처럼 꼭 필요하지 않은 것은 끄고, 안전한 곳에 세운 뒤 바로 서비스를 예약해 주세요.':
    'Apaga lo que no necesites, como la calefacción, para en un lugar seguro y pide cita de inmediato.',
  '히터나 화면 일부가 꺼질 수 있습니다. 차 화면에 다른 경고가 함께 떴는지 봐 주세요.':
    'Puede apagarse la calefacción o parte de la pantalla. Mira si hay otros avisos en ella.',
  '히터나 열선처럼 꼭 필요하지 않은 것은 끄고 바로 서비스를 예약해 주세요.':
    'Apaga lo que no necesites, como la calefacción, y pide cita de inmediato.',
  '그대로 두면 차가 켜지지 않을 수 있습니다. 테슬라 앱에서 교체를 예약해 주세요.':
    'Si lo dejas así, puede que el coche no se encienda. Pide el cambio en la app de Tesla.',
  '전기 장치에 문제가 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'Hay un problema eléctrico. Pide cita cuanto antes.',
  '세워 둔 동안 배터리가 더 빨리 줄 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'La batería puede bajar más rápido aparcado. Pide cita cuanto antes.',
  '히터와 에어컨이 약해질 수 있습니다. 직접 채우지 말고 서비스를 예약해 주세요.':
    'La calefacción y el aire pueden debilitarse. No lo rellenes tú y pide cita.',
  '커넥터를 뺐다가 끝까지 다시 꽂아 주세요. 안 되면 다른 충전기를 써 주세요.':
    'Saca el conector y vuelve a meterlo hasta el fondo. Si no va, usa otro cargador.',
  '충전기가 켜져 있는지 보고 커넥터를 다시 꽂아 주세요. 안 되면 다른 충전기를 써 주세요.':
    'Comprueba que el cargador esté encendido y enchufa de nuevo. Si no va, usa otro cargador.',
  '카드를 대거나 충전 앱에서 시작을 눌러야 할 수 있습니다. 충전기 화면의 안내를 따라 주세요.':
    'Quizá debas acercar una tarjeta o pulsar inicio en la app de carga. Sigue la pantalla del cargador.',
  '카드나 충전 앱으로 충전을 시작해 주세요.':
    'Inicia la carga con una tarjeta o la app.',
  '충전기 전원을 확인하거나 다른 충전기를 써 주세요.':
    'Comprueba que el cargador tenga corriente o usa otro.',
  '커넥터를 끝까지 밀어 넣어 주세요. 충전구에 이물질이 없는지도 봐 주세요.':
    'Mete el conector hasta el fondo. Mira también si hay suciedad en el puerto.',
  '다시 충전하려면 커넥터를 꽂아 주세요. 뺄 때는 충전을 먼저 멈춰 주세요.':
    'Para cargar de nuevo, enchufa el conector. Antes de sacarlo, detén la carga.',
  '기다리면 됩니다. 급하면 커넥터를 뺐다가 다시 꽂아 주세요.':
    'Solo hay que esperar. Si tienes prisa, desenchufa y vuelve a enchufar.',
  '충전기 화면을 확인하고 다른 충전기를 써 주세요.':
    'Mira la pantalla del cargador y usa otro.',
  '충전을 완전히 멈춘 뒤에 어댑터를 빼 주세요. 이 어댑터는 다시 쓰지 마세요.':
    'Detén del todo la carga antes de quitar el adaptador. No lo uses más.',
  '슈퍼차저는 쓸 수 있습니다. 되도록 빨리 서비스를 예약해 주세요.':
    'Puedes usar los Supercargadores. Pide cita cuanto antes.',
  '차 화면에서 잠금을 다시 풀어 주세요. 그래도 안 빠지면 트렁크 안쪽의 충전구 수동 해제 끈을 당겨 주세요.':
    'Desbloquéalo otra vez en la pantalla. Si no sale, tira del desbloqueo manual del puerto dentro del maletero.',
  '테슬라 앱에서 성에 제거를 켜고 잠시 뒤 다시 빼 주세요.':
    'Activa el deshielo en la app de Tesla, espera un poco e inténtalo de nuevo.',
  '테슬라 앱에서 성에 제거를 켜고 커넥터를 다시 꽂아 주세요.':
    'Activa el deshielo en la app de Tesla y vuelve a enchufar.',
  '덮개를 닫았다가 다시 열어 주세요. 반복되면 서비스를 예약해 주세요.':
    'Cierra la tapa y ábrela de nuevo. Si se repite, pide cita.',
  '차 화면이나 테슬라 앱에서 열어 주세요.':
    'Ábrela desde la pantalla o la app de Tesla.',
  '다른 콘센트나 다른 충전소를 써 주세요.':
    'Usa otro enchufe u otra estación.',
  '커넥터를 뺐다가 다른 곳에서 충전해 주세요. 여러 곳에서 그러면 서비스를 예약해 주세요.':
    'Desenchufa y carga en otro sitio. Si pasa en varios, pide cita.',
  '충전기와 차단기가 내려가지 않았는지 확인해 주세요.':
    'Comprueba que no hayan saltado el cargador ni el interruptor.',
  '연장선을 쓰고 있다면 빼 주세요. 계속되면 전기 기술자에게 배선 점검을 맡겨 주세요.':
    'Si usas un alargador, quítalo. Si continúa, que un electricista revise el cableado.',
  '급하면 다른 충전기를 써 주세요.':
    'Si tienes prisa, usa otro cargador.',
  '콘센트나 충전기 배선이 헐거울 수 있습니다. 전기 기술자에게 점검을 맡겨 주세요.':
    'El cableado del enchufe o cargador puede estar flojo. Que lo revise un electricista.',
  '이 콘센트나 충전기를 쓰지 말고 전기 기술자에게 점검을 맡겨 주세요.':
    'No uses este enchufe o cargador y que lo revise un electricista.',
  '식은 뒤 커넥터와 충전구에 이물질이나 물기가 없는지 보고 다시 꽂아 주세요.':
    'Cuando se enfríe, mira que el conector y el puerto estén limpios y secos y enchufa de nuevo.',
  '커넥터와 충전구에 이물질이나 물기가 없는지 봐 주세요.':
    'Comprueba que el conector y el puerto estén limpios y secos.',
  '감전을 막으려고 멈춘 것입니다. 다른 곳에서 충전하고 전기 기술자에게 접지 점검을 맡겨 주세요.':
    'Se detuvo para evitar una descarga. Carga en otro sitio y que un electricista revise la toma de tierra.',
  '커넥터가 젖거나 상하지 않았는지 보고 다시 꽂아 주세요. 반복되면 쓰지 말고 점검받아 주세요.':
    'Comprueba que el conector no esté mojado ni dañado y enchufa de nuevo. Si se repite, no lo uses y hazlo revisar.',
  '커넥터를 빼고 충전기 차단기를 껐다가 켜 주세요. 그래도 안 되면 충전기 점검을 맡겨 주세요.':
    'Desenchufa y apaga y enciende el interruptor del cargador. Si no va, haz revisar el cargador.',
  '차 화면에서 충전 전류를 낮추고 다시 꽂아 주세요.':
    'Baja la corriente de carga en la pantalla y enchufa de nuevo.',
  '다른 곳에서 충전하고 전기 기술자에게 점검을 맡겨 주세요.':
    'Carga en otro sitio y que lo revise un electricista.',
  '충전기를 설치한 곳이나 관리실에 점검을 맡겨 주세요.':
    'Pide al instalador o a la administración del edificio que revise el cargador.',
  '충전기가 식은 뒤 다시 시도해 주세요. 반복되면 충전기 점검을 맡겨 주세요.':
    'Inténtalo cuando el cargador se enfríe. Si se repite, hazlo revisar.',
  '그늘에서 식힌 뒤 다시 꽂아 주세요. 반복되면 서비스를 예약해 주세요.':
    'Déjalo enfriar a la sombra y enchufa de nuevo. Si se repite, pide cita.',
  '충전기를 덮은 물건을 치우고 햇볕을 피해 주세요.':
    'Quita lo que cubra el cargador y evita el sol directo.',
  '식힌 뒤 어댑터를 끝까지 다시 끼워 주세요. 반복되면 서비스를 예약해 주세요.':
    'Déjalo enfriar y mete el adaptador hasta el fondo. Si se repite, pide cita.',
  '어댑터를 뺐다가 끝까지 다시 끼워 주세요.':
    'Saca el adaptador y vuelve a meterlo hasta el fondo.',
  '시동을 끄면 다시 출발하지 못할 수 있습니다. 폰이나 카드 키가 차 안에 있는지 확인해 주세요.':
    'Si apagas el coche, quizá no vuelva a arrancar. Comprueba que el teléfono o la tarjeta llave estén dentro.',
  '키 배터리를 바꾸거나 충전해 주세요. 카드 키도 챙겨 두세요.':
    'Cambia o carga la pila de la llave. Lleva también la tarjeta llave.',
  '10분 뒤 지워집니다. 계속 쓰려면 키를 다시 등록해 주세요.':
    'Se borrará en 10 minutos. Para seguir usándola, regístrala de nuevo.',
  '폰의 블루투스가 켜져 있는지 보고, 안 되면 카드 키를 써 주세요.':
    'Comprueba que el Bluetooth del teléfono esté activo. Si no va, usa la tarjeta llave.',
  '새 영상이 저장되지 않을 수 있습니다. 차 화면에서 오래된 영상을 지우거나 더 큰 USB로 바꿔 주세요.':
    'Puede que no se guarden vídeos nuevos. Borra los antiguos en la pantalla o usa un USB más grande.',
  '영상이 저장되지 않습니다. USB를 다시 꽂고, 그래도 안 되면 차 화면에서 포맷하거나 새것으로 바꿔 주세요. 포맷하면 영상이 지워집니다.':
    'No se guardan los vídeos. Enchufa de nuevo el USB; si no va, formatéalo en la pantalla o cámbialo. Al formatear se borran los vídeos.',
  '더 빠른 USB로 바꾸고 글로브박스 안의 단자에 꽂아 주세요.':
    'Usa un USB más rápido en el puerto de la guantera.',
  '차 화면이 꺼졌다 켜질 수 있습니다. USB 기기를 빼 주세요.':
    'La pantalla puede apagarse y encenderse. Quita el dispositivo USB.',
  '뺐다가 다시 꽂아 주세요. 안 되면 다른 USB를 써 주세요.':
    'Sácalo y vuelve a enchufarlo. Si no va, usa otro USB.',
  '차를 세우고 핸들의 양쪽 휠을 함께 길게 눌러 화면을 다시 켜 주세요.':
    'Detén el coche y mantén pulsadas las dos ruedas del volante para reiniciar la pantalla.',
  '와이파이에 연결해 지도를 새로 받아 주세요.':
    'Conéctate a una wifi y descarga de nuevo el mapa.',
  '사유지에서만 쓸 수 있는 기능입니다.':
    'Esta función solo se puede usar en propiedad privada.',
  '통신이 되는 지역으로 돌아오면 다시 연결됩니다.':
    'Se reconectará cuando vuelvas a tener cobertura.',
  '사고가 나면 폰으로 직접 119에 전화해 주세요. 계속되면 서비스를 예약해 주세요.':
    'En caso de accidente, llama al 119 con tu teléfono. Si continúa, pide cita.',
  '잠시 기다려 주세요.':
    'Espera un momento.',
  '따로 할 일은 없습니다. 하루가 지나도 그대로면 테슬라에 문의해 주세요.':
    'No tienes que hacer nada. Si sigue tras un día, consulta a Tesla.',
  '실내등 근처에 붙이거나 걸어 둔 물건을 치워 주세요.':
    'Quita lo que esté pegado o colgado cerca de la luz interior.',
  '같은 이상이 {days}일 나타났습니다':
    'El mismo problema apareció en {days} días',
  '{fault}. 날짜와 횟수를 보증 지킴이에 모아 두었습니다. 그대로 서비스에 보낼 수 있습니다.':
    '{fault}. Las fechas y las veces están reunidas en Control de garantía, listas para enviarlas al servicio.',
  '새 차 교환·환불 기간이 곧 끝납니다':
    'El plazo de cambio o reembolso del coche nuevo termina pronto',
  '기본 보증이 곧 끝납니다':
    'La garantía básica termina pronto',
  '배터리와 모터 보증이 곧 끝납니다':
    'La garantía de la batería y los motores termina pronto',
  '지금처럼 타면 {date}에 끝납니다. 불편한 곳이 있으면 그 전에 서비스에 접수해 주세요.':
    'A tu ritmo actual termina el {date}. Si algo te molesta, comunícalo al servicio antes.',
  '수리 기간이 모두 합쳐 30일을 넘었습니다':
    'Las reparaciones han durado más de 30 días en total',
  '{fault}: 교환이나 환불을 신청할 수 있는 조건일 수 있습니다. 보증 지킴이에서 확인해 주세요.':
    '{fault}: puede que cumplas las condiciones para pedir un cambio o un reembolso. Compruébalo en Control de garantía.',
  '티맵을 켜고 출발하세요':
    'Abre TMAP antes de salir',
  '네이버지도를 켜고 출발하세요':
    'Abre Naver Map antes de salir',
  '누르면 {place}까지 길 안내가 열립니다. 보험 할인에 필요한 500km 중 약 {km}km를 달렸습니다.':
    'Toca para abrir la ruta a: {place}. Llevas unos {km} de los 500 km necesarios para el descuento del seguro.',
  '차에 찍은 목적지':
    'destino fijado en el coche',
  '보험 할인에 필요한 거리를 채운 것 같습니다':
    'Parece que ya tienes la distancia para el descuento del seguro',
  '내비 앱에서 운전점수와 거리를 확인하고 보험료 지킴이에 적어 주세요.':
    'Consulta tu puntuación y la distancia en la app de navegación y anótalas en Guardián del seguro.',
  '자동차보험 만기가 {days}일 남았습니다':
    'Tu seguro del coche termina en {days} días',
  '점수와 거리를 채웠습니다. 갱신 견적을 받을 때 안전운전 할인을 꼭 넣으세요.':
    'Ya tienes la puntuación y la distancia. No olvides añadir el descuento por conducción segura al presupuesto de renovación.',
  '안전운전 할인에 필요한 거리가 약 {km}km 남았습니다. 갱신 전까지 내비 앱을 켜고 달려 주세요.':
    'Faltan unos {km} km para el descuento por conducción segura. Lleva abierta la app de navegación hasta la renovación.',
  '내비 앱에서 운전점수와 거리를 확인하고, 갱신 견적에 안전운전 할인을 넣으세요.':
    'Consulta tu puntuación y la distancia en la app de navegación y añade el descuento por conducción segura al presupuesto de renovación.',
};
