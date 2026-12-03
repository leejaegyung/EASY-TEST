import { resolve } from 'path'
import base from './playwright.config'

// 설치본(dist/win-unpacked/MailQA.exe)으로 같은 E2E를 돌린다: npm run test:e2e:dist
// 설정 파일은 각 작업 프로세스에서도 읽히므로 여기서 정한 환경 변수가 launchApp까지 간다
process.env['MAILQA_E2E_EXE'] = resolve(__dirname, 'dist/win-unpacked/MailQA.exe')

export default base
