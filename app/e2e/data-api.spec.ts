import { test, expect } from '@playwright/test'
import { launchApp } from './launch'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

let userData: string
test.beforeEach(() => {
  userData = mkdtempSync(join(tmpdir(), 'mailqa-e2e-'))
})
test.afterEach(() =>
  rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
)

// 화면 없이 window.api → preload → IPC → 저장소 → SQLite 경로 전체를 확인
test('항목 등록·조회·수정·충돌·코멘트·실행 이력이 IPC로 동작한다', async () => {
  const app = await launchApp({ MAILQA_USER_DATA: userData })
  const page = await app.firstWindow()

  const result = await page.evaluate(async () => {
    const api = window.api
    const bug = {
      type: '버그' as const,
      area: '메일 쓰기·발송',
      title: '첨부 25MB 초과 시 안내 없음',
      expected: '용량 초과 안내',
      actual: '로딩만 계속됨'
    }
    const noUser = await api.items.create(bug)

    const s = await api.getSettings()
    await api.saveSettings({ ...s, user: { name: '팀원1', initials: 'sjs' } })

    const created = await api.items.create(bug)
    if (!created.ok) throw new Error(JSON.stringify(created))
    const item = created.data
    const updated = await api.items.update(item.id, { status: '확인' }, item.updated_at)
    const stale = await api.items.update(item.id, { title: '옛 화면에서 수정' }, item.updated_at)
    const comment = await api.comments.add(item.id, '재현 확인')
    const list = await api.items.list({ statuses: ['확인'] })
    const areas = await api.config.areas()

    const t = await api.items.create({
      type: '기능테스트',
      area: '메일 쓰기·발송',
      title: '대용량 첨부',
      expected: '발송'
    })
    if (!t.ok) throw new Error(JSON.stringify(t))
    const run = await api.runs.add({ item_id: t.data.id, build: 'v0.9.2', result: 'Pass' })
    const afterRun = await api.items.get(t.data.id)
    const invalid = await api.items.create({ ...bug, title: '' })

    return { noUser, item, updated, stale, comment, list, areas, run, afterRun, invalid }
  })

  expect(result.noUser).toMatchObject({ ok: false, error: { code: 'no_user' } })
  expect(result.item.id).toMatch(/^\d{8}-sjs-[0-9a-f]{4}$/)
  expect(result.updated).toMatchObject({ ok: true, data: { status: '확인' } })
  expect(result.stale).toMatchObject({
    ok: false,
    error: { code: 'conflict', current: { status: '확인' } }
  })
  expect(result.comment).toMatchObject({
    ok: true,
    data: { author: '팀원1', content: '재현 확인' }
  })
  expect(result.list.ok && result.list.data.map((i) => i.id)).toEqual([result.item.id])
  expect(result.areas.ok && result.areas.data.length).toBe(16)
  expect(result.run).toMatchObject({ ok: true })
  expect(result.afterRun).toMatchObject({ ok: true, data: { result: 'Pass' } })
  expect(result.invalid).toMatchObject({
    ok: false,
    error: { code: 'validation', fields: { title: '제목을 입력하세요' } }
  })

  await app.close()
})
