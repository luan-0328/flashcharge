import { defineStore } from 'pinia'
import { ref } from 'vue'

export const HEALTH_ENDPOINT = '/api/v1/health/user'
const TIMEOUT_MS = 5000

type CheckState =
  | { phase: 'idle' | 'checking' }
  | { phase: 'healthy'; completedAt: Date; httpStatus: number; elapsedMs: number }
  | { phase: 'failed'; completedAt: Date; httpStatus: number | null; detail: string }

function httpFailureDetail(status: number) {
  if (status === 404) {
    return '检查网关是否已加载用户服务的健康路由，然后重试。'
  }
  if (status === 503) {
    return '检查本地用户服务（8101）是否已启动，以及网关的静态路由配置，然后重试。'
  }
  if (status >= 500) {
    return '检查网关与用户服务是否已启动，然后重试。'
  }
  return '检查网关的路由与访问配置，然后重试。'
}

export const useStartupCheck = defineStore('startup-check', () => {
  const state = ref<CheckState>({ phase: 'idle' })

  async function check() {
    if (state.value.phase === 'checking') return

    state.value = { phase: 'checking' }
    const startedAt = performance.now()
    const signal = AbortSignal.timeout(TIMEOUT_MS)
    let httpStatus: number | null = null

    function fail(detail: string) {
      state.value = { phase: 'failed', completedAt: new Date(), httpStatus, detail }
    }

    try {
      const response = await fetch(HEALTH_ENDPOINT, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        redirect: 'error',
        signal,
      })
      httpStatus = response.status
      if (!response.ok) {
        fail(httpFailureDetail(response.status))
        return
      }

      const payload: unknown = await response.json()
      if (typeof payload !== 'object' || payload === null || !('status' in payload)) {
        fail('健康接口返回格式异常，请检查网关路由和用户服务响应。')
        return
      }
      if (payload.status !== 'UP') {
        fail('用户服务未报告就绪，请检查服务状态后重试。')
        return
      }

      state.value = {
        phase: 'healthy',
        completedAt: new Date(),
        httpStatus,
        elapsedMs: Math.round(performance.now() - startedAt),
      }
    } catch (error) {
      if (signal.aborted) {
        fail('请求超过 5 秒，请检查网关与用户服务后重试。')
      } else if (error instanceof SyntaxError) {
        fail('健康接口返回了无法解析的响应，请检查网关路由和用户服务响应。')
      } else {
        fail('无法完成健康请求，请检查本地连接与网关状态后重试。')
      }
    }
  }

  return { state, check }
})
