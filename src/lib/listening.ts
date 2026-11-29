/**
 * Estado global da escuta de mãos livres. Fica fora do React para que o
 * WakeWord possa limpar o aviso quando a escuta pausa sem disparar renders
 * em cascata.
 */
export type ListeningState = {
  armed: boolean;
  /** ainda não ouviu o nome, mas já está ouvindo a frase (feedback imediato) */
  hint: boolean;
  text: string;
};

let current: ListeningState = { armed: false, hint: false, text: "" };
const subs = new Set<() => void>();

export function setListening(armed: boolean, text = "", hint = false) {
  if (current.armed === armed && current.text === text && current.hint === hint) return;
  current = { armed, hint, text };
  subs.forEach((fn) => fn());
}

export function getListening(): ListeningState {
  return current;
}

export function subscribeListening(fn: () => void) {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
}
