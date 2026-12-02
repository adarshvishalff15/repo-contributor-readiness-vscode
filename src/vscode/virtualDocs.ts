import * as vscode from 'vscode';

export const REPORT_URI_SCHEME = 'repoready-report';
export const PREVIEW_URI_SCHEME = 'repoready-preview';

export class RepoReadyReportProvider implements vscode.TextDocumentContentProvider {
  private readonly emitter = new vscode.EventEmitter<vscode.Uri>();
  readonly onDidChange = this.emitter.event;
  private latestMarkdown = '# RepoReady Audit Report\n\nRun **RepoReady: Audit Workspace** to generate a report.\n';

  readonly reportUri = vscode.Uri.parse(`${REPORT_URI_SCHEME}:/RepoReady-Audit-Report.md`);

  setReportContent(markdown: string): void {
    this.latestMarkdown = markdown;
    this.emitter.fire(this.reportUri);
  }

  provideTextDocumentContent(): string {
    return this.latestMarkdown;
  }

  dispose(): void {
    this.emitter.dispose();
  }
}

export class RepoReadyPreviewProvider implements vscode.TextDocumentContentProvider {
  private readonly emitter = new vscode.EventEmitter<vscode.Uri>();
  readonly onDidChange = this.emitter.event;
  private readonly previews = new Map<string, string>();

  setPreview(workspaceFolderKey: string, relativePath: string, content: string): vscode.Uri {
    const cleanRel = relativePath.replace(/^\/+/, '');
    const uri = vscode.Uri.from({
      scheme: PREVIEW_URI_SCHEME,
      authority: encodeURIComponent(workspaceFolderKey),
      path: `/${cleanRel}`,
    });
    this.previews.set(uri.toString(), content);
    this.emitter.fire(uri);
    return uri;
  }

  provideTextDocumentContent(uri: vscode.Uri): string {
    return (
      this.previews.get(uri.toString()) ??
      '// Preview content expired or unavailable. Re-run RepoReady: Generate Missing Files.'
    );
  }

  dispose(): void {
    this.emitter.dispose();
    this.previews.clear();
  }
}
