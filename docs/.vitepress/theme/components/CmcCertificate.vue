<script setup lang="ts">
import { computed } from 'vue'
import Signet from './Signet.vue'
import type { CmcCert } from '../lib/cmc'

const props = defineProps<{ cert: CmcCert; threshold: number }>()

const issued = computed(() =>
  new Date(props.cert.issuedAt).toLocaleString('zh-CN', { hour12: false })
)
const expires = computed(() =>
  new Date(props.cert.expiresAt).toLocaleString('zh-CN', { hour12: false })
)

/** 由证书编号生成的点阵校验纹，纯装饰 */
const sealPattern = computed(() => {
  const source = `${props.cert.serial}${props.cert.fingerprint}`
  return Array.from({ length: 64 }, (_, index) => {
    const code = source.charCodeAt(index % source.length) + index * 7
    return code % 3 === 0
  })
})
</script>

<template>
  <div class="cmc-cert">
    <div class="cmc-cert__head">
      <Signet :size="32" class="cmc-cert__signet" />
      <div class="cmc-cert__heading">
        <p class="cmc-cert__kicker">中启星 · 对外档室 · 自动签发</p>
        <h3 class="cmc-cert__title">CMC 临时证书</h3>
      </div>
      <span class="cmc-cert__tag">TEMPORARY</span>
    </div>

    <p class="cmc-cert__serial">{{ cert.serial }}</p>

    <dl class="cmc-cert__grid">
      <div>
        <dt>相位纯度</dt>
        <dd class="cmc-cert__phase">{{ (cert.phase * 100).toFixed(1) }}%</dd>
      </div>
      <div>
        <dt>登记门槛</dt>
        <dd>{{ threshold > 0 ? threshold.toFixed(2) : '临时检测' }}</dd>
      </div>
      <div>
        <dt>检测方式</dt>
        <dd>{{ cert.method }}</dd>
      </div>
      <div>
        <dt>设备指纹</dt>
        <dd>{{ cert.fingerprint }}</dd>
      </div>
      <div class="is-wide">
        <dt>签发时间</dt>
        <dd>{{ issued }}</dd>
      </div>
      <div class="is-wide">
        <dt>有效期至</dt>
        <dd>{{ expires }} · 本会话</dd>
      </div>
    </dl>

    <div class="cmc-cert__pattern" aria-hidden="true">
      <i v-for="(on, index) in sealPattern" :key="index" :class="{ 'is-on': on }" />
    </div>

    <p class="cmc-cert__fine">
      本证书仅用于本次会话内的档案调阅。档室不采集、不存储您的 CMC 生物特征。
    </p>
  </div>
</template>
