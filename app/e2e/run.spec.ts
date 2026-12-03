import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp } from './launch'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

let userData: string
let app: ElectronApplication
let page: Page

const status = (): ReturnType<Page['locator']> => page.locator('.status [role="status"]')
const title = (): ReturnType<Page['locator']> => page.locator('.card h2')

test.beforeEach(async () => {
  userData = mkdtempSync(join(tmpdir(), 'mailqa-e2e-'))
  app = await launchApp({ MAILQA_USER_DATA: userData })
  page = await app.firstWindow()
  await page.evaluate(async () => {
    const api = window.api
    const s = await api.getSettings()
    await api.saveSettings({ ...s, user: { name: '팀원1', initials: 'sjs' } })
    const t = (title: string, area = '메일 쓰기·발송'): ReturnType<typeof api.items.create> =>
      api.items.create({
        type: '기능테스트',
        area,
        title,
        expected: `${title} 기대`,
        description: '1. 단계'
      })
    await t('첫째 테스트')
    await t('둘째 테스트')
    await t('셋째 테스트', '주소록')
    await api.items.create({
      type: '버그',
      area: '주소록',
      title: '버그는 제외',
      expected: 'a',
      actual: 'b'
    })
    const r = await t('반려된 테스트')
    if (r.ok) await api.items.update(r.data.id, { status: '반려' }, r.data.updated_at)
  })
  await page.getByRole('link', { name: '테스트 실행' }).click()
})
test.afterEach(async () => {
  await app.close()
  rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
})

test('빌드를 정해 순서대로 Pass/Fail 기록 → 요약', async () => {
  await page.getByRole('button', { name: '테스트 시작' }).click()
  await expect(page.getByText('빌드를 입력하세요')).toBeVisible()

  await page.locator('[name="build"]').fill('v1.0')
  await page.locator('[name="env"]').fill('Win11 / Edge')
  await page.getByRole('button', { name: '테스트 시작' }).click()
  await expect(status()).toContainText('1 / 3') // 버그·반려 제외
  await expect(title()).toHaveText('첫째 테스트')
  await expect(page.locator('.card')).toContainText('첫째 테스트 기대')

  // 단축키 1 = Pass → 다음 항목
  await page.keyboard.press('1')
  await expect(title()).toHaveText('둘째 테스트')
  await expect(status()).toContainText('2 / 3 · 기록 1건')

  // 2 = Fail: 사유 없으면 메모 칸으로
  await page.keyboard.press('2')
  await expect(page.getByText('Fail은 사유가 필요합니다')).toBeVisible()
  await expect(page.getByLabel('실행 메모')).toBeFocused()
  await page.keyboard.type('발송 버튼 무반응')
  await page.keyboard.press('Enter')
  await expect(title()).toHaveText('셋째 테스트')

  // → 건너뛰기 → 마지막이면 요약
  await page.locator('body').click()
  await page.keyboard.press('ArrowRight')
  const summary = page.locator('.summary')
  await expect(summary).toContainText('v1.0 테스트 결과')
  await expect(summary.locator('li')).toHaveCount(2) // Fail + 미실행
  await expect(summary).toContainText('발송 버튼 무반응')
  await expect(page.locator('.tally')).toContainText('Pass 1')
  await expect(page.locator('.tally')).toContainText('Fail 1')

  // 요약에서 항목을 누르면 그 항목으로
  await summary.getByRole('button', { name: /셋째 테스트/ }).click()
  await page.getByRole('button', { name: /Blocked/ }).click()
  await expect(summary.locator('li')).toHaveCount(2) // Fail + Blocked

  // 기록이 항목에 반영됨 (결과·실행 이력·환경)
  const runs = await page.evaluate(async () => {
    const list = await window.api.items.list({
      types: ['기능테스트'],
      sort: { field: 'no', dir: 'asc' }
    })
    if (!list.ok) return []
    return Promise.all(
      list.data.map(async (i) => {
        const r = await window.api.runs.list(i.id)
        return [i.title, i.result, r.ok ? r.data.map((x) => `${x.build}/${x.env}/${x.result}`) : []]
      })
    )
  })
  expect(runs).toEqual([
    ['첫째 테스트', 'Pass', ['v1.0/Win11 / Edge/Pass']],
    ['둘째 테스트', 'Fail', ['v1.0/Win11 / Edge/Fail']],
    ['셋째 테스트', 'Blocked', ['v1.0/Win11 / Edge/Blocked']],
    ['반려된 테스트', '미수행', []]
  ])
})

test('다른 화면에 다녀와도 이어지고, 같은 빌드는 남은 항목만', async () => {
  await page.locator('[name="build"]').fill('v2')
  await page.locator('[name="area"]').selectOption('메일 쓰기·발송')
  await page.getByRole('button', { name: '테스트 시작' }).click()
  await expect(status()).toContainText('1 / 2')
  await page.keyboard.press('1')

  // 상세 화면에 다녀오기
  await page.getByRole('link', { name: '상세 열기' }).click()
  await expect(page.locator('h1')).toHaveText('둘째 테스트')
  await page.getByRole('link', { name: '테스트 실행' }).click()
  await expect(title()).toHaveText('둘째 테스트')
  await expect(status()).toContainText('2 / 2 · 기록 1건')

  // 끝내고 같은 빌드로 다시 → 남은 1건만, 빌드 선택지에 v2
  await page.getByRole('button', { name: '테스트 끝내기' }).click()
  await expect(page.locator('#run-builds option[value="v2"]')).toHaveCount(1)
  await expect(page.locator('[name="build"]')).toHaveValue('v2')
  await page.getByRole('button', { name: '테스트 시작' }).click()
  await expect(status()).toContainText('1 / 1')
  await expect(title()).toHaveText('둘째 테스트')
  await page.keyboard.press('1')
  await expect(page.locator('.summary')).toContainText('모든 항목이 Pass입니다')

  // 모두 끝난 빌드 → 안내. '남은 항목만' 끄면 이미 한 항목도 다시
  await page.getByRole('button', { name: '새 테스트 시작' }).click()
  await page.getByRole('button', { name: '테스트 시작' }).click()
  await expect(page.getByRole('alert')).toContainText('남은 항목이 없습니다')
  await page.locator('[name="onlyRemaining"]').uncheck()
  await page.getByRole('button', { name: '테스트 시작' }).click()
  await expect(status()).toContainText('1 / 2')
  await expect(page.locator('.previous')).toContainText('이 빌드에서 이미 기록함')
})
