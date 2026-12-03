/** ISO 8601 → 'YYYY-MM-DD HH:mm' (PC 로컬 시간) */
export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 오늘이면 시각만, 올해면 월-일 시각, 그 외 전체 */
export function formatShortDateTime(iso: string, now: Date = new Date()): string {
  const full = formatDateTime(iso)
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  if (d.toDateString() === now.toDateString()) return full.slice(11)
  if (d.getFullYear() === now.getFullYear()) return full.slice(5)
  return full
}
