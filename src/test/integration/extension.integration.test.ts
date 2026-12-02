import * as assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { SafeFileGenerator } from '../../core/fileGenerator';
import { TemplateRegistry } from '../../core/templates';
import type { RepoReadyExtensionApi } from '../../vscode/extension';
import { resolveWorkspaceUri, VscodeWorkspaceFileSystem } from '../../vscode/vscodeFs';

export async function run(): Promise<void> {
  // 1. Verify remote workspace URI joining never assumes local OS paths
  const remoteRoot = vscode.Uri.parse('vscode-remote://ssh-remote+devbox/home/user/repo');
  const remoteChild = resolveWorkspaceUri(remoteRoot, '.github/workflows/ci.yml');
  assert.equal(remoteChild.scheme, 'vscode-remote');
  assert.equal(remoteChild.authority, 'ssh-remote+devbox');
  assert.equal(remoteChild.path, '/home/user/repo/.github/workflows/ci.yml');

  // 2. Activate extension and inspect exported API
  const ext = vscode.extensions.getExtension<RepoReadyExtensionApi>(
    'adarshvishal.repo-contributor-readiness'
  );
  assert.ok(ext, 'RepoReady extension should be registered in Extension Host');
  const api = await ext.activate();
  assert.ok(api, 'Extension activate() should return API object');

  // 3. Verify all required commands are registered
  const commands = await vscode.commands.getCommands(true);
  for (const cmd of [
    'repoready.auditWorkspace',
    'repoready.refreshAudit',
    'repoready.generateMissingFiles',
    'repoready.openAuditReport',
    'repoready.exportMarkdownReport',
    'repoready.toggleGrouping',
  ]) {
    assert.ok(commands.includes(cmd), `Expected command "${cmd}" to be registered`);
  }

  // 4. Execute audit workspace command on opened fixture folder
  const results = await api.runAudit(false);
  assert.ok(results.length >= 1, 'Expected at least one audited workspace folder');
  const first = results[0]!;
  assert.equal(first.projectDetection.primaryEcosystem, 'node-ts');
  assert.equal(
    first.scoreDisclaimer,
    'RepoReady heuristic score — not an official GitHub rating.'
  );

  // 5. Open virtual Audit Report in native VS Code editor and verify markdown contents
  await vscode.commands.executeCommand('repoready.openAuditReport');
  const reportText = api.getReportMarkdown();
  assert.ok(reportText.includes('Score Calculation Breakdown'));
  assert.ok(reportText.includes('RepoReady heuristic score — not an official GitHub rating.'));

  // 5b. Open virtual read-only starter template preview without writing to disk
  const previewUri = await api.openTemplatePreview('contributing');
  assert.ok(previewUri, 'Expected preview URI for contributing template');
  assert.equal(previewUri.scheme, 'repoready-preview');
  const previewDoc = await vscode.workspace.openTextDocument(previewUri);
  assert.ok(previewDoc.getText().includes('Contributing to node-basic'));

  // 6. Verify VscodeWorkspaceFileSystem + SafeFileGenerator end-to-end in an isolated temp folder
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'repoready-vfs-'));
  try {
    await fs.writeFile(path.join(tmpDir, 'SECURITY.md'), '# Existing Policy\n', 'utf8');
    const vfs = new VscodeWorkspaceFileSystem(vscode.Uri.file(tmpDir));
    const gen = new SafeFileGenerator(new TemplateRegistry());

    const previews = await gen.buildPreviews(vfs, [
      {
        templateId: 'security',
        options: { workspaceName: 'tmp-repo', ecosystem: 'node-ts', detectedEcosystems: ['node-ts'] },
      },
      {
        templateId: 'contributing',
        options: { workspaceName: 'tmp-repo', ecosystem: 'node-ts', detectedEcosystems: ['node-ts'] },
      },
    ]);

    const outcomes = await gen.apply(vfs, previews, { confirmed: true });
    assert.equal(outcomes.find((o) => o.relativePath === 'SECURITY.md')?.status, 'skipped-existing');
    assert.equal(outcomes.find((o) => o.relativePath === 'CONTRIBUTING.md')?.status, 'created');
    assert.equal(
      await fs.readFile(path.join(tmpDir, 'SECURITY.md'), 'utf8'),
      '# Existing Policy\n'
    );
    assert.equal(await vfs.exists('CONTRIBUTING.md'), true);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }

  // 7. Toggle grouping mode cleanly
  await vscode.commands.executeCommand('repoready.toggleGrouping');
  await vscode.commands.executeCommand('repoready.toggleGrouping');
}
