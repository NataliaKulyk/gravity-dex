import { ethers } from "ethers";
import localDeployment from "./deployments/31337.json";
import { parseAmount, formatAmount, minimumAmount } from "./amounts.mjs";

export const DEFAULT_CONTRACTS = localDeployment.addresses;
export const FACTORY_ABI = [
  "function getPair(address,address) view returns (address)",
  "function allPairsLength() view returns (uint256)",
];
export const EXCHANGE_ABI = [
  "function token0() view returns (address)", "function token1() view returns (address)",
  "function reserve0() view returns (uint256)", "function reserve1() view returns (uint256)",
  "function MINIMUM_LIQUIDITY() view returns (uint256)",
  "function getAmountOut(address,uint256) view returns (uint256)",
  "function quoteAddLiquidity(uint256,uint256) view returns (uint256,uint256,uint256)",
  "function quoteRemoveLiquidity(uint256) view returns (uint256,uint256)",
  "function swap(address,uint256,uint256,uint256) returns (uint256)",
  "function addLiquidity(uint256,uint256,uint256,uint256,uint256,uint256) returns (uint256)",
  "function removeLiquidity(uint256,uint256,uint256,uint256) returns (uint256,uint256)",
  "function lpToken() view returns (address)",
  "event Swap(address indexed user,address tokenIn,uint256 amountIn,uint256 amountOut)",
  "event LiquidityAdded(address indexed provider,uint256 amount0,uint256 amount1,uint256 lpAmount)",
  "event LiquidityRemoved(address indexed provider,uint256 amount0,uint256 amount1,uint256 lpAmount)",
];
export const ERC20_ABI = [
  "function symbol() view returns (string)", "function decimals() view returns (uint8)",
  "function balanceOf(address) view returns (uint256)", "function totalSupply() view returns (uint256)",
  "function approve(address,uint256) returns (bool)", "function allowance(address,address) view returns (uint256)",
  "function mint(address,uint256)", "function exchange() view returns (address)",
];
const localProvider = new ethers.JsonRpcProvider('http://127.0.0.1:8545', undefined, { cacheTimeout: -1 });
let demoAccount = null;
export const getContract = (address, abi, runner) => new ethers.Contract(address, abi, runner);
export const isDemoMode = () => demoAccount !== null;
export function getProvider() {
  if (demoAccount) return localProvider;
  if (!window.ethereum) throw new Error('Встановіть MetaMask або оберіть локальне демо.');
  return new ethers.BrowserProvider(window.ethereum, 'any', { cacheTimeout: -1 });
}
async function assertLocal(provider) {
  const chain = await provider.send('eth_chainId', []);
  if (BigInt(chain) !== 31337n) throw new Error('Операція доступна тільки в мережі Hardhat 31337.');
}
export async function connectDemo() {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) {
    throw new Error('Локальне демо доступне тільки на localhost.');
  }
  await assertLocal(localProvider);
  const signer = await localProvider.getSigner(1);
  demoAccount = await signer.getAddress();
  return demoAccount;
}
export async function connectMetaMask() {
  if (!window.ethereum) throw new Error('Встановіть MetaMask або оберіть локальне демо.');
  const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
  if (!accounts.length) throw new Error('Гаманець не надав доступ до облікового запису.');
  demoAccount = null;
  return accounts[0];
}
export function disconnectWallet() { demoAccount = null; }
export async function checkNetwork() {
  try { await assertLocal(getProvider()); return true; } catch { return false; }
}
export async function switchToHardhat() {
  if (!window.ethereum) throw new Error('MetaMask не встановлено.');
  try {
    await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x7a69' }] });
  } catch (error) {
    if (error.code !== 4902) throw error;
    await window.ethereum.request({ method: 'wallet_addEthereumChain', params: [{
      chainId: '0x7a69', chainName: 'Hardhat Localhost',
      nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 }, rpcUrls: ['http://127.0.0.1:8545'],
    }] });
    await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x7a69' }] });
  }
  return checkNetwork();
}
export async function validateDeployment(addresses = DEFAULT_CONTRACTS, provider = localProvider) {
  await assertLocal(provider);
  for (const name of ['FACTORY', 'TOKEN_A', 'TOKEN_B', 'EXCHANGE']) {
    if (!ethers.isAddress(addresses[name])) throw new Error(`Некоректна адреса ${name}.`);
  }
  const codes = await Promise.all(['FACTORY', 'TOKEN_A', 'TOKEN_B', 'EXCHANGE'].map(name => provider.getCode(addresses[name])));
  if (codes.some(code => code === '0x')) throw new Error('Контракти не розгорнуто. Запустіть npm run deploy:local.');
  const exchange = getContract(addresses.EXCHANGE, EXCHANGE_ABI, provider);
  const factory = getContract(addresses.FACTORY, FACTORY_ABI, provider);
  const a = getContract(addresses.TOKEN_A, ERC20_ABI, provider), b = getContract(addresses.TOKEN_B, ERC20_ABI, provider);
  const [t0, t1, pair, da, db, sa, sb, locked, lp] = await Promise.all([
    exchange.token0(), exchange.token1(), factory.getPair(addresses.TOKEN_A, addresses.TOKEN_B),
    a.decimals(), b.decimals(), a.symbol(), b.symbol(), exchange.MINIMUM_LIQUIDITY(), exchange.lpToken(),
  ]);
  const equal = (left, right) => left.toLowerCase() === right.toLowerCase();
  if (!equal(pair, addresses.EXCHANGE) || ![t0, t1].some(t => equal(t, addresses.TOKEN_A)) ||
      ![t0, t1].some(t => equal(t, addresses.TOKEN_B)) || equal(t0, t1)) throw new Error('Адреси фабрики, пулу й токенів не відповідають одна одній.');
  if (da !== 18n || db !== 18n || sa !== 'TKNA' || sb !== 'TKNB') throw new Error('Інтерфейс демонстрації підтримує TKNA/TKNB з 18 десятковими знаками.');
  if (locked !== 1000n || !ethers.isAddress(lp) || await provider.getCode(lp) === '0x' ||
      !equal(await getContract(lp, ERC20_ABI, provider).exchange(), addresses.EXCHANGE)) {
    throw new Error('LP-токен не відповідає перевіреному пулу Gravity DEX.');
  }
  return equal(t0, addresses.TOKEN_A);
}
export async function fetchBalances(account, addresses = DEFAULT_CONTRACTS) {
  const exchange = getContract(addresses.EXCHANGE, EXCHANGE_ABI, localProvider);
  const lp = await exchange.lpToken();
  const [eth, a, b, l] = await Promise.all([
    localProvider.getBalance(account),
    getContract(addresses.TOKEN_A, ERC20_ABI, localProvider).balanceOf(account),
    getContract(addresses.TOKEN_B, ERC20_ABI, localProvider).balanceOf(account),
    getContract(lp, ERC20_ABI, localProvider).balanceOf(account),
  ]);
  return { eth: ethers.formatEther(eth), tokenA: ethers.formatEther(a), tokenB: ethers.formatEther(b), lp: ethers.formatEther(l) };
}
export async function fetchReserves(addresses = DEFAULT_CONTRACTS) {
  const aFirst = await validateDeployment(addresses);
  const exchange = getContract(addresses.EXCHANGE, EXCHANGE_ABI, localProvider);
  const [r0, r1, lp] = await Promise.all([exchange.reserve0(), exchange.reserve1(), exchange.lpToken()]);
  const supply = await getContract(lp, ERC20_ABI, localProvider).totalSupply();
  return { reserve0: ethers.formatEther(aFirst ? r0 : r1), reserve1: ethers.formatEther(aFirst ? r1 : r0), lpTotalSupply: ethers.formatEther(supply) };
}
export async function estimateAmountOut(tokenIn, amount, addresses = DEFAULT_CONTRACTS) {
  return ethers.formatEther(await getContract(addresses.EXCHANGE, EXCHANGE_ABI, localProvider).getAmountOut(tokenIn, parseAmount(amount)));
}
export async function quoteLiquidity(a, b, addresses = DEFAULT_CONTRACTS) {
  const exchange = getContract(addresses.EXCHANGE, EXCHANGE_ABI, localProvider);
  const aFirst = (await exchange.token0()).toLowerCase() === addresses.TOKEN_A.toLowerCase();
  const values = aFirst ? [parseAmount(a), parseAmount(b)] : [parseAmount(b), parseAmount(a)];
  const [v0, v1, lp] = await exchange.quoteAddLiquidity(...values);
  return { a: formatAmount(aFirst ? v0 : v1), b: formatAmount(aFirst ? v1 : v0), lp: formatAmount(lp) };
}
async function writeContext(addresses, expectedAccount) {
  const provider = getProvider();
  await validateDeployment(addresses, provider);
  const signer = demoAccount ? await localProvider.getSigner(demoAccount) : await provider.getSigner();
  if (!expectedAccount || (await signer.getAddress()).toLowerCase() !== expectedAccount.toLowerCase()) {
    throw new Error('Обліковий запис змінився. Перевірте гаманець і повторіть операцію.');
  }
  return signer;
}
async function deadline(signer) { return (await signer.provider.getBlock('latest')).timestamp + 600; }
async function confirm(tx, onSubmitted) {
  onSubmitted?.(tx.hash);
  let receipt;
  try { receipt = await tx.wait(); }
  catch (error) {
    if (error.code !== 'TRANSACTION_REPLACED' || error.cancelled) throw error;
    receipt = error.receipt;
    if (receipt?.hash) onSubmitted?.(receipt.hash);
  }
  if (!receipt || receipt.status !== 1) throw new Error('Транзакцію відхилено мережею.');
  return receipt;
}
export async function checkAllowance(token, owner, spender, amount) {
  return await getContract(token, ERC20_ABI, localProvider).allowance(owner, spender) >= parseAmount(amount);
}
export async function approveToken(token, spender, amount, addresses, account, onSubmitted) {
  if (spender.toLowerCase() !== addresses.EXCHANGE.toLowerCase()) throw new Error('Некоректний одержувач дозволу.');
  const signer = await writeContext(addresses, account);
  return confirm(await getContract(token, ERC20_ABI, signer).approve(spender, parseAmount(amount)), onSubmitted);
}
export async function mintTokens(token, amount, account, addresses, onSubmitted) {
  if (![addresses.TOKEN_A, addresses.TOKEN_B].includes(token)) throw new Error('Невідомий тестовий токен.');
  const signer = await writeContext(addresses, account);
  return confirm(await getContract(token, ERC20_ABI, signer).mint(account, parseAmount(amount)), onSubmitted);
}
export async function executeSwap(token, amount, minimum, addresses, account, onSubmitted) {
  const signer = await writeContext(addresses, account);
  if (parseAmount(minimum) === 0n) throw new Error('Мінімальна сума отримання має бути більшою за нуль.');
  const exchange = getContract(addresses.EXCHANGE, EXCHANGE_ABI, signer);
  return confirm(await exchange.swap(token, parseAmount(amount), parseAmount(minimum), await deadline(signer)), onSubmitted);
}
export async function executeAddLiquidity(a, b, quote, addresses, account, onSubmitted) {
  const signer = await writeContext(addresses, account);
  const exchange = getContract(addresses.EXCHANGE, EXCHANGE_ABI, signer);
  const aFirst = (await exchange.token0()).toLowerCase() === addresses.TOKEN_A.toLowerCase();
  const budgets = [parseAmount(a), parseAmount(b)], minima = [parseAmount(minimumAmount(quote.a)), parseAmount(minimumAmount(quote.b))];
  if (!aFirst) { budgets.reverse(); minima.reverse(); }
  return confirm(await exchange.addLiquidity(...budgets, ...minima, parseAmount(minimumAmount(quote.lp)), await deadline(signer)), onSubmitted);
}
export async function executeRemoveLiquidity(amount, quote, addresses, account, onSubmitted) {
  const signer = await writeContext(addresses, account);
  const exchange = getContract(addresses.EXCHANGE, EXCHANGE_ABI, signer);
  const aFirst = (await exchange.token0()).toLowerCase() === addresses.TOKEN_A.toLowerCase();
  const minima = [parseAmount(minimumAmount(quote.a)), parseAmount(minimumAmount(quote.b))];
  if (!aFirst) minima.reverse();
  return confirm(await exchange.removeLiquidity(parseAmount(amount), ...minima, await deadline(signer)), onSubmitted);
}
export async function fetchHistory(addresses = DEFAULT_CONTRACTS) {
  const latest = await localProvider.getBlockNumber();
  const iface = new ethers.Interface(EXCHANGE_ABI);
  const logs = await localProvider.getLogs({ address: addresses.EXCHANGE, fromBlock: Math.max(0, latest - 2000), toBlock: latest,
    topics: [[iface.getEvent('Swap').topicHash, iface.getEvent('LiquidityAdded').topicHash, iface.getEvent('LiquidityRemoved').topicHash]] });
  const exchange = getContract(addresses.EXCHANGE, EXCHANGE_ABI, localProvider);
  const aFirst = (await exchange.token0()).toLowerCase() === addresses.TOKEN_A.toLowerCase();
  return logs.slice(-10).reverse().map(log => {
    const parsed = iface.parseLog(log), args = parsed.args;
    const kind = parsed.name;
    const amount0 = kind === 'Swap' ? args.amountIn : (aFirst ? args.amount0 : args.amount1);
    const amount1 = kind === 'Swap' ? args.amountOut : (aFirst ? args.amount1 : args.amount0);
    const input = kind === 'Swap' && args.tokenIn.toLowerCase() !== addresses.TOKEN_A.toLowerCase() ? 'TKNB' : 'TKNA';
    return { id: `${log.transactionHash}-${log.index}`, hash: log.transactionHash, block: log.blockNumber,
      account: args.user || args.provider, kind, a: ethers.formatEther(amount0), b: ethers.formatEther(amount1), input };
  });
}
export function errorMessage(error) {
  if (error?.code === 4001 || error?.code === 'ACTION_REJECTED' || (error?.code === 'TRANSACTION_REPLACED' && error.cancelled)) return 'Операцію скасовано у гаманці.';
  if (error?.code === -32002) return 'Запит уже відкритий у MetaMask. Перейдіть до гаманця.';
  const detail = error?.reason || error?.shortMessage || error?.message || 'Не вдалося виконати операцію. Повторіть спробу.';
  if (/expired/i.test(detail)) return 'Час дії операції минув. Оновіть котирування.';
  if (/High slippage/i.test(detail)) return 'Курс пулу змінився більше ніж на 0,5%. Перевірте нове котирування.';
  if (/Unsupported token transfer/i.test(detail)) return 'Токен змінює суму переказу. Використайте стандартні тестові TKNA/TKNB.';
  if (/Insufficient liquidity minted|Insufficient output amount/i.test(detail)) return 'Сума замала або в пулі недостатньо ліквідності.';
  if (/Reserve limit/i.test(detail)) return 'Сума перевищує допустимий розмір пулу.';
  if (/insufficient funds/i.test(detail)) return 'Недостатньо тестового ETH для оплати газу.';
  if (/fetch|connect|network|ECONNREFUSED/i.test(detail)) return 'Локальний вузол недоступний. Запустіть npm run demo.';
  return detail.length > 240 ? 'Операцію відхилено. Перевірте баланс, дозволи та підключення.' : detail;
}
