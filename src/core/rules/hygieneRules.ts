import { COMMON_BUILD_OUTPUT_DIRECTORIES } from '../constants';
import { AuditContext, AuditRule, Finding } from '../types';
import {
  findMatchingFiles,
  findTodoPlaceholders,
  getReadmeRecord,
  isDirectoryIgnored,
  parseGitignorePatterns,
  parseMarkdownSections,
} from './helpers';
import { PR_TEMPLATE_CANDIDATES } from './githubRules';

const COMMUNITY_DOC_CANDIDATES = [
  'README.md',
  'CONTRIBUTING.md',
  '.github/CONTRIBUTING.md',
  'CODE_OF_CONDUCT.md',
  '.github/CODE_OF_CONDUCT.md',
  'SECURITY.md',
  '.github/SECURITY.md',
  'SUPPORT.md',
  '.github/SUPPORT.md',
  'ACCESSIBILITY.md',
  '.github/pull_request_template.md',
  'PULL_REQUEST_TEMPLATE.md',
] as const;

export const hygieneRules: AuditRule[] = [
  {
    id: 'HYG-001',
    title: 'Empty or placeholder README sections',
    category: 'repositoryHygiene',
    defaultSeverity: 'medium',
    maxPoints: 25,
    evaluate(ctx: AuditContext): Finding {
      const readme = getReadmeRecord(ctx);
      if (!readme) {
        return {
          ruleId: 'HYG-001',
          title: 'Empty or placeholder README sections',
          category: 'repositoryHygiene',
          severity: 'info',
          status: 'NOT APPLICABLE',
          evidence: ['README file is not present (tracked separately under DOC-001).'],
          location: 'README.md',
          explanation: 'Section-level README hygiene applies once a README file exists.',
          suggestedFix: 'Create README.md first using complete sections.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 25,
        };
      }

      const sections = parseMarkdownSections(readme.content);
      const emptySections = sections.filter((s) => s.isEmptyOrPlaceholder);

      if (emptySections.length > 0) {
        return {
          ruleId: 'HYG-001',
          title: 'Empty or placeholder README sections',
          category: 'repositoryHygiene',
          severity: 'medium',
          status: 'NEEDS REVIEW',
          evidence: emptySections.map(
            (s) => `Section "${s.title}" at ${readme.relativePath}:${s.lineNumber} is empty or placeholder.`
          ),
          location: readme.relativePath,
          lineNumber: emptySections[0]!.lineNumber,
          explanation: 'Empty or "TBD/Coming soon" headings make documentation look unfinished.',
          suggestedFix: `Fill in or remove empty sections in ${readme.relativePath}: ${emptySections.map((s) => `"${s.title}"`).join(', ')}.`,
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 25,
        };
      }

      return {
        ruleId: 'HYG-001',
        title: 'Empty or placeholder README sections',
        category: 'repositoryHygiene',
        severity: 'medium',
        status: 'PASS',
        evidence: [`Inspected ${sections.length} section(s) in ${readme.relativePath}; none are empty or placeholder.`],
        location: readme.relativePath,
        lineNumber: 1,
        explanation: 'All detected README headings contain substantive content.',
        suggestedFix: 'Keep sections updated when features or commands change.',
        scaffoldAvailable: false,
        pointsAwarded: 25,
        maxPoints: 25,
      };
    },
  },
  {
    id: 'HYG-002',
    title: 'TODO placeholders in community docs',
    category: 'repositoryHygiene',
    defaultSeverity: 'medium',
    maxPoints: 25,
    evaluate(ctx: AuditContext): Finding {
      const docPaths = new Set<string>();
      for (const candidate of COMMUNITY_DOC_CANDIDATES) {
        const rec = ctx.findFileExactOrCaseInsensitive(candidate);
        if (rec) {
          docPaths.add(rec.relativePath);
        }
      }
      for (const ghDoc of ctx.findFilesMatching((p) => {
        const lower = p.toLowerCase();
        return lower.startsWith('.github/') && (lower.endsWith('.md') || lower.endsWith('.yml') || lower.endsWith('.yaml'));
      })) {
        docPaths.add(ghDoc);
      }

      if (docPaths.size === 0) {
        return {
          ruleId: 'HYG-002',
          title: 'TODO placeholders in community docs',
          category: 'repositoryHygiene',
          severity: 'info',
          status: 'NOT APPLICABLE',
          evidence: ['No community documentation or GitHub template files present yet.'],
          location: '.',
          explanation: 'Placeholder hygiene applies when community documentation files exist.',
          suggestedFix: 'Replace placeholders whenever generating or editing community docs.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 25,
        };
      }

      const allMatches = Array.from(docPaths)
        .sort()
        .flatMap((path) => {
          const rec = ctx.getTextFile(path);
          return rec ? findTodoPlaceholders(rec.relativePath, rec.content) : [];
        });

      if (allMatches.length > 0) {
        return {
          ruleId: 'HYG-002',
          title: 'TODO placeholders in community docs',
          category: 'repositoryHygiene',
          severity: 'medium',
          status: 'NEEDS REVIEW',
          evidence: allMatches
            .slice(0, 10)
            .map((m) => `${m.filePath}:${m.lineNumber} -> ${m.snippet}`),
          location: allMatches[0]!.filePath,
          lineNumber: allMatches[0]!.lineNumber,
          explanation:
            'Community documentation still contains TODO/FIXME/template placeholders (such as unedited contact or project placeholders).',
          suggestedFix:
            'Review each flagged line and replace placeholders with accurate project details, links, or policies.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 25,
        };
      }

      return {
        ruleId: 'HYG-002',
        title: 'TODO placeholders in community docs',
        category: 'repositoryHygiene',
        severity: 'medium',
        status: 'PASS',
        evidence: [`Inspected ${docPaths.size} community/template file(s); no TODO or template placeholders found.`],
        location: Array.from(docPaths)[0]!,
        lineNumber: 1,
        explanation: 'Community documentation appears free of unfinished template placeholders.',
        suggestedFix: 'Re-check after adding new starter files.',
        scaffoldAvailable: false,
        pointsAwarded: 25,
        maxPoints: 25,
      };
    },
  },
  {
    id: 'HYG-003',
    title: 'Development setup guidance check',
    category: 'repositoryHygiene',
    defaultSeverity: 'medium',
    maxPoints: 15,
    evaluate(ctx: AuditContext): Finding {
      if (!ctx.detection.hasCodeProject) {
        return {
          ruleId: 'HYG-003',
          title: 'Development setup guidance check',
          category: 'repositoryHygiene',
          severity: 'info',
          status: 'NOT APPLICABLE',
          evidence: ['No code project detected; local development instructions check is not applicable.'],
          location: 'CONTRIBUTING.md',
          explanation: 'Development setup instructions apply when source code is present.',
          suggestedFix: 'No action needed for non-code repositories.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 15,
        };
      }

      const docs = findMatchingFiles(ctx, [
        'README.md',
        'CONTRIBUTING.md',
        '.github/CONTRIBUTING.md',
        'docs/CONTRIBUTING.md',
      ]);

      if (docs.length === 0) {
        return {
          ruleId: 'HYG-003',
          title: 'Development setup guidance check',
          category: 'repositoryHygiene',
          severity: 'medium',
          status: 'MISSING',
          evidence: ['Code files exist without README.md or CONTRIBUTING.md explaining local setup.'],
          location: 'CONTRIBUTING.md',
          explanation: 'New contributors need at least one clear place explaining how to run builds and tests locally.',
          suggestedFix: 'Document local build and test steps in README.md and CONTRIBUTING.md.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 15,
        };
      }

      const devDoc = docs.find((d) =>
        /\b(development|local setup|build|test|npm run|pytest|cargo test|go test|gradle|mvn|dotnet test|flutter test|cmake)\b/i.test(
          d.content
        )
      );

      if (devDoc) {
        return {
          ruleId: 'HYG-003',
          title: 'Development setup guidance check',
          category: 'repositoryHygiene',
          severity: 'medium',
          status: 'PASS',
          evidence: [`Development/build guidance detected in ${devDoc.relativePath}.`],
          location: devDoc.relativePath,
          lineNumber: 1,
          explanation: 'Local development instructions exist in repository documentation.',
          suggestedFix: 'Keep contributor setup steps aligned with CI commands.',
          scaffoldAvailable: false,
          pointsAwarded: 15,
          maxPoints: 15,
        };
      }

      return {
        ruleId: 'HYG-003',
        title: 'Development setup guidance check',
        category: 'repositoryHygiene',
        severity: 'medium',
        status: 'NEEDS REVIEW',
        evidence: [`Inspected ${docs.map((d) => d.relativePath).join(', ')}; no clear build or test instructions found.`],
        location: docs[0]!.relativePath,
        lineNumber: 1,
        explanation: 'Documentation exists but lacks concrete development or test execution steps.',
        suggestedFix: 'Add explicit commands for installing dev dependencies, linting, and running tests.',
        scaffoldAvailable: false,
        pointsAwarded: 5,
        maxPoints: 15,
      };
    },
  },
  {
    id: 'HYG-004',
    title: 'Unignored common build-output directories',
    category: 'repositoryHygiene',
    defaultSeverity: 'high',
    maxPoints: 20,
    evaluate(ctx: AuditContext): Finding {
      if (ctx.snapshot.files.length === 0 && ctx.snapshot.excludedEncountered.length === 0) {
        return {
          ruleId: 'HYG-004',
          title: 'Unignored common build-output directories',
          category: 'repositoryHygiene',
          severity: 'info',
          status: 'NOT APPLICABLE',
          evidence: ['Repository contains no files or build directories yet.'],
          location: '.gitignore',
          explanation: 'Build output ignore hygiene applies once repository files exist.',
          suggestedFix: 'Add .gitignore before committing code or building artifacts.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 20,
        };
      }

      const commonSet = new Set(COMMON_BUILD_OUTPUT_DIRECTORIES.map((d) => d.toLowerCase()));
      const candidates = ctx.snapshot.excludedEncountered.filter((c) =>
        commonSet.has(c.directoryName.toLowerCase())
      );

      if (candidates.length === 0) {
        return {
          ruleId: 'HYG-004',
          title: 'Unignored common build-output directories',
          category: 'repositoryHygiene',
          severity: 'high',
          status: 'PASS',
          evidence: ['No unignored common build-output or dependency directories detected in scanned paths.'],
          location: '.gitignore',
          explanation: 'Common generated directories are absent or excluded cleanly.',
          suggestedFix: 'Keep generated folders listed in .gitignore.',
          scaffoldAvailable: false,
          pointsAwarded: 20,
          maxPoints: 20,
        };
      }

      const gitignore = ctx.findFileExactOrCaseInsensitive('.gitignore');
      const patterns = gitignore ? parseGitignorePatterns(gitignore.content) : [];
      const unignored = candidates.filter(
        (c) => !gitignore || !isDirectoryIgnored(c.relativePath, c.directoryName, patterns)
      );

      if (unignored.length > 0) {
        return {
          ruleId: 'HYG-004',
          title: 'Unignored common build-output directories',
          category: 'repositoryHygiene',
          severity: 'high',
          status: 'NEEDS REVIEW',
          evidence: unignored.map(
            (u) =>
              `Directory "${u.relativePath}/" exists and is ${gitignore ? 'not matched by .gitignore' : 'unignored (.gitignore missing)'}.`
          ),
          location: gitignore ? '.gitignore' : unignored[0]!.relativePath,
          lineNumber: 1,
          explanation:
            'Generated build outputs or dependency caches left unignored risk polluting commits and inflating repository size.',
          suggestedFix: `Ensure ${unignored.map((u) => u.directoryName + '/').join(', ')} are listed in .gitignore and not tracked by Git.`,
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 20,
        };
      }

      return {
        ruleId: 'HYG-004',
        title: 'Unignored common build-output directories',
        category: 'repositoryHygiene',
        severity: 'high',
        status: 'PASS',
        evidence: candidates.map((c) => `Present folder "${c.relativePath}/" is covered by .gitignore.`),
        location: '.gitignore',
        lineNumber: 1,
        explanation: 'Detected local build/dependency directories are properly covered by .gitignore.',
        suggestedFix: 'Keep .gitignore updated when introducing new build outputs.',
        scaffoldAvailable: false,
        pointsAwarded: 20,
        maxPoints: 20,
      };
    },
  },
  {
    id: 'HYG-005',
    title: 'Conflicting or duplicated community templates',
    category: 'repositoryHygiene',
    defaultSeverity: 'low',
    maxPoints: 15,
    evaluate(ctx: AuditContext): Finding {
      if (ctx.snapshot.files.length === 0) {
        return {
          ruleId: 'HYG-005',
          title: 'Conflicting or duplicated community templates',
          category: 'repositoryHygiene',
          severity: 'info',
          status: 'NOT APPLICABLE',
          evidence: ['Repository contains no files yet.'],
          location: '.',
          explanation: 'Duplicate template detection applies when community files exist.',
          suggestedFix: 'Place community templates in canonical locations as you add them.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 15,
        };
      }

      const conflicts: string[] = [];

      const checkGroup = (label: string, paths: readonly string[]) => {
        const present = findMatchingFiles(ctx, paths).map((r) => r.relativePath);
        if (present.length > 1) {
          conflicts.push(`Multiple ${label} files: ${present.join(' and ')}`);
        }
      };

      checkGroup('LICENSE', ['LICENSE', 'LICENSE.txt', 'LICENSE.md', 'COPYING', 'COPYING.txt']);
      checkGroup('CONTRIBUTING', ['CONTRIBUTING.md', '.github/CONTRIBUTING.md', 'docs/CONTRIBUTING.md']);
      checkGroup('SECURITY', ['SECURITY.md', '.github/SECURITY.md', 'docs/SECURITY.md']);
      checkGroup('CODE_OF_CONDUCT', ['CODE_OF_CONDUCT.md', '.github/CODE_OF_CONDUCT.md', 'docs/CODE_OF_CONDUCT.md']);
      checkGroup('SUPPORT', ['SUPPORT.md', '.github/SUPPORT.md', 'docs/SUPPORT.md']);
      checkGroup('Pull Request template', PR_TEMPLATE_CANDIDATES);

      // Check duplicate .md and .yml issue templates sharing the same base stem (e.g., bug_report.md + bug_report.yml)
      const issueTemplates = ctx.findFilesMatching((p) => {
        const lower = p.toLowerCase();
        return lower.startsWith('.github/issue_template/') && /\.(md|yml|yaml)$/i.test(lower);
      });
      const byStem = new Map<string, string[]>();
      for (const path of issueTemplates) {
        const base = path.split('/').pop() ?? path;
        const stem = base.replace(/\.(md|yml|yaml)$/i, '').toLowerCase();
        if (stem === 'config') {
          continue;
        }
        const list = byStem.get(stem) ?? [];
        list.push(path);
        byStem.set(stem, list);
      }
      for (const [stem, group] of byStem.entries()) {
        if (group.length > 1) {
          conflicts.push(`Duplicate issue templates for "${stem}": ${group.join(' and ')}`);
        }
      }

      if (conflicts.length > 0) {
        return {
          ruleId: 'HYG-005',
          title: 'Conflicting or duplicated community templates',
          category: 'repositoryHygiene',
          severity: 'low',
          status: 'NEEDS REVIEW',
          evidence: conflicts,
          location: '.',
          explanation:
            'Having duplicate community documents or mixed Markdown/YAML templates in multiple locations can confuse contributors and drift out of sync.',
          suggestedFix: 'Consolidate to a single canonical path per community document or template.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 15,
        };
      }

      return {
        ruleId: 'HYG-005',
        title: 'Conflicting or duplicated community templates',
        category: 'repositoryHygiene',
        severity: 'low',
        status: 'PASS',
        evidence: ['No conflicting or duplicate community files or issue/PR templates detected.'],
        location: '.',
        explanation: 'Community files and templates occupy single canonical locations.',
        suggestedFix: 'Avoid creating duplicate copies in both root and .github/.',
        scaffoldAvailable: false,
        pointsAwarded: 15,
        maxPoints: 15,
      };
    },
  },
];
