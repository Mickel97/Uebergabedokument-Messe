// Foto-Blatt (Spec 5.9): Ein Tipp auf die Kachel eines Fotos öffnet das Bild gross, dazu die Bildunterschrift (sie speichert beim Tippen)
// und «Foto entfernen». Das Blatt hält nur Kennungen (Mangel-ID, Foto-ID), nie Verweise auf Karten: wird das Formular neu gezeichnet
// (etwa nach abgebrochener Rückfrage zu den Unterschriften), schliesst es und der Fokus kehrt zur Kachel zurück.
// Wo das Browser-Element <dialog> fehlt (sehr alte Geräte), gibt es kein Foto-Blatt.
import { setzeFotoText } from '../protokoll.js';
import { APP_TEXTE } from '../schema.js';
import { dialogMoeglich, oeffneBlatt } from './blatt.js';
import { el, symbol } from './dom.js';

// Gibt true zurück, wenn das Blatt geöffnet wurde.
export function oeffneFotoBlatt(ctx, { mangelId, fotoId }) {
  if (!dialogMoeglich() || document.querySelector('dialog.mangel-dialog')) return false;
  const mangel = ctx.protokoll.maengel.find((x) => x.id === mangelId);
  const foto = mangel?.fotos?.find((f) => f.id === fotoId);
  if (!foto) return false;
  const nummer = mangel.fotos.indexOf(foto) + 1;
  const beschreibung = (foto.bildtext ?? '').trim() || `${APP_TEXTE.fotosTitel} ${nummer}`;
  let blatt = null;
  let fertig = false; // ein zweiter Tipp (auch im selben Augenblick) wirkt nicht noch einmal
  let schliesst = false;
  let fokusZiel = { id: fotoId }; // wohin der Fokus nach dem Schliessen geht: auf die Kachel selbst, nach Enter oder Entfernen auf die nächste

  // Das Bild liegt im Foto-Speicher. Es bekommt eine eigene Adresse, die beim Schliessen freigegeben wird.
  const flaeche = el('div', { class: 'foto-gross' });
  let url = null;
  ctx.db
    .ladeFoto(fotoId)
    .then((r) => {
      if (!r) throw new Error('fehlt');
      if (schliesst) return;
      url = URL.createObjectURL(new Blob([r.data], { type: r.typ || 'image/jpeg' }));
      flaeche.replaceChildren(el('img', { src: url, alt: beschreibung, width: foto.breite, height: foto.hoehe }));
    })
    .catch(() => {
      if (!schliesst) flaeche.replaceChildren(el('span', { class: 'foto-fehlt', text: APP_TEXTE.fotoFehlt }));
    });

  // Die nächste Kachel, vor dem Entfernen oder nach Enter bestimmt (ohne Nachfolger die Aufnahme-Kachel)
  const nachbar = () => {
    const ids = (ctx.protokoll.maengel.find((x) => x.id === mangelId)?.fotos ?? []).map((f) => f.id);
    const i = ids.indexOf(fotoId);
    return { weiter: ids[i + 1] ?? null, vorher: ids[i - 1] ?? null };
  };

  const text = el('input', { type: 'text', id: 'dlg-bildtext', class: 'bildtext', maxlength: '200', autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done' });
  text.value = foto.bildtext ?? '';
  // Eigene Bindung statt bindeEingabe: Schliesst das Formular das Blatt nach einer abgebrochenen Rückfrage, meldet der Browser beim
  // Verlassen des Felds noch «change». Ein Blatt, das schon schliesst (dialog.open ist dann false), darf nichts mehr schreiben,
  // sonst käme dieselbe Rückfrage ein zweites Mal und die abgebrochene Eingabe würde doch noch gespeichert.
  for (const ereignis of ['input', 'compositionend', 'change']) {
    text.addEventListener(ereignis, () => {
      if (!blatt?.dialog.open || ctx.neuzeichnen) return;
      setzeFotoText(ctx.protokoll, mangelId, fotoId, text.value);
      ctx.fotoAnsichten.get(mangelId)?.zeichneListe(); // die Bildunterschrift unter der Kachel folgt beim Tippen
      ctx.aenderung();
    });
  }
  text.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    fokusZiel = { id: nachbar().weiter };
    blatt?.schliesse();
  });

  const entfernen = el('button', { type: 'button', class: 'small ghost dialog-entfernen', id: 'dlg-foto-entfernen', text: APP_TEXTE.knopfFotoEntfernen });
  entfernen.addEventListener('click', () => {
    if (fertig) return;
    fertig = true;
    const { weiter, vorher } = nachbar();
    const ansicht = ctx.fotoAnsichten.get(mangelId);
    const erg = ansicht?.entfernen(fotoId);
    // Bei abgebrochener Rückfrage ist der Stand zurück und das Formular neu gezeichnet: das Foto bleibt, der Fokus geht zu seiner Kachel
    fokusZiel = { id: erg?.gilt ? (weiter ?? vorher) : fotoId };
    blatt?.schliesse();
  });

  const titel = el('h2', { id: 'dlg-foto-titel', text: `${APP_TEXTE.fotosTitel} ${nummer}`, tabindex: '-1' });
  const zu = el('button', { type: 'button', class: 'symbol dialog-zu', id: 'dlg-foto-zu', 'aria-label': APP_TEXTE.knopfSchliessen }, symbol('schliessen'));
  zu.addEventListener('click', () => blatt?.schliesse());

  blatt = oeffneBlatt({
    klasse: 'foto-blatt',
    titelId: 'dlg-foto-titel',
    kopf: el('div', { class: 'dialog-kopf' }, titel, zu),
    inhalt: [flaeche, el('div', { class: 'f' }, el('label', { for: 'dlg-bildtext', text: APP_TEXTE.labelBildtext }), text), entfernen],
    // Ohne Bildunterschrift geht der Fokus ins Feld (so lassen sich zehn Fotos zügig beschriften), sonst auf den Titel (die Tastatur bleibt zu)
    fokus: (foto.bildtext ?? '').trim() ? titel : text,
    beimSchliessen: () => {
      schliesst = true;
      if (url) URL.revokeObjectURL(url);
      // Das Schliessen meldet der Browser erst nach dem Neuzeichnen des Formulars: die Kachel gibt es dann wieder
      ctx.fokusFoto(mangelId, fokusZiel.id);
    },
  });
  return Boolean(blatt);
}
