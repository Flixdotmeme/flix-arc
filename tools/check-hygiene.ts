/**
 * Repository hygiene check.
 *
 * Guards the public repository against material that must not ship:
 * credentials, operator paths, internal environment hostnames, and the internal
 * generation labels that are deliberately not part of the public protocol story.
 *
 * The forbidden strings are assembled from fragments at runtime so this file does
 * not itself contain the strings it forbids.
 *
 *   npm run check:hygiene
 */
import { lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join as joinPath, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const skipDirs = new Set(['node_modules', 'dist', '.git', 'out', 'cache']);
const textExtensions = new Set([
  '.md',
  '.ts',
  '.json',
  '.sol',
  '.yml',
  '.yaml',
  '.svg',
  '.txt',
  '.example',
  '.gitignore',
]);

const fuse = (...parts: string[]): string => parts.join('');

const versionMarker = fuse('v', '2', '\\.', '[12]');
const generationCodes = [fuse('d', '1', '3'), fuse('d', '1', '4'), fuse('d', '1', '5'), fuse('d', '1', '6')];
const internalWording = [
  fuse('leg', 'acy protocol'),
  fuse('leg', 'acy factory'),
  fuse('dual', ' generation'),
  fuse('protocol', ' migration'),
  fuse('previous', ' generation'),
].join('|');

const forbidden: ReadonlyArray<readonly [string, RegExp]> = [
  ['internal generation marker', new RegExp(versionMarker, 'i')],
  ['internal generation code', new RegExp(fuse('\\b(', generationCodes.join('|'), ')\\b'), 'i')],
  ['internal protocol wording', new RegExp(fuse('\\b(', internalWording, ')\\b'), 'i')],
  ['internal environment host', new RegExp(fuse('\\b(?:dev|staging)\\.flix', '\\.meme\\b'), 'i')],
  ['private key block', new RegExp(fuse('BEGIN (?:RSA |EC |OPENSSH )?', 'PRIVATE KEY'))],
  ['environment assignment of a secret', new RegExp(fuse('\\b(PRIVATE_KEY|MNEMONIC|SEED_PHRASE|API_SECRET', '|SECRET_KEY)\\s*[:=]'))],
  ['provider token', new RegExp(fuse('\\b(?:sk_live_[A-Za-z0-9]{8,}|AKIA[0-9A-Z]{16}', '|ghp_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\\b'))],
  ['operator home path', new RegExp(fuse('(?:\\/', 'root\\/|\\/', 'Users\\/', '|C:\\\\', 'Users)'), 'i')],
  ['private infra host', new RegExp(fuse('\\b[a-z0-9-]+\\.up', '\\.railway', '\\.app\\b'), 'i')],
];

const problems: string[] = [];
let scanned = 0;

function walk(dir: string): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = joinPath(dir, entry.name);
    const rel = relative(root, full).split('\\').join('/');
    if (entry.isSymbolicLink()) {
      problems.push(`${rel}: symbolic links are not published`);
      continue;
    }
    if (entry.isDirectory()) {
      if (skipDirs.has(entry.name)) continue;
      walk(full);
      continue;
    }
    const stats = statSync(full);
    if (stats.size > 1_500_000) {
      problems.push(`${rel}: file is ${(stats.size / 1024).toFixed(0)} KB, over the 1.5 MB budget`);
    }
    if (entry.name === '.env' || (entry.name.startsWith('.env.') && entry.name !== '.env.example')) {
      problems.push(`${rel}: environment file must not be published`);
    }
    const ext = extname(entry.name);
    if (!textExtensions.has(ext)) continue;

    const content = readFileSync(full, 'utf8');
    scanned += 1;
    for (const [label, pattern] of forbidden) {
      const match = pattern.exec(content);
      if (!match) continue;
      const lineNumber = content.slice(0, match.index).split('\n').length;
      const line = content.split('\n')[lineNumber - 1]?.trim() ?? '';
      problems.push(`${rel}:${lineNumber}: ${label} -> ${line.slice(0, 120)}`);
    }
  }
}

if (!lstatSync(root).isDirectory()) {
  console.error('Repository root is not a directory');
  process.exit(2);
}

walk(root);

if (problems.length > 0) {
  console.error(`Repository hygiene: ${problems.length} problem(s)`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}

console.log(
  `Repository hygiene: ${scanned} text files scanned, no credentials, operator paths or internal markers`,
);
