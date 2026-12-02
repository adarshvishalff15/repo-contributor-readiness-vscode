import {
  AuditConfig,
  DirectoryEntry,
  TextFileRecord,
  UnignoredCandidate,
  VirtualFileSystem,
  WorkspaceSnapshot,
} from './types';

const INTERESTING_ROOT_AND_COMMUNITY_NAMES = new Set([
  'readme',
  'readme.md',
  'readme.markdown',
  'readme.rst',
  'readme.txt',
  'license',
  'license.txt',
  'license.md',
  'licence',
  'licence.txt',
  'licence.md',
  'copying',
  'copying.txt',
  'contributing',
  'contributing.md',
  'code_of_conduct.md',
  'security.md',
  'support.md',
  'accessibility.md',
  'changelog',
  'changelog.md',
  'changes.md',
  'history.md',
  '.gitignore',
  'pull_request_template.md',
  'package.json',
  'tsconfig.json',
  'pyproject.toml',
  'setup.py',
  'setup.cfg',
  'requirements.txt',
  'pipfile',
  'pom.xml',
  'build.gradle',
  'build.gradle.kts',
  'settings.gradle',
  'settings.gradle.kts',
  'gradle.properties',
  'cargo.toml',
  'go.mod',
  'pubspec.yaml',
  'cmakelists.txt',
  'meson.build',
  'makefile',
  'directory.build.props',
  'global.json',
  '.env.example',
  'pytest.ini',
  'tox.ini',
  '.eslintrc',
  '.eslintrc.json',
  'eslint.config.js',
  'eslint.config.mjs',
  'vitest.config.ts',
  'jest.config.js',
  'jest.config.ts',
]);

function normalizePath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
}

function joinRelative(parent: string, child: string): string {
  return parent ? `${parent}/${child}` : child;
}

function shouldReadFileContent(relativePath: string): boolean {
  const normalized = normalizePath(relativePath);
  const lower = normalized.toLowerCase();
  const baseName = lower.split('/').pop() ?? lower;

  if (INTERESTING_ROOT_AND_COMMUNITY_NAMES.has(baseName)) {
    return true;
  }

  if (
    lower.startsWith('.github/') ||
    lower.startsWith('docs/') && (baseName.endsWith('.md') || baseName.endsWith('.yml') || baseName.endsWith('.yaml'))
  ) {
    return (
      baseName.endsWith('.md') ||
      baseName.endsWith('.yml') ||
      baseName.endsWith('.yaml') ||
      baseName.endsWith('.txt')
    );
  }

  if (
    baseName.endsWith('.csproj') ||
    baseName.endsWith('.fsproj') ||
    baseName.endsWith('.vbproj') ||
    baseName.endsWith('.sln') ||
    baseName === 'androidmanifest.xml' ||
    baseName === 'build.gradle' ||
    baseName === 'build.gradle.kts' ||
    baseName === 'cmakelists.txt' ||
    baseName === 'cargo.toml' ||
    baseName === 'pyproject.toml' ||
    baseName === 'package.json'
  ) {
    return true;
  }

  // Read small Rust files up to a reasonable count for inline #[cfg(test)] detection
  if (baseName.endsWith('.rs')) {
    return true;
  }

  return false;
}

export class WorkspaceDiscovery {
  async discover(
    fs: VirtualFileSystem,
    workspaceName: string,
    workspaceUri: string,
    config: AuditConfig
  ): Promise<WorkspaceSnapshot> {
    const excludedSet = new Set(config.excludedDirectories.map((d) => d.toLowerCase()));
    const files: string[] = [];
    const directories: string[] = [];
    const excludedEncountered: UnignoredCandidate[] = [];
    const textFiles = new Map<string, TextFileRecord>();
    const readErrors: string[] = [];

    let inspectedEntries = 0;
    let truncatedScan = false;
    let rustFilesRead = 0;

    interface QueueItem {
      relativePath: string;
      depth: number;
    }

    const queue: QueueItem[] = [{ relativePath: '', depth: 0 }];

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current.depth > config.maxDepth) {
        continue;
      }

      let entries: DirectoryEntry[];
      try {
        entries = await fs.readDirectory(current.relativePath);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        readErrors.push(`Failed to read directory "${current.relativePath || '.'}": ${message}`);
        continue;
      }

      // Deterministic ordering across platforms and virtual filesystems
      entries.sort((a, b) => a.name.localeCompare(b.name));

      for (const entry of entries) {
        inspectedEntries++;
        if (inspectedEntries > config.maxDirectoryEntries) {
          truncatedScan = true;
          break;
        }

        const relPath = joinRelative(current.relativePath, entry.name);
        const lowerName = entry.name.toLowerCase();

        if (entry.type === 'directory') {
          if (excludedSet.has(lowerName)) {
            if (lowerName !== '.git') {
              excludedEncountered.push({
                relativePath: relPath,
                directoryName: entry.name,
              });
            }
            continue;
          }
          directories.push(relPath);
          queue.push({ relativePath: relPath, depth: current.depth + 1 });
        } else if (entry.type === 'file') {
          files.push(relPath);
          const isRustFile = lowerName.endsWith('.rs');
          if (shouldReadFileContent(relPath) && (!isRustFile || rustFilesRead < 30)) {
            if (isRustFile) {
              rustFilesRead++;
            }
            try {
              const result = await fs.readFileText(relPath, config.maxFileReadBytes);
              textFiles.set(relPath.toLowerCase(), {
                relativePath: relPath,
                content: result.content,
                truncated: result.truncated,
                byteLength: result.byteLength,
              });
            } catch (err) {
              const message = err instanceof Error ? err.message : String(err);
              readErrors.push(`Failed to read file "${relPath}": ${message}`);
            }
          }
        }
      }

      if (truncatedScan) {
        break;
      }
    }

    return {
      workspaceName,
      workspaceUri,
      files,
      directories,
      excludedEncountered,
      textFiles,
      truncatedScan,
      inspectedEntries,
      readErrors,
    };
  }
}
