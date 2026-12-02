import * as vscode from 'vscode';
import { DirectoryEntry, FileStat, TextFileContent, VirtualFileSystem } from '../core/types';

const UTF8_DECODER = new TextDecoder('utf-8', { fatal: false });
const UTF8_ENCODER = new TextEncoder();

function splitSegments(relativePath: string): string[] {
  return relativePath
    .replace(/\\/g, '/')
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== '.');
}

function mapFileType(ft: vscode.FileType): DirectoryEntry['type'] {
  if ((ft & vscode.FileType.Directory) !== 0) {
    return 'directory';
  }
  if ((ft & vscode.FileType.File) !== 0) {
    return 'file';
  }
  if ((ft & vscode.FileType.SymbolicLink) !== 0) {
    return 'symlink';
  }
  return 'unknown';
}

export function resolveWorkspaceUri(rootUri: vscode.Uri, relativePath: string): vscode.Uri {
  const segments = splitSegments(relativePath);
  if (segments.length === 0) {
    return rootUri;
  }
  return vscode.Uri.joinPath(rootUri, ...segments);
}

/**
 * VirtualFileSystem implementation backed exclusively by `vscode.workspace.fs`.
 * Supports local, multi-root, and remote VS Code workspace URIs without assuming local fs paths.
 */
export class VscodeWorkspaceFileSystem implements VirtualFileSystem {
  constructor(private readonly rootUri: vscode.Uri) {}

  async readDirectory(relativePath: string): Promise<DirectoryEntry[]> {
    const uri = resolveWorkspaceUri(this.rootUri, relativePath);
    const entries = await vscode.workspace.fs.readDirectory(uri);
    return entries.map(([name, ft]) => ({
      name,
      type: mapFileType(ft),
    }));
  }

  async readFileText(relativePath: string, maxBytes = 262144): Promise<TextFileContent> {
    const uri = resolveWorkspaceUri(this.rootUri, relativePath);
    const raw = await vscode.workspace.fs.readFile(uri);
    const byteLength = raw.byteLength;
    const truncated = byteLength > maxBytes;
    const slice = truncated ? raw.subarray(0, maxBytes) : raw;
    return {
      content: UTF8_DECODER.decode(slice),
      truncated,
      byteLength,
    };
  }

  async exists(relativePath: string): Promise<boolean> {
    const stat = await this.stat(relativePath);
    return stat !== undefined;
  }

  async stat(relativePath: string): Promise<FileStat | undefined> {
    const uri = resolveWorkspaceUri(this.rootUri, relativePath);
    try {
      const s = await vscode.workspace.fs.stat(uri);
      return {
        type: mapFileType(s.type),
        size: s.size,
      };
    } catch {
      return undefined;
    }
  }

  async writeFile(relativePath: string, content: string): Promise<void> {
    const segments = splitSegments(relativePath);
    if (segments.length === 0) {
      throw new Error('Cannot write to workspace root without a file name.');
    }
    if (segments.some((seg) => seg === '..')) {
      throw new Error(`Unsafe relative path rejected: "${relativePath}".`);
    }

    if (segments.length > 1) {
      const parentUri = vscode.Uri.joinPath(this.rootUri, ...segments.slice(0, -1));
      await vscode.workspace.fs.createDirectory(parentUri);
    }

    const targetUri = vscode.Uri.joinPath(this.rootUri, ...segments);
    await vscode.workspace.fs.writeFile(targetUri, UTF8_ENCODER.encode(content));
  }
}
