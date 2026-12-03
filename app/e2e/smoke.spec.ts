import { test, expect, _electron as electron } from '@playwright/test'

// 사전 조건: npm run build (out/ 폴더)
test('앱이 실행되고 메뉴와 설정 화면이 동작한다', async () => {
  const app = await electron.launch({ args: ['.'] })
  const page = await app.firstWindow()

  await expect(page.locator('.brand')).toHaveText('메일 QA 관리')
  await expect(page.locator('h1')).toHaveText('목록')

  // preload(window.api) → main IPC 경로 확인
  await page.getByRole('link', { name: '설정' }).click()
  await expect(page.locator('h1')).toHaveText('설정')
  await expect(page.locator('.info dd').first()).toHaveText('MailQA')
  await expect(page.locator('.version')).toHaveText(/^v0\.1\.0$/)

  // renderer에 Node API가 노출되지 않아야 한다
  const exposed = await page.evaluate(() => ({
    require: typeof (window as unknown as { require?: unknown }).require,
    process: typeof (window as unknown as { process?: unknown }).process
  }))
  expect(exposed).toEqual({ require: 'undefined', process: 'undefined' })

  await app.close()
})
