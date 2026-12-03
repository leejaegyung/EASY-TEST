import { test, expect, type ElectronApplication } from '@playwright/test'
import { launchApp } from './launch'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

const SHEET_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-xyz'

let userData: string
const launch = (): Promise<ElectronApplication> => launchApp({ MAILQA_USER_DATA: userData })

test.beforeEach(() => {
  userData = mkdtempSync(join(tmpdir(), 'mailqa-e2e-'))
})
test.afterEach(() =>
  rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
)

test('Git·Drive 연결 정보를 저장하고 재실행 후에도 유지된다', async () => {
  let app = await launch()
  let page = await app.firstWindow()
  await page.getByRole('link', { name: '설정' }).click()

  await page.locator('#user-name').fill('팀원1')
  await page.locator('#user-initials').fill('SJS')
  await page
    .locator('#drive-sheet')
    .fill(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit#gid=0`)
  await page.locator('#drive-client-id').fill('123-abc.apps.googleusercontent.com')
  await page.locator('#git-provider').selectOption('gitea')
  await page.locator('#git-repo').fill('https://git.example.com/mail/mail-server.git')
  await page.getByRole('button', { name: '설정 저장' }).click()
  await expect(page.getByRole('status')).toHaveText('저장했습니다')

  // 주소 → ID / 서버·경로 분리가 반영됨
  await expect(page.locator('#drive-sheet')).toHaveValue(SHEET_ID)
  await expect(page.locator('#git-server')).toHaveValue('https://git.example.com')
  await expect(page.locator('#git-repo')).toHaveValue('mail/mail-server')
  await expect(page.locator('#user-initials')).toHaveValue('sjs')

  // 비밀 값 저장
  await page.locator('#secret-git-accessToken').fill('glpat-very-secret')
  await page.locator('#secret-git-accessToken').press('Enter')
  await expect(page.getByTestId('git.accessToken-saved')).toBeVisible()
  await page.locator('#secret-drive-oauthClientSecret').fill('GOCSPX-secret')
  await page.locator('#secret-drive-oauthClientSecret').press('Enter')
  await expect(page.getByTestId('drive.oauthClientSecret-saved')).toBeVisible()
  await expect(page.locator('legend', { hasText: 'Google Drive' }).locator('.badge')).toHaveText(
    '입력 완료'
  )
  await app.close()

  // 파일: 일반 설정은 평문, 비밀 값은 평문으로 남지 않음
  const settingsJson = JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8'))
  expect(settingsJson.git).toMatchObject({ provider: 'gitea', repository: 'mail/mail-server' })
  const secretsRaw = readFileSync(join(userData, 'secrets.json'), 'utf8')
  expect(secretsRaw).not.toContain('glpat-very-secret')
  expect(secretsRaw).not.toContain('GOCSPX-secret')

  // 앱 시작 시 로컬 DB 생성
  expect(existsSync(join(userData, 'mailqa.db'))).toBe(true)

  // 재실행 후 유지
  app = await launch()
  page = await app.firstWindow()
  await page.getByRole('link', { name: '설정' }).click()
  await expect(page.locator('#user-name')).toHaveValue('팀원1')
  await expect(page.locator('#git-provider')).toHaveValue('gitea')
  await expect(page.getByTestId('git.accessToken-saved')).toBeVisible()
  await expect(page.locator('.info')).toContainText('mailqa.db (스키마 v1)')

  // 비밀 값 삭제
  await page
    .locator('fieldset', { hasText: 'Git (메일 서버 저장소)' })
    .getByRole('button', { name: '삭제' })
    .click()
  await expect(page.locator('#secret-git-accessToken')).toBeVisible()
  await app.close()
})

test('형식이 틀리면 저장하지 않고 칸에 오류를 표시한다', async () => {
  const app = await launch()
  const page = await app.firstWindow()
  await page.getByRole('link', { name: '설정' }).click()

  await page.locator('#git-server').fill('ftp://wrong')
  await page.locator('#user-initials').fill('x')
  await page.getByRole('button', { name: '설정 저장' }).click()

  await expect(page.getByRole('status')).toHaveText('입력 형식을 확인해 주세요')
  await expect(page.getByText('http:// 또는 https:// 로 시작하는 주소')).toBeVisible()
  await expect(page.getByText('영문 소문자·숫자 2~5자')).toBeVisible()
  await app.close()

  expect(() => readFileSync(join(userData, 'settings.json'))).toThrow()
})
