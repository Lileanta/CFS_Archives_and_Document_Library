/**
 * 构建后处理：清除静态产物中的生成器指纹。
 * 档案终端不应当向读者暴露其编排工具的版本号。
 */
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../docs/.vitepress/dist/', import.meta.url))

async function walk(dir) {
  const out = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...(await walk(p)))
    else if (entry.name.endsWith('.html')) out.push(p)
  }
  return out
}

const files = await walk(dist)
let cleaned = 0

for (const file of files) {
  const src = await readFile(file, 'utf8')
  const next = src
    .replace(/<meta\s+name="generator"[^>]*>\s*/gi, '')
    .replace(/<link\s+rel="preload stylesheet"\s+href="\/vp-icons\.css"[^>]*>\s*/gi, '')
  if (next !== src) {
    await writeFile(file, next, 'utf8')
    cleaned += 1
  }
}

console.log(`[postbuild] ${cleaned}/${files.length} 份产物已清除生成器指纹`)
