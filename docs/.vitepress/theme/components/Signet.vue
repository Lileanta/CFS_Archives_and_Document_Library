<script setup lang="ts">
import { computed } from 'vue'

/**
 * 签牌纹章 · cfs-signet
 *
 * 构造规则（不可改动）：
 *   1. 圆心 = 十字交点 (60, 70)。
 *   2. 3/4 圆弧自正下方（90°）顺时针到 +x 轴（0°），恰好 270°。横梁正交时
 *      圆弧端点正好压在横梁上；横梁倾斜时圆弧照旧收在 +x 轴，不回折、不交叉。
 *   3. 三角指针的底边居中坐在十字交点上，尖端探入缺口（48° 方向）。
 *      底宽 6、长 68：底宽再大，底边的上角就会从横梁上方冒出来；
 *      长度撑到 68 才够「视觉重量」，否则只是一根刻线。
 *   4. 竖梁长于横梁，横梁居竖梁上三分之一。
 *
 * 为什么交点取 70 而不是 72.5 或 74：页眉用 40px（缩放 0.2）时，70 映射到
 * 14.0px，2px 描边正好压住两整行像素，横梁是硬边；72.5 / 74 会落在半像素或
 * 0.8 像素处，描边摊到三行上，看起来就是「糊」。
 *
 * variant:
 *   formal —— 正交横梁。正式档案语境：页眉、favicon、档头。
 *   seal   —— 斜横梁，左低右高 16.7°（照原件）。表意语境：首页水印、缺档页。
 */
const props = withDefaults(
  defineProps<{
    size?: number
    variant?: 'formal' | 'seal'
    title?: string
  }>(),
  { size: 26, variant: 'formal', title: '中启星签牌' }
)

/** 目标描边像素宽度 → viewBox 单位（viewBox 高 200）
 *  小尺寸锁 2px：低于 2px 时描边摊在非整数像素上会发灰，
 *  且本纹章在 40px 高时圆直径仅 13.6px，再细就只剩一团灰。
 */
const stroke = computed(() => {
  const px = props.size <= 44 ? 2 : Math.min(6, props.size * 0.03)
  return (200 / props.size) * px
})

const bar = computed(() =>
  props.variant === 'seal'
    ? // 斜梁：过交点 (60, 70)，±16.7°
      'M11.5 84.5 L108.5 55.5'
    : // 正交横梁
      'M10 70 H107'
)
</script>

<template>
  <svg
    class="signet"
    :class="`signet--${variant}`"
    :width="size * 0.6"
    :height="size"
    viewBox="0 0 120 200"
    fill="none"
    role="img"
    :aria-label="title"
  >
    <g stroke="currentColor" :stroke-width="stroke" stroke-linecap="butt">
      <!-- 竖梁 -->
      <path d="M60 13 V188" />
      <!-- 横梁 -->
      <path :d="bar" />
      <!-- 3/4 圆弧：圆心 (60,70) r=34，自 90° 顺时针至 0° -->
      <path d="M60 104 A34 34 0 1 1 94 70" />
    </g>
    <!-- 三角指针：底边坐在交点，尖端探入缺口（底宽 6，长 68） -->
    <path d="M55.5 74 L105.5 120.5 L64.5 66 Z" fill="currentColor" stroke="none" />
  </svg>
</template>

<style scoped>
.signet {
  display: block;
  flex: none;
}
</style>
