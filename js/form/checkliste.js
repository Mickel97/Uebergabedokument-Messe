// Abschnitt 03 Checkliste nach Gewerken: dreistufiger Status, Zähler, «Alle i.O.», eigene Positionen, Bemerkung.
import { APP_TEXTE, GEWERKE, STATUS, TEXTE } from '../schema.js';
import { entferneExtra, fuegeExtraHinzu, hatMangelZurPosition, setzeAlle, setzeBemerkung, setzeExtra, setzeStatus, zaehler } from '../protokoll.js';
import { bindeEingabe, el, symbol } from './dom.js';
import { dialogMoeglich, oeffneMangelDialog } from './mangel-dialog.js';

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

// Pop-up «Mangel erfassen» für eine Position, zu der noch kein Mangel erfasst ist
function frageMangel(ctx, code, positionsId, positionsText) {
  if (hatMangelZurPosition(ctx.protokoll, positionsId)) return;
  oeffneMangelDialog(ctx, { code, positionsId, positionsText });
}

// Hinweis unter einer Position mit Status «Mangel»: «Mangel erfassen» (noch kein Eintrag) oder «Mangel erfasst»
function aktualisiereMarken(ctx) {
  for (const { host, g } of ctx.gewerkHosts) {
    for (const zeile of host.querySelectorAll('.item')) {
      const marke = zeile.querySelector('.mangelmarke');
      if (!marke) continue;
      const id = zeile.dataset.id;
      const extra = (ctx.protokoll.extra[g.code] ?? []).find((e) => e.id === id);
      const status = extra ? extra.v : ctx.protokoll.check[id];
      if (status !== 'warn' || !dialogMoeglich()) {
        marke.replaceChildren();
        continue;
      }
      if (hatMangelZurPosition(ctx.protokoll, id)) {
        marke.replaceChildren(APP_TEXTE.mangelZurPositionErfasst);
        continue;
      }
      const knopf = el('button', { type: 'button', class: 'small primary' }, symbol('plus'), APP_TEXTE.knopfMangelZurPosition);
      knopf.addEventListener('click', () => frageMangel(ctx, g.code, id, extra ? extra.name : g.positionen.find((p) => p.id === id)?.text));
      marke.replaceChildren(knopf);
    }
  }
}

function zeichneGewerk(ctx, host, g, fokusId) {
  const offen = ctx.gewerkOffen.has(g.code);
  host.classList.toggle('open', offen);
  const z = zaehler(ctx.protokoll, g.code);
  // «Alle i.O.» und «Alle n.A.» gibt es zweimal: im Kopf (ab 720 px, auf Dunkel) und in einer Zeile unter dem Kopf (darunter,
  // nur im geöffneten Gewerk). Welcher Satz zu sehen ist, entscheidet CSS, der andere ist display:none.
  const alleKnoepfe = (klasse) =>
    [[TEXTE.knopfAlleOk, 'ok'], [TEXTE.knopfAlleNa, 'na']].map(([text, wert]) => {
      const knopf = el('button', { type: 'button', class: klasse, text });
      knopf.addEventListener('click', () => {
        setzeAlle(ctx.protokoll, g.code, wert);
        ctx.aenderung();
        zeichneGewerk(ctx, host, g);
      });
      return knopf;
    });
  const kopf = el(
    'h3',
    {},
    el('span', { class: 'code', text: g.code }),
    el('button', { type: 'button', class: 'titel', 'aria-expanded': String(offen) }, g.titel, el('span', { class: `cnt${z.hatMangel ? ' m' : ''}`, text: z.text })),
    el('span', { class: 'actions' }, ...alleKnoepfe('small auf-dunkel')),
    el('span', { class: 'chev' }),
  );
  const alleZeile = el('div', { class: 'alle-zeile' }, ...alleKnoepfe('small'));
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
      const gilt = ctx.aenderung();
      zaehlerAnzeigen(ctx, host, g.code);
      ctx.markenAktualisieren();
      if (w === 'warn' && gilt !== false) frageMangel(ctx, g.code, pos.id, pos.text);
    }), el('div', { class: 'mangelmarke', role: 'status' }));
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
      const gilt = ctx.aenderung();
      zaehlerAnzeigen(ctx, host, g.code);
      ctx.markenAktualisieren();
      if (w === 'warn' && gilt !== false) frageMangel(ctx, g.code, extra.id, (ctx.protokoll.extra[g.code] ?? []).find((e) => e.id === extra.id)?.name ?? '');
    }), el('div', { class: 'mangelmarke', role: 'status' })));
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

  host.replaceChildren(kopf, alleZeile, body);
  aktualisiereMarken(ctx);
  if (fokusId) host.querySelector(`.item.extra[data-id="${fokusId}"] input`)?.focus();
}

export function baueCheckliste(ctx) {
  const liste = el('div', { id: 'checkliste-gewerke' });
  ctx.markenAktualisieren = () => aktualisiereMarken(ctx);
  ctx.gewerkHosts = GEWERKE.map((g) => {
    const host = el('div', { class: 'gewerk', dataset: { code: g.code } });
    zeichneGewerk(ctx, host, g);
    liste.append(host);
    return { host, g };
  });
  aktualisiereMarken(ctx);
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
