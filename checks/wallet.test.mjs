// Provider simulations; these tests never contact a wallet or a blockchain.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const source = fs.readFileSync(new URL('../frontend/src/services/blockchain.js', import.meta.url), 'utf8');
const addresses = { FACTORY:'factory',TOKEN_A:'a',TOKEN_B:'b',EXCHANGE:'pool',LP_TOKEN:'lp' };
async function service(options={}) {
  const calls=[];
  const provider = {
    async send(method) { calls.push(method); return options.chain ?? '0x7a69'; },
    async getCode(address) { return options.missingCode || (options.missingLp && address === 'lp') ? '0x' : '0x1234'; },
    async getBlock() { return { timestamp: 1000 }; },
    async getSigner() { return { getAddress:async()=>options.signer ?? 'alice', provider }; },
  };
  let writes=0; const transactions=[];
  const write = async (method,args) => {
    writes++; transactions.push({method,args});
    if (!options.allowWrite) throw new Error('A write must not be reached by guard tests');
    return { hash:'original-hash', wait:async()=>{
      if (options.replacement) throw { code:'TRANSACTION_REPLACED',cancelled:!!options.cancelled,receipt:{hash:'replacement-hash',status:1} };
      return {hash:'original-hash',status:options.failedReceipt?0:1};
    } };
  };
  const wallet=options.wallet;
  const context=vm.createContext({ window:{ethereum:wallet,location:{hostname:'localhost'}},console });
  const fakeEthers={
    JsonRpcProvider:class { constructor() { return provider; } },
    BrowserProvider:class { constructor() { return provider; } },
    isAddress:value=>Object.values(addresses).includes(value),
    Contract:class {
      constructor(address) {
        this.token0=async()=>'a'; this.token1=async()=>'b'; this.getPair=async()=>'pool';
        this.decimals=async()=>18n; this.symbol=async()=>address==='a'?'TKNA':'TKNB'; this.MINIMUM_LIQUIDITY=async()=>options.badMinimum?500n:1000n;
        this.lpToken=async()=>'lp'; this.exchange=async()=>options.wrongLp?'other-pool':'pool';
        this.swap=async(...args)=>write('swap',args);
        this.approve=async(...args)=>write('approve',args);
      }
    },
  };
  const dependencies={
    ethers:{ethers:fakeEthers},
    './deployments/31337.json':{default:{addresses}},
    './amounts.mjs':{parseAmount:value=>BigInt(value),formatAmount:String,minimumAmount:String},
  };
  const module=new vm.SourceTextModule(source,{context});
  await module.link(specifier=>{
    const values=dependencies[specifier];
    return new vm.SyntheticModule(Object.keys(values),function(){ for (const [name,value] of Object.entries(values)) this.setExport(name,value); },{context});
  });
  await module.evaluate();
  return { api:module.namespace,calls,transactions,get writes(){return writes;} };
}
test('a missing wallet reports the local-demo alternative',async()=>{
  const {api}=await service(); assert.throws(()=>api.getProvider(),/MetaMask/);
});
test('a refused account request is propagated without changing demo state',async()=>{
  const {api}=await service({wallet:{request:async()=>{throw Object.assign(new Error('rejected'),{code:4001});}}});
  await assert.rejects(api.connectMetaMask(),/rejected/); assert.equal(api.isDemoMode(),false);
});
test('an empty account response does not connect a wallet',async()=>{
  const {api}=await service({wallet:{request:async()=>[]}}); await assert.rejects(api.connectMetaMask(),/доступ/);
});
test('network detection rejects any chain other than local Hardhat',async()=>{
  const {api}=await service({chain:'0x1',wallet:{}}); assert.equal(await api.checkNetwork(),false);
});
test('a swap on the wrong chain is rejected before submitting a transaction',async()=>{
  const ctx=await service({chain:'0x1',wallet:{}});
  await assert.rejects(ctx.api.executeSwap('a','1','1',addresses,'alice'),/31337/); assert.equal(ctx.writes,0);
});
test('a changed wallet account is rejected before submitting a transaction',async()=>{
  const ctx=await service({wallet:{},signer:'bob'});
  await assert.rejects(ctx.api.executeSwap('a','1','1',addresses,'alice'),/Обліковий запис змінився/); assert.equal(ctx.writes,0);
});
test('missing deployed code is rejected before submitting a transaction',async()=>{
  const ctx=await service({wallet:{},missingCode:true});
  await assert.rejects(ctx.api.executeSwap('a','1','1',addresses,'alice'),/не розгорнуто/); assert.equal(ctx.writes,0);
});
test('adding an unknown chain is followed by an explicit switch request',async()=>{
  const calls=[];let initial=true;
  const {api}=await service({wallet:{request:async({method})=>{calls.push(method);if(method==='wallet_switchEthereumChain'&&initial){initial=false;throw Object.assign(new Error('unknown'),{code:4902});}}}});
  assert.equal(await api.switchToHardhat(),true);
  assert.deepEqual(calls,['wallet_switchEthereumChain','wallet_addEthereumChain','wallet_switchEthereumChain']);
});

test('a valid swap supplies the minimum, deadline and confirmed receipt',async()=>{
  const ctx=await service({wallet:{},allowWrite:true});const submitted=[];
  const receipt=await ctx.api.executeSwap('a','5','2',addresses,'alice',hash=>submitted.push(hash));
  assert.equal(receipt.status,1);assert.equal(ctx.writes,1);
  assert.deepEqual(ctx.transactions[0].args,['a',5n,2n,1600]);assert.deepEqual(submitted,['original-hash']);
});
test('a zero minimum rejects a swap before any write',async()=>{
  const ctx=await service({wallet:{}});
  await assert.rejects(ctx.api.executeSwap('a','1','0',addresses,'alice'),/більшою за нуль/);assert.equal(ctx.writes,0);
});
test('a missing LP deployment rejects a write',async()=>{
  const ctx=await service({wallet:{},missingLp:true});
  await assert.rejects(ctx.api.executeSwap('a','1','1',addresses,'alice'),/LP-токен/);assert.equal(ctx.writes,0);
});
test('an LP token controlled by another pool rejects a write',async()=>{
  const ctx=await service({wallet:{},wrongLp:true});
  await assert.rejects(ctx.api.executeSwap('a','1','1',addresses,'alice'),/LP-токен/);assert.equal(ctx.writes,0);
});
test('an incompatible minimum liquidity rejects a write',async()=>{
  const ctx=await service({wallet:{},badMinimum:true});
  await assert.rejects(ctx.api.executeSwap('a','1','1',addresses,'alice'),/LP-токен/);assert.equal(ctx.writes,0);
});
test('a sped-up transaction uses its replacement receipt and hash',async()=>{
  const ctx=await service({wallet:{},allowWrite:true,replacement:true});const submitted=[];
  const receipt=await ctx.api.executeSwap('a','1','1',addresses,'alice',hash=>submitted.push(hash));
  assert.equal(receipt.hash,'replacement-hash');assert.deepEqual(submitted,['original-hash','replacement-hash']);
});
test('a cancelled replacement is reported as cancellation',async()=>{
  const ctx=await service({wallet:{},allowWrite:true,replacement:true,cancelled:true});
  await assert.rejects(ctx.api.executeSwap('a','1','1',addresses,'alice'),error=>ctx.api.errorMessage(error).includes('скасовано'));
});
test('a failed receipt never reports success',async()=>{
  const ctx=await service({wallet:{},allowWrite:true,failedReceipt:true});
  await assert.rejects(ctx.api.executeSwap('a','1','1',addresses,'alice'),/відхилено мережею/);
});
test('approval cannot target a spender outside the selected pool',async()=>{
  const ctx=await service({wallet:{}});
  await assert.rejects(ctx.api.approveToken('a','other-pool','1',addresses,'alice'),/одержувач/);assert.equal(ctx.writes,0);
});
test('error messages remain readable for absent errors and pending wallet requests',async()=>{
  const {api}=await service();assert.ok(api.errorMessage());assert.match(api.errorMessage({code:-32002}),/MetaMask/);
});
