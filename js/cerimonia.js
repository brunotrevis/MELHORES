/* ==========================================================================
   CERIMÔNIA AO VIVO — tela do anfitrião (no PC, compartilhada na call)
   Você libera a votação de cada categoria; os jurados votam do próprio
   computador (aba Votação do site) e ninguém vê em quem cada um votou.
   Você encerra, revela o vencedor na hora e avança. No fim, a corrida
   dos troféus coroa o Pinguim Imperador.
   Tudo fica salvo neste navegador: dá para fechar e continuar depois.
   ========================================================================== */
(function () {
  const D = window.DADOS, C = window.CONFIG, B = window.Backend;
  const { $, $$, esc, ic, membro, adesivo, cartaoMembro, cartaoOpcao, indicados, nomeEscolha } = window.UI;
  const { Som, Cortina, confete, carimbo, aviso } = window.FX;
  const CATS = D.categorias, TOTAL = CATS.length, ano = D.evento.ano;
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const lista = (a) => a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1];
  const CHAVE = 'pd26:aovivo:v1';
  const MEMBROS = D.membros.filter((m) => !m.foraDaVotacao); // quem vota e concorre

  /* ---------------- estado (salvo no navegador) ---------------- */
  const salvo = B.LS.get(CHAVE, {});
  const est = {
    porMembro: salvo.porMembro || {},                 // { membroId: { membro, respostas: { catId: escolha } } }
    presentes: (salvo.presentes || MEMBROS.map((m) => m.id)).filter((id) => MEMBROS.some((m) => m.id === id)),
    reveladas: new Set(salvo.reveladas || []),
    idx: salvo.idx || 0,
    aberta: salvo.aberta || null,      // categoria com votação liberada
    imperador: null, apurando: false, ocupado: false, tela: null, overlay: null,
    salaStatus: 'abrindo',
  };
  Object.defineProperty(est, 'votos', { get: () => Object.values(est.porMembro) });
  function salvar() {
    B.LS.set(CHAVE, { porMembro: est.porMembro, presentes: est.presentes, reveladas: [...est.reveladas], idx: est.idx, aberta: est.aberta });
  }
  const votaram = (cat) => MEMBROS.filter((m) => votoDe(m.id, cat)).map((m) => m.id);
  const votoDe = (jurado, cat) => (est.porMembro[jurado] && est.porMembro[jurado].respostas[cat.id]) || null;
  const jurados = () => MEMBROS.filter((m) => est.presentes.includes(m.id));
  const quantosVotaram = (cat) => votaram(cat).length;
  const totalJurados = (cat) => new Set([...est.presentes, ...votaram(cat)]).size;

  /* ---------------- sala ao vivo ---------------- */
  let sala = null;
  function faseAtual() {
    if (est.tela === 'c-categoria') {
      const cat = CATS[est.idx];
      if (est.reveladas.has(cat.id)) return 'revelado';
      if (est.apurando) return 'apurando';
      return est.aberta === cat.id ? 'votando' : 'preparando';
    }
    if (est.tela === 'c-imperador') return est.imperador ? 'imperador' : 'final';
    return 'aguardando';
  }
  function transmitir() {
    if (!sala) return;
    const fase = faseAtual();
    const msg = { fase, total: TOTAL };
    if (est.tela === 'c-categoria') {
      const cat = CATS[est.idx];
      Object.assign(msg, { idx: est.idx, cat: cat.id, votaram: votaram(cat), jurados: totalJurados(cat) });
      if (fase === 'revelado') msg.vencedores = apurarCategoria(cat).vencedores;
    }
    if (fase === 'imperador') { msg.imperador = est.imperador.ids; msg.trofeus = est.imperador.trofeus; }
    sala.transmitir(msg);
  }
  function aoVotoRemoto(jurado, catId, escolha) {
    const cat = CATS[est.idx];
    if (est.tela !== 'c-categoria' || !cat || cat.id !== catId || est.aberta !== catId || est.apurando || est.reveladas.has(catId)) return { ok: false, motivo: 'fechada' };
    if (!MEMBROS.some((m) => m.id === jurado) || !indicados(cat).some((x) => x.id === escolha)) return { ok: false, motivo: 'invalido' };
    if (C.votoEmSiMesmo === false && autoresDe(cat, escolha).includes(jurado)) return { ok: false, motivo: 'si-mesmo' };
    gravarVoto(jurado, cat, escolha);
    return { ok: true };
  }
  function gravarVoto(jurado, cat, escolha) {
    const reg = (est.porMembro[jurado] = est.porMembro[jurado] || { membro: jurado, respostas: {} });
    const novo = !reg.respostas[cat.id];
    reg.respostas[cat.id] = escolha;
    if (!est.presentes.includes(jurado)) est.presentes = MEMBROS.map((m) => m.id).filter((x) => x === jurado || est.presentes.includes(x));
    salvar();
    if (novo) Som.tocar('seleciona');
    if (est.tela === 'c-categoria') {
      pintarJurados();
      const b = $(`#jurados .jurado[data-id="${CSS.escape(jurado)}"]`);
      if (b && novo) { b.classList.remove('pulou'); void b.offsetWidth; b.classList.add('pulou'); }
    }
    transmitir();
  }
  function aoMudarSala() {
    if (est.tela === 'c-categoria') pintarJurados();
    if (est.tela === 'c-painel') pintarPainelSala();
  }
  function linkVotacao() {
    const base = location.href.split('#')[0].replace(/cerimonia\.html.*$/, '');
    return base + '#/votar';
  }

  /* ---------------- apuração ---------------- */
  const autoresDe = (cat, id) => {
    if (cat.tipo !== 'opcoes') return [id];
    const o = (cat.opcoes || []).find((x) => x.id === id);
    if (!o || !o.autor) return [];
    return Array.isArray(o.autor) ? o.autor : [o.autor];
  };
  function apurarCategoria(cat) {
    const cont = {}; let total = 0;
    est.votos.forEach((v) => { const r = v.respostas && v.respostas[cat.id]; if (r) { cont[r] = (cont[r] || 0) + 1; total++; } });
    const max = Math.max(0, ...Object.values(cont));
    const vencedores = max ? Object.keys(cont).filter((k) => cont[k] === max) : [];
    return { cont, total, max, vencedores };
  }
  function placar(ate = TOTAL) {
    const trofeus = {}, soma = {};
    MEMBROS.forEach((m) => { trofeus[m.id] = 0; soma[m.id] = 0; });
    CATS.slice(0, ate).forEach((cat) => {
      const r = apurarCategoria(cat);
      r.vencedores.forEach((id) => autoresDe(cat, id).forEach((a) => { if (a in trofeus) trofeus[a]++; }));
      Object.entries(r.cont).forEach(([id, n]) => autoresDe(cat, id).forEach((a) => { if (a in soma) soma[a] += n; }));
    });
    const ordem = MEMBROS.map((m) => m.id).sort((a, b) => trofeus[b] - trofeus[a] || soma[b] - soma[a]);
    return { trofeus, soma, ordem };
  }

  /* ---------------- telas ---------------- */
  function mostrar(id, render) {
    window.UI.Audio.parar();
    $$('#app > section').forEach((s) => s.classList.toggle('ativa', s.id === id));
    est.tela = id; render && render();
    const sec = document.getElementById(id); if (sec) sec.scrollTop = 0;
    $('#topo').classList.toggle('oculto', id === 'c-abertura');
    $('#botao-indice').hidden = !(id === 'c-categoria' || id === 'c-imperador');
    if (id === 'c-painel') $('#topo-progresso').innerHTML = '';
    transmitir();
  }
  const trocar = (id, render) => Cortina.passar(() => mostrar(id, render));

  /* ======================= PAINEL ======================= */
  function rPainel() {
    const sec = $('#c-painel');
    const nRev = est.reveladas.size;
    const temVotos = est.votos.some((v) => Object.keys(v.respostas || {}).length);
    sec.innerHTML = `<div class="etapa__miolo">
      <div class="painel entra">
        <div class="painel__texto">
          ${adesivo('Votação ao vivo', 'titulo-etapa', 'h1')}
          <p>Você conduz daqui, com a tela compartilhada na call: libera a votação de cada categoria, encerra e revela o vencedor na hora. Cada jurado vota do próprio computador e ninguém vê em quem cada um votou.</p>
          <div class="sala" id="sala-status"></div>
          <div class="sala__link"><code id="link-votacao">${esc(linkVotacao())}</code><button class="btn btn--linha btn--pequeno" id="copiar">Copiar link</button></div>
          <p class="painel__contagem"><b>${est.presentes.length}</b> ${est.presentes.length === 1 ? 'jurado' : 'jurados'} · ${TOTAL} categorias${nRev ? ` · ${nRev} já ${nRev === 1 ? 'revelada' : 'reveladas'}` : ''}</p>
          <div class="painel__acoes">
            <button class="btn btn--ouro btn--grande" id="abrir">${ic('trofeu')} ${nRev || temVotos ? `Continuar na categoria ${primeiraNaoRevelada() + 1}` : 'Abrir a cerimônia'}</button>
          </div>
          <p class="painel__dica">${ic('teclado', 'style="width:18px;height:18px;vertical-align:-4px"')} Atalhos: <kbd>Enter</kbd> libera, revela e avança; <kbd>←</kbd> <kbd>→</kbd> trocam de categoria.</p>
          <p class="painel__csv">
            ${nRev || temVotos ? `<button class="link" id="recomecar">${ic('reiniciar', 'style="width:16px;height:16px;vertical-align:-3px"')} Recomeçar do zero</button> · ` : ''}
            <button class="link" id="csv">${ic('download', 'style="width:16px;height:16px;vertical-align:-3px"')} Exportar resultado (CSV)</button> ·
            <button class="link" id="ensaio">Ensaiar com votos aleatórios</button>
          </p>
        </div>
        <div>
          <h2 class="painel__sub">Jurados</h2>
          <div class="quem painel__membros" id="presentes">${MEMBROS.map((m) => cartaoMembro(m, { selecionado: est.presentes.includes(m.id), semNome: true, tag: 'Fora da sala', classe: est.presentes.includes(m.id) ? '' : 'pendente' })).join('')}</div>
          <p class="rotulo">Marcados contam no "X de Y votaram". Quem entra na sala aparece como <b class="na-sala-txt">Na sala</b>.</p>
        </div>
      </div>
    </div>`;
    pintarPainelSala();
    $('#presentes').addEventListener('click', (e) => {
      const c = e.target.closest('.cartao'); if (!c) return;
      const id = c.dataset.id;
      est.presentes = est.presentes.includes(id) ? est.presentes.filter((x) => x !== id) : MEMBROS.map((m) => m.id).filter((x) => x === id || est.presentes.includes(x));
      salvar(); Som.tocar('clique'); rPainel();
    });
    $('#copiar').onclick = async () => {
      try { await navigator.clipboard.writeText(linkVotacao()); aviso('Link copiado. Mande no grupo.'); }
      catch (e) { const r = document.createRange(); r.selectNodeContents($('#link-votacao')); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(r); aviso('Selecionei o link: copie com Ctrl+C.'); }
    };
    $('#abrir').onclick = () => { Som.garantir(); FX.Trilha.tocar(); (nRev || temVotos) ? irCategoria(primeiraNaoRevelada(), true) : trocar('c-abertura', rAbertura); };
    const rc = $('#recomecar');
    if (rc) rc.onclick = () => {
      if (!confirm('Apagar todos os votos e revelações e começar a cerimônia do zero?')) return;
      est.porMembro = {}; est.reveladas.clear(); est.idx = 0; est.aberta = null; est.imperador = null; salvar(); rPainel();
    };
    $('#csv').onclick = exportarCSV;
    $('#ensaio').onclick = () => {
      if (!confirm('Preencher votos aleatórios em todas as categorias para ensaiar? Depois use "Recomeçar do zero" antes da cerimônia de verdade.')) return;
      jurados().forEach((m) => {
        const r = (est.porMembro[m.id] = est.porMembro[m.id] || { membro: m.id, respostas: {} }).respostas;
        CATS.forEach((cat) => { const ids = indicados(cat).map((x) => x.id); r[cat.id] = ids[(Math.random() * Math.min(ids.length, 4)) | 0]; });
      });
      est.reveladas.clear(); est.aberta = null; salvar(); rPainel(); aviso('Votos de ensaio preenchidos.');
    };
  }
  function pintarPainelSala() {
    const st = $('#sala-status'); if (!st) return;
    const txt = { abrindo: 'Abrindo a sala…', aberta: 'Sala aberta. Os jurados já podem entrar pelo link.', reconectando: 'Reconectando a sala…',
      ocupada: 'Outra tela da cerimônia está aberta com esta sala. Feche a outra aba; tentando de novo…', erro: 'Sem conexão com o servidor da sala. Confira a internet; tentando de novo…',
      'sem-lib': 'Não foi possível carregar a sala ao vivo. Recarregue a página.' }[est.salaStatus] || '';
    st.innerHTML = `<span class="jv__ponto ${est.salaStatus === 'aberta' ? 'ok' : ''}"></span>${esc(txt)}`;
    const dentro = sala ? sala.naSala() : new Set();
    $$('#presentes .cartao').forEach((c) => {
      const t = $('.cartao__tag', c); const on = dentro.has(c.dataset.id);
      if (t) { t.textContent = on ? 'Na sala' : 'Fora da sala'; t.classList.toggle('na-sala', on); }
    });
  }
  const primeiraNaoRevelada = () => { const i = CATS.findIndex((c) => !est.reveladas.has(c.id)); return i < 0 ? TOTAL - 1 : i; };

  /* resultado por categoria (sem mostrar em quem cada um votou) */
  function exportarCSV() {
    const linhas = [['categoria', 'indicado', 'votos', 'vencedor']];
    CATS.forEach((c) => {
      const r = apurarCategoria(c);
      Object.entries(r.cont).sort((a, b) => b[1] - a[1]).forEach(([id, n]) => linhas.push([c.nome, nomeEscolha(c, id), n, r.vencedores.includes(id) ? 'sim' : '']));
    });
    const csv = linhas.map((l) => l.map((x) => `"${String(x == null ? '' : x).replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `resultado-melhores-do-ano-${ano}.csv`; a.click();
  }

  /* ======================= ABERTURA ======================= */
  function rAbertura() {
    const sec = $('#c-abertura');
    const t = D.evento.titulo;
    const letras = [...t].map((ch, i) => ch === ' ' ? '<span class="letra">&nbsp;</span>' : `<span class="letra" style="--i:${i}">${esc(ch)}</span>`).join('');
    sec.innerHTML = `<div class="abertura__flash"></div>
      <div class="abertura__miolo">
        <div class="abertura__apresenta">Clã ${esc(D.evento.cla)} apresenta</div>
        <img class="abertura__logo" src="assets/img/logo.png" alt="Logo do clã ${esc(D.evento.cla)}">
        <h1 class="adesivo abertura__titulo" data-texto="${esc(t)}">${letras}</h1>
        <div class="abertura__ano" data-texto="${ano}">${ano}</div>
        <p class="abertura__linha">${TOTAL} categorias, ${est.presentes.length} jurados e um ${esc(D.premioSupremo.nome)}.</p>
        <div class="abertura__acoes"><button class="btn btn--ouro btn--grande" id="primeira">Primeira categoria ${ic('seta-dir')}</button></div>
      </div>`;
    sec.classList.remove('toca', 'pronta'); void sec.offsetWidth; sec.classList.add('toca');
    FX.Trilha.tocar();
    const tt = (ms, f) => setTimeout(f, ms);
    tt(500, () => Som.tocar('whoosh')); tt(1700, () => Som.tocar('impacto')); tt(3350, () => Som.tocar('fanfarra')); tt(3800, () => Som.tocar('brilho'));
    $('#primeira').onclick = () => irCategoria(0);
  }

  /* ======================= CATEGORIA ======================= */
  function irCategoria(i, comCortina = true) {
    const novo = Math.max(0, Math.min(TOTAL - 1, i));
    if (est.aberta && CATS[novo].id !== est.aberta) est.aberta = null; // trocar de categoria fecha a votação aberta
    est.idx = novo; salvar();
    if (comCortina) trocar('c-categoria', rCategoria); else mostrar('c-categoria', rCategoria);
  }

  function tileOpcao(cat, o) {
    const autores = autoresDe(cat, o.id).map(membro).filter(Boolean);
    const midia = o.audio ? window.UI.player(o.audio, o.onda, { rotulo: o.titulo })
      : o.video ? `<span class="tile__video" data-video="${esc(o.video)}" role="button" tabindex="0" aria-label="Assistir ${esc(o.titulo)}">${ic('video-play', 'fill="currentColor" stroke="none"')}</span>` : '';
    return `<button type="button" class="tile" data-id="${esc(o.id)}">
      <span class="tile__titulo">${esc(o.titulo)}</span>
      ${autores.length ? `<span class="tile__autores">${autores.map((a) => `<img src="${esc(a.recorte || a.foto)}" alt="" title="${esc(a.nick)}">`).join('')}</span>` : ''}
      ${midia}
    </button>`;
  }

  function rCategoria() {
    const cat = CATS[est.idx];
    const sec = $('#c-categoria');
    const fase = faseAtual();
    const ind = indicados(cat);
    const cartoes = cat.tipo === 'opcoes' ? ind.map((o) => tileOpcao(cat, o)).join('') : ind.map((m) => cartaoMembro(m, { semNome: true })).join('');
    $('#topo-progresso').innerHTML = `<span class="progresso__conta">Categoria <b>${est.idx + 1}</b> de ${TOTAL}</span>`;
    let acoes;
    if (fase === 'revelado') acoes = `<button class="btn btn--linha" id="refazer">Refazer votação</button>
      <button class="btn btn--linha" id="rever">Ver resultado de novo</button>
      <button class="btn btn--ouro btn--grande" id="prox">${est.idx === TOTAL - 1 ? `Rumo ao ${esc(D.premioSupremo.nome)}` : 'Próxima categoria'} ${ic('seta-dir')}</button>`;
    else if (fase === 'votando') acoes = `<button class="btn btn--linha" id="fechar-votacao">Pausar votação</button>
      <button class="btn btn--ouro btn--grande" id="revelar">${ic('trofeu')} Encerrar e revelar</button>`;
    else acoes = `<button class="btn btn--ouro btn--grande" id="liberar">${ic('lock')} Liberar votação</button>`;
    sec.innerHTML = `<div class="etapa__miolo">
      <div class="c-cabeca entra">
        <div class="c-cabeca__trofeu trofeu-palco trofeu-palco--flutua">${Trofeu.svg(cat, { atraso: 0.4 })}</div>
        <div>
          ${adesivo(cat.nome, 'c-cabeca__nome', 'h1')}
          ${cat.texto ? `<p class="categoria__texto">${esc(cat.texto)}</p>` : ''}
        </div>
      </div>
      <div class="c-indicados ${cat.tipo === 'opcoes' ? 'c-indicados--tiles' : ''} ${fase}" id="indicados">${cartoes}</div>
      <div class="jurados ${fase}" id="jurados">
        <span class="jurados__status" id="status-votos"></span>
        <div class="jurados__lista">${MEMBROS.map((m) => `<button type="button" class="jurado" data-id="${esc(m.id)}" aria-label="${esc(m.nick)}">
          <img src="${esc(m.recorte || m.foto)}" alt=""><span>${esc(m.nick)}</span><i aria-hidden="true">${ic('check')}</i></button>`).join('')}</div>
      </div>
      <div class="c-acoes">
        <button class="btn btn--linha btn--icone" id="ant" aria-label="Categoria anterior" ${est.idx === 0 ? 'disabled' : ''}>${ic('seta-esq')}</button>
        ${acoes}
        <button class="btn btn--linha btn--icone" id="pular" aria-label="Próxima categoria" ${est.idx === TOTAL - 1 ? 'disabled' : ''}>${ic('seta-dir')}</button>
      </div>
    </div>`;
    if (fase === 'revelado') marcarVencedores(apurarCategoria(cat).vencedores);
    pintarJurados();
    $('#ant').onclick = () => irCategoria(est.idx - 1);
    $('#pular').onclick = () => irCategoria(est.idx + 1);
    const lb = $('#liberar'); if (lb) lb.onclick = () => liberar(cat);
    const fv = $('#fechar-votacao'); if (fv) fv.onclick = () => { est.aberta = null; salvar(); rCategoria(); transmitir(); };
    const rv = $('#revelar'); if (rv) rv.onclick = () => revelar(cat);
    const p = $('#prox'); if (p) p.onclick = proxima;
    const re = $('#rever'); if (re) re.onclick = () => mostrarVencedor(cat, apurarCategoria(cat), false);
    const rf = $('#refazer'); if (rf) rf.onclick = () => refazer(cat);
    $('#jurados').addEventListener('click', (e) => {
      const j = e.target.closest('.jurado'); if (!j || faseAtual() === 'revelado') return;
      votoManual(cat, j.dataset.id);
    });
    $('#indicados').addEventListener('click', (e) => { if (!e.target.closest('.player__botao, [data-video]')) e.preventDefault(); });
  }

  function liberar(cat) {
    est.aberta = cat.id; salvar(); Som.tocar('whoosh');
    rCategoria(); transmitir();
    aviso('Votação liberada. Os jurados já podem votar.');
  }

  function pintarJurados() {
    const cat = CATS[est.idx];
    const fase = faseAtual();
    const dentro = sala ? sala.naSala() : new Set();
    $$('#jurados .jurado').forEach((b) => {
      const id = b.dataset.id;
      b.classList.toggle('votou', !!votoDe(id, cat));
      b.classList.toggle('online', dentro.has(id));
      b.classList.toggle('ausente', !est.presentes.includes(id) && !votoDe(id, cat));
    });
    const n = quantosVotaram(cat), tot = totalJurados(cat);
    const st = $('#status-votos');
    if (st) {
      if (fase === 'revelado') st.innerHTML = `Votação encerrada · ${n} ${n === 1 ? 'voto' : 'votos'}`;
      else if (fase === 'votando') st.innerHTML = n >= tot && tot ? `<b class="todos">Todos votaram</b> · pode revelar` : `<b>Votação liberada</b> · ${n} de ${tot} votaram`;
      else st.innerHTML = `Votação fechada · ${dentro.size} ${dentro.size === 1 ? 'jurado' : 'jurados'} na sala`;
    }
    const rv = $('#revelar'); if (rv) { rv.disabled = !n; rv.classList.toggle('pronto', n >= tot && tot > 0); }
  }

  /* voto de reserva, para quem não conseguiu entrar pelo computador */
  function votoManual(cat, jurado) {
    const m = membro(jurado); if (!m) return;
    const ind = indicados(cat);
    const dlg = document.createElement('div'); dlg.className = 'indice'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-label', 'Voto manual');
    dlg.innerHTML = `<div class="indice__caixa" style="max-width:760px">
      <div class="indice__cabeca">${adesivo(`Voto de ${m.nick}`, '', 'h2')}<button class="btn btn--linha btn--icone" data-fechar aria-label="Fechar">${ic('x')}</button></div>
      <p class="aviso" style="margin:0 0 14px">Use só para quem não conseguiu votar pelo computador. A tela está compartilhada: para manter o voto anônimo, pare de compartilhar antes de escolher.</p>
      <div class="manual">${ind.map((x) => `<button class="btn btn--linha" data-escolha="${esc(x.id)}">${esc(x.nick || x.titulo)}</button>`).join('')}</div>
      ${votoDe(jurado, cat) ? '<p class="rotulo" style="margin-top:12px">Este jurado já votou. Escolher de novo troca o voto dele.</p>' : ''}
    </div>`;
    const fechar = () => dlg.remove();
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg || e.target.closest('[data-fechar]')) return fechar();
      const b = e.target.closest('[data-escolha]');
      if (b) { gravarVoto(jurado, cat, b.dataset.escolha); fechar(); aviso(`Voto de ${m.nick} registrado.`); }
    });
    document.body.appendChild(dlg); $('[data-fechar]', dlg).focus();
  }

  function refazer(cat) {
    if (!confirm(`Apagar os votos de "${cat.nome}" e votar de novo?`)) return;
    Object.values(est.porMembro).forEach((r) => { delete r.respostas[cat.id]; });
    est.reveladas.delete(cat.id); est.aberta = null; salvar(); rCategoria(); transmitir();
  }

  function marcarVencedores(ids) {
    $$('#indicados > *').forEach((c) => {
      const v = ids.includes(c.dataset.id);
      c.classList.toggle('vencedor', v); c.classList.toggle('apagado', !v);
      c.setAttribute('aria-pressed', String(v));
    });
  }

  function proxima() {
    if (est.idx === TOTAL - 1) trocar('c-imperador', rImperador);
    else irCategoria(est.idx + 1);
  }

  /* -------- sequência de revelação -------- */
  async function revelar(cat) {
    if (est.ocupado || est.reveladas.has(cat.id)) return;
    const r = apurarCategoria(cat);
    if (!r.total) { aviso('Ninguém votou ainda nesta categoria.'); return; }
    est.ocupado = true; est.apurando = true; transmitir();
    const box = $('#indicados');
    const cards = $$('#indicados > *');
    $('.c-acoes').classList.add('some'); $('#jurados').classList.add('some');
    document.body.classList.add('escuro');
    const alvo = Math.max(0, cards.findIndex((c) => c.dataset.id === r.vencedores[0]));
    const parar = Som.rufar(3.6);
    box.classList.add('girando');
    const saltos = 26; let atual = -1;
    for (let k = 0; k < saltos; k++) {
      let prox;
      if (k === saltos - 1) prox = alvo;
      else if (cards.length === 1) prox = 0;
      else { do { prox = (Math.random() * cards.length) | 0; } while (prox === atual || (k === saltos - 2 && prox === alvo && cards.length > 2)); }
      atual = prox;
      cards.forEach((c, j) => c.classList.toggle('foco', j === atual));
      if (k > saltos * 0.55) Som.tocar('clique');
      await espera(55 + 360 * Math.pow(k / saltos, 2.3));
    }
    parar();
    Som.tocar('impacto');
    box.classList.remove('girando');
    cards.forEach((c) => c.classList.remove('foco'));
    marcarVencedores(r.vencedores);
    flash();
    if (r.vencedores.length > 1) { await espera(500); carimbo('Empate!', box); await espera(700); }
    await espera(650);
    est.reveladas.add(cat.id); est.aberta = null; est.apurando = false; salvar();
    document.body.classList.remove('escuro');
    est.ocupado = false;
    rCategoria(); transmitir();
    mostrarVencedor(cat, r, true);
  }

  function flash() {
    const f = document.createElement('div'); f.className = 'flash-tela'; document.body.appendChild(f);
    setTimeout(() => f.remove(), 900);
  }

  /* -------- tela do vencedor -------- */
  function mostrarVencedor(cat, r, comFesta) {
    fecharOverlay();
    const ehOpcao = cat.tipo === 'opcoes';
    const vencedores = r.vencedores;
    const cartoes = vencedores.map((id) => {
      if (ehOpcao) { const o = cat.opcoes.find((x) => x.id === id); return o ? cartaoOpcao(cat, o, { selecionado: true }) : ''; }
      const m = membro(id); return m ? cartaoMembro(m, { selecionado: true }) : '';
    }).join('');
    const empate = vencedores.length > 1;
    const nomes = vencedores.map((id) => nomeEscolha(cat, id));
    const titulo = empate ? 'Empate' : nomes[0];
    let sub = '';
    if (empate) sub = `${lista(nomes)} dividem o troféu.`;
    else if (ehOpcao) { const as = autoresDe(cat, vencedores[0]).map(membro).filter(Boolean).map((m) => m.nick); sub = as.length ? `Troféu para ${lista(as)}` : ''; }
    else { const m = membro(vencedores[0]); sub = m ? m.nome : ''; }
    const ranking = Object.entries(r.cont).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const barras = C.mostrarContagemNaRevelacao !== false ? `<div class="votos-barras">${ranking.map(([id, n]) => {
      const m = !ehOpcao ? membro(id) : null;
      return `<div class="votos-barras__linha ${vencedores.includes(id) ? 'ganhou' : ''}">
        <span class="votos-barras__nome">${m ? `<img src="${esc(m.recorte || m.foto)}" alt="">` : ''}${esc(nomeEscolha(cat, id))}</span>
        <span class="votos-barras__trilha"><i style="--p:${(n / r.max) * 100}%"></i></span>
        <span class="votos-barras__n">${n} ${n > 1 ? 'votos' : 'voto'}</span></div>`;
    }).join('')}</div>` : '';
    const ultimo = est.idx === TOTAL - 1;
    const el = document.createElement('div');
    el.className = 'revelacao' + (comFesta ? ' festa' : ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', `Vencedor de ${cat.nome}`);
    el.innerHTML = `<div class="revelacao__raios" aria-hidden="true"></div>
      <div class="revelacao__miolo">
        <div class="revelacao__cat">${adesivo(cat.nome, 'adesivo--ouro')}</div>
        <div class="revelacao__palco ${empate ? 'duplo' : ''}">
          <div class="revelacao__cartoes">${cartoes}</div>
          <div class="revelacao__trofeu trofeu-palco">${Trofeu.svg(cat, { atraso: 1 })}</div>
        </div>
        <h2 class="revelacao__nome">${adesivo(titulo, 'adesivo--ouro')}</h2>
        ${sub ? `<p class="revelacao__sub">${esc(sub)}</p>` : ''}
        ${barras}
        <div class="revelacao__acoes">
          <button class="btn btn--linha" data-fechar>Fechar</button>
          <button class="btn btn--ouro btn--grande" data-prox>${ultimo ? `Rumo ao ${esc(D.premioSupremo.nome)}` : 'Próxima categoria'} ${ic('seta-dir')}</button>
        </div>
      </div>`;
    document.body.appendChild(el); est.overlay = el;
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-fechar]')) { fecharOverlay(); }
      else if (e.target.closest('[data-prox]')) { fecharOverlay(); proxima(); }
      else if (!e.target.closest('.player__botao, [data-video]') && e.target.closest('.cartao, .opcao')) e.preventDefault();
    });
    if (comFesta) {
      Som.tocar('fanfarra');
      setTimeout(() => confete({ y: 0.4 }), 350);
      setTimeout(() => confete({ x: 0.15, y: 0.6, quantidade: 80 }), 900);
      setTimeout(() => confete({ x: 0.85, y: 0.6, quantidade: 80 }), 1100);
    }
    const pl = $('.player', el);
    if (pl && comFesta) setTimeout(() => { if (est.overlay === el) window.UI.Audio.tocar(pl); }, 1600);
    setTimeout(() => { const b = $('[data-prox]', el); if (b) b.focus({ preventScroll: true }); }, 300);
  }
  function fecharOverlay() { window.UI.Audio.parar(); if (est.overlay) { est.overlay.remove(); est.overlay = null; } }

  /* ======================= PINGUIM IMPERADOR ======================= */
  function rImperador() {
    est.imperador = null;
    const sec = $('#c-imperador');
    const faltam = CATS.filter((c) => !est.reveladas.has(c.id)).length;
    $('#topo-progresso').innerHTML = `<span class="progresso__conta">Prêmio final</span>`;
    sec.innerHTML = `<div class="etapa__miolo">
      <div class="imperio entra">
        <div class="imperio__trofeu trofeu-palco trofeu-palco--flutua">${Trofeu.supremo(D.premioSupremo.nome)}</div>
        <div class="imperio__lado">
          ${adesivo(D.premioSupremo.nome + ' ' + ano, 'titulo-etapa', 'h1')}
          <p class="categoria__texto">${esc(D.premioSupremo.descricao)} Em caso de empate em troféus, leva quem somou mais votos em todas as categorias.</p>
          ${faltam ? `<p class="aviso aviso--erro">Ainda faltam ${faltam} ${faltam > 1 ? 'categorias' : 'categoria'} sem revelar.</p>` : ''}
          <div class="corrida" id="corrida">${MEMBROS.map((m, i) => `<div class="corrida__linha" data-id="${esc(m.id)}" style="--pos:${i}">
            <img src="${esc(m.recorte || m.foto)}" alt=""><span class="corrida__nick">${esc(m.nick)}</span>
            <span class="corrida__trilha"><i style="--p:0%"></i></span><b class="corrida__n">0</b></div>`).join('')}</div>
          <div class="c-acoes c-acoes--esq">
            <button class="btn btn--linha btn--icone" id="voltar-cat" aria-label="Voltar para a última categoria">${ic('seta-esq')}</button>
            <button class="btn btn--ouro btn--grande" id="coroar">${ic('coroa')} Revelar o ${esc(D.premioSupremo.nome)}</button>
          </div>
        </div>
      </div>
    </div>`;
    $('#voltar-cat').onclick = () => irCategoria(TOTAL - 1);
    $('#coroar').onclick = coroar;
  }

  async function coroar() {
    if (est.ocupado) return; est.ocupado = true;
    $('.imperio .c-acoes').classList.add('some');
    document.body.classList.add('escuro');
    const revel = CATS.map((c, i) => [c, i]).filter(([c]) => est.reveladas.has(c.id));
    const passo = Math.max(90, Math.min(220, 7000 / Math.max(1, revel.length)));
    const parar = Som.rufar(revel.length * passo / 1000 + 1.2);
    const linhas = {}; $$('#corrida .corrida__linha').forEach((l) => { linhas[l.dataset.id] = l; });
    let final = placar(0);
    for (const [, i] of revel) {
      const p = placar(i + 1); final = p;
      const max = Math.max(1, ...Object.values(p.trofeus));
      p.ordem.forEach((id, pos) => {
        const l = linhas[id]; if (!l) return;
        l.style.setProperty('--pos', pos);
        $('i', l).style.setProperty('--p', (p.trofeus[id] / max) * 100 + '%');
        const n = $('.corrida__n', l); if (n.textContent !== String(p.trofeus[id])) { n.textContent = p.trofeus[id]; n.classList.remove('pula'); void n.offsetWidth; n.classList.add('pula'); }
      });
      await espera(passo);
    }
    parar();
    await espera(500);
    const topo = final.ordem[0];
    const empatados = final.ordem.filter((id) => final.trofeus[id] === final.trofeus[topo] && final.soma[id] === final.soma[topo]);
    Object.values(linhas).forEach((l) => l.classList.toggle('lider', empatados.includes(l.dataset.id)));
    Som.tocar('impacto'); flash();
    await espera(900);
    document.body.classList.remove('escuro');
    est.ocupado = false;
    est.imperador = { ids: empatados, trofeus: final.trofeus[empatados[0]] };
    transmitir();
    mostrarImperador(empatados, final);
  }

  function mostrarImperador(ids, p) {
    fecharOverlay();
    const ms = ids.map(membro).filter(Boolean);
    const el = document.createElement('div');
    el.className = 'revelacao festa imperial'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', D.premioSupremo.nome);
    el.innerHTML = `<div class="revelacao__raios" aria-hidden="true"></div>
      <div class="revelacao__miolo">
        <div class="revelacao__cat">${adesivo(D.premioSupremo.nome + ' ' + ano, '')}</div>
        <div class="revelacao__palco ${ms.length > 1 ? 'duplo' : ''}">
          <div class="revelacao__cartoes">${ms.map((m) => `<div class="coroado">${cartaoMembro(m, { selecionado: true })}<span class="coroado__coroa">${coroaSVG()}</span></div>`).join('')}</div>
          <div class="revelacao__trofeu trofeu-palco">${Trofeu.supremo(D.premioSupremo.nome)}</div>
        </div>
        <h2 class="revelacao__nome">${adesivo(lista(ms.map((m) => m.nick)), 'adesivo--ouro')}</h2>
        <p class="revelacao__sub">${ms.length > 1 ? 'Empate imperial. ' : ''}${p.trofeus[ids[0]]} ${p.trofeus[ids[0]] === 1 ? 'troféu' : 'troféus'} na noite.</p>
        <div class="revelacao__acoes"><button class="btn btn--linha" data-fechar>Fechar</button><button class="btn btn--ouro" data-painel>Voltar ao painel</button></div>
      </div>`;
    document.body.appendChild(el); est.overlay = el;
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-fechar]')) fecharOverlay();
      else if (e.target.closest('[data-painel]')) { fecharOverlay(); trocar('c-painel', rPainel); }
      else if (e.target.closest('.cartao')) e.preventDefault();
    });
    Som.tocar('fanfarra');
    setTimeout(() => Som.tocar('brilho'), 1500);
    [0, 600, 1200, 2000].forEach((t, i) => setTimeout(() => confete({ x: [0.5, 0.2, 0.8, 0.5][i], y: [0.35, 0.55, 0.55, 0.3][i], quantidade: 140 }), t + 300));
  }
  function coroaSVG() {
    return `<svg viewBox="-4 -6 72 62" aria-hidden="true"><path d="M2 50 L0 12 L16 28 L32 0 L48 28 L64 12 L62 50 Z" fill="url(#tr-ouro-v)" stroke="#6b4508" stroke-width="1.5" stroke-linejoin="round"/>
      <rect x="1" y="42" width="62" height="10" rx="1.5" fill="url(#tr-ouro-h)" stroke="#6b4508"/><circle cx="32" cy="47" r="3.6" fill="#22c35a"/>
      <circle cx="15" cy="47" r="2.6" fill="#1e8cf0"/><circle cx="49" cy="47" r="2.6" fill="#1e8cf0"/>
      <circle cx="0" cy="12" r="3.2" fill="#fff3c9"/><circle cx="32" cy="0" r="3.6" fill="#fff3c9"/><circle cx="64" cy="12" r="3.2" fill="#fff3c9"/></svg>`;
  }

  /* ======================= ÍNDICE ======================= */
  function abrirIndice() {
    const m = document.createElement('div'); m.className = 'indice'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Categorias');
    m.innerHTML = `<div class="indice__caixa">
      <div class="indice__cabeca">${adesivo(`${est.reveladas.size} de ${TOTAL} reveladas`, '', 'h2')}<button class="btn btn--linha btn--icone" data-fechar aria-label="Fechar">${ic('x')}</button></div>
      <div class="revisao">${CATS.map((c, i) => {
        const rev = est.reveladas.has(c.id); const r = rev ? apurarCategoria(c) : null;
        const parcial = !rev && quantosVotaram(c) ? ` · ${quantosVotaram(c)} votos` : '';
        return `<button class="revisao__item" data-cat="${i}"><span class="revisao__emblema">${Trofeu.emblema(c)}</span>
          <span class="revisao__texto"><small>${esc(c.nome)}</small><b class="${rev ? '' : 'falta'}">${rev ? esc(lista(r.vencedores.map((id) => nomeEscolha(c, id))) || 'Sem votos') : 'A revelar' + parcial}</b></span></button>`;
      }).join('')}</div>
      <div class="etapa__rodape"><button class="btn btn--linha" data-painel>Painel</button><button class="btn btn--ouro" data-imp>${ic('coroa')} ${esc(D.premioSupremo.nome)}</button></div>
    </div>`;
    const fechar = () => m.remove();
    m.addEventListener('click', (e) => {
      if (e.target === m || e.target.closest('[data-fechar]')) return fechar();
      const it = e.target.closest('[data-cat]'); if (it) { fechar(); fecharOverlay(); irCategoria(+it.dataset.cat); }
      if (e.target.closest('[data-painel]')) { fechar(); fecharOverlay(); trocar('c-painel', rPainel); }
      if (e.target.closest('[data-imp]')) { fechar(); fecharOverlay(); trocar('c-imperador', rImperador); }
    });
    document.body.appendChild(m); $('[data-fechar]', m).focus();
  }

  /* ======================= ATALHOS DE TECLADO ======================= */
  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea') || est.ocupado || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && est.overlay) { fecharOverlay(); return; }
    if (est.overlay) {
      if (e.key === 'Enter' && !e.target.closest('button')) { e.preventDefault(); fecharOverlay(); proxima(); }
      return;
    }
    if (est.tela !== 'c-categoria' || $('.indice')) return;
    const cat = CATS[est.idx], fase = faseAtual();
    if (e.key === 'Enter' && !e.target.closest('button')) {
      e.preventDefault();
      if (fase === 'revelado') proxima(); else if (fase === 'votando') { if (quantosVotaram(cat)) revelar(cat); } else liberar(cat);
      return;
    }
    if (e.key === 'ArrowRight') irCategoria(est.idx + 1);
    if (e.key === 'ArrowLeft') irCategoria(est.idx - 1);
  });

  /* ======================= INÍCIO ======================= */
  function iniciar() {
    Trofeu.instalar();
    window.UI.gradeCubos($('#grade'));
    window.UI.revelarCubos(true);
    window.FX.Particulas.iniciar($('#particulas'));
    const bs = $('#botao-som');
    const pinta = () => { bs.innerHTML = ic(Som.ligado ? 'volume' : 'mudo'); bs.setAttribute('aria-label', Som.ligado ? 'Desligar som' : 'Ligar som'); };
    pinta(); bs.onclick = () => { Som.alternar(); pinta(); };
    $('#botao-indice').innerHTML = ic('grade'); $('#botao-indice').onclick = abrirIndice;
    est.aberta = null; // ao recarregar, a votação fica fechada até você liberar de novo
    if (window.AoVivo && window.AoVivo.disponivel()) {
      sala = window.AoVivo.anfitriao({
        aoStatus: (st) => { est.salaStatus = st; if (est.tela === 'c-painel') pintarPainelSala(); if (st === 'aberta') transmitir(); },
        aoVoto: aoVotoRemoto,
        aoMudarSala,
      });
      sala.abrir();
    } else est.salaStatus = 'sem-lib';
    mostrar('c-painel', rPainel);
  }
  iniciar();
})();
