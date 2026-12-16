const cache = {
  continents: null,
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

export function validateCountryData(data) {
  if (!data || typeof data.id !== 'string' || typeof data.country !== 'string') {
    throw new Error('국가 데이터 필수 식별자가 누락되었습니다.');
  }
  if (!data.mapImage) {
    throw new Error(`${data.id}: mapImage가 누락되었습니다.`);
  }
  if (!Array.isArray(data.cities) || data.cities.length !== 4) {
    throw new Error(`${data.id}: cities는 정확히 4개여야 합니다.`);
  }

  data.cities.forEach((city, cIdx) => {
    if (!city.id || !city.name || !city.mapPos || !city.streetViewImage) {
      throw new Error(`${data.id} 도시 ${cIdx + 1}: 필수 필드가 누락되었습니다.`);
    }
    const eq = city.entryQuiz;
    if (
      !eq ||
      !eq.question ||
      !Array.isArray(eq.choices) ||
      eq.choices.length !== 4 ||
      !Number.isInteger(eq.answer) ||
      eq.answer < 0 ||
      eq.answer >= 4
    ) {
      throw new Error(`${data.id} ${city.name}: entryQuiz 스키마가 올바르지 않습니다.`);
    }

    if (!Array.isArray(city.treasures) || city.treasures.length !== 3) {
      throw new Error(`${data.id} ${city.name}: treasures는 정확히 3개여야 합니다.`);
    }

    city.treasures.forEach((tr, tIdx) => {
      if (!tr.id || !tr.name || !tr.streetPos || !tr.photoImage) {
        throw new Error(`${data.id} ${city.name} 보물 ${tIdx + 1}: 필수 필드가 누락되었습니다.`);
      }
      const tq = tr.quiz;
      if (
        !tq ||
        !tq.question ||
        !Array.isArray(tq.choices) ||
        tq.choices.length !== 4 ||
        !Number.isInteger(tq.answer) ||
        tq.answer < 0 ||
        tq.answer >= 4
      ) {
        throw new Error(`${data.id} ${city.name} 보물 ${tr.name}: quiz 스키마가 올바르지 않습니다.`);
      }
    });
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
