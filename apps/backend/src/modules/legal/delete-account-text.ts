import type { LegalSection, LegalText } from './legal-page';
import { rows } from './privacy-text';

/** Google Play asks for a page where someone without the app can have the account erased. Keep it in step with privacy-text.ts. */
export const deleteAccountText: LegalText = (it) => ({
  title: '계정\n지우기',
  lead: `${it.operator}에서 운영하는 VoltFlow 앱의 계정과 정보를 지우는 방법입니다.`,
  dated: false,
  sections: [
    {
      id: 'app', title: '앱에서 바로 지우기',
      body: `<ol>
<li>VoltFlow 앱을 열고 로그인합니다.</li>
<li>아래쪽의 <b>설정</b>을 누릅니다.</li>
<li><b>계정 지우기</b>를 누르고 한 번 더 확인합니다.</li>
</ol>
<p>누르는 즉시 지우며 되살릴 수 없습니다.</p>`,
    },
    {
      id: 'mail', title: '앱 없이 요청하기',
      body: `<p>앱을 이미 지웠다면 <b>${it.email}</b>로 "계정 지우기"라고 보내 주세요. 가입할 때 쓴 로그인 방법(카카오, Google, Apple)과 그 계정의 이메일을 함께 적어 주세요.</p>
<p>본인인지 확인한 뒤 지우고, 10일 안에 결과를 알려 드립니다. 계정은 그대로 두고 차 위치 같은 일부 정보만 지워 달라고 요청할 수도 있습니다.</p>`,
    },
    {
      id: 'erased', title: '지우는 정보',
      body: '<p>로그인 정보, 테슬라 연결, 차 정보, 충전과 주행 기록, 차 위치, 등록한 장소, 자동화, 알림, 보증과 보험 기록, 임시 키, 구독 상태를 지웁니다. 앱에서 지우면 그 폰에 있는 주행 일기의 사진과 글도 지워집니다.</p>',
    },
    {
      id: 'kept', title: '남는 정보',
      body: rows([
        ['백업 파일', '14일쯤 뒤에 사라집니다'],
        ['체험한 차의 표시', '같은 차의 체험이 반복되지 않도록, 차대번호를 되돌릴 수 없게 바꾼 값과 체험을 시작한 때만 보관합니다'],
        ['차 연결 해제 대기 정보', '계정을 지울 때 테슬라가 응답하지 않으면 연결을 끊으려고 암호화된 인증값과 차대번호만 잠시 보관하며, 해제되거나 최대 7일이 지나면 자동으로 지웁니다'],
        ['접속 기록', '정해진 용량이 차면 오래된 것부터 자동으로 지웁니다'],
        ['결제 내역', '구독을 판매한 Apple이나 Google이 각자의 방침에 따라 보관합니다'],
      ]),
    },
    {
      id: 'subscription', title: '구독은 따로 해지하기',
      body: '<p>계정을 지워도 스토어의 구독은 해지되지 않습니다. Google Play나 App Store의 구독 화면에서 먼저 해지해 주세요.</p>',
    },
  ] satisfies LegalSection[],
});
