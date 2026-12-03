import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { Area, TeamUser } from '../../../shared/domain'

/** 기능 영역·팀원 목록 (목록 필터, 등록·상세 화면 공용) */
export const useConfigStore = defineStore('config', () => {
  const areas = ref<Area[]>([])
  const users = ref<TeamUser[]>([])
  const loaded = ref(false)

  async function load(force = false): Promise<void> {
    if (loaded.value && !force) return
    const [a, u] = await Promise.all([window.api.config.areas(), window.api.config.users()])
    if (a.ok) areas.value = a.data
    if (u.ok) users.value = u.data
    loaded.value = a.ok && u.ok
  }

  return { areas, users, load }
})
