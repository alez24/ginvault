import { describe, expect, it } from 'vitest';

import { sentiero } from './illustrazioni/Tappe';
import { classeStagione } from './Stagione';

describe('il colore della stagione', () => {
  it('una classe per stagione, e una neutra per i dati di prima del campo', () => {
    expect(classeStagione('ESTATE')).toBe('stagione--estate');
    expect(classeStagione('INVERNO')).toBe('stagione--inverno');
    expect(classeStagione(null)).toBe('stagione--nessuna');
    expect(classeStagione(undefined)).toBe('stagione--nessuna');
  });
});

describe('il sentiero della tracciabilità', () => {
  it('passa per il centro di ogni tappa, da un bordo all’altro', () => {
    for (const tappe of [2, 3, 4]) {
      const tratto = sentiero(tappe);
      for (let i = 0; i < tappe; i++) {
        expect(tratto).toContain(`${(1000 / tappe) * (i + 0.5)} 40`);
      }
      expect(tratto.match(/C/g)).toHaveLength(tappe - 1);
      expect(tratto.startsWith('M0 40')).toBe(true);
      expect(tratto.endsWith('L1000 40')).toBe(true);
    }
  });
});
