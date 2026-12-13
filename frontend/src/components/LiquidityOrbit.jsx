import { useId } from 'react';
// eslint-disable-next-line no-unused-vars
import { motion, useReducedMotion } from 'framer-motion';

export default function LiquidityOrbit({ direction, loading, ready, txStatus }) {
  const id = useId().replace(/:/g, '');
  const reducedMotion = useReducedMotion();
  return <div className={`liquidity-orbit ${loading ? 'is-working' : ''} ${txStatus === 'success' ? 'is-confirmed' : ''}`} aria-hidden="true">
    <svg viewBox="0 0 320 220" fill="none">
      <defs><clipPath id={id}><circle cx="160" cy="110" r="45" /></clipPath></defs>
      <ellipse className="liquidity-track" cx="160" cy="110" rx="131" ry="72" transform="rotate(-18 160 110)" />
      <ellipse className="liquidity-track inner" cx="160" cy="110" rx="106" ry="87" transform="rotate(24 160 110)" />
      <circle className="liquidity-core" cx="160" cy="110" r="45" />
      <g clipPath={`url(#${id})`}>
        <motion.path className="liquidity-wave" d="M60 110Q85 93 110 110T160 110T210 110T260 110V180H60Z"
          animate={reducedMotion ? { x: 0, y: 0 } : { x: [0, 50, 0], y: ready ? [0, -4, 0] : 16 }} transition={{ duration: loading ? 1.4 : 5, repeat: Infinity, ease: 'easeInOut' }} />
      </g>
      <text className="liquidity-core-label" x="160" y="114" textAnchor="middle">AMM</text>
      <g className="liquidity-satellite satellite-a"><circle cx="53" cy="76" r="25" /><text x="53" y="82" textAnchor="middle">A</text></g>
      <g className="liquidity-satellite satellite-b"><circle cx="268" cy="139" r="25" /><text x="268" y="145" textAnchor="middle">B</text></g>
      <motion.circle className="liquidity-particle" r="5" animate={reducedMotion ? { opacity: 0 } : { cx: direction ? [53, 160, 268] : [268, 160, 53], cy: direction ? [76, 110, 139] : [139, 110, 76], opacity: [0, 1, 0] }}
        transition={{ duration: loading ? 1.1 : 3.8, repeat: Infinity, repeatDelay: loading ? .1 : 1.4, ease: 'easeInOut' }} />
      <circle className="liquidity-core-ring" cx="160" cy="110" r="52" />
    </svg>
    <span className="orbit-caption">{loading ? 'Транзакція в роботі' : ready ? 'Ліквідність у русі' : 'Очікування мережі'}</span>
  </div>;
}
