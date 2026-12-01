# Changelog

Todas as mudanças notáveis deste projeto são documentadas neste
arquivo. O formato segue aproximadamente o
[Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/), e o
projeto adere ao [Semantic Versioning](https://semver.org/lang/pt-BR/).

## [2.6.0] - 2026-12-01

### Adicionado

- Ferramenta **Numerar páginas**, em lote: seis posições (escolhidas
  clicando numa miniatura de página), formatos `1`, `Página 1`,
  `Página 1 de 9` e `1/9`, três tamanhos, número inicial e opção de não
  numerar a capa (ela conta na numeração).
- Ferramenta **Marca d'água**, em lote: texto livre (até 60
  caracteres), diagonal ou horizontal, cinza/vermelho/azul e três
  intensidades, com prévia ao vivo do resultado.
- As duas usam o mesmo motor (`tools/stamp.py`, com `reportlab`):
  o texto é sobreposto à página sem recomprimir nada, e páginas com
  `/Rotate` ou origem deslocada recebem o texto já girado, na posição
  certa e legível.
- Menu lateral reorganizado em "Organizar", "Editar e proteger" e
  "Converter", mais compacto e com rolagem quando a janela é baixa.

### Corrigido

- Depois de atualizar o app, o WebView podia reaproveitar o CSS e o JS
  antigos do cache. A página agora abre com `?v=<versão>` e carrega os
  arquivos com essa marca.

## [2.5.0] - 2026-12-01

### Adicionado

- Ferramenta **Comprimir PDF**, em lote, com três níveis:
  - **Sem perder qualidade**: compacta os fluxos de conteúdo e remove
    objetos repetidos ou órfãos; nada visual muda.
  - **Recomendado**: imagens reduzidas para no máximo 150 DPI e regravadas
    em JPEG (qualidade 70).
  - **Máxima**: imagens em 96 DPI, JPEG qualidade 50.
- Proteções: imagens com transparência, máscaras de 1 bit (assinaturas,
  escaneados em preto e branco), CMYK e imagens pequenas não são
  tocadas; uma imagem só é trocada se ficar pelo menos 10% menor; se o
  PDF final não ficar menor, o original é copiado como está.
- O resumo final pode mostrar uma frase extra (`BatchResult.summary`);
  na compressão, quanto foi economizado ("De 10,7 MB para 411 KB, 96%
  menor").

## [2.4.0] - 2026-11-30

### Adicionado

- Ferramenta **Organizar páginas**: abre um PDF e mostra as páginas em
  miniatura.
  - Arraste para mudar a ordem (as outras páginas abrem espaço com
    animação), gire para a esquerda/direita ou exclua páginas; a
    numeração nova aparece na hora e "Desfazer tudo" volta ao original.
  - Teclado: setas navegam, `Ctrl`+`←`/`→` move, `R` gira (`Shift`+`R`
    para o outro lado), `Delete` exclui ou restaura.
  - Miniaturas desenhadas pelo PDFium (`pypdfium2`) e carregadas só
    quando aparecem na tela.
  - O PDF final reaproveita as páginas originais (sem recompressão),
    soma a rotação escolhida à que a página já tinha e mantém o título
    e os metadados.
  - PDF com senha mostra um aviso para tirar a senha antes.

### Corrigido

- Juntar PDFs e Imagens → PDF: arrastar uma linha **para cima** podia
  deixar a linha "presa" no modo de arraste sem salvar a nova ordem
  (mover o elemento no meio do arraste cancelava a captura do mouse).

## [2.3.0] - 2026-11-30

### Adicionado

- Ferramenta **Senha do PDF**, em lote:
  - **Colocar senha**: o PDF passa a pedir a senha para abrir,
    com criptografia AES-256. Pede a senha duas vezes para evitar erro
    de digitação.
  - **Tirar senha**: com a senha certa, gera uma cópia sem senha.
    Com o campo vazio, tira só as restrições (impressão, cópia) de PDFs
    que abrem sem senha.
  - Páginas, marcadores e metadados são copiados sem recompressão.
  - As senhas nunca vão para o log e são apagadas da tela ao terminar.
- Dependência `cryptography` (necessária para AES-256 na `pypdf`).

### Corrigido

- Quando nenhum arquivo de um lote dá certo (ex.: senha errada em
  todos), a pasta de saída vazia criada pelo app é removida, em vez de
  ficar sobrando no destino.

## [2.2.1] - 2026-10-17

### Adicionado

- Imagens → PDF agora aceita "Selecionar pasta" e arrastar pastas,
  com subpastas. As imagens entram em ordem natural de nome
  (`foto1`, `foto2`, `foto10`), que vira a ordem das páginas.

### Corrigido

- Juntar PDFs: depois de "Limpar lista", a ordenação volta para
  "A → Z" em vez de continuar em "Manual".
- Avisos com a palavra certa para cada ferramenta ("3 imagens
  adicionadas", "documentos encontrados") em vez de sempre "arquivos".
- A lista de arquivos não tem mais rolagem própria dentro da tela; a
  página inteira rola, o que fica mais natural com listas grandes.

## [2.2.0] - 2026-10-17

### Adicionado

- Ferramenta **Word → PDF**: converte `.docx`, `.doc`, `.docm`, `.rtf`,
  `.odt`, `.dotx` e `.dot` em PDF, em lote, com marcadores a partir
  dos títulos e estrutura de pastas opcional.
- Ferramenta **PDF → Word**: transforma PDFs em `.docx` editáveis.
- As duas usam o Microsoft Word instalado, em uma instância própria e
  invisível (documentos abertos no Word do usuário não são afetados).
  Sem o Word, as ferramentas mostram um aviso e ficam desativadas.
- Proteções para o Word invisível não travar: aviso de conversão de
  PDF desligado só durante o lote, detecção de qualquer diálogo do
  Word (o erro mostra o texto do aviso), limite de 5 minutos por
  arquivo, Cancelar interrompe o Word na hora, e limpeza dos registros
  de "arquivo problemático" que o Word cria quando é encerrado à força.
- Menu lateral separado em "Ferramentas" e "Converter".
- "Selecionar pasta" e arrastar pastas também funcionam para
  documentos do Word (`FolderScanner` aceita um filtro de nomes).

## [2.1.0] - 2026-10-17

### Adicionado

- Logo própria do Max PDF (`assets/icons/maxpdf.svg`, `.png` e `.ico`
  com tamanhos de 16 a 256 px).
- O ícone aparece na janela, na barra de tarefas (também rodando via
  `python src/main.py`, sem o ícone do Python) e no `MaxPDF.exe`.
- A abertura do app monta a logo peça por peça.
- Abrir o app de novo com ele já aberto traz a janela existente para
  frente, em vez de abrir uma segunda que fechava sozinha.
- Erros internos da janela (pywebview/WebView2) passam a ir para o log.

## [2.0.0] - 2026-10-17

### Alterado

- Interface refeita do zero. O CustomTkinter saiu; agora a janela é
  nativa (pywebview + WebView2) e a tela é HTML/CSS/JS em `src/web/`,
  com bibliotecas copiadas localmente (continua 100% offline).
- Visual novo: tema escuro e claro, fonte Inter, ícones Lucide, fundo
  com gradientes animados e cards translúcidos.
- Animações com GSAP: abertura com o logo se desenhando, troca de
  ferramenta com título revelado letra a letra, indicador deslizante no
  menu, linhas da lista entrando em sequência, reordenação suave (Flip)
  ao ordenar ou arrastar, barra de progresso com porcentagem animada e
  resumo final com contadores e confete.
- Lógica de PDF (`tools/` e `utils/`) não mudou.

### Adicionado

- Arrastar arquivos e pastas do Explorer direto para a janela.
- Validação ao vivo do campo de páginas (ex.: `1-3,5`), com contagem.
- Botões subir/descer e remover por linha; arrastar pela alça para
  reordenar em Juntar PDFs e Imagens → PDF.
- Avisos rápidos (toasts) para arquivos repetidos ou incompatíveis.
- `python src/main.py --debug` abre as ferramentas de desenvolvedor.

### Removido

- Pasta `src/ui/` (interface em CustomTkinter).

## [1.1.0] - 2026-09-15

### Adicionado

- O arrastar-e-soltar na ferramenta Juntar PDFs (e em Imagens → PDF)
  agora dá feedback visual em tempo real: a linha arrastada acompanha
  o cursor e a lista é redesenhada a cada movimento do mouse, em vez
  de só reordenar no momento em que o botão é solto.

### Corrigido

- Soltar o item arrastado acima da primeira linha ou abaixo da
  última agora move corretamente para o início/fim da lista — antes,
  essa ação não tinha efeito nenhum (só funcionava soltando bem em
  cima de outra linha existente).

## [1.0.2] - 2026-09-15

### Corrigido

- Corrige o botão principal de cada ferramenta (ex.: "INVERTER
  PÁGINAS", "JUNTAR PDFs", "GIRAR PÁGINAS") ficando cortado/invisível
  na parte inferior da janela quando a lista de arquivos e as demais
  opções da tela já ocupavam todo o espaço vertical disponível —
  especialmente perceptível com escala de DPI do Windows acima de
  100%. Os painéis agora têm rolagem própria, garantindo que todos os
  botões e controles fiquem sempre acessíveis, independentemente do
  tamanho da janela ou da escala de tela.
- Reduz a altura padrão da lista de arquivos e aumenta ligeiramente a
  altura padrão da janela para que o conteúdo caiba sem rolagem na
  maioria dos casos comuns.

## [1.0.1] - 2026-09-15

### Corrigido

- Melhora o contraste e a aparência dos botões em toda a interface:
  o botão secundário ("Selecionar pasta", "Remover selecionado",
  "Subir"/"Descer") agora usa fundo branco com borda visível em vez
  de se confundir com o fundo da página.
- Corrige o estado desabilitado dos botões principais (ex.: "INVERTER
  PÁGINAS", "CANCELAR"), que antes ficava com uma cor "lavada" da cor
  original e parecia quebrado; agora usa um cinza neutro consistente
  enquanto a ação não está disponível.
- Centraliza a criação de botões em `ui/buttons.py`, eliminando
  duplicação de estilo entre `file_list.py`, `progress.py` e os
  painéis de ferramenta.

## [1.0.0] - 2026-09-15

### Adicionado

- Estrutura inicial do projeto (`src/`, `tests/`, arquitetura modular
  `ui/` + `tools/` + `utils/`).
- Ferramenta **Inverter páginas**, com preservação opcional da
  estrutura de subpastas.
- Ferramenta **Juntar PDFs**, com ordenação natural, por caminho, por
  data de modificação e ordem manual (arrastar-e-soltar + subir/descer).
- Ferramenta **Separar PDF**, com os modos "uma página por arquivo" e
  "páginas/intervalos específicos".
- Ferramenta **Girar páginas** (90°/180°/270°), em todas as páginas ou
  em páginas específicas.
- Ferramenta **Imagens → PDF**, com tratamento de transparência (fundo
  branco) e reordenação manual.
- Seleção de arquivos e de pastas com busca recursiva em subpastas,
  em thread separada (interface nunca trava).
- Deduplicação automática de arquivos por caminho absoluto normalizado.
- Geração segura de nomes de saída (nunca sobrescreve arquivos
  existentes).
- Barra de progresso real, cancelamento seguro e resumo final para
  todas as operações em lote.
- Identidade visual completa (paleta azul `#1E90FF`, menu lateral,
  cards brancos, DPI awareness no Windows).
- Logging local (sem registrar conteúdo de documentos).
- Suíte de testes automatizados (`pytest`) para ordenação natural,
  parsing de intervalos, nomes duplicados, busca recursiva e
  preservação de estrutura de pastas.
- Scripts `EXECUTAR_MAX_PDF.bat` e `GERAR_EXE.bat`, sem caminhos fixos
  de máquina.

### Notas

- Primeira versão estável do Max PDF, cobrindo as cinco ferramentas
  principais do escopo inicial. Arquitetura preparada para receber
  novas ferramentas sem alterar as existentes.
