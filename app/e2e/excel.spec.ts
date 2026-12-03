import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp } from './launch'
import ExcelJS from 'exceljs'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'

const TEMPLATE = resolve(__dirname, '../../메일서버_테스트요청_템플릿.xlsx')

let work: string
const apps: { app: ElectronApplication; dir: string }[] = []

async function launch(): Promise<{ app: ElectronApplication; page: Page }> {
  const dir = mkdtempSync(join(tmpdir(), 'mailqa-e2e-'))
  const app = await launchApp({ MAILQA_USER_DATA: dir })
  apps.push({ app, dir })
  const page = await app.firstWindow()
  await page.evaluate(async () => {
    const s = await window.api.getSettings()
    await window.api.saveSettings({ ...s, user: { name: '팀원1', initials: 'sjs' } })
  })
  return { app, page }
}

/** 파일 선택·저장 창 대신 정해진 경로를 돌려주게 한다 (취소는 null) */
async function stubOpen(app: ElectronApplication, path: string | null): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    dialog.showOpenDialog = (async () =>
      p ? { canceled: false, filePaths: [p] } : { canceled: true, filePaths: [] }) as never
  }, path)
}
async function stubSave(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath: p })) as never
  }, path)
}

const rows = (p: Page): ReturnType<Page['locator']> => p.locator('tbody tr')

test.beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), 'mailqa-xlsx-'))
})
test.afterEach(async () => {
  for (const { app, dir } of apps.splice(0)) {
    await app.close()
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
  }
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
})

test('1단계 템플릿 가져오기: 예시 행은 건너뛰고 사용자 목록 추가', async () => {
  const { app, page } = await launch()
  await stubOpen(app, TEMPLATE)
  await page.getByRole('button', { name: '엑셀 가져오기' }).click()
  const preview = page.getByRole('region', { name: '가져오기 미리보기' })
  await expect(preview).toContainText('사용자 3명')
  await expect(preview).toContainText('템플릿 예시 3행')
  await preview.getByRole('button', { name: '반영' }).click()
  await expect(page.getByRole('status').filter({ hasText: '가져오기 완료' })).toBeVisible()
  await expect(preview).toHaveCount(0)
  // 담당자 필터에 사용자 목록이 나옴
  await expect(
    page.locator('select[aria-label="담당자"] option', { hasText: '팀원3' })
  ).toHaveCount(1)
})

test('내보낸 파일을 다른 PC(새 데이터)에서 가져오면 그대로', async () => {
  const a = await launch()
  await a.page.evaluate(async () => {
    const r = await window.api.items.create({
      type: '버그',
      area: '메일 쓰기·발송',
      title: '첨부 25MB 초과 시 안내 없음',
      expected: '안내',
      actual: '없음'
    })
    if (r.ok) await window.api.comments.add(r.data.id, '재현됨')
    await window.api.items.create({ type: '요청사항', area: '주소록', title: 'CSV 가져오기' })
  })
  const file = join(work, 'out.xlsx')
  await stubSave(a.app, file)
  await a.page.getByRole('button', { name: '엑셀 내보내기' }).click()
  await expect(a.page.getByRole('status').filter({ hasText: 'out.xlsx 저장' })).toContainText(
    '항목 2건, 코멘트 1건'
  )
  expect(existsSync(file)).toBe(true)

  const b = await launch()
  await stubOpen(b.app, file)
  await b.page.getByRole('button', { name: '엑셀 가져오기' }).click()
  await expect(b.page.getByRole('region', { name: '가져오기 미리보기' })).toContainText(
    '항목 2건 추가, 코멘트 1건'
  )
  await b.page.getByRole('button', { name: '반영' }).click()
  await expect(rows(b.page)).toHaveCount(2)
  const [ia, ib] = await Promise.all(
    [a.page, b.page].map((p) =>
      p.evaluate(async () => {
        const r = await window.api.items.list({ statuses: [] })
        return r.ok
          ? r.data.map(({ id, no, title, created_at }) => ({ id, no, title, created_at }))
          : []
      })
    )
  )
  expect(ib).toEqual(ia)
})

test('잘못된 행은 행 번호로 안내, 취소하면 아무것도 바뀌지 않음', async () => {
  const { app, page } = await launch()
  const wb = new ExcelJS.Workbook()
  wb.addWorksheet('items').addRows([
    ['type', 'area', 'title'],
    ['버그', '메일 읽기', '정상 행'],
    ['결함', '메일 읽기', '유형 오류']
  ])
  const file = join(work, 'old.xlsx')
  writeFileSync(file, new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer))

  await stubOpen(app, file)
  await page.getByRole('button', { name: '엑셀 가져오기' }).click()
  const preview = page.getByRole('region', { name: '가져오기 미리보기' })
  await expect(preview).toContainText('항목 1건 추가')
  await expect(preview).toContainText('가져오지 않는 행 1개')
  await expect(preview).toContainText("items 3행 유형 '결함'")
  await preview.getByRole('button', { name: '취소' }).click()
  await expect(preview).toHaveCount(0)
  await expect(page.getByText('조건에 맞는 항목이 없습니다.')).toBeVisible()

  // 선택 창에서 취소
  await stubOpen(app, null)
  await page.getByRole('button', { name: '엑셀 가져오기' }).click()
  await expect(preview).toHaveCount(0)

  // 엑셀 파일이 아님
  const txt = join(work, 'not.xlsx')
  writeFileSync(txt, 'hello')
  await stubOpen(app, txt)
  await page.getByRole('button', { name: '엑셀 가져오기' }).click()
  await expect(page.getByRole('alert')).toContainText('엑셀(.xlsx) 파일을 읽을 수 없습니다')
})
