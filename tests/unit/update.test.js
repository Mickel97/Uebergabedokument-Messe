import test from 'node:test';
import assert from 'node:assert/strict';
import { createUpdater } from '../../js/update.js';

// Fakes auf Basis von EventTarget, wie sie der Browser liefert.
class FakeWorker extends EventTarget {
  constructor(state = 'installing') {
    super();
    this.state = state;
    this.messages = [];
  }
  postMessage(m) {
    this.messages.push(m);
  }
  setState(state) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}

class FakeRegistration extends EventTarget {
  constructor({ waiting = null, installing = null, update } = {}) {
    super();
    this.waiting = waiting;
    this.installing = installing;
    this.updateCalls = 0;
    this._update = update || (async () => {});
  }
  update() {
    this.updateCalls++;
    return this._update();
  }
  // Neuer Worker taucht auf (wie beim Browser: installing gesetzt, dann updatefound)
  found(worker) {
    this.installing = worker;
    this.dispatchEvent(new Event('updatefound'));
  }
}

class FakeContainer extends EventTarget {
  constructor(controller = null) {
    super();
    this.controller = controller;
  }
  changeController(worker) {
    this.controller = worker;
    this.dispatchEvent(new Event('controllerchange'));
  }
}

function setup({ registration, controller }) {
  const hinweise = [];
  let reloads = 0;
  const serviceWorker = new FakeContainer(controller);
  const updater = createUpdater({
    registration,
    serviceWorker,
    onUpdateAvailable: (w) => hinweise.push(w),
    reload: () => {
      reloads++;
    },
  });
  return { updater, serviceWorker, hinweise, reloads: () => reloads };
}

test('(a) wartender Worker und vorhandener Controller beim Start: Hinweis genau einmal', async () => {
  const waiting = new FakeWorker('installed');
  const registration = new FakeRegistration({ waiting });
  const { updater, hinweise } = setup({ registration, controller: new FakeWorker('activated') });
  await updater.checkNow();
  await updater.checkNow();
  assert.equal(hinweise.length, 1);
});

test('(b) erster Start ohne Controller: kein Hinweis, auch wenn der Worker installiert wird', () => {
  const registration = new FakeRegistration();
  const { hinweise } = setup({ registration, controller: null });
  const w = new FakeWorker('installing');
  registration.found(w);
  w.setState('installed');
  w.setState('activating');
  w.setState('activated');
  assert.equal(hinweise.length, 0);
});

test('(b2) erster Start, Worker installiert sich schon beim Erzeugen des Updaters: kein Hinweis', () => {
  const w = new FakeWorker('installing');
  const registration = new FakeRegistration({ installing: w });
  const { hinweise, serviceWorker } = setup({ registration, controller: null });
  w.setState('installed');
  w.setState('activated');
  serviceWorker.changeController(w); // clients.claim() beim ersten Start
  assert.equal(hinweise.length, 0);
});

test('(c) updatefound und Worker erreicht installed mit Controller: Hinweis', () => {
  const registration = new FakeRegistration();
  const { hinweise } = setup({ registration, controller: new FakeWorker('activated') });
  const w = new FakeWorker('installing');
  registration.found(w);
  assert.equal(hinweise.length, 0, 'noch nicht installiert');
  w.setState('installed');
  assert.equal(hinweise.length, 1);
});

test('(c2) Installation scheitert (redundant): kein Hinweis', () => {
  const registration = new FakeRegistration();
  const { hinweise } = setup({ registration, controller: new FakeWorker('activated') });
  const w = new FakeWorker('installing');
  registration.found(w);
  w.setState('redundant');
  assert.equal(hinweise.length, 0);
});

test('(d) applyUpdate schickt SKIP_WAITING und lädt erst nach controllerchange, genau einmal', () => {
  const waiting = new FakeWorker('installed');
  const registration = new FakeRegistration({ waiting });
  const { updater, serviceWorker, reloads } = setup({ registration, controller: new FakeWorker('activated') });
  updater.applyUpdate();
  assert.deepEqual(waiting.messages, [{ type: 'SKIP_WAITING' }]);
  assert.equal(reloads(), 0, 'kein Neuladen vor controllerchange');
  serviceWorker.changeController(waiting);
  serviceWorker.changeController(waiting);
  assert.equal(reloads(), 1);
});

test('(d2) controllerchange ohne applyUpdate lädt nicht neu (zum Beispiel durch einen anderen Tab)', () => {
  const waiting = new FakeWorker('installed');
  const registration = new FakeRegistration({ waiting });
  const { serviceWorker, reloads } = setup({ registration, controller: new FakeWorker('activated') });
  serviceWorker.changeController(waiting);
  assert.equal(reloads(), 0);
});

test('(e) checkNow ruft registration.update und schluckt Fehler (offline)', async () => {
  const registration = new FakeRegistration({
    update: async () => {
      throw new TypeError('Failed to fetch');
    },
  });
  const { updater } = setup({ registration, controller: new FakeWorker('activated') });
  await updater.checkNow();
  assert.equal(registration.updateCalls, 1);
});

test('(e2) checkNow schluckt auch synchrone Fehler von update()', async () => {
  const registration = new FakeRegistration();
  registration.update = () => {
    throw new Error('InvalidStateError');
  };
  const { updater } = setup({ registration, controller: new FakeWorker('activated') });
  await assert.doesNotReject(updater.checkNow());
});

test('(f) nach checkNow wartender Worker mit Controller: Hinweis', async () => {
  const registration = new FakeRegistration();
  const neu = new FakeWorker('installed');
  registration._update = async () => {
    registration.waiting = neu;
  };
  const { updater, hinweise } = setup({ registration, controller: new FakeWorker('activated') });
  assert.equal(hinweise.length, 0);
  await updater.checkNow();
  assert.equal(hinweise.length, 1);
});
