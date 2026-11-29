/**
 * Estado global da escuta de mãos livres. Fica fora do React para que o
 * WakeWord possa limpar o aviso quando a escuta pausa sem disparar renders
 * em cascata.
 */
export type ListeningState = {
  armed: boolean;
  text: string;
};

let current: ListeningState = { armed: false, text: "" };
const subs = new Set<() => void>();

export function setListening(armed: boolean, text = "") {
  if (current.armed === armed && current.text === text) return;
  current = { armed, text };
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
