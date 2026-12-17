#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const amethystRoot = resolve(process.argv[2] || '')
if (!amethystRoot || !existsSync(join(amethystRoot, 'app_pojavlauncher'))) {
  console.error('Usage: node apply-amethyst-overlay.mjs <path-to-amethyst-android-checkout>')
  process.exit(1)
}

const repoRoot = resolve(import.meta.dirname, '..', '..')
const androidAppRoot = resolve(repoRoot, 'fl-android-app')
const distAndroid = resolve(repoRoot, 'fl-keystone-ui', 'dist-android')

if (!existsSync(distAndroid)) {
  console.error(`Missing ${distAndroid}. Run "pnpm --prefix=fl-keystone-ui build:android" first.`)
  process.exit(1)
}

// 1. Copy Frost UI bundle into Amethyst assets/frost-ui
const assetsTarget = join(amethystRoot, 'app_pojavlauncher', 'src', 'main', 'assets', 'frost-ui')
rmSync(assetsTarget, { recursive: true, force: true })
mkdirSync(assetsTarget, { recursive: true })
cpSync(distAndroid, assetsTarget, {
  recursive: true,
  filter: (src) => !/[\\/]bg1-[^\\/]+\.mp4$/i.test(src),
})

// 2. Copy Frost Launcher Java bridge + WebView Activity
const javaTargetDir = join(amethystRoot, 'app_pojavlauncher', 'src', 'main', 'java', 'com', 'floorfrost', 'launcher')
mkdirSync(javaTargetDir, { recursive: true })
cpSync(
  join(androidAppRoot, 'app', 'src', 'main', 'java', 'com', 'floorfrost', 'launcher'),
  javaTargetDir,
  { recursive: true },
)

// 3. Copy Frost Launcher icon if available (removing conflicting .webp / adaptive XML icons from Amethyst)
const frostIcon = join(androidAppRoot, 'app', 'src', 'main', 'res', 'mipmap-xxxhdpi', 'ic_launcher.png')
if (existsSync(frostIcon)) {
  const anyDpiDir = join(amethystRoot, 'app_pojavlauncher', 'src', 'main', 'res', 'mipmap-anydpi-v26')
  for (const xmlName of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
    const xmlPath = join(anyDpiDir, xmlName)
    if (existsSync(xmlPath)) rmSync(xmlPath, { force: true })
  }
  for (const density of ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi']) {
    const dir = join(amethystRoot, 'app_pojavlauncher', 'src', 'main', 'res', density)
    if (existsSync(dir)) {
      for (const conflict of [
        'ic_launcher.webp',
        'ic_launcher_round.webp',
        'ic_launcher_background.webp',
        'ic_launcher_foreground.webp',
      ]) {
        const conflictPath = join(dir, conflict)
        if (existsSync(conflictPath)) rmSync(conflictPath, { force: true })
      }
      cpSync(frostIcon, join(dir, 'ic_launcher.png'), { force: true })
      cpSync(frostIcon, join(dir, 'ic_launcher_round.png'), { force: true })
    }
  }
}

// 4. Patch app_pojavlauncher/build.gradle to add WebViewAssetLoader/CustomTabs + Frost branding
const buildGradlePath = join(amethystRoot, 'app_pojavlauncher', 'build.gradle')
let buildGradle = readFileSync(buildGradlePath, 'utf8')
if (!buildGradle.includes('androidx.webkit:webkit')) {
  buildGradle = buildGradle.replace(
    'dependencies {',
    `dependencies {\n    implementation 'androidx.appcompat:appcompat:1.7.0'\n    implementation 'androidx.webkit:webkit:1.12.1'\n    implementation 'androidx.browser:browser:1.8.0'`,
  )
}
buildGradle = buildGradle
  .replace(/org\.angelauramc\.amethyst/g, 'com.floorfrost.launcher')
  .replace(/resValue "string", "app_name", "Amethyst \(Debug\)"/g, 'resValue "string", "app_name", "Frost Launcher (Debug)"')
  .replace(/resValue "string", "app_short_name", "Amethyst \(Debug\)"/g, 'resValue "string", "app_short_name", "Frost Launcher"')
  .replace(/resValue "string", "app_name", "Amethyst"/g, 'resValue "string", "app_name", "Frost Launcher"')
  .replace(/resValue "string", "app_short_name", "Amethyst"/g, 'resValue "string", "app_short_name", "Frost Launcher"')
writeFileSync(buildGradlePath, buildGradle, 'utf8')

// 5. Register FrostLauncherActivity in Amethyst AndroidManifest.xml
const manifestPath = join(amethystRoot, 'app_pojavlauncher', 'src', 'main', 'AndroidManifest.xml')
let manifest = readFileSync(manifestPath, 'utf8')
if (!manifest.includes('com.floorfrost.launcher.FrostLauncherActivity')) {
  const activityDecl = `        <activity
            android:name="com.floorfrost.launcher.FrostLauncherActivity"
            android:configChanges="orientation|screenSize|screenLayout|smallestScreenSize|keyboardHidden|keyboard"
            android:exported="false"
            android:hardwareAccelerated="true"
            android:label="@string/app_short_name"
            android:launchMode="singleTop"
            android:theme="@style/Theme.AppCompat.DayNight.NoActionBar"
            android:windowSoftInputMode="adjustResize" />`
  manifest = manifest.replace('<activity\n            android:name=".LauncherActivity"', `${activityDecl}\n        <activity\n            android:name=".LauncherActivity"`)
  writeFileSync(manifestPath, manifest, 'utf8')
}

// 6. Redirect TestStorageActivity -> FrostLauncherActivity after storage & runtime initialization
const testStoragePath = join(amethystRoot, 'app_pojavlauncher', 'src', 'main', 'java', 'net', 'kdt', 'pojavlaunch', 'TestStorageActivity.java')
let testStorage = readFileSync(testStoragePath, 'utf8')
testStorage = testStorage.replace(
  'Intent intent =  new Intent(this, LauncherActivity.class);',
  'Intent intent = new Intent(this, com.floorfrost.launcher.FrostLauncherActivity.class);',
).replace(
  'Intent intent = new Intent(this, LauncherActivity.class);',
  'Intent intent = new Intent(this, com.floorfrost.launcher.FrostLauncherActivity.class);',
)
writeFileSync(testStoragePath, testStorage, 'utf8')

console.log(`Applied Frost Launcher Android overlay onto ${amethystRoot}`)
