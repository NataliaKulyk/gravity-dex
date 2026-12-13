import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Settings, ArrowDown, Plus, RefreshCw, AlertCircle, Droplet, Activity, Copy, CheckCircle } from 'lucide-react';
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from 'framer-motion';
import AnimatedAmount from './components/AnimatedAmount';
import LiquidityOrbit from './components/LiquidityOrbit';
import Navbar from './components/Navbar';
import TradeInput from './components/TradeInput';
import TransactionToast from './components/TransactionToast';
import MascotAssistant from './components/MascotAssistant';
import {
  connectMetaMask, connectDemo, disconnectWallet, isDemoMode, checkNetwork, switchToHardhat,
  fetchBalances, fetchReserves, fetchHistory, estimateAmountOut, quoteLiquidity, validateDeployment,
  mintTokens, checkAllowance, approveToken, executeSwap, executeAddLiquidity,
  executeRemoveLiquidity, DEFAULT_CONTRACTS, errorMessage,
} from './services/blockchain';
import { normalizeAmount, safeUnits, formatAmount, minimumAmount, portion,
  proportionalAmount, redemption, amountError, ratioLabel } from './services/amounts.mjs';

const EMPTY_BALANCES = { eth: '0', tokenA: '0', tokenB: '0', lp: '0' };
const EMPTY_RESERVES = { reserve0: '0', reserve1: '0', lpTotalSupply: '0' };
const display = value => Number(value).toLocaleString('uk-UA', { maximumFractionDigits: 6 });
function App() {
  const [theme, setTheme] = useState(() => {
    try { const saved = localStorage.getItem('gravity-dex-theme'); return ['solar','midnight','aurora'].includes(saved) ? saved : 'solar'; }
    catch { return 'solar'; }
  });
  const [activeTab, setActiveTab] = useState('swap');
  const [liquidityTab, setLiquidityTab] = useState('add');
  const [account, setAccount] = useState(null);
  const [demoMode, setDemoMode] = useState(false);
  const [isCorrectChain, setIsCorrectChain] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [customAddresses, setCustomAddresses] = useState(DEFAULT_CONTRACTS);
  const [draftAddresses, setDraftAddresses] = useState(DEFAULT_CONTRACTS);
  const [balances, setBalances] = useState(EMPTY_BALANCES);
  const [reserves, setReserves] = useState(EMPTY_RESERVES);
  const [ready, setReady] = useState(false);
  const [dataError, setDataError] = useState('');
  const [history, setHistory] = useState([]);
  const [historyError, setHistoryError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [allowanceChecking, setAllowanceChecking] = useState(false);
  const [allowanceError, setAllowanceError] = useState('');
  const [swapIn, setSwapIn] = useState('');
  const [swapOut, setSwapOut] = useState('');
  const [quoteError, setQuoteError] = useState('');
  const [isTokenABase, setIsTokenABase] = useState(true);
  const [needApprovalSwap, setNeedApprovalSwap] = useState(false);
  const [liqAmount0, setLiqAmount0] = useState('');
  const [liqAmount1, setLiqAmount1] = useState('');
  const [liqQuote, setLiqQuote] = useState(null);
  const [liqQuoteError, setLiqQuoteError] = useState('');
  const [lpRemoveAmount, setLpRemoveAmount] = useState('');
  const [needApprovalLiqA, setNeedApprovalLiqA] = useState(false);
  const [needApprovalLiqB, setNeedApprovalLiqB] = useState(false);
  const [loading, setLoading] = useState(false);
  const [txStatus, setTxStatus] = useState(null);
  const [txHash, setTxHash] = useState('');
  const [txDesc, setTxDesc] = useState('');
  const [copiedText, setCopiedText] = useState('');
  const syncId = useRef(0);
  const busy = useRef(false);
  const session = useRef(0);
  const [allowanceVersion, setAllowanceVersion] = useState(0);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('gravity-dex-theme', theme); } catch { /* Storage is optional. */ }
  }, [theme]);
  const showError = error => { setTxHash(''); setTxStatus('error'); setTxDesc(errorMessage(error)); };
  const syncData = useCallback(async () => {
    const id = ++syncId.current;
    setRefreshing(true);
    try {
      const chain = account ? await checkNetwork() : true;
      if (id !== syncId.current) return;
      setIsCorrectChain(chain);
      const [res, bals, logs] = await Promise.all([
        fetchReserves(customAddresses), account && chain ? fetchBalances(account, customAddresses) : EMPTY_BALANCES,
        fetchHistory(customAddresses).then(items => ({ items })).catch(error => ({ error: errorMessage(error) })),
      ]);
      if (id !== syncId.current) return;
      setReserves(res); setBalances(bals);
      setHistory(logs.items || []); setHistoryError(logs.error || '');
      setDataError(''); setReady(true); setUpdatedAt(Date.now());
    } catch (error) {
      if (id !== syncId.current) return;
      setReady(false); setDataError(errorMessage(error)); setReserves(EMPTY_RESERVES);
      setBalances(EMPTY_BALANCES); setHistory([]); setHistoryError('');
    } finally { if (id === syncId.current) setRefreshing(false); }
  }, [account, customAddresses]);
  useEffect(() => {
    ++session.current; setReady(false); setBalances(EMPTY_BALANCES);
    syncData();
    const timer = setInterval(syncData, 15000);
    const invalidate = () => { ++syncId.current; };
    return () => { clearInterval(timer); invalidate(); };
  }, [syncData]);
  useEffect(() => {
    const wallet = window.ethereum;
    if (!wallet?.on) return;
    const handleAccounts = accounts => {
      if (isDemoMode()) return;
      ++session.current; ++syncId.current;
      setAccount(accounts[0] || null); setBalances(EMPTY_BALANCES); setSwapOut('');
    };
    const handleChain = () => { if (!isDemoMode()) { ++session.current; setIsCorrectChain(false); syncData(); } };
    wallet.on('accountsChanged', handleAccounts); wallet.on('chainChanged', handleChain);
    return () => { wallet.removeListener?.('accountsChanged', handleAccounts); wallet.removeListener?.('chainChanged', handleChain); };
  }, [syncData]);
  const connectAccount = async (connect, demo) => {
    if (busy.current) return;
    busy.current = true; setLoading(true);
    try {
      const address = await connect();
      ++session.current; setDemoMode(demo); setAccount(address); setTxStatus(null);
    } catch (error) { showError(error); }
    finally { busy.current = false; setLoading(false); }
  };
  const connectWallet = () => connectAccount(connectMetaMask, false);
  const startDemo = () => connectAccount(connectDemo, true);
  const disconnect = () => {
    if (busy.current) return;
    disconnectWallet(); ++session.current; ++syncId.current;
    setDemoMode(false); setAccount(null); setBalances(EMPTY_BALANCES); setSwapOut('');
  };
  const handleSwitchNetwork = async () => {
    try { await switchToHardhat(); await syncData(); } catch (error) { showError(error); }
  };
  const copyToClipboard = async (text, label) => {
    try { await navigator.clipboard.writeText(text); setCopiedText(label); setTimeout(() => setCopiedText(''), 2000); }
    catch { showError(new Error('Браузер не дозволив копіювання. Адресу можна виділити вручну.')); }
  };
  const saveAddresses = async () => {
    try { await validateDeployment(draftAddresses); setCustomAddresses({ ...draftAddresses }); setShowSettings(false); }
    catch (error) { showError(error); }
  };
  useEffect(() => {
    let active = true;
    setSwapOut(''); setQuoteError('');
    if (!ready || activeTab !== 'swap' || safeUnits(swapIn) === 0n) return;
    const timer = setTimeout(async () => {
      try {
        const out = await estimateAmountOut(isTokenABase ? customAddresses.TOKEN_A : customAddresses.TOKEN_B, swapIn, customAddresses);
        if (active) setSwapOut(out);
      } catch (error) { if (active) setQuoteError(errorMessage(error)); }
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [ready, swapIn, isTokenABase, activeTab, customAddresses, reserves.reserve0, reserves.reserve1]);
  useEffect(() => {
    let active = true;
    setLiqQuote(null); setLiqQuoteError('');
    if (!ready || activeTab !== 'liquidity' || liquidityTab !== 'add' || safeUnits(liqAmount0) === 0n || safeUnits(liqAmount1) === 0n) return;
    const timer = setTimeout(async () => {
      try { const quote = await quoteLiquidity(liqAmount0, liqAmount1, customAddresses); if (active) setLiqQuote(quote); }
      catch (error) { if (active) setLiqQuoteError(errorMessage(error)); }
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [ready, activeTab, liquidityTab, liqAmount0, liqAmount1, customAddresses, reserves.reserve0, reserves.reserve1]);
  useEffect(() => {
    let active = true;
    setNeedApprovalSwap(false); setNeedApprovalLiqA(false); setNeedApprovalLiqB(false);
    setAllowanceError(''); setAllowanceChecking(false);
    if (!account || !ready || !isCorrectChain) return;
    setAllowanceChecking(true);
    const check = async () => {
      try {
        if (activeTab === 'swap' && safeUnits(swapIn) > 0n) {
          const allowed = await checkAllowance(isTokenABase ? customAddresses.TOKEN_A : customAddresses.TOKEN_B, account, customAddresses.EXCHANGE, swapIn);
          if (active) setNeedApprovalSwap(!allowed);
        }
        if (activeTab === 'liquidity' && liquidityTab === 'add') {
          const [a, b] = await Promise.all([
            safeUnits(liqAmount0) > 0n ? checkAllowance(customAddresses.TOKEN_A, account, customAddresses.EXCHANGE, liqAmount0) : true,
            safeUnits(liqAmount1) > 0n ? checkAllowance(customAddresses.TOKEN_B, account, customAddresses.EXCHANGE, liqAmount1) : true,
          ]);
          if (active) { setNeedApprovalLiqA(!a); setNeedApprovalLiqB(!b); }
        }
      } catch (error) { if (active) setAllowanceError(errorMessage(error)); }
      finally { if (active) setAllowanceChecking(false); }
    };
    check();
    return () => { active = false; };
  }, [account, ready, isCorrectChain, activeTab, liquidityTab, swapIn, isTokenABase, liqAmount0, liqAmount1, customAddresses, allowanceVersion]);
  const handleReverseTokens = () => { setIsTokenABase(value => !value); setSwapIn(swapOut || ''); setSwapOut(''); };
  const handleLiqAmount0Change = value => {
    const val = normalizeAmount(value); setLiqAmount0(val);
    if (!val || safeUnits(val) === 0n) { setLiqAmount1(''); return; }
    if (safeUnits(reserves.reserve0) > 0n) setLiqAmount1(proportionalAmount(val, reserves.reserve0, reserves.reserve1));
  };
  const handleLiqAmount1Change = value => {
    const val = normalizeAmount(value); setLiqAmount1(val);
    if (!val || safeUnits(val) === 0n) { setLiqAmount0(''); return; }
    if (safeUnits(reserves.reserve1) > 0n) setLiqAmount0(proportionalAmount(val, reserves.reserve1, reserves.reserve0));
  };
  const handleTransaction = async (action, description, onSuccess) => {
    if (busy.current) return;
    if (!account) return connectWallet();
    if (!isCorrectChain) return handleSwitchNetwork();
    if (!ready) return;
    busy.current = true; setLoading(true); setTxHash(''); setTxStatus('pending'); setTxDesc(description);
    const currentSession = session.current;
    try {
      const receipt = await action(setTxHash);
      setTxHash(receipt.hash); setTxStatus('success'); setTxDesc(previous => 'Операцію підтверджено. ' + previous);
      setAllowanceVersion(v => v + 1);
      if (currentSession === session.current) { onSuccess?.(); await syncData(); }
    } catch (error) { setTxStatus('error'); setTxDesc(errorMessage(error)); }
    finally { busy.current = false; setLoading(false); }
  };
  const handleFaucetMint = (token, symbol) => handleTransaction(
    submitted => mintTokens(token, '100', account, customAddresses, submitted), `Отримання 100 тестових ${symbol}.`);
  const handleAction = () => {
    if (!account) return connectWallet();
    if (!isCorrectChain) return handleSwitchNetwork();
    if (validationError || allowanceChecking || !ready || busy.current) return;
    const exchange = customAddresses.EXCHANGE;
    const currentSession = session.current;
    const assertSession = () => {
      if (currentSession !== session.current) throw new Error('Гаманець або пул змінився. Перевірте дані й повторіть операцію.');
    };
    const approve = (token, amount, symbol, submitted) => {
      assertSession(); setTxDesc(`Дозвіл на використання ${symbol}.`);
      return approveToken(token, exchange, amount, customAddresses, account, submitted);
    };
    return handleTransaction(async submitted => {
      if (activeTab === 'swap') {
        const token = isTokenABase ? customAddresses.TOKEN_A : customAddresses.TOKEN_B;
        const allowed = await checkAllowance(token, account, exchange, swapIn);
        assertSession();
        if (!allowed) return approve(token, swapIn, isTokenABase ? 'TKNA' : 'TKNB', submitted);
        setTxDesc(`Обмін ${swapIn} ${isTokenABase ? 'TKNA' : 'TKNB'}.`);
        return executeSwap(token, swapIn, minimumAmount(swapOut), customAddresses, account, submitted);
      }
      if (liquidityTab === 'add') {
        const [allowedA, allowedB] = await Promise.all([
          checkAllowance(customAddresses.TOKEN_A, account, exchange, liqAmount0),
          checkAllowance(customAddresses.TOKEN_B, account, exchange, liqAmount1),
        ]);
        assertSession();
        if (!allowedA) return approve(customAddresses.TOKEN_A, liqAmount0, 'TKNA', submitted);
        if (!allowedB) return approve(customAddresses.TOKEN_B, liqAmount1, 'TKNB', submitted);
        setTxDesc('Додавання ліквідності до пулу.');
        return executeAddLiquidity(liqAmount0, liqAmount1, liqQuote, customAddresses, account, submitted);
      }
      return executeRemoveLiquidity(lpRemoveAmount, { a: estimatedReturnedA, b: estimatedReturnedB }, customAddresses, account, submitted);
    }, activeTab === 'liquidity' && liquidityTab === 'remove' ? 'Виведення вашої ліквідності.' : 'Перевірка параметрів операції.',
    activeTab === 'liquidity' && liquidityTab === 'remove' ? () => setLpRemoveAmount('') : undefined);
  };
  const poolTokenPrice = ratioLabel(reserves.reserve1, reserves.reserve0);
  const reversePoolPrice = ratioLabel(reserves.reserve0, reserves.reserve1);
  const userLpShare = safeUnits(reserves.lpTotalSupply) > 0n ? (Number(balances.lp) / Number(reserves.lpTotalSupply) * 100).toFixed(2) : '0.00';
  const estimatedReturnedA = redemption(lpRemoveAmount, reserves.reserve0, reserves.lpTotalSupply);
  const estimatedReturnedB = redemption(lpRemoveAmount, reserves.reserve1, reserves.lpTotalSupply);
  const swapMin = safeUnits(swapOut) > 0n ? minimumAmount(swapOut) : '0';
  const fee = formatAmount(safeUnits(swapIn) * 3n / 1000n);
  const inputReserve = isTokenABase ? reserves.reserve0 : reserves.reserve1;
  const outputReserve = isTokenABase ? reserves.reserve1 : reserves.reserve0;
  const spotOutput = safeUnits(inputReserve) > 0n ? safeUnits(swapIn) * safeUnits(outputReserve) / safeUnits(inputReserve) : 0n;
  const priceImpact = spotOutput > 0n && safeUnits(swapOut) > 0n ? Math.max(0, 100 - Number(safeUnits(swapOut)) / Number(spotOutput) * 100).toFixed(2) : '0.00';
  const balanceFor = key => account && isCorrectChain ? balances[key] : undefined;
  let validationError = '';
  if (activeTab === 'swap') {
    if (swapIn) validationError = amountError(swapIn, balanceFor(isTokenABase ? 'tokenA' : 'tokenB'));
    if (!validationError && quoteError) validationError = quoteError;
  } else if (liquidityTab === 'add') {
    if (liqAmount0 || liqAmount1) validationError = amountError(liqAmount0, balanceFor('tokenA')) || amountError(liqAmount1, balanceFor('tokenB')) || liqQuoteError;
  } else if (lpRemoveAmount) {
    validationError = amountError(lpRemoveAmount, balanceFor('lp'));
    if (!validationError && (safeUnits(estimatedReturnedA) === 0n || safeUnits(estimatedReturnedB) === 0n)) validationError = 'Сума LP замала для виведення обох активів.';
  }
  if (!validationError && allowanceError) validationError = allowanceError;
  const actionDisabled = loading || allowanceChecking || (account && isCorrectChain && (!ready || !!validationError ||
    (activeTab === 'swap' && (safeUnits(swapIn) === 0n || safeUnits(swapMin) === 0n)) ||
    (activeTab === 'liquidity' && liquidityTab === 'add' && !liqQuote) ||
    (activeTab === 'liquidity' && liquidityTab === 'remove' && safeUnits(lpRemoveAmount) === 0n)));
  const actionLabel = loading ? (txHash ? 'Очікування підтвердження…' : 'Перевірка операції…')
    : allowanceChecking ? 'Перевірка дозволів…' : !account ? 'Під’єднати гаманець'
    : !isCorrectChain ? 'Перейти до Hardhat' : activeTab === 'swap'
    ? (needApprovalSwap ? 'Дозволити використання токенів' : 'Обміняти токени')
    : liquidityTab === 'remove' ? 'Вивести ліквідність'
    : needApprovalLiqA ? 'Дозволити TKNA' : needApprovalLiqB ? 'Дозволити TKNB' : 'Додати ліквідність';
  return (
    <div className="app-shell min-h-screen pb-20 bg-[#0d0f17] text-white">
      <Navbar account={account} onConnect={connectWallet} onDisconnect={disconnect} onDemo={startDemo} demoMode={demoMode} isCorrectChain={isCorrectChain} loading={loading} ethBalance={balances.eth} theme={theme} onThemeChange={setTheme} />

      <main id="main" className="app-main pt-28 flex flex-col items-center px-4 max-w-[1200px] mx-auto">
        <fieldset disabled={loading} className="w-full min-w-0 border-0 p-0 m-0">
        <div className="demo-notice" role="status">
          <span>{demoMode ? 'Локальне демо · операції виконуються тестовим гаманцем' : 'Навчальний DEX · локальна мережа Hardhat · тестові активи'}</span>
          <button type="button" onClick={syncData} disabled={refreshing} className="refresh-data">
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />{refreshing ? 'Оновлення…' : 'Оновити дані'}
          </button>
        </div>
        {dataError && <div role="alert" className="data-error"><AlertCircle size={18} /><span>{dataError}</span></div>}
        <div className={`sync-indicator ${ready ? 'is-ready' : ''}`} role="status"><i />{ready ? `Дані оновлено ${new Date(updatedAt).toLocaleTimeString('uk-UA')}` : 'Підключення до локального пулу…'}</div>
        {/* Network warning banner */}
        {!isCorrectChain && account && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="network-banner w-full max-w-[480px] mb-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row items-center justify-between gap-4 backdrop-blur-md"
          >
            <div className="flex items-center gap-3">
              <AlertCircle className="text-amber-500 shrink-0" size={24} />
              <div>
              <h4 className="text-sm font-bold text-white">Неправильна мережа</h4>
              <p className="text-xs text-gray-400">Під’єднайте MetaMask до локальної мережі Hardhat (localhost:8545).</p>
              </div>
            </div>
            <button
              onClick={handleSwitchNetwork}
              className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold py-2 px-4 rounded-xl transition-all cursor-pointer shadow-md shrink-0 active:scale-95"
            >
              Змінити мережу
            </button>
          </motion.div>
        )}

        <section className="hero-intro" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="hero-eyebrow"><span /> ДЕЦЕНТРАЛІЗОВАНИЙ ОБМІН</p>
            <h1 id="hero-title">Обмінюй легко.<br /><span>Рухай ліквідність.</span></h1>
            <p>Обмін токенів і частка у пулі — прозоро, просто, на твоїх умовах.</p>
            <a className="hero-trade-link" href="#trade-area">Перейти до обміну <ArrowDown size={14} aria-hidden="true" /></a>
          </div>
          <LiquidityOrbit direction={isTokenABase} loading={loading} ready={ready} txStatus={txStatus} />
        </section>

        <div className="dashboard-grid w-full grid grid-cols-1 lg:grid-cols-3 gap-8 mt-4 items-start">

          {/* LEFT SIDE: Faucet & Addresses */}
          <div className="space-y-6 lg:col-span-1">

            {/* Gravity Faucet Faucet */}
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="glass-panel p-5 border border-white/5 bg-[#1b1d28]/70"
            >
              <div className="flex items-center gap-2 mb-4 border-b border-white/5 pb-3">
                <Droplet className="text-indigo-400" size={20} />
                <h3 className="text-sm font-bold uppercase tracking-wider text-gray-300">Тестові токени</h3>
              </div>
              <p className="text-xs text-gray-400 mb-5 leading-relaxed">
                {account ? 'Отримайте тестові токени на гаманець, щоб перевірити обмін і роботу пулу.' : 'Спершу оберіть локальне демо або під’єднайте MetaMask.'}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => handleFaucetMint(customAddresses.TOKEN_A, 'TKNA')}
                  disabled={loading || !account || !isCorrectChain || !ready}
                  className="faucet-button bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 hover:border-indigo-500/40 text-indigo-300 font-bold py-3 px-4 rounded-xl text-xs flex flex-col items-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  <span className="text-[10px] text-gray-500">Токен A</span>
                  <span>Отримати 100 TKNA</span>
                </button>
                <button
                  onClick={() => handleFaucetMint(customAddresses.TOKEN_B, 'TKNB')}
                  disabled={loading || !account || !isCorrectChain || !ready}
                  className="faucet-button bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/20 hover:border-purple-500/40 text-purple-300 font-bold py-3 px-4 rounded-xl text-xs flex flex-col items-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  <span className="text-[10px] text-gray-500">Токен B</span>
                  <span>Отримати 100 TKNB</span>
                </button>
              </div>
            </motion.div>

            {/* Smart Contract addresses registry */}
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="glass-panel p-5 border border-white/5 bg-[#1b1d28]/70"
            >
              <div className="flex items-center justify-between border-b border-white/5 pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <Settings className="text-indigo-400" size={18} />
                  <h3 className="text-sm font-bold uppercase tracking-wider text-gray-300">Адреси контрактів</h3>
                </div>
                <button
                  onClick={() => { setDraftAddresses(customAddresses); setShowSettings(!showSettings); }}
                  className="text-xs font-semibold text-indigo-400 hover:text-indigo-300"
                >
                  {showSettings ? 'Згорнути' : 'Налаштувати'}
                </button>
              </div>

              {showSettings ? (
                <div className="space-y-4">
                  <p className="text-[10px] text-gray-500 leading-normal">
                    Вкажіть адреси після повторного розгортання контрактів. Значення діють до перезавантаження сторінки.
                  </p>
                  <div>
                    <label className="text-[10px] text-gray-400 block mb-1">Фабрика пар</label>
                    <input
                      type="text"
                      aria-label="Фабрика пар" value={draftAddresses.FACTORY}
                      onChange={(e) => setDraftAddresses({...draftAddresses, FACTORY: e.target.value})}
                      className="bg-black/40 border border-white/10 rounded-lg p-2 text-xs font-mono w-full text-gray-300 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-gray-400 block mb-1">Токен A (TKNA)</label>
                    <input
                      type="text"
                      aria-label="Адреса токена TKNA" value={draftAddresses.TOKEN_A}
                      onChange={(e) => setDraftAddresses({...draftAddresses, TOKEN_A: e.target.value})}
                      className="bg-black/40 border border-white/10 rounded-lg p-2 text-xs font-mono w-full text-gray-300 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-gray-400 block mb-1">Токен B (TKNB)</label>
                    <input
                      type="text"
                      aria-label="Адреса токена TKNB" value={draftAddresses.TOKEN_B}
                      onChange={(e) => setDraftAddresses({...draftAddresses, TOKEN_B: e.target.value})}
                      className="bg-black/40 border border-white/10 rounded-lg p-2 text-xs font-mono w-full text-gray-300 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-gray-400 block mb-1">Обмінник (A/B)</label>
                    <input
                      type="text"
                      aria-label="Адреса обмінника" value={draftAddresses.EXCHANGE}
                      onChange={(e) => setDraftAddresses({...draftAddresses, EXCHANGE: e.target.value})}
                      className="bg-black/40 border border-white/10 rounded-lg p-2 text-xs font-mono w-full text-gray-300 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <button type="button" onClick={saveAddresses} className="action-btn w-full text-xs">Перевірити й застосувати</button>
                  <button
                    onClick={() => {
                      setCustomAddresses(DEFAULT_CONTRACTS);
                      setDraftAddresses(DEFAULT_CONTRACTS);
                      setShowSettings(false);
                    }}
                    className="w-full bg-white/5 hover:bg-white/10 py-2 rounded-xl text-xs font-bold transition-all text-gray-400 hover:text-white"
                  >
                    Відновити стандартні адреси
                  </button>
                </div>
              ) : (
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between items-center p-2 rounded-lg bg-black/20">
                  <span className="text-gray-500">Пара A/B</span>
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-gray-300">{customAddresses.EXCHANGE.slice(0, 6)}...{customAddresses.EXCHANGE.slice(-4)}</span>
                      <button aria-label="Копіювати адресу пулу" onClick={() => copyToClipboard(customAddresses.EXCHANGE, 'pair')} className="text-gray-600 hover:text-white p-0.5 rounded cursor-pointer">
                        {copiedText === 'pair' ? <CheckCircle size={12} className="text-green-400" /> : <Copy size={12} />}
                      </button>
                    </div>
                  </div>
                  <div className="flex justify-between items-center p-2 rounded-lg bg-black/20">
                    <span className="text-gray-500">TKNA</span>
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-gray-300">{customAddresses.TOKEN_A.slice(0, 6)}...{customAddresses.TOKEN_A.slice(-4)}</span>
                      <button aria-label="Копіювати адресу TKNA" onClick={() => copyToClipboard(customAddresses.TOKEN_A, 'tkna')} className="text-gray-600 hover:text-white p-0.5 rounded cursor-pointer">
                        {copiedText === 'tkna' ? <CheckCircle size={12} className="text-green-400" /> : <Copy size={12} />}
                      </button>
                    </div>
                  </div>
                  <div className="flex justify-between items-center p-2 rounded-lg bg-black/20">
                    <span className="text-gray-500">TKNB</span>
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-gray-300">{customAddresses.TOKEN_B.slice(0, 6)}...{customAddresses.TOKEN_B.slice(-4)}</span>
                      <button aria-label="Копіювати адресу TKNB" onClick={() => copyToClipboard(customAddresses.TOKEN_B, 'tknb')} className="text-gray-600 hover:text-white p-0.5 rounded cursor-pointer">
                        {copiedText === 'tknb' ? <CheckCircle size={12} className="text-green-400" /> : <Copy size={12} />}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </div>

          {/* MIDDLE COLUMN: Swap Card / Liquidity Panel */}
          <div id="trade-area" className="lg:col-span-1">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass-panel w-full p-2 bg-[#1b1d28]/90 border border-white/10 shadow-2xl"
            >
              {/* Card Navigation */}
              <div className="trade-tabs flex p-1 gap-1 bg-black/20 rounded-[28px]" role="tablist" aria-label="Операції DEX">
                <button
                  role="tab" id="tab-swap" aria-selected={activeTab === 'swap'} aria-controls="trade-panel" onClick={() => setActiveTab('swap')}
                  className={`flex-1 py-3 rounded-[24px] text-xs uppercase tracking-wider font-bold transition-all cursor-pointer ${
                    activeTab === 'swap' ? 'bg-[#13151f] text-white shadow-lg border border-white/5' : 'text-gray-500 hover:text-gray-300'
                  }`}
                >
                  {activeTab === 'swap' && <motion.span className="tab-highlight" layoutId="trade-tab" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}<span>Обмін</span>
                </button>
                <button
                  role="tab" id="tab-liquidity" aria-selected={activeTab === 'liquidity'} aria-controls="trade-panel" onClick={() => setActiveTab('liquidity')}
                  className={`flex-1 py-3 rounded-[24px] text-xs uppercase tracking-wider font-bold transition-all cursor-pointer ${
                    activeTab === 'liquidity' ? 'bg-[#13151f] text-white shadow-lg border border-white/5' : 'text-gray-500 hover:text-gray-300'
                  }`}
                >
                  {activeTab === 'liquidity' && <motion.span className="tab-highlight" layoutId="trade-tab" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}<span>Ліквідність</span>
                </button>
              </div>

              <AnimatePresence mode="wait" initial={false}>
              <motion.div id="trade-panel" role="tabpanel" aria-labelledby={`tab-${activeTab}`} key={`${activeTab}-${liquidityTab}`}
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .18 }} className="trade-panel p-4 pt-6 space-y-4">

                {/* SWAP CARD */}
                {activeTab === 'swap' && (
                  <div className="space-y-4">
                    <div className="flex justify-between items-center px-1">
                      <h2 className="text-sm font-bold text-gray-300 uppercase tracking-wider">Обмін</h2>
                      <div className="flex items-center gap-1 text-[11px] font-semibold text-gray-500 bg-white/5 px-2 py-0.5 rounded-lg border border-white/5">
                        <AlertCircle size={11} className="text-indigo-400" />
                    Допуск: 0,5%
                      </div>
                    </div>

                    <div className="space-y-1 relative">
                      <TradeInput
                        label="Віддаєте"
                        token={isTokenABase ? "TKNA" : "TKNB"}
                        value={swapIn}
                        onChange={value => setSwapIn(normalizeAmount(value))}
                        balance={isTokenABase ? balances.tokenA : balances.tokenB}
                        onMax={() => setSwapIn(isTokenABase ? balances.tokenA : balances.tokenB)}
                      />

                      <div className="flex justify-center -my-3 z-10 relative">
                        <motion.button aria-label="Змінити напрямок обміну" whileTap={{ rotate: 180, scale: .9 }} onClick={handleReverseTokens}
                          className="bg-[#1b1d28] hover:bg-[#232635] p-2.5 rounded-xl border border-white/10 hover:border-indigo-500/50 hover:text-white transition-all shadow-xl cursor-pointer hover:scale-105 active:scale-95"
                        >
                          <ArrowDown size={14} className="text-indigo-400" />
                        </motion.button>
                      </div>

                      <TradeInput
                        label="Отримаєте"
                        token={isTokenABase ? "TKNB" : "TKNA"}
                        value={swapOut}
                        balance={isTokenABase ? balances.tokenB : balances.tokenA}
                      />
                    </div>

                    {/* Swap Quote details */}
                    {swapIn && parseFloat(swapIn) > 0 && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="bg-black/20 rounded-2xl p-4 space-y-2.5 border border-white/5 text-xs font-semibold text-gray-400"
                      >
                        <div className="flex justify-between items-center">
                          <span>Курс пулу</span>
                          <span className="text-white font-mono">
                            {isTokenABase ? `1 TKNA = ${poolTokenPrice} TKNB` : `1 TKNB = ${reversePoolPrice} TKNA`}
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span>Мінімум до отримання</span>
                          <span className="text-white font-mono">
                            {Number(swapOut) > 0 ? `${swapMin} ${isTokenABase ? "TKNB" : "TKNA"}` : '—'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span>Комісія пулу · 0,3%</span>
                          <span className="text-white font-mono">
                            {fee} {isTokenABase ? "TKNA" : "TKNB"}
                          </span>
                        </div>
                        <div className="flex justify-between"><span>Відхилення від курсу пулу з комісією</span><span>{swapOut ? priceImpact + '%' : 'Очікування котирування'}</span></div>
                        {Number(priceImpact) > 5 && <p className="text-amber-600">Велика сума обміну помітно змінює курс пулу.</p>}
                      </motion.div>
                    )}
                  </div>
                )}

                {/* LIQUIDITY CARD */}
                {activeTab === 'liquidity' && (
                  <div className="space-y-4">
                    {/* Add vs Remove selector */}
                    <div className="flex p-0.5 gap-1 bg-black/30 rounded-xl border border-white/5">
                      <button
                        onClick={() => setLiquidityTab('add')}
                        className={`flex-1 py-1.5 rounded-lg text-[10px] uppercase font-bold transition-all cursor-pointer ${
                          liquidityTab === 'add' ? 'bg-[#1b1d28] text-white border border-white/5' : 'text-gray-500'
                        }`}
                      >
                        Додати ліквідність
                      </button>
                      <button
                        onClick={() => setLiquidityTab('remove')}
                        className={`flex-1 py-1.5 rounded-lg text-[10px] uppercase font-bold transition-all cursor-pointer ${
                          liquidityTab === 'remove' ? 'bg-[#1b1d28] text-white border border-white/5' : 'text-gray-500'
                        }`}
                      >
                        Вивести ліквідність
                      </button>
                    </div>

                    {liquidityTab === 'add' ? (
                      <div className="space-y-4">
                        <div className="flex justify-between items-center px-1">
                          <h2 className="text-sm font-bold text-gray-300 uppercase tracking-wider">Додати до пулу</h2>
                          {parseFloat(reserves.reserve0) === 0 && (
                            <span className="text-[9px] bg-indigo-500/20 text-indigo-300 py-0.5 px-2 rounded-full border border-indigo-500/20 font-bold uppercase">
                              Перше поповнення
                            </span>
                          )}
                        </div>

                        <div className="space-y-1 relative">
                          <TradeInput
                            label="Актив 1"
                            token="TKNA"
                            value={liqAmount0}
                            onChange={handleLiqAmount0Change}
                            balance={balances.tokenA}
                            onMax={() => handleLiqAmount0Change(balances.tokenA)}
                          />
                          <div className="flex justify-center -my-3 z-10 relative">
                            <div className="bg-[#1b1d28] p-2.5 rounded-xl border border-white/10">
                              <Plus size={14} className="text-gray-500" />
                            </div>
                          </div>
                          <TradeInput
                            label="Актив 2"
                            token="TKNB"
                            value={liqAmount1}
                            onChange={handleLiqAmount1Change}
                            balance={balances.tokenB}
                            onMax={() => handleLiqAmount1Change(balances.tokenB)}
                          />
                        </div>

                        {/* Ratio Info */}
                        {parseFloat(reserves.reserve0) > 0 && (
                          <div className="bg-black/20 rounded-xl p-3 text-[11px] font-semibold text-gray-400 flex justify-between border border-white/5">
                            <span>Пропорція внесення</span>
                            <span className="text-white font-mono">1 TKNA : {poolTokenPrice} TKNB</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="flex justify-between items-center px-1">
                          <h2 className="text-sm font-bold text-gray-300 uppercase tracking-wider">Вивести свою частку</h2>
                          <span className="text-[10px] font-bold text-gray-500">
                            Доступно: {balances.lp} LP
                          </span>
                        </div>

                        <div className="bg-black/20 hover:bg-black/40 border border-white/5 rounded-2xl p-4 transition-all duration-300 space-y-4">
                          <div className="lp-percent-row flex justify-between items-center">
                            <span className="text-xs font-semibold text-gray-400">Кількість LP-токенів</span>
                            <div className="flex gap-1">
                              {['25', '50', '75', '100'].map((pct) => (
                                <button
                                  key={pct}
                                  onClick={() => {
                                    setLpRemoveAmount(portion(balances.lp, pct));
                                  }}
                                  className="text-[9px] font-bold bg-white/5 hover:bg-white/15 px-2 py-1 rounded text-indigo-400 hover:text-white transition-colors cursor-pointer border border-white/5"
                                >
                                  {pct}%
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex justify-between items-center gap-4">
                            <input
                              type="text" inputMode="decimal" aria-label="Кількість LP-токенів"
                              placeholder="0.0"
                              value={lpRemoveAmount}
                              onChange={(e) => setLpRemoveAmount(normalizeAmount(e.target.value))}
                              className="bg-transparent border-none text-2xl font-bold outline-none w-full text-white placeholder-gray-700 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                            <span className="font-bold text-xs uppercase tracking-wider text-gray-400 shrink-0 bg-white/5 px-3 py-1 rounded-xl border border-white/5">
                              DEX-LP
                            </span>
                          </div>
                        </div>

                        {/* Return preview */}
                        {lpRemoveAmount && parseFloat(lpRemoveAmount) > 0 && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            className="bg-black/20 rounded-2xl p-4 space-y-2 border border-white/5 text-xs font-semibold text-gray-400"
                          >
                            <span className="text-gray-500 uppercase text-[9px] tracking-wider block mb-1">Орієнтовно отримаєте</span>
                            <div className="flex justify-between text-white font-mono">
                              <span>Токен A (TKNA)</span>
                              <span>{estimatedReturnedA} TKNA</span>
                            </div>
                            <div className="flex justify-between text-white font-mono">
                              <span>Токен B (TKNB)</span>
                              <span>{estimatedReturnedB} TKNB</span>
                            </div>
                          </motion.div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'liquidity' && liquidityTab === 'add' && liqQuote && (
                  <div className="quote-summary">
                    <p>Буде внесено: {display(liqQuote.a)} TKNA та {display(liqQuote.b)} TKNB.</p>
                    <p>Отримаєте: {display(liqQuote.lp)} DEX-LP.</p>
                    <p>Невикористана частина токенів залишиться в гаманці.</p>
                  </div>
                )}
                {validationError && <p role="alert" className="validation-error">{validationError}</p>}
                <p className="operation-note">Допустима зміна котирування 0,5%. Час дії транзакції 10 хвилин.</p>
                <div className="operation-steps" aria-label="Кроки операції">
                  <span className={account ? 'is-done' : 'is-current'}><i>1</i>Гаманець</span>
                  <span className={account && !validationError && (activeTab === 'swap' ? safeUnits(swapIn) > 0n : liquidityTab === 'add' ? safeUnits(liqAmount0) > 0n : safeUnits(lpRemoveAmount) > 0n) ? 'is-done' : ''}><i>2</i>Сума</span>
                  <span className={account && ready && !needApprovalSwap && !needApprovalLiqA && !needApprovalLiqB && !allowanceChecking ? 'is-done' : ''}><i>3</i>{activeTab === 'liquidity' && liquidityTab === 'remove' ? 'Перевірка' : 'Дозвіл'}</span>
                  <span className={loading ? 'is-current' : ''}><i>4</i>Транзакція</span>
                </div>
                {/* ACTION BUTTON */}
                <motion.button whileHover={actionDisabled ? undefined : { y: -2 }} whileTap={actionDisabled ? undefined : { scale: .98 }}
                  onClick={handleAction}
                  disabled={actionDisabled}
                  className={`action-btn w-full mt-4 flex justify-center items-center gap-2 cursor-pointer relative ${loading ? 'is-pending' : ''}`}
                >
                  {(loading || allowanceChecking) && <RefreshCw className="animate-spin" size={17} aria-hidden="true" />}
                  <AnimatePresence mode="wait" initial={false}><motion.span key={actionLabel} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: .12 }}>{actionLabel}</motion.span></AnimatePresence>
                </motion.button>
              </motion.div>
              </AnimatePresence>
            </motion.div>
          </div>

          {/* RIGHT SIDE: Pool Statistics Dashboard */}
          <div className="space-y-6 lg:col-span-1">
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="glass-panel p-5 border border-white/5 bg-[#1b1d28]/70"
            >
              <div className="flex items-center gap-2 mb-4 border-b border-white/5 pb-3">
                <Activity className="text-indigo-400" size={20} />
                <h3 className="text-sm font-bold uppercase tracking-wider text-gray-300">Стан пулу</h3>
              </div>

              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-black/25 p-3 rounded-xl border border-white/5">
                    <span className="text-[10px] text-gray-500 block font-bold uppercase mb-1">Резерв TKNA</span>
                    <span className="text-base font-bold font-mono text-white">
                      <AnimatedAmount>{display(reserves.reserve0)}</AnimatedAmount>
                    </span>
                  </div>
                  <div className="bg-black/25 p-3 rounded-xl border border-white/5">
                    <span className="text-[10px] text-gray-500 block font-bold uppercase mb-1">Резерв TKNB</span>
                    <span className="text-base font-bold font-mono text-white">
                      <AnimatedAmount>{display(reserves.reserve1)}</AnimatedAmount>
                    </span>
                  </div>
                </div>

                <div className="space-y-3 text-xs font-semibold text-gray-400 border-t border-white/5 pt-4">
                  <div className="flex justify-between items-center">
                    <span>Курс пулу</span>
                    <span className="text-white font-mono">1 TKNA = {poolTokenPrice} TKNB</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Випущено LP-токенів</span>
                    <span className="text-white font-mono">
                      {parseFloat(reserves.lpTotalSupply).toFixed(4)} DEX-LP
                    </span>
                  </div>
                  <div className="flex justify-between items-center border-t border-white/5 pt-3">
                    <span className="text-indigo-400">Ваша частка</span>
                    <span className="text-indigo-300 font-bold font-mono"><AnimatedAmount>{userLpShare + '%'}</AnimatedAmount></span>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Wallet details */}
            {account && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-panel p-5 border border-white/5 bg-[#1b1d28]/70"
              >
                <div className="border-b border-white/5 pb-3 mb-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">Баланс гаманця</h3>
                </div>
                <div className="space-y-3 text-xs font-bold text-gray-300">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                      <span>Ethereum (ETH)</span>
                    </div>
                    <span className="font-mono text-white">{Number(balances.eth).toFixed(6)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                      <span>Токен A (TKNA)</span>
                    </div>
                    <span className="font-mono text-white">
                      <AnimatedAmount>{display(balances.tokenA)}</AnimatedAmount>
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                      <span>Токен B (TKNB)</span>
                    </div>
                    <span className="font-mono text-white">
                      <AnimatedAmount>{display(balances.tokenB)}</AnimatedAmount>
                    </span>
                  </div>
                  <div className="flex justify-between items-center border-t border-white/5 pt-3">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-green-500" />
                      <span className="text-gray-400">Частка пулу (DEX-LP)</span>
                    </div>
                    <span className="font-mono text-green-400">
                      <AnimatedAmount>{display(balances.lp)}</AnimatedAmount>
                    </span>
                  </div>
                </div>
              </motion.div>
            )}
          </div>

        </div>
        <section className="history-section glass-panel" aria-label="Історія операцій пулу">
          <h2>Останні операції пулу</h2>
          <p>Підтверджені події з локального блокчейну. Показано до 10 операцій за останні 2000 блоків.</p>
          {!history.length && <p>{ready ? 'Операцій ще немає.' : 'Очікування підключення до локального вузла.'}</p>}
          {historyError && <p role="alert" className="validation-error">Історію не вдалося оновити. {historyError}</p>}
          <ol><AnimatePresence initial={false}>{history.map(item => <motion.li layout key={item.id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} transition={{ duration: .22 }}>
            <div><strong>{item.kind === 'Swap' ? 'Обмін' : item.kind === 'LiquidityAdded' ? 'Додавання ліквідності' : 'Виведення ліквідності'}</strong>
              <span>Блок {item.block} · {item.account.slice(0,6)}…{item.account.slice(-4)}</span></div>
            <p>{display(item.a)} {item.kind === 'Swap' ? item.input : 'TKNA'} {item.kind === 'Swap' ? '→' : '+'} {display(item.b)} {item.kind === 'Swap' ? (item.input === 'TKNA' ? 'TKNB' : 'TKNA') : 'TKNB'}</p>
            <button type="button" onClick={() => copyToClipboard(item.hash, item.id)} aria-label="Копіювати хеш транзакції">{copiedText === item.id ? 'Скопійовано' : item.hash.slice(0,12) + '…'}</button>
          </motion.li>)}</AnimatePresence></ol>
        </section>
        </fieldset>
      </main>

      <TransactionToast
        status={txStatus}
        onDismiss={() => setTxStatus(null)}
        txHash={txHash}
        desc={txDesc} demoMode={demoMode}
      />
      <MascotAssistant
        account={account}
        isCorrectChain={isCorrectChain}
        activeTab={activeTab}
        liquidityTab={liquidityTab}
        swapIn={swapIn}
        swapOut={swapOut}
        needApprovalSwap={needApprovalSwap}
        needApprovalLiqA={needApprovalLiqA}
        needApprovalLiqB={needApprovalLiqB}
        loading={loading} ready={ready} dataError={dataError} txStatus={txStatus} demoMode={demoMode}
      />
    </div>
  );
}

export default App;
