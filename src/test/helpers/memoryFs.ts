import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { DirectoryEntry, FileStat, TextFileContent, VirtualFileSystem } from '../../core/types';

function normalizeRel(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
}

export class MemoryFileSystem implements VirtualFileSystem {
  private readonly files = new Map<string, string>();
  public readonly writtenPaths: string[] = [];
  public readOnly = false;
  public readonly failingReadDirs = new Set<string>();
  public readonly failingReadFiles = new Set<string>();

  constructor(initialFiles: Record<string, string> = {}) {
    for (const [k, v] of Object.entries(initialFiles)) {
      this.files.set(normalizeRel(k), v);
    }
  }

  getFile(relativePath: string): string | undefined {
    return this.files.get(normalizeRel(relativePath));
  }

  async readDirectory(relativePath: string): Promise<DirectoryEntry[]> {
    const norm = normalizeRel(relativePath);
    if (this.failingReadDirs.has(norm)) {
      throw new Error(`Simulated EACCES reading directory "${norm || '.'}"`);
    }

    const prefix = norm ? `${norm}/` : '';
    const children = new Map<string, DirectoryEntry['type']>();

    for (const filePath of this.files.keys()) {
      if (!filePath.startsWith(prefix)) {
        continue;
      }
      const rest = filePath.slice(prefix.length);
      if (!rest) {
        continue;
      }
      const slashIdx = rest.indexOf('/');
      if (slashIdx === -1) {
        children.set(rest, 'file');
      } else {
        const dirName = rest.slice(0, slashIdx);
        children.set(dirName, 'directory');
      }
    }

    return Array.from(children.entries()).map(([name, type]) => ({ name, type }));
  }

  async readFileText(relativePath: string, maxBytes = 262144): Promise<TextFileContent> {
    const norm = normalizeRel(relativePath);
    if (this.failingReadFiles.has(norm)) {
      throw new Error(`Simulated EIO reading file "${norm}"`);
    }
    const content = this.files.get(norm);
    if (content === undefined) {
      throw new Error(`ENOENT: file not found "${norm}"`);
    }
    const buf = Buffer.from(content, 'utf8');
    const truncated = buf.byteLength > maxBytes;
    const sliced = truncated ? buf.subarray(0, maxBytes).toString('utf8') : content;
    return {
      content: sliced,
      truncated,
      byteLength: buf.byteLength,
    };
  }

  async exists(relativePath: string): Promise<boolean> {
    const s = await this.stat(relativePath);
    return s !== undefined;
  }

  async stat(relativePath: string): Promise<FileStat | undefined> {
    const norm = normalizeRel(relativePath);
    if (this.files.has(norm)) {
      return {
        type: 'file',
        size: Buffer.byteLength(this.files.get(norm)!, 'utf8'),
      };
    }
    const prefix = norm ? `${norm}/` : '';
    for (const key of this.files.keys()) {
      if (norm === '' || key.startsWith(prefix)) {
        return { type: 'directory', size: 0 };
      }
    }
    return undefined;
  }

  async writeFile(relativePath: string, content: string): Promise<void> {
    if (this.readOnly) {
      throw new Error('EROFS: read-only workspace');
    }
    const norm = normalizeRel(relativePath);
    this.files.set(norm, content);
    this.writtenPaths.push(norm);
  }
}

export class DiskReadOnlyFixtureFs implements VirtualFileSystem {
  constructor(private readonly rootDir: string) {}

  private resolveSafe(relativePath: string): string {
    const norm = normalizeRel(relativePath);
    const resolved = path.resolve(this.rootDir, norm);
    const rootResolved = path.resolve(this.rootDir);
    if (resolved !== rootResolved && !resolved.startsWith(rootResolved + path.sep)) {
      throw new Error(`Path traversal rejected: "${relativePath}"`);
    }
    return resolved;
  }

  async readDirectory(relativePath: string): Promise<DirectoryEntry[]> {
    const dir = this.resolveSafe(relativePath);
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries.map((e) => ({
      name: e.name,
      type: e.isDirectory() ? 'directory' : e.isFile() ? 'file' : e.isSymbolicLink() ? 'symlink' : 'unknown',
    }));
  }

  async readFileText(relativePath: string, maxBytes = 262144): Promise<TextFileContent> {
    const file = this.resolveSafe(relativePath);
    const buf = await fs.readFile(file);
    const truncated = buf.byteLength > maxBytes;
    const content = truncated ? buf.subarray(0, maxBytes).toString('utf8') : buf.toString('utf8');
    return {
      content,
      truncated,
      byteLength: buf.byteLength,
    };
  }

  async exists(relativePath: string): Promise<boolean> {
    return (await this.stat(relativePath)) !== undefined;
  }

  async stat(relativePath: string): Promise<FileStat | undefined> {
    try {
      const s = await fs.stat(this.resolveSafe(relativePath));
      return {
        type: s.isDirectory() ? 'directory' : s.isFile() ? 'file' : 'unknown',
        size: s.size,
      };
    } catch {
      return undefined;
    }
  }

  async writeFile(): Promise<void> {
    throw new Error('DiskReadOnlyFixtureFs does not permit writes to checked-in fixtures.');
  }
}
