import { gameState } from '../engine/gameState.js';
import { getSheetWebhookUrl } from '../engine/sheetLogger.js';
import { saveSheetWebhookUrl } from '../engine/storage.js';
import { sound } from '../engine/sound.js';

export function renderNameGateModal(modalRoot, state) {
  const currentName = state.save?.studentName || '';
  const hasName = Boolean(currentName);
  const currentUrl = getSheetWebhookUrl();

  modalRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal-card glass-card name-gate-modal">
        <div class="name-gate-header">
          <span class="domain-badge">세계 도시 보물 탐험</span>
          <h2>🎒 탐험가 이름을 입력하세요</h2>
          <p>입력한 이름으로 도시·국가별 성적(S/A/B/C 등급)이 구글 시트에 기록됩니다.</p>
        </div>

        <form id="name-gate-form" class="name-gate-form">
          <input
            id="student-name-input"
            type="text"
            class="name-input"
            placeholder="예: 6학년 1반 홍길동"
            maxlength="30"
            value="${currentName.replace(/"/g, '&quot;')}"
            required
            autofocus
          />
          <div class="name-gate-actions">
            ${hasName ? `<button type="button" id="btn-cancel-name" class="btn btn-secondary">취소</button>` : ''}
            <button type="submit" class="btn btn-primary btn-lg">탐험 시작하기 →</button>
          </div>
        </form>

        <details class="teacher-sheet-details">
          <summary>⚙️ 교사용 구글 시트 연동 설정 ${currentUrl ? '(연동됨 ✓)' : '(미설정)'}</summary>
          <div class="teacher-sheet-body">
            <p class="teacher-sheet-help">
              구글 시트의 <strong>Apps Script 웹 앱 URL</strong>을 입력하면 성적이 자동 저장됩니다.
            </p>
            <input
              id="sheet-webhook-input"
              type="url"
              class="name-input webhook-input"
              placeholder="https://script.google.com/macros/s/.../exec"
              value="${currentUrl.replace(/"/g, '&quot;')}"
            />
            <div class="teacher-sheet-btns">
              <button type="button" id="btn-save-webhook" class="btn btn-secondary btn-sm">URL 저장</button>
              <span id="webhook-save-msg" class="webhook-save-msg"></span>
            </div>
          </div>
        </details>
      </div>
    </div>
  `;

  const form = modalRoot.querySelector('#name-gate-form');
  const input = modalRoot.querySelector('#student-name-input');
  setTimeout(() => input?.focus(), 40);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = input.value.trim();
    if (!val) {
      input.focus();
      return;
    }
    const urlInput = modalRoot.querySelector('#sheet-webhook-input');
    if (urlInput && urlInput.value.trim() !== currentUrl) {
      saveSheetWebhookUrl(urlInput.value.trim());
    }
    gameState.setStudentName(val);
  });

  modalRoot.querySelector('#btn-cancel-name')?.addEventListener('click', () => {
    gameState.closeNameModal();
  });

  modalRoot.querySelector('#btn-save-webhook')?.addEventListener('click', () => {
    const urlVal = modalRoot.querySelector('#sheet-webhook-input')?.value.trim() || '';
    saveSheetWebhookUrl(urlVal);
    sound.playClick();
    const msgEl = modalRoot.querySelector('#webhook-save-msg');
    if (msgEl) {
      msgEl.textContent = urlVal ? '저장되었습니다 ✓' : '연동이 해제되었습니다.';
    }
  });
}
