import { describe, expect, it } from 'vitest'
import { GIT_PROVIDERS } from './settings'
import { getGuide, gitGuide, SECRET_FIELD_IDS, type GuideId } from './settingsGuides'

const links = (provider: (typeof GIT_PROVIDERS)[number], server: string): string[] =>
  gitGuide(provider, server)
    .steps.map((s) => s.link?.url)
    .filter((u): u is string => !!u)

describe('설정 안내', () => {
  it('모든 안내에 단계가 있고 코드 표시(`)가 짝이 맞는다', () => {
    const ids: GuideId[] = ['user', 'drive', 'git', 'data']
    for (const id of ids) {
      const g = getGuide(id)
      expect(g.steps.length).toBeGreaterThan(0)
      const texts = [g.intro, ...g.steps.flatMap((s) => [s.title, ...s.body]), ...(g.notes ?? [])]
      for (const t of texts) expect(t.split('`').length % 2, t).toBe(1)
    }
  })

  it('외부 링크는 모두 https', () => {
    for (const id of ['drive', 'data'] as GuideId[])
      for (const s of getGuide(id).steps) if (s.link) expect(s.link.url).toMatch(/^https:\/\//)
  })

  it('GitLab·Gitea 토큰 링크는 입력한 서버 주소로 만든다', () => {
    expect(links('gitlab', 'https://git.example.com/')).toEqual([
      'https://git.example.com/-/user_settings/personal_access_tokens'
    ])
    expect(links('gitea', 'https://git.example.com')).toEqual([
      'https://git.example.com/user/settings/applications'
    ])
    // 서버 주소를 모르면 링크 없이 메뉴 경로만
    expect(links('gitlab', '')).toEqual([])
  })

  it('GitHub는 서버 주소가 없으면 github.com, 사내 GitHub면 그 주소', () => {
    expect(links('github', '')).toEqual(['https://github.com/settings/personal-access-tokens/new'])
    expect(links('github', 'https://ghe.example.com')).toEqual([
      'https://ghe.example.com/settings/personal-access-tokens/new'
    ])
  })

  it('서버 종류마다 토큰 안내가 달라지고, 마지막은 토큰 저장 칸', () => {
    const titles = GIT_PROVIDERS.map((p) => gitGuide(p, '').steps[3].title)
    expect(new Set(titles).size).toBe(GIT_PROVIDERS.length)
    for (const p of GIT_PROVIDERS)
      expect(gitGuide(p, '').steps.at(-1)?.field).toBe(SECRET_FIELD_IDS.gitToken)
  })
})
