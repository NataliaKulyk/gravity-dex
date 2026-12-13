const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const root = path.resolve(__dirname, '..');
const frontend = path.join(root, 'frontend');
const hardhat = path.join(root, 'node_modules/hardhat/internal/cli/cli.js');
const vite = path.join(frontend, 'node_modules/vite/bin/vite.js');
const buildHash = require('./project-state');
const children = new Set();
let closing = false;
function stop(code=0) {
  if (closing) return; closing=true;
  for (const child of children) child.kill();
  process.exitCode=code;
}
process.on('SIGINT',()=>stop()); process.on('SIGTERM',()=>stop());
process.on('exit',()=>{ for (const child of children) child.kill(); });
async function rpc(method,params=[]) {
  const response = await fetch('http://127.0.0.1:8545',{ method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(2000) });
  const result = await response.json(); if (result.error) throw new Error(result.error.message); return result.result;
}
function run(args) {
  const result=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit',windowsHide:true});
  if (result.error || result.status !== 0) throw result.error || new Error('Command failed: '+args.join(' '));
}
async function currentDeployment() {
  try {
    const manifest=JSON.parse(fs.readFileSync(path.join(frontend,'src/services/deployments/31337.json'),'utf8'));
    if (manifest.buildHash!==buildHash()) return false;
    const codes=await Promise.all(['FACTORY','TOKEN_A','TOKEN_B','EXCHANGE','LP_TOKEN'].map(key=>rpc('eth_getCode',[manifest.addresses[key],'latest'])));
    return codes.every(code=>code!=='0x');
  } catch { return false; }
}
async function main() {
  if (!fs.existsSync(hardhat)||!fs.existsSync(vite)) throw new Error('Install dependencies: npm ci and npm --prefix frontend ci');
  let available=false;
  try {
    if (BigInt(await rpc('eth_chainId'))!==31337n || !/hardhat/i.test(await rpc('web3_clientVersion'))) {
      throw new Error('Port 8545 is occupied by a different blockchain. Stop it manually or use the documented separate startup.');
    }
    available=true;
  } catch(error) {
    if (error.message.includes('occupied')) throw error;
  }
  if (!available) {
    const node=spawn(process.execPath,[hardhat,'node','--hostname','127.0.0.1'],{cwd:root,stdio:['ignore','pipe','pipe'],windowsHide:true});
    children.add(node);
    // Hardhat stdout contains disposable account keys; keep it out of app logs.
    node.stdout.resume(); node.stderr.on('data',data=>process.stderr.write(data));
    node.on('exit',code=>{ children.delete(node); if (!closing) { console.error('Local blockchain stopped.'); stop(code||1); } });
    for (let i=0;i<40;i++) {
      if (closing) return;
      try { await rpc('eth_chainId'); available=true; break; } catch { await new Promise(resolve=>setTimeout(resolve,250)); }
    }
    if (!available) throw new Error('Local blockchain did not start on port 8545.');
  }
  run([hardhat,'compile']);
  if (!await currentDeployment()) run([hardhat,'run','scripts/deploy.js','--network','localhost']);
  const preferredPort = Number(process.env.GRAVITY_PORT || 5173);
  if (!Number.isInteger(preferredPort) || preferredPort < 1024 || preferredPort > 65535) {
    throw new Error('GRAVITY_PORT must be an integer between 1024 and 65535.');
  }
  let port = preferredPort;
  let selected = false;
  for (let attempt = 0; attempt < (process.env.GRAVITY_PORT ? 1 : 11); attempt++, port++) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}`, { signal: AbortSignal.timeout(1000) });
      if ((await response.text()).includes('<title>Gravity DEX')) {
        console.log(`Gravity DEX is already open at http://127.0.0.1:${port}. Refresh the browser after a new deployment.`);
        return;
      }
    } catch { /* A closed port is expected before starting Vite. */ }
    const free = await new Promise(resolve => {
      const probe = net.createServer();
      probe.once('error', () => resolve(false));
      probe.listen(port, '127.0.0.1', () => probe.close(() => resolve(true)));
    });
    if (free) { selected = true; break; }
  }
  if (!selected) throw new Error('No free frontend port. Set GRAVITY_PORT to an unused local port.');
  const server=spawn(process.execPath,[vite,'--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:frontend,stdio:'inherit',windowsHide:true});
  children.add(server);
  server.on('exit',code=>{ children.delete(server); stop(code||0); });
  console.log(`Gravity DEX: http://127.0.0.1:${port} — choose Local demo or MetaMask. Press Ctrl+C to stop.`);
}
main().catch(error=>{console.error(error.message);stop(1);});
