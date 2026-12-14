# 월드 파일 18: 5단서 추리 투어

중학교 1학년 사회(세계지리·일반사회 통합) 학습용 **실사 위성 지도 탐험 추리 게임**입니다.
별도 백엔드 서버 없이 정적 HTML + ES Module + JSON + WebP 에셋만으로 동작하며, GitHub 푸시만으로 Vercel 정적 호스팅(`Framework Preset: Other`, `Output Directory: .`)에 바로 배포할 수 있습니다.

---

## 현재 구현 상태 (1단계 완료)
- **전세계 위성 지도 & 대륙 시네마틱 줌인** (`ui/worldMapView.js`): 6개 대륙 핀 중 아시아 클릭 시 위성 지도로 줌인되어 대한민국·중국·일본 사건 핀 표시
- **60fps GTA/배그식 전술 위성 지도 탐험** (`engine/mapEngine.js`, `ui/caseView.js`):
  - 지도 탭 이동 + 가상 조이스틱 + `WASD`/방향키 이동 동시 지원
  - 상단 PUBG 나침반 바, 120초 포위망 링, 좌측 하단 GPS 미니맵, 우측 슬라이드 수사 패드(`Tab`)
  - 5개 현장 거점 도착 시 거점 전용 지역 실사 사진(`assets/poi/*.webp`) + 확대 보기 지원
  - 5개 단서 확보 후 4개 용의 거점 중 진짜 거점으로 직접 돌입해 검거(`MISSION PASSED`)
- **점수·보상·저장 시스템** (`engine/scoring.js`, `engine/storage.js`, `engine/sound.js`):
  - 차등 점수(+20/+12/+6), 무결점 보너스(+40), 스피드 깃발(+30/+15), 연속 불꽃(+20/+40), Web Audio API 합성 효과음, `localStorage` 저장

---

## 로컬 실행 방법 (집 컴퓨터에서 이어서 작업하기)
```bash
git clone https://github.com/coolvine0918-bit/world-file-18.git
cd world-file-18
python -m http.server 8080
```
브라우저에서 `http://localhost:8080` 으로 접속하면 바로 플레이할 수 있습니다.

---

## 2단계 확장 예정
- 나머지 5개 대륙(유럽·아프리카·북아메리카·남아메리카·오세아니아) 15개국 JSON, 위성 지도, 거점 실사 이미지 추가
