# MailQA — 메일서버 테스트·요청관리 앱

Electron + Vite + Vue 3 + TypeScript (electron-vite), Pinia, Vue Router.
계획과 진행 상황은 상위 폴더의 `작업계획서.md` 참고.

## 명령

| 명령 | 내용 |
|---|---|
| `npm run dev` | 개발 실행 (HMR, F12 DevTools) |
| `npm run typecheck` | main·preload / renderer 타입 검사 |
| `npm run lint` | ESLint + Prettier |
| `npm test` | 단위 테스트 (Vitest, `src/**/*.test.ts`) |
| `npm run test:e2e` | 빌드 후 E2E 테스트 (Playwright Electron, `e2e/`) |
| `npm run build:win` | 설치파일(nsis, 사용자 단위) + portable exe 생성 → `dist/` |

## 구조

```
src/
├─ main/       메인 프로세스 (창, IPC 핸들러, 이후 DB·동기화)
├─ preload/    window.api 로 정해진 함수만 노출 (contextIsolation + sandbox)
├─ renderer/   Vue 화면 (views/, stores/, router/)
└─ shared/     main·renderer 공용 타입 (IPC 계약: shared/ipc.ts)
```

IPC 채널을 추가할 때는 `shared/ipc.ts` → `main` 핸들러 → `preload` 순서로 같은 이름을 쓴다.
