import { describe, expect, it } from 'vitest';
import { DEFAULT_AUDIT_CONFIG } from '../../core/constants';
import { WorkspaceDiscovery } from '../../core/discovery';
import { MemoryFileSystem } from '../helpers/memoryFs';

describe('WorkspaceDiscovery', () => {
  it('excludes node_modules, dist, build, coverage, vendor, and .git without descending into them', async () => {
    const fs = new MemoryFileSystem({
      'README.md': '# Sample\n\nProject description.',
      'node_modules/pkg/index.js': 'module.exports = 1;',
      'node_modules/pkg/README.md': '# Nested dependency readme',
      'dist/bundle.js': 'console.log(1);',
      'build/output.txt': 'ok',
      'coverage/lcov.info': 'TN:',
      'vendor/lib/mod.go': 'package mod',
      '.git/HEAD': 'ref: refs/heads/main',
      'src/main.ts': 'export const x = 1;',
    });

    const discovery = new WorkspaceDiscovery();
    const snapshot = await discovery.discover(
      fs,
      'sample-repo',
      'file:///sample-repo',
      DEFAULT_AUDIT_CONFIG
    );

    expect(snapshot.files).toContain('README.md');
    expect(snapshot.files).toContain('src/main.ts');
    expect(snapshot.files.some((f) => f.includes('node_modules'))).toBe(false);
    expect(snapshot.files.some((f) => f.includes('dist/'))).toBe(false);
    expect(snapshot.files.some((f) => f.includes('coverage/'))).toBe(false);
    expect(snapshot.files.some((f) => f.includes('vendor/'))).toBe(false);
    expect(snapshot.files.some((f) => f.includes('.git/'))).toBe(false);

    // Tracks encountered generated directories (except .git) for unignored build-output hygiene checks
    const excludedNames = snapshot.excludedEncountered.map((e) => e.directoryName);
    expect(excludedNames).toEqual(
      expect.arrayContaining(['node_modules', 'dist', 'build', 'coverage', 'vendor'])
    );
    expect(excludedNames).not.toContain('.git');
  });

  it('truncates cleanly when maxDirectoryEntries is reached', async () => {
    const files: Record<string, string> = {};
    for (let i = 0; i < 30; i++) {
      files[`src/file_${i}.ts`] = `export const n${i} = ${i};`;
    }
    const fs = new MemoryFileSystem(files);
    const discovery = new WorkspaceDiscovery();
    const snapshot = await discovery.discover(fs, 'big-repo', 'file:///big', {
      ...DEFAULT_AUDIT_CONFIG,
      maxDirectoryEntries: 10,
    });

    expect(snapshot.truncatedScan).toBe(true);
    expect(snapshot.inspectedEntries).toBeGreaterThanOrEqual(10);
  });

  it('records read errors without crashing when directories or files fail to read', async () => {
    const fs = new MemoryFileSystem({
      'README.md': '# Hello',
      'docs/guide.md': 'Guide text',
    });
    fs.failingReadDirs.add('docs');
    fs.failingReadFiles.add('README.md');

    const discovery = new WorkspaceDiscovery();
    const snapshot = await discovery.discover(
      fs,
      'error-repo',
      'file:///err',
      DEFAULT_AUDIT_CONFIG
    );

    expect(snapshot.readErrors.length).toBe(2);
    expect(snapshot.readErrors.join('\n')).toContain('docs');
    expect(snapshot.readErrors.join('\n')).toContain('README.md');
  });
});
