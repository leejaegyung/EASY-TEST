import { nowIso } from '../../shared/id'

// 엑셀 날짜에는 시간대가 없다. exceljs는 셀의 "2026-12-03 10:30"을 UTC 10:30인 Date로 읽고,
// Date를 쓸 때도 UTC 값을 그대로 셀 시각으로 쓴다.
// 이 앱은 "엑셀에 보이는 시각 = 이 PC의 현지 시각"으로 다룬다.

/** 셀 값 → ISO 8601 (현지 오프셋). 읽을 수 없으면 null */
export function excelToIso(value: unknown): string | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null
    const local = new Date(
      value.getUTCFullYear(),
      value.getUTCMonth(),
      value.getUTCDate(),
      value.getUTCHours(),
      value.getUTCMinutes(),
      value.getUTCSeconds(),
      value.getUTCMilliseconds()
    )
    return nowIso(local)
  }
  if (typeof value === 'string' && value.trim()) {
    const s = value.trim()
    // 시간대가 붙은 ISO 문자열은 그대로 해석
    if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) {
      const d = new Date(s)
      return Number.isNaN(d.getTime()) ? null : nowIso(d)
    }
    // "2026-12-03 10:30", "2026.12.03 10:30:15", "2026/12/03" → 현지 시각
    const m = s.match(
      /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
    )
    if (!m) return null
    const d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0))
    return Number.isNaN(d.getTime()) || d.getMonth() !== +m[2] - 1 ? null : nowIso(d)
  }
  return null
}

/** ISO 8601 → 엑셀에 같은 현지 시각으로 보이도록 쓸 Date */
export function isoToExcel(iso: string): Date | null {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return new Date(
    Date.UTC(
      d.getFullYear(),
      d.getMonth(),
      d.getDate(),
      d.getHours(),
      d.getMinutes(),
      d.getSeconds(),
      d.getMilliseconds()
    )
  )
}

/** 초 단위 비교 (엑셀을 거치면 밀리초가 사라질 수 있음) */
export function compareSeconds(a: string, b: string): number {
  return Math.floor(new Date(a).getTime() / 1000) - Math.floor(new Date(b).getTime() / 1000)
}
