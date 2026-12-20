// Schema des Standübergabeprotokolls: einzige Quelle für Texte, IDs und Auswahllisten.
// Geschützte Texte (Gewerke, Unterlagen, Feldbeschriftungen, Abschnittstitel, Abnahme, Rechtstext) stammen wortgleich aus
// legacy/Standuebergabeprotokoll_EVENOMENT.html und werden nicht umformuliert. python3 tools/check_texte.py prüft das.
// IDs sind fest und werden nie wiederverwendet.

export const SCHEMA_VERSION = 2;

// Abschnitte, nummeriert wie im Altformular
export const ABSCHNITTE = [
  {
    "nr": "01",
    "id": "standdaten",
    "titel": "Standdaten"
  },
  {
    "nr": "02",
    "id": "kontakte",
    "titel": "Kontakte"
  },
  {
    "nr": "03",
    "id": "checkliste",
    "titel": "Checkliste nach Gewerken"
  },
  {
    "nr": "04",
    "id": "schluessel",
    "titel": "Schlüssel"
  },
  {
    "nr": "05",
    "id": "unterlagen",
    "titel": "Einweisung und übergebene Unterlagen"
  },
  {
    "nr": "06",
    "id": "maengel",
    "titel": "Mängelliste"
  },
  {
    "nr": "07",
    "id": "nachbestellungen",
    "titel": "Nachbestellungen"
  },
  {
    "nr": "08",
    "id": "abnahme",
    "titel": "Abnahmeentscheid"
  },
  {
    "nr": "09",
    "id": "unterschriften",
    "titel": "Unterschriften"
  }
];

// Felder mit Beschriftung und Typ. Schlüssel wie im Altformular (data-k)
export const FELDER = {
  "messe": {
    "label": "Messe / Veranstaltung",
    "typ": "text"
  },
  "gelaende": {
    "label": "Messegelände / Veranstaltungsort",
    "typ": "text",
    "vorschlaege": [
      "BERNEXPO Bern",
      "Messe Basel (MCH)",
      "Messe Zürich (MCH)",
      "Olma Messen St. Gallen",
      "Messe Luzern",
      "Palexpo Genf",
      "Beaulieu Lausanne",
      "Forum Fribourg",
      "Kursaal Bern"
    ]
  },
  "halle": {
    "label": "Halle",
    "typ": "text"
  },
  "standnr": {
    "label": "Standnummer",
    "typ": "text"
  },
  "standname": {
    "label": "Standname / Aussteller",
    "typ": "text"
  },
  "groesse": {
    "label": "Standgrösse (m²)",
    "typ": "text"
  },
  "standtyp": {
    "label": "Standtyp",
    "typ": "select",
    "optionen": [
      "Reihenstand",
      "Eckstand",
      "Kopfstand",
      "Inselstand"
    ]
  },
  "projekt": {
    "label": "Projekt-Nr. EVENOMENT",
    "typ": "text",
    "intern": true
  },
  "datum": {
    "label": "Datum Übergabe",
    "typ": "date"
  },
  "zeit": {
    "label": "Uhrzeit Übergabe",
    "typ": "time"
  },
  "messestart": {
    "label": "Messebeginn (Datum)",
    "typ": "date"
  },
  "abbau": {
    "label": "Abbaubeginn (Info)",
    "typ": "date"
  },
  "k_firma": {
    "label": "Firma",
    "typ": "text"
  },
  "k_name": {
    "label": "Kontaktperson vor Ort",
    "typ": "text"
  },
  "k_funktion": {
    "label": "Funktion",
    "typ": "text"
  },
  "k_tel": {
    "label": "Mobile",
    "typ": "tel"
  },
  "k_mail": {
    "label": "E-Mail",
    "typ": "email"
  },
  "e_pl": {
    "label": "Projektleitung",
    "typ": "text"
  },
  "e_tel": {
    "label": "Mobile Projektleitung",
    "typ": "tel"
  },
  "e_notfall": {
    "label": "Notfallnummer während der Messe",
    "typ": "tel"
  },
  "e_bau": {
    "label": "Bauleitung / Monteur vor Ort",
    "typ": "text"
  },
  "e_nachbest": {
    "label": "Ansprechperson Nachbestellungen",
    "typ": "text"
  },
  "einweisung_bem": {
    "label": "Bemerkungen zur Einweisung",
    "typ": "textarea"
  },
  "vereinbarungen": {
    "label": "Weitere Vereinbarungen / Vorbehalte",
    "typ": "textarea"
  },
  "sig_e_name": {
    "label": "Name in Blockschrift",
    "typ": "text"
  },
  "sig_e_ort": {
    "label": "Ort",
    "typ": "text"
  },
  "sig_e_datum": {
    "label": "Datum",
    "typ": "date"
  },
  "sig_k_name": {
    "label": "Name in Blockschrift",
    "typ": "text"
  },
  "sig_k_ort": {
    "label": "Ort",
    "typ": "text"
  },
  "sig_k_datum": {
    "label": "Datum",
    "typ": "date"
  }
};

// Beschriftungen der Mängelkarte
export const MANGEL_FELDER = {
  "gewerk": "Gewerk",
  "ort": "Ort am Stand",
  "text": "Beschreibung",
  "prio": "Priorität",
  "frist": "Frist (Datum / Zeit)",
  "verantw": "Verantwortlich",
  "erledigt": "Erledigt am",
  "visum": "Sichtvermerk (Kürzel)"
};

// 13 Gewerke mit 71 festen Positionen (IDs A01 bis M06)
export const GEWERKE = [
  {
    "code": "A",
    "titel": "Messebau / Konstruktion",
    "positionen": [
      {
        "id": "A01",
        "text": "Wände (Rück-, Seiten-, Trennwände) sauber und unbeschädigt"
      },
      {
        "id": "A02",
        "text": "Bodenaufbau / Podeste, Stolperkanten gesichert"
      },
      {
        "id": "A03",
        "text": "Bodenbelag / Teppich, Randabschlüsse"
      },
      {
        "id": "A04",
        "text": "Decke / Blenden / Abhängungen"
      },
      {
        "id": "A05",
        "text": "Reduit / Kabine (Wände, Tür, Schloss, Licht)"
      },
      {
        "id": "A06",
        "text": "Türen und Schlösser funktionsfähig"
      },
      {
        "id": "A07",
        "text": "Theke / Counter inkl. Innenausbau"
      },
      {
        "id": "A08",
        "text": "Stauraum, Regale, Garderobe"
      },
      {
        "id": "A09",
        "text": "Sonderkonstruktionen / Exponatträger"
      }
    ]
  },
  {
    "code": "B",
    "titel": "Grafik und Beschriftung",
    "positionen": [
      {
        "id": "B01",
        "text": "Wandgrafiken / Digitaldrucke (Motiv, Farbe, keine Blasen)"
      },
      {
        "id": "B02",
        "text": "Logos, Schriftzüge, Blendenbeschriftung"
      },
      {
        "id": "B03",
        "text": "Leuchtschriften / Leuchtkästen"
      },
      {
        "id": "B04",
        "text": "Standnummer und Firmenname korrekt"
      },
      {
        "id": "B05",
        "text": "Abgleich mit Kundenfreigabe / CI"
      }
    ]
  },
  {
    "code": "C",
    "titel": "Mobiliar",
    "positionen": [
      {
        "id": "C01",
        "text": "Tische"
      },
      {
        "id": "C02",
        "text": "Stühle / Barhocker"
      },
      {
        "id": "C03",
        "text": "Lounge / Sofas / Beistelltische"
      },
      {
        "id": "C04",
        "text": "Vitrinen (abschliessbar, Glas i.O., Licht)"
      },
      {
        "id": "C05",
        "text": "Prospektständer, Garderobenständer, Papierkörbe"
      },
      {
        "id": "C06",
        "text": "Stückzahlen gemäss Auftrag abgeglichen"
      }
    ]
  },
  {
    "code": "D",
    "titel": "Licht",
    "positionen": [
      {
        "id": "D01",
        "text": "Standgrundbeleuchtung"
      },
      {
        "id": "D02",
        "text": "Akzent- / Exponatlicht, Spots ausgerichtet"
      },
      {
        "id": "D03",
        "text": "Beleuchtung Theke / Vitrinen / Reduit"
      },
      {
        "id": "D04",
        "text": "Dimmer / Lichtsteuerung, Schalter erklärt"
      },
      {
        "id": "D05",
        "text": "Keine defekten Leuchtmittel"
      }
    ]
  },
  {
    "code": "E",
    "titel": "Ton / Video / IT",
    "positionen": [
      {
        "id": "E01",
        "text": "Displays / Monitore / LED-Wände (Bild, Halterung)"
      },
      {
        "id": "E02",
        "text": "Beamer / Projektion (Fokus, Ausrichtung)"
      },
      {
        "id": "E03",
        "text": "Tonanlage, Lautstärke, Mikrofon"
      },
      {
        "id": "E04",
        "text": "Laptop / Player / Mediensteuerung, Fernbedienungen"
      },
      {
        "id": "E05",
        "text": "Zuspielung / Content läuft"
      },
      {
        "id": "E06",
        "text": "Netzwerk / WLAN / Internet aktiv"
      },
      {
        "id": "E07",
        "text": "Ladepunkte / USB"
      },
      {
        "id": "E08",
        "text": "Kabelführung gesichert"
      }
    ]
  },
  {
    "code": "F",
    "titel": "Elektro",
    "positionen": [
      {
        "id": "F01",
        "text": "Hauptanschluss aktiv, Anschlusswert korrekt"
      },
      {
        "id": "F02",
        "text": "Steckdosen (Anzahl, Positionen)"
      },
      {
        "id": "F03",
        "text": "Verteiler / Unterverteiler"
      },
      {
        "id": "F04",
        "text": "Dauerstrom / Nachtstrom gekennzeichnet"
      },
      {
        "id": "F05",
        "text": "Kabel gesichert, Übergänge abgedeckt"
      }
    ]
  },
  {
    "code": "G",
    "titel": "Wasser / Küche / Catering",
    "positionen": [
      {
        "id": "G01",
        "text": "Wasseranschluss Zu-/Ablauf dicht"
      },
      {
        "id": "G02",
        "text": "Boiler / Durchlauferhitzer"
      },
      {
        "id": "G03",
        "text": "Spülbecken / Lavabo"
      },
      {
        "id": "G04",
        "text": "Kühlschrank (Funktion, Temperatur)"
      },
      {
        "id": "G05",
        "text": "Kaffeemaschine / Wasserkocher"
      },
      {
        "id": "G06",
        "text": "Geschirr / Barausstattung"
      }
    ]
  },
  {
    "code": "H",
    "titel": "Pflanzen und Dekoration",
    "positionen": [
      {
        "id": "H01",
        "text": "Pflanzen (Anzahl, Zustand, Töpfe)"
      },
      {
        "id": "H02",
        "text": "Dekorationselemente"
      },
      {
        "id": "H03",
        "text": "Blumen (Drittanbieter)"
      }
    ]
  },
  {
    "code": "I",
    "titel": "Reinigung und Abfall",
    "positionen": [
      {
        "id": "I01",
        "text": "Endreinigung durchgeführt (Boden, Oberflächen, Glas)"
      },
      {
        "id": "I02",
        "text": "Schutzfolien / Verpackungsmaterial entfernt"
      },
      {
        "id": "I03",
        "text": "Abfallbehälter vorhanden, Trennung erklärt"
      },
      {
        "id": "I04",
        "text": "Tägliche Standreinigung bestellt"
      }
    ]
  },
  {
    "code": "J",
    "titel": "Sicherheit und Brandschutz",
    "positionen": [
      {
        "id": "J01",
        "text": "Feuerlöscher vorhanden und zugänglich"
      },
      {
        "id": "J02",
        "text": "Fluchtwege / Notausgänge frei"
      },
      {
        "id": "J03",
        "text": "Rettungszeichen sichtbar"
      },
      {
        "id": "J04",
        "text": "Brandschutzvorgaben Materialien eingehalten"
      },
      {
        "id": "J05",
        "text": "Standsicherheit / Rigging technisch abgenommen"
      }
    ]
  },
  {
    "code": "K",
    "titel": "Drittleistungen / Subunternehmer",
    "positionen": [
      {
        "id": "K01",
        "text": "Mobiliarvermieter geliefert und vollständig"
      },
      {
        "id": "K02",
        "text": "Catering"
      },
      {
        "id": "K03",
        "text": "Standreinigung (Dritte / Messe)"
      },
      {
        "id": "K04",
        "text": "Hostessen / Standpersonal"
      },
      {
        "id": "K05",
        "text": "Grafik- / Druckdienstleister"
      },
      {
        "id": "K06",
        "text": "AV- / Eventtechnik-Partner"
      }
    ]
  },
  {
    "code": "L",
    "titel": "Kundenmaterial",
    "positionen": [
      {
        "id": "L01",
        "text": "Prospekte / Give-aways angeliefert und deponiert"
      },
      {
        "id": "L02",
        "text": "Exponate platziert und unbeschädigt"
      },
      {
        "id": "L03",
        "text": "Kundeneigenes Equipment erfasst"
      }
    ]
  },
  {
    "code": "M",
    "titel": "Bestellungen beim Messeplatz / Veranstaltungsort",
    "positionen": [
      {
        "id": "M01",
        "text": "Strom"
      },
      {
        "id": "M02",
        "text": "Wasser / Druckluft"
      },
      {
        "id": "M03",
        "text": "Reinigung"
      },
      {
        "id": "M04",
        "text": "Katalog- / Standpartnereintrag"
      },
      {
        "id": "M05",
        "text": "Deckenabhängung / Rigging-Bewilligung"
      },
      {
        "id": "M06",
        "text": "Standbewachung"
      }
    ]
  }
];

// Einweisung und übergebene Unterlagen (IDs U01 bis U09)
export const UNTERLAGEN = [
  {
    "id": "U01",
    "text": "Einweisung Licht durchgeführt"
  },
  {
    "id": "U02",
    "text": "Einweisung AV / Medientechnik durchgeführt"
  },
  {
    "id": "U03",
    "text": "Einweisung Küche / Geräte durchgeführt"
  },
  {
    "id": "U04",
    "text": "Bedienungsanleitungen übergeben"
  },
  {
    "id": "U05",
    "text": "Standplan / Lageplan übergeben"
  },
  {
    "id": "U06",
    "text": "Notfall- und Kontaktliste EVENOMENT übergeben"
  },
  {
    "id": "U07",
    "text": "Nachbestellungen und Änderungen laufen ausschliesslich über EVENOMENT (AGB Ziff. 5.3), Verrechnung nach Aufwand (AGB Ziff. 2.5)"
  },
  {
    "id": "U08",
    "text": "Abbau- und Rückgabetermin kommuniziert"
  },
  {
    "id": "U09",
    "text": "Leergut-Zwischenlagerung auf dem Gelände wird nach Messeplatz-Tarif verrechnet (AGB Ziff. 2.10)"
  }
];

export const SCHLUESSEL_VORGABEN = [
  "Reduit / Kabine",
  "Theke",
  "Vitrine",
  "Schrank"
];

export const VERANTWORTLICH = [
  "",
  "EVENOMENT AG",
  "Subunternehmer EVENOMENT",
  "Vom Kunden bestimmter Lieferant (AGB 6.5)",
  "Kunde",
  "Messeplatz"
];

// Personen von EVENOMENT, die bei einem Mangel als Verantwortliche gewählt werden können (Reihenfolge wie vorgegeben).
// Die Mobilnummer (Geschäftsmobile) steht mit dem Namen im Protokoll und im PDF. Ohne Nummer erscheint nur der Name.
export const PERSONEN_EVENOMENT = [
  { "name": "Michael Leu", "mobil": "079 333 21 16" },
  { "name": "Dominic Zajmalowski", "mobil": "079 887 00 61" },
  { "name": "Joel Seidel", "mobil": "079 922 70 54" },
  { "name": "Patric Walther", "mobil": "079 881 08 91" },
  { "name": "Thomas Graber", "mobil": "079 920 06 80" },
  { "name": "Patrick Britt", "mobil": "079 859 56 75" },
  { "name": "Stefan Rutishauser", "mobil": "" },
  { "name": "Yannic Walther", "mobil": "079 917 71 58" },
  { "name": "Benjamin Lauper", "mobil": "079 608 54 53" }
];

// Anzeige und gespeicherter Wert einer Person: «Name, Mobilnummer», ohne Nummer nur «Name»
export const personAnzeige = (person) => (person.mobil ? `${person.name}, ${person.mobil}` : person.name);

// Auswahl «Verantwortlich» im Formular: die Liste aus dem Altformular, die Personen von EVENOMENT direkt nach «EVENOMENT AG»
export function verantwortlichOptionen() {
  return VERANTWORTLICH.flatMap((v) => (v === 'EVENOMENT AG' ? [v, ...PERSONEN_EVENOMENT.map(personAnzeige)] : [v]));
}

// Status einer Position
export const STATUS = [
  {
    "wert": "ok",
    "label": "i.O.",
    "beschreibung": "vorhanden und in Ordnung"
  },
  {
    "wert": "warn",
    "label": "Mangel",
    "beschreibung": "vorhanden, aber beanstandet (in Mängelliste eintragen)"
  },
  {
    "wert": "na",
    "label": "n.A.",
    "beschreibung": "nicht Teil des Auftrags"
  }
];

export const PRIORITAETEN = [
  {
    "nr": "1",
    "text": "vor Messebeginn zwingend zu beheben"
  },
  {
    "nr": "2",
    "text": "Nachbesserung terminiert, Betrieb nicht behindert"
  },
  {
    "nr": "3",
    "text": "vom Kunden akzeptiert, kein Anspruch (z.B. normale Gebrauchsspuren an Mietmobiliar, AGB Ziff. 6.6)"
  }
];

// Abnahmevarianten. Interner Wert der dritten Variante: zurueckgestellt (Altformular: verweigert)
export const ENTSCHEIDE = [
  {
    "wert": "ohne",
    "titel": "Abnahme ohne Mängel",
    "text": "Der Kunde hat den Stand geprüft und übernimmt ihn als vertragsgemäss und betriebsbereit. Es wurden keine Mängel festgestellt."
  },
  {
    "wert": "vorbehalt",
    "titel": "Abnahme mit Vorbehalt",
    "text": "Der Kunde übernimmt den Stand betriebsbereit unter Vorbehalt der in der Mängelliste aufgeführten Punkte. Die EVENOMENT AG behebt Mängel der Priorität 1 durch Ausbesserung oder Ersatz bis zum vereinbarten Zeitpunkt vor Messebeginn (AGB Ziff. 6.2). Die Mängelrechte bezüglich der aufgeführten Punkte bleiben vorbehalten."
  },
  {
    "wert": "zurueckgestellt",
    "titel": "Abnahme zurückgestellt",
    "text": "Der Kunde beanstandet die in der Mängelliste bezeichneten wesentlichen Mängel und stellt die Abnahme zurück. Die EVENOMENT AG behebt diese durch Ausbesserung oder Ersatz (AGB Ziff. 6.2).",
    "terminLabel": "Neuer Übergabetermin:"
  }
];

// Rechtsblock zu Mängelrüge, Haftung und Änderungen. Wortgleich, juristische Gegenlesung steht noch aus
export const RECHTSTEXT = [
  {
    "titel": "Mängelrüge.",
    "text": "Dieses Protokoll gilt als schriftliche Mängelrüge im Sinne von AGB Ziff. 6.1 für die darin aufgeführten Punkte. Offen erkennbare Mängel, die hier nicht festgehalten sind, gelten als genehmigt (Art. 367 und 370 OR). Später erkennbare Mängel sind der EVENOMENT AG sofort schriftlich zu melden (AGB Ziff. 6.1). Kann ein Mangel nicht innert angemessener Frist behoben werden, richtet sich eine allfällige Minderung nach AGB Ziff. 6.3."
  },
  {
    "titel": "Haftung ab Übergabe.",
    "text": "Ab Übergabe haftet der Kunde für alle Schäden an gemieteten Objekten wie Mobiliar, Messebauten und Technik, die während der Nutzungszeit entstehen, unabhängig davon, ob sie durch ihn, seine Hilfspersonen oder Dritte verursacht wurden; normale Gebrauchsspuren sind ausgenommen (AGB Ziff. 2.8). Bewachung und Versicherung des Standes während der Messe sind Sache des Kunden, soweit nicht im Leistungsumfang enthalten (AGB Ziff. 2.1 und 2.2)."
  },
  {
    "titel": "Änderungen während der Messe.",
    "text": "Nachbestellungen und Anpassungen sind ausschliesslich mit der EVENOMENT AG zu vereinbaren, nicht direkt mit Lieferanten oder Subunternehmern vor Ort (AGB Ziff. 5.3). Sie werden nach effektivem Aufwand verrechnet (AGB Ziff. 2.5 und 9)."
  },
  {
    "text": "Es gelten die Allgemeinen Geschäftsbedingungen der EVENOMENT AG (Ausgabe ab 03.04.2026) sowie der Einzelvertrag, der den AGB vorgeht (AGB Ziff. 1.4). Das Protokoll wird in zwei Exemplaren erstellt."
  }
];

// Weitere geschützte Texte des Altformulars
export const TEXTE = {
  "titel": "Standübergabeprotokoll",
  "untertitel": "Abnahme des Messestandes durch den Kunden vor Messebeginn",
  "grundlage": "Grundlage: AGB EVENOMENT AG, Ausgabe ab 03.04.2026, und OR Art. 363 ff.",
  "hinweisCheckliste": "Mit «Alle i.O.» lässt sich ein ganzes Gewerk auf einmal setzen. Mit «+ Position» ergänzen Sie in jedem Gewerk eigene Punkte für diesen Stand.",
  "hinweisNachbestellungen": "Zusätzliche Bestellungen des Kunden bei der Übergabe auf Platz, ohne Preise. Verrechnet wird nach effektivem Aufwand (AGB Ziff. 2.5).",
  "prioTitel": "Priorität",
  "kopfKunde": "Kunde",
  "kopfEvenoment": "EVENOMENT AG",
  "anwesende": "Anwesende bei der Übergabe",
  "anwesendeSpalten": [
    "Name",
    "Firma",
    "Funktion"
  ],
  "schluesselSpalten": [
    "Bezeichnung / wofür",
    "Anzahl",
    "Bemerkung"
  ],
  "nachbestSpalten": [
    "Beschreibung",
    "Menge",
    "Lieferung bis",
    "Bestellt durch"
  ],
  "knopfPerson": "+ Person",
  "knopfSchluessel": "+ Schlüssel",
  "knopfMangel": "+ Mangel erfassen",
  "knopfNachbestellung": "+ Nachbestellung",
  "knopfPosition": "+ Position",
  "knopfAlleOk": "Alle i.O.",
  "knopfAlleNa": "Alle n.A.",
  "knopfEntfernen": "Entfernen",
  "knopfUnterschriftLoeschen": "Unterschrift löschen",
  "knopfFormularLeeren": "Formular leeren",
  "rueckfrageLeeren": "Alle Eingaben in diesem Formular löschen?",
  "platzhalterEigenePosition": "Eigene Position beschreiben",
  "platzhalterBemerkungZu": "Bemerkung zu",
  "platzhalterTermin": "Datum / Uhrzeit",
  "sigEvenoment": "EVENOMENT AG",
  "sigKunde": "Kunde",
  "knopfAllesZuklappen": "Alles zuklappen",
  "knopfAllesAufklappen": "Alles aufklappen",
  "keineNachbestellungen": "Keine Nachbestellungen erfasst."
};

// Neue Texte der App, nicht aus dem Altformular
export const APP_TEXTE = {
  "automatischGespeichert": "Der Entwurf wird automatisch auf diesem Gerät gespeichert.",
  "speichert": "Speichern …",
  "gespeichertUm": "Entwurf gespeichert um",
  "speichernFehler": "Der Entwurf konnte nicht gespeichert werden. Die Eingaben bleiben auf dem Bildschirm. Bitte Platz auf dem Gerät schaffen.",
  "ladenFehler": "Der gespeicherte Entwurf konnte nicht gelesen werden. Es wurde nichts überschrieben.",
  "erneutVersuchen": "Erneut versuchen",
  "hinweisAlleStatus": "Bereits gesetzte Status bleiben bei «Alle i.O.» und «Alle n.A.» unverändert.",
  "protokollOeffnen": "Protokoll öffnen",
  "menuProtokoll": "Protokoll",
  "entwurfHinweis": "Entwurf, noch nicht abgeschlossen",
  "keineMaengel": "Keine Mängel erfasst.",
  "hinweisKeinEntscheid": "Es ist noch kein Abnahmeentscheid gewählt.",
  "hinweisUnterschriftKunde": "Die Unterschrift des Kunden fehlt.",
  "hinweisUnterschriftEvenoment": "Die Unterschrift von EVENOMENT fehlt.",
  "hinweisKeineMail": "Die E-Mail-Adresse des Kunden fehlt. Der Empfänger muss in der Mail-App von Hand gewählt werden.",
  "hinweisOhneMaengelWiderspruch": "Gewählt ist «Abnahme ohne Mängel», es sind aber Mängel erfasst.",
  "hinweisPrioFehlt": "Mängel ohne Priorität: {n}.",
  "hinweisGewerkeOhneAuswahl": "Ohne Auswahl, im PDF weggelassen: {liste}.",
  "pdfGewerkeNa": "Nicht Teil des Auftrags (n.A.): {liste}",
  "pdfGewerkeOhneAuswahl": "Ohne Auswahl: {liste}",
  "hinweisMaengelZuWenig": "Mängel in der Checkliste: {a}. Einträge in der Mängelliste: {b}. Bitte prüfen, ob alle Mängel erfasst sind.",
  "speichernDauertLange": "Das Speichern dauert ungewöhnlich lange. Die Eingaben bleiben auf dem Bildschirm.",
  "pdfOhneSpeichern": "Das Speichern des Entwurfs dauert ungewöhnlich lange. Das PDF enthält die Eingaben vom Bildschirm.",
  "pdfOhneSpeichernFehler": "Der Entwurf konnte nicht gespeichert werden. Das PDF enthält die Eingaben vom Bildschirm.",
  "knopfSpeichern": "Jetzt speichern",
  "knopfZumPdf": "Zum PDF",
  "versandTitel": "PDF und Versand",
  "versandHinweis": "Erstellen Sie das PDF, wenn das Protokoll fertig ist. Der Entwurf wird vorher gespeichert. Danach können Sie das PDF teilen.",
  "knopfPdfErstellen": "PDF erstellen",
  "knopfTeilen": "Teilen",
  "knopfPdfHerunterladen": "PDF herunterladen",
  "knopfMailOeffnen": "Mail mit Text öffnen",
  "knopfAdresseKopieren": "Adresse kopieren",
  "pdfWirdErstellt": "PDF wird erstellt.",
  "pdfErstellt": "PDF erstellt. Grösse: {gr}. Seiten: {n}.",
  "pdfBereit": "Jetzt können Sie das PDF teilen oder herunterladen.",
  "pdfVeraltet": "Das PDF ist nicht mehr aktuell. Bitte neu erstellen.",
  "pdfFehler": "Das PDF konnte nicht erstellt werden.",
  "pdfErsetzt": "Diese Zeichen kennt die Schrift nicht und sie erscheinen im PDF als «?»: {zeichen}",
  "teilenOk": "PDF an das Teilen-Menü übergeben.",
  "teilenAbgebrochen": "Teilen abgebrochen.",
  "teilenNichtMoeglich": "Teilen ist hier nicht möglich. Das PDF wurde heruntergeladen.",
  "pdfHeruntergeladen": "PDF heruntergeladen.",
  "mailAnhangHinweis": "Der Anhang muss von Hand angefügt werden.",
  "knopfMailComputer": "PDF laden und Mail öffnen",
  "mailAnhangHinweisComputer": "Das PDF wird heruntergeladen. Bitte in der Mail von Hand anhängen.",
  "teilenHinweisComputer": "Am Computer setzt das Teilen den Text oft unter die Signatur. «PDF laden und Mail öffnen» ist meist besser.",
  "empfaengerHinweis": "Beim Teilen wird der Empfänger in der Mail-App gewählt.",
  "empfaenger": "Empfänger",
  "adresseKopiert": "Adresse kopiert.",
  "fotosTitel": "Fotos",
  "knopfFotoAufnehmen": "Foto aufnehmen",
  "knopfFotoWaehlen": "Foto wählen",
  "knopfFotoEntfernen": "Foto entfernen",
  "labelBildtext": "Bildunterschrift",
  "fotoHinweisPersonen": "Bitte keine Personen fotografieren.",
  "fotoWirdVerarbeitet": "Foto wird verarbeitet.",
  "fotoWirdVerarbeitetN": "Foto {i} von {n} wird verarbeitet.",
  "fotoFehler": "Das Foto konnte nicht gespeichert werden. {grund}",
  "fotosGesamt": "Fotos: {n}, zusammen {gr}.",
  "fotosZuGross": "Die Fotos sind zusammen sehr gross. Ein PDF über 15 MB lässt sich oft nicht per Mail verschicken. Bitte weniger oder kleinere Fotos verwenden.",
  "rueckfrageMangelMitFotos": "Dieser Mangel hat Fotos. Mangel samt Fotos entfernen?",
  "fotoFehlt": "Foto nicht verfügbar",
  "pdfFotosFehlen": "Fehlende Fotos: {n}. Sie erscheinen im PDF als «Foto nicht verfügbar».",
  "listeOhneTitel": "Ohne Angaben",
  "listeStand": "Stand {nr}",
  "listeGeaendert": "Geändert am {datum} um {zeit}",
  "listeAbgeschlossen": "Abgeschlossen am {datum} um {zeit}",
  "listeZahlen": "Mängel: {m}, Fotos: {f}",
  "gesichert": "Gesichert als {name}.",
  "sperrLabel": "Gesperrt",
  "sperrvermerk": "Dieses Protokoll wurde am {datum} um {zeit} abgeschlossen und ist schreibgeschützt. Drucken und Versenden sind weiterhin möglich.",
  "knopfAbschliessen": "Protokoll abschliessen",
  "abschliessenFrage": "Nach dem Abschliessen lässt sich das Protokoll nicht mehr ändern. Jetzt abschliessen?",
  "abschliessenHinweiseKopf": "Bitte beachten:",
  "abschliessenFehler": "Das Protokoll konnte nicht abgeschlossen werden. Es bleibt ein Entwurf. {grund}",
  "abgeschlossenStatus": "Das Protokoll ist abgeschlossen.",
  "abschliessenLaeuft": "Protokoll wird abgeschlossen.",
  "pdfAbgeschlossenHinweis": "Das PDF wurde beim Abschliessen erstellt und bleibt unverändert.",
  "pdfFehltImSpeicher": "Das PDF dieses Protokolls fehlt im Speicher.",
  "listeTitel": "Meine Protokolle",
  "listeLeer": "Noch keine Protokolle. Mit «Neues Protokoll» beginnen Sie eine Übergabe.",
  "knopfNeuesProtokoll": "Neues Protokoll",
  "knopfOeffnen": "Öffnen",
  "knopfDuplizieren": "Duplizieren",
  "knopfLoeschen": "Löschen",
  "knopfSichern": "Als Datei sichern",
  "knopfLaden": "Protokoll aus Datei laden",
  "statusEntwurf": "Entwurf",
  "statusAbgeschlossen": "Abgeschlossen",
  "loeschenFrageEntwurf": "Entwurf endgültig löschen? Das lässt sich nicht rückgängig machen.",
  "loeschenFrageAbgeschlossen": "Abgeschlossenes Protokoll endgültig löschen? Bitte vorher das PDF verschicken und ablegen. Das lässt sich nicht rückgängig machen.",
  "duplikatHinweis": "Kopie erstellt. Übernommen sind nur die Stammdaten.",
  "knopfDuplizierenKunde": "Für anderen Kunden",
  "duplikatHinweisKunde": "Kopie für einen anderen Kunden erstellt. Übernommen sind Messe, Ort, Termine und die Kontakte von EVENOMENT. Die Kundendaten sind leer.",
  "importFehler": "Die Datei konnte nicht gelesen werden. {grund}",
  "importiert": "Protokoll geladen.",
  "unterschriftenFrage": "Eine Änderung löscht beide Unterschriften. Fortfahren?",
  "unterschriftenGeloescht": "Die Unterschriften wurden gelöscht, weil das Protokoll nach dem Unterschreiben geändert wurde. Bitte erneut unterschreiben.",
  "anderesFenster": "Dieses Protokoll ist in einem anderen Fenster geöffnet. Hier ist es nur lesbar.",
  "nichtGefunden": "Dieses Protokoll wurde nicht gefunden.",
  "zurListe": "Zu «Meine Protokolle»",
  "menuListe": "Meine Protokolle",
  "menuNeu": "Neues Protokoll",
  "betreffLabel": "Betreff",
  "knopfBetreffKopieren": "Betreff kopieren",
  "betreffKopiert": "Betreff kopiert.",
  "kopierenNichtMoeglich": "Kopieren ist hier nicht möglich.",
  "abschliessenFotosLaufen": "Die Fotos werden noch verarbeitet. Bitte warten Sie einen Moment und tippen Sie dann erneut auf «Protokoll abschliessen».",
  "abschliessenSpeichernFehler": "Der Entwurf liess sich vor dem Abschliessen nicht speichern. Das Protokoll bleibt ein Entwurf. Bitte versuchen Sie es noch einmal.",
  "abschliessenTrotzdem": "Trotzdem abschliessen? Das PDF lässt sich danach nicht mehr ändern.",
  "pdfLesefehler": "Das PDF dieses Protokolls konnte nicht gelesen werden. Bitte öffnen Sie das Protokoll erneut.",
  "loeschenGesperrt": "Dieses Protokoll ist in einem anderen Fenster geöffnet. Bitte schliessen Sie es dort, dann lässt es sich löschen.",
  "sichernZuGross": "Die Sicherungsdatei wäre grösser als 60 MB und liesse sich nicht mehr laden. Bitte entfernen Sie einzelne Fotos oder verschicken Sie das PDF.",
  "dateiZuGross": "Die Datei ist zu gross.",
  "importKeinProtokoll": "Die Datei ist kein Protokoll dieser App.",
  "importZuNeu": "Die Datei stammt von einer neueren Version der App.",
  "importProtokollZuNeu": "Das Protokoll stammt von einer neueren Version der App.",
  "importUnvollstaendig": "Das Protokoll in der Datei ist unvollständig.",
  "importUngueltig": "Die Datei ist kein gültiges Protokoll.",
  "importBildDefekt": "Ein Bild in der Datei ist beschädigt.",
  "importUnterschriftDefekt": "Eine Unterschrift in der Datei ist beschädigt.",
  "importOhnePdf": "Das abgeschlossene Protokoll enthält kein gültiges PDF.",
  "importSpeichernFehler": "Das Protokoll konnte nicht gespeichert werden.",
  "protokollNichtGefunden": "Das Protokoll wurde nicht gefunden.",
  "fehlerProtokollOeffnen": "Das Protokoll konnte nicht geöffnet werden. Bitte die App ganz beenden und neu öffnen.",
  "fehlerListeOeffnen": "Die Liste konnte nicht geöffnet werden. Bitte die App ganz beenden und neu öffnen.",
  "fehlerNeuAnlegen": "Das neue Protokoll konnte nicht angelegt werden. Bitte Platz auf dem Gerät schaffen und es erneut versuchen.",
  "knopfVorlage": "Leere Druckvorlage",
  "vorlageHinweis": "Leeres Protokoll zum Ausdrucken und Ausfüllen von Hand. Es entsteht auf diesem Gerät und braucht kein Netz.",
  "vorlageFehler": "Die Druckvorlage konnte nicht erstellt werden. {grund}",
  "vorlageBereit": "Die Druckvorlage wurde erstellt.",
  "verantwortlichImPdf": "Im PDF steht: {wert}",
  "optionAndere": "Andere, von Hand eintragen",
  "listeEntwuerfe": "Entwürfe",
  "mangelDialogTitel": "Mangel erfassen",
  "mangelDialogPosition": "Position",
  "knopfMangelUebernehmen": "Mangel übernehmen",
  "knopfMangelUebernehmenFoto": "Mit Foto übernehmen",
  "knopfAbbrechen": "Abbrechen",
  "knopfSchliessen": "Schliessen",
  "knopfMangelZurPosition": "Mangel erfassen",
  "mangelZurPositionErfasst": "Mangel erfasst",
  "mangelBearbeiten": "Mangel {n} bearbeiten",
  "prioNummer": "Priorität {n}",
  "mangelDialogHinweis": "Der Mangel kommt in die Mängelliste (Abschnitt 06). Dort lassen sich Angaben später ergänzen.",
  "handEingabeFuer": "{feld}, von Hand eintragen",
  "abschnittVon": "Abschnitt {n} von {m}",
  "knopfAbschnitte": "Alle Abschnitte anzeigen",
  "abschnitteLabel": "Abschnitte",
  "menuLabel": "Menü",
  "sigHinweis": "Hier unterschreiben",
  "aktionenLabel": "Weitere Aktionen",
  "tabStand": "Stand",
  "tabKunde": "Kunde",
  "tabStatus": "Status",
  "tabZuletzt": "Zuletzt",
  "tabMaengel": "Mängel",
  "tabFotos": "Fotos",
  "tabAktionen": "Aktionen"
};
