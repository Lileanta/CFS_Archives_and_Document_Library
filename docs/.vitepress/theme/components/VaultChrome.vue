<script setup lang="ts">
import { withBase } from 'vitepress'
import Signet from './Signet.vue'
import ThemeToggle from './ThemeToggle.vue'
import SiteFX from './SiteFX.vue'
import TermPopover from './TermPopover.vue'
import VoidNotice from './VoidNotice.vue'
import RouteProgress from './RouteProgress.vue'
import EntryGate from './EntryGate.vue'
import SiteSearch from './SiteSearch.vue'
import BootSequence from './BootSequence.vue'
import ChannelRail from './ChannelRail.vue'
</script>

<template>
  <RouteProgress />
  <EntryGate />
  <SiteFX />
  <TermPopover />
  <VoidNotice />
  <BootSequence />
  <ChannelRail />

  <div class="vault">
    <header class="vault__head">
      <div class="vault__head-in">
        <a class="brand" :href="withBase('/')">
          <Signet :size="40" class="brand__signet" />
          <span class="brand__name">中启星 · 对外档室</span>
          <span class="brand__en">CENTER FIRING STAR / OUTREACH ARCHIVE</span>
        </a>

        <div class="head-right">
          <div class="head-status">
            <span class="head-status__dot" />
            <span class="head-status__text">公开查阅终端 · 自动应答</span>
          </div>
          <SiteSearch />
          <ThemeToggle />
        </div>
      </div>
    </header>

    <main class="vault__main">
      <slot />
    </main>

    <footer class="vault__foot">
      <div class="vault__foot-in">
        <div>
          <strong>中启星（CFS · Center Firing Star）· 对外档室</strong><br />
          恒星级 · 自动应答签牌收 · cfs.outreach.β<br />
          <a class="foot-feed" :href="withBase('/feed.xml')">更新订阅 · RSS 2.0</a>
          ·
          <a class="foot-feed" :href="withBase('/channel/ic-01.html')">内部频道</a>
        </div>
        <div class="foot-right">
          协议《对外信息免费传播协议》<br />
          本档室与档内所载各势力、各理论及所述物理现象均无隶属、赞助或对抗关系。
        </div>
        <p class="foot-migrate">中启星档案正在搬迁，文档缺失正常，后续会逐渐补充。</p>
      </div>
    </footer>
  </div>
</template>
