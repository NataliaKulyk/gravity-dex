const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const frontend = path.join(root, 'frontend');
const hardhat = path.join(root, 'node_modules/hardhat/internal/cli/cli.js');
const vite = path.join(frontend, 'node_modules/vite/bin/vite.js');
const eslint = path.join(frontend, 'node_modules/eslint/bin/eslint.js');
function run(args, cwd = root) {
  const result = spawnSync(process.execPath, args, { cwd, stdio: 'inherit', windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
const command = process.argv[2];
if (!fs.existsSync(hardhat) || !fs.existsSync(vite)) {
  console.error('Install dependencies first: npm ci and npm --prefix frontend ci'); process.exit(1);
}
switch (command) {
  case 'check':
    run([hardhat, 'test']);
    run(['--experimental-vm-modules', '--test', path.join(root,'checks/amounts.test.mjs'), path.join(root,'checks/wallet.test.mjs')]);
    run([eslint, '.', '--max-warnings', '0'], frontend);
    run([vite, 'build'], frontend);
    break;
  case 'build': run([hardhat,'compile']); run([vite,'build'],frontend); break;
  case 'lint': run([eslint,'.','--max-warnings','0'],frontend); break;
  case 'dev': run([vite,'--host','127.0.0.1','--port','5173','--strictPort'],frontend); break;
  case 'unit': run(['--experimental-vm-modules','--test',path.join(root,'checks/amounts.test.mjs'),path.join(root,'checks/wallet.test.mjs')]); break;
  default: console.error('Unknown command:', command); process.exit(1);
}
