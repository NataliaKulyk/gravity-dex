import { useState } from 'react';
// eslint-disable-next-line no-unused-vars
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, X } from 'lucide-react';

function getTip({ account, isCorrectChain, activeTab, liquidityTab, swapIn, swapOut, needApprovalSwap, needApprovalLiqA, needApprovalLiqB, loading, ready, dataError, txStatus, demoMode }) {
  if (dataError) return { title: 'Потрібне підключення до пулу', text: dataError };
  if (!ready) return { title: 'Підключаюся до локального пулу', text: 'Отримую резерви та перевіряю контракти. Дочекайся оновлення даних.' };
  if (txStatus === 'error') return { title: 'Можна повторити спробу', text: 'Переглянь повідомлення про помилку, перевір суму та баланс. Невдала транзакція не змінює резерви.' };
  if (loading && demoMode) return { title: 'Тестова операція в роботі', text: 'Локальний гаманець надсилає операцію. Після підтвердження оновляться баланс та історія.' };
  if (loading) return { title: 'Операція в роботі', text: 'Підтверди запит у гаманці й дочекайся запису транзакції в локальній мережі.' };
  if (!account) return { title: 'Почнімо з гаманця', text: 'Обери «Локальне демо», щоб почати без розширення, або під’єднай MetaMask до Hardhat Localhost.' };
  if (!isCorrectChain) return { title: 'Потрібна мережа Hardhat', text: 'Перемкни MetaMask на Hardhat Localhost. Кнопка перемикання з’явиться над панелями.' };
  if (activeTab === 'swap') {
    if (!swapIn || Number(swapIn) <= 0) return { title: 'Обмін за кілька кроків', text: 'Введи суму активу. Я покажу котирування, мінімум до отримання та комісію пулу.' };
    if (!swapOut || Number(swapOut) <= 0) return { title: 'Шукаю котирування', text: 'Перевір, чи в пулі є обидва активи. Для першого обміну спочатку додай ліквідність.' };
    if (needApprovalSwap) return { title: 'Ще один крок', text: 'Спершу дозволь контракту використати токен. Після підтвердження з’явиться кнопка обміну.' };
    return { title: 'Котирування готове', text: 'Переглянь мінімальну суму до отримання. Комісія 0,3% залишається в пулі.' };
  }
  if (liquidityTab === 'remove') return { title: 'Твоя частка пулу', text: 'Вкажи суму LP-токенів або обери відсоток. Перед транзакцією побачиш оцінку обох активів.' };
  if (needApprovalLiqA || needApprovalLiqB) return { title: 'Дозвіл для токенів', text: 'Дозволь обміннику використати обидва активи. Це окремий запит у гаманці для кожного токена.' };
  return { title: 'Додай ліквідність', text: 'Внеси TKNA і TKNB у пропорції пулу. Натомість отримаєш LP-токени, що позначають твою частку.' };
}

function GravikAvatar() {
  return (
    <svg className="gravik-avatar" viewBox="0 0 64 64" role="img" aria-label="Граві">
      <ellipse className="gravik-orbit" cx="32" cy="32" rx="28" ry="11" transform="rotate(-30 32 32)" />
      <circle className="gravik-body" cx="32" cy="32" r="20" />
      <circle className="gravik-eye" cx="25" cy="29" r="2.2" />
      <circle className="gravik-eye" cx="38" cy="29" r="2.2" />
      <path className="gravik-smile" d="M25 37c2 3 4.2 4.5 7 4.5s5-1.5 7-4.5" />
      <circle className="gravik-satellite" cx="51" cy="15" r="4" />
      <path className="gravik-shine" d="m13 17 1.5 3.5L18 22l-3.5 1.5L13 27l-1.5-3.5L8 22l3.5-1.5L13 17Z" />
    </svg>
  );
}

export default function MascotAssistant(props) {
  const [isOpen, setIsOpen] = useState(false);
  const tip = getTip(props);

  return (
    <aside className={`mascot-assistant${isOpen ? ' is-open' : ''} ${props.loading ? 'is-thinking' : ''} ${props.txStatus === 'success' ? 'is-happy' : ''}`}>
      <AnimatePresence>
      {isOpen && (
        <motion.section initial={{ opacity: 0, y: 14, scale: .95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: .95 }} transition={{ type: 'spring', stiffness: 310, damping: 25 }} className="mascot-card" aria-live="polite">
          <div className="mascot-card-header">
            <span className="mascot-mini-icon"><Sparkles size={15} aria-hidden="true" /></span>
            <div>
              <strong>Граві · твій DEX-помічник</strong>
              <span>Підказка за поточним кроком</span>
            </div>
            <button className="mascot-close" type="button" onClick={() => setIsOpen(false)} aria-label="Закрити підказку">
              <X size={16} />
            </button>
          </div>
          <AnimatePresence mode="wait" initial={false}><motion.div key={tip.title} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: .12 }}>
            <h2>{tip.title}</h2><p>{tip.text}</p>
          </motion.div></AnimatePresence>
        </motion.section>
      )}
      </AnimatePresence>
      <motion.button whileTap={{ scale: .94 }}
        className="mascot-toggle"
        type="button"
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Сховати підказки Граві' : 'Відкрити підказки Граві'}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span className="mascot-avatar-wrap"><GravikAvatar /></span>
        <span className="mascot-toggle-copy">
          <strong>Граві</strong>
          <small>{isOpen ? 'Я поруч' : 'Запитай мене'}</small>
        </span>
        <span className="mascot-sparkle"><Sparkles size={15} aria-hidden="true" /></span>
      </motion.button>
    </aside>
  );
}
