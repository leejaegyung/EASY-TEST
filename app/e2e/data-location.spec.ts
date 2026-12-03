import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp } from './launch'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

let root: string
let home: string
let app: ElectronApplication | null = null
let page: Page

async function launch(): Promise<void> {
  // 변경 후 자동 재시작 대신 테스트가 직접 다시 띄운다
  app = await launchApp({ MAILQA_USER_DATA: home, MAILQA_NO_RELAUNCH: '1' })
  page = await app.firstWindow()
}
async function relaunch(): Promise<void> {
  await app!.close()
  await launch()
}
async function stubFolder(dir: string): Promise<void> {
  await app!.evaluate(({ dialog }, d) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [d] })) as never
  }, dir)
}
async function openSettings(): Promise<void> {
  await page.getByRole('link', { name: '설정', exact: true }).click()
  await expect(page.getByTestId('data-dir')).toBeVisible()
}
const titles = (): Promise<string[]> =>
  page.evaluate(async () => {
    const r = await window.api.items.list({})
    return r.ok ? r.data.map((i) => i.title).sort() : []
  })

test.beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'mailqa-e2e-loc-'))
  home = join(root, 'appdata')
  await launch()
  await page.evaluate(async () => {
    const s = await window.api.getSettings()
    await window.api.saveSettings({ ...s, user: { name: '팀원1', initials: 'sjs' } })
    const r = await window.api.items.create({
      type: '요청사항',
      area: '검색',
      title: '옮기기 전 항목'
    })
    if (r.ok)
      await window.api.attachments.add(r.data.id, 'log.txt', new TextEncoder().encode('log'))
  })
})
test.afterEach(async () => {
  await app?.close()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
})

test('새 폴더로 복사 → 다시 시작하면 새 폴더의 데이터 → 기본 위치로 되돌리기', async () => {
  await openSettings()
  await expect(page.getByTestId('data-dir')).toHaveText(home)
  await expect(page.locator('.data .badge')).toHaveText('기본 위치')

  const target = join(root, 'D드라이브', 'MailQA 데이터')
  await stubFolder(target)
  await page.getByRole('button', { name: '폴더 변경…' }).click()
  let section = page.getByRole('region', { name: '새 데이터 위치' })
  await expect(section).toContainText(target)
  await expect(section.getByLabel('지금 데이터를 이 폴더로 복사해서 사용')).toBeChecked()
  await expect(section.getByLabel('이 폴더에 있는 데이터를 사용')).toBeDisabled()
  await section.getByRole('button', { name: '변경하고 다시 시작' }).click()
  await expect(page.getByText('앱을 다시 시작합니다')).toBeVisible()

  await relaunch()
  await openSettings()
  await expect(page.getByTestId('data-dir')).toHaveText(target)
  expect(await titles()).toEqual(['옮기기 전 항목'])
  const id = await page.evaluate(async () => {
    const r = await window.api.items.list({})
    return r.ok ? r.data[0].id : ''
  })
  expect(existsSync(join(target, 'attachments', id, 'log.txt'))).toBe(true)

  // 새 위치에서 추가한 뒤 기본 위치로 복사해 되돌림 (기본 폴더의 옛 DB는 백업)
  await page.evaluate(() =>
    window.api.items.create({ type: '요청사항', area: '검색', title: '옮긴 뒤 항목' })
  )
  section = page.getByRole('region', { name: '새 데이터 위치' }) // 다시 띄운 페이지
  await page.getByRole('button', { name: '기본 위치로 되돌리기' }).click()
  await expect(section.getByLabel('이 폴더에 있는 데이터를 사용')).toBeChecked() // 데이터가 있으면 기본값
  await expect(section).toContainText('mailqa-backup-')
  await section.getByLabel('지금 데이터를 이 폴더로 복사해서 사용').check()
  await section.getByRole('button', { name: '변경하고 다시 시작' }).click()
  await expect(page.getByText('앱을 다시 시작합니다')).toBeVisible()

  await relaunch()
  await openSettings()
  await expect(page.getByTestId('data-dir')).toHaveText(home)
  expect(await titles()).toEqual(['옮기기 전 항목', '옮긴 뒤 항목'])
  expect(readdirSync(home).some((f) => /^mailqa-backup-\d{8}-\d{6}\.db$/.test(f))).toBe(true)
})

test('다른 곳의 데이터 사용, 옮길 수 없는 폴더 안내', async () => {
  // 다른 PC에서 쓰던 데이터 폴더를 흉내: 먼저 빈 폴더로 복사한 뒤 항목을 바꿔 둔다
  const other = join(root, 'other')
  await openSettings()
  await stubFolder(home)
  await page.getByRole('button', { name: '폴더 변경…' }).click()
  await expect(page.getByRole('alert')).toHaveText('지금 쓰는 폴더입니다')
  await expect(page.getByRole('button', { name: '변경하고 다시 시작' })).toBeDisabled()
  await page.getByRole('button', { name: '취소' }).click()

  await stubFolder(join(home, 'attachments', 'x'))
  await page.getByRole('button', { name: '폴더 변경…' }).click()
  await expect(page.getByRole('alert')).toContainText('첨부 폴더 안')

  await stubFolder(other)
  await page.getByRole('button', { name: '폴더 변경…' }).click()
  await page.getByRole('button', { name: '변경하고 다시 시작' }).click()
  await relaunch()
  await page.evaluate(() =>
    window.api.items.create({ type: '요청사항', area: '검색', title: 'other에만 있는 항목' })
  )
  await openSettings()
  await page.getByRole('button', { name: '기본 위치로 되돌리기' }).click()
  await page.getByRole('button', { name: '변경하고 다시 시작' }).click() // 기본값 = 그 데이터 사용
  await relaunch()
  expect(await titles()).toEqual(['옮기기 전 항목'])

  // other 폴더를 '사용'으로 다시 선택 → other의 데이터
  await openSettings()
  await stubFolder(other)
  await page.getByRole('button', { name: '폴더 변경…' }).click()
  await expect(page.getByLabel('이 폴더에 있는 데이터를 사용')).toBeChecked()
  await page.getByRole('button', { name: '변경하고 다시 시작' }).click()
  await relaunch()
  expect(await titles()).toEqual(['other에만 있는 항목', '옮기기 전 항목'])
})
