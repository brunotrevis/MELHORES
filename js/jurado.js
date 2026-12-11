/* ==========================================================================
   VOTAÇÃO AO VIVO — tela de quem vota (index.html, aba Votação)
   O jurado escolhe o próprio cartão, entra na sala do anfitrião e vota
   quando a categoria é liberada. Ninguém vê em quem cada um votou.
   ========================================================================== */
(function () {
  const D = window.DADOS, C = window.CONFIG || {};
  const { $, $$, esc, ic, membro, adesivo, cartaoMembro, cartaoOpcao, indicados, nomeEscolha } = window.UI;
  const { Som, carimbo, confete, aviso } = window.FX;
  const LS = window.Backend.LS;
  const CATS = D.categorias, TOTAL = CATS.length, ano = D.evento.ano;
  const lista = (a) => a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1];
  const categoria = (id) => CATS.find((c) => c.id === id);
  const host = () => (membro(C.anfitriao) || {}).nick || 'o anfitrião';

  const euSalvo = LS.get('pd26:eu', null);
  const S = { eu: window.UI.ativos().some((m) => m.id === euSalvo) ? euSalvo : null, cliente: null, status: 'parado', estado: null, escolha: {}, enviado: {}, festa: {}, celularMesmoAssim: false, chave: null };
  const ativo = () => document.body.dataset.etapa === 'aovivo';
  const ehCelular = () => window.matchMedia('(max-width: 820px)').matches;
  const conectado = () => S.status === 'conectado' && S.estado;

  function iniciarCliente() {
    if (S.cliente || !S.eu) return;
    if (!window.AoVivo || !window.AoVivo.disponivel()) { S.status = 'sem-lib'; return; }
    S.cliente = window.AoVivo.jurado({
      membro: S.eu,
      aoStatus: (s) => { S.status = s; if (ativo()) pintar(); },
      aoEstado: (e) => { const antes = S.estado; S.estado = e; efeitos(antes, e); if (ativo()) pintar(); },
      aoRecebido: (r) => {
        if (r.ok) { S.enviado[r.cat] = r.escolha; if (ativo()) { carimbo('Voto enviado', $('#etapa-aovivo .jv')); pintar(true); } }
        else aviso(r.motivo === 'fechada' ? 'A votação desta categoria já foi encerrada.' : r.motivo === 'si-mesmo' ? 'Não vale votar em si mesmo.' : 'O voto não foi aceito. Tente de novo.');
      },
    });
    S.cliente.conectar();
  }

  function efeitos(antes, e) {
    if (!ativo()) return;
    if (e.fase === 'votando' && (!antes || antes.fase !== 'votando' || antes.cat !== e.cat)) Som.tocar('whoosh');
    if (e.fase === 'revelado' && e.vencedores && e.vencedores.length && !S.festa[e.cat]) {
      S.festa[e.cat] = true; setTimeout(() => { Som.tocar('fanfarra'); confete({ y: 0.35 }); }, 250);
    }
    if (e.fase === 'imperador' && !S.festa._imp) {
      S.festa._imp = true; setTimeout(() => { Som.tocar('fanfarra'); confete({ y: 0.3, quantidade: 200 }); }, 300);
    }
  }

  const coroa = () => `<svg viewBox="-4 -6 72 62" aria-hidden="true"><path d="M2 50 L0 12 L16 28 L32 0 L48 28 L64 12 L62 50 Z" fill="url(#tr-ouro-v)" stroke="#6b4508" stroke-width="1.5" stroke-linejoin="round"/>
    <rect x="1" y="42" width="62" height="10" rx="1.5" fill="url(#tr-ouro-h)" stroke="#6b4508"/><circle cx="32" cy="47" r="3.6" fill="#22c35a"/>
    <circle cx="15" cy="47" r="2.6" fill="#1e8cf0"/><circle cx="49" cy="47" r="2.6" fill="#1e8cf0"/>
    <circle cx="0" cy="12" r="3.2" fill="#fff3c9"/><circle cx="32" cy="0" r="3.6" fill="#fff3c9"/><circle cx="64" cy="12" r="3.2" fill="#fff3c9"/></svg>`;

  /* ---------------- telas ---------------- */
  function listaCategorias() {
    return `<h2 class="embreve__sub">As categorias de ${ano}</h2>
      <div class="revisao embreve__lista">${CATS.map((c) => `<div class="revisao__item"><span class="revisao__emblema">${Trofeu.emblema(c)}</span><span class="revisao__texto"><b>${esc(c.nome)}</b>${c.texto ? `<small>${esc(c.texto)}</small>` : ''}</span></div>`).join('')}</div>`;
  }
  function eu() { return membro(S.eu); }
  function seloEu() {
    const m = eu(); if (!m) return '';
    return `<p class="jv__eu"><img src="${esc(m.recorte || m.foto)}" alt="">Votando como <b>${esc(m.nick)}</b> <button class="link" data-jv="trocar-eu">Não é você?</button></p>`;
  }
  function cabecaCategoria(cat, extra = '') {
    return `<div class="c-cabeca jv__cabeca">
      <div class="c-cabeca__trofeu trofeu-palco trofeu-palco--flutua">${Trofeu.svg(cat, { atraso: 0.4 })}</div>
      <div>${adesivo(cat.nome, 'c-cabeca__nome', 'h1')}${cat.texto ? `<p class="categoria__texto">${esc(cat.texto)}</p>` : ''}${extra}</div>
    </div>`;
  }
  function tile(cat, o, sel) {
    const autores = (o.autor ? (Array.isArray(o.autor) ? o.autor : [o.autor]) : []).map(membro).filter(Boolean);
    const midia = o.audio ? window.UI.player(o.audio, o.onda, { rotulo: o.titulo })
      : o.video ? `<span class="tile__video" data-video="${esc(o.video)}" role="button" tabindex="0" aria-label="Assistir ${esc(o.titulo)}">${ic('video-play', 'fill="currentColor" stroke="none"')}</span>` : '';
    return `<button type="button" class="tile tile--jv" data-id="${esc(o.id)}" aria-pressed="${sel ? 'true' : 'false'}">
      <span class="tile__titulo">${esc(o.titulo)}</span>
      ${autores.length ? `<span class="tile__autores">${autores.map((a) => `<img src="${esc(a.recorte || a.foto)}" alt="" title="${esc(a.nick)}">`).join('')}</span>` : ''}
      ${midia}
      <span class="cartao__selo" aria-hidden="true">${ic('check')}</span>
    </button>`;
  }
  function gradeIndicados(cat, clicavel) {
    const sel = S.escolha[cat.id] || S.enviado[cat.id];
    const ind = indicados(cat, C.votoEmSiMesmo === false ? S.eu : null);
    const itens = cat.tipo === 'opcoes' ? ind.map((o) => tile(cat, o, sel === o.id)).join('') : ind.map((m) => cartaoMembro(m, { semNome: true, selecionado: sel === m.id })).join('');
    return `<div class="c-indicados ${cat.tipo === 'opcoes' ? 'c-indicados--tiles' : ''} ${clicavel ? 'votando' : 'bloqueado'}" id="jv-grade">${itens}</div>`;
  }

  function vistaAtual() {
    if (ehCelular() && !S.celularMesmoAssim) return 'celular';
    if (!S.eu) return 'quem';
    if (!conectado()) return 'lobby';
    const e = S.estado;
    if (['preparando', 'votando', 'apurando', 'revelado'].includes(e.fase) && categoria(e.cat)) return `cat:${e.cat}:${e.fase}`;
    if (e.fase === 'imperador') return 'imperador';
    if (e.fase === 'final') return 'final';
    return 'aguardando';
  }

  function pintar(forcar) {
    const sec = $('#etapa-aovivo'); if (!sec) return;
    const v = vistaAtual();
    if (!forcar && v === S.chave && v.endsWith(':votando')) { atualizarBarra(); return; }
    if (!forcar && v === S.chave && v === 'lobby') { atualizarLobby(); return; }
    S.chave = v;
    const e = S.estado || {};
    let corpo = '';
    if (v === 'celular') {
      corpo = `<div class="jv jv--centro entra">
        ${adesivo('A votação é pelo computador', 'titulo-etapa', 'h1')}
        <p class="embreve__texto">A votação acontece ao vivo, na call, e cada um vota pelo computador. Pelo celular, dá para ver a prévia e as categorias.</p>
        <p><button class="link" data-jv="celular">Votar pelo celular mesmo assim</button></p>
      </div>${listaCategorias()}`;
    } else if (v === 'quem') {
      corpo = `<div class="jv jv--centro entra">
        ${adesivo('Quem é você?', 'titulo-etapa', 'h1')}
        <p class="embreve__texto">Escolha seu cartão para entrar na votação ao vivo. Ninguém vê em quem você votou, nem quem está conduzindo.</p>
        <div class="quem jv__quem" id="jv-quem">${window.UI.ativos().map((m) => cartaoMembro(m, { semNome: true })).join('')}</div>
      </div>`;
    } else if (v === 'lobby') {
      corpo = `<div class="jv entra">
        <div class="embreve__topo">
          <div class="embreve__trofeu trofeu-palco trofeu-palco--flutua">${Trofeu.supremo(D.premioSupremo.nome)}</div>
          <div>
            ${adesivo('A votação é ao vivo', 'titulo-etapa', 'h1')}
            <p class="embreve__texto">As ${TOTAL} categorias são votadas na call, uma de cada vez. Quando ${esc(host())} abrir a sala, esta tela entra sozinha. Pode deixar aberta.</p>
            <p class="jv__status" id="jv-status"></p>
            ${seloEu()}
          </div>
        </div>
      </div>${listaCategorias()}`;
    } else if (v === 'aguardando' || v === 'final') {
      corpo = `<div class="jv jv--centro entra">
        <div class="embreve__trofeu trofeu-palco trofeu-palco--flutua" style="max-width:220px;margin:0 auto">${Trofeu.supremo(D.premioSupremo.nome)}</div>
        ${adesivo(v === 'final' ? `Hora do ${D.premioSupremo.nome}` : 'Você está na sala', 'titulo-etapa', 'h1')}
        <p class="embreve__texto">${v === 'final' ? 'Todas as categorias foram reveladas. Olhe a tela da transmissão: a corrida dos troféus vai coroar o vencedor.' : `Aguarde ${esc(host())} liberar a votação da próxima categoria.`}</p>
        ${seloEu()}
      </div>`;
    } else if (v === 'imperador') {
      const ms = (e.imperador || []).map(membro).filter(Boolean);
      corpo = `<div class="jv jv--centro entra">
        ${adesivo(`${D.premioSupremo.nome} ${ano}`, 'titulo-etapa', 'h1')}
        <div class="jv__vencedores">${ms.map((m) => `<div class="coroado">${cartaoMembro(m, { selecionado: true })}<span class="coroado__coroa">${coroa()}</span></div>`).join('')}<div class="trofeu-palco jv__trofeu">${Trofeu.supremo(D.premioSupremo.nome)}</div></div>
        <h2 class="revelacao__nome">${adesivo(lista(ms.map((m) => m.nick)), 'adesivo--ouro')}</h2>
        ${e.trofeus != null ? `<p class="revelacao__sub">${e.trofeus} ${e.trofeus === 1 ? 'troféu' : 'troféus'} na noite.</p>` : ''}
      </div>`;
    } else {
      const [, catId, fase] = v.split(':'); const cat = categoria(catId);
      const prog = `<p class="jv__progresso">Categoria ${(e.idx || 0) + 1} de ${TOTAL}</p>`;
      if (fase === 'preparando') {
        corpo = `<div class="jv entra">${cabecaCategoria(cat, prog)}
          <p class="jv__aviso">A votação desta categoria ainda não foi liberada. Assim que ${esc(host())} liberar, é só escolher e confirmar.</p>
          ${gradeIndicados(cat, false)}</div>`;
      } else if (fase === 'votando') {
        corpo = `<div class="jv entra">${cabecaCategoria(cat, prog)}
          ${gradeIndicados(cat, true)}
          <div class="votar-barra jv__barra">
            <span class="votar-barra__escolha" id="jv-escolha"></span>
            <span class="jv__contagem" id="jv-contagem"></span>
            <button class="btn btn--ouro" id="jv-confirmar">${ic('check')} Confirmar voto</button>
          </div></div>`;
      } else if (fase === 'apurando') {
        corpo = `<div class="jv jv--centro entra">${cabecaCategoria(cat)}
          <p class="jv__suspense">Votação encerrada. Revelando o vencedor na tela da transmissão…</p></div>`;
      } else {
        const ids = e.vencedores || [];
        const cards = ids.map((id) => {
          if (cat.tipo === 'opcoes') { const o = (cat.opcoes || []).find((x) => x.id === id); return o ? cartaoOpcao(cat, o, { selecionado: true }) : ''; }
          const m = membro(id); return m ? cartaoMembro(m, { selecionado: true }) : '';
        }).join('');
        corpo = `<div class="jv jv--centro entra">
          ${adesivo(cat.nome, 'adesivo--ouro jv__cat')}
          ${ids.length ? `<div class="jv__vencedores">${cards}<div class="trofeu-palco jv__trofeu">${Trofeu.svg(cat, { atraso: 0.5 })}</div></div>
            <h2 class="revelacao__nome">${adesivo(ids.length > 1 ? 'Empate' : nomeEscolha(cat, ids[0]), 'adesivo--ouro')}</h2>
            ${ids.length > 1 ? `<p class="revelacao__sub">${esc(lista(ids.map((id) => nomeEscolha(cat, id))))} dividem o troféu.</p>` : ''}`
          : '<p class="embreve__texto">Ninguém votou nesta categoria.</p>'}
          <p class="jv__aviso">Aguarde a próxima categoria.</p></div>`;
      }
    }
    sec.innerHTML = `<div class="etapa__miolo">${corpo}</div>`;
    ligar(sec);
    if (v === 'lobby') atualizarLobby();
    if (v.endsWith(':votando')) atualizarBarra();
  }

  function atualizarLobby() {
    const st = $('#jv-status'); if (!st) return;
    const txt = {
      'parado': 'Preparando…', 'conectando': 'Procurando a sala…', 'fechada': 'A sala ainda não abriu. Tentando de novo em instantes…',
      'sem-rede': 'Sem conexão com o servidor da sala. Confira a internet; tentando de novo…', 'caiu': 'A conexão caiu. Reconectando…',
      'sem-lib': 'Não foi possível carregar a votação ao vivo. Recarregue a página.', 'conectado': 'Conectado. Aguardando a sala…',
    }[S.status] || 'Procurando a sala…';
    st.innerHTML = `<span class="jv__ponto ${S.status === 'conectado' ? 'ok' : ''}"></span>${esc(txt)}`;
  }

  function atualizarBarra() {
    const e = S.estado || {}; const cat = categoria(e.cat); if (!cat) return;
    const sel = S.escolha[cat.id], env = S.enviado[cat.id];
    const el = $('#jv-escolha'), bt = $('#jv-confirmar'), ct = $('#jv-contagem');
    if (el) el.innerHTML = env && (!sel || sel === env) ? `Voto enviado: <b>${esc(nomeEscolha(cat, env))}</b>. Pode trocar até encerrar.`
      : sel ? `Sua escolha: <b>${esc(nomeEscolha(cat, sel))}</b>` : 'Escolha uma opção';
    if (bt) {
      bt.disabled = !sel || sel === env;
      bt.innerHTML = `${ic('check')} ${env ? 'Trocar voto' : 'Confirmar voto'}`;
    }
    if (ct) ct.textContent = e.votaram ? `${e.votaram.length} de ${e.jurados || window.UI.ativos().length} já votaram` : '';
    $$('#jv-grade > *').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.id === (sel || env))));
  }

  function ligar(sec) {
    sec.onclick = (ev) => {
      const a = ev.target.closest('[data-jv]');
      if (a) {
        ev.preventDefault();
        if (a.dataset.jv === 'celular') { S.celularMesmoAssim = true; pintar(true); }
        if (a.dataset.jv === 'trocar-eu') { S.eu = null; LS.del('pd26:eu'); if (S.cliente) { S.cliente.sair(); S.cliente = null; } S.estado = null; S.status = 'parado'; pintar(true); }
        return;
      }
      const q = ev.target.closest('#jv-quem .cartao');
      if (q) { S.eu = q.dataset.id; LS.set('pd26:eu', S.eu); Som.tocar('seleciona'); iniciarCliente(); pintar(true); return; }
      if (ev.target.closest('.player__botao, [data-video]')) return;
      const item = ev.target.closest('#jv-grade.votando > [data-id]');
      if (item) { ev.preventDefault(); S.escolha[S.estado.cat] = item.dataset.id; Som.tocar('seleciona'); atualizarBarra(); return; }
      if (ev.target.closest('#jv-confirmar')) {
        const cat = S.estado && S.estado.cat, esc_ = cat && S.escolha[cat];
        if (!esc_) return;
        if (!S.cliente || !S.cliente.votar(cat, esc_)) aviso('Sem conexão com a sala. Aguarde reconectar e confirme de novo.');
      }
    };
  }

  window.JuradoAoVivo = {
    render() { window.FX.Trilha.parar(); if (S.eu) iniciarCliente(); pintar(true); },
  };
})();
