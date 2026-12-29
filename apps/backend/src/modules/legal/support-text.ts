import type { LegalSection, LegalText } from './legal-page';
import { rows } from './privacy-text';

/** Support and contact page shown at /support and proxied by https://voltflow.co.kr/ for App Store & users. */
export const supportText: LegalText = (it) => ({
  title: '고객\n지원',
  lead: `${it.operator}에서 운영하는 테슬라 오너용 앱 VoltFlow의 안내와 문의처입니다.`,
  dated: false,
  sections: [
    {
      id: 'contact', title: '문의하기',
      body: `<p>앱 이용, 오류, 결제, 개인정보에 관한 문의는 아래 연락처로 보내 주세요. 확인한 뒤 차례로 답해 드립니다.</p>
${rows([
    ['운영자', it.operator],
    ...(it.representative ? [['대표자', it.representative]] : []),
    ['이메일', it.email],
    ['전화', it.phone],
    ['주소', it.address],
    ...(it.registration ? [['사업자·통신판매업', it.registration]] : []),
  ])}`,
    },
    {
      id: 'help', title: '자주 묻는 질문',
      body: `<ul>
<li><b>차 없이 둘러보기</b>: 로그인 화면에서 <b>로그인 없이 샘플 차로 둘러보기</b>를 누르면 계정이나 차가 없어도 모든 화면을 볼 수 있습니다.</li>
<li><b>차 위치 동의와 삭제</b>: 폰의 위치는 모으지 않습니다. 차 위치는 앱의 <b>설정 &gt; 차 위치</b>에서 언제든 멈추거나 동의를 거두고 바로 지울 수 있습니다.</li>
<li><b>구독 해지와 환불</b>: Pro 구독은 App Store 또는 Google Play의 구독 화면에서 언제든 해지할 수 있으며, 환불은 각 스토어 정책을 따릅니다.</li>
<li><b>계정 지우기</b>: 앱의 <b>설정 &gt; 계정 지우기</b>에서 바로 지울 수 있습니다. 앱을 지웠다면 <a href="/delete-account">계정 지우기 안내</a>를 따라 이메일로 요청해 주세요.</li>
</ul>`,
    },
    {
      id: 'links', title: '약관과 안내',
      body: `<ul>
<li><a href="/privacy">개인정보 처리방침</a></li>
<li><a href="/terms">이용약관</a></li>
<li><a href="/delete-account">계정 지우기 안내</a></li>
</ul>
<p>VoltFlow는 Tesla, Inc.가 만들거나 보증한 앱이 아닙니다. Tesla와 테슬라는 Tesla, Inc.의 상표입니다.</p>`,
    },
  ] satisfies LegalSection[],
});
