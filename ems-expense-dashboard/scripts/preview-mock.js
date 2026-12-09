// Builds the dashboard and serves it at http://localhost:5651/ with sample data (no Kissflow needed).
// Usage: npm run preview:mock
import fs from 'fs'
import http from 'http'
import path from 'path'
import { execSync } from 'child_process'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.join(root, '.preview')
const PORT = Number(process.env.PORT || 5651)

execSync('npm run build', { stdio: 'inherit', cwd: root })
fs.rmSync(out, { recursive: true, force: true })
fs.cpSync(path.join(root, 'dist'), out, { recursive: true })
fs.copyFileSync(path.join(root, 'preview', 'mock-kf.js'), path.join(out, 'mock-kf.js'))
const index = fs.readFileSync(path.join(out, 'index.html'), 'utf8')
// The mock must define window.kf before the app script runs.
fs.writeFileSync(path.join(out, 'index.html'), index.replace('<script type="module"', '<script src="./mock-kf.js"></script>\n      <script type="module"'))

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json' }
http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html'
    const file = path.join(out, rel)
    if (!file.startsWith(out) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404).end('Not found')
        return
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' })
    fs.createReadStream(file).pipe(res)
}).listen(PORT, () => console.log(`\nPreview with sample data: http://localhost:${PORT}/\n(Ctrl+C to stop)`))
