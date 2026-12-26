import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
const single = !!process.env.SINGLE
const out = single ? 'dist-single' : 'dist'
const walk = (d: string): string[] => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p] })
/** يكتب sw.js بقائمة كل ملفات النسخة، فيحفظها الجهاز كلها من أول فتح */
const offline = (): Plugin => ({
  name: 'offline', apply: 'build',
  transformIndexHtml: html => html.replace('<!--pwa-->', '<link rel="manifest" href="./manifest.webmanifest"><link rel="icon" href="./logo.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="./logo-180.png">'),
  closeBundle() {
    // الروايات غير حفص تُحمّل عند اختيارها، فلا تثقل أول فتح
    const files = walk(out).filter(f => !f.endsWith('sw.js') && !/[\\/]r[\\/](?!hafs\.)/.test(f)).sort(), hash = createHash('sha256')
    files.forEach(f => hash.update(f).update(readFileSync(f)))
    const list = ['./', ...files.map(f => './' + relative(out, f).replaceAll('\\', '/'))]
    writeFileSync(join(out, 'sw.js'), readFileSync('src/sw.js', 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(list)))
  },
})
/** ملف HTML واحد فيه كل شيء، حتى بيانات القرآن */
const embed = (): Plugin => ({
  name: 'embed', apply: 'build', enforce: 'post',
  closeBundle() {
    const p = join(out, 'index.html'), html = readFileSync(p, 'utf8').replace('<!--pwa-->', '')
    const data = `<script>window.__IRAB__=${readFileSync('public/irab.json', 'utf8')};window.__TAFSIR__=${readFileSync('public/tafsir.json', 'utf8')};window.__PAGES__={glyph:${readFileSync('public/pages.json', 'utf8')},text:${readFileSync('public/r/hafs.json', 'utf8')},font:"${readFileSync('public/r/hafs.ttf').toString('base64')}"}</script>`
    const at = html.indexOf('<script type="module"'); if (at < 0) throw new Error('module script not found')
    writeFileSync(p, html.slice(0, at) + data + html.slice(at)); renameSync(p, join(out, 'irab-app.html'))
    for (const f of readdirSync(out)) if (f !== 'irab-app.html') rmSync(join(out, f), { recursive: true })
  },
})
export default defineConfig({ base: './', publicDir: single ? false : 'public', build: { outDir: out, target: ['chrome123', 'safari17.5', 'firefox128'], assetsInlineLimit: single ? 1e8 : 0, emptyOutDir: true }, plugins: [react(), tailwind(), ...(single ? [viteSingleFile(), embed()] : [offline()])] })
