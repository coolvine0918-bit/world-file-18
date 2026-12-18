import { loadContinents, loadCountry, preloadImages } from './dataLoader.js';
import { gameState, VIEWS } from './gameState.js';
import { renderWorldMapView } from '../ui/worldMapView.js';
import { renderCountryMapView } from '../ui/countryMapView.js';
import { renderCityStreetView } from '../ui/cityStreetView.js';
import { renderPassportView } from '../ui/passportView.js';
import { renderCelebrationPopup } from '../ui/celebrationPopup.js';
import { renderNameGateModal } from '../ui/nameGateModal.js';
import { sound } from './sound.js';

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
  }, 2800);
}

gameState.setToastCallback(showToast);

function setBackground(imageUrl) {
  const target = imageUrl || './assets/bg/world_satellite.webp';
  if (bgLayer.dataset.src !== target) {
    bgLayer.dataset.src = target;
    bgLayer.style.backgroundImage = `url('${target}')`;
  }
}

function render(state) {
  switch (state.view) {
    case VIEWS.CONTINENT:
    case VIEWS.COUNTRY_SELECT:
      modalRoot.innerHTML = '';
      setBackground('./assets/bg/world_satellite.webp');
      renderWorldMapView(appRoot, state);
      break;
    case VIEWS.COUNTRY_MAP:
      setBackground(state.activeCountry?.data?.heroImage || './assets/bg/world_satellite.webp');
      renderCountryMapView(appRoot, modalRoot, state);
      break;
    case VIEWS.CITY_STREET:
      setBackground(state.activeCountry?.data?.heroImage || './assets/bg/world_satellite.webp');
      renderCityStreetView(appRoot, modalRoot, state);
      break;
    case VIEWS.PASSPORT:
      modalRoot.innerHTML = '';
      setBackground('./assets/bg/world_map.webp');
      renderPassportView(appRoot, state);
      break;
    default:
      modalRoot.innerHTML = '';
      setBackground('./assets/bg/world_satellite.webp');
      renderWorldMapView(appRoot, state);
  }

  if (state.pendingPopup) {
    renderCelebrationPopup(modalRoot, state);
  } else if (!state.save?.studentName || state.showNameModal) {
    renderNameGateModal(modalRoot, state);
  }

  const activeContinentId =
    state.view === VIEWS.COUNTRY_MAP || state.view === VIEWS.CITY_STREET
      ? state.activeCountry?.data?.continent || state.selectedContinentId
      : state.view === VIEWS.COUNTRY_SELECT
        ? state.selectedContinentId
        : null;

  if (activeContinentId) {
    sound.playContinentBgm(activeContinentId);
  } else {
    sound.stopBgm();
  }
}

async function handleHashRoute() {
  const hash = window.location.hash || '#continent';
  const continents = gameState.state.continents;

  if (hash.startsWith('#continent/')) {
    const cid = hash.replace('#continent/', '');
    const found = continents.find((c) => c.id === cid && c.available);
    if (found) {
      gameState.goToCountrySelect(cid);
      return;
    }
  }

  if (hash.startsWith('#country/')) {
    const countryId = hash.replace('#country/', '');
    try {
      const data = await loadCountry(countryId);
      gameState.enterCountryMap(data);
      return;
    } catch {
      // 유효하지 않은 국가 해시인 경우 대륙 선택으로 복귀
    }
  }

  if (hash === '#passport') {
    gameState.goToPassport();
    return;
  }

  gameState.goToContinents();
}

async function bootstrap() {
  try {
    const continents = await loadContinents();
    gameState.setStaticData(continents);
    preloadImages(['./assets/bg/world_satellite.webp', './assets/bg/world_map.webp']);

    gameState.subscribe(render);
    window.addEventListener('hashchange', () => {
      const currentHash = window.location.hash || '#continent';
      if (currentHash === '#continent' && gameState.state.view === VIEWS.CONTINENT) return;
      if (currentHash === '#passport' && gameState.state.view === VIEWS.PASSPORT) return;
      if (
        currentHash.startsWith('#continent/') &&
        gameState.state.view === VIEWS.COUNTRY_SELECT &&
        currentHash === `#continent/${gameState.state.selectedContinentId}`
      ) {
        return;
      }
      if (
        currentHash.startsWith('#country/') &&
        (gameState.state.view === VIEWS.COUNTRY_MAP || gameState.state.view === VIEWS.CITY_STREET) &&
        currentHash === `#country/${gameState.state.activeCountry?.data?.id}`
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
