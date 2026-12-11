# Melhores do Ano 2026 · Pinguim Doidim

Site da cerimônia e da votação ao vivo do clã. Roda direto no GitHub Pages, sem cadastro, sem banco de dados e sem servidor próprio.

- **index.html**: o site do clã. Abertura, o clã, os membros, os troféus e a aba **Votação**. No celular, a aba Votação mostra só as categorias; a votação é pelo computador.
- **cerimonia.html**: a tela de quem conduz (o anfitrião). Fica aberta no seu PC, com a tela compartilhada na call. Não divulgue este link!

## Como funciona a noite

1. Abra `https://SEU-USUARIO.github.io/SEU-REPO/cerimonia.html` no seu PC. O painel mostra **Sala aberta** quando estiver pronto.
2. Clique em **Copiar link** e mande no grupo. É o link do site com `#/votar` no final.
3. Cada um abre o link **no computador**, escolhe o próprio cartão ("Quem é você?") e fica na sala. No painel, o cartão de quem entrou aparece como **Na sala**.
4. Compartilhe a tela na call e clique em **Abrir a cerimônia**.
5. Em cada categoria:
   - **Liberar votação**: abre a votação na tela de todo mundo.
   - Cada um escolhe e confirma no próprio computador. Até você encerrar, dá para trocar o voto.
   - Na sua tela aparece só quem já votou (✓), nunca em quem votou. Nem você vê.
   - **Encerrar e revelar**: o holofote passa pelos indicados, para no vencedor e abre a tela do troféu. O resultado aparece também na tela de cada jurado.
   - **Próxima categoria**.
6. Depois da última, **Revelar o Pinguim Imperador** faz a corrida dos troféus e coroa quem venceu mais categorias. Em caso de empate, leva quem somou mais votos.

**Atalhos:** `Enter` libera, revela e avança; `←` `→` trocam de categoria; `Esc` fecha a tela do vencedor. O ícone de grade no topo abre a lista de categorias.

**Se alguém não conseguir entrar pelo computador:** na categoria aberta, clique no rosto dele na faixa de jurados e escolha o voto. Como a tela está compartilhada, pare de compartilhar antes, se quiser manter o voto anônimo.

**Se fechar ou recarregar a cerimônia:** os votos e as revelações ficam salvos no navegador do seu PC. Ao abrir de novo, clique em **Continuar na categoria X** e libere a votação de novo. Use sempre o mesmo navegador e não limpe os dados dele antes de terminar.

**Ensaio:** no painel, **Ensaiar com votos aleatórios** preenche votos de teste. Antes da cerimônia de verdade, clique em **Recomeçar do zero**.

**Resultado:** **Exportar resultado (CSV)** gera a contagem de cada categoria, sem dizer quem votou em quem.

## Membros fora da votação

Em `js/dados.js`, `foraDaVotacao: true` deixa o membro no site com foto em preto e branco, mas ele não vota e não concorre (é o caso do Joílson).

## Editar o conteúdo (`js/dados.js`)

- **Membros**: `nick`, `nome`, `bio`, `foto` e `recorte` (PNG sem fundo, 600×800).
- **Categorias**: a ordem da lista é a ordem da cerimônia. `nome` e `texto` (a frase que aparece embaixo do nome; pode ficar vazia).
  - `tipo: 'membros'`: vota nos membros.
  - `tipo: 'opcoes'`: vota em opções. Cada opção:
    ```js
    { id: 'casal-1', titulo: 'NICOLAS X MARIANONA', autor: 'nicolas' }
    ```
    `autor` faz o troféu contar para o Pinguim Imperador: um id (`'nicolas'`), uma lista para duplas (`['nicolas', 'robson-cv']`) ou `null`. Aceita também `audio`, `video` (mp4 ou link do YouTube) e `imagem`.
  - As categorias trazidas do formulário de 2025 estão com "Opção 1, 2, 3" provisórias: troque pelas respostas deste ano e apague `provisorio: true`.
- **Data da cerimônia**: em `js/config.js`, `aberturaVotacao` mostra uma contagem regressiva no site.

## Publicar no GitHub Pages

Envie todos os arquivos desta pasta para o repositório (**Add file → Upload files**, arrastando as pastas junto). Em **Settings → Pages**, deixe **Deploy from a branch**, branch `main`, pasta `/ (root)`.

## Testar no computador

Na pasta do site: `python -m http.server 8000` e abra `http://localhost:8000/cerimonia.html` numa aba e `http://localhost:8000/#/votar` em outra.

## Créditos

- Fonte Saira (SIL Open Font License), em `assets/fonts`.
- Ícones Tabler Icons (MIT), em `js/icones.js`.
- Conexão ao vivo com PeerJS (MIT), em `js/vendor`.
- Sons e trilha gerados por código, sem arquivos de terceiros.
