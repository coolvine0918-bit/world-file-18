import { loadSaveData, saveSheetWebhookUrl } from './storage.js';

// 교사용 Google Apps Script 웹 앱 URL을 여기에 직접 붙여넣어 배포하면
// 학생들이 별도 설정 없이 바로 구글 시트에 성적이 자동 기록됩니다.
export const DEFAULT_SHEET_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycbzCgS0w-tOF7JZLoWB2CYYSfNFX-MzqQnKphQwN9MX_vkJa_5RW2Mq3Wu9HAfej-av33Q/exec';

export function getSheetWebhookUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const queryUrl = params.get('sheetUrl')?.trim();
    if (queryUrl) {
      saveSheetWebhookUrl(queryUrl);
      return queryUrl;
    }
  } catch {
    // ignore URL parsing errors
  }
  if (DEFAULT_SHEET_WEBHOOK_URL) {
    return DEFAULT_SHEET_WEBHOOK_URL;
  }
  const save = loadSaveData();
  return save.sheetWebhookUrl || '';
}

export async function logGradeToSheet({
  studentName,
  category = '도시',
  continent = '',
  country = '',
  city = '',
  rank = 'C',
  score = 0,
  firstTryRate = '',
  wrongCount = '',
  elapsedSeconds = '',
  wonRival = '',
}) {
  const url = getSheetWebhookUrl();
  if (!url) {
    return { sent: false, reason: 'no_webhook_url' };
  }

  const payload = {
    recordedAt: new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }),
    studentName: studentName || '이름없음',
    category,
    continent,
    country,
    city,
    rank,
    score,
    firstTryRate,
    wrongCount,
    elapsedSeconds,
    wonRival,
  };

  try {
    await fetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });
    return { sent: true };
  } catch (err) {
    console.warn('구글 시트 성적 전송 실패:', err);
    return { sent: false, reason: err.message };
  }
}
