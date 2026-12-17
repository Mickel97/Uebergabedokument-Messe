// Bausteine des Formulars: Elemente erzeugen, Felder mit Beschriftung, Eingaben binden.
// Eingaben werden nie neu gezeichnet, solange jemand tippt (sonst springt der Cursor).
import { FELDER } from '../schema.js';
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
export function bindeEingabe(ctx, eingabe, schreibe) {
  // Ein Feld, das nicht mehr im Dokument steht (neu gezeichnet, zum Beispiel nach abgebrochener Rückfrage zu den
  // Unterschriften), schreibt nichts mehr in das Protokoll.
  const uebernehmen = () => {
    // Während des Neuzeichnens löst der Browser auf dem entfernten Feld noch «change» aus: das darf nichts schreiben
    if (!eingabe.isConnected || ctx.neuzeichnen) return false;
    schreibe(eingabe.value);
    return true;
  };
  for (const ereignis of ['input', 'compositionend', 'change']) {
    eingabe.addEventListener(ereignis, () => {
      if (uebernehmen()) ctx.aenderung();
    });
  }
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
    steuerelement = el('select', { id, ...tastaturAttribute(schluessel, 'select') });
    steuerelement.append(el('option', { value: '' }), ...(def.optionen ?? []).map((o) => el('option', { value: o, text: o })));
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
