# tela/

O app que vai para o GitHub Pages (HTML + CSS + JS puro, sem build).

| Arquivo | O que é |
|---|---|
| `index.html` | a casca: site da NG na frente, login, página do QR, topo e menu de baixo |
| `css/base.css` | cores, cartões, botões, login, menu, página do QR, ficha, etiquetas e área do cliente |
| `css/site.css` | o visual do site da frente (o mesmo do site antigo), com tema claro e escuro |
| `js/config.js` | endereços públicos (hoje com valores de exemplo `COLOQUE_AQUI_...`) |
| `js/bd.js` | toda a conversa com o Supabase (login, QR, site, ficha, clientes, quadro, área do cliente) e com o ajudante |
| `js/marca.js` | o logo da NG em SVG (intro e "gira") |
| `js/tema.js` | tema claro e escuro |
| `js/icones.js` | os ícones de linha (objeto `Icone`), sem cor própria, para todas as telas e para o site |
| `js/site.js` | o site da frente: dados da empresa pelo banco, botões das áreas e o formulário que vira Pedido |
| `js/app.js` | menu de baixo, troca de tela, rota `#a/NG-0042`, janelas e peças comuns (inclui a roleta de valores) |
| `js/fila.js` | fila local do técnico (sem sinal): guarda, envia sozinho e mostra o que falta |
| `js/qrcode.js` | gerador de QR (qrcode-generator, MIT) para as etiquetas e para o PIX |
| `js/pix.js` | PIX BR Code (CRC16), QR Code e a janela "Cobrar no PIX" com copia e cola e WhatsApp |
| `js/qr.js` | página pública do QR (resumo e abrir chamado, sem login) |
| `js/lerqr.js` | "Ler QR" do menu do técnico, do escritório e do cliente (câmera + campo para digitar o código) |
| `js/ficha.js` | ficha do aparelho, histórico e impressão das etiquetas |
| `js/clientes.js` | lista, cadastro curto, ficha, aparelhos e "Criar acesso" do cliente |
| `js/aparelhos.js` | lista de todos os aparelhos do escritório, com busca |
| `js/quadro.js` | quadro do escritório: 5 colunas, busca, números do topo, novo serviço, orçamento e documentos |
| `js/hoje.js` | tela inicial do técnico: serviço de agora, o resto do dia e a fila local |
| `js/servico.js` | serviço do técnico: Chegada → Checklist → Fotos → Assinatura → Concluir, com o botão do relatório |
| `js/docs.js` | relatório da visita, orçamento, recibo e relatório do contador em A4 na própria tela (imprimir ou salvar em PDF) |
| `js/configuracoes.js` | Configurações do escritório: empresa/logo, equipe, checklists, preços sugeridos e textos |
| `js/dinheiro.js` | Financeiro do escritório: mês com Entradas/Saídas/Saldo, lançamentos, PIX, recibo e relatório do contador |
| `js/inicio.js` | Início do cliente: resumo dos aparelhos, chamados com linha do tempo, orçamentos e relatórios; o + abre chamado |
| `js/cli-aparelhos.js` | Aparelhos do cliente (só os dele), com situação e histórico |
| `js/cli-chamados.js` | Chamados do cliente (em andamento e concluídos) e o + para abrir outro |
| `js/cli-documentos.js` | Documentos do cliente: relatório e orçamento montados na hora e os arquivos antigos do Drive |
| `js/login.js` | login por usuário e senha e saída |
| `manifest.webmanifest` | dados do PWA (nome, ícone, cor) |
| `sw.js` | service worker mínimo (sem cache) para poder instalar no celular |
| `img/` | ícone do app (PNG 192/512), o logo em SVG e os logos do site (`logo-ng.png`, `logo-ng-branco.png`, `logo-ng-simbolo.png`) |

Para ver localmente: `cd NG/tela` e abrir `index.html`, ou servir a pasta
(`python -m http.server 8080`) e abrir `http://localhost:8080`.
O endereço abre no site; o botão **Entrar** (e os endereços `/#entrar` e `/#cliente`) abre o
mesmo login para escritório, técnico e cliente. A página do QR fica em `/#a/NG-0042`.
O login de verdade só funciona depois de trocar os `COLOQUE_AQUI_...` do `js/config.js`.
