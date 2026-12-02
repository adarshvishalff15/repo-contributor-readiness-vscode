import { AuditContext, AuditRule, Finding } from '../types';
import {
  extractReadmeIntroProse,
  getReadmeRecord,
  hasSubstantiveText,
  MarkdownSection,
  parseMarkdownSections,
} from './helpers';

function findSection(sections: readonly MarkdownSection[], pattern: RegExp): MarkdownSection | undefined {
  return sections.find((s) => pattern.test(s.normalizedTitle));
}

function makeMissingReadmeSubFinding(
  rule: Pick<AuditRule, 'id' | 'title' | 'category' | 'defaultSeverity' | 'maxPoints'>,
  explanation: string,
  suggestedFix: string
): Finding {
  return {
    ruleId: rule.id,
    title: rule.title,
    category: rule.category,
    severity: rule.defaultSeverity,
    status: 'MISSING',
    evidence: ['No README file found at repository root.'],
    location: 'README.md',
    explanation,
    suggestedFix,
    scaffoldAvailable: false,
    pointsAwarded: 0,
    maxPoints: rule.maxPoints,
  };
}

export const documentationRules: AuditRule[] = [
  {
    id: 'DOC-001',
    title: 'README.md presence',
    category: 'documentation',
    defaultSeverity: 'high',
    maxPoints: 20,
    evaluate(ctx: AuditContext): Finding {
      const readme = getReadmeRecord(ctx);
      if (!readme) {
        return {
          ruleId: 'DOC-001',
          title: 'README.md presence',
          category: 'documentation',
          severity: 'high',
          status: 'MISSING',
          evidence: ['Checked README.md, README.markdown, README.rst, README.txt, docs/README.md — none found.'],
          location: 'README.md',
          explanation:
            'README.md is the primary entry point for new contributors and users to understand what the repository does and how to start.',
          suggestedFix:
            'Create a README.md at the repository root covering purpose, installation, usage, and development setup.',
          scaffoldAvailable: true,
          templateId: 'readme',
          pointsAwarded: 0,
          maxPoints: 20,
        };
      }

      const isMarkdown = /\.(md|markdown)$/i.test(readme.relativePath);
      if (!hasSubstantiveText(readme.content, 30)) {
        return {
          ruleId: 'DOC-001',
          title: 'README.md presence',
          category: 'documentation',
          severity: 'high',
          status: 'NEEDS REVIEW',
          evidence: [`Found ${readme.relativePath} (${readme.byteLength} bytes), but content is minimal or empty.`],
          location: readme.relativePath,
          lineNumber: 1,
          explanation: 'An empty or stub README leaves potential contributors without orientation.',
          suggestedFix: `Expand ${readme.relativePath} with project purpose, setup steps, usage examples, and links to contribution guides.`,
          scaffoldAvailable: false,
          pointsAwarded: 10,
          maxPoints: 20,
        };
      }

      if (!isMarkdown || readme.relativePath.toLowerCase().startsWith('docs/')) {
        return {
          ruleId: 'DOC-001',
          title: 'README.md presence',
          category: 'documentation',
          severity: 'medium',
          status: 'NEEDS REVIEW',
          evidence: [`Found non-root or non-Markdown README at ${readme.relativePath}.`],
          location: readme.relativePath,
          lineNumber: 1,
          explanation:
            'Most repository hosts and IDE previews expect a root README.md for automatic rendering.',
          suggestedFix: 'Ensure a root README.md exists and links to detailed docs if needed.',
          scaffoldAvailable: false,
          pointsAwarded: 15,
          maxPoints: 20,
        };
      }

      return {
        ruleId: 'DOC-001',
        title: 'README.md presence',
        category: 'documentation',
        severity: 'high',
        status: 'PASS',
        evidence: [`Found ${readme.relativePath} (${readme.byteLength} bytes).`],
        location: readme.relativePath,
        lineNumber: 1,
        explanation: 'A root README.md is present to introduce the repository.',
        suggestedFix: 'Keep README.md synchronized as installation or contribution workflows evolve.',
        scaffoldAvailable: false,
        pointsAwarded: 20,
        maxPoints: 20,
      };
    },
  },
  {
    id: 'DOC-002',
    title: 'Project description and purpose',
    category: 'documentation',
    defaultSeverity: 'high',
    maxPoints: 15,
    evaluate(ctx: AuditContext): Finding {
      const readme = getReadmeRecord(ctx);
      if (!readme) {
        return makeMissingReadmeSubFinding(
          this,
          'Contributors need a clear statement of what the project solves and who it is for before diving into code.',
          'Add a README.md with a concise summary paragraph under the project title.'
        );
      }

      const sections = parseMarkdownSections(readme.content);
      const introProse = extractReadmeIntroProse(readme.content);
      const aboutSec = findSection(sections, /\b(about|overview|purpose|description|introduction|what is)\b/i);

      if (introProse.length >= 40 || (aboutSec && !aboutSec.isEmptyOrPlaceholder && aboutSec.bodyText.length >= 30)) {
        const line = aboutSec?.lineNumber ?? 1;
        return {
          ruleId: 'DOC-002',
          title: 'Project description and purpose',
          category: 'documentation',
          severity: 'high',
          status: 'PASS',
          evidence: [
            aboutSec
              ? `Section "${aboutSec.title}" at ${readme.relativePath}:${aboutSec.lineNumber}`
              : `Introductory summary in ${readme.relativePath} (${introProse.length} chars)`,
          ],
          location: readme.relativePath,
          lineNumber: line,
          explanation: 'README clearly describes the project purpose.',
          suggestedFix: 'No action required unless project scope changes.',
          scaffoldAvailable: false,
          pointsAwarded: 15,
          maxPoints: 15,
        };
      }

      if (introProse.length > 0 || aboutSec) {
        return {
          ruleId: 'DOC-002',
          title: 'Project description and purpose',
          category: 'documentation',
          severity: 'high',
          status: 'NEEDS REVIEW',
          evidence: [`Found brief or placeholder description in ${readme.relativePath} (${introProse.length} chars).`],
          location: readme.relativePath,
          lineNumber: aboutSec?.lineNumber ?? 1,
          explanation: 'The current project description is very brief and may not convey scope or target users.',
          suggestedFix: 'Add 2-3 clear sentences explaining what the project does, why it exists, and key limitations.',
          scaffoldAvailable: false,
          pointsAwarded: 7,
          maxPoints: 15,
        };
      }

      return {
        ruleId: 'DOC-002',
        title: 'Project description and purpose',
        category: 'documentation',
        severity: 'high',
        status: 'MISSING',
        evidence: [`No introductory prose or Overview/About section found in ${readme.relativePath}.`],
        location: readme.relativePath,
        lineNumber: 1,
        explanation: 'Without a purpose statement, contributors cannot easily evaluate if an issue or PR fits the project.',
        suggestedFix: 'Add a concise summary directly beneath the main title or in an Overview section.',
        scaffoldAvailable: false,
        pointsAwarded: 0,
        maxPoints: 15,
      };
    },
  },
  {
    id: 'DOC-003',
    title: 'Installation instructions',
    category: 'documentation',
    defaultSeverity: 'high',
    maxPoints: 15,
    evaluate(ctx: AuditContext): Finding {
      const readme = getReadmeRecord(ctx);
      if (!readme) {
        return makeMissingReadmeSubFinding(
          this,
          'Documenting prerequisites and installation steps helps contributors and users get running quickly.',
          'Create README.md with an Installation section listing prerequisites and setup commands.'
        );
      }

      const sections = parseMarkdownSections(readme.content);
      const installSec = findSection(
        sections,
        /\b(install|installation|setup|getting started|prerequisites|requirements|quick start)\b/i
      );

      if (installSec) {
        if (installSec.isEmptyOrPlaceholder) {
          return {
            ruleId: 'DOC-003',
            title: 'Installation instructions',
            category: 'documentation',
            severity: 'high',
            status: 'NEEDS REVIEW',
            evidence: [`Heading "${installSec.title}" at ${readme.relativePath}:${installSec.lineNumber} is empty or placeholder.`],
            location: readme.relativePath,
            lineNumber: installSec.lineNumber,
            explanation: 'An empty Installation heading signals unfinished documentation.',
            suggestedFix: 'Fill in concrete prerequisites, version requirements, and install commands.',
            scaffoldAvailable: false,
            pointsAwarded: 5,
            maxPoints: 15,
          };
        }
        return {
          ruleId: 'DOC-003',
          title: 'Installation instructions',
          category: 'documentation',
          severity: 'high',
          status: 'PASS',
          evidence: [`Found section "${installSec.title}" at ${readme.relativePath}:${installSec.lineNumber}.`],
          location: readme.relativePath,
          lineNumber: installSec.lineNumber,
          explanation: 'Installation or setup instructions are documented in README.',
          suggestedFix: 'Verify commands still match the current build/package toolchain.',
          scaffoldAvailable: false,
          pointsAwarded: 15,
          maxPoints: 15,
        };
      }

      if (/\b(npm install|pnpm add|yarn add|pip install|uv pip|cargo install|go install|dotnet add|flutter pub get|git clone)\b/i.test(readme.content)) {
        return {
          ruleId: 'DOC-003',
          title: 'Installation instructions',
          category: 'documentation',
          severity: 'medium',
          status: 'NEEDS REVIEW',
          evidence: [`Install-like commands appear in ${readme.relativePath}, but no dedicated Installation heading was detected.`],
          location: readme.relativePath,
          lineNumber: 1,
          explanation: 'A dedicated Installation section makes setup steps easy to scan.',
          suggestedFix: 'Group installation commands and prerequisites under an explicit `## Installation` heading.',
          scaffoldAvailable: false,
          pointsAwarded: 10,
          maxPoints: 15,
        };
      }

      return {
        ruleId: 'DOC-003',
        title: 'Installation instructions',
        category: 'documentation',
        severity: 'high',
        status: 'MISSING',
        evidence: [`No Installation or Getting Started section detected in ${readme.relativePath}.`],
        location: readme.relativePath,
        lineNumber: 1,
        explanation: 'Missing installation instructions increases onboarding friction for first-time contributors.',
        suggestedFix: 'Add an `## Installation` section specifying runtime versions and install steps.',
        scaffoldAvailable: false,
        pointsAwarded: 0,
        maxPoints: 15,
      };
    },
  },
  {
    id: 'DOC-004',
    title: 'Usage examples',
    category: 'documentation',
    defaultSeverity: 'medium',
    maxPoints: 15,
    evaluate(ctx: AuditContext): Finding {
      const readme = getReadmeRecord(ctx);
      if (!readme) {
        return makeMissingReadmeSubFinding(
          this,
          'Concrete examples demonstrate expected behavior and reduce support questions.',
          'Create README.md with a Usage section containing realistic examples.'
        );
      }

      const sections = parseMarkdownSections(readme.content);
      const usageSec = findSection(sections, /\b(usage|examples?|how to use|commands?|cli|api|features)\b/i);

      if (usageSec) {
        if (usageSec.isEmptyOrPlaceholder) {
          return {
            ruleId: 'DOC-004',
            title: 'Usage examples',
            category: 'documentation',
            severity: 'medium',
            status: 'NEEDS REVIEW',
            evidence: [`Heading "${usageSec.title}" at ${readme.relativePath}:${usageSec.lineNumber} has placeholder or empty content.`],
            location: readme.relativePath,
            lineNumber: usageSec.lineNumber,
            explanation: 'A placeholder Usage section does not show how to use the software.',
            suggestedFix: 'Add real code snippets, CLI invocations, or workflow walkthroughs.',
            scaffoldAvailable: false,
            pointsAwarded: 5,
            maxPoints: 15,
          };
        }
        return {
          ruleId: 'DOC-004',
          title: 'Usage examples',
          category: 'documentation',
          severity: 'medium',
          status: 'PASS',
          evidence: [`Found section "${usageSec.title}" at ${readme.relativePath}:${usageSec.lineNumber}.`],
          location: readme.relativePath,
          lineNumber: usageSec.lineNumber,
          explanation: 'Usage guidance or examples are documented in README.',
          suggestedFix: 'Keep examples representative of current behavior.',
          scaffoldAvailable: false,
          pointsAwarded: 15,
          maxPoints: 15,
        };
      }

      return {
        ruleId: 'DOC-004',
        title: 'Usage examples',
        category: 'documentation',
        severity: 'medium',
        status: 'MISSING',
        evidence: [`No Usage or Examples heading detected in ${readme.relativePath}.`],
        location: readme.relativePath,
        lineNumber: 1,
        explanation: 'Usage examples help contributors verify changes and understand intended workflows.',
        suggestedFix: 'Add a `## Usage` section with at least one concise, working example.',
        scaffoldAvailable: false,
        pointsAwarded: 0,
        maxPoints: 15,
      };
    },
  },
  {
    id: 'DOC-005',
    title: 'Configuration instructions',
    category: 'documentation',
    defaultSeverity: 'low',
    maxPoints: 10,
    evaluate(ctx: AuditContext): Finding {
      const readme = getReadmeRecord(ctx);
      const sections = readme ? parseMarkdownSections(readme.content) : [];
      const configSec = findSection(
        sections,
        /\b(config|configuration|settings|environment variables|options|parameters)\b/i
      );

      if (!ctx.detection.hasConfigSurface && !configSec) {
        return {
          ruleId: 'DOC-005',
          title: 'Configuration instructions',
          category: 'documentation',
          severity: 'info',
          status: 'NOT APPLICABLE',
          evidence: ['No configuration surface (.env.example, config files, CLI bin, or settings schema) detected.'],
          location: readme?.relativePath ?? 'README.md',
          explanation: 'Configuration documentation is only required when the repository exposes settings or environment variables.',
          suggestedFix: 'No action needed unless configurable options or environment variables are added.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 10,
        };
      }

      if (!readme) {
        return makeMissingReadmeSubFinding(
          this,
          `Configuration indicators (${ctx.detection.configEvidence.join(', ')}) were detected, so configuration options should be documented.`,
          'Add README.md with a Configuration section describing each option and default.'
        );
      }

      if (configSec && !configSec.isEmptyOrPlaceholder) {
        return {
          ruleId: 'DOC-005',
          title: 'Configuration instructions',
          category: 'documentation',
          severity: 'low',
          status: 'PASS',
          evidence: [`Found section "${configSec.title}" at ${readme.relativePath}:${configSec.lineNumber}.`],
          location: readme.relativePath,
          lineNumber: configSec.lineNumber,
          explanation: 'Configuration options are documented.',
          suggestedFix: 'Keep defaults and option descriptions accurate.',
          scaffoldAvailable: false,
          pointsAwarded: 10,
          maxPoints: 10,
        };
      }

      if (configSec && configSec.isEmptyOrPlaceholder) {
        return {
          ruleId: 'DOC-005',
          title: 'Configuration instructions',
          category: 'documentation',
          severity: 'low',
          status: 'NEEDS REVIEW',
          evidence: [`Heading "${configSec.title}" at ${readme.relativePath}:${configSec.lineNumber} is empty or placeholder.`],
          location: readme.relativePath,
          lineNumber: configSec.lineNumber,
          explanation: 'The Configuration section exists but lacks details.',
          suggestedFix: 'Document supported keys, types, defaults, and examples.',
          scaffoldAvailable: false,
          pointsAwarded: 3,
          maxPoints: 10,
        };
      }

      return {
        ruleId: 'DOC-005',
        title: 'Configuration instructions',
        category: 'documentation',
        severity: 'low',
        status: 'MISSING',
        evidence: [`Detected configuration surface (${ctx.detection.configEvidence.join(', ')}) without a Configuration section in ${readme.relativePath}.`],
        location: readme.relativePath,
        lineNumber: 1,
        explanation: 'Projects with environment files, settings schemas, or config files should document their options.',
        suggestedFix: 'Add a `## Configuration` section explaining required/optional settings and defaults.',
        scaffoldAvailable: false,
        pointsAwarded: 0,
        maxPoints: 10,
      };
    },
  },
  {
    id: 'DOC-006',
    title: 'Development and testing instructions',
    category: 'documentation',
    defaultSeverity: 'medium',
    maxPoints: 15,
    evaluate(ctx: AuditContext): Finding {
      if (!ctx.detection.hasCodeProject) {
        return {
          ruleId: 'DOC-006',
          title: 'Development and testing instructions',
          category: 'documentation',
          severity: 'info',
          status: 'NOT APPLICABLE',
          evidence: ['No code project manifest or source files detected; build/test instructions may not apply.'],
          location: 'README.md',
          explanation: 'Development and test runner commands apply primarily to software repositories.',
          suggestedFix: 'No action needed for non-code repositories.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 15,
        };
      }

      const readme = getReadmeRecord(ctx);
      if (!readme) {
        return makeMissingReadmeSubFinding(
          this,
          'Contributors need documented commands to build, lint, and run tests locally.',
          'Create README.md (or CONTRIBUTING.md) with local build and test commands.'
        );
      }

      const sections = parseMarkdownSections(readme.content);
      const devSec = findSection(
        sections,
        /\b(develop|development|local setup|building|build|testing|tests|contributing|architecture)\b/i
      );
      const hasTestCommandMention =
        /\b(npm test|npm run test|pnpm test|yarn test|pytest|cargo test|go test|dotnet test|flutter test|gradle test|mvn test|ctest)\b/i.test(
          readme.content
        );

      if (devSec && !devSec.isEmptyOrPlaceholder) {
        return {
          ruleId: 'DOC-006',
          title: 'Development and testing instructions',
          category: 'documentation',
          severity: 'medium',
          status: 'PASS',
          evidence: [`Found section "${devSec.title}" at ${readme.relativePath}:${devSec.lineNumber}.`],
          location: readme.relativePath,
          lineNumber: devSec.lineNumber,
          explanation: 'Development or testing instructions are documented in README.',
          suggestedFix: 'Ensure build, lint, and test commands stay current.',
          scaffoldAvailable: false,
          pointsAwarded: 15,
          maxPoints: 15,
        };
      }

      if (hasTestCommandMention) {
        return {
          ruleId: 'DOC-006',
          title: 'Development and testing instructions',
          category: 'documentation',
          severity: 'medium',
          status: 'NEEDS REVIEW',
          evidence: [`Test command reference found in ${readme.relativePath}, without a dedicated Development/Testing section.`],
          location: readme.relativePath,
          lineNumber: 1,
          explanation: 'Contributors benefit from a clearly labeled Development & Testing section.',
          suggestedFix: 'Add a `## Development` or `## Testing` heading detailing setup, linting, and test commands.',
          scaffoldAvailable: false,
          pointsAwarded: 10,
          maxPoints: 15,
        };
      }

      return {
        ruleId: 'DOC-006',
        title: 'Development and testing instructions',
        category: 'documentation',
        severity: 'medium',
        status: 'MISSING',
        evidence: [`Detected ${ctx.detection.primaryLabel} project without development/testing instructions in ${readme.relativePath}.`],
        location: readme.relativePath,
        lineNumber: 1,
        explanation: 'Without clear build and test commands, contributors cannot easily validate their changes.',
        suggestedFix: 'Add a `## Development` section explaining how to build, lint, and run automated tests.',
        scaffoldAvailable: false,
        pointsAwarded: 0,
        maxPoints: 15,
      };
    },
  },
  {
    id: 'DOC-007',
    title: 'Links to support and contribution resources',
    category: 'documentation',
    defaultSeverity: 'low',
    maxPoints: 10,
    evaluate(ctx: AuditContext): Finding {
      const readme = getReadmeRecord(ctx);
      if (!readme) {
        return makeMissingReadmeSubFinding(
          this,
          'README should link to contribution guidelines, support channels, and security reporting policies.',
          'Create README.md linking to CONTRIBUTING.md, SUPPORT.md, SECURITY.md, and LICENSE.'
        );
      }

      const matchedLinks: string[] = [];
      for (const target of ['CONTRIBUTING', 'SUPPORT', 'SECURITY', 'CODE_OF_CONDUCT', 'LICENSE', 'issues', 'discussions']) {
        if (new RegExp(`\\b${target}\\b`, 'i').test(readme.content)) {
          matchedLinks.push(target);
        }
      }

      if (matchedLinks.length >= 2) {
        return {
          ruleId: 'DOC-007',
          title: 'Links to support and contribution resources',
          category: 'documentation',
          severity: 'low',
          status: 'PASS',
          evidence: [`${readme.relativePath} references: ${matchedLinks.join(', ')}.`],
          location: readme.relativePath,
          lineNumber: 1,
          explanation: 'README links contributors and users to supporting community documents.',
          suggestedFix: 'Verify relative links resolve cleanly when community files are added or moved.',
          scaffoldAvailable: false,
          pointsAwarded: 10,
          maxPoints: 10,
        };
      }

      if (matchedLinks.length === 1) {
        return {
          ruleId: 'DOC-007',
          title: 'Links to support and contribution resources',
          category: 'documentation',
          severity: 'low',
          status: 'NEEDS REVIEW',
          evidence: [`${readme.relativePath} only references ${matchedLinks[0]}.`],
          location: readme.relativePath,
          lineNumber: 1,
          explanation: 'Linking CONTRIBUTING.md, SUPPORT.md, SECURITY.md, and LICENSE from README helps visitors find policies fast.',
          suggestedFix: 'Add links to CONTRIBUTING.md, SUPPORT.md, SECURITY.md, and LICENSE in README.md.',
          scaffoldAvailable: false,
          pointsAwarded: 5,
          maxPoints: 10,
        };
      }

      return {
        ruleId: 'DOC-007',
        title: 'Links to support and contribution resources',
        category: 'documentation',
        severity: 'low',
        status: 'MISSING',
        evidence: [`No links to CONTRIBUTING, SUPPORT, SECURITY, or LICENSE detected in ${readme.relativePath}.`],
        location: readme.relativePath,
        lineNumber: 1,
        explanation: 'Visitors reading README benefit from direct pointers to how to contribute, ask for help, and report issues.',
        suggestedFix: 'Add a short Contributing & Support section in README.md linking to community files.',
        scaffoldAvailable: false,
        pointsAwarded: 0,
        maxPoints: 10,
      };
    },
  },
];
