// Abschnitte 01 Standdaten und 02 Kontakte (Felderraster wie im Altformular).
import { TEXTE } from '../schema.js';
import { el, feldBlock } from './dom.js';
import { baueListe } from './listen.js';

const STANDDATEN = [['messe', 6], ['gelaende', 6], ['halle', 3], ['standnr', 3], ['standname', 6], ['groesse', 4], ['standtyp', 4], ['projekt', 4], ['datum', 3], ['zeit', 3], ['messestart', 3], ['abbau', 3]];
const KUNDE = [['k_firma', 6], ['k_name', 6], ['k_funktion', 4], ['k_tel', 4], ['k_mail', 4]];
const EVENOMENT = [['e_pl', 4], ['e_tel', 4], ['e_notfall', 4], ['e_bau', 6], ['e_nachbest', 6]];

export function baueStanddaten(ctx) {
  return el('div', { class: 'grid' }, ...STANDDATEN.map(([k, s]) => feldBlock(ctx, k, s)));
}

export function baueKontakte(ctx) {
  const raster = el(
    'div',
    { class: 'grid' },
    el('div', { class: 'f c12' }, el('h3', { text: TEXTE.kopfKunde })),
    ...KUNDE.map(([k, s]) => feldBlock(ctx, k, s)),
    el('div', { class: 'f c12' }, el('h3', { style: 'margin-top:8px', text: TEXTE.kopfEvenoment })),
    ...EVENOMENT.map(([k, s]) => feldBlock(ctx, k, s)),
  );
  return [raster, el('h3', { style: 'margin:14px 0 6px', text: TEXTE.anwesende }), ...baueListe(ctx, { liste: 'anw', felder: ['name', 'firma', 'funktion'], kopf: TEXTE.anwesendeSpalten, breiten: ['35%', '30%', null], knopf: TEXTE.knopfPerson })];
}
