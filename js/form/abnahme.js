// Abschnitte 07 Nachbestellungen und 08 Abnahmeentscheid mit Rechtsblock.
import { ENTSCHEIDE, RECHTSTEXT, TEXTE } from '../schema.js';
import { setzeFeld } from '../protokoll.js';
import { bindeEingabe, el, feldBlock } from './dom.js';
import { baueListe } from './listen.js';

export function baueNachbestellungen(ctx) {
  return [
    el('p', { class: 'hint', text: TEXTE.hinweisNachbestellungen }),
    ...baueListe(ctx, { liste: 'nachbest', felder: ['was', 'menge', 'bis', 'durch'], kopf: TEXTE.nachbestSpalten, breiten: ['38%', '12%', '20%', null], knopf: TEXTE.knopfNachbestellung }),
  ];
}

export function baueAbnahme(ctx) {
  const wahl = el('div', { class: 'choice', id: 'entscheid' });
  const malen = () => wahl.querySelectorAll('label').forEach((l) => l.classList.toggle('sel', l.querySelector('input[type=radio]').checked));
  for (const e of ENTSCHEIDE) {
    const radio = el('input', { type: 'radio', name: 'entscheid', value: e.wert, checked: ctx.protokoll.fields.entscheid === e.wert });
    radio.addEventListener('change', () => {
      setzeFeld(ctx.protokoll, 'entscheid', e.wert);
      malen();
      ctx.aenderung();
    });
    const text = [el('b', { text: e.titel }), e.text];
    if (e.terminLabel) {
      const termin = el('input', { type: 'text', 'data-k': 'neuer_termin', placeholder: TEXTE.platzhalterTermin, 'aria-label': e.terminLabel, autocomplete: 'off', enterkeyhint: 'done' });
      termin.value = ctx.protokoll.fields.neuer_termin ?? '';
      bindeEingabe(ctx, termin, (wert) => setzeFeld(ctx.protokoll, 'neuer_termin', wert));
      text.push(el('span', { class: 'termin-etikett', text: e.terminLabel }), termin);
    }
    wahl.append(el('label', {}, radio, el('span', { class: 'wahl-text' }, ...text)));
  }
  malen();
  const rechtsblock = el(
    'div',
    { class: 'legal' },
    ...RECHTSTEXT.map((a) => el('p', {}, a.titel ? el('b', { text: a.titel }) : null, a.titel ? ` ${a.text}` : a.text)),
  );
  return [wahl, el('div', { class: 'karte', style: 'margin-top:12px' }, feldBlock(ctx, 'vereinbarungen', 12)), rechtsblock];
}
