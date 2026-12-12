#!/usr/bin/env node
/**
 * Trim the bundled runtime so a portable copy stays reasonable on a USB stick.
 *
 * The runtime tree is produced by `npm install --omit=dev` from
 * `_build/runtime-<version>/package.json` and then copied to `../runtime`.
 * Almost a third of its bytes are artefacts only a developer needs:
 *
 *   - `*.map` / `*.d.ts`  source maps and type declarations for every package
 *   - foreign prebuilds   `node-pty` binaries for macOS, Linux and win32-arm64
 *   - wasm office kit     `@deepseek-ai/libreoffice-kit-wasm`, which the office
 *                         kit only loads when no native engine exists; on
 *                         win32-x64 the native package always wins
 *
 * Usage:
 *   node tools/prune-runtime.mjs [--dry-run] [--keep-wasm] [--keep-maps] [--keep-types]
 *
 * Safe to run repeatedly: it reports what it removes and never touches anything
 * the host loads at runtime.
 */
import { readdirSync, statSync, rmSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const RUNTIME = resolve(here, '..', 'runtime', 'node_modules')

const argv = process.argv.slice(2)
const dryRun = argv.includes('--dry-run')
const keepWasm = argv.includes('--keep-wasm')
const keepMaps = argv.includes('--keep-maps')
const keepTypes = argv.includes('--keep-types')

/** Count bytes and delete matching files, or just count them under --dry-run. */
function pruneFiles(root, matches) {
  let files = 0
  let bytes = 0
  const walk = (dir) => {
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full)
        continue
      }
      if (!entry.isFile() || !matches(entry.name)) continue
      let size = 0
      try {
        size = statSync(full).size
      } catch {
        continue
      }
      files += 1
      bytes += size
      if (!dryRun) {
        try {
          rmSync(full, { force: true })
        } catch {
          files -= 1
          bytes -= size
        }
      }
    }
  }
  walk(root)
  return { files, bytes }
}

function pruneDir(path, label) {
  const name = resolve(path)
  if (!existsSync(name)) return { label, files: 0, bytes: 0, skipped: true }
  let files = 0
  let bytes = 0
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile()) {
        files += 1
        try {
          bytes += statSync(full).size
        } catch {}
      }
    }
  }
  walk(name)
  if (!dryRun) rmSync(name, { recursive: true, force: true })
  return { label, files, bytes }
}

function totalSize(root) {
  let bytes = 0
  let files = 0
  const walk = (dir) => {
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile()) {
        files += 1
        try {
          bytes += statSync(full).size
        } catch {}
      }
    }
  }
  walk(root)
  return { bytes, files }
}

const mib = (n) => (n / 1048576).toFixed(1) + ' MiB'
const report = (label, result) => {
  const notes = result.skipped ? ' (already absent)' : ''
  console.log(`${label.padEnd(34)} ${String(result.files).padStart(7)} files  ${mib(result.bytes).padStart(11)}${notes}`)
}

if (!existsSync(RUNTIME)) {
  console.error(`runtime not found: ${RUNTIME}`)
  process.exit(1)
}

const before = totalSize(RUNTIME)
console.log(`runtime: ${RUNTIME}`)
console.log(`before:  ${mib(before.bytes)} in ${before.files} files${dryRun ? '  [dry run]' : ''}\n`)

if (!keepMaps) report('source maps (*.map)', pruneFiles(RUNTIME, (n) => n.endsWith('.map')))
if (!keepTypes) report('type declarations (*.d.ts)', pruneFiles(RUNTIME, (n) => n.endsWith('.d.ts')))

const ptyRoot = join(RUNTIME, 'node-pty', 'prebuilds')
if (existsSync(ptyRoot)) {
  for (const platform of readdirSync(ptyRoot)) {
    if (platform === 'win32-x64') continue
    report(`node-pty prebuild ${platform}`, pruneDir(join(ptyRoot, platform), platform))
  }
}

if (!keepWasm) {
  report('libreoffice wasm kit', pruneDir(join(RUNTIME, '@deepseek-ai', 'libreoffice-kit-wasm'), 'wasm'))
}

const after = totalSize(RUNTIME)
console.log(`\nafter:   ${mib(after.bytes)} in ${after.files} files`)
console.log(`saved:   ${mib(before.bytes - after.bytes)}`)
if (dryRun) console.log('dry run: nothing was deleted')
