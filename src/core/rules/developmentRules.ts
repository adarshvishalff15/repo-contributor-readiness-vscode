import { AuditContext, AuditRule, EcosystemType, Finding } from '../types';
import { findMatchingFiles, hasSubstantiveText, parseGitignorePatterns } from './helpers';

const TEST_PATH_RE =
  /(?:^|\/)(?:tests?|__tests__|spec|specs|androidtest|test_[^/]+|[^/]+_test)\b|\.(?:test|spec)\.[a-z0-9]+$|Test(?:s)?\.(?:java|kt|cs)$|_test\.(?:go|py)$|test_[^/]+\.py$/i;

function isTestFilePath(relativePath: string): boolean {
  return TEST_PATH_RE.test(relativePath);
}

function findExistingFilePaths(ctx: AuditContext, candidates: readonly string[]): string[] {
  const candidateSet = new Set(candidates.map((c) => c.toLowerCase()));
  return ctx.findFilesMatching((p) => candidateSet.has(p.toLowerCase()));
}

function getLockfileCandidates(ecosystem: EcosystemType): string[] {
  switch (ecosystem) {
    case 'node-ts':
      return ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb', 'bun.lock', 'npm-shrinkwrap.json'];
    case 'python':
      return ['uv.lock', 'poetry.lock', 'Pipfile.lock', 'pdm.lock', 'requirements.lock', 'conda-lock.yml'];
    case 'rust':
      return ['Cargo.lock'];
    case 'go':
      return ['go.sum'];
    case 'flutter-dart':
      return ['pubspec.lock'];
    case 'dotnet':
      return ['packages.lock.json'];
    case 'java':
    case 'kotlin-android':
      return ['gradle.lockfile', 'gradle/verification-metadata.xml'];
    case 'cpp':
    case 'generic':
      return [];
  }
}

function hasManifestForEcosystem(ctx: AuditContext, ecosystem: EcosystemType): { found: string[]; expected: string } {
  const filesLower = new Set(ctx.snapshot.files.map((f) => f.toLowerCase()));
  const findAll = (names: string[]): string[] =>
    ctx.snapshot.files.filter((f) => names.includes((f.toLowerCase().split('/').pop() ?? '').toLowerCase()));

  switch (ecosystem) {
    case 'node-ts':
      return {
        found: findAll(['package.json', 'tsconfig.json']),
        expected: 'package.json / tsconfig.json',
      };
    case 'python':
      return {
        found: findAll(['pyproject.toml', 'setup.py', 'setup.cfg', 'requirements.txt', 'pipfile']),
        expected: 'pyproject.toml / setup.py / requirements.txt',
      };
    case 'java':
      return {
        found: findAll(['pom.xml', 'build.gradle', 'build.gradle.kts', 'settings.gradle', 'settings.gradle.kts']),
        expected: 'pom.xml / build.gradle',
      };
    case 'kotlin-android':
      return {
        found: findAll(['build.gradle', 'build.gradle.kts', 'settings.gradle', 'settings.gradle.kts', 'androidmanifest.xml']),
        expected: 'build.gradle(.kts) / settings.gradle(.kts) / AndroidManifest.xml',
      };
    case 'rust':
      return {
        found: findAll(['cargo.toml']),
        expected: 'Cargo.toml',
      };
    case 'go':
      return {
        found: findAll(['go.mod']),
        expected: 'go.mod',
      };
    case 'dotnet':
      return {
        found: ctx.snapshot.files.filter((f) => /\.(csproj|fsproj|vbproj|sln)$/i.test(f)),
        expected: '*.csproj / *.sln',
      };
    case 'flutter-dart':
      return {
        found: findAll(['pubspec.yaml']),
        expected: 'pubspec.yaml',
      };
    case 'cpp':
      return {
        found: findAll(['cmakelists.txt', 'meson.build', 'makefile', 'configure.ac']),
        expected: 'CMakeLists.txt / meson.build / Makefile',
      };
    case 'generic':
      return {
        found: filesLower.size > 0 ? [] : [],
        expected: 'Project configuration',
      };
  }
}

export const developmentRules: AuditRule[] = [
  {
    id: 'DEV-001',
    title: '.gitignore presence',
    category: 'maintenanceAutomation',
    defaultSeverity: 'high',
    maxPoints: 20,
    evaluate(ctx: AuditContext): Finding {
      const gitignore = ctx.findFileExactOrCaseInsensitive('.gitignore');
      if (!gitignore) {
        return {
          ruleId: 'DEV-001',
          title: '.gitignore presence',
          category: 'maintenanceAutomation',
          severity: 'high',
          status: 'MISSING',
          evidence: ['No .gitignore file found at repository root.'],
          location: '.gitignore',
          explanation:
            'A .gitignore prevents contributors from accidentally committing build artifacts, dependencies, OS files, or local environment secrets.',
          suggestedFix: `Add a .gitignore tailored to ${ctx.detection.primaryLabel}.`,
          scaffoldAvailable: true,
          templateId: 'gitignore',
          pointsAwarded: 0,
          maxPoints: 20,
        };
      }

      if (parseGitignorePatterns(gitignore.content).length === 0) {
        return {
          ruleId: 'DEV-001',
          title: '.gitignore presence',
          category: 'maintenanceAutomation',
          severity: 'medium',
          status: 'NEEDS REVIEW',
          evidence: [`Found .gitignore (${gitignore.byteLength} bytes), but it contains no active ignore patterns.`],
          location: '.gitignore',
          lineNumber: 1,
          explanation: 'An empty or comment-only .gitignore does not protect the repository from generated artifacts.',
          suggestedFix: `Add ecosystem-appropriate ignore patterns for ${ctx.detection.primaryLabel} to .gitignore.`,
          scaffoldAvailable: false,
          pointsAwarded: 8,
          maxPoints: 20,
        };
      }

      return {
        ruleId: 'DEV-001',
        title: '.gitignore presence',
        category: 'maintenanceAutomation',
        severity: 'high',
        status: 'PASS',
        evidence: [`Found .gitignore (${gitignore.byteLength} bytes).`],
        location: '.gitignore',
        lineNumber: 1,
        explanation: '.gitignore is present to exclude generated files and local caches.',
        suggestedFix: 'Keep .gitignore aligned with any new build tools or IDE artifacts.',
        scaffoldAvailable: false,
        pointsAwarded: 20,
        maxPoints: 20,
      };
    },
  },
  {
    id: 'DEV-002',
    title: 'Tests directory or recognizable test setup',
    category: 'maintenanceAutomation',
    defaultSeverity: 'high',
    maxPoints: 25,
    evaluate(ctx: AuditContext): Finding {
      if (!ctx.detection.hasCodeProject) {
        return {
          ruleId: 'DEV-002',
          title: 'Tests directory or recognizable test setup',
          category: 'maintenanceAutomation',
          severity: 'info',
          status: 'NOT APPLICABLE',
          evidence: ['No code project detected; automated test suite check is marked not applicable.'],
          location: 'tests/',
          explanation: 'Test suite conventions apply when source code is present.',
          suggestedFix: 'No action needed for non-code repositories.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 25,
        };
      }

      const testDirs = ctx.snapshot.directories.filter((d) =>
        /(?:^|\/)(?:tests?|__tests__|spec|specs|src\/test|src\/androidtest)$/i.test(d)
      );
      const testFiles = ctx.snapshot.files.filter(isTestFilePath);
      const configEvidence = ctx.detection.testConfigEvidence;

      // Also treat Rust inline #[cfg(test)] in configEvidence as verified tests
      const hasInlineRustTests = configEvidence.some((e) => e.includes('#[cfg(test)]'));

      if (testFiles.length > 0 || hasInlineRustTests) {
        const evidenceList = [
          ...testDirs.slice(0, 3).map((d) => `Test directory: ${d}/`),
          ...testFiles.slice(0, 5).map((f) => `Test file: ${f}`),
          ...configEvidence.slice(0, 4),
        ];
        return {
          ruleId: 'DEV-002',
          title: 'Tests directory or recognizable test setup',
          category: 'maintenanceAutomation',
          severity: 'high',
          status: 'PASS',
          evidence: evidenceList,
          location: testFiles[0] ?? testDirs[0] ?? configEvidence[0] ?? 'tests/',
          explanation:
            'Recognizable automated test files or inline test modules were found. Note: RepoReady checks presence only and never runs test suites or asserts test quality.',
          suggestedFix: 'Document how contributors should run the test suite locally.',
          scaffoldAvailable: false,
          pointsAwarded: 25,
          maxPoints: 25,
        };
      }

      if (testDirs.length > 0 || configEvidence.length > 0) {
        return {
          ruleId: 'DEV-002',
          title: 'Tests directory or recognizable test setup',
          category: 'maintenanceAutomation',
          severity: 'medium',
          status: 'NEEDS REVIEW',
          evidence: [
            ...testDirs.map((d) => `Directory exists: ${d}/`),
            ...configEvidence,
            'No recognizable test files matching common naming patterns were detected in scanned directories.',
          ],
          location: testDirs[0] ?? 'tests/',
          explanation:
            'Project configuration or directory layout references tests, but RepoReady did not detect test files under scanned paths (they may use custom naming or reside in excluded directories).',
          suggestedFix:
            'Verify automated tests exist, confirm their naming/location, and document the test command for contributors.',
          scaffoldAvailable: false,
          pointsAwarded: 12,
          maxPoints: 25,
        };
      }

      return {
        ruleId: 'DEV-002',
        title: 'Tests directory or recognizable test setup',
        category: 'maintenanceAutomation',
        severity: 'high',
        status: 'MISSING',
        evidence: [
          `Detected ${ctx.detection.primaryLabel}, but found no test directories, test file patterns, or test runner configuration.`,
        ],
        location: 'tests/',
        explanation:
          'Automated tests give contributors confidence that changes do not break existing behavior.',
        suggestedFix: `Add automated tests using an idiomatic framework for ${ctx.detection.primaryLabel} and document how to run them.`,
        scaffoldAvailable: false,
        pointsAwarded: 0,
        maxPoints: 25,
      };
    },
  },
  {
    id: 'DEV-003',
    title: 'Continuous integration workflows',
    category: 'maintenanceAutomation',
    defaultSeverity: 'medium',
    maxPoints: 20,
    evaluate(ctx: AuditContext): Finding {
      const workflows = ctx.findFilesMatching((p) => {
        const lower = p.toLowerCase();
        return lower.startsWith('.github/workflows/') && (lower.endsWith('.yml') || lower.endsWith('.yaml'));
      });

      if (workflows.length === 0) {
        return {
          ruleId: 'DEV-003',
          title: 'Continuous integration workflows',
          category: 'maintenanceAutomation',
          severity: 'medium',
          status: 'MISSING',
          evidence: ['No YAML workflow files found under .github/workflows/.'],
          location: '.github/workflows/ci.yml',
          explanation:
            'CI workflows run checks automatically on pull requests so maintainers and contributors catch regressions early.',
          suggestedFix: `Add a read/build/test CI workflow under .github/workflows/ci.yml tailored for ${ctx.detection.primaryLabel}.`,
          scaffoldAvailable: true,
          templateId: 'ci_workflow',
          pointsAwarded: 0,
          maxPoints: 20,
        };
      }

      const invalidWorkflows = workflows.filter((w) => {
        const content = ctx.getTextFile(w)?.content ?? '';
        return !(/\bon\s*:/m.test(content) && /\bjobs\s*:/m.test(content));
      });

      if (invalidWorkflows.length > 0) {
        return {
          ruleId: 'DEV-003',
          title: 'Continuous integration workflows',
          category: 'maintenanceAutomation',
          severity: 'medium',
          status: 'NEEDS REVIEW',
          evidence: invalidWorkflows.map(
            (w) => `${w} is missing expected "on:" or "jobs:" workflow keys.`
          ),
          location: invalidWorkflows[0]!,
          lineNumber: 1,
          explanation: 'Workflow file exists under .github/workflows/ but may be incomplete.',
          suggestedFix: `Inspect ${invalidWorkflows[0]} and confirm triggers and test jobs are valid.`,
          scaffoldAvailable: false,
          pointsAwarded: 10,
          maxPoints: 20,
        };
      }

      return {
        ruleId: 'DEV-003',
        title: 'Continuous integration workflows',
        category: 'maintenanceAutomation',
        severity: 'medium',
        status: 'PASS',
        evidence: workflows.map((w) => `Found workflow: ${w}`),
        location: workflows[0]!,
        lineNumber: 1,
        explanation: 'GitHub Actions workflow files are present under .github/workflows/.',
        suggestedFix: 'Ensure CI runs lint, typecheck, and test steps on pull requests.',
        scaffoldAvailable: false,
        pointsAwarded: 20,
        maxPoints: 20,
      };
    },
  },
  {
    id: 'DEV-004',
    title: 'CHANGELOG.md (recommended)',
    category: 'maintenanceAutomation',
    defaultSeverity: 'low',
    maxPoints: 10,
    evaluate(ctx: AuditContext): Finding {
      const changelogs = findMatchingFiles(ctx, ['CHANGELOG.md', 'CHANGES.md', 'HISTORY.md']);
      if (changelogs.length === 0) {
        return {
          ruleId: 'DEV-004',
          title: 'CHANGELOG.md (recommended)',
          category: 'maintenanceAutomation',
          severity: 'low',
          status: 'MISSING',
          evidence: ['Checked CHANGELOG.md, CHANGES.md, HISTORY.md — none found.'],
          location: 'CHANGELOG.md',
          explanation:
            'A changelog documents notable changes across releases, though early-stage prototypes may adopt one once versioning starts.',
          suggestedFix: 'Add CHANGELOG.md (e.g., following Keep a Changelog format) when cutting releases.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 10,
        };
      }

      const primary = changelogs[0]!;
      if (!hasSubstantiveText(primary.content, 25)) {
        return {
          ruleId: 'DEV-004',
          title: 'CHANGELOG.md (recommended)',
          category: 'maintenanceAutomation',
          severity: 'low',
          status: 'NEEDS REVIEW',
          evidence: [`Found ${primary.relativePath}, but content is minimal.`],
          location: primary.relativePath,
          lineNumber: 1,
          explanation: 'Changelog exists but has minimal release history or unreleased notes.',
          suggestedFix: `Document notable changes under an Unreleased or versioned section in ${primary.relativePath}.`,
          scaffoldAvailable: false,
          pointsAwarded: 5,
          maxPoints: 10,
        };
      }

      return {
        ruleId: 'DEV-004',
        title: 'CHANGELOG.md (recommended)',
        category: 'maintenanceAutomation',
        severity: 'low',
        status: 'PASS',
        evidence: [`Found ${primary.relativePath} (${primary.byteLength} bytes).`],
        location: primary.relativePath,
        lineNumber: 1,
        explanation: 'Release history is tracked in a changelog file.',
        suggestedFix: 'Update changelog entries as part of release preparation.',
        scaffoldAvailable: false,
        pointsAwarded: 10,
        maxPoints: 10,
      };
    },
  },
  {
    id: 'DEV-005',
    title: 'Dependency lockfile (ecosystem-aware)',
    category: 'maintenanceAutomation',
    defaultSeverity: 'low',
    maxPoints: 10,
    evaluate(ctx: AuditContext): Finding {
      const primary = ctx.detection.primaryEcosystem;
      const candidates = getLockfileCandidates(primary);

      if (candidates.length === 0) {
        return {
          ruleId: 'DEV-005',
          title: 'Dependency lockfile (ecosystem-aware)',
          category: 'maintenanceAutomation',
          severity: 'info',
          status: 'NOT APPLICABLE',
          evidence: [`Lockfiles are not universally standardized for ${ctx.detection.primaryLabel}.`],
          location: '.',
          explanation: 'Not all ecosystems rely on a single standard root lockfile.',
          suggestedFix: 'No lockfile action required for this project type.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 10,
        };
      }

      // For Node.js, only require lockfile if package.json exists and declares dependencies
      if (primary === 'node-ts') {
        const pkg = ctx.findFileExactOrCaseInsensitive('package.json');
        if (!pkg) {
          return {
            ruleId: 'DEV-005',
            title: 'Dependency lockfile (ecosystem-aware)',
            category: 'maintenanceAutomation',
            severity: 'info',
            status: 'NOT APPLICABLE',
            evidence: ['No package.json manifest found to anchor a Node.js lockfile.'],
            location: 'package-lock.json',
            explanation: 'Lockfile checks apply when a package manifest declares dependencies.',
            suggestedFix: 'Add package.json before generating a lockfile.',
            scaffoldAvailable: false,
            pointsAwarded: 0,
            maxPoints: 10,
          };
        }
        try {
          const parsed = JSON.parse(pkg.content) as Record<string, unknown>;
          const deps = parsed['dependencies'] as Record<string, unknown> | undefined;
          const devDeps = parsed['devDependencies'] as Record<string, unknown> | undefined;
          if (
            (!deps || Object.keys(deps).length === 0) &&
            (!devDeps || Object.keys(devDeps).length === 0)
          ) {
            return {
              ruleId: 'DEV-005',
              title: 'Dependency lockfile (ecosystem-aware)',
              category: 'maintenanceAutomation',
              severity: 'info',
              status: 'NOT APPLICABLE',
              evidence: ['package.json declares zero dependencies or devDependencies.'],
              location: 'package-lock.json',
              explanation: 'A dependency lockfile is unnecessary when no dependencies are declared.',
              suggestedFix: 'No action needed unless dependencies are added.',
              scaffoldAvailable: false,
              pointsAwarded: 0,
              maxPoints: 10,
            };
          }
        } catch {
          // Malformed JSON handled passively
        }
      }

      // Gradle / Maven / .NET lockfiles are optional unless explicitly present
      if (primary === 'java' || primary === 'kotlin-android' || primary === 'dotnet') {
        const matches = findExistingFilePaths(ctx, candidates);
        if (matches.length > 0) {
          return {
            ruleId: 'DEV-005',
            title: 'Dependency lockfile (ecosystem-aware)',
            category: 'maintenanceAutomation',
            severity: 'low',
            status: 'PASS',
            evidence: [`Found ${matches[0]!}.`],
            location: matches[0]!,
            explanation: 'Optional dependency lock/verification metadata is present.',
            suggestedFix: 'Keep dependency verification updated when upgrading dependencies.',
            scaffoldAvailable: false,
            pointsAwarded: 10,
            maxPoints: 10,
          };
        }
        return {
          ruleId: 'DEV-005',
          title: 'Dependency lockfile (ecosystem-aware)',
          category: 'maintenanceAutomation',
          severity: 'info',
          status: 'NOT APPLICABLE',
          evidence: [`Lockfiles (${candidates.join(', ')}) are optional in ${ctx.detection.primaryLabel}.`],
          location: candidates[0]!,
          explanation: `${ctx.detection.primaryLabel} builds commonly use declared dependency versions without committing a separate lockfile.`,
          suggestedFix: 'Optionally enable dependency locking or verification if reproducible builds require it.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 10,
        };
      }

      const found = findExistingFilePaths(ctx, candidates);
      if (found.length > 0) {
        return {
          ruleId: 'DEV-005',
          title: 'Dependency lockfile (ecosystem-aware)',
          category: 'maintenanceAutomation',
          severity: 'low',
          status: 'PASS',
          evidence: [`Found lockfile: ${found[0]!}.`],
          location: found[0]!,
          explanation: 'A lockfile helps contributors reproduce the exact dependency graph tested in CI.',
          suggestedFix: 'Keep the lockfile updated in sync with manifest dependency changes.',
          scaffoldAvailable: false,
          pointsAwarded: 10,
          maxPoints: 10,
        };
      }

      // Rust/Dart/Python libraries intentionally sometimes omit lockfiles -> NEEDS REVIEW instead of hard failure
      if (primary === 'rust' || primary === 'flutter-dart' || primary === 'python') {
        return {
          ruleId: 'DEV-005',
          title: 'Dependency lockfile (ecosystem-aware)',
          category: 'maintenanceAutomation',
          severity: 'low',
          status: 'NEEDS REVIEW',
          evidence: [`No lockfile (${candidates.join(', ')}) found for ${ctx.detection.primaryLabel}.`],
          location: candidates[0]!,
          explanation:
            'Applications usually commit lockfiles for reproducible builds, whereas reusable libraries often omit them intentionally. Review whether your project should commit one.',
          suggestedFix: `If this is an application or reproducible CLI, generate and commit a lockfile (${candidates[0]}).`,
          scaffoldAvailable: false,
          pointsAwarded: 5,
          maxPoints: 10,
        };
      }

      return {
        ruleId: 'DEV-005',
        title: 'Dependency lockfile (ecosystem-aware)',
        category: 'maintenanceAutomation',
        severity: 'low',
        status: 'MISSING',
        evidence: [`Expected one of [${candidates.join(', ')}] for ${ctx.detection.primaryLabel}; none found.`],
        location: candidates[0]!,
        explanation: 'A dependency lockfile helps ensure consistent installs across contributor machines and CI.',
        suggestedFix: `Generate a lockfile locally with your package manager (e.g., ${candidates[0]}) after reviewing dependencies.`,
        scaffoldAvailable: false,
        pointsAwarded: 0,
        maxPoints: 10,
      };
    },
  },
  {
    id: 'DEV-006',
    title: 'Project configuration manifest',
    category: 'maintenanceAutomation',
    defaultSeverity: 'medium',
    maxPoints: 15,
    evaluate(ctx: AuditContext): Finding {
      if (!ctx.detection.hasCodeProject) {
        return {
          ruleId: 'DEV-006',
          title: 'Project configuration manifest',
          category: 'maintenanceAutomation',
          severity: 'info',
          status: 'NOT APPLICABLE',
          evidence: ['No language-specific source files detected.'],
          location: '.',
          explanation: 'Language manifests apply when source code is present.',
          suggestedFix: 'No action needed for non-code repositories.',
          scaffoldAvailable: false,
          pointsAwarded: 0,
          maxPoints: 15,
        };
      }

      const { found, expected } = hasManifestForEcosystem(ctx, ctx.detection.primaryEcosystem);
      if (found.length > 0) {
        return {
          ruleId: 'DEV-006',
          title: 'Project configuration manifest',
          category: 'maintenanceAutomation',
          severity: 'medium',
          status: 'PASS',
          evidence: found.map((f) => `Found project config: ${f}`),
          location: found[0]!,
          lineNumber: 1,
          explanation: `Standard project configuration manifest (${expected}) is present for ${ctx.detection.primaryLabel}.`,
          suggestedFix: 'Ensure build and dependency metadata remains accurate.',
          scaffoldAvailable: false,
          pointsAwarded: 15,
          maxPoints: 15,
        };
      }

      return {
        ruleId: 'DEV-006',
        title: 'Project configuration manifest',
        category: 'maintenanceAutomation',
        severity: 'medium',
        status: 'NEEDS REVIEW',
        evidence: [
          `Detected ${ctx.detection.primaryLabel} source files without standard manifest (${expected}).`,
        ],
        location: expected.split('/')[0]!.trim(),
        explanation:
          'Source files exist without a recognized build or package manifest, making dependency and build setup harder for contributors.',
        suggestedFix: `Add an appropriate project configuration file (${expected}) or document build steps explicitly.`,
        scaffoldAvailable: false,
        pointsAwarded: 5,
        maxPoints: 15,
      };
    },
  },
];
