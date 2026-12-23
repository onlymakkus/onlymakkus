// 1v1-Raum über PeerJS (WebRTC). Der Host ist unter seinem Raumcode erreichbar.
// Nachrichten sind durchnummeriert: Nach einem Verbindungsabbruch wird alles
// Fehlende nachgeliefert, die Partie läuft ohne Verlust weiter.
// Kommt keine Direktverbindung zustande, übernimmt der Ausweichweg aus relay.js.
import { Peer } from 'peerjs';
import { Relay, RelayConn } from './relay.js';

const PREFIX = 'onlymakkus-tetris-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne I, O, 0, 1
export const CODE_LENGTH = 5;

const BEAT = 2000;
const TIMEOUT = 9000;
const RETRY = 3000;
const DIAL_LIMIT = { direct: 5000, relay: 4000 };
// Die TURN-Server aus der PeerJS-Voreinstellung sind abgeschaltet, daher nur STUN.
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

export const cleanCode = (s) =>
  String(s ?? '').toUpperCase().split('').filter((c) => ALPHABET.includes(c)).join('').slice(0, CODE_LENGTH);

const randomText = (n) =>
  Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPHABET[b % ALPHABET.length]).join('');

// Eigener Vermittlungsserver optional über .env (siehe README), sonst PeerJS-Cloud.
const { VITE_PEER_HOST, VITE_PEER_PORT, VITE_PEER_PATH } = import.meta.env;
const serverOptions = VITE_PEER_HOST
  ? { host: VITE_PEER_HOST, port: Number(VITE_PEER_PORT || 443), path: VITE_PEER_PATH || '/', secure: VITE_PEER_HOST !== 'localhost' }
  : {};

/**
 * emit-Ereignisse:
 *  code(code)   Raum ist beim Vermittler angemeldet (Host)
 *  join         (neuer) Gegner verbunden, alles auf Anfang
 *  msg(data)    Spielnachricht, kommt garantiert und in Reihenfolge an
 *  cast(data)   flüchtiger Zwischenstand, darf verloren gehen
 *  down / up    Verbindung weg / wieder da
 *  left         Gegner hat bewusst verlassen
 *  searching    Raum noch nicht erreichbar, es wird weiter versucht (Gast)
 *  error(kind)  full | network | unsupported
 */
export class Room {
  constructor({ code, emit }) {
    this.host = !code;
    this.code = code || randomText(CODE_LENGTH);
    this.emit = emit;
    this.token = randomText(12);
    this.partner = null;
    this.#resetStream();
    this.live = false;

    this.onVisible = () => document.visibilityState === 'visible' && this.#wake();
    this.onHide = () => this.close();
    document.addEventListener('visibilitychange', this.onVisible);
    addEventListener('online', this.onVisible);
    addEventListener('pagehide', this.onHide);
    this.timer = setInterval(() => this.#beat(), BEAT);
    this.via = 'direct';
    this.fails = 0;
    this.nextDial = Date.now() + 4000; // so lange hat die Vermittlung Vorrang
    this.#open();
    this.#openRelay();
  }

  #resetStream() {
    this.sent = [];
    this.received = 0;
  }

  #openRelay() {
    this.relay?.close();
    this.relay = new Relay({
      code: this.code,
      id: this.host ? 'host' : this.token,
      onConnection: this.host ? (conn) => this.#wire(conn) : null,
      onReady: () => this.host && this.#announce(),
    });
  }

  #announce() {
    if (this.announced || this.closed) return;
    this.announced = true;
    this.emit('code', this.code);
  }

  #open() {
    this.peer?.destroy();
    const peer = new Peer(this.host ? PREFIX + this.code : undefined, { debug: 0, config: ICE, ...serverOptions });
    this.peer = peer;
    const mine = (fn) => (...a) => { if (!this.closed && this.peer === peer) fn(...a); };

    peer.on('open', mine(() => {
      if (this.host) this.#announce();
      else this.#dial();
    }));
    peer.on('connection', mine((conn) => this.host && this.#wire(conn)));
    // Handys kappen die Vermittlung, sobald man z. B. zu WhatsApp wechselt.
    peer.on('disconnected', mine(() => { this.lostBroker = true; }));
    peer.on('error', mine((err) => {
      if (err.type === 'browser-incompatible') return this.emit('error', 'unsupported');
      if (err.type === 'unavailable-id') {
        // Code schon vergeben: neuen würfeln, solange ihn noch niemand kennt.
        if (this.announced) { this.lostBroker = true; return; }
        this.code = randomText(CODE_LENGTH);
        this.#open();
        return this.#openRelay();
      }
      if (err.type === 'peer-unavailable') {
        if (this.dialing && this.via === 'direct') this.#failed();
        return;
      }
      if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) {
        this.lostBroker = true;
        // Blockt ein Netz nur die Vermittlung, kommt dieser Fehler oft, bevor der
        // Ausweichweg steht. Darum erst nach einer Schonfrist aufgeben.
        this.giveUp ??= setTimeout(() => {
          this.giveUp = null;
          if (!this.closed && !this.live && !this.relay.ready && !this.peer.open) this.emit('error', 'network');
        }, 7000);
      }
    }));
  }

  #wake() {
    if (this.closed) return;
    this.relay.wake();
    if (this.peer.destroyed) {
      this.#open();
    } else if (this.peer.disconnected) {
      this.lostBroker = false;
      this.peer.reconnect();
    }
  }

  // ---------- Gast ----------
  #dial() {
    if (this.dialing || this.live) return;
    const direct = this.peer.open && !this.peer.disconnected;
    if (this.via === 'direct' && !direct) this.via = 'relay';
    if (this.via === 'relay' && !this.relay.ready) {
      // Lief die Partie schon hierüber, kommt der Kanal meist gleich wieder.
      if (this.partner && Date.now() - this.downAt < 6000) return;
      this.via = 'direct';
      if (!direct) return; // beide Wege noch nicht bereit
    }
    const hello = { k: 'hi', token: this.token, got: this.received };
    let conn;
    if (this.via === 'direct') {
      conn = this.peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json' });
      if (!conn) return;
      conn.on('open', () => { if (this.dialing === conn) conn.send(hello); });
    } else conn = this.relay.connect('host');
    this.dialing = conn;
    this.dialStart = Date.now();
    this.#wire(conn);
    if (this.via === 'relay') conn.send(hello);
  }

  /** Versuch gescheitert: beim nächsten Mal den anderen Weg nehmen. */
  #failed() {
    const { dialing } = this;
    this.dialing = null;
    this.via = this.via === 'direct' ? 'relay' : 'direct';
    this.fails++;
    // Erst wenn beide Wege durch sind, kurz warten
    this.nextDial = Date.now() + (this.fails % 2 ? 0 : RETRY);
    dialing?.close();
    if (!this.partner && this.fails > 1) this.emit('searching');
    this.#dialSoon();
  }

  #dialSoon() {
    setTimeout(() => { if (!this.closed && Date.now() >= this.nextDial) this.#dial(); }, 50);
  }

  #wire(conn) {
    conn.on('data', (d) => { if (!this.closed) this.#data(conn, d); });
    conn.on('close', () => { if (!this.closed) this.#drop(conn); });
    conn.on('error', () => { if (!this.closed) this.#drop(conn); });
  }

  #data(conn, d) {
    if (d?.k === 'hi') return this.#hello(conn, d);
    if (d?.k === 'full') {
      this.dialing = null;
      this.close();
      return this.emit('error', 'full');
    }
    if (conn !== this.conn) return;
    this.seen = Date.now();
    if (d.k === 'c') return this.emit('cast', d.d);
    // Lücke im Strom: Leitung neu aufbauen, dabei wird alles Fehlende nachgeliefert.
    if ((d.k === 'm' && d.s > this.received + 1) || (d.k === 'p' && d.s > this.received)) return conn.close();
    if (d.k === 'm' && d.s === this.received + 1) {
      this.received++;
      this.emit('msg', d.d);
    } else if (d.k === 'bye') {
      this.#gone();
    }
  }

  #hello(conn, { token, got }) {
    const known = token === this.partner;
    if (this.host && !known && this.live) {
      conn.send({ k: 'full' });
      setTimeout(() => conn.close(), 500);
      return;
    }
    const old = this.conn;
    this.conn = conn;
    this.dialing = null;
    if (old && old !== conn) old.close();
    if (!known) {
      this.partner = token;
      this.#resetStream();
      got = 0;
    }
    this.live = true;
    this.seen = Date.now();
    if (this.host) conn.send({ k: 'hi', token: this.token, got: this.received });
    for (const m of this.sent) if (m.s > got) conn.send(m);
    this.emit(known ? 'up' : 'join');
  }

  #drop(conn) {
    if (conn === this.dialing) this.#failed();
    if (conn !== this.conn) return;
    this.conn = null;
    if (this.live) {
      this.live = false;
      this.nextDial = 0;
      this.downAt = Date.now();
      this.emit('down');
    }
  }

  #gone() {
    const { conn } = this;
    this.conn = null;
    this.live = false;
    this.partner = null;
    conn?.close();
    this.emit('left');
    if (!this.host) this.close();
  }

  #beat() {
    if (this.closed) return;
    if (this.lostBroker) this.#wake();
    if (this.live) {
      if (Date.now() - this.seen > TIMEOUT) {
        const { conn } = this;
        this.#drop(conn);
        conn.close();
      } else this.conn.send({ k: 'p', s: this.sent.length });
    } else if (!this.host) {
      if (this.dialing && Date.now() - this.dialStart > DIAL_LIMIT[this.via]) this.#failed();
      else if (!this.dialing && Date.now() >= this.nextDial) this.#dial();
    }
  }

  send(d) {
    const m = { k: 'm', s: this.sent.length + 1, d };
    this.sent.push(m);
    if (this.live) this.conn.send(m);
  }

  /** Zwischenstand senden, ohne ihn zum Nachliefern aufzuheben. */
  cast(d) {
    if (this.live) this.conn.send({ k: 'c', d });
  }

  /** Läuft die Partie direkt? Der Ausweichweg verträgt nur wenige Nachrichten pro Sekunde. */
  get direct() { return !(this.conn instanceof RelayConn); }

  get link() {
    const u = new URL(location.href);
    u.search = '';
    u.hash = '';
    u.searchParams.set('join', this.code);
    return u.href;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    clearTimeout(this.giveUp);
    document.removeEventListener('visibilitychange', this.onVisible);
    removeEventListener('online', this.onVisible);
    removeEventListener('pagehide', this.onHide);
    const { peer, conn, relay } = this;
    if (this.live) {
      try { conn.send({ k: 'bye' }); } catch { /* Leitung schon tot */ }
      setTimeout(() => { peer.destroy(); relay.close(); }, 300);
    } else { peer.destroy(); relay.close(); }
  }
}
