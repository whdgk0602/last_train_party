# 진행 상황

- M0~M3 기능 완료 (2026-12-23). **M4. 공개**를 진행 중이다.
- 미확인: iPhone 카카오톡 전체, Android 카카오톡에서 전용 주소 `.ics`. 사용자가 미확인으로 두고 진행하기로 했다.
- 낡은 신분당선·공항철도·1호선 시간표를 TAGO 자료로 바꿨다(2026-12-24). 정확도 평가(새 구간 100건 중 늦은 안내 0건)와 README를 마쳤다. https://lasttrainparty-nine.vercel.app 에 배포했다(Vercel + Neon). 남은 일: 예약 삭제 작업 실행 확인, 시연 영상, 환승역 5곳 걸어 보기(사용자).
- 기획은 `SPEC-makcha.md`, 조사와 결정은 `DECISIONS.md`에 있다.

```text
npm run dev                                   로컬 DB와 화면 켜기 (http://localhost:3000)
npm run preview                               배포용 빌드로 켜기 (휴대폰 확인용)
npm test                                      자동 테스트
npm run build && npm run e2e                  휴대폰 크기 브라우저 테스트 (Chrome 필요)
npm run typecheck                             타입 검사
npm run last-train -- 강남 모란 2026-12-23    막차 확인
npm run verify                                전체 역 쌍 검사 (약 4~5분)
```

로컬 DB의 데이터는 `.data/`에 있다. 실제 서비스는 `DATABASE_URL`에 Neon 주소를 넣는다.
