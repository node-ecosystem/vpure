import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import path from 'node:path'

// Serves the demo on the loopback interface. Only `demo` and `dist` are exposed.
const root = import.meta.dirname
const port = Number(process.env.PORT) || 5173
const served = ['demo', 'dist'].map((directory) => path.join(root, directory) + path.sep)
const types: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript',
  '.vtt': 'text/vtt'
}

const isServed = async (file: string) => {
  if (served.every((directory) => !file.startsWith(directory))) return false
  try {
    const stats = await stat(file)
    return stats.isFile()
  } catch {
    return false
  }
}

const server = createServer(async (request, response) => {
  let file = ''
  try {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost')
    file = path.join(root, pathname === '/' ? 'demo/index.html' : decodeURIComponent(pathname))
  } catch {
    // Malformed URL: answered as not found below
  }

  if (!await isServed(file)) {
    response.writeHead(404).end('Not found')
    return
  }
  response.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' })
  createReadStream(file).pipe(response)
})

server.listen(port, '127.0.0.1', () => console.log(`vPure demo: http://localhost:${port}`))
