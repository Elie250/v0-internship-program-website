/**
 * Ensure Node trusts the OS certificate store (needed on Windows networks
 * that intercept TLS). Propagates via NODE_OPTIONS so Next/Turbopack workers inherit it.
 */
import { spawn } from 'node:child_process'

const FLAG = '--use-system-ca'
const existing = process.env.NODE_OPTIONS || ''
if (!/(^|\s)--use-system-ca(\s|$)/.test(existing)) {
  process.env.NODE_OPTIONS = [existing, FLAG].filter(Boolean).join(' ').trim()
}

const args = process.argv.slice(2)
if (!args.length) {
  console.error('Usage: node scripts/with-system-ca.mjs <command> [...args]')
  process.exit(1)
}

const child = spawn(process.execPath, args, {
  stdio: 'inherit',
  env: process.env,
  windowsHide: true,
})

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
    return
  }
  process.exit(code ?? 0)
})
