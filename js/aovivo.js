/* ==========================================================================
   SALA AO VIVO — liga o PC do anfitrião (cerimonia.html) aos PCs dos
   jurados (index.html), em tempo real, sem cadastro e sem servidor próprio.
   Usa PeerJS (WebRTC) com o servidor gratuito do PeerJS para o encontro
   inicial; depois os dados vão direto entre os navegadores.
   Para testes com servidor próprio: ?servidor=localhost:9000
   ========================================================================== */
(function () {
  const C = window.CONFIG || {};
  const params = new URLSearchParams(location.search);

  function opcoesPeer() {
    const s = params.get('servidor') || C.servidorSala || null;
    if (!s) return { debug: 0 };
    const [host, porta] = s.split(':');
    const port = +porta || 443;
    return { host, port, path: '/', secure: port === 443, debug: 0 };
  }
  const idSala = () => String(C.sala || 'pinguim-doidim-melhores-2026').replace(/[^a-zA-Z0-9-]/g, '-') + '-anfitriao';
  const enviar = (conn, msg) => { try { if (conn && conn.open) conn.send(msg); } catch (e) {} };

  /* ---------------- ANFITRIÃO (PC do admin) ---------------- */
  function anfitriao(h) {
    let peer = null, estado = {}, timer = null;
    const conexoes = new Map(); // peerId -> { conn, membro, visto }

    function status(s, extra) { h.aoStatus && h.aoStatus(s, extra); }
    function abrir() {
      clearTimeout(timer);
      if (peer) { try { peer.destroy(); } catch (e) {} }
      status('abrindo');
      peer = new Peer(idSala(), opcoesPeer());
      peer.on('open', () => status('aberta'));
      peer.on('connection', (conn) => {
        conn.on('open', () => { conexoes.set(conn.peer, { conn, membro: null, visto: Date.now() }); enviar(conn, { t: 'estado', ...estado }); });
        conn.on('data', (msg) => {
          const c = conexoes.get(conn.peer); if (!c || !msg) return;
          c.visto = Date.now();
          if (msg.t === 'ola') { c.membro = msg.membro || null; h.aoMudarSala && h.aoMudarSala(); enviar(conn, { t: 'estado', ...estado }); }
          else if (msg.t === 'voto' && c.membro) {
            const r = h.aoVoto ? h.aoVoto(c.membro, msg.cat, msg.escolha) : { ok: false };
            enviar(conn, { t: 'recebido', cat: msg.cat, escolha: msg.escolha, ok: !!(r && r.ok), motivo: r && r.motivo });
          }
        });
        const fim = () => { const c = conexoes.get(conn.peer); conexoes.delete(conn.peer); if (c && c.membro) h.aoMudarSala && h.aoMudarSala(); };
        conn.on('close', fim); conn.on('error', fim);
      });
      peer.on('disconnected', () => { status('reconectando'); try { peer.reconnect(); } catch (e) { tentar(3000); } });
      peer.on('error', (e) => {
        if (e.type === 'unavailable-id') { status('ocupada'); tentar(5000); }
        else if (e.type === 'peer-unavailable') { /* ignorar */ }
        else { status('erro', e.type); tentar(4000); }
      });
    }
    function tentar(ms) { clearTimeout(timer); timer = setTimeout(abrir, ms); }
    function transmitir(novo) {
      estado = { ...novo };
      for (const { conn } of conexoes.values()) enviar(conn, { t: 'estado', ...estado });
    }
    // quem está conectado (ping a cada 5 s; some depois de 16 s sem sinal)
    function naSala() {
      const agora = Date.now(), ids = new Set();
      for (const c of conexoes.values()) if (c.membro && agora - c.visto < 16000) ids.add(c.membro);
      return ids;
    }
    setInterval(() => { h.aoMudarSala && h.aoMudarSala(); }, 6000);
    return { abrir, transmitir, naSala, get estado() { return estado; } };
  }

  /* ---------------- JURADO (PC de quem vota) ---------------- */
  function jurado(h) {
    let peer = null, conn = null, timer = null, ping = null, vivo = true, membro = h.membro;
    function status(s) { h.aoStatus && h.aoStatus(s); }
    function agendar(ms) { clearTimeout(timer); if (vivo) timer = setTimeout(conectar, ms); }
    function conectar() {
      if (!vivo) return;
      status('conectando');
      if (!peer || peer.destroyed) {
        peer = new Peer(opcoesPeer());
        peer.on('open', ligar);
        peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
        peer.on('error', (e) => {
          if (e.type === 'peer-unavailable') { status('fechada'); agendar(5000); }
          else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { status('sem-rede'); try { peer.destroy(); } catch (x) {} peer = null; agendar(5000); }
          else { status('fechada'); agendar(5000); }
        });
      } else if (peer.open) ligar();
      else agendar(3000);
    }
    function ligar() {
      if (conn) { try { conn.close(); } catch (e) {} }
      conn = peer.connect(idSala(), { reliable: true });
      const limite = setTimeout(() => { if (!conn.open) { status('fechada'); agendar(5000); } }, 9000);
      conn.on('open', () => {
        clearTimeout(limite); status('conectado');
        enviar(conn, { t: 'ola', membro });
        clearInterval(ping); ping = setInterval(() => enviar(conn, { t: 'ping' }), 5000);
      });
      conn.on('data', (msg) => {
        if (!msg) return;
        if (msg.t === 'estado') h.aoEstado && h.aoEstado(msg);
        if (msg.t === 'recebido') h.aoRecebido && h.aoRecebido(msg);
      });
      conn.on('close', () => { clearInterval(ping); if (vivo) { status('caiu'); agendar(2500); } });
      conn.on('error', () => { clearInterval(ping); if (vivo) { status('caiu'); agendar(3500); } });
    }
    return {
      conectar,
      votar(cat, escolha) { if (conn && conn.open) { enviar(conn, { t: 'voto', cat, escolha }); return true; } return false; },
      sair() { vivo = false; clearTimeout(timer); clearInterval(ping); try { conn && conn.close(); } catch (e) {} try { peer && peer.destroy(); } catch (e) {} },
    };
  }

  window.AoVivo = { anfitriao, jurado, idSala, disponivel: () => typeof window.Peer === 'function' };
})();
