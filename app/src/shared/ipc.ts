// main ↔ preload ↔ renderer 사이의 IPC 계약.
// 채널 이름과 타입은 이 파일 한 곳에서만 정의한다.
import type { Area, Item, ItemComment, TeamUser, TestRun } from './domain'
import type { DataFolderCheck, DataLocationInfo, DataMoveMode } from './dataLocation'
import type { ExportResult, ImportCounts, ImportPreview } from './excel'
import type { ItemFilter, ItemInput, ItemPatch, RunInput } from './items'
import type { ApiResult } from './result'
import type { SecretKey, SecretStatus, Settings, SettingsErrors } from './settings'

export const IpcChannel = {
  GetAppInfo: 'app:get-info',
  GetSettings: 'settings:get',
  SaveSettings: 'settings:save',
  GetSecretStatus: 'secrets:status',
  SetSecret: 'secrets:set',
  DeleteSecret: 'secrets:delete',

  ItemsList: 'items:list',
  ItemsGet: 'items:get',
  ItemsCreate: 'items:create',
  ItemsUpdate: 'items:update',
  CommentsList: 'comments:list',
  CommentsAdd: 'comments:add',
  RunsList: 'runs:list',
  RunsAdd: 'runs:add',
  RunsBuilds: 'runs:builds',
  RunsForBuild: 'runs:for-build',
  ConfigAreas: 'config:areas',
  AttachmentsAdd: 'attachments:add',
  AttachmentsRemove: 'attachments:remove',
  AttachmentsOpen: 'attachments:open',
  AttachmentsPreview: 'attachments:preview',
  ConfigUsers: 'config:users',
  ExcelImportPick: 'excel:import-pick',
  ExcelImportApply: 'excel:import-apply',
  ExcelImportCancel: 'excel:import-cancel',
  ExcelExport: 'excel:export',
  DataLocationGet: 'data-location:get',
  DataLocationPick: 'data-location:pick',
  DataLocationCheckDefault: 'data-location:check-default',
  DataLocationApply: 'data-location:apply',
  DataLocationOpenFolder: 'data-location:open-folder'
} as const

export interface AppInfo {
  name: string
  version: string
  /** 앱 데이터 위치 (%APPDATA%\<앱이름>) */
  userDataPath: string
  /** 이 PC에서 비밀 값 암호화 저장 가능 여부 */
  encryptionAvailable: boolean
  /** 로컬 DB 파일 위치 */
  dbPath: string
  /** 적용된 DB 스키마 버전 */
  schemaVersion: number
}

export type SaveSettingsResult =
  { ok: true; settings: Settings } | { ok: false; errors: SettingsErrors }

export type SecretResult = { ok: true; status: SecretStatus } | { ok: false; message: string }

/** preload가 window.api로 노출하는 API */
export interface RendererApi {
  getAppInfo(): Promise<AppInfo>
  getSettings(): Promise<Settings>
  saveSettings(settings: Settings): Promise<SaveSettingsResult>
  getSecretStatus(): Promise<SecretStatus>
  /** 비밀 값은 쓰기만 가능하고 다시 읽을 수 없다 */
  setSecret(key: SecretKey, value: string): Promise<SecretResult>
  deleteSecret(key: SecretKey): Promise<SecretResult>

  items: {
    list(filter?: ItemFilter): Promise<ApiResult<Item[]>>
    get(id: string): Promise<ApiResult<Item>>
    create(input: ItemInput): Promise<ApiResult<Item>>
    /** expectedUpdatedAt: 불러온 시점의 updated_at. 다르면 conflict */
    update(id: string, patch: ItemPatch, expectedUpdatedAt: string): Promise<ApiResult<Item>>
  }
  comments: {
    list(itemId: string): Promise<ApiResult<ItemComment[]>>
    add(itemId: string, content: string): Promise<ApiResult<ItemComment>>
  }
  runs: {
    list(itemId: string): Promise<ApiResult<TestRun[]>>
    add(input: RunInput): Promise<ApiResult<{ run: TestRun; itemUpdatedAt: string }>>
    /** 빌드 선택지 (최근 사용 순) */
    builds(): Promise<ApiResult<string[]>>
    /** 이 빌드에서 항목별 가장 최근 실행 */
    forBuild(build: string): Promise<ApiResult<TestRun[]>>
  }
  config: {
    areas(): Promise<ApiResult<Area[]>>
    users(): Promise<ApiResult<TeamUser[]>>
  }
  attachments: {
    /** 파일 저장 후 항목에 추가. 바뀐 항목(새 updated_at)을 돌려준다 */
    add(itemId: string, name: string, data: Uint8Array): Promise<ApiResult<Item>>
    remove(itemId: string, ref: string): Promise<ApiResult<Item>>
    /** 로컬 파일은 기본 프로그램으로, 링크는 브라우저로 연다 */
    open(ref: string): Promise<ApiResult<null>>
    /** 이미지면 data URL, 아니면 null */
    preview(ref: string): Promise<ApiResult<string | null>>
  }
  excel: {
    /** 파일 선택 창 → 분석 결과. 취소하면 null (DB는 바뀌지 않음) */
    pickImport(): Promise<ApiResult<ImportPreview | null>>
    /** 미리보기에서 확인한 뒤 반영 */
    applyImport(token: string): Promise<ApiResult<ImportCounts>>
    cancelImport(): Promise<void>
    /** 저장 위치 선택 창 → 전체 내보내기. 취소하면 null */
    exportAll(): Promise<ApiResult<ExportResult | null>>
  }
  dataLocation: {
    get(): Promise<ApiResult<DataLocationInfo>>
    /** 폴더 선택 창 → 검사 결과. 취소하면 null */
    pick(): Promise<ApiResult<DataFolderCheck | null>>
    /** 기본 위치로 되돌릴 때의 검사 결과 */
    checkDefault(): Promise<ApiResult<DataFolderCheck>>
    /** 변경 후 앱이 다시 시작된다. backup: 덮어쓰기 전 기존 DB를 보관한 파일 */
    apply(dir: string, mode: DataMoveMode): Promise<ApiResult<{ backup: string | null }>>
    openFolder(): Promise<ApiResult<null>>
  }
}
