#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

const repoRoot = resolve(import.meta.dirname, '..', '..')
const distAndroid = resolve(repoRoot, 'fl-keystone-ui', 'dist-android')
const targetAssets = resolve(repoRoot, 'fl-android-app', 'app', 'src', 'main', 'assets', 'frost-ui')

if (!existsSync(distAndroid)) {
  console.error(`dist-android not found at ${distAndroid}. Run "pnpm --prefix=fl-keystone-ui build:android" first.`)
  process.exit(1)
}

rmSync(targetAssets, { recursive: true, force: true })
mkdirSync(targetAssets, { recursive: true })
cpSync(distAndroid, targetAssets, {
  recursive: true,
  // Android intentionally disables looping bg1.mp4 video for smooth battery/GPU performance.
  filter: (src) => !/[\\/]bg1-[^\\/]+\.mp4$/i.test(src),
})
console.log(`Synced Android UI bundle -> ${targetAssets}`)
