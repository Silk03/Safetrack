import path from 'path'
import fs from 'fs'
import os from 'os'
import http from 'http'
import https from 'https'
import net from 'net'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import basicSsl, { getCertificate } from '@vitejs/plugin-basic-ssl'
import { defineConfig, type Plugin } from 'vite'

function detectLanIp(): string {
  const interfaces = os.networkInterfaces()
  const candidates: { address: string; priority: number }[] = []

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue
    // Skip virtual / VPN / link-local adapters
    if (/vethernet|virtualbox|vmware|hyper-v|wsl|docker|tailscale|zerotier|loopback/i.test(name)) {
      continue
    }

    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue
      if (addr.address.startsWith('169.254.')) continue

      let priority = 3
      if (/wi-?fi|wlan|wireless/i.test(name)) {
        priority = 1
      } else if (/ethernet|en0|eth0/i.test(name)) {
        priority = 2
      }
      candidates.push({ address: addr.address, priority })
    }
  }

  candidates.sort((a, b) => a.priority - b.priority)
  return candidates[0]?.address || ''
}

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
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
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
              const latitude = Number(data.latitude)
              const longitude = Number(data.longitude)
              if (
                !Number.isFinite(latitude) ||
                latitude < -90 ||
                latitude > 90 ||
                !Number.isFinite(longitude) ||
                longitude < -180 ||
                longitude > 180
              ) {
                res.statusCode = 400
                res.setHeader('Content-Type', 'application/json')
                res.end(JSON.stringify({ success: false, error: 'Valid latitude and longitude are required' }))
                return
              }
              const reports = readReports()
              const newReport = {
                id:
                  data.id ||
                  'rep_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
                elderlyId: data.elderlyId || '',
                elderlyName: data.elderlyName || 'Unknown Senior',
                qrToken: data.qrToken || '',
                latitude,
                longitude,
                accuracy: Number.isFinite(Number(data.accuracy)) ? Number(data.accuracy) : undefined,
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
              const now = new Date().toISOString()

              if (idx >= 0) {
                const updated = {
                  ...reports[idx],
                  ...(updates.status ? { status: updates.status } : {}),
                  updatedAt: updates.updatedAt || now,
                }
                if (updates.status === 'resolved') {
                  updated.resolvedAt = updates.resolvedAt || reports[idx].resolvedAt || now
                } else if (updates.status) {
                  delete updated.resolvedAt
                }
                reports[idx] = updated
                writeReports(reports)
                res.setHeader('Content-Type', 'application/json')
                res.end(JSON.stringify({ success: true, report: updated }))
              } else if (updates.report && typeof updates.report === 'object') {
                const base = updates.report
                const upserted = {
                  ...base,
                  id: reportId,
                  status: updates.status || base.status || 'pending',
                  updatedAt: updates.updatedAt || now,
                }
                if (upserted.status === 'resolved') {
                  upserted.resolvedAt = updates.resolvedAt || base.resolvedAt || now
                } else {
                  delete upserted.resolvedAt
                }
                reports.unshift(upserted)
                writeReports(reports)
                res.setHeader('Content-Type', 'application/json')
                res.end(JSON.stringify({ success: true, report: upserted }))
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

        if (req.method === 'DELETE') {
          if (url.searchParams.get('all') === 'true') {
            const reports = readReports()
            writeReports([])
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ success: true, removedCount: reports.length }))
            return
          }
          const elderlyId = url.searchParams.get('elderlyId')
          const qrToken = url.searchParams.get('qrToken')
          if (!elderlyId && !qrToken && !reportId) {
            res.statusCode = 400
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ success: false, error: 'elderlyId, qrToken, or reportId is required' }))
            return
          }
          const reports = readReports()
          const filtered = reports.filter((r) => {
            if (reportId && r.id === reportId) return false
            if (elderlyId && r.elderlyId === elderlyId) return false
            if (qrToken && (r.qrToken === qrToken || r.elderlyId === qrToken)) return false
            return true
          })
          writeReports(filtered)
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ success: true, removedCount: reports.length - filtered.length }))
          return
        }

        next()
      })
    },
  }
}

interface DevQrStatusRecord {
  qrStatus: 'active' | 'deactivated'
  revoked?: boolean
  deleted?: boolean
  updatedAt: string
}

function devQrStatusPlugin(): Plugin {
  const filePath = path.resolve(process.cwd(), '.safetrack-qr-status.json')

  const readStatuses = (): Record<string, DevQrStatusRecord> => {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8')
        const parsed = JSON.parse(raw)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, DevQrStatusRecord>
        }
      }
    } catch (e) {
      console.warn('Failed to read .safetrack-qr-status.json:', e)
    }
    return {}
  }

  const writeStatuses = (statuses: Record<string, DevQrStatusRecord>) => {
    try {
      fs.writeFileSync(filePath, JSON.stringify(statuses, null, 2), 'utf-8')
    } catch (e) {
      console.warn('Failed to write .safetrack-qr-status.json:', e)
    }
  }

  return {
    name: 'dev-qr-status-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/api/qr-status')) {
          return next()
        }

        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

        if (req.method === 'OPTIONS') {
          res.statusCode = 204
          res.end()
          return
        }

        const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`)
        const queryToken = url.searchParams.get('token')?.trim() || ''

        if (req.method === 'GET') {
          if (!queryToken) {
            res.statusCode = 400
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ success: false, error: 'token query parameter is required' }))
            return
          }
          const statuses = readStatuses()
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ success: true, status: statuses[queryToken] ?? null }))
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
              const qrToken = typeof data.qrToken === 'string' ? data.qrToken.trim() : ''
              const qrStatus = data.qrStatus
              if (!qrToken || (qrStatus !== 'active' && qrStatus !== 'deactivated')) {
                res.statusCode = 400
                res.setHeader('Content-Type', 'application/json')
                res.end(
                  JSON.stringify({
                    success: false,
                    error: 'Valid qrToken and qrStatus (active | deactivated) are required',
                  }),
                )
                return
              }

              const statuses = readStatuses()
              const record: DevQrStatusRecord = {
                qrStatus,
                ...(data.revoked ? { revoked: true } : {}),
                ...(data.deleted ? { deleted: true } : {}),
                updatedAt:
                  typeof data.updatedAt === 'string' && data.updatedAt
                    ? data.updatedAt
                    : new Date().toISOString(),
              }
              statuses[qrToken] = record
              writeStatuses(statuses)

              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ success: true, status: record }))
            } catch (err: unknown) {
              const message = err instanceof Error ? err.message : 'Invalid JSON payload'
              res.statusCode = 400
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ success: false, error: message }))
            }
          })
          return
        }

        if (req.method === 'DELETE') {
          if (!queryToken) {
            res.statusCode = 400
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ success: false, error: 'token query parameter is required' }))
            return
          }
          const statuses = readStatuses()
          const existed = Object.prototype.hasOwnProperty.call(statuses, queryToken)
          if (existed) {
            delete statuses[queryToken]
            writeStatuses(statuses)
          }
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ success: true, removed: existed }))
          return
        }

        next()
      })
    },
  }
}

function devHttpsCompanionPlugin(detectedLanIp: string, httpsPort = 5174): Plugin {
  return {
    name: 'dev-https-companion',
    configureServer(server) {
      let companionServer: https.Server | null = null

      server.httpServer?.once('listening', async () => {
        const address = server.httpServer?.address()
        const httpPort =
          address && typeof address === 'object' && 'port' in address ? address.port : 5173
        const domains = ['localhost', '127.0.0.1', ...(detectedLanIp ? [detectedLanIp] : [])]

        try {
          const cert = await getCertificate(
            path.resolve(process.cwd(), 'node_modules/.vite/basic-ssl'),
            'SafeTrack Local Dev',
            domains,
          )

          companionServer = https.createServer({ cert, key: cert }, (req, res) => {
            const proxyReq = http.request(
              {
                host: '127.0.0.1',
                port: httpPort,
                path: req.url,
                method: req.method,
                headers: {
                  ...req.headers,
                  'x-forwarded-proto': 'https',
                },
              },
              (proxyRes) => {
                res.writeHead(proxyRes.statusCode ?? 200, proxyRes.headers)
                proxyRes.pipe(res)
              },
            )
            proxyReq.on('error', () => {
              if (!res.headersSent) {
                res.statusCode = 502
              }
              res.end()
            })
            req.pipe(proxyReq)
          })

          companionServer.on('upgrade', (req, socket, head) => {
            const upstream = net.connect(httpPort, '127.0.0.1', () => {
              const rawHeaders = Object.entries(req.headers)
                .flatMap(([k, v]) =>
                  Array.isArray(v) ? v.map((item) => `${k}: ${item}`) : v ? [`${k}: ${v}`] : [],
                )
                .join('\r\n')
              upstream.write(
                `${req.method ?? 'GET'} ${req.url ?? '/'} HTTP/1.1\r\n${rawHeaders}\r\n\r\n`,
              )
              if (head.length > 0) {
                upstream.write(head)
              }
              socket.pipe(upstream)
              upstream.pipe(socket)
            })
            upstream.on('error', () => socket.destroy())
            socket.on('error', () => upstream.destroy())
          })

          companionServer.on('error', (err) => {
            console.warn(`HTTPS companion port ${httpsPort} notice:`, err.message)
          })

          companionServer.listen(httpsPort, '0.0.0.0', () => {
            const hostLabel = detectedLanIp || 'localhost'
            console.info(
              `  ➜  Mobile GPS HTTPS: https://${hostLabel}:${httpsPort}/`,
            )
          })
        } catch (err) {
          console.warn('Could not start HTTPS companion server:', err)
        }
      })

      server.httpServer?.once('close', () => {
        companionServer?.close()
        companionServer = null
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ command }) => {
  const isHttps = process.env.VITE_HTTPS === 'true' || process.argv.includes('--https')
  const detectedLanIp = command === 'serve' ? detectLanIp() : ''
  const companionHttpsPort = command === 'serve' && !isHttps ? '5174' : ''

  return {
    define: {
      __SAFE_DEV_LAN_IP__: JSON.stringify(detectedLanIp),
      __SAFE_DEV_HTTPS_PORT__: JSON.stringify(companionHttpsPort),
    },
    plugins: [
      react(),
      tailwindcss(),
      devReportsPlugin(),
      devQrStatusPlugin(),
      ...(command === 'serve' && !isHttps ? [devHttpsCompanionPlugin(detectedLanIp, 5174)] : []),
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
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'firebase-auth',
                test: /node_modules[\\/](@firebase[\\/]auth|firebase[\\/]auth)/,
                priority: 25,
              },
              {
                name: 'firebase-firestore',
                test: /node_modules[\\/](@firebase[\\/]firestore|firebase[\\/]firestore)/,
                priority: 25,
              },
              {
                name: 'firebase-core',
                test: /node_modules[\\/](@firebase|firebase)/,
                priority: 20,
              },
              {
                name: 'leaflet',
                test: /node_modules[\\/]leaflet/,
                priority: 20,
              },
              {
                name: 'react-vendor',
                test: /node_modules[\\/](react|react-dom|react-router|react-router-dom)/,
                priority: 15,
              },
            ],
          },
        },
      },
    },
  }
})
