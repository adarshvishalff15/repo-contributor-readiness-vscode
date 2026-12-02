import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_AUDIT_CONFIG } from '../../core/constants';
import { WorkspaceDiscovery } from '../../core/discovery';
import { ProjectDetector } from '../../core/projectDetector';
import { DiskReadOnlyFixtureFs, MemoryFileSystem } from '../helpers/memoryFs';

const FIXTURES_DIR = path.resolve(__dirname, '../fixtures');

async function detectFromFiles(files: Record<string, string>) {
  const fs = new MemoryFileSystem(files);
  const snapshot = await new WorkspaceDiscovery().discover(
    fs,
    'test-repo',
    'file:///test-repo',
    DEFAULT_AUDIT_CONFIG
  );
  return new ProjectDetector().detect(snapshot);
}

describe('ProjectDetector', () => {
  it('detects all 10 supported ecosystems accurately', async () => {
    expect((await detectFromFiles({ 'package.json': '{"name":"a"}' })).primaryEcosystem).toBe('node-ts');
    expect((await detectFromFiles({ 'pyproject.toml': '[project]\nname="p"' })).primaryEcosystem).toBe('python');
    expect((await detectFromFiles({ 'pom.xml': '<project/>' })).primaryEcosystem).toBe('java');
    expect(
      (
        await detectFromFiles({
          'app/src/main/AndroidManifest.xml': '<manifest/>',
          'app/build.gradle.kts': 'plugins { id("com.android.application") }',
          'app/src/main/kotlin/Main.kt': 'class Main',
        })
      ).primaryEcosystem
    ).toBe('kotlin-android');
    expect(
      (await detectFromFiles({ 'CMakeLists.txt': 'project(hello)', 'src/main.cpp': 'int main(){}' })).primaryEcosystem
    ).toBe('cpp');
    expect((await detectFromFiles({ 'Cargo.toml': '[package]\nname="r"', 'src/main.rs': 'fn main(){}' })).primaryEcosystem).toBe('rust');
    expect((await detectFromFiles({ 'go.mod': 'module example.com/app', 'main.go': 'package main' })).primaryEcosystem).toBe('go');
    expect((await detectFromFiles({ 'App.csproj': '<Project Sdk="Microsoft.NET.Sdk"/>', 'Program.cs': 'class P {}' })).primaryEcosystem).toBe('dotnet');
    expect((await detectFromFiles({ 'pubspec.yaml': 'name: flutter_app', 'lib/main.dart': 'void main(){}' })).primaryEcosystem).toBe('flutter-dart');
    expect((await detectFromFiles({ 'README.md': '# Notes' })).primaryEcosystem).toBe('generic');
  });

  it('detects multi-ecosystem repositories and configuration/test signals passively', async () => {
    const result = await detectFromFiles({
      'package.json': JSON.stringify({
        name: 'polyglot',
        bin: { cli: './dist/cli.js' },
        scripts: { test: 'vitest run' },
        devDependencies: { vitest: '^4.0.0' },
      }),
      '.env.example': 'API_PORT=3000',
      'backend/requirements.txt': 'pytest==8.0.0',
      'backend/app.py': 'print("hi")',
    });

    const ids = result.detectedEcosystems.map((e) => e.ecosystem);
    expect(ids).toContain('node-ts');
    expect(ids).toContain('python');
    expect(result.hasConfigSurface).toBe(true);
    expect(result.hasTestSignals).toBe(true);
  });

  it('detects Android Kotlin fixture distinct from plain Java Gradle fixture', async () => {
    const discovery = new WorkspaceDiscovery();
    const detector = new ProjectDetector();

    const javaSnap = await discovery.discover(
      new DiskReadOnlyFixtureFs(path.join(FIXTURES_DIR, 'java-gradle')),
      'java-gradle',
      'file:///java-gradle',
      DEFAULT_AUDIT_CONFIG
    );
    const androidSnap = await discovery.discover(
      new DiskReadOnlyFixtureFs(path.join(FIXTURES_DIR, 'android-kotlin')),
      'android-kotlin',
      'file:///android-kotlin',
      DEFAULT_AUDIT_CONFIG
    );

    expect(detector.detect(javaSnap).primaryEcosystem).toBe('java');
    expect(detector.detect(androidSnap).primaryEcosystem).toBe('kotlin-android');
  });
});
