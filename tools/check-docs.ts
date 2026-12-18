/**
 * Documentation link checker.
 *
 * Verifies that every relative link and image in a Markdown file points at a file
 * that exists, and that every `#anchor` resolves to a heading in the target.
 *
 *   npm run check:docs
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const skipDirs = new Set(['node_modules', 'dist', '.git', 'out', 'cache']);

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (skipDirs.has(entry.name)) continue;
      walk(join(dir, entry.name), out);
    } else if (entry.name.endsWith('.md')) {
      out.push(join(dir, entry.name));
    }
  }
  return out;
}

/** GitHub heading slug: lowercase, drop punctuation, spaces to dashes. */
export function slugifyHeading(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/`/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-');
}

function headings(file: string): Set<string> {
  const content = readFileSync(file, 'utf8');
  const slugs = new Set<string>();
  for (const line of content.split('\n')) {
    const match = /^(#{1,6})\s+(.*)$/.exec(line);
    if (match) slugs.add(slugifyHeading(match[2] ?? ''));
  }
  // Explicit HTML anchors.
  for (const match of content.matchAll(/<a\s+(?:name|id)="([^"]+)"/g)) {
    slugs.add(match[1] ?? '');
  }
  return slugs;
}

interface Link {
  readonly target: string;
  readonly line: number;
}

function linksIn(content: string): Link[] {
  const links: Link[] = [];
  const lines = content.split('\n');
  lines.forEach((line, index) => {
    for (const match of line.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
      links.push({ target: match[1] ?? '', line: index + 1 });
    }
    for (const match of line.matchAll(/<(?:img|a)[^>]*\s(?:src|href)="([^"]+)"/g)) {
      links.push({ target: match[1] ?? '', line: index + 1 });
    }
  });
  return links;
}

const failures: string[] = [];
const files = walk(root).sort();

for (const file of files) {
  const content = readFileSync(file, 'utf8');
  for (const link of linksIn(content)) {
    if (!link.target || link.target.startsWith('http://') || link.target.startsWith('https://')) continue;
    if (link.target.startsWith('mailto:') || link.target.startsWith('#')) {
      if (link.target.startsWith('#')) {
        const slug = decodeURIComponent(link.target.slice(1));
        if (!headings(file).has(slug)) {
          failures.push(`${relative(root, file)}:${link.line} anchor not found: ${link.target}`);
        }
      }
      continue;
    }
    const [rawPath, anchor] = link.target.split('#');
    const path = decodeURIComponent(rawPath ?? '');
    const targetPath = resolve(dirname(file), path);
    let exists = true;
    let isDirectory = false;
    try {
      isDirectory = statSync(targetPath).isDirectory();
    } catch {
      exists = false;
    }
    if (!exists) {
      failures.push(`${relative(root, file)}:${link.line} missing file: ${link.target}`);
      continue;
    }
    if (isDirectory) {
      if (!path.endsWith('/')) {
        failures.push(`${relative(root, file)}:${link.line} directory link should end with "/": ${link.target}`);
      }
      continue;
    }
    if (anchor) {
      const slug = decodeURIComponent(anchor);
      if (!headings(targetPath).has(slug)) {
        failures.push(`${relative(root, file)}:${link.line} anchor not found in ${path}: #${slug}`);
      }
    }
  }
}

if (failures.length > 0) {
  console.error(`Documentation links: ${failures.length} problem(s)`);
  for (const failure of failures) console.error(`  ${failure.split(sep).join('/')}`);
  process.exit(1);
}

console.log(`Documentation links: ${files.length} files checked, all relative links resolve`);
