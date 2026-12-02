import * as vscode from 'vscode';
import { AuditEngine } from '../core/auditEngine';
import { SafeFileGenerator, GenerateSelection } from '../core/fileGenerator';
import { MarkdownReportExporter } from '../core/reportExporter';
import { SUPPORTED_LICENSES, TemplateRegistry } from '../core/templates';
import {
  AuditResult,
  FilePreviewItem,
  Finding,
  LicenseChoiceId,
  TemplateId,
  TemplateRenderOptions,
} from '../core/types';
import { readExtensionSettings } from './config';
import { RepoReadyTreeDataProvider, RepoReadyTreeNode } from './treeDataProvider';
import { RepoReadyPreviewProvider, RepoReadyReportProvider } from './virtualDocs';
import { resolveWorkspaceUri, VscodeWorkspaceFileSystem } from './vscodeFs';

export interface CommandControllerDeps {
  auditEngine: AuditEngine;
  treeProvider: RepoReadyTreeDataProvider;
  reportProvider: RepoReadyReportProvider;
  previewProvider: RepoReadyPreviewProvider;
  exporter: MarkdownReportExporter;
  generator: SafeFileGenerator;
  registry: TemplateRegistry;
  statusBarItem: vscode.StatusBarItem;
}

export class RepoReadyCommandController {
  private activeAuditPromise: Promise<AuditResult[]> | undefined;
  private readonly encoder = new TextEncoder();

  constructor(private readonly deps: CommandControllerDeps) {}

  async runAuditWorkspace(showSummaryNotification = true): Promise<AuditResult[]> {
    if (this.activeAuditPromise) {
      return this.activeAuditPromise;
    }

    const promise = this.executeAuditWorkspace(showSummaryNotification);
    this.activeAuditPromise = promise;
    try {
      return await promise;
    } finally {
      this.activeAuditPromise = undefined;
    }
  }

  private async executeAuditWorkspace(showSummaryNotification: boolean): Promise<AuditResult[]> {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || folders.length === 0) {
      this.deps.treeProvider.setResults([]);
      this.deps.reportProvider.setReportContent(
        '# RepoReady Audit Report\n\nNo workspace folder is currently open in VS Code.\n'
      );
      this.deps.statusBarItem.text = '$(checklist) RepoReady: No Workspace';
      if (showSummaryNotification) {
        void vscode.window.showInformationMessage(
          'RepoReady: Open a repository folder first to run an audit.'
        );
      }
      return [];
    }

    this.deps.treeProvider.setScanning(true);
    this.deps.statusBarItem.text = '$(sync~spin) RepoReady: Auditing...';

    try {
      const results: AuditResult[] = [];
      for (const folder of folders) {
        const settings = readExtensionSettings(folder.uri);
        const vfs = new VscodeWorkspaceFileSystem(folder.uri);
        const result = await this.deps.auditEngine.audit(
          vfs,
          folder.name,
          folder.uri.toString(),
          settings.auditConfig
        );
        results.push(result);
      }

      this.deps.treeProvider.setResults(results);
      this.deps.reportProvider.setReportContent(this.deps.exporter.export(results));
      this.updateStatusBar(results);

      if (showSummaryNotification && results.length > 0) {
        const primary = results[0]!;
        const summary =
          results.length === 1
            ? `RepoReady audit complete: ${primary.score}/100 (${primary.counts.MISSING} missing, ${primary.counts['NEEDS REVIEW']} needs review). ${primary.scoreDisclaimer}`
            : `RepoReady audited ${results.length} workspace folders (average ${Math.round(
                results.reduce((a, r) => a + r.score, 0) / results.length
              )}/100).`;
        void vscode.window.showInformationMessage(summary);
      }

      return results;
    } finally {
      this.deps.treeProvider.setScanning(false);
    }
  }

  private updateStatusBar(results: readonly AuditResult[]): void {
    if (results.length === 0) {
      this.deps.statusBarItem.text = '$(checklist) RepoReady';
      return;
    }
    if (results.length === 1) {
      const r = results[0]!;
      this.deps.statusBarItem.text = `$(checklist) RepoReady: ${r.score}/100`;
      this.deps.statusBarItem.tooltip = `${r.scoreDisclaimer}\n${r.counts.PASS} Pass | ${r.counts.MISSING} Missing | ${r.counts['NEEDS REVIEW']} Review\nClick to open audit report`;
    } else {
      const avg = Math.round(results.reduce((a, r) => a + r.score, 0) / results.length);
      this.deps.statusBarItem.text = `$(checklist) RepoReady: ${avg}/100 (${results.length} folders)`;
      this.deps.statusBarItem.tooltip = `${results[0]!.scoreDisclaimer}\nClick to open multi-folder audit report`;
    }
  }

  async openAuditReport(): Promise<void> {
    if (this.deps.treeProvider.getResults().length === 0) {
      await this.runAuditWorkspace(false);
    }
    const doc = await vscode.workspace.openTextDocument(this.deps.reportProvider.reportUri);
    await vscode.window.showTextDocument(doc, { preview: true });
    try {
      await vscode.commands.executeCommand(
        'markdown.showPreviewToSide',
        this.deps.reportProvider.reportUri
      );
    } catch {
      // Built-in markdown preview command might be absent in stripped test hosts; raw document is already visible
    }
  }

  async openTemplatePreview(templateId: TemplateId, licenseChoice?: LicenseChoiceId): Promise<vscode.Uri | undefined> {
    let results = [...this.deps.treeProvider.getResults()];
    if (results.length === 0) {
      results = await this.runAuditWorkspace(false);
    }
    if (results.length === 0) {
      return undefined;
    }
    const result = results[0]!;
    const folder = vscode.workspace.workspaceFolders?.find(
      (f) => f.uri.toString() === result.workspaceUri
    );
    if (!folder) {
      return undefined;
    }
    const vfs = new VscodeWorkspaceFileSystem(folder.uri);
    const previews = await this.deps.generator.buildPreviews(vfs, [
      {
        templateId,
        options: {
          workspaceName: result.workspaceName,
          ecosystem: result.projectDetection.primaryEcosystem,
          detectedEcosystems: result.projectDetection.detectedEcosystems.map((e) => e.ecosystem),
          licenseChoice,
        },
      },
    ]);
    const item = previews[0];
    if (!item) {
      return undefined;
    }
    const previewUri = this.deps.previewProvider.setPreview(
      folder.name,
      item.relativePath,
      item.content
    );
    const doc = await vscode.workspace.openTextDocument(previewUri);
    await vscode.window.showTextDocument(doc, { preview: false });
    return previewUri;
  }

  async exportMarkdownReport(): Promise<vscode.Uri | undefined> {
    let results = [...this.deps.treeProvider.getResults()];
    if (results.length === 0) {
      results = await this.runAuditWorkspace(false);
    }
    if (results.length === 0) {
      return undefined;
    }

    const firstFolder = vscode.workspace.workspaceFolders?.[0];
    const defaultUri = firstFolder
      ? resolveWorkspaceUri(firstFolder.uri, 'REPOREADY_AUDIT_REPORT.md')
      : undefined;

    const targetUri = await vscode.window.showSaveDialog({
      defaultUri,
      filters: { Markdown: ['md'] },
      title: 'Export RepoReady Markdown Audit Report',
    });
    if (!targetUri) {
      return undefined;
    }

    const markdown = this.deps.exporter.export(results);
    await vscode.workspace.fs.writeFile(targetUri, this.encoder.encode(markdown));
    const doc = await vscode.workspace.openTextDocument(targetUri);
    await vscode.window.showTextDocument(doc, { preview: false });
    void vscode.window.showInformationMessage(`RepoReady exported report to ${targetUri.fsPath || targetUri.toString()}.`);
    return targetUri;
  }

  async openFindingLocation(result: AuditResult, finding: Finding): Promise<void> {
    const folder = vscode.workspace.workspaceFolders?.find(
      (f) => f.uri.toString() === result.workspaceUri
    );
    if (!folder) {
      return;
    }

    if (finding.status === 'MISSING') {
      if (finding.scaffoldAvailable && finding.templateId) {
        const action = await vscode.window.showInformationMessage(
          `${finding.ruleId} (${finding.title}) — target "${finding.location}" is missing. ${finding.explanation}`,
          'Preview & Generate Template',
          'Open Full Report'
        );
        if (action === 'Preview & Generate Template') {
          await this.generateTemplatesInteractive(result, [finding.templateId]);
        } else if (action === 'Open Full Report') {
          await this.openAuditReport();
        }
      } else {
        const action = await vscode.window.showInformationMessage(
          `${finding.ruleId} (${finding.title}): ${finding.suggestedFix}`,
          'Open Full Report'
        );
        if (action === 'Open Full Report') {
          await this.openAuditReport();
        }
      }
      return;
    }

    if (finding.location === '.') {
      await this.openAuditReport();
      return;
    }

    const targetUri = resolveWorkspaceUri(folder.uri, finding.location);
    try {
      const doc = await vscode.workspace.openTextDocument(targetUri);
      const lineIdx = Math.max(0, (finding.lineNumber ?? 1) - 1);
      const position = new vscode.Position(lineIdx, 0);
      await vscode.window.showTextDocument(doc, {
        selection: new vscode.Range(position, position),
        preview: true,
      });
    } catch {
      await this.openAuditReport();
    }
  }

  async generateForTreeNode(node?: RepoReadyTreeNode): Promise<void> {
    if (!node || node.kind !== 'findingNode') {
      await this.generateMissingFiles();
      return;
    }
    if (!node.finding.scaffoldAvailable || !node.finding.templateId) {
      return;
    }
    await this.generateTemplatesInteractive(node.result, [node.finding.templateId]);
  }

  async generateMissingFiles(): Promise<void> {
    let results = [...this.deps.treeProvider.getResults()];
    if (results.length === 0) {
      results = await this.runAuditWorkspace(false);
    }
    if (results.length === 0) {
      return;
    }

    let targetResult: AuditResult;
    if (results.length === 1) {
      targetResult = results[0]!;
    } else {
      const picked = await vscode.window.showQuickPick(
        results.map((r) => ({
          label: r.workspaceName,
          description: `${r.score}/100 · ${r.counts.MISSING} missing`,
          result: r,
        })),
        { placeHolder: 'Select workspace folder for starter file generation' }
      );
      if (!picked) {
        return;
      }
      targetResult = picked.result;
    }

    await this.generateTemplatesInteractive(targetResult);
  }

  private async generateTemplatesInteractive(
    result: AuditResult,
    preselectedIds?: TemplateId[]
  ): Promise<void> {
    const folder = vscode.workspace.workspaceFolders?.find(
      (f) => f.uri.toString() === result.workspaceUri
    );
    if (!folder) {
      return;
    }

    const vfs = new VscodeWorkspaceFileSystem(folder.uri);
    const allTemplates = this.deps.registry.listAll();
    const renderBaseOptions: TemplateRenderOptions = {
      workspaceName: result.workspaceName,
      ecosystem: result.projectDetection.primaryEcosystem,
      detectedEcosystems: result.projectDetection.detectedEcosystems.map((e) => e.ecosystem),
      licenseChoice: 'MIT',
    };

    const candidateItems: Array<vscode.QuickPickItem & { templateId: TemplateId }> = [];
    for (const tpl of allTemplates) {
      const checkPath =
        tpl.id === 'license'
          ? 'LICENSE'
          : tpl.render(renderBaseOptions).relativePath;
      const exists = await vfs.exists(checkPath);
      if (exists) {
        continue;
      }
      candidateItems.push({
        label: tpl.title,
        description: checkPath,
        detail: tpl.description,
        picked: preselectedIds ? preselectedIds.includes(tpl.id) : false,
        templateId: tpl.id,
      });
    }

    if (candidateItems.length === 0) {
      void vscode.window.showInformationMessage(
        `All supported starter templates already exist in "${result.workspaceName}". RepoReady never overwrites existing files.`
      );
      return;
    }

    let selectedIds: TemplateId[];
    if (preselectedIds && preselectedIds.length === 1) {
      const match = candidateItems.find((c) => c.templateId === preselectedIds[0]);
      if (!match) {
        void vscode.window.showInformationMessage(
          `Target file already exists in "${result.workspaceName}". RepoReady never overwrites existing files.`
        );
        return;
      }
      selectedIds = [match.templateId];
    } else {
      const picked = await vscode.window.showQuickPick(candidateItems, {
        canPickMany: true,
        title: `RepoReady: Generate Missing Files (${result.workspaceName})`,
        placeHolder:
          'Select missing starter files to preview (nothing is written until previewed and confirmed)',
      });
      if (!picked || picked.length === 0) {
        return;
      }
      selectedIds = picked.map((p) => p.templateId);
    }

    let chosenLicense: LicenseChoiceId | undefined;
    if (selectedIds.includes('license')) {
      const licensePick = await vscode.window.showQuickPick(
        [
          ...SUPPORTED_LICENSES.map((lic) => ({
            label: lic.title,
            description: lic.id,
            detail: `${lic.summary} (Generates SPDX notice requiring your legal review & full text.)`,
            choice: lic.id as LicenseChoiceId | 'skip',
          })),
          {
            label: 'Skip LICENSE generation',
            description: 'Manual',
            detail: 'Do not create LICENSE right now — I will choose and add it manually.',
            choice: 'skip' as const,
          },
        ],
        {
          title: 'Explicit License Choice Required',
          placeHolder:
            'RepoReady never auto-selects a license. Choose deliberately or skip.',
        }
      );

      if (!licensePick || licensePick.choice === 'skip') {
        selectedIds = selectedIds.filter((id) => id !== 'license');
      } else {
        chosenLicense = licensePick.choice;
      }
    }

    if (selectedIds.length === 0) {
      return;
    }

    const selections: GenerateSelection[] = selectedIds.map((templateId) => ({
      templateId,
      options: {
        workspaceName: result.workspaceName,
        ecosystem: result.projectDetection.primaryEcosystem,
        detectedEcosystems: result.projectDetection.detectedEcosystems.map((e) => e.ecosystem),
        licenseChoice: templateId === 'license' ? chosenLicense : undefined,
      },
    }));

    const previews: FilePreviewItem[] = await this.deps.generator.buildPreviews(vfs, selections);
    const creatable = previews.filter((p) => !p.alreadyExists);
    if (creatable.length === 0) {
      void vscode.window.showInformationMessage(
        'All selected files already exist. RepoReady never overwrites existing files.'
      );
      return;
    }

    // Open read-only native previews before asking for confirmation
    for (const preview of creatable) {
      const previewUri = this.deps.previewProvider.setPreview(
        folder.name,
        preview.relativePath,
        preview.content
      );
      const doc = await vscode.workspace.openTextDocument(previewUri);
      await vscode.window.showTextDocument(doc, { preview: false, preserveFocus: true });
    }

    const previewNotes = creatable
      .flatMap((p) => p.notes.map((n) => `• ${p.relativePath}: ${n}`))
      .slice(0, 6)
      .join('\n');

    const decision = await vscode.window.showInformationMessage(
      `Previewed ${creatable.length} file(s) for "${result.workspaceName}": ${creatable
        .map((p) => p.relativePath)
        .join(', ')}.\n\nWrite these new files now? Existing files will never be overwritten.${
        previewNotes ? `\n\nNotes:\n${previewNotes}` : ''
      }`,
      { modal: true },
      'Confirm & Write Files',
      'Dry-Run Only (Keep Previews)'
    );

    if (!decision) {
      return;
    }

    if (decision === 'Dry-Run Only (Keep Previews)') {
      await this.deps.generator.apply(vfs, previews, { confirmed: false, dryRun: true });
      void vscode.window.showInformationMessage(
        `RepoReady dry-run complete: ${creatable.length} preview tab(s) remain open; zero files written.`
      );
      return;
    }

    const outcomes = await this.deps.generator.apply(vfs, previews, {
      confirmed: true,
      dryRun: false,
    });
    const created = outcomes.filter((o) => o.status === 'created');
    const errors = outcomes.filter((o) => o.status === 'error');
    const skipped = outcomes.filter((o) => o.status === 'skipped-existing');

    if (created.length > 0) {
      const firstCreatedUri = resolveWorkspaceUri(folder.uri, created[0]!.relativePath);
      try {
        const doc = await vscode.workspace.openTextDocument(firstCreatedUri);
        await vscode.window.showTextDocument(doc, { preview: false });
      } catch {
        // Ignore if file cannot be opened
      }
      await this.runAuditWorkspace(false);
    }

    if (errors.length > 0) {
      void vscode.window.showErrorMessage(
        `RepoReady created ${created.length} file(s), failed ${errors.length}: ${errors
          .map((e) => e.message)
          .join('; ')}`
      );
    } else {
      void vscode.window.showInformationMessage(
        `RepoReady created ${created.length} file(s)${
          skipped.length > 0 ? `, skipped ${skipped.length} existing` : ''
        }. Review placeholders before committing.`
      );
    }
  }
}
