import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp } from './launch'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

let userData: string
let app: ElectronApplication
let page: Page

/** 첫 화면(목록)으로의 초기 이동이 끝난 뒤 주소를 바꿔야 덮어써지지 않는다 */
async function openItem(id: string): Promise<void> {
  await expect(page.locator('h1')).toHaveText('목록')
  await page.evaluate((i) => (location.hash = `#/items/${i}`), id)
}

async function setUser(): Promise<void> {
  await page.evaluate(async () => {
    const s = await window.api.getSettings()
    await window.api.saveSettings({ ...s, user: { name: '팀원1', initials: 'sjs' } })
  })
}

/** 클립보드 이미지 붙여넣기 (캡처 도구처럼 이름이 image.png) */
async function pasteScreenshot(): Promise<void> {
  await page.evaluate(() => {
    const png = Uint8Array.from(
      atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
      ),
      (c) => c.charCodeAt(0)
    )
    const dt = new DataTransfer()
    dt.items.add(new File([png], 'image.png', { type: 'image/png' }))
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt }))
  })
}

const field = (name: string): ReturnType<Page['locator']> => page.locator(`[name="${name}"]`)
const status = (): ReturnType<Page['locator']> => page.locator('.actions [role="status"]')

test.beforeEach(async () => {
  userData = mkdtempSync(join(tmpdir(), 'mailqa-e2e-'))
  app = await launchApp({ MAILQA_USER_DATA: userData })
  page = await app.firstWindow()
})
test.afterEach(async () => {
  await app.close()
  rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
})

test('설정에 사용자가 없으면 등록 시 설정 안내', async () => {
  await page.getByRole('link', { name: '새 항목' }).click()
  await field('area').selectOption('메일 쓰기·발송')
  await field('title').fill('제목')
  await field('expected').fill('기대')
  await field('actual').fill('실제')
  await page.getByRole('button', { name: '등록' }).click()
  await expect(page.getByRole('link', { name: '설정에서 입력' })).toBeVisible()
})

test('새 버그 등록: 검사 오류 → 입력 → 스크린샷 붙여넣기·파일 첨부 → 저장', async () => {
  await setUser()
  await page.getByRole('link', { name: '새 항목' }).click()
  await expect(page.locator('h1')).toHaveText('새 항목')

  // 빈 채로 등록 → 필드별 오류
  await page.getByRole('button', { name: '등록' }).click()
  await expect(page.getByText('제목을 입력하세요')).toBeVisible()
  await expect(page.getByText('기능 영역을 선택하세요')).toBeVisible()
  await expect(page.getByText('기능테스트·버그는 기대 결과가 필요합니다')).toBeVisible()

  await field('area').selectOption('메일 쓰기·발송')
  await field('title').fill('첨부 25MB 초과 시 안내 없음')
  await field('description').fill('1. 메일 쓰기\n2. 30MB 첨부\n3. 보내기')
  await field('expected').fill('용량 초과 안내')
  await field('actual').fill('로딩만 계속됨')
  await field('priority').selectOption('상')

  // 저장 전 첨부: 대기 목록에 표시
  await pasteScreenshot()
  await page.locator('input[type=file]').setInputFiles({
    name: 'original.eml',
    mimeType: 'message/rfc822',
    buffer: Buffer.from('From: a@b.c\r\nSubject: test\r\n\r\nbody')
  })
  await expect(page.locator('.pending')).toHaveCount(2)
  await expect(page.locator('.pending').first()).toContainText(/^.*screenshot-\d{8}-\d{6}\.png/)

  // 실행 파일은 거부
  await page.locator('input[type=file]').setInputFiles({
    name: 'setup.exe',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('MZ')
  })
  await expect(page.getByRole('alert')).toContainText('실행 파일 형식(.exe)')
  await expect(page.locator('.pending')).toHaveCount(2)

  await page.keyboard.press('Control+s')
  await expect(page.locator('h1')).toHaveText('첨부 25MB 초과 시 안내 없음')
  await expect(page.locator('.meta .id')).toHaveText(/^\d{8}-sjs-[0-9a-f]{4}$/)
  await expect(page.locator('[data-ref]')).toHaveCount(2)
  await expect(page.locator('img.thumb')).toHaveCount(1)

  // 파일이 앱 데이터 폴더에 저장됨
  const id = (await page.locator('.meta .id').textContent())!
  const files = readdirSync(join(userData, 'attachments', id)).sort()
  expect(files[0]).toBe('original.eml')
  expect(files[1]).toMatch(/^screenshot-\d{8}-\d{6}\.png$/)

  // 목록에도 나옴
  await page.getByRole('link', { name: '← 목록' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(1)
})

test('상세: 수정·충돌 처리·코멘트·첨부 삭제', async () => {
  await setUser()
  const id = await page.evaluate(async () => {
    const r = await window.api.items.create({
      type: '요청사항',
      area: '주소록',
      title: '주소록 CSV 가져오기'
    })
    if (!r.ok) throw new Error()
    await window.api.attachments.add(r.data.id, 'log.txt', new TextEncoder().encode('log'))
    return r.data.id
  })
  await openItem(id)
  await expect(page.locator('h1')).toHaveText('주소록 CSV 가져오기')
  await expect(page.getByRole('button', { name: '저장' })).toBeDisabled()

  // 상태 변경 저장
  await field('status').selectOption('확인')
  await field('assignee').fill('팀원2')
  await page.getByRole('button', { name: '저장' }).click()
  await expect(status()).toHaveText('저장했습니다')

  // 다른 곳에서 우선순위를 바꾼 뒤, 이 화면에서 제목을 바꿔 저장 → 충돌
  await page.evaluate(async (i) => {
    const cur = await window.api.items.get(i)
    if (cur.ok) await window.api.items.update(i, { priority: '상' }, cur.data.updated_at)
  }, id)
  await field('title').fill('주소록 CSV·vCard 가져오기')
  await page.getByRole('button', { name: '저장' }).click()
  await expect(page.getByText('다른 곳에서 먼저 수정되었습니다')).toBeVisible()

  // 내 변경(제목)만 다시 저장 → 다른 사람의 변경(우선순위)도 유지
  await page.getByRole('button', { name: '내가 바꾼 칸만 다시 저장' }).click()
  await expect(status()).toHaveText('저장했습니다')
  await expect(field('priority')).toHaveValue('상')
  await expect(field('title')).toHaveValue('주소록 CSV·vCard 가져오기')

  // 코멘트
  await page.getByLabel('코멘트').fill('vCard도 필요합니다')
  await page.getByRole('button', { name: '코멘트 등록' }).click()
  await expect(page.locator('.comments li')).toHaveCount(1)
  await expect(page.locator('.comments li')).toContainText('팀원1')

  // 첨부 삭제 (두 번 눌러야 삭제)
  const path = join(userData, 'attachments', id, 'log.txt')
  expect(existsSync(path)).toBe(true)
  await page.locator('[data-ref]').getByRole('button', { name: '삭제' }).click()
  await page.locator('[data-ref]').getByRole('button', { name: '정말 삭제' }).click()
  await expect(page.locator('[data-ref]')).toHaveCount(0)
  expect(existsSync(path)).toBe(false)

  // 첨부를 지워도(updated_at 변경) 다음 저장이 충돌하지 않음
  await field('env').fill('Win11 / Edge')
  await page.getByRole('button', { name: '저장' }).click()
  await expect(status()).toHaveText('저장했습니다')
})

test('기능테스트: 실행 결과 기록, 입력 중인 내용 유지', async () => {
  await setUser()
  const id = await page.evaluate(async () => {
    const r = await window.api.items.create({
      type: '기능테스트',
      area: '메일 읽기',
      title: '대용량 메일 열기',
      expected: '3초 이내',
      build: 'v0.9.2'
    })
    return r.ok ? r.data.id : ''
  })
  await openItem(id)
  await expect(page.locator('h1')).toHaveText('대용량 메일 열기')
  await expect(field('result')).toHaveValue('미수행')

  await field('env').fill('Win11 / Chrome')
  // Fail은 사유 필요
  await page.getByLabel('실행 결과').selectOption('Fail')
  await page.getByRole('button', { name: '결과 기록' }).click()
  await expect(page.locator('.runs [role=alert]')).toBeVisible()
  await page.getByLabel('실행 메모').fill('8초 걸림')
  await page.getByRole('button', { name: '결과 기록' }).click()
  await expect(page.locator('.runs tbody tr')).toHaveCount(1)
  await expect(page.locator('.runs tbody tr')).toContainText('v0.9.2')

  // 결과 칸은 Fail로 바뀌고, 입력 중이던 환경 값은 유지 → 저장도 충돌 없음
  await expect(field('result')).toHaveValue('Fail')
  await expect(field('env')).toHaveValue('Win11 / Chrome')
  await field('actual').fill('8초')
  await page.getByRole('button', { name: '저장' }).click()
  await expect(status()).toHaveText('저장했습니다')
})

test('저장하지 않고 나가려 하면 확인', async () => {
  await setUser()
  await page.getByRole('link', { name: '새 항목' }).click()
  await field('title').fill('작성 중')
  await page.getByRole('link', { name: '← 목록' }).click()
  await expect(page.getByText('저장하지 않은 변경 사항이 있습니다')).toBeVisible()
  await page.getByRole('button', { name: '계속 편집' }).click()
  await expect(field('title')).toHaveValue('작성 중')

  await page.getByRole('link', { name: '설정', exact: true }).click()
  await page.getByRole('button', { name: '버리고 이동' }).click()
  await expect(page.locator('h1')).toHaveText('설정')
})
