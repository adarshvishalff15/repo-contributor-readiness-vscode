import { AuditContext, TextFileRecord } from '../types';

export interface MarkdownSection {
  level: number;
  title: string;
  normalizedTitle: string;
  lineNumber: number;
  bodyText: string;
  isEmptyOrPlaceholder: boolean;
}

export interface TodoMatch {
  filePath: string;
  lineNumber: number;
  snippet: string;
}

const PLACEHOLDER_BODY_RE =
  /^(?:tbd|todo|fixme|coming soon|work in progress|wip|under construction|n\/a|\.\.\.|\[(?:insert|add|todo|describe)[^\]]*\]|<[^>]+>)\.?$/i;

const PLACEHOLDER_TOKEN_RE =
  /(?:\b(?:TODO|FIXME|TBD|XXX)\b(?:\s*:|\s*$)|\[(?:INSERT|ADD|TODO|YOUR)[^\]]*\]|<(?:YOUR|INSERT|TODO|PROJECT|MAINTAINER|CONTACT|EMAIL|OWNER|YEAR|COPYRIGHT|SECURITY|SUPPORT)[^>]*>|your[-_]?email@example\.com)/i;

export function stripFencedCodeLines(content: string): Array<{ line: string; lineNumber: number; inFence: boolean }> {
  const lines = content.split(/\r?\n/);
  const result: Array<{ line: string; lineNumber: number; inFence: boolean }> = [];
  let activeFence: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i] ?? '';
    const trimmed = raw.trimStart();
    const fenceMatch = /^(```+|~~~+)/.exec(trimmed);
    if (fenceMatch) {
      const marker = fenceMatch[1]![0]!;
      if (!activeFence) {
        activeFence = marker;
      } else if (activeFence === marker) {
        activeFence = null;
      }
      result.push({ line: raw, lineNumber: i + 1, inFence: true });
      continue;
    }
    result.push({ line: raw, lineNumber: i + 1, inFence: activeFence !== null });
  }

  return result;
}

export function parseMarkdownSections(content: string): MarkdownSection[] {
  const annotated = stripFencedCodeLines(content);
  const rawSections: Array<{
    level: number;
    title: string;
    lineNumber: number;
    lines: string[];
  }> = [];

  for (const entry of annotated) {
    if (entry.inFence) {
      if (rawSections.length > 0) {
        rawSections[rawSections.length - 1]!.lines.push(entry.line);
      }
      continue;
    }
    const headingMatch = /^(#{1,6})\s+(.+?)\s*#*$/.exec(entry.line.trim());
    if (headingMatch) {
      rawSections.push({
        level: headingMatch[1]!.length,
        title: headingMatch[2]!.trim(),
        lineNumber: entry.lineNumber,
        lines: [],
      });
    } else if (rawSections.length > 0) {
      rawSections[rawSections.length - 1]!.lines.push(entry.line);
    }
  }

  return rawSections.map((sec, idx) => {
    const meaningfulLines = sec.lines
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !/^<!--.*-->$/.test(l));
    const bodyText = meaningfulLines.join('\n').trim();

    // Check if this heading is immediately followed by a child heading (e.g., ## Usage -> ### CLI)
    const nextSec = rawSections[idx + 1];
    const hasChildSectionImmediately = nextSec !== undefined && nextSec.level > sec.level;

    const isPlaceholderOnly =
      meaningfulLines.length > 0 && meaningfulLines.every((l) => PLACEHOLDER_BODY_RE.test(l));
    const isEmpty = bodyText.length === 0 && !hasChildSectionImmediately;

    return {
      level: sec.level,
      title: sec.title,
      normalizedTitle: sec.title.toLowerCase(),
      lineNumber: sec.lineNumber,
      bodyText,
      isEmptyOrPlaceholder: isEmpty || isPlaceholderOnly,
    };
  });
}

export function extractReadmeIntroProse(content: string): string {
  const annotated = stripFencedCodeLines(content);
  const proseLines: string[] = [];
  let seenFirstHeading = false;

  for (const entry of annotated) {
    if (entry.inFence) {
      continue;
    }
    const trimmed = entry.line.trim();
    if (!trimmed) {
      continue;
    }
    const headingMatch = /^(#{1,6})\s+/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1]!.length;
      if (!seenFirstHeading && level === 1) {
        seenFirstHeading = true;
        continue;
      }
      // Stop at the first level-2+ section if we already collected intro prose
      if (proseLines.length > 0) {
        break;
      }
      seenFirstHeading = true;
      continue;
    }
    // Skip badge lines (`[![...](...)](...)` or `![...](...)`)
    if (/^(?:\[!\[|!\[|<img\b|<a\b|<p\b[^>]*align)/i.test(trimmed)) {
      continue;
    }
    if (/^<!--.*-->$/.test(trimmed)) {
      continue;
    }
    proseLines.push(trimmed);
  }

  return proseLines.join(' ').trim();
}

export function findTodoPlaceholders(filePath: string, content: string): TodoMatch[] {
  const matches: TodoMatch[] = [];
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }
    if (PLACEHOLDER_TOKEN_RE.test(trimmed)) {
      matches.push({
        filePath,
        lineNumber: i + 1,
        snippet: trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed,
      });
    }
  }

  return matches;
}

export function findMatchingFiles(
  ctx: AuditContext,
  candidates: readonly string[]
): TextFileRecord[] {
  const found: TextFileRecord[] = [];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    const rec = ctx.findFileExactOrCaseInsensitive(candidate);
    if (rec && !seen.has(rec.relativePath.toLowerCase())) {
      seen.add(rec.relativePath.toLowerCase());
      found.push(rec);
    }
  }
  return found;
}

export function getReadmeRecord(ctx: AuditContext): TextFileRecord | undefined {
  const preferred = [
    'README.md',
    'README.markdown',
    'README.rst',
    'README.txt',
    'README',
    'docs/README.md',
  ];
  for (const candidate of preferred) {
    const rec = ctx.findFileExactOrCaseInsensitive(candidate);
    if (rec) {
      return rec;
    }
  }
  return undefined;
}

export function parseGitignorePatterns(content: string): string[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
}

export function isDirectoryIgnored(
  relativePath: string,
  directoryName: string,
  patterns: readonly string[]
): boolean {
  const normRel = relativePath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const lowerRel = normRel.toLowerCase();
  const lowerName = directoryName.toLowerCase();

  let ignored = false;
  for (const rawPattern of patterns) {
    const isNegated = rawPattern.startsWith('!');
    let pat = (isNegated ? rawPattern.slice(1) : rawPattern).trim();
    if (!pat) {
      continue;
    }
    const anchored = pat.startsWith('/');
    pat = pat.replace(/^\/+|\/+$/g, '').toLowerCase();
    if (!pat) {
      continue;
    }

    const regexSource = pat
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*\*/g, '.*')
      .replace(/\*/g, '[^/]*')
      .replace(/\?/g, '[^/]');

    let matched: boolean;
    if (anchored || pat.includes('/')) {
      const anchoredRe = new RegExp(`^${regexSource}(?:/.*)?$`);
      matched = anchoredRe.test(lowerRel);
    } else {
      const segmentRe = new RegExp(`^${regexSource}$`);
      matched = segmentRe.test(lowerName) || lowerRel.split('/').some((seg) => segmentRe.test(seg));
    }

    if (matched) {
      ignored = !isNegated;
    }
  }

  return ignored;
}

export function hasSubstantiveText(content: string, minChars = 25): boolean {
  const cleaned = content
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length >= minChars;
}
