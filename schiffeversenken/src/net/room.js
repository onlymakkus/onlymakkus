// 1v1-Raum über PeerJS (WebRTC). Der Host ist unter seinem Raumcode erreichbar.
// Nachrichten sind durchnummeriert: Nach einem Verbindungsabbruch wird alles
// Fehlende nachgeliefert, die Partie läuft ohne Verlust weiter.
import { Peer } from 'peerjs';

const PREFIX = 'onlymakkus-schiffe-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne I, O, 0, 1
export const CODE_LENGTH = 5;

const BEAT = 2000;
const TIMEOUT = 9000;
const RETRY = 3000;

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
 *  msg(data)    Spielnachricht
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
    this.#open();
  }

  #resetStream() {
    this.sent = [];
    this.received = 0;
  }

  #open() {
    this.peer?.destroy();
    const peer = new Peer(this.host ? PREFIX + this.code : undefined, { debug: 0, ...serverOptions });
    this.peer = peer;
    const mine = (fn) => (...a) => { if (!this.closed && this.peer === peer) fn(...a); };

    peer.on('open', mine(() => {
      if (this.host) { this.announced = true; this.emit('code', this.code); }
      else this.#dial();
    }));
    peer.on('connection', mine((conn) => this.host && this.#accept(conn)));
    // Handys kappen die Vermittlung, sobald man z. B. zu WhatsApp wechselt.
    peer.on('disconnected', mine(() => { this.lostBroker = true; }));
    peer.on('error', mine((err) => {
      if (err.type === 'browser-incompatible') return this.emit('error', 'unsupported');
      if (err.type === 'unavailable-id') {
        // Code schon vergeben: neuen würfeln, solange ihn noch niemand kennt.
        if (this.announced) { this.lostBroker = true; return; }
        this.code = randomText(CODE_LENGTH);
        return this.#open();
      }
      if (err.type === 'peer-unavailable') {
        this.dialing = null;
        this.nextDial = Date.now() + RETRY;
        if (!this.partner) this.emit('searching');
        return;
      }
      if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) {
        this.lostBroker = true;
        if (!this.live) this.emit('error', 'network');
      }
    }));
  }

  #wake() {
    if (this.closed) return;
    if (this.peer.destroyed) {
      this.#open();
    } else if (this.peer.disconnected) {
      this.lostBroker = false;
      this.peer.reconnect();
    }
  }

  // ---------- Gast ----------
  #dial() {
    if (this.dialing || this.live || this.peer.disconnected || this.peer.destroyed) return;
    const conn = this.peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json' });
    if (!conn) return;
    this.dialing = conn;
    this.dialStart = Date.now();
    this.#wire(conn);
    conn.on('open', () => conn.send({ k: 'hi', token: this.token, got: this.received }));
  }

  // ---------- Host ----------
  #accept(conn) {
    this.#wire(conn);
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
    if (conn === this.dialing) {
      this.dialing = null;
      this.nextDial = Date.now() + RETRY;
    }
    if (conn !== this.conn) return;
    this.conn = null;
    if (this.live) {
      this.live = false;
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
      } else this.conn.send({ k: 'p' });
    } else if (!this.host) {
      if (this.dialing && Date.now() - this.dialStart > 12000) {
        const { dialing } = this;
        this.dialing = null;
        dialing.close();
        if (!this.partner) this.emit('searching');
      }
      if (!this.dialing && Date.now() > (this.nextDial ?? 0)) this.#dial();
    }
  }

  send(d) {
    const m = { k: 'm', s: this.sent.length + 1, d };
    this.sent.push(m);
    if (this.live) this.conn.send(m);
  }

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
    document.removeEventListener('visibilitychange', this.onVisible);
    removeEventListener('online', this.onVisible);
    removeEventListener('pagehide', this.onHide);
    const { peer, conn } = this;
    if (this.live) {
      try { conn.send({ k: 'bye' }); } catch { /* Leitung schon tot */ }
      setTimeout(() => peer.destroy(), 300);
    } else peer.destroy();
  }
}
