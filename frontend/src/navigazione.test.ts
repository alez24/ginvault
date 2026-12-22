import { describe, expect, it } from 'vitest';

import {
  accessibile,
  daCliente,
  etichettaDi,
  PAGINE,
  paginaDelRuolo,
  paginaDi,
  ruoliRichiesti,
  ruoloPerAprire,
  vociDelMenu,
} from './navigazione';
import type { Utente } from './sessione/tipi';

/** Un utente con questi ruoli, che agisce con il primo (come il gateway con un ruolo solo). */
function utente(...ruoli: string[]): Utente {
  return { sub: 'github:42', nome: 'Marco', email: null, ruoli, ruoloAttivo: ruoli[0] };
}

function cheAgisceCome(ruoloAttivo: string, ...ruoli: string[]): Utente {
  return { ...utente(...ruoli), ruoloAttivo };
}

const etichette = (u: Utente | null) => vociDelMenu(u).map((pagina) => etichettaDi(pagina, u));

describe('menu per ruolo', () => {
  it('chi non ha fatto l’accesso vede solo la distilleria', () => {
    expect(etichette(null)).toEqual(['La distilleria']);
  });

  it('il distillatore vede formulazioni, edizioni e produzione, il socio l’area soci', () => {
    expect(etichette(utente('DISTILLATORE'))).toEqual([
      'La distilleria',
      'Formulazioni',
      'Edizioni',
      'Produzione',
      'Il mio profilo',
    ]);
    expect(etichette(utente('SOCIO'))).toEqual(['La distilleria', 'Area soci', 'Il mio profilo']);
  });

  it('con più ruoli conta quello attivo: le voci non si sommano', () => {
    expect(etichette(cheAgisceCome('DISTILLATORE', 'SOCIO', 'DISTILLATORE'))).toEqual([
      'La distilleria',
      'Formulazioni',
      'Edizioni',
      'Produzione',
      'Il mio profilo',
    ]);
    expect(etichette(cheAgisceCome('SOCIO', 'SOCIO', 'DISTILLATORE'))).toEqual([
      'La distilleria',
      'Area soci',
      'Il mio profilo',
    ]);
  });

  it('la responsabile acquisti vede l’area acquisti', () => {
    expect(etichette(utente('RESP_ACQUISTI'))).toEqual(['La distilleria', 'Acquisti', 'Il mio profilo']);
  });

  it('un cliente ha le sue bottiglie: l’area soci, con un altro nome', () => {
    expect(etichette(utente('CLIENTE'))).toEqual(['La distilleria', 'Le tue bottiglie', 'Il mio profilo']);
    expect(accessibile(utente('CLIENTE'), PAGINE.soci)).toBe(true);
    expect(daCliente(utente('CLIENTE'))).toBe(true);
  });

  it('chi ha altri ruoli può agire da cliente', () => {
    const giulia = cheAgisceCome('CLIENTE', 'CLIENTE', 'SOCIO');
    expect(etichette(giulia)).toEqual(['La distilleria', 'Le tue bottiglie', 'Il mio profilo']);
    expect(daCliente(giulia)).toBe(true);
    expect(daCliente(cheAgisceCome('SOCIO', 'CLIENTE', 'SOCIO'))).toBe(false);
  });
});

describe('pagine protette', () => {
  it('pubblica per tutti, profilo per chiunque abbia fatto l’accesso, il resto per ruolo', () => {
    expect(accessibile(null, PAGINE.home)).toBe(true);
    expect(accessibile(null, PAGINE.profilo)).toBe(false);
    expect(accessibile(utente('CLIENTE'), PAGINE.profilo)).toBe(true);
    expect(accessibile(utente('SOCIO'), PAGINE.formulazioni)).toBe(false);
    expect(accessibile(utente('DISTILLATORE'), PAGINE.formulazioni)).toBe(true);
    expect(accessibile(utente('SOCIO'), PAGINE.edizioni)).toBe(false);
    expect(accessibile(utente('DISTILLATORE'), PAGINE.edizioni)).toBe(true);
    expect(accessibile(utente('DISTILLATORE'), PAGINE.acquisti)).toBe(false);
    expect(accessibile(utente('RESP_ACQUISTI'), PAGINE.acquisti)).toBe(true);
    expect(accessibile(utente('RESP_ACQUISTI'), PAGINE.piani)).toBe(false);
  });

  it('da socio le pagine del distillatore restano chiuse, anche se il ruolo lo ha', () => {
    const marco = cheAgisceCome('SOCIO', 'SOCIO', 'DISTILLATORE');
    expect(accessibile(marco, PAGINE.edizioni)).toBe(false);
    expect(ruoloPerAprire(marco, PAGINE.edizioni)).toBe('DISTILLATORE');
    expect(ruoloPerAprire(utente('SOCIO'), PAGINE.edizioni)).toBeUndefined();
  });

  it('dopo il cambio di ruolo si va alla sua pagina', () => {
    expect(paginaDelRuolo('DISTILLATORE')).toBe(PAGINE.formulazioni);
    expect(paginaDelRuolo('RESP_ACQUISTI')).toBe(PAGINE.acquisti);
    expect(paginaDelRuolo('SOCIO')).toBe(PAGINE.soci);
    expect(paginaDelRuolo('CLIENTE')).toBe(PAGINE.soci);
    expect(paginaDelRuolo('ADMIN')).toBe(PAGINE.home);
  });

  it('riconosce la pagina del menu da un percorso', () => {
    expect(paginaDi('/distilleria/edizioni/42')).toBe(PAGINE.edizioni);
    expect(paginaDi('/soci/edizioni/7')).toBe(PAGINE.soci);
    expect(paginaDi('/profilo')).toBe(PAGINE.profilo);
    expect(paginaDi('/')).toBe(PAGINE.home);
    expect(paginaDi('/sconosciuta')).toBe(PAGINE.home);
  });

  it('spiega quale ruolo serve', () => {
    expect(ruoliRichiesti(PAGINE.formulazioni)).toBe('Distillatore');
    expect(ruoliRichiesti(PAGINE.soci)).toBe('Socio del club o Cliente');
  });
});
