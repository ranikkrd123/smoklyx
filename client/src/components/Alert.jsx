import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import Modal from './Modal.jsx';

const AlertContext = createContext(() => {});

/** One shared message box, used wherever the app needs to tell the person something. */
export function AlertProvider({ children }) {
    const [text, setText] = useState(null);
    const show = useCallback((message) => setText(String(message ?? '')), []);
    const close = useCallback(() => setText(null), []);
    const value = useMemo(() => show, [show]);
    return (
        <AlertContext.Provider value={value}>
            {children}
            <Modal open={text !== null} onClose={close} overlayClass="z-[90] p-4 bg-black/50" id="alert-modal" labelledBy="alert-modal-text">
                <div className="modal-glass max-w-md w-full p-6 text-center">
                    <p id="alert-modal-text" className="text-lg font-semibold text-on-glass">{text}</p>
                    <button type="button" id="alert-modal-close" className="btn-gradient mt-6" onClick={close} autoFocus>OK</button>
                </div>
            </Modal>
        </AlertContext.Provider>
    );
}

export const useAlert = () => useContext(AlertContext);
