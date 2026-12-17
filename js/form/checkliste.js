// Abschnitt 03 Checkliste nach Gewerken: dreistufiger Status, Zähler, «Alle i.O.», eigene Positionen, Bemerkung.
import { APP_TEXTE, GEWERKE, STATUS, TEXTE } from '../schema.js';
import { entferneExtra, fuegeExtraHinzu, setzeAlle, setzeBemerkung, setzeExtra, setzeStatus, zaehler } from '../protokoll.js';
import { bindeEingabe, el } from './dom.js';

function legende() {
  return el('div', { class: 'legende' }, ...STATUS.map((s) => el('span', {}, el('span', { class: `chip ${s.wert}`, text: s.label }), s.beschreibung)));
}

// Dreistufige Auswahl: unsichtbare Optionsfelder, sichtbar sind die Beschriftungen
function auswahl(name, wert, beiWahl) {
  const box = el('div', { class: 'seg', role: 'radiogroup' });
  const malen = () => box.querySelectorAll('label').forEach((l) => {
    const eingabe = l.querySelector('input');
    l.className = eingabe.checked ? `on-${eingabe.value}` : '';
  });
  for (const s of STATUS) {
    const eingabe = el('input', { type: 'radio', name, value: s.wert, checked: wert === s.wert });
    eingabe.addEventListener('change', () => {
      beiWahl(s.wert);
      malen();
    });
    box.append(el('label', { class: wert === s.wert ? `on-${s.wert}` : '' }, eingabe, s.label));
  }
  return box;
}

function zaehlerAnzeigen(ctx, host, code) {
  const z = zaehler(ctx.protokoll, code);
  const anzeige = host.querySelector('.cnt');
  anzeige.textContent = z.text;
  anzeige.className = `cnt${z.hatMangel ? ' m' : ''}`;
}

function zeichneGewerk(ctx, host, g, fokusId) {
  const offen = ctx.gewerkOffen.has(g.code);
  host.classList.toggle('open', offen);
  const z = zaehler(ctx.protokoll, g.code);
  const alleOk = el('button', { type: 'button', class: 'small ghost', text: TEXTE.knopfAlleOk });
  const alleNa = el('button', { type: 'button', class: 'small ghost', text: TEXTE.knopfAlleNa });
  for (const [knopf, wert] of [[alleOk, 'ok'], [alleNa, 'na']]) {
    knopf.addEventListener('click', () => {
      setzeAlle(ctx.protokoll, g.code, wert);
      ctx.aenderung();
      zeichneGewerk(ctx, host, g);
    });
  }
  const kopf = el(
    'h3',
    {},
    el('span', { class: 'code', text: g.code }),
    el('button', { type: 'button', class: 'titel', 'aria-expanded': String(offen) }, g.titel, el('span', { class: `cnt${z.hatMangel ? ' m' : ''}`, text: z.text })),
    el('span', { class: 'actions' }, alleOk, alleNa),
    el('span', { class: 'chev' }),
  );
  kopf.addEventListener('click', (e) => {
    if (e.target.closest('.actions')) return;
    const jetztOffen = host.classList.toggle('open');
    if (jetztOffen) ctx.gewerkOffen.add(g.code);
    else ctx.gewerkOffen.delete(g.code);
    kopf.querySelector('.titel').setAttribute('aria-expanded', String(jetztOffen));
  });

  const body = el('div', { class: 'body' });
  for (const pos of g.positionen) {
    const zeile = el('div', { class: 'item', dataset: { id: pos.id } }, el('div', { class: 'name', text: pos.text }), auswahl(`c_${pos.id}`, ctx.protokoll.check[pos.id] ?? '', (w) => {
      setzeStatus(ctx.protokoll, pos.id, w);
      ctx.aenderung();
      zaehlerAnzeigen(ctx, host, g.code);
    }));
    body.append(zeile);
  }
  for (const extra of ctx.protokoll.extra[g.code] ?? []) {
    const name = el('input', { type: 'text', placeholder: TEXTE.platzhalterEigenePosition, 'aria-label': TEXTE.platzhalterEigenePosition, autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'next' });
    name.value = extra.name;
    bindeEingabe(ctx, name, (wert) => {
      setzeExtra(ctx.protokoll, g.code, extra.id, { name: wert });
      zaehlerAnzeigen(ctx, host, g.code);
    });
    const entfernen = el('button', { type: 'button', class: 'small ghost', 'aria-label': 'Position entfernen', title: 'Position entfernen', text: '×' });
    entfernen.addEventListener('click', () => {
      entferneExtra(ctx.protokoll, g.code, extra.id);
      ctx.aenderung();
      zeichneGewerk(ctx, host, g);
    });
    body.append(el('div', { class: 'item extra', dataset: { id: extra.id } }, el('div', { class: 'name' }, name, entfernen), auswahl(`x_${extra.id}`, extra.v, (w) => {
      setzeExtra(ctx.protokoll, g.code, extra.id, { v: w });
      ctx.aenderung();
      zaehlerAnzeigen(ctx, host, g.code);
    })));
  }
  const hinzufuegen = el('button', { type: 'button', class: 'small', text: TEXTE.knopfPosition });
  hinzufuegen.addEventListener('click', () => {
    const neu = fuegeExtraHinzu(ctx.protokoll, g.code);
    ctx.gewerkOffen.add(g.code);
    ctx.aenderung();
    zeichneGewerk(ctx, host, g, neu.id);
  });
  body.append(el('div', { class: 'add-pos' }, hinzufuegen));
  const bemerkung = el('input', { type: 'text', placeholder: `${TEXTE.platzhalterBemerkungZu} ${g.titel}`, 'aria-label': `${TEXTE.platzhalterBemerkungZu} ${g.titel}`, autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done' });
  bemerkung.value = ctx.protokoll.notes[g.code] ?? '';
  bindeEingabe(ctx, bemerkung, (wert) => setzeBemerkung(ctx.protokoll, g.code, wert));
  body.append(el('div', { class: 'note' }, bemerkung));

  host.replaceChildren(kopf, body);
  if (fokusId) host.querySelector(`.item.extra[data-id="${fokusId}"] input`)?.focus();
}

export function baueCheckliste(ctx) {
  const liste = el('div', { id: 'checkliste' });
  ctx.gewerkHosts = GEWERKE.map((g) => {
    const host = el('div', { class: 'gewerk', dataset: { code: g.code } });
    zeichneGewerk(ctx, host, g);
    liste.append(host);
    return { host, g };
  });
  return [legende(), el('p', { class: 'hint', text: TEXTE.hinweisCheckliste }), el('p', { class: 'hint', text: APP_TEXTE.hinweisAlleStatus }), liste];
}

export function gewerkeAufUndZu(ctx, auf) {
  ctx.gewerkOffen.clear();
  for (const { host, g } of ctx.gewerkHosts) {
    if (auf) ctx.gewerkOffen.add(g.code);
    host.classList.toggle('open', auf);
    host.querySelector('.titel')?.setAttribute('aria-expanded', String(auf));
  }
}
