// Ausweichweg, wenn zwei Netze keine Direktverbindung zulassen (Firmennetz,
// Mobilfunk): Nachrichten laufen über einen Broadcast-Kanal von Supabase
// Realtime. Es wird nichts gespeichert, Tabellen sind nicht beteiligt.
const URL_ = 'wss://bsubsesbcxdaqofmkiqg.supabase.co/realtime/v1/websocket';
const KEY = 'sb_publishable_fA2Dca6SVp0eB8k_WuqLrw_zplTnXBU'; // öffentlicher Schlüssel, wie auf den anderen Seiten
const HEARTBEAT = 20000;
const RETRY = 3000;

/** Gegenstelle im Kanal, mit derselben Schnittstelle wie eine PeerJS-Verbindung. */
export class RelayConn {
  constructor(relay, partner) {
    this.relay = relay;
    this.partner = partner;
    this.handlers = {};
  }
  on(type, fn) { this.handlers[type] = fn; }
  send(d) { this.relay.post(this.partner, d); }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.relay.conns.delete(this.partner);
    this.handlers.close?.();
  }
}

export class Relay {
  /**
   * @param {string} code     Raumcode, zugleich Kanalname
   * @param {string} id       eigene Adresse im Kanal
   * @param {Function} [onConnection]  nur Host: unbekannter Absender meldet sich
   * @param {Function} onReady
   */
  constructor({ code, id, onConnection, onReady }) {
    Object.assign(this, { id, onConnection, onReady });
    this.topic = `realtime:tetris-${code}`;
    this.conns = new Map();
    this.ready = false;
    this.#open();
    this.timer = setInterval(() => this.#emit('phoenix', 'heartbeat', {}), HEARTBEAT);
  }

  #open() {
    clearTimeout(this.retry);
    if (this.closed) return;
    let ws;
    try { ws = new WebSocket(`${URL_}?apikey=${KEY}&vsn=1.0.0`); } catch { return; }
    this.ws = ws;
    this.ref = 0;
    ws.onopen = () => this.#emit(this.topic, 'phx_join', {
      config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: false },
    });
    ws.onmessage = (e) => { if (this.ws === ws) this.#receive(JSON.parse(e.data)); };
    ws.onclose = () => { if (this.ws === ws) this.#lost(); };
  }

  #lost() {
    this.ready = false;
    this.ws = null;
    for (const c of [...this.conns.values()]) c.close();
    if (!this.closed) this.retry = setTimeout(() => this.#open(), RETRY);
  }

  #emit(topic, event, payload) {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.ref++;
    const join = topic === this.topic ? { join_ref: '1' } : {};
    this.ws.send(JSON.stringify({ topic, event, payload, ref: String(this.ref), ...join }));
  }

  #receive({ topic, event, payload }) {
    if (topic !== this.topic) return;
    if (event === 'phx_reply' && !this.ready) {
      if (payload.status !== 'ok') return this.ws.close();
      this.ready = true;
      this.onReady();
    } else if (event === 'phx_error' || event === 'phx_close') {
      this.ws.close();
    } else if (event === 'broadcast') {
      const { from, to, d } = payload.payload ?? {};
      if (to !== this.id || !from) return;
      let conn = this.conns.get(from);
      if (!conn && this.onConnection && d?.k === 'hi') {
        conn = this.connect(from);
        this.onConnection(conn);
      }
      conn?.handlers.data?.(d);
    }
  }

  connect(partner) {
    const conn = new RelayConn(this, partner);
    this.conns.set(partner, conn);
    return conn;
  }

  post(to, d) {
    this.#emit(this.topic, 'broadcast', { type: 'broadcast', event: 'm', payload: { from: this.id, to, d } });
  }

  /** Nach dem Aufwachen des Handys sofort neu verbinden. */
  wake() {
    if (!this.ws) this.#open();
  }

  close() {
    this.closed = true;
    this.ready = false;
    clearInterval(this.timer);
    clearTimeout(this.retry);
    this.ws?.close();
  }
}
