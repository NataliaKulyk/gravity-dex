import { useId } from 'react';

const formatBalance = (balance) => {
  const amount = Number(balance || 0);
  return Number.isFinite(amount)
    ? amount.toLocaleString('uk-UA', { maximumFractionDigits: 5 })
    : '0';
};

export default function TradeInput({ label, value, onChange, token, balance, onMax }) {
  const isOutput = !onChange;
  const inputId = useId();

  return (
    <section className="input-container" aria-label={`${label}: ${token}`}>
      <div className="flex justify-between items-center mb-3">
        <label className="trade-input-label text-sm font-medium" htmlFor={inputId}>
          {label}
        </label>
        <div className="flex items-center gap-1 text-xs">
          <span className="text-gray-500">Баланс:</span>
          <span className="font-semibold text-gray-300">{formatBalance(balance)}</span>
          {onMax && Number(balance) > 0 && (
            <button className="max-button" type="button" onClick={onMax} aria-label={`Використати весь баланс ${token}`}>
              MAX
            </button>
          )}
        </div>
      </div>

      <div className="flex justify-between items-center gap-3">
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          value={value}
          onChange={onChange ? (event) => onChange(event.target.value) : undefined}
          readOnly={isOutput}
          aria-label={`${label} ${token}`}
          className="bg-transparent border-none text-3xl font-semibold outline-none w-full text-white placeholder-gray-700"
        />

        <span className="trade-token-button shrink-0" aria-label={`Токен ${token}`}>
          <span className="token-dot" aria-hidden="true">{token?.slice(-1)}</span>
          {token || 'Токен'}
        </span>
      </div>

      <div className="mt-2 text-xs font-medium text-gray-500">
        {isOutput ? 'Котирування з локального пулу' : 'Тестовий актив · 18 десяткових знаків'}
      </div>
    </section>
  );
}
