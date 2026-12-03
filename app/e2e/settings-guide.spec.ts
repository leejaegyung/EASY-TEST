import { test, expect, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { launchApp } from './launch'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

const guideButton = (page: Page, section: string): Locator =>
  page.locator('legend', { hasText: section }).getByRole('button', { name: '설정 방법' })

let userData: string
let app: ElectronApplication

test.beforeEach(async () => {
  userData = mkdtempSync(join(tmpdir(), 'mailqa-e2e-'))
  app = await launchApp({ MAILQA_USER_DATA: userData })
})
test.afterEach(async () => {
  await app.close()
  rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
})

test('설정 방법 안내를 열고, 칸으로 이동하고, 외부 페이지는 브라우저로 연다', async () => {
  // 외부 브라우저 대신 연 주소를 기록
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { opened: string[] }
    g.opened = []
    shell.openExternal = async (url: string) => {
      g.opened.push(url)
    }
  })
  const page = await app.firstWindow()
  await page.getByRole('link', { name: '설정' }).click()

  // 사용자 안내 → 이니셜 칸으로 이동
  await guideButton(page, '사용자').click()
  const dialog = page.getByRole('dialog', { name: '사용자 설정 방법' })
  await expect(dialog).toBeVisible()
  await dialog
    .getByRole('listitem')
    .filter({ hasText: '이니셜 입력' })
    .getByRole('button', { name: '칸으로 이동' })
    .click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('#user-initials')).toBeFocused()

  // Git 안내는 고른 서버 종류·주소를 따른다
  await page.locator('#git-provider').selectOption('gitea')
  await page.locator('#git-server').fill('https://git.example.com')
  await guideButton(page, 'Git (메일 서버 저장소)').click()
  const git = page.getByRole('dialog', { name: 'Git 설정 방법' })
  await expect(git).toContainText('액세스 토큰 만들기 (Gitea)')
  await git.getByRole('link', { name: '토큰 만드는 화면 열기' }).click()
  await expect
    .poll(() => app.evaluate(() => (globalThis as unknown as { opened: string[] }).opened))
    .toEqual(['https://git.example.com/user/settings/applications'])

  // Esc로 닫으면 '설정 방법' 버튼으로 초점이 돌아간다
  await page.keyboard.press('Escape')
  await expect(git).toBeHidden()
  await expect(guideButton(page, 'Git (메일 서버 저장소)')).toBeFocused()

  // 데이터 위치 안내: 열리고, 바깥을 누르면 닫힌다
  await guideButton(page, '데이터 위치').click()
  await expect(page.getByRole('dialog', { name: '데이터 위치 설정 방법' })).toContainText(
    '변경하고 다시 시작'
  )
  await page.locator('.backdrop').click({ position: { x: 20, y: 20 } })
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
