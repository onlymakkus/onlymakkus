// Räume für mehrere Spieler, sternförmig: Alle Gäste hängen am Host, nur der
// kennt den ganzen Spielstand. Erst direkt über PeerJS (WebRTC), sonst über den
// Ausweichweg aus relay.js. Enthält nichts Spielspezifisches.
//
// send() kommt in beide Richtungen garantiert und in Reihenfolge an: Nachrichten
// sind durchnummeriert, nach einem Abbruch wird Fehlendes nachgeliefert.
import { Peer } from 'peerjs';
import { Relay } from './relay.js';

const BEAT = 2500;
const TIMEOUT = { direct: 9000, relay: 18000 };
const RELAY_DELAY = 3000; // so lange hat die Direktverbindung Vorrang
const DIAL_LIMIT = 11000;
const RETRY = 2500;
// Die TURN-Server aus der PeerJS-Voreinstellung sind abgeschaltet, daher nur STUN.
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const DIGITS = 4;

const env = import.meta.env ?? {};
// Eigener Vermittlungsserver optional über .env (siehe README), sonst PeerJS-Cloud.
const server = env.VITE_PEER_HOST
  ? { host: env.VITE_PEER_HOST, port: Number(env.VITE_PEER_PORT || 443), path: env.VITE_PEER_PATH || '/', secure: env.VITE_PEER_HOST !== 'localhost' }
  : {};

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
const randomDigits = () => String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000));

/** „uno 4829“, „UNO-4829“ oder „4829“ → „UNO-4829“, sonst '' */
export function cleanCode(text, prefix) {
  const digits = String(text ?? '').replace(/\D/g, '').slice(0, DIGITS);
  return digits.length === DIGITS ? `${prefix}-${digits}` : '';
}

export function roomLink(code) {
  const u = new URL(location.href);
  u.search = '';
  u.hash = '';
  u.searchParams.set('join', code);
  return u.href;
}

/** Nummerierter Strom in beide Richtungen */
class Stream {
  constructor() {
    this.sent = [];
    this.next = 1;
    this.got = 0;
    this.early = new Map(); // kam vor einer Lücke an
    this.asked = 0;
  }
  push(d) {
    const m = { k: 'm', s: this.next++, d };
    this.sent.push(m);
    return m;
  }
  after(n) { return this.sent.filter((m) => m.s > n); }
  acked(n) { this.sent = this.after(n); }
}

/** Gemeinsames von Host und Gast: Vermittler, Aufwachen, Takt */
class Endpoint {
  constructor(emit) {
    this.emit = (...a) => { if (!this.closed) emit(...a); };
    this.run = randomId();
    this.onVisible = () => document.visibilityState === 'visible' && this.wake();
    document.addEventListener('visibilitychange', this.onVisible);
    addEventListener('online', this.onVisible);
    // Beim Neuladen auflegen, damit die Gegenseite nicht auf den Zeitablauf wartet.
    // Direkte Leitungen des Hosts nicht: Der Gast wählte sonst neu, bevor der Host
    // wieder angemeldet ist, und hinge bis zum Zeitablauf. Der Browser trennt sie selbst.
    this.onHide = () => {
      for (const c of this.conns) {
        if (c.relay) c.hangUp();
        else if (!this.members) c.close();
      }
    };
    addEventListener('pagehide', this.onHide);
    this.timer = setInterval(() => this.beat(), BEAT);
  }

  openPeer(id) {
    this.peer?.destroy();
    const peer = new Peer(id, { debug: 0, config: ICE, ...server });
    this.peer = peer;
    const mine = (fn) => (...a) => { if (!this.closed && this.peer === peer) fn(...a); };
    peer.on('open', mine(() => this.peerOpen()));
    peer.on('connection', mine((conn) => this.incoming?.(conn)));
    // Handys kappen die Vermittlung, sobald man z. B. zu WhatsApp wechselt.
    peer.on('disconnected', mine(() => { this.lostBroker = true; }));
    peer.on('error', mine((err) => {
      if (err.type === 'browser-incompatible') this.lostBroker = false;
      else if (err.type === 'unavailable-id') this.idTaken?.();
      else if (err.type === 'peer-unavailable') this.noAnswer?.();
      else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) {
        this.lostBroker = true;
        this.noBroker?.();
      }
      this.giveUpSoon();
    }));
  }

  /** Erst melden, wenn nach einer Schonfrist beide Wege tot sind. */
  giveUpSoon() {
    this.giveUp ??= setTimeout(() => {
      this.giveUp = null;
      if (!this.busy && !this.announced && !this.hostRun && !this.relay.ready && !this.peer.open) this.emit('error', globalThis.RTCPeerConnection ? 'network' : 'unsupported');
    }, 9000);
  }

  wake() {
    if (this.closed) return;
    this.relay.wake();
    if (this.peer.destroyed) this.openPeer(this.peerId);
    else if (this.peer.disconnected) {
      this.lostBroker = false;
      try { this.peer.reconnect(); } catch { this.openPeer(this.peerId); }
    }
  }

  wire(conn) {
    conn.on('data', (d) => { if (!this.closed && d && typeof d === 'object') this.data(conn, d); });
    conn.on('close', () => { if (!this.closed) this.drop(conn); });
    conn.on('error', () => { if (!this.closed) this.drop(conn); });
  }

  /** Nummerierte Nachrichten und Herzschlag. link = { conn, stream, seen } */
  traffic(link, d, deliver) {
    const { conn, stream } = link;
    link.seen = Date.now();
    const ask = () => {
      // Höchstens zweimal pro Sekunde, sonst schaukeln sich Nachlieferungen auf.
      if (Date.now() - stream.asked < 500) return;
      stream.asked = Date.now();
      conn.send({ k: 'again', got: stream.got, have: [...stream.early.keys()] });
    };
    if (d.k === 'm') {
      if (d.s <= stream.got) return;
      stream.early.set(d.s, d.d);
      if (d.s > stream.got + 1) ask();
      while (stream.early.has(stream.got + 1)) {
        const data = stream.early.get(++stream.got);
        stream.early.delete(stream.got);
        deliver(data);
      }
    } else if (d.k === 'again') {
      for (const m of stream.after(d.got)) if (!d.have?.includes(m.s)) conn.send(m);
    } else if (d.k === 'p' || d.k === 'q') {
      stream.acked(d.got);
      if (d.s > stream.got) ask();
      // Gäste antworten nur. So hält auch ein Tab im Hintergrund die Leitung.
      if (d.k === 'p') conn.send({ k: 'q', s: stream.next - 1, got: stream.got });
    }
  }

  stale(link) { return Date.now() - link.seen > TIMEOUT[link.conn.relay ? 'relay' : 'direct']; }

  shut(conns) {
    this.closed = true;
    clearInterval(this.timer);
    clearTimeout(this.giveUp);
    document.removeEventListener('visibilitychange', this.onVisible);
    removeEventListener('online', this.onVisible);
    removeEventListener('pagehide', this.onHide);
    for (const c of conns) c.send({ k: 'bye' });
    const { peer, relay } = this;
    setTimeout(() => { peer.destroy(); relay.close(); }, conns.length ? 400 : 0);
  }
}

/**
 * Host-Ereignisse:
 *  code(code)       Raum steht, Code darf weitergegeben werden
 *  join(id, hello)  Gast ist neu da oder hat neu geladen: ganzen Stand schicken
 *  msg(id, data)
 *  down(id) / up(id) Leitung weg / wieder da, Fehlendes wird nachgeliefert
 *  leave(id)        Gast hat bewusst verlassen
 *  error(kind)      network | unsupported
 */
class HostRoom extends Endpoint {
  constructor({ game, prefix, maxGuests = 5, code, accept, emit }) {
    super(emit);
    Object.assign(this, { game, prefix, maxGuests, accept, fixed: !!code });
    this.members = new Map();
    this.banned = new Set();
    this.code = code || `${prefix}-${randomDigits()}`;
    this.#open();
  }
  get link() { return roomLink(this.code); }
  get peerId() { return `onlymakkus-${this.game}-${this.code}`; }
  get conns() { return [...this.members.values()].map((m) => m.conn).filter(Boolean); }
  get busy() { return this.conns.length > 0; }

  #open() {
    this.relay?.close();
    this.relay = new Relay({
      room: `${this.game}-${this.code}`,
      self: this.run,
      onConnection: (conn) => this.wire(conn),
      onReady: () => this.#announce(),
      onTaken: () => this.idTaken(),
    });
    this.openPeer(this.peerId);
  }
  #announce() {
    if (this.announced || this.closed) return;
    this.announced = true;
    this.emit('code', this.code);
  }
  peerOpen() { this.#announce(); }
  incoming(conn) { this.wire(conn); }

  /** Code vergeben: neu würfeln, solange ihn noch niemand kennt. */
  idTaken() {
    if (this.announced || this.fixed) { this.lostBroker = true; return; }
    this.code = `${this.prefix}-${randomDigits()}`;
    this.#open();
  }

  data(conn, d) {
    if (d.k === 'hi') return this.#hello(conn, d);
    const id = conn.member, m = this.members.get(id);
    if (m?.conn !== conn) return;
    if (d.k === 'bye') {
      this.members.delete(id);
      conn.close();
      return this.emit('leave', id);
    }
    this.traffic(m, d, (data) => this.emit('msg', id, data));
  }

  #refuse(conn, why) {
    conn.send({ k: 'no', why });
    setTimeout(() => conn.close(), 600);
  }

  #hello(conn, { id, run, host, got, hello }) {
    if (typeof id !== 'string' || !id || id.length > 64) return conn.close();
    let m = this.members.get(id);
    const why = this.banned.has(id) ? 'kicked'
      : m ? null
        : this.members.size >= this.maxGuests ? 'full' : this.accept?.(id, hello ?? {});
    if (why) return this.#refuse(conn, why);
    const resume = !!m && m.run === run && host === this.run;
    const old = m?.conn;
    if (!m) this.members.set(id, m = {});
    if (old && old !== conn) {
      m.conn = null;
      // Derselbe Platz in einem zweiten Tab: Der alte darf nicht zurückdrängeln.
      if (m.run !== run) this.#refuse(old, 'replaced');
      else old.close();
    }
    if (!resume) m.stream = new Stream();
    Object.assign(m, { conn, run, seen: Date.now() });
    conn.member = id;
    conn.send({ k: 'hi', run: this.run, resume, got: m.stream.got });
    if (resume) {
      for (const x of m.stream.after(got)) conn.send(x);
      this.emit('up', id);
    } else this.emit('join', id, hello ?? {});
  }

  drop(conn) {
    const m = this.members.get(conn.member);
    if (m?.conn !== conn) return;
    m.conn = null;
    this.emit('down', conn.member);
  }

  beat() {
    if (this.lostBroker) this.wake();
    this.tick = !this.tick;
    for (const m of this.members.values()) {
      if (!m.conn) continue;
      if (this.stale(m)) {
        const { conn } = m;
        this.drop(conn);
        conn.close();
      } else if (!m.conn.relay || this.tick) m.conn.send({ k: 'p', s: m.stream.next - 1, got: m.stream.got });
    }
  }

  send(id, data) {
    const m = this.members.get(id);
    if (!m) return;
    const x = m.stream.push(data);
    m.conn?.send(x);
  }
  /** Gast entfernen. ban: darf auch nicht wiederkommen */
  kick(id, ban = true) {
    const m = this.members.get(id);
    if (ban) this.banned.add(id);
    this.members.delete(id);
    if (m?.conn) this.#refuse(m.conn, 'kicked');
  }
  close() {
    if (!this.closed) this.shut(this.conns);
  }
}

/**
 * Gast-Ereignisse:
 *  join        verbunden, alles auf Anfang (der Host schickt den Stand)
 *  msg(data)
 *  down / up   Leitung weg / wieder da
 *  left        Host hat den Raum geschlossen
 *  searching   Raum noch nicht erreichbar, es wird weiter versucht
 *  error(kind) full | kicked | replaced | network | unsupported | Grund aus accept()
 */
class GuestRoom extends Endpoint {
  constructor({ game, code, hello, emit }) {
    super(emit);
    Object.assign(this, { game, code, hello });
    this.id = guestId(game, code);
    this.stream = new Stream();
    this.dials = [];
    this.relay = new Relay({ room: `${game}-${code}`, onReady: () => this.#dialRelay() });
    this.openPeer();
    this.#round();
  }
  get conns() { return this.conn ? [this.conn] : []; }
  get busy() { return !!this.conn; }

  // Beide Wege dürfen gleichzeitig klingeln, der erste offene gewinnt.
  #round() {
    this.started = Date.now();
    this.relayAt = this.started + (this.wasRelay ? 0 : RELAY_DELAY);
    for (const c of this.dials.splice(0)) c.close();
    this.#dialPeer();
    clearTimeout(this.later);
    this.later = setTimeout(() => this.#dialRelay(), this.relayAt - this.started);
  }
  #dialPeer() {
    if (this.conn || this.closed || !this.peer.open || this.peer.disconnected || this.dials.some((c) => !c.relay)) return;
    const conn = this.peer.connect(`onlymakkus-${this.game}-${this.code}`, { reliable: true, serialization: 'json' });
    if (conn) this.#dial(conn);
  }
  #dialRelay() {
    if (this.conn || this.closed || !this.relay.ready || Date.now() < this.relayAt || this.dials.some((c) => c.relay)) return;
    this.#dial(this.relay.connect());
  }
  #dial(conn) {
    this.dials.push(conn);
    this.wire(conn);
    conn.on('open', () => {
      if (this.closed || this.conn || !this.dials.includes(conn)) return conn.close();
      this.conn = conn;
      this.live = false;
      this.wasRelay = !!conn.relay;
      this.seen = Date.now();
      for (const c of this.dials.splice(0)) if (c !== conn) c.close();
      conn.send({ k: 'hi', id: this.id, run: this.run, host: this.hostRun, got: this.stream.got, hello: this.hello });
    });
  }
  peerOpen() { this.#dialPeer(); }
  noAnswer() {
    this.dials = this.dials.filter((c) => c.relay);
    this.noBroker();
  }
  /** Direkt geht gerade nicht: Ausweichweg ohne Schonfrist */
  noBroker() {
    this.relayAt = 0;
    this.#dialRelay();
  }

  data(conn, d) {
    if (conn !== this.conn) return;
    if (d.k === 'hi') {
      this.seen = Date.now();
      this.live = true;
      this.hostRun = d.run;
      if (d.resume) {
        for (const m of this.stream.after(d.got)) conn.send(m);
        this.emit('up');
      } else {
        this.stream = new Stream();
        this.emit('join');
      }
    } else if (d.k === 'no') {
      this.emit('error', d.why);
      this.shut([]);
    } else if (d.k === 'bye') {
      this.emit('left');
      this.shut([]);
    } else this.traffic(this, d, (data) => this.emit('msg', data));
  }

  drop(conn) {
    this.dials = this.dials.filter((c) => c !== conn);
    if (conn !== this.conn) return;
    this.conn = null;
    if (this.live) this.emit('down');
    this.live = false;
    this.#round();
  }

  wake() {
    super.wake();
    if (!this.closed && !this.conn && !this.dials.length && Date.now() - this.started > RELAY_DELAY + 1000) this.#round();
  }

  beat() {
    if (this.lostBroker) this.wake();
    if (this.conn) {
      if (this.stale(this)) {
        const { conn } = this;
        this.drop(conn);
        conn.close();
      }
    } else if (Date.now() - this.started > DIAL_LIMIT || (!this.dials.length && Date.now() - this.started > RELAY_DELAY + RETRY)) {
      this.emit('searching');
      this.#round();
    }
  }

  send(data) {
    const m = this.stream.push(data);
    if (this.live) this.conn.send(m);
  }
  close() {
    if (this.closed) return;
    clearTimeout(this.later);
    forgetGuest(this.game, this.code);
    this.shut(this.conns);
  }
}

// Schlüssel des Gasts, bleibt beim Neuladen erhalten und bringt denselben Platz zurück.
const guestKey = (game, code) => `om_${game}_gast_${code}`;
function guestId(game, code) {
  const key = guestKey(game, code);
  try {
    const known = sessionStorage.getItem(key);
    if (known) return known;
    const id = randomId();
    sessionStorage.setItem(key, id);
    return id;
  } catch { return randomId(); }
}
function forgetGuest(game, code) {
  try { sessionStorage.removeItem(guestKey(game, code)); } catch { /* privater Modus */ }
}

/** War dieser Tab schon Gast in diesem Raum (Neuladen)? */
export function wasGuest(game, code) {
  try { return !!sessionStorage.getItem(guestKey(game, code)); } catch { return false; }
}

/** @param options { game, prefix, maxGuests, code?, accept?(id, hello) → null | Grund, emit } */
export const createHost = (options) => new HostRoom(options);
/** @param options { game, prefix, code, hello, emit } */
export const joinHost = (options) => new GuestRoom(options);
