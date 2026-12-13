import { CheckCircle2, X, XCircle, LoaderCircle } from 'lucide-react';
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from 'framer-motion';

const statusConfig = {
  pending: { icon: LoaderCircle, title: 'Транзакція в роботі', color: 'text-amber-500' },
  success: { icon: CheckCircle2, title: 'Транзакцію підтверджено', color: 'text-green-400' },
  error: { icon: XCircle, title: 'Не вдалося виконати', color: 'text-red-400' },
};

export default function TransactionToast({ status, txHash, onDismiss, desc, demoMode }) {
  const config = statusConfig[status];
  const Icon = config?.icon;
  return <AnimatePresence>
    {config && <motion.section key="transaction" role={status === 'error' ? 'alert' : 'status'} aria-live="polite"
      initial={{ opacity: 0, y: 18, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: .96 }}
      transition={{ type: 'spring', stiffness: 330, damping: 28 }}
      className={`transaction-toast toast-${status} fixed bottom-6 right-6 z-[60] max-w-[360px] rounded-2xl border border-white/10 bg-[#171817] p-4 shadow-2xl`}>
      <div className="flex items-start gap-3">
        <motion.span key={status} initial={{ scale: .65 }} animate={{ scale: 1 }} className="toast-icon">
          <Icon className={`${config.color} ${status === 'pending' ? 'animate-spin' : ''}`} size={22} aria-hidden="true" />
          {status === 'success' && <span className="confirmation-ring" />}
        </motion.span>
        <div className="min-w-0 flex-1">
          <h4 className="mb-1 text-sm font-bold">{config.title}</h4>
          <p className="text-xs leading-relaxed">{desc}</p>
          {status === 'pending' && <p className="toast-stage">{txHash ? 'Очікуємо квитанцію локальної мережі.' : demoMode ? 'Тестовий гаманець перевіряє й надсилає операцію.' : 'Перевірте запит у MetaMask.'}</p>}
          {txHash && <code className="mt-2 block break-all text-[10px]">{txHash}</code>}
        </div>
        <button type="button" onClick={onDismiss} aria-label="Закрити повідомлення" className="toast-dismiss"><X size={17} /></button>
      </div>
      {status === 'pending' && <div className="transaction-progress" aria-hidden="true"><i /></div>}
    </motion.section>}
  </AnimatePresence>;
}
