/**
 * 本地静态服务器：用于预览构建产物（等价于 Cloudflare Pages 的宿主行为）。
 * 用法：node scripts/serve.mjs [port]   默认 4321
 */
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { join, extname, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../docs/.vitepress/dist/', import.meta.url))
const port = Number(process.argv[2] || 4321)

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  // Pagefind 的索引由构建产物直接喂给浏览器，wasm 必须是这个 MIME
  '.wasm': 'application/wasm',
  '.pagefind': 'application/octet-stream',
}

async function resolveFile(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split('?')[0])).replace(/^(\.\.[/\\])+/, '')
  const candidates = [
    join(root, clean),
    join(root, clean, 'index.html'),
    join(root, `${clean}.html`),
  ]
  for (const file of candidates) {
    try {
      const s = await stat(file)
      if (s.isFile()) return file
    } catch {
      /* 继续尝试下一个候选 */
    }
  }
  return null
}

createServer(async (req, res) => {
  const urlPath = req.url === '/' ? '/index.html' : req.url
  const file = (await resolveFile(urlPath)) ?? join(root, '404.html')
  try {
    const body = await readFile(file)
    res.writeHead(file.endsWith('404.html') ? 404 : 200, {
      'Content-Type': MIME[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    })
    res.end(body)
  } catch {
    res.writeHead(500).end('server error')
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`[serve] http://127.0.0.1:${port}/`)
})
