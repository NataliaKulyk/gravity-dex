import { Globe2, Wallet } from 'lucide-react';
import ThemeSwitcher from './ThemeSwitcher';

export default function Navbar({ account, onConnect, onDisconnect, onDemo, demoMode, isCorrectChain, loading, ethBalance, theme, onThemeChange }) {
  return (
    <header className="mono-nav">
      <a className="mono-brand" href="#main" aria-label="Gravity DEX — на головну">
        <span className="mono-brand-mark"><Globe2 size={19} aria-hidden="true" /></span>
        <span>Gravity<span style={{ fontWeight: 450 }}> DEX</span></span>
      </a>

      <div className="flex items-center">
        <ThemeSwitcher theme={theme} onChange={onThemeChange} />
        <div className="network-chip" aria-label="Мережа Hardhat Localhost">
          <span className="network-dot" style={!isCorrectChain ? { background: '#f59e0b' } : undefined} />
          <span>{isCorrectChain ? 'Hardhat Localhost' : 'Потрібна Hardhat'}</span>
        </div>
        {!account && <button className="wallet-button demo-button" type="button" onClick={onDemo} disabled={loading}>Локальне демо</button>}
        <button className="wallet-button" type="button" disabled={loading} onClick={account ? onDisconnect : onConnect} title={account ? 'Від’єднати гаманець' : 'Під’єднати MetaMask'}>
          <Wallet size={16} aria-hidden="true" />
          {account ? (
            <>
              <span>{demoMode ? 'Демо · ' : ''}{Number(ethBalance || 0).toFixed(3)} ETH</span>
              <span aria-label={`Адреса гаманця ${account}`}>{account.slice(0, 6)}…{account.slice(-4)}</span>
            </>
          ) : 'Під’єднати гаманець'}
        </button>
      </div>
    </header>
  );
}
