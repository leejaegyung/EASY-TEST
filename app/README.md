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
| `npm run test:e2e:dist` | 같은 E2E를 `dist/win-unpacked/MailQA.exe`(설치본)로 실행 |

## 구조

```
src/
├─ main/       메인 프로세스 (창, IPC 핸들러, 이후 DB·동기화)
├─ preload/    window.api 로 정해진 함수만 노출 (contextIsolation + sandbox)
├─ renderer/   Vue 화면 (views/, stores/, router/)
└─ shared/     main·renderer 공용 타입 (IPC 계약: shared/ipc.ts)
```

IPC 채널을 추가할 때는 `shared/ipc.ts` → `main` 핸들러 → `preload` 순서로 같은 이름을 쓴다.

## 배포 절차

팀원용 설치·사용 안내는 상위 폴더의 `사용안내.md`.

1. `package.json`의 `version`을 올린다 (설치 파일 이름과 앱 정보에 그대로 쓰임)
2. `npm run typecheck && npm run lint && npm test`
3. `npm run build:win` → `dist/mail-qa-<버전>-setup.exe`, `dist/mail-qa-<버전>-portable.exe`
4. `npm run test:e2e:dist` (설치본에 빠진 파일이 없는지 확인)
5. 해시를 적어 둔다: `certutil -hashfile dist\mail-qa-<버전>-setup.exe SHA256`
6. Git 서버 릴리스에 setup.exe(필요하면 portable.exe)와 해시, 바뀐 점을 올리고 팀에 알린다

- 코드 서명을 하지 않아 처음 실행 때 SmartScreen 경고가 뜬다 (`사용안내.md`에 안내). 회사 인증서가 생기면 `electron-builder.yml`의 `win`에 서명 설정을 넣는다
- 앱 아이콘은 `build/make-icon.py`로 만든다 (`python build/make-icon.py build` 후 `icon-512.png`를 `resources/icon.png`로 복사)
- 화면(renderer)에서만 쓰는 패키지는 vite가 묶으므로 `devDependencies`에 둔다. `dependencies`에 두면 설치본 `node_modules`에 통째로 들어간다
