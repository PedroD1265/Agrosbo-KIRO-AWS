/**
 * Cross-platform Lovable/demo build script.
 *
 * Performs the same pipeline as web's canonical build (tsc -b + vite build)
 * but in --mode lovable, then copies output to root dist/ for Lovable hosting.
 *
 * Uses Node.js filesystem/path APIs only — no Unix-specific shell constructs.
 */
import { execSync } from 'node:child_process';
import { cpSync, rmSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const webDir = resolve(root, 'web');
const source = resolve(webDir, 'dist', 'public');
const target = resolve(root, 'dist');

// TypeScript build (same as web's canonical "build" script: tsc -b)
execSync('npx tsc -b', { cwd: webDir, stdio: 'inherit' });

// Vite build with lovable mode (activates demo code inclusion)
execSync('npx vite build --mode lovable', { cwd: webDir, stdio: 'inherit' });

// Clean target and copy to root dist/
if (existsSync(target)) {
  rmSync(target, { recursive: true, force: true });
}
cpSync(source, target, { recursive: true });

console.log('[build:lovable] Done -> ./dist/');
