import { AuditContext, AuditRule, Finding } from '../types';
import { findMatchingFiles, findTodoPlaceholders, hasSubstantiveText } from './helpers';

function checkUiProjectSignals(ctx: AuditContext): boolean {
  if (ctx.detection.detectedEcosystems.some((e) => e.ecosystem === 'flutter-dart' || e.ecosystem === 'kotlin-android')) {
    return true;
  }
  const pkg = ctx.findFileExactOrCaseInsensitive('package.json');
  if (pkg && /"(react|vue|svelte|angular|next|nuxt|vscode|electron|ink)"/i.test(pkg.content)) {
    return true;
  }
  return ctx.findFilesMatching((f) => /\.(html|tsx|jsx|vue|svelte)$/i.test(f)).length > 0;
}

export const legalCommunityRules: AuditRule[] = [
  {
    id: 'LEG-001',
    title: 'LICENSE file presence',
    category: 'communityGuidance',
    defaultSeverity: 'high',
    maxPoints: 25,
    evaluate(ctx: AuditContext): Finding {
      const licenses = findMatchingFiles(ctx, [
        'LICENSE',
        'LICENSE.txt',
        'LICENSE.md',
        'COPYING',
        'COPYING.txt',
        'LICENCE',
        'LICENCE.txt',
      ]);

      if (licenses.length === 0) {
        return {
          ruleId: 'LEG-001',
          title: 'LICENSE file presence',
          category: 'communityGuidance',
          severity: 'high',
          status: 'MISSING',
          evidence: ['Checked LICENSE, LICENSE.txt, LICENSE.md, COPYING — none found.'],
          location: 'LICENSE',
          explanation:
            'Without an explicit open-source license, copyright defaults restrict reuse and many contributors cannot safely submit patches. RepoReady never auto-selects a license — the owner must choose and review it.',
          suggestedFix:
            'Deliberately choose an appropriate license (e.g., MIT, Apache-2.0, BSD-3-Clause) and add LICENSE after reviewing its legal terms.',
          scaffoldAvailable: true,
          templateId: 'license',
          pointsAwarded: 0,
          maxPoints: 25,
        };
      }

      const primary = licenses[0]!;
      const placeholders = findTodoPlaceholders(primary.relativePath, primary.content);
      if (!hasSubstantiveText(primary.content, 40) || placeholders.length > 0) {
        return {
          ruleId: 'LEG-001',
          title: 'LICENSE file presence',
          category: 'communityGuidance',
          severity: 'high',
          status: 'NEEDS REVIEW',
          evidence: [
            `Found ${primary.relativePath} (${primary.byteLength} bytes)${placeholders.length > 0 ? ` with placeholder at line ${placeholders[0]!.lineNumber}` : ', content appears incomplete'}.`,
          ],
          location: primary.relativePath,
          lineNumber: placeholders[0]?.lineNumber ?? 1,
          explanation:
            'A license file exists but contains placeholders or minimal text. RepoReady does not provide legal advice; review the full license text and copyright holder line.',
          suggestedFix: `Review ${primary.relativePath}, replace any year/owner placeholders, and confirm the chosen license matches your intent.`,
          scaffoldAvailable: false,
          pointsAwarded: 12,
          maxPoints: 25,
        };
      }

      return {
        ruleId: 'LEG-001',
        title: 'LICENSE file presence',
        category: 'communityGuidance',
        severity: 'high',
        status: 'PASS',
        evidence: [
          `Found ${primary.relativePath} (${primary.byteLength} bytes). Presence verified; legal suitability requires human review.`,
        ],
        location: primary.relativePath,
        lineNumber: 1,
        explanation:
          'A LICENSE file is present. Note: existence of a license file does not constitute legal compliance verification by RepoReady.',
        suggestedFix: 'Ensure license headers and third-party dependency compatibility align with your license.',
        scaffoldAvailable: false,
        pointsAwarded: 25,
        maxPoints: 25,
      };
    },
  },
  {
    id: 'LEG-002',
    title: 'CONTRIBUTING.md guidance',
    category: 'communityGuidance',
    defaultSeverity: 'high',
    maxPoints: 25,
    evaluate(ctx: AuditContext): Finding {
      const files = findMatchingFiles(ctx, [
        'CONTRIBUTING.md',
        '.github/CONTRIBUTING.md',
        'docs/CONTRIBUTING.md',
      ]);

      if (files.length === 0) {
        return {
          ruleId: 'LEG-002',
          title: 'CONTRIBUTING.md guidance',
          category: 'communityGuidance',
          severity: 'high',
          status: 'MISSING',
          evidence: ['Checked CONTRIBUTING.md, .github/CONTRIBUTING.md, docs/CONTRIBUTING.md — none found.'],
          location: 'CONTRIBUTING.md',
          explanation:
            'CONTRIBUTING.md sets clear expectations for bug reports, local development, tests, and pull request review.',
          suggestedFix:
            'Create CONTRIBUTING.md documenting how to propose changes, run checks locally, and submit pull requests.',
          scaffoldAvailable: true,
          templateId: 'contributing',
          pointsAwarded: 0,
          maxPoints: 25,
        };
      }

      const primary = files[0]!;
      if (!hasSubstantiveText(primary.content, 50)) {
        return {
          ruleId: 'LEG-002',
          title: 'CONTRIBUTING.md guidance',
          category: 'communityGuidance',
          severity: 'high',
          status: 'NEEDS REVIEW',
          evidence: [`Found ${primary.relativePath} (${primary.byteLength} bytes), but content is minimal.`],
          location: primary.relativePath,
          lineNumber: 1,
          explanation: 'A stub CONTRIBUTING.md may leave contributors unsure about branch naming, testing, or review expectations.',
          suggestedFix: `Expand ${primary.relativePath} with setup steps, test commands, and pull request expectations.`,
          scaffoldAvailable: false,
          pointsAwarded: 12,
          maxPoints: 25,
        };
      }

      return {
        ruleId: 'LEG-002',
        title: 'CONTRIBUTING.md guidance',
        category: 'communityGuidance',
        severity: 'high',
        status: 'PASS',
        evidence: [`Found ${primary.relativePath} (${primary.byteLength} bytes).`],
        location: primary.relativePath,
        lineNumber: 1,
        explanation: 'Contributor workflow instructions are documented.',
        suggestedFix: 'Review periodically to match CI checks and branch conventions.',
        scaffoldAvailable: false,
        pointsAwarded: 25,
        maxPoints: 25,
      };
    },
  },
  {
    id: 'LEG-003',
    title: 'CODE_OF_CONDUCT.md presence',
    category: 'communityGuidance',
    defaultSeverity: 'medium',
    maxPoints: 15,
    evaluate(ctx: AuditContext): Finding {
      const files = findMatchingFiles(ctx, [
        'CODE_OF_CONDUCT.md',
        '.github/CODE_OF_CONDUCT.md',
        'docs/CODE_OF_CONDUCT.md',
      ]);

      if (files.length === 0) {
        return {
          ruleId: 'LEG-003',
          title: 'CODE_OF_CONDUCT.md presence',
          category: 'communityGuidance',
          severity: 'medium',
          status: 'MISSING',
          evidence: ['Checked CODE_OF_CONDUCT.md, .github/CODE_OF_CONDUCT.md, docs/CODE_OF_CONDUCT.md — none found.'],
          location: 'CODE_OF_CONDUCT.md',
          explanation:
            'A code of conduct establishes community behavioral standards and a real reporting mechanism for maintainers.',
          suggestedFix:
            'Adopt an established Code of Conduct (for example, Contributor Covenant) and configure real maintainer contact details.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 15,
        };
      }

      const primary = files[0]!;
      const placeholders = findTodoPlaceholders(primary.relativePath, primary.content);
      if (!hasSubstantiveText(primary.content, 50) || placeholders.length > 0) {
        return {
          ruleId: 'LEG-003',
          title: 'CODE_OF_CONDUCT.md presence',
          category: 'communityGuidance',
          severity: 'medium',
          status: 'NEEDS REVIEW',
          evidence: [
            `Found ${primary.relativePath}, ${placeholders.length > 0 ? `contains placeholder at line ${placeholders[0]!.lineNumber}` : 'content is minimal'}.`,
          ],
          location: primary.relativePath,
          lineNumber: placeholders[0]?.lineNumber ?? 1,
          explanation: 'A code of conduct requires real enforcement contact instructions.',
          suggestedFix: `Ensure ${primary.relativePath} contains real reporting contact instructions and zero template placeholders.`,
          scaffoldAvailable: false,
          pointsAwarded: 7,
          maxPoints: 15,
        };
      }

      return {
        ruleId: 'LEG-003',
        title: 'CODE_OF_CONDUCT.md presence',
        category: 'communityGuidance',
        severity: 'medium',
        status: 'PASS',
        evidence: [`Found ${primary.relativePath} (${primary.byteLength} bytes).`],
        location: primary.relativePath,
        lineNumber: 1,
        explanation: 'A community code of conduct is present.',
        suggestedFix: 'Ensure enforcement contact channels remain monitored by maintainers.',
        scaffoldAvailable: false,
        pointsAwarded: 15,
        maxPoints: 15,
      };
    },
  },
  {
    id: 'LEG-004',
    title: 'SECURITY.md disclosure policy',
    category: 'communityGuidance',
    defaultSeverity: 'high',
    maxPoints: 20,
    evaluate(ctx: AuditContext): Finding {
      const files = findMatchingFiles(ctx, [
        'SECURITY.md',
        '.github/SECURITY.md',
        'docs/SECURITY.md',
      ]);

      if (files.length === 0) {
        return {
          ruleId: 'LEG-004',
          title: 'SECURITY.md disclosure policy',
          category: 'communityGuidance',
          severity: 'high',
          status: 'MISSING',
          evidence: ['Checked SECURITY.md, .github/SECURITY.md, docs/SECURITY.md — none found.'],
          location: 'SECURITY.md',
          explanation:
            'SECURITY.md explains how researchers and users should privately report security issues rather than opening public bug reports. Note: having SECURITY.md does not make a repository secure.',
          suggestedFix:
            'Create SECURITY.md with supported version guidance and a private reporting contact or advisory link.',
          scaffoldAvailable: true,
          templateId: 'security',
          pointsAwarded: 0,
          maxPoints: 20,
        };
      }

      const primary = files[0]!;
      const placeholders = findTodoPlaceholders(primary.relativePath, primary.content);
      if (!hasSubstantiveText(primary.content, 40) || placeholders.length > 0) {
        return {
          ruleId: 'LEG-004',
          title: 'SECURITY.md disclosure policy',
          category: 'communityGuidance',
          severity: 'high',
          status: 'NEEDS REVIEW',
          evidence: [
            `Found ${primary.relativePath}, ${placeholders.length > 0 ? `contains placeholder at line ${placeholders[0]!.lineNumber}` : 'content is minimal'}.`,
          ],
          location: primary.relativePath,
          lineNumber: placeholders[0]?.lineNumber ?? 1,
          explanation: 'Security disclosure instructions contain placeholders or incomplete guidance.',
          suggestedFix: `Replace placeholders in ${primary.relativePath} with a real private reporting channel and supported version table.`,
          scaffoldAvailable: false,
          pointsAwarded: 10,
          maxPoints: 20,
        };
      }

      return {
        ruleId: 'LEG-004',
        title: 'SECURITY.md disclosure policy',
        category: 'communityGuidance',
        severity: 'high',
        status: 'PASS',
        evidence: [`Found ${primary.relativePath} (${primary.byteLength} bytes).`],
        location: primary.relativePath,
        lineNumber: 1,
        explanation:
          'A SECURITY.md disclosure policy is present. (Presence documents a reporting path; it does not audit code security.)',
        suggestedFix: 'Keep supported versions and contact methods up to date.',
        scaffoldAvailable: false,
        pointsAwarded: 20,
        maxPoints: 20,
      };
    },
  },
  {
    id: 'LEG-005',
    title: 'SUPPORT.md user help guidance',
    category: 'communityGuidance',
    defaultSeverity: 'low',
    maxPoints: 15,
    evaluate(ctx: AuditContext): Finding {
      const files = findMatchingFiles(ctx, [
        'SUPPORT.md',
        '.github/SUPPORT.md',
        'docs/SUPPORT.md',
      ]);

      if (files.length === 0) {
        return {
          ruleId: 'LEG-005',
          title: 'SUPPORT.md user help guidance',
          category: 'communityGuidance',
          severity: 'low',
          status: 'MISSING',
          evidence: ['Checked SUPPORT.md, .github/SUPPORT.md, docs/SUPPORT.md — none found.'],
          location: 'SUPPORT.md',
          explanation:
            'SUPPORT.md directs general questions away from bug/feature issue trackers and clarifies realistic support expectations without promising SLAs.',
          suggestedFix: 'Create SUPPORT.md listing where users can look for documentation or ask questions.',
          scaffoldAvailable: true,
          templateId: 'support',
          pointsAwarded: 0,
          maxPoints: 15,
        };
      }

      const primary = files[0]!;
      const placeholders = findTodoPlaceholders(primary.relativePath, primary.content);
      if (!hasSubstantiveText(primary.content, 30) || placeholders.length > 0) {
        return {
          ruleId: 'LEG-005',
          title: 'SUPPORT.md user help guidance',
          category: 'communityGuidance',
          severity: 'low',
          status: 'NEEDS REVIEW',
          evidence: [
            `Found ${primary.relativePath}, ${placeholders.length > 0 ? `contains placeholder at line ${placeholders[0]!.lineNumber}` : 'content is minimal'}.`,
          ],
          location: primary.relativePath,
          lineNumber: placeholders[0]?.lineNumber ?? 1,
          explanation: 'SUPPORT.md contains placeholders or minimal instructions.',
          suggestedFix: `Customize ${primary.relativePath} with actual documentation links and discussion channels.`,
          scaffoldAvailable: false,
          pointsAwarded: 7,
          maxPoints: 15,
        };
      }

      return {
        ruleId: 'LEG-005',
        title: 'SUPPORT.md user help guidance',
        category: 'communityGuidance',
        severity: 'low',
        status: 'PASS',
        evidence: [`Found ${primary.relativePath} (${primary.byteLength} bytes).`],
        location: primary.relativePath,
        lineNumber: 1,
        explanation: 'Support guidance is documented for users and contributors.',
        suggestedFix: 'Verify listed channels remain active.',
        scaffoldAvailable: false,
        pointsAwarded: 15,
        maxPoints: 15,
      };
    },
  },
  {
    id: 'LEG-006',
    title: 'ACCESSIBILITY.md (optional)',
    category: 'communityGuidance',
    defaultSeverity: 'info',
    maxPoints: 0,
    optional: true,
    evaluate(ctx: AuditContext): Finding {
      const files = findMatchingFiles(ctx, [
        'ACCESSIBILITY.md',
        '.github/ACCESSIBILITY.md',
        'docs/ACCESSIBILITY.md',
      ]);

      if (files.length > 0) {
        return {
          ruleId: 'LEG-006',
          title: 'ACCESSIBILITY.md (optional)',
          category: 'communityGuidance',
          severity: 'info',
          status: 'PASS',
          evidence: [`Found ${files[0]!.relativePath} (${files[0]!.byteLength} bytes).`],
          location: files[0]!.relativePath,
          lineNumber: 1,
          explanation: 'Accessibility documentation helps contributors build inclusive user interfaces.',
          suggestedFix: 'Keep accessibility testing notes and keyboard/screen-reader expectations current.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 0,
        };
      }

      const isUiProject = ctx.config.includeOptionalChecks && checkUiProjectSignals(ctx);
      if (isUiProject) {
        return {
          ruleId: 'LEG-006',
          title: 'ACCESSIBILITY.md (optional)',
          category: 'communityGuidance',
          severity: 'info',
          status: 'MISSING',
          evidence: ['Detected UI/frontend/mobile/extension signals without an ACCESSIBILITY.md file (optional check).'],
          location: 'ACCESSIBILITY.md',
          explanation:
            'Optional check: UI-facing projects benefit from documenting accessibility goals and how contributors can report accessibility issues.',
          suggestedFix: 'Optionally add ACCESSIBILITY.md or an Accessibility section in README/CONTRIBUTING.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 0,
        };
      }

      return {
        ruleId: 'LEG-006',
        title: 'ACCESSIBILITY.md (optional)',
        category: 'communityGuidance',
        severity: 'info',
        status: 'NOT APPLICABLE',
        evidence: [
          ctx.config.includeOptionalChecks
            ? 'Optional check: no dedicated UI surface detected.'
            : 'Optional checks disabled via repoready.includeOptionalChecks.',
        ],
        location: 'ACCESSIBILITY.md',
        explanation: 'ACCESSIBILITY.md is optional and typically applies to UI, web, mobile, or desktop applications.',
        suggestedFix: 'Add ACCESSIBILITY.md if the project provides end-user interfaces.',
        scaffoldAvailable: false,
        pointsAwarded: 0,
        maxPoints: 0,
      };
    },
  },
];
