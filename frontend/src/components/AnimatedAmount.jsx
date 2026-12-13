// eslint-disable-next-line no-unused-vars
import { AnimatePresence, motion } from 'framer-motion';

export default function AnimatedAmount({ children, className = '' }) {
  return <span className={`animated-amount ${className}`}>
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={String(children)} initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -7 }} transition={{ duration: .2 }}>
        {children}
      </motion.span>
    </AnimatePresence>
  </span>;
}
