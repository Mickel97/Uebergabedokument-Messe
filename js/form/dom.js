// Bausteine des Formulars: Elemente erzeugen, Felder mit Beschriftung, Eingaben binden.
// Eingaben werden nie neu gezeichnet, solange jemand tippt (sonst springt der Cursor).
import { APP_TEXTE, FELDER } from '../schema.js';
import { setzeFeld } from '../protokoll.js';

export function el(tag, eigenschaften = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(eigenschaften)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'dataset') Object.assign(e.dataset, v);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'hidden') e[k] = v;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  e.append(...kinder.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}

// Symbole für Knöpfe und Leisten: Linien in 2 px, Farbe der Schrift. Rein dekorativ, der Knopf trägt das aria-label.
const SYMBOLE = {
  zurueck: { box: 22, pfad: 'M14 4l-7 7 7 7' },
  menue: { box: 22, pfad: 'M3 6h16M3 11h16M3 16h16' },
  liste: { box: 20, pfad: 'M7 5h10M7 10h10M7 15h10M3 5h1M3 10h1M3 15h1' },
  haken: { box: 16, pfad: 'M2 8.5l4 4 8-9' },
  plus: { box: 18, pfad: 'M9 2v14M2 9h14' },
  mehr: { box: 20, pfad: 'M4 10h.01M10 10h.01M16 10h.01', strich: 3.6, kappe: 'round' }, // drei Punkte
  schliessen: { box: 18, pfad: 'M3 3l12 12M15 3L3 15' },
  stift: { box: 18, pfad: 'M3 15l1-4 8-8 3 3-8 8z' },
  kamera: { box: 20, pfad: 'M2 6h4l1.5-2h5L14 6h4v10H2z M7 11a3 3 0 1 0 6 0a3 3 0 1 0-6 0' },
  galerie: { box: 20, pfad: 'M2 4h16v12H2z M2 14l5-5 4 4 3-3 4 4 M13.5 7.5h.01', kappe: 'round' }, // Bild mit Hügeln und Sonne
};
const SVG = 'http://www.w3.org/2000/svg';

export function symbol(name) {
  const { box, pfad, strich = 2, kappe } = SYMBOLE[name];
  const svg = document.createElementNS(SVG, 'svg');
  for (const [k, v] of Object.entries({ 'aria-hidden': 'true', focusable: 'false', width: box, height: box, viewBox: `0 0 ${box} ${box}`, fill: 'none', stroke: 'currentColor', 'stroke-width': strich, ...(kappe ? { 'stroke-linecap': kappe } : {}), class: `symbol-${name}` })) svg.setAttribute(k, String(v));
  const linie = document.createElementNS(SVG, 'path');
  linie.setAttribute('d', pfad);
  svg.append(linie);
  return svg;
}

// Tastatur und Korrekturen je Feld. Kein Autofill von Kontaktdaten: der Besitzer des Geräts ist nicht der Kunde.
const STANDARD = { autocomplete: 'off' };
const ATTRIBUTE = {
  messe: { autocapitalize: 'sentences' },
  gelaende: { autocapitalize: 'words' },
  halle: { autocapitalize: 'characters', autocorrect: 'off', spellcheck: 'false' },
  standnr: { autocapitalize: 'characters', autocorrect: 'off', spellcheck: 'false' },
  standname: { autocapitalize: 'words' },
  groesse: { inputmode: 'decimal', autocorrect: 'off', spellcheck: 'false' },
  projekt: { autocapitalize: 'characters', autocorrect: 'off', spellcheck: 'false' },
  k_firma: { autocapitalize: 'words' },
  k_name: { autocapitalize: 'words', spellcheck: 'false' },
  k_funktion: { autocapitalize: 'sentences' },
  k_tel: { inputmode: 'tel' },
  k_mail: { inputmode: 'email', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' },
  e_pl: { autocapitalize: 'words', spellcheck: 'false' },
  e_tel: { inputmode: 'tel' },
  e_notfall: { inputmode: 'tel' },
  e_bau: { autocapitalize: 'words', spellcheck: 'false' },
  e_nachbest: { autocapitalize: 'words', spellcheck: 'false' },
  sig_e_name: { autocapitalize: 'words', spellcheck: 'false' },
  sig_k_name: { autocapitalize: 'words', spellcheck: 'false' },
  sig_e_ort: { autocapitalize: 'words' },
  sig_k_ort: { autocapitalize: 'words' },
};

export function tastaturAttribute(schluessel, tag) {
  return { ...STANDARD, ...(tag === 'textarea' ? { enterkeyhint: 'enter' } : { enterkeyhint: 'next' }), ...(ATTRIBUTE[schluessel] ?? {}) };
}

// Wert aus der Eingabe übernehmen. Auch während einer Komposition (Gboard, Wortvorschläge) wird der Stand vorgemerkt:
// Speichern zeichnet nichts neu und stört die Eingabe nicht, ein Verlassen mitten im Wort verliert so nichts.
export function bindeEingabe(ctx, eingabe, schreibe, lies = () => eingabe.value) {
  // Ein Feld, das nicht mehr im Dokument steht (neu gezeichnet, zum Beispiel nach abgebrochener Rückfrage zu den
  // Unterschriften), schreibt nichts mehr in das Protokoll.
  const uebernehmen = () => {
    // Während des Neuzeichnens löst der Browser auf dem entfernten Feld noch «change» aus: das darf nichts schreiben
    if (!eingabe.isConnected || ctx.neuzeichnen) return false;
    schreibe(lies());
    return true;
  };
  for (const ereignis of ['input', 'compositionend', 'change']) {
    eingabe.addEventListener(ereignis, () => {
      if (uebernehmen()) ctx.aenderung();
    });
  }
}

// Wert der Auswahl «Andere», die ein Textfeld zum Eintragen von Hand öffnet. Wird nie gespeichert.
export const ANDERE = '__andere__';

// Auswahlfeld, das sich auch von Hand ausfüllen lässt: die Werte der Liste, dazu «Andere, von Hand eintragen» mit einem
// Textfeld. Gespeichert wird immer der Text selbst (ein Wert der Liste oder das, was von Hand steht). Ein gespeicherter Wert,
// der nicht in der Liste steht, erscheint beim Öffnen als «Andere» mit seinem Text.
// optionen: [[wert, anzeige], ...]. Gibt {wurzel, auswahl, text} zurück: auswahl behält Kennung und Attribute des Auswahlfeldes.
export function auswahlMitHandeingabe(ctx, { id, optionen, aktuell, beschriftung, schreibe, auswahlAttribute = {}, textAttribute = {} }) {
  const bekannt = new Set(optionen.map(([wert]) => wert));
  const vonHand = typeof aktuell === 'string' && aktuell !== '' && !bekannt.has(aktuell);
  const auswahl = el('select', { id, ...auswahlAttribute }, ...optionen.map(([wert, anzeige]) => el('option', { value: wert, text: anzeige })), el('option', { value: ANDERE, text: APP_TEXTE.optionAndere }));
  const text = el('input', {
    type: 'text',
    id: `${id}-text`,
    class: 'handeingabe',
    autocomplete: 'off',
    enterkeyhint: 'done',
    'aria-label': APP_TEXTE.handEingabeFuer.replace('{feld}', beschriftung),
    ...textAttribute,
  });
  auswahl.value = vonHand ? ANDERE : (aktuell ?? '');
  text.value = vonHand ? aktuell : '';
  text.hidden = auswahl.value !== ANDERE;
  auswahl.addEventListener('change', () => {
    text.hidden = auswahl.value !== ANDERE;
    if (!text.hidden && ctx.neuzeichnen !== true) text.focus();
  });
  const lies = () => (auswahl.value === ANDERE ? text.value : auswahl.value);
  bindeEingabe(ctx, auswahl, schreibe, lies);
  bindeEingabe(ctx, text, schreibe, lies);
  return { wurzel: el('div', { class: 'handwahl' }, auswahl, text), auswahl, text };
}

export function autoWachsen(textarea) {
  textarea.style.height = 'auto';
  textarea.style.height = `${textarea.scrollHeight + 2}px`;
}

// Eingabefeld eines Schema-Feldes mit Beschriftung. spanne: Spalten im 12er-Raster.
export function feldBlock(ctx, schluessel, spanne = 12) {
  const def = FELDER[schluessel];
  const id = `f-${schluessel}`;
  let steuerelement;
  if (def.typ === 'select') {
    // Auswahl, die sich auch von Hand ausfüllen lässt
    const { wurzel, auswahl } = auswahlMitHandeingabe(ctx, {
      id,
      optionen: [['', ''], ...(def.optionen ?? []).map((o) => [o, o])],
      aktuell: ctx.protokoll.fields[schluessel] ?? '',
      beschriftung: def.label,
      schreibe: (wert) => setzeFeld(ctx.protokoll, schluessel, wert),
      auswahlAttribute: tastaturAttribute(schluessel, 'select'),
      textAttribute: { ...tastaturAttribute(schluessel, 'input'), enterkeyhint: 'done' },
    });
    auswahl.dataset.k = schluessel;
    return el('div', { class: `f c${spanne}${def.intern ? ' intern' : ''}` }, el('label', { for: id, text: def.label }), wurzel);
  } else if (def.typ === 'textarea') {
    steuerelement = el('textarea', { id, ...tastaturAttribute(schluessel, 'textarea') });
  } else {
    steuerelement = el('input', { id, type: def.typ, ...(def.typ === 'date' || def.typ === 'time' ? { autocomplete: 'off' } : tastaturAttribute(schluessel, 'input')) });
    if (def.vorschlaege) {
      steuerelement.setAttribute('list', `${id}-liste`);
    }
  }
  steuerelement.dataset.k = schluessel;
  steuerelement.value = ctx.protokoll.fields[schluessel] ?? '';
  bindeEingabe(ctx, steuerelement, (wert) => setzeFeld(ctx.protokoll, schluessel, wert));

  const beschriftung = el('label', { for: id, text: def.label });
  const zeilen = [beschriftung];
  if (def.typ === 'date' || def.typ === 'time') {
    // iOS bietet in Datums- und Zeitfeldern oft keine Löschfunktion
    const loeschen = el('button', { type: 'button', class: 'ghost leeren', 'aria-label': `${def.label} löschen`, text: '×', hidden: !steuerelement.value });
    const zeige = () => {
      loeschen.hidden = !steuerelement.value;
    };
    steuerelement.addEventListener('input', zeige);
    steuerelement.addEventListener('change', zeige);
    loeschen.addEventListener('click', () => {
      steuerelement.value = '';
      setzeFeld(ctx.protokoll, schluessel, '');
      ctx.aenderung();
      zeige();
      steuerelement.focus();
    });
    zeilen.push(el('div', { class: 'mitleeren' }, steuerelement, loeschen));
  } else {
    zeilen.push(steuerelement);
    if (def.vorschlaege) zeilen.push(el('datalist', { id: `${id}-liste` }, ...def.vorschlaege.map((v) => el('option', { value: v }))));
  }
  return el('div', { class: `f c${spanne}${def.intern ? ' intern' : ''}` }, ...zeilen);
}
