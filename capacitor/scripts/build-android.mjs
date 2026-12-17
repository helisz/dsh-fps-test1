// Build the signed release APK and publish it at capacitor/frostbite-android.apk.
// Run from the capacitor directory: npm run build:apk
// Debug smoke build (no release key required): npm run build:apk -- --debug
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const androidDir = join(root, 'android');
const isWindows = process.platform === 'win32';
const debug = process.argv.includes('--debug');

function fail(message) {
  console.error(`\n[build-apk] ${message}\n`);
  process.exit(1);
}

if (!existsSync(androidDir)) {
  fail('Missing android/ project. Run "npm install" and "npx cap add android" first.');
}

const keystoreProperties = join(androidDir, 'keystore.properties');
if (!debug && !existsSync(keystoreProperties)) {
  fail(
    'Release signing is not configured: android/keystore.properties is missing.\n' +
      'Restore the FROSTBITE release keystore or see capacitor/README.md for signing setup.\n' +
      'For an installable local smoke build without the release key, run:\n' +
      '  npm run build:apk -- --debug',
  );
}
if (!debug) {
  const properties = readFileSync(keystoreProperties, 'utf8');
  const storeFile = properties.match(/^\s*storeFile\s*=\s*(.+?)\s*$/m)?.[1];
  if (!storeFile || !existsSync(resolve(androidDir, storeFile))) {
    fail(
      'Release keystore file not found. Check storeFile in android/keystore.properties ' +
        'and restore the FROSTBITE release keystore before building.',
    );
  }
}

// Gradle needs a JDK and an Android SDK. Prefer the caller's environment, then
// common per-user SDK locations so a fresh checkout works without Android Studio.
const sdkCandidates = [
  process.env.ANDROID_HOME,
  process.env.ANDROID_SDK_ROOT,
  isWindows && process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Android', 'Sdk') : '',
  join(homedir(), 'Android', 'Sdk'),
  join(homedir(), 'Library', 'Android', 'sdk'),
].filter(Boolean);
const sdk = sdkCandidates.find((candidate) => existsSync(candidate));
if (!sdk) {
  fail(
    'Android SDK not found. Install Android SDK platform 36 and build-tools 36.0.0, ' +
      'then set ANDROID_HOME (or create android/local.properties).',
  );
}

const env = {
  ...process.env,
  ANDROID_HOME: process.env.ANDROID_HOME || sdk,
  ANDROID_SDK_ROOT: process.env.ANDROID_SDK_ROOT || sdk,
};

const task = debug ? 'assembleDebug' : 'assembleRelease';
const args = [task, '--console=plain', ...process.argv.slice(2).filter((arg) => arg !== '--debug')];
console.log(`[build-apk] Running Gradle ${task}...`);
if (isWindows) {
  // Windows cannot CreateProcess a .cmd/.bat directly from Node 22 without a
  // shell. Resolve the wrapper by name in its own directory so repository paths
  // containing spaces stay safe.
  execFileSync('gradlew.bat', args, {
    cwd: androidDir,
    env,
    stdio: 'inherit',
    shell: true,
  });
} else {
  // Invoke through sh so the wrapper also works when the executable bit was
  // lost by a Windows checkout.
  execFileSync('sh', [join(androidDir, 'gradlew'), ...args], {
    cwd: androidDir,
    env,
    stdio: 'inherit',
  });
}

const outputDir = join(androidDir, 'app', 'build', 'outputs', 'apk', debug ? 'debug' : 'release');
const candidates = debug
  ? ['app-debug.apk']
  : ['app-release.apk', 'app-release-unsigned.apk', 'app-release-signed.apk'];
const outputName = candidates.find((name) => existsSync(join(outputDir, name)));
if (!outputName) {
  fail(`Gradle finished but no APK was found in ${outputDir}.`);
}
if (!debug && outputName === 'app-release-unsigned.apk') {
  fail('Gradle produced an unsigned release APK. Check android/keystore.properties and app/build.gradle.');
}

const sourceApk = join(outputDir, outputName);
const artifactName = debug ? 'frostbite-android-debug.apk' : 'frostbite-android.apk';
const destinationApk = join(root, artifactName);
copyFileSync(sourceApk, destinationApk);

const bytes = readFileSync(destinationApk);
const sha256 = createHash('sha256').update(bytes).digest('hex');
const sizeMiB = (statSync(destinationApk).size / (1024 * 1024)).toFixed(2);
mkdirSync(root, { recursive: true });
writeFileSync(join(root, `${artifactName}.sha256`), `${sha256}  ${artifactName}\n`, 'utf8');

console.log(`\n[build-apk] ${destinationApk}`);
console.log(`[build-apk] ${sizeMiB} MiB, SHA-256 ${sha256}`);
if (debug) {
  console.log('[build-apk] Debug build is for local smoke testing only; it is not the public release artifact.');
}
