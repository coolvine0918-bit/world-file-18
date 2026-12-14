import { loadCaseTypes, loadContinents, loadCountry, preloadImages } from './dataLoader.js';
import { gameState, VIEWS } from './gameState.js';
import { renderWorldMapView } from '../ui/worldMapView.js';
import { renderCaseView } from '../ui/caseView.js';
import { renderCaseResultView, renderSummaryView } from '../ui/resultCardView.js';

const appRoot = document.getElementById('app');
const bgLayer = document.getElementById('bg-layer');
const toastRoot = document.getElementById('toast-root');
const modalRoot = document.getElementById('modal-root');

export function showToast(message) {
  const el = document.createElement('div');
  el.className = 'toast-item';
  el.textContent = message;
  toastRoot.appendChild(el);
  setTimeout(() => {
    el.classList.add('fade-out');
    setTimeout(() => el.remove(), 260);
  }, 2400);
}

function setBackground(imageUrl) {
  const target = imageUrl || './assets/bg/world_map.webp';
  if (bgLayer.dataset.src !== target) {
    bgLayer.dataset.src = target;
    bgLayer.style.backgroundImage = `url('${target}')`;
  }
}

function render(state) {
  if (state.view !== VIEWS.CASE) {
    modalRoot.innerHTML = '';
  }

  switch (state.view) {
    case VIEWS.CONTINENT:
    case VIEWS.COUNTRY:
      setBackground('./assets/bg/world_satellite.webp');
      renderWorldMapView(appRoot, state);
      break;
    case VIEWS.CASE:
      setBackground(state.activeCase?.data?.heroImage);
      renderCaseView(appRoot, modalRoot, state);
      break;
    case VIEWS.RESULT:
      setBackground(state.lastResult?.countryData?.heroImage);
      renderCaseResultView(appRoot, state);
      break;
    case VIEWS.SUMMARY:
      setBackground('./assets/bg/world_map.webp');
      renderSummaryView(appRoot, state);
      break;
    default:
      setBackground('./assets/bg/world_map.webp');
      renderContinentView(appRoot, state);
  }
}

async function handleHashRoute() {
  const hash = window.location.hash || '#continent';
  const continents = gameState.state.continents;

  if (hash.startsWith('#country/')) {
    const cid = hash.replace('#country/', '');
    const found = continents.find((c) => c.id === cid && c.available);
    if (found) {
      gameState.goToCountrySelect(cid);
      return;
    }
  }

  if (hash.startsWith('#case/')) {
    const countryId = hash.replace('#case/', '');
    try {
      const data = await loadCountry(countryId);
      gameState.startCase(data);
      return;
    } catch {
      // 유효하지 않은 국가 해시인 경우 대륙 선택으로 복귀
    }
  }

  if (hash === '#summary') {
    gameState.goToSummary();
    return;
  }

  gameState.goToContinents();
}

async function bootstrap() {
  try {
    const [continents, caseTypes] = await Promise.all([loadContinents(), loadCaseTypes()]);
    gameState.setStaticData(continents, caseTypes);
    preloadImages([
      './assets/bg/world_satellite.webp',
      './assets/cases/hideout.webp',
      './assets/cases/fake.webp',
      './assets/cases/sender.webp',
    ]);

    gameState.subscribe(render);
    window.addEventListener('hashchange', () => {
      // 이미 해당 뷰에 있는 경우 중복 전환 방지
      const currentHash = window.location.hash || '#continent';
      if (currentHash === '#continent' && gameState.state.view === VIEWS.CONTINENT) return;
      if (currentHash === '#summary' && gameState.state.view === VIEWS.SUMMARY) return;
      if (
        currentHash.startsWith('#country/') &&
        gameState.state.view === VIEWS.COUNTRY &&
        currentHash === `#country/${gameState.state.selectedContinentId}`
      ) {
        return;
      }
      if (
        currentHash.startsWith('#case/') &&
        gameState.state.view === VIEWS.CASE &&
        currentHash === `#case/${gameState.state.activeCase?.data?.id}`
      ) {
        return;
      }
      handleHashRoute();
    });

    await handleHashRoute();
  } catch (err) {
    appRoot.innerHTML = `
      <div class="glass-card error-card">
        <h2>데이터를 불러올 수 없습니다</h2>
        <p>${err.message}</p>
        <button class="btn btn-primary" onclick="location.reload()">다시 시도</button>
      </div>
    `;
  }
}

bootstrap();
