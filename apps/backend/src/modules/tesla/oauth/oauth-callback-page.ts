export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderOauthCallbackHtml(result: { kind: 'connected' } | { kind: 'error'; error: string }): string {
  const body =
    result.kind === 'connected'
      ? `<h1>테슬라 계정이 연결되었습니다</h1>
<p>이 창을 닫고 VoltFlow 앱으로 돌아가 주세요.</p>
<p>다음 단계는 차량 옆에서 Tesla 앱으로 Virtual Key를 승인하는 것입니다. VoltFlow는 이 단계에서 차량 명령을 보내지 않습니다.</p>`
      : `<h1>테슬라 계정 연결에 실패했습니다</h1>
<p>오류 코드: ${escapeHtml(result.error.slice(0, 64))}</p>
<p>앱에서 계정 연결을 다시 시작해 주세요.</p>`;

  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex">
<title>VoltFlow</title>
</head>
<body>
${body}
</body>
</html>`;
}
