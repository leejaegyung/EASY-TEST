// 설정 화면 '설정 방법' 안내. 문단 안의 `글자`는 화면에서 코드 모양으로 보인다.
// 외부 서비스 메뉴 이름은 2026년 12월 기준이며 서비스 쪽에서 바뀔 수 있다.
import type { GitProvider } from './settings'

export interface GuideStep {
  title: string
  body: string[]
  /** 외부 페이지 (기본 브라우저로 열림) */
  link?: { label: string; url: string }
  /** '칸으로 이동'으로 갈 입력칸 id */
  field?: string
}

export interface Guide {
  title: string
  intro: string
  steps: GuideStep[]
  /** 마지막에 덧붙이는 참고 */
  notes?: string[]
}

export type GuideId = 'user' | 'drive' | 'git' | 'data'

export const SECRET_FIELD_IDS = {
  driveSecret: 'secret-drive-oauthClientSecret',
  gitToken: 'secret-git-accessToken'
} as const

const userGuide: Guide = {
  title: '사용자 설정 방법',
  intro: '이 PC에서 항목을 등록·수정하는 사람입니다. 처음 한 번만 입력하면 됩니다.',
  steps: [
    {
      title: '이름 입력',
      body: [
        '팀에서 부르는 이름 그대로 적습니다. 등록자·작성자·테스트한 사람으로 표시됩니다.',
        '엑셀·구글 시트 `config` 시트의 사용자 목록에 있는 이름과 같게 적어야 담당자 선택지와 맞습니다.'
      ],
      field: 'user-name'
    },
    {
      title: '이니셜 입력',
      body: [
        '영문 소문자·숫자 2~5자입니다. 예: 이재경 → `ljk`',
        '항목 ID(`20261203-ljk-4f2a`)에 들어가서, 여러 사람이 같은 날 등록해도 ID가 겹치지 않게 합니다. 팀 안에서 다른 사람과 겹치지 않게 정하세요.'
      ],
      field: 'user-initials'
    },
    {
      title: '설정 저장',
      body: [
        '아래 `설정 저장`을 누르면 끝입니다. 나중에 바꿔도 이미 만든 항목의 ID는 그대로입니다.'
      ]
    }
  ]
}

const driveGuide: Guide = {
  title: 'Google Drive 설정 방법',
  intro:
    '팀이 함께 쓰는 데이터 원본(구글 시트)과 첨부 파일 폴더, 그리고 이 앱이 구글에 로그인할 때 쓰는 OAuth 정보입니다. 동기화는 3단계에서 연결되고, 지금은 값만 저장해 둡니다. 시트·폴더는 팀에서 한 번 만들고, 같은 값을 모든 팀원이 입력합니다.',
  steps: [
    {
      title: '구글 시트 만들기',
      body: [
        '1단계 템플릿 `메일서버_테스트요청_템플릿.xlsx`를 Google Drive에 올리고 열어서 `파일 → Google 스프레드시트로 저장`을 누릅니다.',
        '만들어진 시트를 팀원과 공유(편집자)하고, 브라우저 주소창의 주소를 통째로 복사해 `구글 시트` 칸에 붙여 넣습니다. 주소 중 ID 부분만 저장됩니다.'
      ],
      link: { label: 'Google Drive 열기', url: 'https://drive.google.com/' },
      field: 'drive-sheet'
    },
    {
      title: '첨부 폴더 만들기',
      body: [
        'Drive에서 `새로 만들기 → 새 폴더`로 첨부용 폴더를 만들고 팀원과 공유(편집자)합니다.',
        '폴더를 연 상태의 주소(`…/drive/folders/…`)를 복사해 `첨부 폴더` 칸에 붙여 넣습니다.'
      ],
      field: 'drive-folder'
    },
    {
      title: 'Google Cloud 프로젝트 만들기',
      body: [
        'Google Cloud 콘솔 위쪽의 프로젝트 선택 → `새 프로젝트`에서 프로젝트를 만듭니다 (이름 예: `MailQA`). 팀에서 한 사람이 한 번만 하면 됩니다.'
      ],
      link: { label: 'Google Cloud 콘솔 열기', url: 'https://console.cloud.google.com/' }
    },
    {
      title: 'Sheets·Drive API 사용 설정',
      body: [
        '방금 만든 프로젝트가 선택된 상태에서 `Google Sheets API`와 `Google Drive API`를 각각 열어 `사용`을 누릅니다.'
      ],
      link: {
        label: 'Google Sheets API 열기',
        url: 'https://console.cloud.google.com/apis/library/sheets.googleapis.com'
      }
    },
    {
      title: 'OAuth 동의 화면(Google 인증 플랫폼) 설정',
      body: [
        '앱 이름(예: `메일 QA`)과 지원 이메일을 넣습니다.',
        '대상: 회사가 Google Workspace를 쓰면 `내부`를 고릅니다. 팀원만 로그인할 수 있고 구글 검수가 필요 없습니다.',
        '개인 Gmail을 쓴다면 `외부`를 고르고 `테스트 사용자`에 팀원 계정을 추가합니다. 테스트 상태에서는 며칠마다 다시 로그인해야 할 수 있습니다.'
      ],
      link: {
        label: 'Google 인증 플랫폼 열기',
        url: 'https://console.cloud.google.com/auth/overview'
      }
    },
    {
      title: 'OAuth 클라이언트 만들기',
      body: [
        '`클라이언트 → 클라이언트 만들기`에서 애플리케이션 유형을 `데스크톱 앱`으로 고르고 만듭니다.',
        '표시되는 `클라이언트 ID`를 `OAuth 클라이언트 ID` 칸에 붙여 넣습니다.'
      ],
      link: { label: '클라이언트 목록 열기', url: 'https://console.cloud.google.com/auth/clients' },
      field: 'drive-client-id'
    },
    {
      title: '클라이언트 보안 비밀번호 저장',
      body: [
        '같은 화면의 `클라이언트 보안 비밀번호`를 복사해 붙여 넣고 칸 옆 `저장`을 누릅니다. 이 값은 바로 암호화되어 이 PC에만 저장되고, 다시 화면에 보이지 않습니다.',
        '마지막으로 아래 `설정 저장`을 눌러 시트·폴더·클라이언트 ID를 저장합니다.'
      ],
      field: SECRET_FIELD_IDS.driveSecret
    }
  ],
  notes: [
    '데스크톱 앱용 클라이언트 ID·보안 비밀번호는 팀원 모두 같은 값을 씁니다. 실제 로그인은 3단계에서 각자 자기 구글 계정으로 합니다.',
    'Google 콘솔 메뉴 이름은 바뀔 수 있습니다. 화면이 다르면 같은 뜻의 메뉴를 찾으세요.'
  ]
}

function tokenSteps(provider: GitProvider, server: string): GuideStep[] {
  const base = server.replace(/\/+$/, '')
  // 사내 서버는 주소를 알아야 링크를 만들 수 있다 (서버 주소를 먼저 입력하면 생김)
  const at = (path: string): { label: string; url: string } | undefined =>
    base ? { label: '토큰 만드는 화면 열기', url: base + path } : undefined

  switch (provider) {
    case 'gitlab':
      return [
        {
          title: '액세스 토큰 만들기 (GitLab)',
          body: [
            '오른쪽 위 내 아바타 → `환경설정`(Preferences) → 왼쪽 `액세스 토큰` → `새 토큰 추가`를 누릅니다.',
            '이름(예: `MailQA`)과 만료일을 정하고, 범위는 `read_api`와 `read_repository`만 체크합니다. 쓰기 권한은 필요 없습니다.',
            '만든 직후 한 번만 보이는 토큰을 바로 복사합니다.'
          ],
          link: at('/-/user_settings/personal_access_tokens')
        }
      ]
    case 'gitea':
      return [
        {
          title: '액세스 토큰 만들기 (Gitea)',
          body: [
            '오른쪽 위 프로필 → `설정` → `애플리케이션`의 `액세스 토큰 관리`로 갑니다.',
            '토큰 이름(예: `MailQA`)을 넣고, 권한에서 `repository`만 `읽기`로 고른 뒤 `토큰 생성`을 누릅니다.',
            '만든 직후 한 번만 보이는 토큰을 바로 복사합니다.'
          ],
          link: at('/user/settings/applications')
        }
      ]
    case 'github':
      return [
        {
          title: '액세스 토큰 만들기 (GitHub)',
          body: [
            '오른쪽 위 프로필 → `Settings` → `Developer settings` → `Personal access tokens` → `Fine-grained tokens` → `Generate new token`을 누릅니다.',
            '`Repository access`는 `Only select repositories`로 메일 서버 저장소만 고르고, `Repository permissions`에서 `Contents`를 `Read-only`로 둡니다 (`Metadata`는 자동으로 읽기).',
            '만든 직후 한 번만 보이는 토큰을 바로 복사합니다.'
          ],
          link:
            base && !/^https:\/\/github\.com$/i.test(base)
              ? {
                  label: '토큰 만드는 화면 열기',
                  url: `${base}/settings/personal-access-tokens/new`
                }
              : {
                  label: '토큰 만드는 화면 열기',
                  url: 'https://github.com/settings/personal-access-tokens/new'
                }
        }
      ]
    default:
      return [
        {
          title: '액세스 토큰 받기',
          body: [
            'Git 서버 관리자에게 메일 서버 저장소의 커밋·태그를 읽을 수 있는 읽기 전용 토큰을 요청합니다.'
          ]
        }
      ]
  }
}

export function gitGuide(provider: GitProvider, serverUrl: string): Guide {
  const token = tokenSteps(provider, serverUrl.trim())
  return {
    title: 'Git 설정 방법',
    intro:
      '메일 서버 저장소의 커밋·태그를 읽어 `대상 빌드` 선택지와 커밋 링크로 씁니다. 읽기만 하며 저장소를 바꾸지 않습니다. 실제 연결은 3단계(3-6)에서 하고, 지금은 값만 저장합니다.',
    steps: [
      {
        title: '서버 종류 고르기',
        body: [
          '메일 서버 소스가 있는 Git 서버 종류를 고릅니다. 아래 토큰 안내가 종류에 맞게 바뀝니다.'
        ],
        field: 'git-provider'
      },
      {
        title: '저장소 주소 붙여 넣기',
        body: [
          '브라우저에서 저장소 첫 화면 주소(예: `https://git.example.com/mail/mail-server`)를 복사해 `저장소` 칸에 붙여 넣으면 서버 주소와 저장소 경로로 자동으로 나뉩니다.'
        ],
        field: 'git-repo'
      },
      {
        title: '기본 브랜치 확인',
        body: [
          '빌드를 만드는 브랜치 이름입니다. 보통 `main`이고, 저장소에 따라 `master`나 `develop`일 수 있습니다.'
        ],
        field: 'git-branch'
      },
      ...token,
      {
        title: '토큰 저장',
        body: [
          '복사한 토큰을 `액세스 토큰` 칸에 붙여 넣고 칸 옆 `저장`을 누릅니다. 바로 암호화되어 이 PC에만 저장됩니다.',
          '마지막으로 아래 `설정 저장`을 눌러 서버·저장소·브랜치를 저장합니다.'
        ],
        field: SECRET_FIELD_IDS.gitToken
      }
    ],
    notes: [
      '토큰은 사람마다 자기 계정으로 만듭니다. 만료일이 지나면 새로 만들어 `변경`으로 바꿔 넣으세요.',
      'Git 서버 메뉴 이름은 버전에 따라 조금 다를 수 있습니다.'
    ]
  }
}

const dataGuide: Guide = {
  title: '데이터 위치 설정 방법',
  intro:
    '이 PC에서 쓰는 DB 파일(`mailqa.db`)과 첨부 파일(`attachments` 폴더)이 있는 곳입니다. 기본 위치(`%APPDATA%\\MailQA`) 그대로 써도 됩니다.',
  steps: [
    {
      title: '바꾸는 경우',
      body: [
        'C 드라이브 용량이 부족할 때, 정기 백업되는 폴더에 두고 싶을 때, 다른 PC에서 쓰던 데이터를 이어 쓸 때 바꿉니다.'
      ]
    },
    {
      title: '폴더 고르기',
      body: [
        '`폴더 변경…`을 눌러 폴더를 고르면, 그 폴더에 쓸 수 있는지와 이미 데이터가 있는지 먼저 보여 줍니다.'
      ]
    },
    {
      title: '복사할지, 그 폴더의 데이터를 쓸지 고르기',
      body: [
        '`지금 데이터를 이 폴더로 복사해서 사용`: 지금 데이터를 그대로 옮겨 갑니다. 그 폴더에 이미 데이터가 있으면 지우지 않고 `mailqa-backup-(날짜).db`로 보관합니다.',
        '`이 폴더에 있는 데이터를 사용`: 다른 PC나 예전 위치의 데이터를 그대로 씁니다.',
        '어느 쪽이든 원래 폴더의 데이터는 지우지 않습니다.'
      ]
    },
    {
      title: '다시 시작',
      body: [
        '`변경하고 다시 시작`을 누르면 앱이 바로 다시 시작되고 새 위치를 씁니다.',
        '나중에 그 폴더를 열 수 없으면(네트워크 드라이브 끊김 등) 시작할 때 `다시 시도 / 기본 위치로 열기 / 종료`를 묻습니다.'
      ]
    }
  ],
  notes: [
    'OneDrive·Google Drive 같은 동기화 폴더는 한 PC에서만 쓸 때만 괜찮습니다. 여러 PC에서 같은 DB 파일을 동시에 열면 파일이 깨질 수 있습니다. 팀 공유는 3단계 구글 시트 동기화로 합니다.'
  ]
}

export function getGuide(
  id: GuideId,
  git: { provider: GitProvider; serverUrl: string } = { provider: 'gitlab', serverUrl: '' }
): Guide {
  switch (id) {
    case 'user':
      return userGuide
    case 'drive':
      return driveGuide
    case 'git':
      return gitGuide(git.provider, git.serverUrl)
    case 'data':
      return dataGuide
  }
}
