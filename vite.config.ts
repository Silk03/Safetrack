import path from 'path'
import fs from 'fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { defineConfig, type Plugin } from 'vite'

function devReportsPlugin(): Plugin {
  const filePath = path.resolve(process.cwd(), '.safetrack-reports.json')

  const readReports = (): any[] => {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8')
        return JSON.parse(raw)
      }
    } catch (e) {
      console.warn('Failed to read .safetrack-reports.json:', e)
    }
    return []
  }

  const writeReports = (reports: any[]) => {
    try {
      fs.writeFileSync(filePath, JSON.stringify(reports, null, 2), 'utf-8')
    } catch (e) {
      console.warn('Failed to write .safetrack-reports.json:', e)
    }
  }

  return {
    name: 'dev-reports-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/api/reports')) {
          return next()
        }

        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

        if (req.method === 'OPTIONS') {
          res.statusCode = 204
          res.end()
          return
        }

        const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`)
        const reportId = url.pathname.replace('/api/reports', '').replace(/^\//, '')

        if (req.method === 'GET') {
          const reports = readReports()
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ success: true, reports }))
          return
        }

        if (req.method === 'POST') {
          let body = ''
          req.on('data', (chunk) => {
            body += chunk
          })
          req.on('end', () => {
            try {
              const data = JSON.parse(body || '{}')
              const reports = readReports()
              const newReport = {
                id:
                  data.id ||
                  'rep_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
                elderlyId: data.elderlyId || '',
                elderlyName: data.elderlyName || 'Unknown Senior',
                qrToken: data.qrToken || '',
                latitude: Number(data.latitude),
                longitude: Number(data.longitude),
                accuracy: data.accuracy ? Number(data.accuracy) : undefined,
                finderMessage: data.finderMessage || '',
                status: (data.status as string) || 'pending',
                createdAt: data.createdAt || new Date().toISOString(),
              }
              const existingIdx = reports.findIndex((r) => r.id === newReport.id)
              if (existingIdx >= 0) {
                reports[existingIdx] = newReport
              } else {
                reports.unshift(newReport)
              }
              writeReports(reports)
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ success: true, report: newReport }))
            } catch (err: any) {
              res.statusCode = 400
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ success: false, error: err.message }))
            }
          })
          return
        }

        if (req.method === 'PATCH' && reportId) {
          let body = ''
          req.on('data', (chunk) => {
            body += chunk
          })
          req.on('end', () => {
            try {
              const updates = JSON.parse(body || '{}')
              const reports = readReports()
              const idx = reports.findIndex((r) => r.id === reportId)
              if (idx >= 0) {
                reports[idx] = {
                  ...reports[idx],
                  ...updates,
                  ...(updates.status === 'resolved' && !reports[idx].resolvedAt
                    ? { resolvedAt: new Date().toISOString() }
                    : {}),
                }
                writeReports(reports)
                res.setHeader('Content-Type', 'application/json')
                res.end(JSON.stringify({ success: true, report: reports[idx] }))
              } else {
                res.statusCode = 404
                res.setHeader('Content-Type', 'application/json')
                res.end(JSON.stringify({ success: false, error: 'Report not found' }))
              }
            } catch (err: any) {
              res.statusCode = 400
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ success: false, error: err.message }))
            }
          })
          return
        }

        next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(() => {
  const isHttps = process.env.VITE_HTTPS === 'true' || process.argv.includes('--https')
  return {
    plugins: [
      react(),
      tailwindcss(),
      devReportsPlugin(),
      ...(isHttps ? [basicSsl()] : []),
    ],
    server: {
      host: true,
      port: 5173,
      ...(isHttps ? { https: {} } : {}),
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },
  }
})
