import * as vscode from 'vscode';
import { readExtensionSettings } from './config';

const WATCH_GLOB =
  '**/{README*,LICENSE*,COPYING*,CONTRIBUTING*,CODE_OF_CONDUCT*,SECURITY*,SUPPORT*,ACCESSIBILITY*,CHANGELOG*,.gitignore,package.json,tsconfig.json,pyproject.toml,setup.py,requirements.txt,pom.xml,build.gradle,build.gradle.kts,Cargo.toml,go.mod,pubspec.yaml,CMakeLists.txt,Makefile,*.csproj,*.sln,PULL_REQUEST_TEMPLATE.md,.github/**}';

export class RepoReadyWatcherManager implements vscode.Disposable {
  private watcher: vscode.FileSystemWatcher | undefined;
  private debounceHandle: ReturnType<typeof setTimeout> | undefined;
  private readonly disposables: vscode.Disposable[] = [];

  constructor(private readonly onRefreshNeeded: () => Promise<void>) {}

  start(): void {
    this.watcher = vscode.workspace.createFileSystemWatcher(WATCH_GLOB);
    this.disposables.push(
      this.watcher,
      this.watcher.onDidCreate((uri) => this.handleUriEvent(uri)),
      this.watcher.onDidChange((uri) => this.handleUriEvent(uri)),
      this.watcher.onDidDelete((uri) => this.handleUriEvent(uri)),
      vscode.workspace.onDidChangeWorkspaceFolders(() => this.scheduleRefresh()),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration('repoready')) {
          this.scheduleRefresh();
        }
      })
    );
  }

  private handleUriEvent(uri: vscode.Uri): void {
    const settings = readExtensionSettings(uri);
    if (!settings.autoRefreshOnFileChange) {
      return;
    }

    const excluded = settings.auditConfig.excludedDirectories ?? [];
    const segments = uri.path.toLowerCase().split('/');
    if (excluded.some((dir) => segments.includes(dir.toLowerCase()))) {
      return;
    }

    this.scheduleRefresh();
  }

  private scheduleRefresh(): void {
    if (this.debounceHandle) {
      clearTimeout(this.debounceHandle);
    }
    this.debounceHandle = setTimeout(() => {
      this.debounceHandle = undefined;
      void this.onRefreshNeeded();
    }, 800);
  }

  dispose(): void {
    if (this.debounceHandle) {
      clearTimeout(this.debounceHandle);
      this.debounceHandle = undefined;
    }
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}
