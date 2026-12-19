<script setup lang="ts">
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import ArchiveLayout from './layouts/ArchiveLayout.vue'
import TerminalLayout from './layouts/TerminalLayout.vue'
import ChannelLayout from './layouts/ChannelLayout.vue'
import SubmitLayout from './layouts/SubmitLayout.vue'
import GraphLayout from './layouts/GraphLayout.vue'
import ScreeningLayout from './layouts/ScreeningLayout.vue'
import VaultChrome from './components/VaultChrome.vue'
import PageTransition from './components/PageTransition.vue'
import Signet from './components/Signet.vue'

const { frontmatter, page } = useData()

const kind = computed(() => {
  if (page.value.isNotFound) return 'notfound'
  const l = frontmatter.value.layout
  if (l === 'terminal') return 'terminal'
  if (l === 'archive') return 'archive'
  if (l === 'channel') return 'channel'
  if (l === 'submit') return 'submit'
  if (l === 'graph') return 'graph'
  if (l === 'screening') return 'screening'
  return 'archive'
})

/** 同一路由内不重挂载，跨路由才触发过渡 */
const viewKey = computed(() => page.value.relativePath)
</script>

<template>
  <SubmitLayout v-if="kind === 'submit'" :key="viewKey" />
  <GraphLayout v-else-if="kind === 'graph'" :key="viewKey" />
  <ScreeningLayout v-else-if="kind === 'screening'" :key="viewKey" />
  <VaultChrome v-else>
    <Transition name="cfs-page" mode="out-in">
      <ArchiveLayout v-if="kind === 'archive'" :key="viewKey" />
      <TerminalLayout v-else-if="kind === 'terminal'" :key="viewKey" />
      <ChannelLayout v-else-if="kind === 'channel'" :key="viewKey" />
      <div v-else :key="viewKey" class="void">
        <Signet class="void__mark" variant="seal" :size="72" title="中启星签牌" />
        <p class="void__code">REF · NULL</p>
        <p class="void__title">档位不存在</p>
        <p class="void__note">
          您请求的地址未在对外档室登记，或该条目尚未落章。<br />
          本次查询已记录。
        </p>
        <p class="void__note">中启星档案正在搬迁，文档缺失正常，后续会逐渐补充。</p>
        <p class="void__note">
          <a :href="withBase('/')">返回档室入口</a>
        </p>
      </div>
    </Transition>
  </VaultChrome>
  <PageTransition />
</template>
