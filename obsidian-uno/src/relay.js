// Ausweichweg, wenn ein Netz keine Direktverbindung zulässt (Firmennetz,
// Mobilfunk): Nachrichten laufen über Broadcast-Kanäle von Supabase Realtime.
// Es wird nichts gespeichert, Tabellen sind nicht beteiligt.
//
// Ein Broadcast geht an alle im Kanal. Deshalb bekommt jeder Gast einen eigenen
// Kanal, und der Inhalt ist zusätzlich verschlüsselt (ECDH + AES-GCM): Mitspieler
// können die Karten der anderen auch im Datenstrom nicht lesen.
const env = import.meta.env ?? {};
const URL_ = env.VITE_RELAY_URL || 'wss://bsubsesbcxdaqofmkiqg.supabase.co/realtime/v1/websocket';
const KEY = 'sb_publishable_fA2Dca6SVp0eB8k_WuqLrw_zplTnXBU'; // öffentlicher Schlüssel, wie auf den anderen Seiten
const HEARTBEAT = 20000;
const RETRY = 3000;
const KNOCK = 2500;
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };

const toText = (buf) => btoa(Array.from(new Uint8Array(buf), (b) => String.fromCharCode(b)).join(''));
const toBytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Eine WebSocket-Leitung zu Supabase, darauf beliebig viele Kanäle. */
class Socket {
  constructor({ onOpen, onClose }) {
    Object.assign(this, { onOpen, onClose });
    this.channels = new Map();
    this.ref = 0;
    this.#open();
    this.timer = setInterval(() => this.emit('phoenix', 'heartbeat', {}), HEARTBEAT);
  }

  #open() {
    clearTimeout(this.retry);
    if (this.closed) return;
    let ws;
    try { ws = new WebSocket(`${URL_}?apikey=${KEY}&vsn=1.0.0`); } catch { return; }
    this.ws = ws;
    ws.onopen = () => { if (this.ws === ws) this.onOpen(); };
    ws.onmessage = (e) => { if (this.ws === ws) this.#receive(JSON.parse(e.data)); };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.onClose();
      const old = [...this.channels.values()];
      this.channels.clear();
      for (const c of old) c.onLost?.();
      if (!this.closed) this.retry = setTimeout(() => this.#open(), RETRY);
    };
  }

  emit(topic, event, payload, join) {
    if (this.ws?.readyState !== WebSocket.OPEN) return null;
    const ref = String(++this.ref);
    this.ws.send(JSON.stringify({ topic, event, payload, ref, join_ref: join === true ? ref : join }));
    return ref;
  }

  join(name, { onMessage, onReady, onLost }) {
    const topic = `realtime:${name}`;
    const channel = {
      onMessage, onReady, onLost, ready: false,
      send: (d) => this.emit(topic, 'broadcast', { type: 'broadcast', event: 'm', payload: d }, channel.ref),
      leave: () => {
        if (this.channels.get(topic) !== channel) return;
        this.channels.delete(topic);
        this.emit(topic, 'phx_leave', {}, channel.ref);
      },
    };
    this.channels.set(topic, channel);
    channel.ref = this.emit(topic, 'phx_join', {
      config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: false },
    }, true);
    return channel;
  }

  #receive({ topic, event, payload, ref }) {
    const channel = this.channels.get(topic);
    if (!channel) return;
    if (event === 'phx_reply' && ref === channel.ref && !channel.ready) {
      if (payload.status !== 'ok') return this.ws.close();
      channel.ready = true;
      channel.onReady?.();
    } else if (event === 'phx_error' || event === 'phx_close') {
      this.channels.delete(topic);
      channel.onLost?.();
    } else if (event === 'broadcast') {
      channel.onMessage(payload.payload ?? {});
    }
  }

  wake() { if (!this.ws) this.#open(); }

  close() {
    this.closed = true;
    clearInterval(this.timer);
    clearTimeout(this.retry);
    this.ws?.close();
  }
}

/** Verschlüsselte Leitung, mit derselben Schnittstelle wie eine PeerJS-Verbindung. */
export class RelayConn {
  relay = true;
  #handlers = {};
  #out = Promise.resolve();
  #in = Promise.resolve();

  /** @param {Promise<CryptoKey>} key */
  attach(channel, key) {
    this.channel = channel;
    this.key = key;
    key.then(() => !this.closed && this.#handlers.open?.(), () => this.close());
  }
  on(type, fn) { this.#handlers[type] = fn; }

  // Verschlüsseln läuft asynchron. Die Ketten halten die Reihenfolge ein.
  send(d) {
    this.#out = this.#out.then(async () => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await this.key, new TextEncoder().encode(JSON.stringify(d)));
      this.channel.send({ iv: toText(iv), body: toText(body) });
    }).catch(() => {});
  }
  receive({ k, iv, body }) {
    if (k === 'end') return this.close();
    if (!this.key || !iv) return;
    this.#in = this.#in.then(async () => {
      const text = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: toBytes(iv) }, await this.key, toBytes(body));
      if (!this.closed) this.#handlers.data?.(JSON.parse(new TextDecoder().decode(text)));
    }).catch(() => { /* Fremdes im Kanal */ });
  }
  /** Sofort auflegen, ohne auf die Kette zu warten: Die Seite wird gerade geschlossen. */
  hangUp() { this.channel?.send({ k: 'end' }); }
  close() {
    if (this.closed) return;
    this.closed = true;
    // Was noch in der Kette steckt (z. B. „bye“), soll vorher raus.
    this.#out.then(() => this.channel?.leave());
    this.onClose?.();
    this.#handlers.close?.();
  }
}

export class Relay {
  /**
   * @param {string} room            Kanalname des Raums
   * @param {string} [self]          nur Host: Kennung dieses Hosts
   * @param {Function} [onConnection] nur Host: ein Gast steht in der Leitung
   * @param {Function} [onReady]
   * @param {Function} [onTaken]     nur Host: den Raum gibt es schon
   */
  constructor({ room, self, onConnection, onReady, onTaken }) {
    Object.assign(this, { room, self, onConnection, onReady, onTaken });
    this.ready = false;
    this.conns = new Map();
    if (!globalThis.crypto?.subtle) return; // nur über https verfügbar
    this.keys = crypto.subtle.generateKey(CURVE, false, ['deriveKey']);
    this.pub = this.keys.then(async (k) => toText(await crypto.subtle.exportKey('raw', k.publicKey)));
    this.socket = new Socket({
      onOpen: () => (self ? this.#openRoom() : this.#setReady()),
      onClose: () => { this.ready = false; },
    });
  }

  #setReady() {
    this.ready = true;
    this.onReady?.();
  }

  async #derive(pub) {
    const other = await crypto.subtle.importKey('raw', toBytes(pub), CURVE, false, []);
    return crypto.subtle.deriveKey({ name: 'ECDH', public: other }, (await this.keys).privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  // ---------- Host ----------
  #openRoom() {
    const lobby = this.socket.join(this.room, {
      onLost: () => { lobby.ready = this.ready = false; if (this.socket.ws) this.socket.ws.close(); },
      onReady: () => {
        lobby.send({ k: 'who', from: this.self });
        setTimeout(() => { if (lobby.ready && !this.ready) this.#setReady(); }, 800);
      },
      onMessage: (m) => {
        if (m.k === 'who' && m.from !== this.self && this.ready) lobby.send({ k: 'taken', to: m.from });
        else if (m.k === 'taken' && m.to === this.self && !this.ready) this.onTaken?.();
        else if (m.k === 'knock' && typeof m.id === 'string') this.#knock(m);
      },
    });
  }

  #knock({ id, pub }) {
    const known = this.conns.get(id);
    if (known) return known.answer?.(); // Antwort ging verloren
    const conn = new RelayConn();
    this.conns.set(id, conn);
    conn.onClose = () => this.conns.delete(id);
    const channel = this.socket.join(`${this.room}-${id}`, {
      onMessage: (m) => conn.receive(m),
      onLost: () => conn.close(),
      onReady: () => {
        conn.answer = async () => channel.send({ k: 'key', pub: await this.pub });
        this.onConnection(conn);
        conn.attach(channel, this.#derive(pub));
        conn.answer();
      },
    });
  }

  // ---------- Gast ----------
  connect() {
    const conn = new RelayConn();
    // Zufällige Kennung statt des Gast-Schlüssels: Der Raumkanal ist für alle lesbar.
    const id = crypto.randomUUID();
    let knock, lobby;
    const done = () => { clearInterval(knock); lobby?.leave(); };
    conn.onClose = done;
    const channel = this.socket.join(`${this.room}-${id}`, {
      onLost: () => conn.close(),
      onMessage: (m) => {
        if (m.k !== 'key') return conn.receive(m);
        if (conn.key) return;
        done();
        conn.attach(channel, this.#derive(m.pub));
      },
      onReady: async () => {
        const pub = await this.pub;
        if (conn.closed) return;
        lobby = this.socket.join(this.room, {
          onMessage: () => {},
          onReady: () => {
            const call = () => lobby.send({ k: 'knock', id, pub });
            call();
            knock = setInterval(call, KNOCK);
          },
        });
      },
    });
    conn.channel = channel;
    return conn;
  }

  wake() { this.socket?.wake(); }

  close() {
    this.closed = true;
    this.ready = false;
    this.socket?.close();
  }
}
