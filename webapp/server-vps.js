// Servidor Node.js para VPS (sem Cloudflare Workers)
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import app from './dist/_worker.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Criar diretórios necessários
const dirs = [
  '.wrangler/state/v3/d1',
  'uploads',
  'data'
]

dirs.forEach(dir => {
  const dirPath = path.join(__dirname, dir)
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true })
    console.log(`✓ Diretório criado: ${dir}`)
  }
})

const port = process.env.PORT || 3000

console.log(`🚀 Iniciando servidor VPS...`)
console.log(`📁 Diretório: ${__dirname}`)
console.log(`🌐 Porta: ${port}`)

serve({
  fetch: app.fetch,
  port: port,
  hostname: '0.0.0.0'
})

console.log(`✓ Servidor rodando em http://0.0.0.0:${port}`)
