#!/usr/bin/env node
'use strict';

/**
 * Rádió69 release pipeline:
 * 1) bump app.json version/runtimeVersion
 * 2) run EAS Production Android build and wait for completion
 * 3) fetch the generated APK from EAS
 * 4) create/update a GitHub Release and upload the stable asset name
 *
 * Required local secret: GH_TOKEN in .env.local or process environment.
 * The token is never printed and .env.local is excluded by .gitignore/.easignore.
 */

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const projectRoot = path.resolve(__dirname, '..');
const appJsonPath = path.join(projectRoot, 'app.json');
const easIgnorePath = path.join(projectRoot, '.easignore');
const envLocalPath = path.join(projectRoot, '.env.local');
const githubOwner = 'Kingdavidglad';
const githubRepo = 'radio69-zsivanyok-podcast';
const releaseAssetName = 'radio69-android.apk';
const bumpType = (process.argv[2] || 'patch').toLowerCase();
const publishCurrentOnly = bumpType === 'publish';
const rebuildCurrentVersion = bumpType === 'rebuild';
const dryRun = process.argv.includes('--dry-run');

function fail(message) {
  console.error(`\nHIBA: ${message}\n`);
  process.exit(1);
}

function loadEnvLocal() {
  if (!fs.existsSync(envLocalPath)) return;
  const content = fs.readFileSync(envLocalPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    const key = match[1];
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function nextSemver(current, type) {
  const match = typeof current === 'string' ? current.match(/^(\d+)\.(\d+)\.(\d+)$/) : null;
  if (!match) throw new Error(`Az expo.version jelenlegi értéke (${String(current)}) nem egyszerű major.minor.patch verzió.`);
  let major = Number(match[1]);
  let minor = Number(match[2]);
  let patch = Number(match[3]);
  if (type === 'major') { major += 1; minor = 0; patch = 0; }
  else if (type === 'minor') { minor += 1; patch = 0; }
  else patch += 1;
  return `${major}.${minor}.${patch}`;
}

function runEas(args, label) {
  return new Promise((resolve, reject) => {
    const isWindows = process.platform === 'win32';
    const command = isWindows ? 'cmd.exe' : 'npx';
    const commandArgs = isWindows
      ? ['/d', '/s', '/c', `npx.cmd eas-cli ${args.join(' ')}`]
      : ['--yes', 'eas-cli', ...args];
    console.log(`\n${label}`);
    const child = spawn(command, commandArgs, {
      cwd: projectRoot,
      env: process.env,
      windowsHide: true,
      stdio: ['inherit', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk.toString(); });
    child.stderr.on('data', chunk => {
      const value = chunk.toString();
      stderr += value;
      process.stderr.write(value);
    });
    child.on('error', error => reject(new Error(`${label}: ${error.message}`)));
    child.on('close', code => {
      if (code !== 0) {
        reject(new Error(`${label} hibakóddal állt le (${code}).\n${stderr.slice(-5000)}`));
      } else resolve({ stdout, stderr });
    });
  });
}

function parseJsonOutput(stdout, label) {
  const text = String(stdout || '').trim();
  const candidates = [text.indexOf('{'), text.indexOf('[')].filter(i => i >= 0).sort((a, b) => a - b);
  for (const start of candidates) {
    try { return JSON.parse(text.slice(start)); } catch (_) { /* try next JSON start */ }
  }
  throw new Error(`${label}: az EAS CLI nem adott vissza feldolgozható JSON-választ. A build az Expo felületén ellenőrizhető.`);
}

function findBuildId(value) {
  const found = [];
  const seen = new Set();
  function walk(node) {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (typeof node.id === 'string' && (node.platform || node.status || node.artifacts || node.build)) found.push(node.id);
    if (Array.isArray(node)) node.forEach(walk);
    else Object.values(node).forEach(walk);
  }
  walk(value);
  return found[0] || null;
}

function findApplicationArchiveUrl(value) {
  const seen = new Set();
  function walk(node) {
    if (!node || typeof node !== 'object' || seen.has(node)) return null;
    seen.add(node);
    if (typeof node.applicationArchiveUrl === 'string' && /^https:\/\//i.test(node.applicationArchiveUrl)) {
      return node.applicationArchiveUrl;
    }
    if (Array.isArray(node)) {
      for (const item of node) { const match = walk(item); if (match) return match; }
    } else {
      for (const item of Object.values(node)) { const match = walk(item); if (match) return match; }
    }
    return null;
  }
  return walk(value);
}

async function readResponse(response) {
  const text = await response.text();
  let parsed;
  try { parsed = text ? JSON.parse(text) : {}; } catch { parsed = { message: text }; }
  if (!response.ok) {
    const detail = parsed?.message || parsed?.error || text || response.statusText;
    throw new Error(`GitHub API hiba (${response.status}): ${detail}`);
  }
  return parsed;
}

async function githubRequest(url, token, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.headers || {})
    }
  });
  return readResponse(response);
}

async function ensureRelease(token, version) {
  const tag = `v${version}`;
  const apiRoot = `https://api.github.com/repos/${githubOwner}/${githubRepo}`;
  let release;

  try {
    release = await githubRequest(`${apiRoot}/releases/tags/${encodeURIComponent(tag)}`, token);
    console.log(`Már létező GitHub Release használata: ${tag}`);
  } catch (error) {
    if (!String(error.message).includes('(404)')) throw error;
    release = await githubRequest(`${apiRoot}/releases`, token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tag_name: tag,
        target_commitish: 'main',
        name: `Rádió69 Android ${version}`,
        body: `A Rádió69 Android alkalmazás ${version} verziója.\n\nAutomatikusan közzétett Production APK.\nLetöltés: https://radio69zsivanyok.hu/`,
        draft: false,
        prerelease: false
      })
    });
    console.log(`GitHub Release létrehozva: ${tag}`);
  }

  const existingAsset = (release.assets || []).find(asset => asset.name === releaseAssetName);
  if (existingAsset) {
    await githubRequest(`${apiRoot}/releases/assets/${existingAsset.id}`, token, { method: 'DELETE' });
    console.log('A korábbi azonos nevű APK-kiadási fájl lecserélése.');
  }
  return { release, apiRoot };
}

async function downloadApk(url, destination) {
  console.log('\nAz elkészült APK letöltése az EAS felhőből...');
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok || !response.body) throw new Error(`Az EAS APK letöltése nem sikerült (${response.status}).`);
  await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(destination));
  const stat = await fsp.stat(destination);
  if (stat.size < 1_000_000) throw new Error(`A letöltött APK gyanúsan kicsi (${stat.size} bájt), ezért nem töltöm fel GitHubra.`);
  const handle = await fsp.open(destination, 'r');
  try {
    const magic = Buffer.alloc(4);
    await handle.read(magic, 0, 4, 0);
    if (magic.toString('hex') !== '504b0304') throw new Error('A letöltött fájl nem APK/ZIP formátumúnak tűnik; a feltöltést megszakítottam.');
  } finally { await handle.close(); }
  console.log(`APK letöltve: ${(stat.size / 1024 / 1024).toFixed(1)} MiB`);
}

async function uploadApkToGithub(token, release, apiRoot, apkPath) {
  console.log('\nAz APK feltöltése a GitHub Releases felhőtárhelyére...');
  const file = await fsp.readFile(apkPath);
  const uploadUrl = `https://uploads.github.com/repos/${githubOwner}/${githubRepo}/releases/${release.id}/assets?name=${encodeURIComponent(releaseAssetName)}`;
  const result = await githubRequest(uploadUrl, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/vnd.android.package-archive' },
    body: file
  });
  const downloadUrl = `https://github.com/${githubOwner}/${githubRepo}/releases/latest/download/${releaseAssetName}`;
  console.log(`GitHub asset feltöltve: ${result.browser_download_url || downloadUrl}`);
  console.log(`\nA weboldal állandó letöltési címe: ${downloadUrl}`);
}

function prepareNativeGradleVersion(version) {
  const candidates = [
    path.join(projectRoot, 'android', 'app', 'build.gradle'),
    path.join(projectRoot, 'android', 'app', 'build.gradle.kts')
  ];
  const gradlePath = candidates.find(candidate => fs.existsSync(candidate));
  if (!gradlePath) {
    throw new Error('Nem találom az android/app/build.gradle vagy android/app/build.gradle.kts fájlt. A bare workflow Android-verzióját nem tudom biztonságosan frissíteni.');
  }

  const original = fs.readFileSync(gradlePath, 'utf8');
  // Supports both Groovy: versionName "1.0.2" and Kotlin DSL: versionName = "1.0.2".
  const pattern = /^([\t ]*versionName\s*(?:=\s*)?)(["'])([^"'\r\n]+)(\2)([\t ]*(?:\/\/.*)?)[\t ]*$/gm;
  const matches = [...original.matchAll(pattern)];
  if (matches.length === 0) {
    throw new Error(`A ${path.relative(projectRoot, gradlePath)} fájlban nem találok egyszerű, szöveges versionName beállítást. Nem indítottam buildet. Küldd el ennek a fájlnak a defaultConfig részét, és ahhoz igazítom a javítást.`);
  }

  const oldVersions = [...new Set(matches.map(match => match[3]))];
  const updated = original.replace(pattern, (_whole, prefix, quote, _oldVersion, closingQuote, suffix) => `${prefix}${quote}${version}${closingQuote}${suffix}`);
  return { path: gradlePath, original, updated, count: matches.length, oldVersions };
}

async function main() {
  if (!publishCurrentOnly && !rebuildCurrentVersion && !['patch', 'minor', 'major'].includes(bumpType)) {
    fail('Ismeretlen művelet. Használat: npm run release:patch | release:minor | release:major, vagy node .\\scripts\\radio69-release.js rebuild | publish');
  }
  if (!fs.existsSync(appJsonPath)) fail('Nem találom az app.json fájlt. A projekt főmappájából futtasd.');
  if (!fs.existsSync(easIgnorePath)) fail('Hiányzik a .easignore a projekt főmappájából.');

  const ignoreLines = fs.readFileSync(easIgnorePath, 'utf8').split(/\r?\n/).map(x => x.trim()).filter(x => x && !x.startsWith('#'));
  if (ignoreLines.some(line => /^(?:\/)?android(?:\/)?$/.test(line))) {
    fail('A .easignore kizárja az android mappát. Töröld belőle az android vagy /android sort.');
  }

  loadEnvLocal();
  const githubToken = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (!githubToken && !dryRun) {
    fail('Hiányzik a GitHub feltöltési token. Hozd létre a projekt .env.local fájlját a .env.local.example alapján, és add meg benne a GH_TOKEN értékét. A tokenhez csak a radio69-zsivanyok-podcast repository Contents: Read and write jogosultsága szükséges.');
  }

  let appConfig;
  try { appConfig = JSON.parse(fs.readFileSync(appJsonPath, 'utf8')); }
  catch (error) { fail(`Az app.json nem érvényes JSON: ${error.message}`); }
  if (!appConfig.expo || typeof appConfig.expo !== 'object') fail('Az app.json fájlban nem található az expo konfiguráció.');

  const currentVersion = appConfig.expo.version;
  let nextVersion;
  try {
    nextVersion = (publishCurrentOnly || rebuildCurrentVersion) ? currentVersion : nextSemver(currentVersion, bumpType);
  } catch (error) { fail(error.message); }

  let gradlePlan = null;
  if (!publishCurrentOnly) {
    try { gradlePlan = prepareNativeGradleVersion(nextVersion); }
    catch (error) { fail(error.message); }
  }

  if (publishCurrentOnly) {
    console.log(`Meglévő verzió publikálása új build nélkül: ${currentVersion}`);
  } else if (rebuildCurrentVersion) {
    console.log(`Javító újrakiadás verzióugrás nélkül: ${currentVersion}`);
    console.log(`Android Gradle versionName: ${gradlePlan.oldVersions.join(', ')} → ${nextVersion}`);
    console.log(`Runtime-verzió: ${nextVersion}`);
    console.log('Android versionCode: az EAS távolról, automatikusan növeli.');
  } else {
    console.log(`Rádió69 verzió: ${currentVersion} → ${nextVersion}`);
    console.log(`Android Gradle versionName: ${gradlePlan.oldVersions.join(', ')} → ${nextVersion}`);
    console.log(`Runtime-verzió: ${nextVersion}`);
    console.log('Android versionCode: az EAS távolról, automatikusan növeli.');
  }
  console.log('Kiadás célja: GitHub Releases automatikus feltöltés.');
  if (dryRun) {
    console.log(`Android Gradle-fájl ellenőrizve: ${path.relative(projectRoot, gradlePlan?.path || projectRoot)}`);
    console.log('\nEllenőrzés kész. A --dry-run miatt nem módosítottam fájlt, nem indítottam buildet és nem töltöttem fel fájlt.');
    return;
  }

  if (!publishCurrentOnly) {
    // Bare workflow: Android versionName is stored in Gradle and must be synced separately.
    fs.writeFileSync(gradlePlan.path, gradlePlan.updated, 'utf8');
    appConfig.expo.version = nextVersion;
    // Bare workflow: runtimeVersion must be an explicit string.
    appConfig.expo.runtimeVersion = nextVersion;
    fs.writeFileSync(appJsonPath, `${JSON.stringify(appConfig, null, 2)}\n`, 'utf8');
  }

  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'radio69-release-'));
  const apkPath = path.join(tempDir, releaseAssetName);
  try {
    let buildId = null;
    let buildJson = null;

    if (publishCurrentOnly) {
      const listResult = await runEas(
        ['build:list', '--platform', 'android', '--status', 'finished', '--app-version', nextVersion, '--limit', '1', '--json'],
        'A jelenlegi verzió legutóbbi sikeres EAS buildjének keresése...'
      );
      buildJson = parseJsonOutput(listResult.stdout, 'EAS build:list');
      buildId = findBuildId(buildJson);
    } else {
      const buildResult = await runEas(
        ['build', '--platform', 'android', '--profile', 'production', '--wait', '--json'],
        'Android Production build indítása és megvárása az EAS felhőben...'
      );
      buildJson = parseJsonOutput(buildResult.stdout, 'EAS build');
      buildId = findBuildId(buildJson);

      if (!buildId) {
        const listResult = await runEas(
          ['build:list', '--platform', 'android', '--status', 'finished', '--app-version', nextVersion, '--limit', '1', '--json'],
          'A kész build azonosítójának visszakeresése...'
        );
        buildId = findBuildId(parseJsonOutput(listResult.stdout, 'EAS build:list'));
      }
    }
    if (!buildId) throw new Error('Az EAS build sikeresnek látszik, de a buildazonosítót nem sikerült kiolvasni. Az Expo Builds oldalon megtalálod a buildet; az APK-t még nem töltöttem fel.');

    const viewResult = await runEas(['build:view', buildId, '--json'], 'Az elkészült build APK-hivatkozásának lekérése...');
    const buildDetails = parseJsonOutput(viewResult.stdout, 'EAS build:view');
    const artifactUrl = findApplicationArchiveUrl(buildDetails) || findApplicationArchiveUrl(buildJson);
    if (!artifactUrl) throw new Error(`Nem találom az APK letöltési címét a kész EAS buildben (azonosító: ${buildId}). Az APK a build oldaláról letölthető, de a GitHub-feltöltés most nem történt meg.`);

    await downloadApk(artifactUrl, apkPath);
    const { release, apiRoot } = await ensureRelease(githubToken, nextVersion);
    await uploadApkToGithub(githubToken, release, apiRoot, apkPath);
    console.log(`\nKész! A Rádió69 ${nextVersion} APK felkerült a GitHub Releases oldalra.`);
    console.log(`Kiadás: ${release.html_url || `https://github.com/${githubOwner}/${githubRepo}/releases/tag/v${nextVersion}`}`);
  } catch (error) {
    console.error(`\nA kiadási folyamat nem fejeződött be teljesen: ${error.message}`);
    if (!publishCurrentOnly && !rebuildCurrentVersion) {
      console.error(`A verziószám már ${nextVersion}-re módosult. Ne futtasd újra a release:${bumpType} parancsot, mert újabb verziót növelne.`);
      console.error('A jelenlegi verzió legutóbbi sikeres buildjének feltöltését később így próbálhatod újra: node .\\scripts\\radio69-release.js publish');
    } else if (rebuildCurrentVersion) {
      console.error(`A javító build a ${nextVersion} verzióhoz készült, a verziószámot nem növeltük. Hiba esetén a javított buildet újra a következő paranccsal indíthatod: node .\\scripts\\radio69-release.js rebuild`);
    } else {
      console.error('Az aktuális verzió feltöltésének újrapróbálása is sikertelen volt; ellenőrizd a GitHub tokent és az EAS build állapotát.');
    }
    process.exitCode = 1;
  } finally {
    await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch(error => fail(error.message));
