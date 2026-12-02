import { ECOSYSTEM_LABELS } from './constants';
import {
  DetectionConfidence,
  EcosystemDetection,
  EcosystemType,
  ProjectDetectionResult,
  TextFileRecord,
  WorkspaceSnapshot,
} from './types';

function safeParseJson(content: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(content);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function getText(snapshot: WorkspaceSnapshot, relativePath: string): TextFileRecord | undefined {
  return snapshot.textFiles.get(relativePath.toLowerCase());
}

export class ProjectDetector {
  detect(snapshot: WorkspaceSnapshot): ProjectDetectionResult {
    const filesLower = snapshot.files.map((f) => f.toLowerCase());
    const hasExt = (exts: string[]): string[] =>
      snapshot.files.filter((f) => exts.some((ext) => f.toLowerCase().endsWith(ext)));

    const detections: Array<EcosystemDetection & { score: number }> = [];

    // 1. Kotlin / Android (check before plain Java so Android projects get tailored guidance)
    const androidEvidence: string[] = [];
    const manifestFiles = snapshot.files.filter((f) => f.toLowerCase().endsWith('androidmanifest.xml'));
    if (manifestFiles.length > 0) {
      androidEvidence.push(manifestFiles[0]!);
    }
    const gradleFiles = snapshot.files.filter((f) => {
      const base = f.toLowerCase().split('/').pop() ?? '';
      return base === 'build.gradle' || base === 'build.gradle.kts' || base === 'settings.gradle' || base === 'settings.gradle.kts';
    });
    const gradleProps = getText(snapshot, 'gradle.properties');
    let hasAndroidGradlePlugin = false;
    for (const gf of gradleFiles) {
      const text = getText(snapshot, gf)?.content ?? '';
      if (/com\.android\.(application|library)|android\s*\{/i.test(text)) {
        hasAndroidGradlePlugin = true;
        androidEvidence.push(`${gf} (Android plugin)`);
      }
    }
    if (gradleProps && /android\.useAndroidX|android\.enableJetifier/i.test(gradleProps.content)) {
      hasAndroidGradlePlugin = true;
      androidEvidence.push('gradle.properties (AndroidX)');
    }
    const ktFiles = hasExt(['.kt', '.kts']);
    if (manifestFiles.length > 0 || hasAndroidGradlePlugin || (ktFiles.length > 0 && gradleFiles.length > 0)) {
      if (ktFiles.length > 0) {
        androidEvidence.push(`${ktFiles.length} Kotlin file(s)`);
      }
      const confidence: DetectionConfidence =
        manifestFiles.length > 0 || hasAndroidGradlePlugin ? 'high' : 'medium';
      detections.push({
        ecosystem: 'kotlin-android',
        label: ECOSYSTEM_LABELS['kotlin-android'],
        confidence,
        evidence: androidEvidence,
        score: (manifestFiles.length > 0 ? 5 : 0) + (hasAndroidGradlePlugin ? 5 : 0) + Math.min(ktFiles.length, 3),
      });
    }

    // 2. Java / Gradle / Maven
    const javaEvidence: string[] = [];
    const hasPom = filesLower.includes('pom.xml');
    if (hasPom) {
      javaEvidence.push('pom.xml');
    }
    if (gradleFiles.length > 0 && !hasAndroidGradlePlugin) {
      javaEvidence.push(gradleFiles[0]!);
    }
    const javaFiles = hasExt(['.java']);
    if (javaFiles.length > 0) {
      javaEvidence.push(`${javaFiles.length} Java file(s)`);
    }
    if (hasPom || (gradleFiles.length > 0 && !hasAndroidGradlePlugin) || javaFiles.length > 0) {
      detections.push({
        ecosystem: 'java',
        label: ECOSYSTEM_LABELS.java,
        confidence: hasPom || gradleFiles.length > 0 ? 'high' : 'medium',
        evidence: javaEvidence,
        score: (hasPom ? 5 : 0) + (gradleFiles.length > 0 && !hasAndroidGradlePlugin ? 4 : 0) + Math.min(javaFiles.length, 3),
      });
    }

    // 3. Flutter / Dart
    const dartEvidence: string[] = [];
    const pubspec = getText(snapshot, 'pubspec.yaml');
    if (pubspec) {
      dartEvidence.push('pubspec.yaml');
    }
    const dartFiles = hasExt(['.dart']);
    if (dartFiles.length > 0) {
      dartEvidence.push(`${dartFiles.length} Dart file(s)`);
    }
    if (pubspec || dartFiles.length > 0) {
      detections.push({
        ecosystem: 'flutter-dart',
        label: ECOSYSTEM_LABELS['flutter-dart'],
        confidence: pubspec ? 'high' : 'medium',
        evidence: dartEvidence,
        score: (pubspec ? 6 : 0) + Math.min(dartFiles.length, 3),
      });
    }

    // 4. Node.js / TypeScript
    const nodeEvidence: string[] = [];
    const pkgJson = getText(snapshot, 'package.json');
    if (pkgJson) {
      nodeEvidence.push('package.json');
    }
    if (filesLower.includes('tsconfig.json')) {
      nodeEvidence.push('tsconfig.json');
    }
    const tsJsFiles = hasExt(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
    if (tsJsFiles.length > 0) {
      nodeEvidence.push(`${tsJsFiles.length} JS/TS file(s)`);
    }
    if (pkgJson || filesLower.includes('tsconfig.json') || tsJsFiles.length > 0) {
      detections.push({
        ecosystem: 'node-ts',
        label: ECOSYSTEM_LABELS['node-ts'],
        confidence: pkgJson ? 'high' : filesLower.includes('tsconfig.json') ? 'medium' : 'low',
        evidence: nodeEvidence,
        score: (pkgJson ? 6 : 0) + (filesLower.includes('tsconfig.json') ? 2 : 0) + Math.min(tsJsFiles.length, 3),
      });
    }

    // 5. Python
    const pythonEvidence: string[] = [];
    for (const marker of ['pyproject.toml', 'setup.py', 'setup.cfg', 'requirements.txt', 'pipfile']) {
      if (filesLower.includes(marker)) {
        pythonEvidence.push(marker);
      }
    }
    const pyFiles = hasExt(['.py']);
    if (pyFiles.length > 0) {
      pythonEvidence.push(`${pyFiles.length} Python file(s)`);
    }
    if (pythonEvidence.length > 0) {
      const hasStrongManifest =
        filesLower.includes('pyproject.toml') ||
        filesLower.includes('setup.py') ||
        filesLower.includes('requirements.txt');
      detections.push({
        ecosystem: 'python',
        label: ECOSYSTEM_LABELS.python,
        confidence: hasStrongManifest ? 'high' : 'medium',
        evidence: pythonEvidence,
        score: (hasStrongManifest ? 6 : 1) + Math.min(pyFiles.length, 3),
      });
    }

    // 6. Rust
    const rustEvidence: string[] = [];
    if (filesLower.includes('cargo.toml')) {
      rustEvidence.push('Cargo.toml');
    }
    const rsFiles = hasExt(['.rs']);
    if (rsFiles.length > 0) {
      rustEvidence.push(`${rsFiles.length} Rust file(s)`);
    }
    if (rustEvidence.length > 0) {
      detections.push({
        ecosystem: 'rust',
        label: ECOSYSTEM_LABELS.rust,
        confidence: filesLower.includes('cargo.toml') ? 'high' : 'medium',
        evidence: rustEvidence,
        score: (filesLower.includes('cargo.toml') ? 6 : 0) + Math.min(rsFiles.length, 3),
      });
    }

    // 7. Go
    const goEvidence: string[] = [];
    if (filesLower.includes('go.mod')) {
      goEvidence.push('go.mod');
    }
    const goFiles = hasExt(['.go']);
    if (goFiles.length > 0) {
      goEvidence.push(`${goFiles.length} Go file(s)`);
    }
    if (goEvidence.length > 0) {
      detections.push({
        ecosystem: 'go',
        label: ECOSYSTEM_LABELS.go,
        confidence: filesLower.includes('go.mod') ? 'high' : 'medium',
        evidence: goEvidence,
        score: (filesLower.includes('go.mod') ? 6 : 0) + Math.min(goFiles.length, 3),
      });
    }

    // 8. .NET
    const dotnetEvidence: string[] = [];
    const projFiles = snapshot.files.filter((f) => /\.(csproj|fsproj|vbproj|sln)$/i.test(f));
    if (projFiles.length > 0) {
      dotnetEvidence.push(projFiles[0]!);
    }
    const csFiles = hasExt(['.cs', '.fs']);
    if (csFiles.length > 0) {
      dotnetEvidence.push(`${csFiles.length} C#/F# file(s)`);
    }
    if (dotnetEvidence.length > 0) {
      detections.push({
        ecosystem: 'dotnet',
        label: ECOSYSTEM_LABELS.dotnet,
        confidence: projFiles.length > 0 ? 'high' : 'medium',
        evidence: dotnetEvidence,
        score: (projFiles.length > 0 ? 6 : 0) + Math.min(csFiles.length, 3),
      });
    }

    // 9. C / C++
    const cppEvidence: string[] = [];
    for (const marker of ['cmakelists.txt', 'meson.build', 'makefile']) {
      if (filesLower.includes(marker)) {
        cppEvidence.push(marker === 'cmakelists.txt' ? 'CMakeLists.txt' : marker);
      }
    }
    const cppFiles = hasExt(['.c', '.cc', '.cpp', '.cxx', '.h', '.hpp']);
    if (cppFiles.length > 0) {
      cppEvidence.push(`${cppFiles.length} C/C++ file(s)`);
    }
    const onlyGenericMakefile =
      cppEvidence.length === 1 && cppEvidence[0] === 'makefile' && cppFiles.length === 0;
    if (cppEvidence.length > 0 && !onlyGenericMakefile) {
      detections.push({
        ecosystem: 'cpp',
        label: ECOSYSTEM_LABELS.cpp,
        confidence:
          filesLower.includes('cmakelists.txt') || filesLower.includes('meson.build')
            ? 'high'
            : cppFiles.length > 0
              ? 'medium'
              : 'low',
        evidence: cppEvidence,
        score:
          (filesLower.includes('cmakelists.txt') || filesLower.includes('meson.build') ? 5 : 0) +
          Math.min(cppFiles.length, 3),
      });
    }

    detections.sort((a, b) => b.score - a.score);

    const detectedEcosystems: EcosystemDetection[] =
      detections.length > 0
        ? detections.map(({ score: _score, ...rest }) => rest)
        : [
            {
              ecosystem: 'generic',
              label: ECOSYSTEM_LABELS.generic,
              confidence: 'low',
              evidence: ['No language-specific manifest or source files detected'],
            },
          ];

    const primaryEcosystem: EcosystemType = detectedEcosystems[0]!.ecosystem;
    const primaryLabel = detectedEcosystems[0]!.label;
    const hasCodeProject = detections.length > 0;

    // Configuration surface detection (used to determine if README configuration instructions are relevant)
    const configEvidence: string[] = [];
    for (const f of snapshot.files) {
      const lower = f.toLowerCase();
      if (
        lower === '.env.example' ||
        lower === '.env.template' ||
        lower === 'appsettings.json' ||
        lower === 'config.yml' ||
        lower === 'config.yaml' ||
        lower.endsWith('.config.js') ||
        lower.endsWith('.config.ts') ||
        lower.endsWith('.config.mjs') ||
        lower === 'application.yml' ||
        lower === 'application.properties'
      ) {
        configEvidence.push(f);
      }
    }
    if (pkgJson) {
      const parsed = safeParseJson(pkgJson.content);
      const contributes = parsed?.['contributes'] as Record<string, unknown> | undefined;
      if (contributes && contributes['configuration']) {
        configEvidence.push('package.json (contributes.configuration)');
      }
      if (parsed?.['bin']) {
        configEvidence.push('package.json (bin CLI)');
      }
    }

    // Test configuration / framework detection (static inspection only — zero execution)
    const testConfigEvidence: string[] = [];
    if (pkgJson) {
      const parsed = safeParseJson(pkgJson.content);
      const scripts = parsed?.['scripts'] as Record<string, unknown> | undefined;
      const testScript = typeof scripts?.['test'] === 'string' ? scripts['test'] : '';
      if (testScript && !/no test specified/i.test(testScript)) {
        testConfigEvidence.push(`package.json scripts.test ("${testScript}")`);
      }
      const allDeps = {
        ...((parsed?.['dependencies'] as Record<string, unknown>) ?? {}),
        ...((parsed?.['devDependencies'] as Record<string, unknown>) ?? {}),
      };
      for (const dep of ['vitest', 'jest', 'mocha', 'ava', 'playwright', '@playwright/test', 'cypress', 'node:test']) {
        if (dep in allDeps) {
          testConfigEvidence.push(`package.json dependency: ${dep}`);
        }
      }
    }
    const pyproject = getText(snapshot, 'pyproject.toml');
    if (pyproject && /pytest|unittest|\[tool\.pytest/i.test(pyproject.content)) {
      testConfigEvidence.push('pyproject.toml (pytest/test configuration)');
    }
    if (filesLower.includes('pytest.ini') || filesLower.includes('tox.ini')) {
      testConfigEvidence.push(filesLower.includes('pytest.ini') ? 'pytest.ini' : 'tox.ini');
    }
    for (const gf of gradleFiles) {
      const content = getText(snapshot, gf)?.content ?? '';
      if (/junit|testImplementation|androidTestImplementation|useJUnitPlatform/i.test(content)) {
        testConfigEvidence.push(`${gf} (test dependency/task)`);
      }
    }
    const pom = getText(snapshot, 'pom.xml');
    if (pom && /junit|testng|maven-surefire-plugin/i.test(pom.content)) {
      testConfigEvidence.push('pom.xml (JUnit/Surefire)');
    }
    if (pubspec && /flutter_test|test:/i.test(pubspec.content)) {
      testConfigEvidence.push('pubspec.yaml (test/flutter_test)');
    }
    const cmake = getText(snapshot, 'cmakelists.txt');
    if (cmake && /enable_testing|add_test|gtest|catch2/i.test(cmake.content)) {
      testConfigEvidence.push('CMakeLists.txt (CTest/test configuration)');
    }
    const makefile = getText(snapshot, 'makefile');
    if (makefile && /^test\s*:/m.test(makefile.content)) {
      testConfigEvidence.push('Makefile (test target)');
    }
    for (const [key, rec] of snapshot.textFiles.entries()) {
      if (key.endsWith('.csproj') && /xunit|nunit|mstest|Microsoft\.NET\.Test\.Sdk/i.test(rec.content)) {
        testConfigEvidence.push(`${rec.relativePath} (.NET test SDK)`);
      }
      if (key.endsWith('.rs') && /#\[cfg\(test\)\]/i.test(rec.content)) {
        testConfigEvidence.push(`${rec.relativePath} (#[cfg(test)])`);
      }
    }

    return {
      primaryEcosystem,
      primaryLabel,
      detectedEcosystems,
      hasCodeProject,
      hasConfigSurface: configEvidence.length > 0,
      configEvidence,
      hasTestSignals: testConfigEvidence.length > 0,
      testConfigEvidence,
    };
  }
}
