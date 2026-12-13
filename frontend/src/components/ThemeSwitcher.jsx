import { useState, useRef, useEffect, useId } from 'react';
// eslint-disable-next-line no-unused-vars
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Palette } from 'lucide-react';

const themes = [
  { id: 'solar', name: 'Сонячна', colors: ['#f6e600', '#f4f4f1', '#181818'] },
  { id: 'midnight', name: 'Нічна', colors: ['#baff45', '#101412', '#f2f6ee'] },
  { id: 'aurora', name: 'Аврора', colors: ['#45dcff', '#eef4ff', '#282047'] },
];

export default function ThemeSwitcher({ theme, onChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const root = useRef(null), trigger = useRef(null);
  const menuId = useId();
  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = event => { if (!root.current?.contains(event.target)) setIsOpen(false); };
    const closeEscape = event => { if (event.key === 'Escape') { setIsOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeEscape);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeEscape); };
  }, [isOpen]);

  return (
    <div ref={root} className="theme-switcher">
      <button
        type="button"
        ref={trigger} aria-controls={menuId} className="theme-button"
        aria-label="Обрати тему оформлення"
        aria-expanded={isOpen}
        aria-haspopup="true"
        onClick={() => setIsOpen((open) => !open)}
      >
        <Palette size={17} aria-hidden="true" />
        <span className="theme-button-label">Тема</span>
      </button>

      <AnimatePresence>
      {isOpen && (
        <motion.div id={menuId} initial={{ opacity: 0, y: -7, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -7, scale: .96 }} transition={{ duration: .16 }} className="theme-menu" role="group" aria-label="Теми оформлення">
          <p className="theme-menu-title">Оберіть настрій</p>
          {themes.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`theme-option${theme === option.id ? ' is-selected' : ''}`}
              aria-pressed={theme === option.id}
              onClick={() => {
                onChange(option.id);
                setIsOpen(false); trigger.current?.focus();
              }}
            >
              <span className="theme-swatches" aria-hidden="true">
                {option.colors.map((color) => <i key={color} style={{ backgroundColor: color }} />)}
              </span>
              <span>{option.name}</span>
              {theme === option.id && <Check size={16} aria-hidden="true" />}
            </button>
          ))}
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
