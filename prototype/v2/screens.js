const st=(t='9:41')=>`<div class="st"><span>${t}</span><span>5G&nbsp; 100</span></div>`;
const tab=n=>`<div class="tab">${[['car','차'],['bolt','충전'],['road','주행'],['bell','알림']].map(([k,t],x)=>`<div class="${x==n?'on':''}">${ic(k,26)}${t}</div>`).join('')}</div>`;
const home=(off)=>`<div class="ph home ${off?'off':''}" id="${off?'asleep':'home'}">${st(off?'4:20':'9:41')}
<div class="top"><span>모델 Y ${ic('down',18)}</span><span style="font-size:14px;font-weight:600;color:var(--sub)">${off?'새벽 1:20 기록':'방금 확인함'}</span></div>
<div class="soc">72<small>%</small></div><div class="rng">${off?'자기 전 기록<b>312 km</b>':'갈 수 있는 거리<b>312 km</b>'}</div>
<div class="bay"><div class="paint" style="height:72%"></div><div class="gloss"></div>
<div class="stop" style="left:34px"></div><div class="stop" style="right:34px"></div>${car({id:off?'o':'h',off})}</div>
${off?'<div class="lamp"></div>':''}
<div class="hit" style="left:204px;top:262px;width:88px;color:${off?'#dfe8e4':'#10231c'}">앞 트렁크<em>열기</em></div>
<div class="hit" style="left:198px;top:432px;width:100px;color:#fff">${ic('lock',34)}<br>잠겨 있음<em>눌러서 열기</em></div>
<div class="hit" style="left:204px;top:592px;width:88px;color:${off?'#dfe8e4':'#10231c'};font-size:14px">트렁크 열기</div>
<div class="side" style="top:250px">${off?`<p><b>자는 중</b>3시간째</p><p>깨우지 않고<br>마지막 기록을<br>보여줍니다</p>`:`<p>실내<b>21°</b></p><p>바깥<b>3°</b></p><p>감시 모드<b>켜짐</b></p>`}</div>
<div class="acts"><div>${ic('fan',28)}${off?'깨워서 히터 켜기':'히터 켜기'}</div><div>${ic('nav',28)}길 보내기</div><div>${ic('key',28)}키 빌려주기</div></div>${tab(0)}</div>`;

const X=h=>((h+12)%24)/24*100; // 정오에서 다음 정오까지
const se=(n,d,w,s,e,c)=>`<div class="se"><span>${n}<em>${d}</em></span><span>${w}원</span><s></s><u style="left:${X(s)}%;width:${(e-s+24)%24/24*100}%;background:${c}"></u></div>`;
const charge=`<div class="ph pg" id="charge">${st()}<h1><span style="display:flex;align-items:center;gap:4px">12월 ${ic('down',22)}</span>${ic('share',24)}</h1>
<div class="won">38,688<small>원</small></div><p class="sub" style="margin-top:10px">네 번 충전해 134.9 kWh를 채웠습니다</p>
<div class="vs"><i class="a">전기 38,688원</i><i class="b"><span>휘발유였다면</span><span>113,300원</span></i></div>
<h2 style="margin-top:30px">충전한 시간</h2>
<div class="day">
<div class="ax"><span style="left:0;transform:none">낮 12시</span><span style="left:${X(22)+20.8}%;color:var(--night)">전기가 싼 밤 10시~아침 8시</span></div>
${se('우리 아파트','22일','8,064',23.17,6.33,'var(--night)')}${se('하남 슈퍼차저','20일','12,830',19.33,19.75,'#5f726a')}${se('판교 환경부 급속','14일','10,234',14.08,14.53,'#5f726a')}${se('우리 아파트','8일','7,560',22.5,5.2,'var(--night)')}</div>${tab(1)}</div>`;
const R='M52 318C52 262 96 268 118 240S116 178 160 166S236 188 262 150S282 96 338 92';
const drive=`<div class="ph pg" id="drive"><div class="map"><svg viewBox="0 0 390 392" width="390" height="392" fill="none">
<g stroke="#d3dbd7" stroke-width="13"><path d="M-10 214L400 300M80 -10L150 400M250 -10L330 400M-10 120L400 40"/></g>
<g stroke-linecap="round"><path d="${R}" stroke="#26322d" stroke-width="30"/><path d="${R}" stroke="#fff" stroke-width="24"/><path d="${R}" stroke="#26322d" stroke-width="20.500"/><path d="${R}" stroke="#ffc91f" stroke-width="2.600" stroke-dasharray="11 10" stroke-linecap="butt"/></g>
<rect x="37" y="303" width="30" height="30" rx="5" fill="#00915f" stroke="#fff" stroke-width="4"/><circle cx="338" cy="92" r="13" fill="#ffc91f" stroke="#fff" stroke-width="4"/>
<g font-family="WS" font-weight="800" font-size="16" fill="#10231c"><text x="80" y="330">집</text><text x="352" y="66" text-anchor="end">판교 회사</text></g></svg></div>
${st()}<h1 style="position:relative">오늘 아침 출근</h1>
<div class="dr" style="top:400px"><div class="nums"><div>거리<b>24.6<small>km</small></b></div><div>시간<b>31<small>분</small></b></div><div>1 kWh로 달린 거리<b>6.2<small>km</small></b></div></div>
<div style="margin-top:20px"><div class="row"><span>판교에서 하남까지<em>어제 저녁 6:40, 바깥 6°</em></span><span>31.2 km<em>1 kWh로 6.9 km</em></span></div><div class="row"><span>집에서 판교까지<em>어제 아침 8:09, 바깥 1°</em></span><span>24.6 km<em>1 kWh로 5.8 km</em></span></div></div>
<div style="margin:6px -24px 0;padding:18px 24px;background:#fff;display:flex;justify-content:space-between;align-items:center;height:110px"><div><p class="sub" style="font-size:13px">배터리 용량</p><b style="font-size:21px;font-weight:800;letter-spacing:-.02em;line-height:1.3">새 차 때의<br>96.4%</b></div>
<svg width="170" height="74" viewBox="0 0 170 74" fill="none"><path d="M0 10H170" stroke="#cbd4d0" stroke-width="2" stroke-dasharray="4 5"/><path d="M4 11C40 16 60 26 96 30S140 38 160 40" stroke="#00915f" stroke-width="5" stroke-linecap="round"/><circle cx="160" cy="40" r="6" fill="#fff" stroke="#00915f" stroke-width="4"/><g font-family="WS" font-size="12" font-weight="600" fill="#53665e"><text x="0" y="70">출고</text><text x="170" y="70" text-anchor="end">24,810 km</text></g></svg></div></div>${tab(2)}</div>`;
const alerts=`<div class="ph pg" id="alerts">${st()}<h1>알림</h1>
<div class="warn"><h2>주차 중에 배터리가<br>빨리 줄고 있습니다</h2><p class="sub">어젯밤 4시간 동안 3% 줄었습니다. 감시 모드가 켜져 있으면 이렇게 줄 수 있습니다.</p><div class="btn">감시 모드 끄기</div></div>
<div style="margin-top:12px"><div class="row" style="border:0"><span>충전기가 꽂혀 있지 않습니다<em>어제 밤 9:00, 배터리 46%</em></span></div><div class="row"><span>12월 14일 충전 요금을 확인해 주세요<em>충전소 요금을 찾지 못해 평균으로 계산했습니다</em></span></div></div>
<h2 style="margin-top:22px;padding-bottom:12px">알아서 해 주는 일</h2>
<div class="row"><span>밤 9시에 충전기가 빠져 있으면 알림<em>집에 있고 배터리가 50% 아래일 때</em></span><i class="tg"></i></div><div class="row"><span>추운 평일 아침에 히터 켜기<em>아침 7:50, 바깥이 5° 아래일 때</em></span><i class="tg"></i></div><div class="row"><span>집에 오면 80%까지만 충전<em>꺼 둠</em></span><i class="tg n"></i></div>${tab(3)}</div>`;
const login=`<div class="ph login" id="login">${st()}<div class="floor"></div>${car({id:'l',beams:1})}<h1>오늘 충전,<br>얼마였는지<br>바로 압니다</h1>
<div class="in"><div class="btn" style="background:#fee500">카카오로 시작하기</div><div class="btn" style="background:#fff">Apple로 시작하기</div><div class="btn" style="background:#26322d;color:#fff">Google로 시작하기</div></div></div>`;
var more=[charge,drive,alerts,login]; // 임시 키 화면은 실제 페이지로 만들었다: apps/backend/src/modules/temp-keys/temp-key-page.ts
