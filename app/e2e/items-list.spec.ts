import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp } from './launch'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

let userData: string
let app: ElectronApplication
let page: Page

test.beforeEach(async () => {
  userData = mkdtempSync(join(tmpdir(), 'mailqa-e2e-'))
  app = await launchApp({ MAILQA_USER_DATA: userData })
  page = await app.firstWindow()
  // 데이터 준비: 사용자 설정 후 항목 4건 (1건은 종료)
  await page.evaluate(async () => {
    const api = window.api
    const s = await api.getSettings()
    await api.saveSettings({ ...s, user: { name: '팀원1', initials: 'sjs' } })
    const make = async (input: Parameters<typeof api.items.create>[0]): Promise<string> => {
      const r = await api.items.create(input)
      if (!r.ok) throw new Error(JSON.stringify(r.error))
      return r.data.id
    }
    await make({
      type: '버그',
      area: '메일 쓰기·발송',
      title: '첨부 25MB 초과 안내 없음',
      expected: '안내',
      actual: '없음',
      priority: '하'
    })
    await make({
      type: '기능테스트',
      area: '메일 읽기',
      title: '대용량 메일 열기',
      expected: '열림',
      priority: '상',
      assignee: '팀원2'
    })
    await make({ type: '요청사항', area: '주소록', title: '주소록 CSV 가져오기' })
    const done = await make({ type: '요청사항', area: '검색', title: '검색 결과 강조' })
    const cur = await api.items.get(done)
    if (cur.ok) await api.items.update(done, { status: '종료' }, cur.data.updated_at)
  })
  await page.reload()
})

test.afterEach(async () => {
  await app.close()
  rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
})

const titles = (): Promise<string[]> => page.locator('tbody td.title').allTextContents()
const count = (p: Page): ReturnType<Page['getByRole']> => p.getByRole('status').first()

test('기본: 종료·반려 제외, 최근 등록 순', async () => {
  await expect(count(page)).toHaveText('3건')
  expect(await titles()).toEqual([
    '주소록 CSV 가져오기',
    '대용량 메일 열기',
    '첨부 25MB 초과 안내 없음'
  ])
})

test('필터·검색·정렬', async () => {
  // 상태 '종료' 칩을 켜면 종료 항목도 보임
  await page.getByRole('button', { name: '종료', exact: true }).click()
  await expect(count(page)).toHaveText('4건')

  // 유형 필터
  await page.getByRole('button', { name: '버그', exact: true }).click()
  await expect(count(page)).toHaveText('1건')
  await page.getByRole('button', { name: '버그', exact: true }).click()

  // 담당자: 항목에 쓰인 이름이 선택지에 나옴
  await page.getByLabel('담당자').selectOption('팀원2')
  await expect(count(page)).toHaveText('1건')
  await page.getByLabel('담당자').selectOption({ label: '미지정' })
  await expect(count(page)).toHaveText('3건')
  await page.getByLabel('담당자').selectOption({ label: '전체 담당자' })

  // 영역
  await page.getByLabel('기능 영역').selectOption('주소록')
  await expect(count(page)).toHaveText('1건')
  await page.getByLabel('기능 영역').selectOption({ label: '전체 영역' })

  // 검색
  await page.getByLabel('검색').fill('25MB')
  await expect(count(page)).toHaveText('1건')
  await page.getByLabel('검색').fill('')

  // 우선순위 정렬 (상 → 중 → 하)
  await page.getByRole('button', { name: /우선/ }).click()
  await expect(page.locator('tbody tr').first()).toContainText('대용량 메일 열기')
  await expect(page.locator('tbody tr').last()).toContainText('첨부 25MB')

  // 초기화
  await page.getByRole('button', { name: '필터 초기화' }).click()
  await expect(count(page)).toHaveText('3건')
})

test('행을 누르면 상세로, 돌아오면 필터 유지', async () => {
  await page.getByRole('button', { name: '버그', exact: true }).click()
  await expect(count(page)).toHaveText('1건')
  await page.locator('tbody tr').first().click()
  await expect(page.locator('h1')).toHaveText('첨부 25MB 초과 안내 없음')
  await expect(page.locator('.nav-link.active')).toHaveText('목록')

  await page.getByRole('link', { name: '← 목록' }).click()
  await expect(count(page)).toHaveText('1건')
  await expect(page.getByRole('button', { name: '버그', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
})

test('결과가 없으면 안내', async () => {
  await page.getByLabel('검색').fill('없는검색어')
  await expect(page.getByText('조건에 맞는 항목이 없습니다.')).toBeVisible()
  await expect(count(page)).toHaveText('0건')
})
