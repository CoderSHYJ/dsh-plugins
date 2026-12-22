#!/usr/bin/env node
/**
 * 离线迁移 xbox-sandbox 共享配置 → v2 独立快照。
 *
 * 用法：
 *   node scripts/migrate-v2.mjs dry-run --root /path/to/xbox [--report /safe/report.json]
 *   node scripts/migrate-v2.mjs apply   --root /path/to/xbox --confirm-stopped [--report ...]
 *
 * 默认没有位置参数时只做 dry-run。apply 必须先停止全部使用旧配置的 DSH 实例、
 * 旧版 AI 工具和 CUA 操作；本脚本不会检查进程或调用网关。
 * 输出/报告只含计数、布尔、来源哈希和路径，不含任何凭据或名称。
 */
import os from 'node:os'
import path from 'node:path'
import { migrateV2, writeSafeReport } from '../migrate-v2.js'

function parseArgs(argv) {
  const out = { mode: 'dry-run', confirmStopped: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === 'dry-run' && i === 0) out.mode = 'dry-run'
    else if (a === 'apply' && i === 0) out.mode = 'apply'
    else if (a === '--apply') out.mode = 'apply'
    else if (a === '--confirm-stopped') out.confirmStopped = true
    else if (a === '--root' || a === '--v2-root' || a === '--backup-root' || a === '--report') {
      const value = argv[++i]
      if (typeof value !== 'string' || value.length === 0) throw Object.assign(new Error('missing option value'), { code: 'BAD_ARGUMENT' })
      out[a.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value
    } else {
      throw Object.assign(new Error('unknown argument'), { code: 'BAD_ARGUMENT' })
    }
  }
  if (!['dry-run', 'apply'].includes(out.mode)) throw Object.assign(new Error('unknown mode'), { code: 'BAD_ARGUMENT' })
  return out
}

function safeFailure(e) {
  const out = { ok: false, code: e?.code || 'MIGRATION_FAILED' }
  if (e?.backupDir) out.backupDir = e.backupDir
  return out
}

async function main() {
  let args
  try { args = parseArgs(process.argv.slice(2)) } catch (e) {
    process.stdout.write(JSON.stringify(safeFailure(e)) + '\n')
    process.exitCode = 1
    return
  }
  const root = path.resolve(args.root || path.join(os.homedir(), '.dsh', 'xbox'))
  if (args.mode === 'apply' && !args.confirmStopped) {
    process.stdout.write(JSON.stringify({ ok: false, code: 'CONFIRM_STOPPED_REQUIRED' }) + '\n')
    process.exitCode = 1
    return
  }
  try {
    const result = await migrateV2({
      legacyDir: root, v2Root: args.v2Root, backupRoot: args.backupRoot,
      apply: args.mode === 'apply',
    })
    if (args.report) await writeSafeReport(args.report, result.report)
    process.stdout.write(JSON.stringify(result.report) + '\n')
    process.exitCode = result.ok ? 0 : 1
  } catch (e) {
    process.stdout.write(JSON.stringify(safeFailure(e)) + '\n')
    process.exitCode = 1
  }
}

await main()
