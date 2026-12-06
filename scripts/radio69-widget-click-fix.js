#!/usr/bin/env node
/**
 * Rádió69 Android widget tap-to-open fix for expo-widgets 58.x.
 * Run once from the Expo project root. It also registers itself as postinstall
 * so EAS remote builds re-apply the native patch after npm installs packages.
 */
const fs = require('node:fs');
const path = require('node:path');

const root = process.cwd();
const packageJsonPath = path.join(root, 'package.json');
const nativeFile = path.join(
  root,
  'node_modules',
  'expo-widgets',
  'android',
  'src',
  'main',
  'java',
  'expo',
  'modules',
  'widgets',
  'ExpoWidgetEmittableTree.kt'
);
const postinstallCommand = 'node ./scripts/radio69-widget-click-fix.js --native-only';
const nativeOnly = process.argv.includes('--native-only');

function registerPostinstall() {
  if (!fs.existsSync(packageJsonPath)) {
    throw new Error('Nem találom a package.json fájlt. A projekt gyökérmappájából futtasd a scriptet.');
  }
  const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  pkg.scripts = pkg.scripts || {};
  const current = pkg.scripts.postinstall;
  if (typeof current === 'string' && current.includes('radio69-widget-click-fix.js')) {
    console.log('✓ Az EAS postinstall beállítás már szerepel a package.json fájlban.');
    return;
  }
  // Preserve an existing postinstall command, if present.
  pkg.scripts.postinstall = current
    ? `${current} && ${postinstallCommand}`
    : postinstallCommand;
  fs.writeFileSync(packageJsonPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
  console.log('✓ Beállítottam a postinstall futtatást, hogy az EAS felhőbuild is megkapja a javítást.');
}

function patchNativeWidget() {
  if (!fs.existsSync(nativeFile)) {
    throw new Error(
      'Nem találom az expo-widgets Android forrásfájlját:\n' + nativeFile +
      '\nEllenőrizd, hogy az npm.cmd install már lefutott-e, és az expo-widgets 58.x verzió telepítve van-e.'
    );
  }
  let source = fs.readFileSync(nativeFile, 'utf8');
  const marker = 'root.modifier = GlanceModifier.clickable(actionStartActivity(launchIntent))';
  if (source.includes(marker)) {
    console.log('✓ A natív widgetkattintás-javítás már alkalmazva van.');
    return;
  }

  const importLine = 'import androidx.glance.appwidget.action.actionStartActivity';
  if (!source.includes(importLine)) {
    const anchor = 'import androidx.glance.action.clickable';
    if (!source.includes(anchor)) {
      throw new Error('A telepített expo-widgets Kotlin fájl eltér a várt verziótól; nem módosítottam.');
    }
    source = source.replace(anchor, `${anchor}\n${importLine}`);
  }

  const oldBlock = [
    '  return EmittableColumn().also { root ->',
    '    root.children += toPeekNodes(converterContext, source)',
    '  }'
  ].join('\n');
  const newBlock = [
    '  return EmittableColumn().also { root ->',
    '    // A teljes widgetre koppintva a Rádió69 főképernyője induljon el.',
    '    context.packageManager.getLaunchIntentForPackage(context.packageName)?.let { launchIntent ->',
    '      root.modifier = GlanceModifier.clickable(actionStartActivity(launchIntent))',
    '    }',
    '    root.children += toPeekNodes(converterContext, source)',
    '  }'
  ].join('\n');

  if (!source.includes(oldBlock)) {
    throw new Error(
      'A telepített expo-widgets forrásban nem találtam a várt gyökér-layout részt. A fájlt nem módosítottam. ' +
      'Kérlek, küldd el a package.json expo-widgets verzióját és a hibaüzenetet.'
    );
  }
  source = source.replace(oldBlock, newBlock);
  fs.writeFileSync(nativeFile, source, 'utf8');
  console.log('✓ A widget teljes felületére beállítottam a Rádió69 alkalmazás megnyitását.');
}

try {
  if (!nativeOnly) registerPostinstall();
  patchNativeWidget();
  console.log('Kész. A kattintási javítás natív Android-kódot érint, ezért új APK-build szükséges.');
} catch (error) {
  console.error('\nHIBA: ' + error.message);
  process.exitCode = 1;
}
