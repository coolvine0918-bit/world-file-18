/**
 * [구글 시트 성적 자동 기록용 Google Apps Script]
 * 대상 스프레드시트: https://docs.google.com/spreadsheets/d/1A7kNecwcl1c4VPapt1GeZ3amA0qVySgbxHgbnQ4JhxE/edit
 *
 * 사용 방법:
 * 1. 위 구글 시트를 열고 상단 메뉴 [확장 프로그램] -> [Apps Script] 클릭
 * 2. 기존 코드를 모두 지우고 아래 코드를 그대로 붙여넣기 후 저장(Ctrl+S)
 * 3. 우측 상단 [배포] -> [새 배포] -> 유형: [웹 앱]
 *    - 실행 주체: 나(본인 계정)
 *    - 액세스 권한이 있는 사용자: 모든 사용자
 * 4. 생성된 웹 앱 URL(https://script.google.com/macros/s/.../exec)을 복사해
 *    게임 첫 화면의 [교사용 시트 연동 설정] 또는 engine/sheetLogger.js의 DEFAULT_SHEET_WEBHOOK_URL에 입력
 */

function doPost(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    var data = JSON.parse(e.postData.contents);

    sheet.appendRow([
      data.recordedAt || new Date().toLocaleString('ko-KR'),
      data.studentName || '',
      data.category || '',
      data.continent || '',
      data.country || '',
      data.city || '',
      data.rank || '',
      data.score || 0,
      data.firstTryRate !== undefined ? data.firstTryRate : '',
      data.wrongCount !== undefined ? data.wrongCount : '',
      data.elapsedSeconds !== undefined ? data.elapsedSeconds : '',
      data.wonRival || ''
    ]);

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
