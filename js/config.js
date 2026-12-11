/* ==========================================================================
   CONFIGURAÇÃO
   A votação acontece ao vivo, no PC, pela página cerimonia.html
   (com a tela compartilhada na call). O site público (index.html) mostra
   só a prévia: abertura, clã, membros, troféus e a lista de categorias.
   ========================================================================== */

window.CONFIG = {
  // Quem conduz a cerimônia (id do membro): aparece nas mensagens da votação
  anfitriao: 'cabalistico',

  // Nome da sala ao vivo. Só mude se quiser outra sala (ex.: para um ensaio).
  sala: 'pinguim-doidim-melhores-2026',

  // Data da cerimônia: mostra uma contagem regressiva no site público.
  // Formato 'AAAA-MM-DDTHH:MM:00-03:00' (ex.: '2026-12-27T21:00:00-03:00') ou null para "em breve".
  aberturaVotacao: null,

  // Pode votar em si mesmo?
  votoEmSiMesmo: true,

  // Na revelação, mostrar quantos votos cada indicado recebeu depois do vencedor
  mostrarContagemNaRevelacao: true,

  // Mantém o site público sem votação (a votação é só ao vivo, no PC). Não mude.
  votacaoAberta: false,

  // Não usados no modo ao vivo
  firebase: null,
  admins: [],
  login: { google: false, linkPorEmail: false },
  emailsPermitidos: [],
};
