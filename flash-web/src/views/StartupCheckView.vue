<script setup lang="ts">
import { ElButton } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import { storeToRefs } from 'pinia'
import { computed, onMounted } from 'vue'
import { HEALTH_ENDPOINT, useStartupCheck } from '../stores/startup-check'

const startupCheck = useStartupCheck()
const { state } = storeToRefs(startupCheck)
const isChecking = computed(() => state.value.phase === 'checking')

const statusLabels = {
  idle: '待检测',
  checking: '正在检测',
  healthy: '链路已就绪',
  failed: '链路未就绪',
}
const timeFormatter = new Intl.DateTimeFormat('zh-CN', { timeStyle: 'medium' })
const result = computed(() => {
  const current = state.value
  return current.phase === 'healthy' || current.phase === 'failed' ? current : null
})

onMounted(startupCheck.check)
</script>

<template>
  <header class="site-header">
    <div class="page-width site-header__inner">
      <div class="wordmark">
        <span class="brand-mark" aria-hidden="true"></span>
        <span>闪充到家</span>
      </div>
      <span class="site-section">本地开发环境</span>
    </div>
  </header>

  <main class="page-width">
    <section class="startup" aria-labelledby="startup-title">
      <div class="startup__intro">
        <h1 id="startup-title">启动检查</h1>
        <p>通过网关检查用户服务是否已就绪。</p>
      </div>

      <ol class="route">
        <li class="route__step">
          <span class="route__point" aria-hidden="true"></span>
          <span>浏览器</span>
          <span class="route__sub">本地前端</span>
        </li>
        <li class="route__step">
          <span class="route__point" aria-hidden="true"></span>
          <span>网关</span>
          <span class="route__sub">gateway-service</span>
        </li>
        <li class="route__step">
          <span class="route__point" aria-hidden="true"></span>
          <span>用户服务</span>
          <span class="route__sub">user-service</span>
        </li>
      </ol>
    </section>

    <section class="check" aria-labelledby="check-title">
      <div class="check__top">
        <div>
          <h2 id="check-title">健康请求</h2>
          <div class="endpoint"><span>GET</span><code>{{ HEALTH_ENDPOINT }}</code></div>
        </div>
        <ElButton class="check-button" type="primary" :loading="isChecking" @click="startupCheck.check()">
          {{ isChecking ? '正在检测' : '重新检测' }}
        </ElButton>
      </div>

      <div class="check__result" role="status" aria-atomic="true">
        <div class="check__headline">
          <span class="status-dot" :data-phase="state.phase" aria-hidden="true"></span>
          <strong>{{ statusLabels[state.phase] }}</strong>
          <span v-if="result?.httpStatus != null" class="http-status">HTTP {{ result.httpStatus }}</span>
        </div>

        <p v-if="result?.phase === 'failed'" class="check__detail">{{ result.detail }}</p>

        <dl v-if="result" class="result-data">
          <div v-if="result.phase === 'healthy'">
            <dt>响应耗时</dt>
            <dd>{{ result.elapsedMs }} ms</dd>
          </div>
          <div>
            <dt>检测时间</dt>
            <dd><time :datetime="result.completedAt.toISOString()">{{ timeFormatter.format(result.completedAt) }}</time></dd>
          </div>
        </dl>
      </div>
    </section>
  </main>
</template>
