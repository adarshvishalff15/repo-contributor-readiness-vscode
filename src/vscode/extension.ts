import * as vscode from 'vscode';
import { AuditEngine } from '../core/auditEngine';
import { SafeFileGenerator } from '../core/fileGenerator';
import { MarkdownReportExporter } from '../core/reportExporter';
import { TemplateRegistry } from '../core/templates';
import { AuditResult, Finding, LicenseChoiceId, TemplateId } from '../core/types';
import { RepoReadyCommandController } from './commands';
import { RepoReadyTreeDataProvider, RepoReadyTreeNode } from './treeDataProvider';
import {
  PREVIEW_URI_SCHEME,
  REPORT_URI_SCHEME,
  RepoReadyPreviewProvider,
  RepoReadyReportProvider,
} from './virtualDocs';
import { RepoReadyWatcherManager } from './watchers';

export interface RepoReadyExtensionApi {
  runAudit(showNotification?: boolean): Promise<AuditResult[]>;
  getLatestResults(): readonly AuditResult[];
  getReportMarkdown(): string;
  openTemplatePreview(
    templateId: TemplateId,
    licenseChoice?: LicenseChoiceId
  ): Promise<vscode.Uri | undefined>;
}

export function activate(context: vscode.ExtensionContext): RepoReadyExtensionApi {
  const auditEngine = new AuditEngine();
  const registry = new TemplateRegistry();
  const generator = new SafeFileGenerator(registry);
  const exporter = new MarkdownReportExporter();

  const treeProvider = new RepoReadyTreeDataProvider();
  const reportProvider = new RepoReadyReportProvider();
  const previewProvider = new RepoReadyPreviewProvider();

  const statusBarItem = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Left,
    50
  );
  statusBarItem.command = 'repoready.openAuditReport';
  statusBarItem.text = '$(checklist) RepoReady';
  statusBarItem.tooltip = 'Run or view RepoReady contributor readiness audit';
  statusBarItem.show();

  const controller = new RepoReadyCommandController({
    auditEngine,
    treeProvider,
    reportProvider,
    previewProvider,
    exporter,
    generator,
    registry,
    statusBarItem,
  });

  const treeView = vscode.window.createTreeView('repoready.auditView', {
    treeDataProvider: treeProvider,
    showCollapseAll: true,
  });

  const watcherManager = new RepoReadyWatcherManager(async () => {
    await controller.runAuditWorkspace(false);
  });
  watcherManager.start();

  context.subscriptions.push(
    treeProvider,
    reportProvider,
    previewProvider,
    statusBarItem,
    treeView,
    watcherManager,
    vscode.workspace.registerTextDocumentContentProvider(REPORT_URI_SCHEME, reportProvider),
    vscode.workspace.registerTextDocumentContentProvider(PREVIEW_URI_SCHEME, previewProvider),
    vscode.commands.registerCommand('repoready.auditWorkspace', () =>
      controller.runAuditWorkspace(true)
    ),
    vscode.commands.registerCommand('repoready.refreshAudit', () =>
      controller.runAuditWorkspace(false)
    ),
    vscode.commands.registerCommand('repoready.generateMissingFiles', () =>
      controller.generateMissingFiles()
    ),
    vscode.commands.registerCommand('repoready.openAuditReport', () =>
      controller.openAuditReport()
    ),
    vscode.commands.registerCommand('repoready.exportMarkdownReport', () =>
      controller.exportMarkdownReport()
    ),
    vscode.commands.registerCommand('repoready.toggleGrouping', () => {
      const mode = treeProvider.toggleGroupingMode();
      void vscode.window.showInformationMessage(
        `RepoReady findings grouped by ${mode === 'category' ? 'Category' : 'Severity'}.`
      );
    }),
    vscode.commands.registerCommand(
      'repoready.openFindingLocation',
      (result: AuditResult, finding: Finding) => controller.openFindingLocation(result, finding)
    ),
    vscode.commands.registerCommand(
      'repoready.generateForFinding',
      (node?: RepoReadyTreeNode) => controller.generateForTreeNode(node)
    )
  );

  // Run an initial silent audit when the sidebar view becomes visible or workspace is already open
  if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
    void controller.runAuditWorkspace(false);
  }

  return {
    runAudit: (showNotification = false) => controller.runAuditWorkspace(showNotification),
    getLatestResults: () => treeProvider.getResults(),
    getReportMarkdown: () => exporter.export([...treeProvider.getResults()]),
    openTemplatePreview: (templateId, licenseChoice) =>
      controller.openTemplatePreview(templateId, licenseChoice),
  };
}

export function deactivate(): void {
  // Disposables are managed via context.subscriptions
}
