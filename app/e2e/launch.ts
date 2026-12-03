import { _electron as electron, type ElectronApplication } from '@playwright/test'

/**
 * 앱 실행. 평소에는 빌드 결과(out/)로, MAILQA_E2E_EXE가 있으면 설치본 exe로 띄운다
 * (npm run test:e2e:dist → dist/win-unpacked/MailQA.exe)
 */
export function launchApp(env: Record<string, string> = {}): Promise<ElectronApplication> {
  const exe = process.env['MAILQA_E2E_EXE']
  return electron.launch({
    ...(exe ? { executablePath: exe, args: [] } : { args: ['.'] }),
    env: { ...(process.env as Record<string, string>), ...env }
  })
}
