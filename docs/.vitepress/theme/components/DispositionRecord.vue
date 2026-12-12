<script setup lang="ts">
import { computed } from 'vue'
import StatusSeal from './StatusSeal.vue'
import CmcSignatureVisual from './CmcSignatureVisual.vue'

const props = defineProps<{ fm: Record<string, any> }>()

const rows = computed(() => props.fm)
</script>

<template>
  <section class="disp">
    <h2 class="disp__title">处置记录</h2>
    <dl class="disp__grid">
      <div>
        <dt>编写员</dt>
        <dd>{{ fm.author ?? '未标注' }}</dd>
      </div>
      <div>
        <dt>编写时间</dt>
        <dd>{{ fm.authored ?? '未标注' }}</dd>
      </div>
      <div>
        <dt>修改记录</dt>
        <dd class="is-pre">{{ fm.modified ?? '无' }}</dd>
      </div>
      <div>
        <dt>协议</dt>
        <dd>{{ fm.protocol ?? '无' }}</dd>
      </div>
      <div class="is-wide">
        <dt>CMC 签名</dt>
        <dd>
          {{ fm.cmc ?? '未签署' }}
          <CmcSignatureVisual :author="fm.author" :code="fm.code" :signature="fm.cmc" />
        </dd>
      </div>
      <div v-if="fm.remark" class="is-wide">
        <dt>备注</dt>
        <dd class="is-serif">{{ fm.remark }}</dd>
      </div>
      <div v-if="fm.backup" class="is-wide">
        <dt>备份情况</dt>
        <dd>{{ fm.backup }}</dd>
      </div>
      <div class="is-wide">
        <dt>状态</dt>
        <dd><StatusSeal :status="fm.status" /></dd>
      </div>
    </dl>
  </section>
</template>
