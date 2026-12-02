import * as path from 'node:path';
import { runTests } from '@vscode/test-electron';

async function main(): Promise<void> {
  // Strip inherited Electron host environment variables when invoked from inside a VS Code terminal/extension host
  delete process.env['ELECTRON_RUN_AS_NODE'];
  delete process.env['VSCODE_ESM_ENTRYPOINT'];
  delete process.env['VSCODE_CRASH_REPORTER_PROCESS_TYPE'];
  delete process.env['VSCODE_IPC_HOOK'];
  delete process.env['VSCODE_PID'];
  delete process.env['VSCODE_CWD'];
  delete process.env['VSCODE_CODE_CACHE_PATH'];

  const extensionDevelopmentPath = path.resolve(__dirname, '../../..');
  const extensionTestsPath = path.resolve(__dirname, './extension.integration.test.js');
  const fixtureWorkspace = path.resolve(
    extensionDevelopmentPath,
    'src/test/fixtures/node-basic'
  );

  await runTests({
    extensionDevelopmentPath,
    extensionTestsPath,
    launchArgs: [fixtureWorkspace, '--disable-extensions'],
    vscodeExecutablePath: process.env['VSCODE_EXECUTABLE_PATH'],
  });
}

main().catch((err) => {
  console.error('Failed to run VS Code extension integration tests:', err);
  process.exit(1);
});
