import { defineConfig } from 'vitest/config'

// 단위 테스트: main 프로세스 로직과 shared 모듈 (Node 환경)
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node'
  }
})
