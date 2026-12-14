const REQUIRED_DOMAINS = ['정치', '경제', '사회문화', '역사', '지리·환경'];

const cache = {
  continents: null,
  caseTypes: null,
  countries: new Map(),
};

async function fetchJson(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`데이터 로드 실패 (${res.status}): ${url}`);
  }
  return res.json();
}

export async function loadContinents() {
  if (cache.continents) return cache.continents;
  const data = await fetchJson('./data/continents.json');
  if (!Array.isArray(data?.continents) || data.continents.length !== 6) {
    throw new Error('continents.json 스키마 오류: 6개 대륙이 필요합니다.');
  }
  cache.continents = data.continents;
  return cache.continents;
}

export async function loadCaseTypes() {
  if (cache.caseTypes) return cache.caseTypes;
  const data = await fetchJson('./data/caseTypes.json');
  cache.caseTypes = data;
  return data;
}

export function validateCountryData(data) {
  if (!data || typeof data.id !== 'string' || typeof data.country !== 'string') {
    throw new Error('국가 데이터 필수 식별자가 누락되었습니다.');
  }
  if (!Array.isArray(data.options) || data.options.length !== 4) {
    throw new Error(`${data.id}: options는 정확히 4개여야 합니다.`);
  }
  if (!data.mapImage || !data.spawnPos || !Array.isArray(data.suspectPositions) || data.suspectPositions.length !== 4) {
    throw new Error(`${data.id}: 지도 탐험 필드(mapImage, spawnPos, suspectPositions[4])가 누락되었습니다.`);
  }
  if (
    !Number.isInteger(data.answerIndex) ||
    data.answerIndex < 0 ||
    data.answerIndex >= data.options.length
  ) {
    throw new Error(`${data.id}: answerIndex가 유효 범위(0~3)를 벗어났습니다.`);
  }
  if (!Array.isArray(data.quizzes) || data.quizzes.length !== 5) {
    throw new Error(`${data.id}: quizzes는 정확히 5개여야 합니다.`);
  }

  const domains = new Set(data.quizzes.map((q) => q.domain));
  for (const req of REQUIRED_DOMAINS) {
    if (!domains.has(req)) {
      throw new Error(`${data.id}: '${req}' 영역 문항이 누락되었습니다.`);
    }
  }

  data.quizzes.forEach((q, idx) => {
    if (!q.poiName || !q.mapPos || typeof q.mapPos.x !== 'number' || typeof q.mapPos.y !== 'number') {
      throw new Error(`${data.id} 문항 ${idx + 1}: poiName 또는 mapPos가 누락되었습니다.`);
    }
    if (!Array.isArray(q.choices) || q.choices.length !== 4) {
      throw new Error(`${data.id} 문항 ${idx + 1}: 보기는 4개여야 합니다.`);
    }
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= 4) {
      throw new Error(`${data.id} 문항 ${idx + 1}: answer가 0~3 정수가 아닙니다.`);
    }
    if (typeof q.hint !== 'string' || q.hint.length > 15) {
      console.warn(`[경고] ${data.id} 문항 ${idx + 1} 힌트가 15자를 초과합니다: "${q.hint}"`);
    }
  });

  return data;
}

export async function loadCountry(countryId) {
  if (cache.countries.has(countryId)) {
    return cache.countries.get(countryId);
  }
  const raw = await fetchJson(`./data/countries/${countryId.toLowerCase()}.json`);
  const validated = validateCountryData(raw);
  cache.countries.set(countryId, validated);
  return validated;
}

export function preloadImages(urls) {
  urls.forEach((url) => {
    if (!url) return;
    const img = new Image();
    img.src = url;
  });
}
