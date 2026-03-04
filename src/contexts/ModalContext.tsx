import React, { createContext, useContext, useState, ReactNode, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, HelpCircle, X } from 'lucide-react';

type ModalType = 'alert' | 'confirm' | 'prompt' | null;

interface PromptOptions {
  title: string;
  message: string;
  placeholder?: string;
  defaultValue?: string;
  confirmText?: string;
  cancelText?: string;
}

interface ModalState {
  type: ModalType;
  title?: string;
  message: string;
  options?: PromptOptions;
  resolve?: (value: any) => void;
}

interface ModalContextType {
  openAlert: (message: string, title?: string) => Promise<void>;
  openConfirm: (message: string, title?: string) => Promise<boolean>;
  openPrompt: (options: PromptOptions) => Promise<string | null>;
}

const ModalContext = createContext<ModalContextType | undefined>(undefined);

export const useModal = () => {
  const context = useContext(ModalContext);
  if (!context) {
    throw new Error('useModal must be used within a ModalProvider');
  }
  return context;
};

export const ModalProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [modalState, setModalState] = useState<ModalState | null>(null);
  const [inputValue, setInputValue] = useState('');

  const openAlert = useCallback((message: string, title?: string) => {
    return new Promise<void>((resolve) => {
      setModalState({ type: 'alert', message, title, resolve });
    });
  }, []);

  const openConfirm = useCallback((message: string, title?: string) => {
    return new Promise<boolean>((resolve) => {
      setModalState({ type: 'confirm', message, title, resolve });
    });
  }, []);

  const openPrompt = useCallback((options: PromptOptions) => {
    return new Promise<string | null>((resolve) => {
      setInputValue(options.defaultValue || '');
      setModalState({ type: 'prompt', message: options.message, title: options.title, options, resolve });
    });
  }, []);

  const closeModal = useCallback(() => {
    if (modalState?.resolve) {
      if (modalState.type === 'confirm') {
        modalState.resolve(false);
      } else if (modalState.type === 'prompt') {
        modalState.resolve(null);
      } else {
        modalState.resolve(undefined);
      }
    }
    setModalState(null);
  }, [modalState]);

  const handleConfirm = useCallback(() => {
    if (modalState?.resolve) {
      if (modalState.type === 'confirm') {
        modalState.resolve(true);
      } else if (modalState.type === 'prompt') {
        modalState.resolve(inputValue);
      } else {
        modalState.resolve(undefined);
      }
    }
    setModalState(null);
  }, [modalState, inputValue]);

  // Handle ESC key
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && modalState) {
        closeModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalState, closeModal]);

  return (
    <ModalContext.Provider value={{ openAlert, openConfirm, openPrompt }}>
      {children}
      <AnimatePresence>
        {modalState && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm"
              onClick={closeModal}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ type: 'spring', duration: 0.3, bounce: 0.2 }}
              className="relative w-full max-w-md bg-gray-800 rounded-xl shadow-xl border border-gray-700 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-6">
                <div className="flex items-start gap-4">
                  <div className="flex-shrink-0 mt-1">
                    {modalState.type === 'alert' && <AlertCircle className="w-6 h-6 text-blue-500" />}
                    {modalState.type === 'confirm' && <HelpCircle className="w-6 h-6 text-yellow-500" />}
                    {modalState.type === 'prompt' && <CheckCircle2 className="w-6 h-6 text-emerald-500" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-semibold text-white">
                      {modalState.title || (
                        modalState.type === 'alert' ? 'Alerta' :
                        modalState.type === 'confirm' ? 'Confirmación' :
                        'Entrada requerida'
                      )}
                    </h3>
                    <p className="mt-2 text-sm text-gray-300 whitespace-pre-wrap">
                      {modalState.message}
                    </p>

                    {modalState.type === 'prompt' && (
                      <div className="mt-4">
                        <input
                          type="text"
                          autoFocus
                          value={inputValue}
                          onChange={(e) => setInputValue(e.target.value)}
                          placeholder={modalState.options?.placeholder}
                          className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              handleConfirm();
                            }
                          }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 bg-gray-800/50 border-t border-gray-700 flex justify-end gap-3">
                {modalState.type !== 'alert' && (
                  <button
                    onClick={closeModal}
                    className="px-4 py-2 text-sm font-medium text-gray-300 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 focus:ring-offset-gray-800"
                  >
                    {modalState.options?.cancelText || 'Cancelar'}
                  </button>
                )}
                <button
                  onClick={handleConfirm}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-gray-800"
                >
                  {modalState.options?.confirmText || 'Aceptar'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ModalContext.Provider>
  );
};
