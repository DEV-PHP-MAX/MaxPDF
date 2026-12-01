/* Max PDF — interface (GSAP + Flip + SplitText + Lucide, tudo local). */
(() => {
  "use strict";

  gsap.registerPlugin(Flip, SplitText);

  // `?motion` força as animações mesmo com "reduzir movimento" (para testes).
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches && !location.search.includes("motion");
  // Reduzir movimento: tudo chega ao estado final quase na hora.
  if (RM) gsap.globalTimeline.timeScale(25);
  const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const MAX_ROWS = 400;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  /* ---------- Ícones ---------- */
  const pascal = (n) => n.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());
  function ic(name) {
    const node = lucide.icons[pascal(name)];
    if (!node) return "";
    const el = lucide.createElement(node);
    el.setAttribute("class", `lucide lucide-${name}`);
    el.setAttribute("aria-hidden", "true");
    return el.outerHTML;
  }
  function hydrateIcons(root = document) {
    $$("i[data-icon]", root).forEach((i) => {
      const tpl = document.createElement("template");
      tpl.innerHTML = ic(i.dataset.icon);
      i.replaceWith(tpl.content.firstChild || document.createTextNode(""));
    });
  }
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plural = (n, one, many) => `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;

  /* ---------- Ferramentas ---------- */
  const TOOLS = {
    reverse: {
      label: "Inverter páginas", icon: "arrow-down-up", eyebrow: "Lote",
      desc: "Coloca as páginas de trás para frente em quantos PDFs você quiser. O conteúdo não é recomprimido.",
      action: "Inverter páginas", folder: true, kind: "pdf",
    },
    merge: {
      label: "Juntar PDFs", icon: "layers", eyebrow: "Um arquivo final",
      desc: "Une vários PDFs em um só, na ordem da lista. Arraste as linhas para mudar a ordem.",
      action: "Juntar PDFs", folder: true, kind: "pdf", reorder: true,
    },
    organize: {
      label: "Organizar páginas", icon: "layout-grid", eyebrow: "Um documento",
      desc: "Veja as páginas em miniatura, arraste para mudar a ordem, gire ou exclua as que não quiser. O original não é alterado.",
      action: "Salvar PDF organizado", folder: false, kind: "pdf", single: true, pages: true,
    },
    split: {
      label: "Separar PDF", icon: "scissors", eyebrow: "Um documento",
      desc: "Gera um arquivo por página ou extrai só as páginas que você indicar.",
      action: "Separar PDF", folder: false, kind: "pdf", single: true,
    },
    rotate: {
      label: "Girar páginas", icon: "rotate-cw", eyebrow: "Lote",
      desc: "Gira todas as páginas, ou só algumas, em 90°, 180° ou 270°. Sem perder qualidade.",
      action: "Girar páginas", folder: true, kind: "pdf",
    },
    numbers: {
      label: "Numerar páginas", icon: "list-ordered", eyebrow: "Lote",
      desc: "Coloca o número em cada página, na posição e no formato que você escolher. Funciona em vários PDFs de uma vez.",
      action: "Numerar páginas", folder: true, kind: "pdf",
    },
    watermark: {
      label: "Marca d'água", icon: "stamp", eyebrow: "Lote",
      desc: "Escreve um texto transparente sobre todas as páginas, como CONFIDENCIAL, CÓPIA ou RASCUNHO.",
      action: "Aplicar marca d'água", folder: true, kind: "pdf",
    },
    password: {
      label: "Senha do PDF", icon: "lock", eyebrow: "Criptografia AES-256",
      desc: "Coloca uma senha para abrir o PDF, ou gera uma cópia sem a senha quando você sabe qual é.",
      action: "Colocar senha", folder: true, kind: "pdf",
      actionFor: (o) => (o.passwordMode === "remove" ? ["lock-open", "Tirar senha"] : ["lock", "Colocar senha"]),
    },
    compress: {
      label: "Comprimir PDF", icon: "minimize-2", eyebrow: "Arquivos menores",
      desc: "Reduz o tamanho dos PDFs para enviar por e-mail ou subir em sistemas com limite. O resultado nunca fica maior que o original.",
      action: "Comprimir", folder: true, kind: "pdf",
    },
    images: {
      label: "Imagens → PDF", icon: "image-plus", eyebrow: "JPG, PNG, WEBP, BMP, TIFF",
      desc: "Junta imagens em um único PDF, na ordem da lista. Transparências viram fundo branco.",
      action: "Gerar PDF", folder: true, kind: "img", reorder: true,
    },
    word2pdf: {
      label: "Word → PDF", icon: "file-output", eyebrow: "DOCX, DOC, RTF, ODT",
      desc: "Converte documentos do Word em PDF, um arquivo por documento, com fontes, tabelas e imagens como no original.",
      action: "Converter para PDF", folder: true, kind: "doc", word: true,
    },
    pdf2word: {
      label: "PDF → Word", icon: "file-pen", eyebrow: "Vira DOCX editável",
      desc: "Transforma PDFs em documentos do Word que dá para editar. Funciona melhor com PDFs que têm texto selecionável.",
      action: "Converter para Word", folder: true, kind: "pdf", word: true,
    },
  };
  // Palavras usadas nos avisos, conforme o tipo de arquivo da ferramenta.
  const WORDS = {
    pdf: { what: "PDFs", found: "encontrados", added: ["PDF adicionado", "PDFs adicionados"], none: "Nenhum PDF encontrado nessa pasta." },
    img: { what: "imagens", found: "encontradas", added: ["imagem adicionada", "imagens adicionadas"], none: "Nenhuma imagem compatível nessa pasta." },
    doc: { what: "documentos", found: "encontrados", added: ["documento adicionado", "documentos adicionados"], none: "Nenhum documento do Word nessa pasta." },
  };
  const wordsKey = (tool) => (TOOLS[tool] && TOOLS[tool].kind) || "pdf";
  const COMPRESS_HELP = {
    lossless: "Só reorganiza o arquivo por dentro. Nada visual muda, mas a redução costuma ser pequena.",
    balanced: "Imagens em 150 DPI: ótimo para tela, e-mail e impressão comum. É o melhor equilíbrio.",
    strong: "Imagens em 96 DPI: o menor arquivo possível, bom para e-mail. Na impressão pode perder nitidez.",
  };
  const ORDER = ["reverse", "merge", "organize", "split", "rotate", "numbers", "watermark", "password", "compress", "images", "word2pdf", "pdf2word"];
  const NAV_GROUPS = { reverse: "Organizar", numbers: "Editar e proteger", images: "Converter" };
  const SORTS = [
    ["name_asc", "A → Z"], ["name_desc", "Z → A"], ["path", "Pasta"], ["modified", "Data"], ["custom", "Manual"],
  ];

  const state = {
    active: "reverse",
    running: null,
    wordAvailable: true,
    t: {
      word2pdf: { items: [], opts: { keepStructure: true } },
      pdf2word: { items: [], opts: { keepStructure: true } },
      reverse: { items: [], opts: { keepStructure: true } },
      merge: { items: [], sort: "name_asc", opts: {} },
      split: { file: null, opts: { pagesMode: "all", pages: "" } },
      organize: { file: null, pages: [], order: [], opts: {} },
      rotate: { items: [], opts: { angle: 90, pagesMode: "all", pages: "", keepStructure: true } },
      password: { items: [], opts: { passwordMode: "add", password: "", password2: "", keepStructure: true } },
      compress: { items: [], opts: { level: "balanced", keepStructure: true } },
      numbers: { items: [], opts: { position: "bc", format: "page_n_of_t", start: 1, skipFirst: false, size: "medium", keepStructure: true } },
      watermark: { items: [], opts: { text: "CONFIDENCIAL", layout: "diagonal", color: "gray", opacity: "medium", keepStructure: true } },
      images: { items: [], opts: {} },
    },
  };

  /* ---------- API (pywebview ou simulação no navegador) ---------- */
  let api = null;
  const whenApi = new Promise((resolve) => {
    if (window.pywebview && window.pywebview.api) return resolve(window.pywebview.api);
    window.addEventListener("pywebviewready", () => resolve(window.pywebview.api));
    // Fora do app (preview no navegador) usa a simulação.
    setTimeout(() => { if (!window.pywebview) resolve(createMockApi()); }, 600);
  });

  /* ---------- Eventos vindos do Python ---------- */
  window.maxpdf = {
    receive({ event, payload }) {
      const fn = handlers[event];
      if (fn) fn(payload);
    },
  };
  const handlers = {
    state(p) { applyState(p, { enterNew: true }); },
    scan(p) {
      const el = $(`.scan[data-tool="${p.tool}"]`);
      if (!p.done) {
        const { what, found } = WORDS[wordsKey(p.tool)];
        if (el) { el.hidden = false; $(".scan-text", el).textContent = p.count ? `Procurando ${what}… ${p.count.toLocaleString("pt-BR")} ${found}` : `Procurando ${what}…`; }
        return;
      }
      if (el) el.hidden = true;
      if (p.error) return toast(`Erro ao procurar PDFs: ${p.error}`, "error");
      const dup = (p.count || 0) - (p.added || 0);
      const w = WORDS[wordsKey(p.tool)];
      if (!p.count) toast(w.none, "warn");
      else toast(`${plural(p.added, w.added[0], w.added[1])}${dup ? ` · ${dup} já estava${dup > 1 ? "m" : ""} na lista` : ""}.`, "success");
    },
    dropped(p) { if (p.message) toast(p.message, "error"); else reportAdded(p); },
    progress(p) { updateProgress(p); },
    done(p) { finishRun(p); },
  };

  function reportAdded(p) {
    const parts = [];
    const w = WORDS[wordsKey(p.tool)];
    if (p.added) parts.push(plural(p.added, w.added[0], w.added[1]));
    if (p.duplicates) parts.push(`${p.duplicates} repetido${p.duplicates > 1 ? "s" : ""} ignorado${p.duplicates > 1 ? "s" : ""}`);
    if (p.skipped) parts.push(`${p.skipped} incompatíve${p.skipped > 1 ? "is" : "l"} ignorado${p.skipped > 1 ? "s" : ""}`);
    if (!parts.length) return;
    toast(parts.join(" · "), p.added ? (p.skipped || p.duplicates ? "warn" : "success") : "warn");
  }

  function applyState(p, { enterNew = false, flip = false } = {}) {
    const t = state.t[p.tool];
    if (TOOLS[p.tool].single) {
      const changed = (t.file && t.file.full) !== (p.file && p.file.full);
      t.file = p.file;
      if (p.tool === "organize" && changed) {
        t.pages = p.pages || [];
        t.order = t.pages.map((_, i) => ({ i, rot: 0, turn: 0, del: false }));
        thumbs.clear();
      }
      if (state.active === p.tool && changed) {
        renderSingle(true);
        if (p.tool === "organize") renderPages(true);
      }
    } else {
      const before = new Set(t.items.map((i) => i.full));
      t.items = p.items;
      if (p.sort) t.sort = p.sort;
      if (state.active === p.tool) {
        const enter = enterNew ? new Set(p.items.filter((i) => !before.has(i.full)).map((i) => i.full)) : null;
        renderList({ enter, flip });
        if (p.tool === "merge") moveSeg($(".seg[data-opt=sort]"), t.sort);
      }
    }
    updateActionbar();
  }

  /* ---------- Navegação ---------- */
  const nav = $(".nav");
  const pill = $(".nav-pill");
  function buildNav() {
    ORDER.forEach((key) => {
      const t = TOOLS[key];
      if (NAV_GROUPS[key]) nav.insertAdjacentHTML("beforeend", `<div class="nav-label">${NAV_GROUPS[key]}</div>`);
      nav.insertAdjacentHTML("beforeend",
        `<button class="nav-item" data-tool="${key}" type="button" title="${esc(t.label)}">
          <span class="nav-ico">${ic(t.icon)}</span><span class="nav-text">${esc(t.label)}</span>
        </button>`);
    });
    nav.addEventListener("click", (e) => {
      const b = e.target.closest(".nav-item");
      if (b) switchTool(b.dataset.tool);
    });
  }
  function movePill(animate = true) {
    const item = $(`.nav-item[data-tool="${state.active}"]`);
    if (!item) return;
    $$(".nav-item").forEach((b) => b.classList.toggle("active", b === item));
    gsap.to(pill, { y: item.offsetTop, opacity: 1, duration: animate ? 0.55 : 0, ease: "back.out(1.5)" });
    if (animate) gsap.fromTo($(".nav-ico", item), { scale: 0.7, rotate: -12 }, { scale: 1, rotate: 0, duration: 0.6, ease: "elastic.out(1, 0.45)" });
  }

  let split = null;
  let switching = false;
  function switchTool(key, first = false) {
    if (!TOOLS[key] || (key === state.active && !first) || switching) return;
    state.active = key;
    whenApi.then((a) => a.set_active(key));
    movePill(!first);
    const view = $("#view");
    const inner = $(".view-inner", view);
    const go = () => {
      renderView();
      view.scrollTop = 0;
      animateViewIn();
      switching = false;
    };
    if (inner && !first) {
      switching = true;
      gsap.to(inner.children, { y: -12, autoAlpha: 0, duration: 0.22, stagger: 0.03, ease: "power2.in", onComplete: go });
    } else go();
  }

  function animateViewIn() {
    if (split) split.revert();
    const title = $(".title");
    split = SplitText.create(title, { type: "words,chars", mask: "words" });
    const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    tl.from(".eyebrow", { y: 10, autoAlpha: 0, duration: 0.45 })
      .from(split.chars, { yPercent: 110, duration: 0.7, stagger: 0.016, ease: "expo.out" }, "<0.05")
      .from(".desc", { y: 14, autoAlpha: 0, duration: 0.6 }, "<0.15")
      .from(".view-inner > .card", { y: 28, autoAlpha: 0, duration: 0.7, stagger: 0.08 }, "<0.1")
      .from(".row", { x: -14, autoAlpha: 0, duration: 0.45, stagger: { each: 0.025, amount: 0.4 } }, "<0.25");
  }

  /* ---------- Renderização da ferramenta ---------- */
  function renderView() {
    const key = state.active;
    const t = TOOLS[key];
    const noWord = t.word && !state.wordAvailable;
    const html = `
      <div class="view-inner">
        <header class="head">
          <div>
            <span class="eyebrow"><span class="eyebrow-ico">${ic(t.icon)}</span>${esc(t.eyebrow)}</span>
            <h1 class="title">${esc(t.label)}</h1>
            <p class="desc">${esc(t.desc)}</p>
          </div>
        </header>
        ${noWord ? noWordCard() : t.single ? singleCard(key) : dropzoneCard(key)}
        ${noWord ? "" : optionsCard(key)}
        ${t.single || noWord ? "" : listCard(key)}
        ${t.pages ? pagesCard() : ""}
      </div>`;
    $("#view").innerHTML = html;
    bindView(key);
    if (!t.single) renderList({ instant: true });
    else renderSingle(false);
    if (t.pages) renderPages(false);
    updateActionbar();
  }

  function dropzoneCard(key) {
    const t = TOOLS[key];
    const img = t.kind === "img";
    const doc = t.kind === "doc";
    const sheet = img ? "IMG" : doc ? "DOC" : "PDF";
    const what = img ? "imagens" : doc ? "documentos do Word" : "PDFs";
    return `
      <section class="card dropzone" data-zone>
        <div class="dz-art" aria-hidden="true">
          <span class="dz-sheet s1"></span><span class="dz-sheet s2"></span>
          <span class="dz-sheet s3 ${doc ? "doc" : ""}"><b>${sheet}</b></span>
        </div>
        <div class="dz-body">
          <h3>Arraste ${img ? "imagens" : `${what} ou pastas`} para cá</h3>
          <p>Ou escolha no computador. Pastas são lidas com todas as subpastas${img ? ", em ordem de nome" : ""}.</p>
          <div class="dz-actions">
            <button class="btn btn-primary" data-act="pick" type="button"><span class="btn-label">${ic("file-plus-2")}Selecionar ${img ? "imagens" : doc ? "documentos" : "PDFs"}</span></button>
            ${t.folder ? `<button class="btn" data-act="folder" type="button"><span class="btn-label">${ic("folder-open")}Selecionar pasta</span></button>` : ""}
          </div>
          <div class="scan" data-tool="${key}" hidden><span class="spinner"></span><span class="scan-text">Procurando ${WORDS[wordsKey(key)].what}…</span></div>
        </div>
      </section>`;
  }

  function singleCard(key) {
    const heading = key === "organize" ? "Escolha o PDF que vai organizar" : "Escolha o PDF que vai ser separado";
    return `
      <section class="card dropzone" data-zone>
        <div class="dz-art" aria-hidden="true">
          <span class="dz-sheet s1"></span><span class="dz-sheet s2"></span>
          <span class="dz-sheet s3"><b>PDF</b></span>
        </div>
        <div class="dz-body">
          <h3>${heading}</h3>
          <p>Arraste o arquivo para cá ou selecione no computador.</p>
          <div class="dz-actions">
            <button class="btn btn-primary" data-act="pick" type="button"><span class="btn-label">${ic("file-plus-2")}Selecionar PDF</span></button>
          </div>
        </div>
      </section>
      <section class="card single-card"><div class="single-slot"></div></section>`;
  }

  function noWordCard() {
    return `
      <section class="card notice">
        <div class="notice-ico">${ic("circle-alert")}</div>
        <div>
          <h3>Microsoft Word não encontrado</h3>
          <p>Esta conversão usa o Word instalado no computador para manter o documento fiel ao original.
          Instale o Microsoft Word (Microsoft 365 ou Office) e abra o Max PDF de novo.</p>
        </div>
      </section>`;
  }

  function seg(name, options, value) {
    return `<div class="seg" data-opt="${name}" role="radiogroup">
      <span class="seg-thumb"></span>
      ${options.map(([v, label, icon]) => `<button type="button" role="radio" data-v="${v}" class="${String(v) === String(value) ? "on" : ""}" aria-checked="${String(v) === String(value)}">${icon ? ic(icon) : ""}${esc(label)}</button>`).join("")}
    </div>`;
  }
  function switchCtl(name, checked) {
    return `<label class="switch"><input type="checkbox" data-opt="${name}" ${checked ? "checked" : ""}><span class="switch-track"></span><span class="switch-knob"></span></label>`;
  }
  function pagesField(o, placeholder) {
    return `<div class="collapse" data-collapse style="${o.pagesMode === "specific" ? "" : "height:0"}">
      <div class="opt-row" style="padding-top:2px">
        <div class="opt-label"><strong>Quais páginas?</strong><span>Separe por vírgula. Use hífen para intervalos.</span></div>
        <div class="field-wrap">
          <input class="field" data-opt="pages" value="${esc(o.pages)}" placeholder="${placeholder}" spellcheck="false" autocomplete="off">
          <span class="field-hint" data-hint></span>
        </div>
      </div>
    </div>`;
  }

  const POS_LABELS = {
    tl: "Em cima, à esquerda", tc: "Em cima, no centro", tr: "Em cima, à direita",
    bl: "Embaixo, à esquerda", bc: "Embaixo, no centro", br: "Embaixo, à direita",
  };
  function numberSample(o) {
    const n = Number(o.start) || 1;
    const t = n + 8;
    return { n: `${n}`, page_n: `Página ${n}`, page_n_of_t: `Página ${n} de ${t}`, n_of_t: `${n}/${t}` }[o.format];
  }
  function refreshNumberSample() {
    const o = state.t.numbers.opts;
    const el = $("[data-num-sample]");
    if (el) el.textContent = `Vai aparecer assim: ${numberSample(o)}${o.format.includes("of_t") ? " (9 = total de páginas de cada PDF)" : ""}`;
    const on = $("[data-pos] button.on span");
    if (on) on.textContent = String(Number(o.start) || 1);
    $$("[data-pos] button:not(.on) span").forEach((x) => (x.textContent = ""));
    updateActionbar();
  }
  // Prévia da marca d'água com as mesmas regras do PDF: cor, intensidade e
  // texto ocupando ~62% da diagonal (ou da largura, na horizontal).
  function refreshWatermarkPreview() {
    const o = state.t.watermark.opts;
    const sheet = $(".wm-sheet");
    const span = $("[data-wm-text]");
    if (!sheet || !span) return;
    const colors = { gray: "rgb(89,94,107)", red: "rgb(217,31,38)", blue: "rgb(31,89,217)" };
    const alpha = { light: 0.12, medium: 0.25, strong: 0.4 }[o.opacity];
    span.textContent = (o.text || "").trim() || " ";
    span.style.color = colors[o.color];
    span.style.opacity = Math.min(1, alpha * 1.6); // na tela pequena precisa de um pouco mais de contraste
    const w = sheet.clientWidth, h = sheet.clientHeight;
    const reach = (o.layout === "diagonal" ? Math.hypot(w, h) : w) * 0.62;
    span.style.fontSize = "20px";
    const natural = span.scrollWidth || 1;
    const size = Math.max(6, Math.min(48, (20 * reach) / natural));
    span.style.fontSize = `${size}px`;
    const angle = o.layout === "diagonal" ? -Math.atan2(h, w) * 180 / Math.PI : 0;
    gsap.to(span, { rotation: angle, duration: 0.45, ease: "back.out(1.6)" });
    const hint = $("[data-wm-hint]");
    if (hint) {
      const bad = [...(o.text || "")].some((ch) => ch.codePointAt(0) > 255 && !"—–‘’“”•…€".includes(ch));
      hint.textContent = bad ? "Este texto tem caracteres que a fonte do PDF não tem (emojis ou outros alfabetos)." : `${(o.text || "").length} de 60 caracteres.`;
      hint.classList.toggle("err", bad);
    }
    updateActionbar();
  }

  function passwordHelp(add) {
    return add
      ? "O PDF vai pedir esta senha para abrir. Guarde bem: sem ela, não dá para abrir o arquivo."
      : "A senha atual dos PDFs. Deixe vazio se eles abrem sem senha e só bloqueiam impressão ou cópia.";
  }
  function passwordInput(name, value, placeholder) {
    return `<div class="pw-wrap">
      <input class="field" type="password" data-opt="${name}" value="${esc(value)}" placeholder="${placeholder}" autocomplete="new-password" spellcheck="false">
      <button class="mini pw-eye" type="button" data-reveal aria-label="Mostrar senha">${ic("eye")}</button>
    </div>`;
  }
  function checkPasswordMatch() {
    const hint = $("[data-pw-hint]");
    const f2 = $("input[data-opt=password2]");
    if (!hint || !f2) return;
    const o = state.t.password.opts;
    const bad = !!o.password2 && o.password !== o.password2;
    f2.classList.toggle("invalid", bad);
    hint.classList.toggle("err", bad);
    hint.textContent = bad ? "As senhas não são iguais." : o.password2 ? "As senhas conferem." : "";
  }

  function optionsCard(key) {
    const o = state.t[key].opts;
    const keep = `
      <div class="opt-row">
        <div class="opt-label"><strong>Manter estrutura de pastas</strong><span>Recria as subpastas de origem dentro do destino.</span></div>
        ${switchCtl("keepStructure", o.keepStructure)}
      </div>`;
    if (key === "reverse") return `<section class="card options">${keep}</section>`;
    if (TOOLS[key].word) {
      const tip = key === "word2pdf"
        ? "A conversão é feita pelo Microsoft Word deste computador, em segundo plano. Documentos abertos no seu Word não são afetados."
        : "Feito pelo Microsoft Word deste computador. PDFs digitalizados (fotos de papel) viram imagens no Word, sem texto editável.";
      return `<section class="card options">${keep}<div class="divider"></div>
        <div class="note">${ic("info")}<span>${tip}</span></div></section>`;
    }
    if (key === "merge") {
      return `<section class="card options">
        <div class="opt-row">
          <div class="opt-label"><strong>Ordem dos arquivos</strong><span>Arrastar uma linha muda para “Manual”.</span></div>
          ${seg("sort", SORTS, state.t.merge.sort)}
        </div></section>`;
    }
    if (key === "split") {
      return `<section class="card options">
        <div class="opt-row">
          <div class="opt-label"><strong>Como separar</strong><span>O arquivo original não é alterado.</span></div>
          ${seg("pagesMode", [["all", "Uma página por arquivo", "files"], ["specific", "Páginas específicas", "list-checks"]], o.pagesMode)}
        </div>
        ${pagesField(o, "ex.: 1-3, 5, 8-10")}
      </section>`;
    }
    if (key === "numbers") {
      return `<section class="card options">
        <div class="opt-row">
          <div class="opt-label"><strong>Posição</strong><span>Clique no lugar da página onde o número deve aparecer.</span></div>
          <div class="pos-page" data-pos role="radiogroup" aria-label="Posição do número">
            ${["tl", "tc", "tr", "bl", "bc", "br"].map((v) => `<button type="button" role="radio" data-v="${v}" class="${o.position === v ? "on" : ""}" aria-checked="${o.position === v}" aria-label="${POS_LABELS[v]}"><span></span></button>`).join("")}
            <i class="pos-lines" aria-hidden="true"></i>
          </div>
        </div>
        <div class="divider"></div>
        <div class="opt-row">
          <div class="opt-label"><strong>Formato</strong><span data-num-sample>Vai aparecer assim: ${esc(numberSample(o))}</span></div>
          ${seg("format", [["n", "1"], ["page_n", "Página 1"], ["page_n_of_t", "Página 1 de 9"], ["n_of_t", "1/9"]], o.format)}
        </div>
        <div class="divider"></div>
        <div class="opt-row">
          <div class="opt-label"><strong>Tamanho e início</strong><span>Comece em outro número para continuar a numeração de outro documento.</span></div>
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
            ${seg("size", [["small", "P"], ["medium", "M"], ["large", "G"]], o.size)}
            <label class="inline-field">Começar em <input class="field field-num" type="number" min="1" max="99999" data-opt="start" value="${esc(o.start)}"></label>
          </div>
        </div>
        <div class="divider"></div>
        <div class="opt-row">
          <div class="opt-label"><strong>Não numerar a primeira página</strong><span>Para capas: ela conta na numeração, mas o número não aparece nela.</span></div>
          ${switchCtl("skipFirst", o.skipFirst)}
        </div>
        <div class="divider"></div>
        ${keep}
      </section>`;
    }
    if (key === "watermark") {
      return `<section class="card options wm-card">
        <div class="wm-layout">
          <div class="wm-fields">
            <div class="opt-row">
              <div class="opt-label"><strong>Texto</strong><span data-wm-hint>Até 60 caracteres.</span></div>
              <input class="field" data-opt="text" maxlength="60" value="${esc(o.text)}" placeholder="Ex.: CONFIDENCIAL" spellcheck="false" autocomplete="off">
            </div>
            <div class="divider"></div>
            <div class="opt-row">
              <div class="opt-label"><strong>Orientação</strong></div>
              ${seg("layout", [["diagonal", "Diagonal"], ["horizontal", "Horizontal"]], o.layout)}
            </div>
            <div class="opt-row">
              <div class="opt-label"><strong>Cor</strong></div>
              ${seg("color", [["gray", "Cinza"], ["red", "Vermelho"], ["blue", "Azul"]], o.color)}
            </div>
            <div class="opt-row">
              <div class="opt-label"><strong>Intensidade</strong><span>Mais clara atrapalha menos a leitura.</span></div>
              ${seg("opacity", [["light", "Clara"], ["medium", "Média"], ["strong", "Forte"]], o.opacity)}
            </div>
          </div>
          <figure class="wm-preview" aria-label="Prévia da marca d'água">
            <div class="wm-sheet"><i></i><i></i><i></i><i></i><i></i><i></i><span data-wm-text></span></div>
            <figcaption>Prévia</figcaption>
          </figure>
        </div>
        <div class="divider"></div>
        ${keep}
      </section>`;
    }
    if (key === "compress") {
      return `<section class="card options">
        <div class="opt-row">
          <div class="opt-label"><strong>Nível de compressão</strong><span data-level-help>${COMPRESS_HELP[o.level]}</span></div>
          ${seg("level", [["lossless", "Sem perder qualidade", "gem"], ["balanced", "Recomendado", "sparkles"], ["strong", "Máxima", "zap"]], o.level)}
        </div>
        <div class="divider"></div>
        <div class="note">${ic("info")}<span>Imagens com transparência, assinaturas e documentos escaneados em preto e branco não são alterados, para não perder nitidez.</span></div>
        <div class="divider"></div>
        ${keep}
      </section>`;
    }
    if (key === "password") {
      const add = o.passwordMode !== "remove";
      return `<section class="card options">
        <div class="opt-row">
          <div class="opt-label"><strong>O que fazer</strong><span>Os arquivos originais não são alterados.</span></div>
          ${seg("passwordMode", [["add", "Colocar senha", "lock"], ["remove", "Tirar senha", "lock-open"]], o.passwordMode)}
        </div>
        <div class="divider"></div>
        <div class="opt-row">
          <div class="opt-label"><strong>Senha</strong><span data-pw-help>${passwordHelp(add)}</span></div>
          ${passwordInput("password", o.password, add ? "Nova senha" : "Senha atual")}
        </div>
        <div class="collapse" data-collapse="confirm" style="${add ? "" : "height:0"}">
          <div class="opt-row" style="padding-top:2px">
            <div class="opt-label"><strong>Repita a senha</strong><span>Para não errar a digitação.</span></div>
            <div class="field-wrap">
              ${passwordInput("password2", o.password2, "Repita a senha")}
              <span class="field-hint" data-pw-hint></span>
            </div>
          </div>
        </div>
        <div class="divider"></div>
        ${keep}
      </section>`;
    }
    if (key === "rotate") {
      return `<section class="card options">
        <div class="opt-row">
          <div class="opt-label"><strong>Ângulo</strong><span>No sentido horário.</span></div>
          <div style="display:flex;align-items:center;gap:14px">
            ${seg("angle", [[90, "90°"], [180, "180°"], [270, "270°"]], o.angle)}
            <div class="angle-preview" aria-hidden="true"><div class="angle-page"></div></div>
          </div>
        </div>
        <div class="divider"></div>
        <div class="opt-row">
          <div class="opt-label"><strong>Páginas</strong><span>Escolha se gira o documento inteiro.</span></div>
          ${seg("pagesMode", [["all", "Todas"], ["specific", "Específicas"]], o.pagesMode)}
        </div>
        ${pagesField(o, "ex.: 1-3, 5, 8")}
        <div class="divider"></div>
        ${keep}
      </section>`;
    }
    return "";
  }

  function listCard(key) {
    const t = TOOLS[key];
    return `
      <section class="card list-card">
        <div class="card-head">
          <div class="card-title">${ic(t.kind === "img" ? "images" : "files")}${t.kind === "img" ? "Imagens" : "Arquivos"} <span class="count" data-count>0</span></div>
          <div class="list-tools">
            <button class="btn btn-ghost btn-sm" data-act="clear" type="button"><span class="btn-label">${ic("trash-2")}Limpar lista</span></button>
          </div>
        </div>
        <ul class="list" data-list></ul>
      </section>`;
  }

  /* ---------- Lista ---------- */
  function rowHtml(item, i, key) {
    const t = TOOLS[key];
    return `<li class="row" data-full="${esc(item.full)}" data-i="${i}">
      ${t.reorder ? `<span class="row-handle" title="Arraste para reordenar">${ic("grip-vertical")}</span>` : ""}
      <span class="row-idx">${i + 1}</span>
      <span class="file-ico ${t.kind === "img" ? "img" : t.kind === "doc" ? "doc" : ""}">${ic(t.kind === "img" ? "image" : t.kind === "doc" ? "file-type" : "file-text")}</span>
      <div class="row-main">
        <div class="row-name" title="${esc(item.name)}">${esc(item.name)}</div>
        <div class="row-path" title="${esc(item.full)}"><bdi>${esc(item.path)}</bdi></div>
      </div>
      <span class="row-size">${esc(item.size)}</span>
      <div class="row-actions">
        ${t.reorder ? `<button class="mini" data-act="up" type="button" aria-label="Subir">${ic("chevron-up")}</button>
        <button class="mini" data-act="down" type="button" aria-label="Descer">${ic("chevron-down")}</button>` : ""}
        <button class="mini del" data-act="remove" type="button" aria-label="Remover da lista">${ic("x")}</button>
      </div>
    </li>`;
  }

  function renderList({ enter = null, flip = false, instant = false } = {}) {
    const key = state.active;
    const list = $("[data-list]");
    if (!list) return;
    const items = state.t[key].items;
    const flipState = flip && items.length <= MAX_ROWS ? Flip.getState($$(".row", list)) : null;

    if (!items.length) {
      list.innerHTML = `<li class="empty"><div class="empty-ico">${ic(TOOLS[key].kind === "img" ? "image" : "inbox")}</div>
        Nenhum arquivo na lista ainda.</li>`;
    } else {
      const shown = items.slice(0, MAX_ROWS);
      list.innerHTML = shown.map((it, i) => rowHtml(it, i, key)).join("") +
        (items.length > MAX_ROWS ? `<li class="list-more">e mais ${(items.length - MAX_ROWS).toLocaleString("pt-BR")} arquivos (todos serão processados)</li>` : "");
    }
    if (instant) gsap.set(list.children, { clearProps: "all" });

    if (flipState) {
      Flip.from(flipState, { duration: 0.6, ease: "power3.inOut", stagger: 0.012, targets: $$(".row", list) });
    } else if (enter && enter.size) {
      const fresh = $$(".row", list).filter((r) => enter.has(r.dataset.full));
      gsap.from(fresh, { x: -18, autoAlpha: 0, duration: 0.5, ease: "power3.out", stagger: { each: 0.03, amount: 0.5 } });
    }
    setCount(items.length);
  }

  let lastCount = 0;
  function setCount(n) {
    const el = $("[data-count]");
    if (!el) return;
    const obj = { v: lastCount };
    gsap.to(obj, { v: n, duration: 0.5, ease: "power2.out", onUpdate: () => (el.textContent = Math.round(obj.v).toLocaleString("pt-BR")) });
    if (n !== lastCount) gsap.fromTo(el, { scale: 1.35 }, { scale: 1, duration: 0.5, ease: "back.out(2.5)" });
    lastCount = n;
  }

  function renderSingle(animate) {
    const slot = $(".single-slot");
    if (!slot) return;
    const f = state.t[state.active].file;
    // No Organizar, com o PDF aberto a área de soltar sai e as páginas ganham espaço.
    const zone = $("[data-zone]");
    if (zone && TOOLS[state.active].pages) zone.hidden = !!f;
    slot.innerHTML = f
      ? `<div class="single">
          <span class="file-ico">${ic("file-text")}</span>
          <div class="row-main"><div class="row-name">${esc(f.name)}</div><div class="row-path"><bdi>${esc(f.full)}</bdi></div></div>
          <span class="row-size">${esc(f.size)}</span>
          <button class="btn btn-sm" data-act="pick" type="button"><span class="btn-label">${ic("refresh-cw")}Trocar</span></button>
          <button class="mini del" data-act="remove-single" type="button" aria-label="Remover">${ic("x")}</button>
        </div>`
      : `<div class="empty">${"<div class=\"empty-ico\">" + ic("file-question") + "</div>"}Nenhum PDF selecionado.</div>`;
    if (animate) gsap.from(slot.firstElementChild, { y: 12, autoAlpha: 0, scale: 0.98, duration: 0.5, ease: "back.out(1.6)" });
  }

  /* ---------- Organizar páginas ---------- */
  const thumbs = new Map(); // índice original -> data URL
  let thumbQueue = new Set();
  let thumbTimer = null;
  let thumbObserver = null;

  function pagesCard() {
    return `
      <section class="card pages-card" data-pages-card hidden>
        <div class="card-head">
          <div class="card-title">${ic("layout-grid")}Páginas <span class="count" data-pages-count>0</span></div>
          <div class="list-tools">
            <button class="btn btn-ghost btn-sm" data-act="reset-pages" type="button"><span class="btn-label">${ic("undo-2")}Desfazer tudo</span></button>
          </div>
        </div>
        <p class="pages-hint">${ic("mouse-pointer-2")}Arraste uma página para mudar a ordem. Passe o mouse para girar ou excluir.
          No teclado: <kbd>Ctrl</kbd>+<kbd>←</kbd>/<kbd>→</kbd> move, <kbd>R</kbd> gira, <kbd>Delete</kbd> exclui.</p>
        <div class="pages" data-pages role="list"></div>
      </section>`;
  }

  function pageStats() {
    const order = state.t.organize.order;
    let kept = 0, deleted = 0, rotated = 0, moved = false;
    order.forEach((e, pos) => {
      if (e.del) deleted++; else kept++;
      if (!e.del && e.rot) rotated++;
      if (e.i !== pos) moved = true;
    });
    return { kept, deleted, rotated, moved };
  }

  function tileHtml(entry) {
    const page = state.t.organize.pages[entry.i] || { w: 1, h: 1.4 };
    const src = thumbs.get(entry.i);
    return `<div class="pg ${entry.del ? "deleted" : ""}" data-i="${entry.i}" tabindex="0" role="listitem">
      <div class="pg-thumb" style="--ar:${(page.w / page.h).toFixed(4)}">
        <span class="pg-skel"></span>
        <img alt="" draggable="false" ${src ? `src="${src}"` : ""} style="transform: rotate(${entry.turn}deg)">
        <span class="pg-badge">Excluída</span>
      </div>
      <div class="pg-foot"><span class="pg-num"></span><span class="pg-orig">pág. ${entry.i + 1}</span></div>
      <div class="pg-actions">
        <button class="mini" data-pg="ccw" type="button" aria-label="Girar para a esquerda">${ic("rotate-ccw")}</button>
        <button class="mini" data-pg="cw" type="button" aria-label="Girar para a direita">${ic("rotate-cw")}</button>
        <button class="mini del" data-pg="del" type="button" aria-label="${entry.del ? "Restaurar página" : "Excluir página"}">${ic(entry.del ? "undo-2" : "trash-2")}</button>
      </div>
    </div>`;
  }

  function renderPages(animate) {
    const card = $("[data-pages-card]");
    const grid = $("[data-pages]");
    if (!card || !grid) return;
    const t = state.t.organize;
    card.hidden = !t.file;
    if (!t.file) { grid.innerHTML = ""; return; }
    grid.innerHTML = t.order.map(tileHtml).join("");
    numberPages();
    observeThumbs();
    if (animate) {
      gsap.from(card, { y: 24, autoAlpha: 0, duration: 0.6, ease: "power3.out" });
      gsap.from($$(".pg", grid).slice(0, 40), { y: 18, scale: 0.94, autoAlpha: 0, duration: 0.5, ease: "back.out(1.5)", stagger: { each: 0.025, amount: 0.6 }, delay: 0.1 });
    }
  }

  // Numeração nova (só páginas mantidas) e contador do cartão.
  function numberPages() {
    let n = 0;
    $$(".pg").forEach((tile) => {
      const deleted = tile.classList.contains("deleted");
      $(".pg-num", tile).textContent = deleted ? "—" : String(++n);
      tile.setAttribute("aria-label", deleted
        ? `Página original ${+tile.dataset.i + 1}, excluída`
        : `Página ${n} (original ${+tile.dataset.i + 1})`);
    });
    const count = $("[data-pages-count]");
    if (count) count.textContent = `${n} de ${state.t.organize.order.length}`;
    updateActionbar();
  }

  function observeThumbs() {
    if (thumbObserver) thumbObserver.disconnect();
    thumbObserver = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const i = +en.target.dataset.i;
        thumbObserver.unobserve(en.target);
        if (!thumbs.has(i)) thumbQueue.add(i);
      });
      if (thumbQueue.size && !thumbTimer) thumbTimer = setTimeout(flushThumbs, 30);
    }, { root: $("#view"), rootMargin: "400px 0px" });
    $$(".pg").forEach((tile) => { if (!thumbs.has(+tile.dataset.i)) thumbObserver.observe(tile); });
  }

  async function flushThumbs() {
    thumbTimer = null;
    const batch = [...thumbQueue].slice(0, 12);
    batch.forEach((i) => thumbQueue.delete(i));
    if (!batch.length) return;
    const file = state.t.organize.file;
    const result = await (await whenApi).organize_thumbs(batch);
    if (file !== state.t.organize.file) return; // trocou de PDF no meio do caminho
    Object.entries(result || {}).forEach(([i, src]) => {
      const tile = $(`.pg[data-i="${i}"]`);
      if (!src) { if (tile) tile.classList.add("broken"); return; }
      thumbs.set(+i, src);
      const img = tile && $("img", tile);
      if (img) {
        img.src = src;
        gsap.fromTo(img, { autoAlpha: 0, scale: 0.96 }, { autoAlpha: 1, scale: 1, duration: 0.35, ease: "power2.out" });
      }
    });
    if (thumbQueue.size) thumbTimer = setTimeout(flushThumbs, 0);
  }

  function entryOf(tile) {
    return state.t.organize.order.find((e) => e.i === +tile.dataset.i);
  }

  function rotateTile(tile, delta) {
    const entry = entryOf(tile);
    entry.turn += delta;
    entry.rot = ((entry.turn % 360) + 360) % 360;
    gsap.to($("img", tile), { rotation: entry.turn, duration: 0.5, ease: "back.out(1.6)" });
    updateActionbar();
  }

  function toggleDelete(tile) {
    const entry = entryOf(tile);
    entry.del = !entry.del;
    tile.classList.toggle("deleted", entry.del);
    const btn = $("[data-pg=del]", tile);
    btn.innerHTML = ic(entry.del ? "undo-2" : "trash-2");
    btn.setAttribute("aria-label", entry.del ? "Restaurar página" : "Excluir página");
    gsap.fromTo(tile, { scale: entry.del ? 1 : 0.94 }, { scale: entry.del ? 0.94 : 1, duration: 0.4, ease: "back.out(2)" });
    numberPages();
  }

  // Lê a ordem atual dos quadros na tela e grava em state.
  function syncOrderFromDom() {
    const byIndex = new Map(state.t.organize.order.map((e) => [e.i, e]));
    state.t.organize.order = $$(".pg").map((tile) => byIndex.get(+tile.dataset.i));
    numberPages();
  }

  function moveTile(tile, delta) {
    const grid = tile.parentElement;
    const tiles = $$(".pg", grid);
    const to = tiles.indexOf(tile) + delta;
    if (to < 0 || to >= tiles.length) return;
    const st = Flip.getState(tiles);
    if (delta > 0) tiles[to].after(tile); else tiles[to].before(tile);
    Flip.from(st, { duration: 0.4, ease: "power3.inOut" });
    syncOrderFromDom();
    tile.focus();
  }

  function resetPages() {
    const t = state.t.organize;
    if (!t.file) return;
    const st = Flip.getState($$(".pg"));
    t.order = t.pages.map((_, i) => ({ i, rot: 0, turn: 0, del: false }));
    renderPages(false);
    Flip.from(st, { targets: $$(".pg"), duration: 0.6, ease: "power3.inOut", stagger: 0.01 });
  }

  function bindPages(view) {
    const grid = $("[data-pages]", view);
    if (!grid) return;
    grid.addEventListener("click", (e) => {
      const b = e.target.closest("[data-pg]");
      if (!b || state.running === "organize") return;
      const tile = b.closest(".pg");
      if (b.dataset.pg === "cw") rotateTile(tile, 90);
      else if (b.dataset.pg === "ccw") rotateTile(tile, -90);
      else toggleDelete(tile);
    });
    grid.addEventListener("keydown", (e) => {
      const tile = e.target.closest(".pg");
      if (!tile || e.target !== tile || state.running === "organize") return;
      if (e.ctrlKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); moveTile(tile, e.key === "ArrowLeft" ? -1 : 1); }
      else if (e.key === "r" || e.key === "R") { e.preventDefault(); rotateTile(tile, e.shiftKey ? -90 : 90); }
      else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); toggleDelete(tile); }
      else if (!e.ctrlKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        const tiles = $$(".pg", grid);
        const next = tiles[tiles.indexOf(tile) + (e.key === "ArrowLeft" ? -1 : 1)];
        if (next) { e.preventDefault(); next.focus(); }
      }
    });
    grid.addEventListener("pointerdown", (e) => {
      const tile = e.target.closest(".pg");
      if (!tile || e.target.closest("[data-pg]") || e.button !== 0 || state.running === "organize") return;
      startTileDrag(e, tile, grid);
    });
  }

  // Arrastar para reordenar em grade: o quadro segue o ponteiro e os outros
  // abrem espaço com Flip. Os eventos são ouvidos na janela: mover o quadro
  // no DOM durante o arraste cancelaria um setPointerCapture.
  function startTileDrag(e, tile, grid) {
    const start = { x: e.clientX, y: e.clientY };
    const rect0 = tile.getBoundingClientRect();
    const grab = { x: e.clientX - rect0.left, y: e.clientY - rect0.top };
    let dragging = false;
    let lastSwap = 0;

    const follow = (ev) => {
      gsap.set(tile, { x: 0, y: 0 });
      const r = tile.getBoundingClientRect();
      gsap.set(tile, { x: ev.clientX - grab.x - r.left, y: ev.clientY - grab.y - r.top });
    };
    // Coloca o quadro antes/depois do quadro que está sob o ponteiro.
    const place = (ev) => {
      tile.style.pointerEvents = "none";
      const over = document.elementFromPoint(ev.clientX, ev.clientY);
      tile.style.pointerEvents = "";
      const target = over && over.closest(".pg");
      if (!target || target === tile || target.parentElement !== grid) return false;
      const tr = target.getBoundingClientRect();
      const after = ev.clientX > tr.left + tr.width / 2;
      if ((after && target.nextElementSibling === tile) || (!after && target.previousElementSibling === tile)) return false;
      const others = $$(".pg", grid).filter((t) => t !== tile);
      const st = Flip.getState(others);
      if (after) target.after(tile); else target.before(tile);
      Flip.from(st, { duration: 0.3, ease: "power2.out" });
      return true;
    };
    const move = (ev) => {
      if (!dragging) {
        if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 6) return;
        dragging = true;
        tile.classList.add("dragging");
        gsap.to(tile, { scale: 1.05, duration: 0.2 });
      }
      ev.preventDefault();
      follow(ev);
      const now = performance.now();
      if (now - lastSwap < 90) return;
      if (place(ev)) { lastSwap = now; follow(ev); }
    };
    const up = (ev) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (!dragging) return;
      place(ev); // posição final, mesmo que o último movimento tenha sido rápido
      gsap.to(tile, { x: 0, y: 0, scale: 1, duration: 0.4, ease: "back.out(1.8)", onComplete: () => tile.classList.remove("dragging") });
      syncOrderFromDom();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  /* ---------- Interações da tela ---------- */
  function bindView(key) {
    const view = $("#view");
    view.onclick = async (e) => {
      const b = e.target.closest("[data-act]");
      if (!b || state.running === key) return;
      const a = await whenApi;
      const act = b.dataset.act;
      if (act === "pick") {
        const r = await a.pick_files(key);
        if (r && r.state) applyState(r.state, { enterNew: true });
        if (r && r.message) toast(r.message, "error");
        else if (r && !TOOLS[key].single) reportAdded({ ...r, tool: key });
      } else if (act === "folder") {
        await a.pick_folder(key);
      } else if (act === "clear") {
        const rows = $$(".row");
        if (!rows.length) return;
        gsap.to(rows.slice(0, 40), {
          x: 24, autoAlpha: 0, duration: 0.25, stagger: 0.015, ease: "power2.in",
          onComplete: async () => applyState(await a.clear(key)),
        });
      } else if (act === "remove") {
        const row = b.closest(".row");
        const i = +row.dataset.i;
        gsap.to(row, {
          x: 30, autoAlpha: 0, duration: 0.22, ease: "power2.in",
          onComplete: async () => {
            const st = await a.remove(key, [i]);
            const fs = Flip.getState($$(".row"));
            row.remove();
            Flip.from(fs, { duration: 0.35, ease: "power3.out" });
            state.t[key].items = st.items;
            setTimeout(() => applyState(st), 360);
          },
        });
      } else if (act === "up" || act === "down") {
        const i = +b.closest(".row").dataset.i;
        const j = act === "up" ? i - 1 : i + 1;
        if (j < 0 || j >= state.t[key].items.length) return;
        applyState(await a.move(key, i, j), { flip: true });
      } else if (act === "remove-single") {
        applyState(await a.clear(key));
      } else if (act === "reset-pages") {
        resetPages();
      }
    };

    bindPages(view);

    // Segmentados
    $$(".seg", view).forEach((s) => {
      requestAnimationFrame(() => moveSeg(s, null, true));
      s.addEventListener("click", async (e) => {
        const b = e.target.closest("button");
        if (!b || state.running === key) return;
        const name = s.dataset.opt;
        let v = b.dataset.v;
        moveSeg(s, v);
        if (name === "sort") {
          const a = await whenApi;
          applyState(await a.set_sort(v), { flip: true });
          return;
        }
        if (name === "angle") { v = +v; rotatePreview(v); }
        state.t[key].opts[name] = v;
        if (name === "pagesMode") toggleCollapse(v === "specific");
        if (name === "level") $("[data-level-help]").textContent = COMPRESS_HELP[v];
        if (key === "numbers") refreshNumberSample();
        if (key === "watermark") refreshWatermarkPreview();
        if (name === "passwordMode") {
          toggleCollapse(v === "add", "[data-collapse=confirm]");
          $("[data-pw-help]").textContent = passwordHelp(v === "add");
          $("input[data-opt=password]").placeholder = v === "add" ? "Nova senha" : "Senha atual";
        }
        updateActionbar();
      });
    });
    if (key === "rotate") rotatePreview(state.t.rotate.opts.angle, true);

    // Switch
    $$("input[type=checkbox][data-opt]", view).forEach((inp) => {
      inp.addEventListener("change", () => {
        state.t[key].opts[inp.dataset.opt] = inp.checked;
        gsap.fromTo(inp.parentElement, { scale: 0.92 }, { scale: 1, duration: 0.5, ease: "elastic.out(1, 0.5)" });
        updateActionbar();
      });
    });

    // Numerar: escolha de posição na miniatura de página
    const pos = $("[data-pos]", view);
    if (pos) {
      pos.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b || state.running === key) return;
        state.t.numbers.opts.position = b.dataset.v;
        $$("button", pos).forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-checked", on); });
        gsap.fromTo($("span", b), { scale: 0.4 }, { scale: 1, duration: 0.5, ease: "back.out(2.5)" });
        refreshNumberSample();
      });
    }
    $$("input[data-opt=start], input[data-opt=text]", view).forEach((inp) => {
      inp.addEventListener("input", () => {
        let v = inp.value;
        if (inp.dataset.opt === "start") v = Math.max(1, Math.min(99999, parseInt(v, 10) || 1));
        state.t[key].opts[inp.dataset.opt] = v;
        if (key === "numbers") refreshNumberSample();
        if (key === "watermark") refreshWatermarkPreview();
      });
    });
    if (key === "numbers") refreshNumberSample();
    if (key === "watermark") requestAnimationFrame(refreshWatermarkPreview);

    // Campos de senha: guardam no estado, conferem a repetição e mostram/escondem
    $$("input[data-opt=password], input[data-opt=password2]", view).forEach((inp) => {
      inp.addEventListener("input", () => {
        state.t[key].opts[inp.dataset.opt] = inp.value;
        checkPasswordMatch();
        updateActionbar();
      });
    });
    $$("[data-reveal]", view).forEach((b) => b.addEventListener("click", () => {
      const inp = b.previousElementSibling;
      const show = inp.type === "password";
      inp.type = show ? "text" : "password";
      b.innerHTML = ic(show ? "eye-off" : "eye");
      b.setAttribute("aria-label", show ? "Esconder senha" : "Mostrar senha");
    }));

    // Campo de páginas com validação
    const field = $("input[data-opt=pages]", view);
    if (field) {
      let timer;
      const validate = async () => {
        const hint = $("[data-hint]", view);
        const v = field.value.trim();
        state.t[key].opts.pages = v;
        if (!v) { field.classList.remove("invalid"); hint.textContent = ""; hint.classList.remove("err"); return; }
        const r = await (await whenApi).validate_pages(v);
        field.classList.toggle("invalid", !r.ok);
        hint.classList.toggle("err", !r.ok);
        hint.textContent = r.ok ? plural(r.count, "página selecionada", "páginas selecionadas") : r.message;
        if (!r.ok) gsap.fromTo(field, { x: -5 }, { x: 0, duration: 0.45, ease: "elastic.out(1.2, 0.3)" });
      };
      field.addEventListener("input", () => { state.t[key].opts.pages = field.value.trim(); clearTimeout(timer); timer = setTimeout(validate, 280); updateActionbar(); });
      if (field.value) validate();
    }

    // Arrastar para reordenar
    if (TOOLS[key].reorder) {
      const list = $("[data-list]", view);
      list.addEventListener("pointerdown", (e) => {
        const h = e.target.closest(".row-handle");
        if (h && state.running !== key) startDrag(e, h.closest(".row"), key);
      });
    }

    // Spotlight + folhas flutuando na dropzone
    const zone = $("[data-zone]", view);
    if (zone) {
      zone.addEventListener("pointermove", (e) => {
        const r = zone.getBoundingClientRect();
        zone.style.setProperty("--mx", `${e.clientX - r.left}px`);
        zone.style.setProperty("--my", `${e.clientY - r.top}px`);
      });
      if (!RM) {
        const sheets = $$(".dz-sheet", zone);
        gsap.to(sheets[2], { y: -6, duration: 2.4, ease: "sine.inOut", yoyo: true, repeat: -1 });
        zone.addEventListener("pointerenter", () => {
          gsap.to(sheets[0], { rotate: -20, x: -30, duration: 0.6, ease: "back.out(2)" });
          gsap.to(sheets[1], { rotate: 16, x: 30, duration: 0.6, ease: "back.out(2)" });
        });
        zone.addEventListener("pointerleave", () => {
          gsap.to(sheets[0], { rotate: -12, x: -18, duration: 0.6, ease: "power3.out" });
          gsap.to(sheets[1], { rotate: 9, x: 18, duration: 0.6, ease: "power3.out" });
        });
      }
    }
  }

  function moveSeg(s, value, instant = false) {
    if (!s) return;
    const btns = $$("button", s);
    let target = btns.find((b) => b.classList.contains("on"));
    if (value != null) target = btns.find((b) => b.dataset.v === String(value)) || target;
    btns.forEach((b) => { const on = b === target; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
    if (!target) return;
    gsap.to($(".seg-thumb", s), { x: target.offsetLeft, width: target.offsetWidth, duration: instant ? 0 : 0.5, ease: "back.out(1.3)" });
  }

  function rotatePreview(angle, instant = false) {
    gsap.to(".angle-page", { rotate: angle, duration: instant ? 0 : 0.8, ease: "back.out(1.8)" });
  }

  function toggleCollapse(open, selector = "[data-collapse]") {
    const c = $(selector);
    if (!c) return;
    if (open) {
      gsap.fromTo(c, { height: 0 }, { height: "auto", duration: 0.45, ease: "power3.out", onComplete: () => $("input", c).focus() });
      gsap.fromTo(c.firstElementChild, { autoAlpha: 0, y: -8 }, { autoAlpha: 1, y: 0, duration: 0.4, delay: 0.1 });
    } else {
      gsap.to(c, { height: 0, duration: 0.35, ease: "power3.inOut" });
    }
  }

  function startDrag(e, row, key) {
    e.preventDefault();
    const list = row.parentElement;
    const from = +row.dataset.i;
    const startY = e.clientY;
    let shift = 0;
    // Eventos na janela: mover a linha no DOM cancelaria um setPointerCapture.
    row.classList.add("dragging");
    gsap.to(row, { scale: 1.015, duration: 0.2 });

    const move = (ev) => {
      const dy = ev.clientY - startY;
      gsap.set(row, { y: dy - shift });
      const local = dy - shift;
      const next = row.nextElementSibling;
      const prev = row.previousElementSibling;
      if (next && next.classList.contains("row") && local > next.offsetHeight / 2) {
        const st = Flip.getState(next);
        list.insertBefore(next, row);
        shift += next.offsetHeight + 2;
        gsap.set(row, { y: dy - shift });
        Flip.from(st, { duration: 0.25, ease: "power2.out" });
      } else if (prev && prev.classList.contains("row") && local < -prev.offsetHeight / 2) {
        const st = Flip.getState(prev);
        list.insertBefore(row, prev);
        shift -= prev.offsetHeight + 2;
        gsap.set(row, { y: dy - shift });
        Flip.from(st, { duration: 0.25, ease: "power2.out" });
      }
    };
    const up = async () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      gsap.to(row, { y: 0, scale: 1, duration: 0.35, ease: "back.out(2)", onComplete: () => row.classList.remove("dragging") });
      const rows = $$(".row", list);
      const to = rows.indexOf(row);
      rows.forEach((r, i) => { r.dataset.i = i; $(".row-idx", r).textContent = i + 1; });
      if (to !== from) {
        const st = await (await whenApi).move(key, from, to);
        state.t[key].items = st.items;
        if (st.sort) { state.t[key].sort = st.sort; moveSeg($(".seg[data-opt=sort]"), st.sort); }
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  /* ---------- Barra de ação ---------- */
  const actionbar = document.createElement("div");
  actionbar.className = "actionbar";
  actionbar.innerHTML = `
    <div class="ab-info"><div class="ab-title" data-ab-title></div><div class="ab-sub" data-ab-sub></div></div>
    <div class="progress">
      <div class="prog-top"><span class="prog-label" data-prog-label>Iniciando…</span><span class="prog-pct" data-prog-pct>0%</span></div>
      <div class="bar"><span class="bar-fill" data-bar></span></div>
      <div class="prog-meta"><span data-prog-count></span><span data-prog-time></span></div>
    </div>
    <div class="magnet-wrap"><button class="btn btn-primary btn-lg" data-run type="button"><span class="btn-label" data-run-label></span></button></div>
    <button class="btn btn-danger btn-lg" data-cancel type="button" hidden><span class="btn-label">${ic("square")}Cancelar</span></button>`;

  function summary(key) {
    const o = state.t[key].opts;
    const keep = o.keepStructure ? "mantendo as pastas" : "tudo na mesma pasta";
    const pages = o.pagesMode === "specific" ? (o.pages ? `páginas ${o.pages}` : "informe as páginas") : null;
    switch (key) {
      case "reverse": return `Saída em “PDFs_Invertidos”, ${keep}`;
      case "merge": return `Ordem: ${SORTS.find((s) => s[0] === state.t.merge.sort)[1]} · você escolhe onde salvar`;
      case "split": return pages ? `Extrair ${pages} em um novo arquivo` : "Um arquivo para cada página";
      case "organize": {
        const { kept, deleted, rotated, moved } = pageStats();
        const parts = [plural(kept, "página", "páginas")];
        if (deleted) parts.push(plural(deleted, "excluída", "excluídas"));
        if (rotated) parts.push(plural(rotated, "girada", "giradas"));
        if (moved) parts.push("ordem alterada");
        return `${parts.join(" · ")} · você escolhe onde salvar`;
      }
      case "rotate": return `${o.angle}° · ${pages || "todas as páginas"} · ${keep}`;
      case "numbers": return `${numberSample(o)} · ${POS_LABELS[o.position].toLowerCase()}${o.skipFirst ? " · sem número na capa" : ""} · saída em “PDFs_Numerados”`;
      case "watermark": return `“${o.text || "…"}” · ${o.layout === "diagonal" ? "diagonal" : "horizontal"} · saída em “PDFs_Marca_Dagua”, ${keep}`;
      case "compress": return `${{ lossless: "Sem perder qualidade", balanced: "Recomendado (150 DPI)", strong: "Máxima (96 DPI)" }[o.level]} · saída em “PDFs_Comprimidos”, ${keep}`;
      case "password": return o.passwordMode === "remove"
        ? `Saída em “PDFs_Sem_Senha”, ${keep}`
        : `AES-256 · saída em “PDFs_Protegidos”, ${keep}`;
      case "images": return "Na ordem da lista · você escolhe onde salvar";
      case "word2pdf": return `Saída em “PDFs_Convertidos”, ${keep}`;
      case "pdf2word": return `Saída em “Word_Convertidos”, ${keep}`;
    }
    return "";
  }

  function updateActionbar() {
    const key = state.active;
    const t = TOOLS[key];
    const n = t.single ? (state.t[key].file ? (t.pages ? pageStats().kept : 1) : 0) : state.t[key].items.length;
    const noun = { img: ["imagem", "imagens"], doc: ["documento", "documentos"] }[t.kind] || ["arquivo", "arquivos"];
    $("[data-ab-title]", actionbar).textContent = n
      ? (t.single ? state.t[key].file.name : `${plural(n, noun[0], noun[1])} na lista`)
      : (t.single ? "Nenhum PDF selecionado" : `Nenhum${t.kind === "img" ? "a imagem" : ` ${noun[0]}`} na lista`);
    $("[data-ab-sub]", actionbar).textContent = n ? summary(key)
      : t.pages && state.t[key].file ? "Todas as páginas estão marcadas para excluir" : "Adicione arquivos para começar";
    const [runIcon, runLabel] = t.actionFor ? t.actionFor(state.t[key].opts) : [t.icon, t.action];
    $("[data-run-label]", actionbar).innerHTML = `${ic(runIcon)}${esc(runLabel)}`;
    const busyElsewhere = state.running && state.running !== key;
    const noWord = t.word && !state.wordAvailable;
    $("[data-run]", actionbar).disabled = !n || !!busyElsewhere || noWord;
    if (noWord) $("[data-ab-sub]", actionbar).textContent = "Precisa do Microsoft Word instalado";
    if (busyElsewhere) $("[data-ab-sub]", actionbar).textContent = `Aguarde: “${TOOLS[state.running].label}” está em andamento`;
    const runningHere = state.running === key;
    actionbar.classList.toggle("running", runningHere);
    $("[data-run]", actionbar).parentElement.hidden = runningHere;
    $("[data-cancel]", actionbar).hidden = !runningHere;
  }

  async function startRun() {
    const key = state.active;
    if (state.running) return;
    const o = state.t[key].opts;
    if (key === "watermark" && !(o.text || "").trim()) {
      toast("Digite o texto da marca d'água.", "warn");
      const f = $("input[data-opt=text]");
      if (f) { f.focus(); gsap.fromTo(f, { x: -6 }, { x: 0, duration: 0.5, ease: "elastic.out(1.2, 0.3)" }); }
      return;
    }
    if (key === "password" && o.passwordMode !== "remove") {
      const problem = !o.password ? "Digite a senha que o PDF vai pedir." : o.password !== o.password2 ? "As duas senhas não são iguais." : null;
      if (problem) {
        toast(problem, "warn");
        const f = $(!o.password ? "input[data-opt=password]" : "input[data-opt=password2]");
        if (f) { f.focus(); gsap.fromTo(f, { x: -6 }, { x: 0, duration: 0.5, ease: "elastic.out(1.2, 0.3)" }); }
        return;
      }
    }
    if (o.pagesMode === "specific" && !(o.pages || "").trim()) {
      toast("Informe as páginas ou intervalos (ex.: 1-3, 5, 8-10).", "warn");
      const f = $("input[data-opt=pages]");
      if (f) { f.focus(); gsap.fromTo(f, { x: -6 }, { x: 0, duration: 0.5, ease: "elastic.out(1.2, 0.3)" }); }
      return;
    }
    const field = $("input[data-opt=pages]");
    if (o.pagesMode === "specific" && field && field.classList.contains("invalid")) {
      toast("Corrija o intervalo de páginas antes de continuar.", "warn");
      field.focus();
      return;
    }
    const a = await whenApi;
    const runOpts = key === "organize"
      ? { plan: state.t.organize.order.filter((e) => !e.del).map(({ i, rot }) => ({ i, rot })) }
      : o;
    const r = await a.run(key, runOpts);
    if (!r.started) { if (r.message) toast(r.message, "warn"); return; }
    state.running = key;
    gsap.set($("[data-bar]"), { scaleX: 0 });
    $("[data-prog-pct]").textContent = "0%";
    $("[data-prog-label]").textContent = "Iniciando…";
    $("[data-prog-count]").textContent = "";
    $("[data-prog-time]").textContent = "";
    updateActionbar();
    gsap.from(".actionbar .progress, .actionbar [data-cancel]", { y: 10, autoAlpha: 0, duration: 0.4, stagger: 0.06, ease: "power3.out" });
    $$(".dz-actions .btn, [data-act=clear]").forEach((b) => (b.disabled = true));
  }

  const pct = { v: 0 };
  function updateProgress(p) {
    if (p.tool !== state.running) return;
    const f = p.total ? p.current / p.total : 0;
    gsap.to($("[data-bar]"), { scaleX: f, duration: 0.35, ease: "power2.out", overwrite: true });
    gsap.to(pct, {
      v: f * 100, duration: 0.35, overwrite: true,
      onUpdate: () => { const el = $("[data-prog-pct]"); if (el) el.textContent = `${Math.round(pct.v)}%`; },
    });
    $("[data-prog-label]").textContent = p.label;
    $("[data-prog-count]").textContent = `${p.current.toLocaleString("pt-BR")} de ${p.total.toLocaleString("pt-BR")}`;
    $("[data-prog-time]").textContent = clock(p.elapsed);
  }
  const clock = (s) => { s = Math.round(s); const m = Math.floor(s / 60); return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };

  function finishRun(p) {
    if (p.tool === "password") {
      // A senha não fica na tela nem na memória da interface depois do uso.
      Object.assign(state.t.password.opts, { password: "", password2: "" });
      $$("input[data-opt=password], input[data-opt=password2]").forEach((i) => (i.value = ""));
      checkPasswordMatch();
    }
    gsap.to($("[data-bar]"), { scaleX: 1, duration: 0.3 });
    $("[data-prog-pct]").textContent = "100%";
    setTimeout(() => {
      state.running = null;
      pct.v = 0;
      updateActionbar();
      $$(".dz-actions .btn, [data-act=clear]").forEach((b) => (b.disabled = false));
      openModal(p);
    }, 350);
  }

  /* ---------- Modal de resumo ---------- */
  const modal = $("#modal");
  let lastFocus = null;
  function openModal(p) {
    lastFocus = document.activeElement;
    const nouns = { arquivo: ["arquivo", "arquivos"], página: ["página", "páginas"], imagem: ["imagem", "imagens"], documento: ["documento", "documentos"] }[p.noun] || ["item", "itens"];
    const ok = !p.cancelled && p.failed === 0 && p.succeeded > 0;
    const bad = p.succeeded === 0;
    const badge = $("#modalBadge");
    badge.className = "modal-badge" + (bad ? " bad" : ok ? "" : " warn");
    $("#modalTitle").textContent = p.cancelled ? "Processamento cancelado" : bad ? "Nada foi gerado" : ok ? "Tudo certo!" : "Concluído com avisos";
    $("#modalSub").textContent = p.cancelled
      ? `${p.processed} de ${p.total} concluídos antes de parar.`
      : bad ? "Nenhum item pôde ser processado. Veja os detalhes abaixo." : `Os arquivos novos estão na pasta de destino. Os originais não foram alterados.`;
    if (p.summary && p.succeeded) $("#modalSub").textContent = p.summary;
    $("#modalStats").innerHTML = `
      <div class="stat ok"><b data-to="${p.succeeded}">0</b><span>${p.succeeded === 1 ? nouns[0] : nouns[1]} com sucesso</span></div>
      <div class="stat ${p.failed ? "err" : ""}"><b data-to="${p.failed}">0</b><span>com erro</span></div>
      <div class="stat"><b>${esc(p.elapsed)}</b><span>tempo total</span></div>`;
    const errs = $("#modalErrors");
    errs.hidden = true;
    errs.innerHTML = p.errors.map((e) => `<div class="err-item"><b>${esc(e.item)}</b><span>${esc(e.message)}</span></div>`).join("");
    $("#modalActions").innerHTML = `
      ${p.outputDir && p.succeeded ? `<button class="btn btn-primary" data-m="open" type="button"><span class="btn-label">${ic("folder-open")}Abrir pasta</span></button>` : ""}
      ${p.errors.length ? `<button class="btn" data-m="errors" type="button"><span class="btn-label">${ic("triangle-alert")}Ver erros</span></button>` : ""}
      <button class="btn btn-ghost" data-m="close" type="button"><span class="btn-label">Fechar</span></button>`;
    $("#modalActions").onclick = async (e) => {
      const b = e.target.closest("[data-m]");
      if (!b) return;
      if (b.dataset.m === "open") (await whenApi).open_folder(p.outputDir);
      if (b.dataset.m === "errors") {
        errs.hidden = !errs.hidden;
        if (!errs.hidden) gsap.from(errs, { height: 0, autoAlpha: 0, duration: 0.4, ease: "power3.out", clearProps: "height" });
      }
      if (b.dataset.m === "close") closeModal();
    };

    modal.hidden = false;
    const box = $(".modal", modal);
    const ring = $(".ring", badge), mark = $(bad ? ".cross" : ".check", badge);
    [ring, mark].forEach((el) => { const L = el.getTotalLength(); gsap.set(el, { strokeDasharray: L, strokeDashoffset: L }); });
    const tl = gsap.timeline();
    tl.fromTo(modal, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25 })
      .fromTo(box, { y: 40, scale: 0.94, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 0.6, ease: "back.out(1.6)" }, "<")
      .to(ring, { strokeDashoffset: 0, duration: 0.6, ease: "power2.inOut" }, "-=0.3")
      .to(mark, { strokeDashoffset: 0, duration: 0.4, ease: "power3.out" }, "-=0.1")
      .fromTo(badge, { scale: 0.9 }, { scale: 1, duration: 0.6, ease: "elastic.out(1, 0.4)" }, "<")
      .from(".modal h2, .modal-sub, .stat, .modal-actions .btn", { y: 14, autoAlpha: 0, duration: 0.45, stagger: 0.05, ease: "power3.out" }, "-=0.7");
    $$("[data-to]", box).forEach((el) => {
      const o = { v: 0 };
      tl.to(o, { v: +el.dataset.to, duration: 1, ease: "power2.out", onUpdate: () => (el.textContent = Math.round(o.v).toLocaleString("pt-BR")) }, 0.4);
    });
    if (ok && !RM) tl.add(() => confetti($("#confetti")), 0.55);
    setTimeout(() => { const f = $(".modal-actions .btn", modal); if (f) f.focus(); }, 50);
  }
  function closeModal() {
    gsap.to(".modal", { y: 20, scale: 0.97, autoAlpha: 0, duration: 0.25, ease: "power2.in" });
    gsap.to(modal, { autoAlpha: 0, duration: 0.3, onComplete: () => { modal.hidden = true; if (lastFocus) lastFocus.focus(); } });
  }
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.hidden) closeModal();
    if (e.key === "Tab" && !modal.hidden) {
      const f = $$("button", modal).filter((b) => !b.hidden && b.offsetParent);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });

  function confetti(canvas) {
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    canvas.width = box.width * dpr; canvas.height = box.height * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    const css = getComputedStyle(document.documentElement);
    const colors = ["--accent", "--accent-2", "--accent-3", "--success", "--warning"].map((v) => css.getPropertyValue(v).trim());
    const cx = box.width / 2, cy = 76;
    const parts = Array.from({ length: 90 }, () => ({
      x: cx, y: cy, r: 3 + Math.random() * 4, c: colors[(Math.random() * colors.length) | 0],
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, life: 1,
      sq: Math.random() > 0.5,
    }));
    parts.forEach((p) => {
      const ang = Math.random() * Math.PI * 2, dist = 80 + Math.random() * 220;
      gsap.to(p, { x: cx + Math.cos(ang) * dist, y: cy + Math.sin(ang) * dist * 0.6 + 120 + Math.random() * 160, duration: 1.4 + Math.random() * 0.8, ease: "power3.out" });
      gsap.to(p, { life: 0, duration: 0.6, delay: 1 + Math.random() * 0.8, ease: "power1.in" });
    });
    const tick = () => {
      ctx.clearRect(0, 0, box.width, box.height);
      let alive = false;
      parts.forEach((p) => {
        if (p.life <= 0) return;
        alive = true;
        p.rot += p.vr;
        ctx.save(); ctx.globalAlpha = p.life; ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
        if (p.sq) ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); else { ctx.beginPath(); ctx.arc(0, 0, p.r / 1.4, 0, 7); ctx.fill(); }
        ctx.restore();
      });
      if (!alive) { gsap.ticker.remove(tick); ctx.clearRect(0, 0, box.width, box.height); }
    };
    gsap.ticker.add(tick);
  }

  /* ---------- Toasts ---------- */
  function toast(msg, kind = "info") {
    const icons = { info: "info", warn: "triangle-alert", error: "circle-alert", success: "check" };
    const el = document.createElement("div");
    el.className = `toast ${kind}`;
    el.setAttribute("role", "status");
    el.innerHTML = `<span class="toast-ico">${ic(icons[kind])}</span><span>${esc(msg)}</span>`;
    $("#toasts").appendChild(el);
    gsap.fromTo(el, { x: 40, autoAlpha: 0, scale: 0.96 }, { x: 0, autoAlpha: 1, scale: 1, duration: 0.5, ease: "back.out(1.6)" });
    gsap.to(el, { x: 30, autoAlpha: 0, duration: 0.35, delay: 3.6, ease: "power2.in", onComplete: () => el.remove() });
  }

  /* ---------- Arrastar arquivos do Explorer ---------- */
  function bindDropOverlay() {
    const ov = $("#dropOverlay");
    let depth = 0;
    const show = (on) => {
      gsap.to(ov, { autoAlpha: on ? 1 : 0, duration: 0.25 });
      if (on) gsap.fromTo(".drop-overlay-icon", { y: 10, scale: 0.9 }, { y: 0, scale: 1, duration: 0.5, ease: "back.out(2)" });
    };
    window.addEventListener("dragenter", (e) => {
      if (!e.dataTransfer || ![...e.dataTransfer.types].includes("Files")) return;
      e.preventDefault();
      if (depth++ === 0) {
        const t = TOOLS[state.active];
        $("#dropOverlayText").textContent = state.running
          ? "Aguarde o processamento terminar"
          : `Solte para adicionar em “${t.label}”`;
        show(true);
      }
    });
    window.addEventListener("dragover", (e) => e.preventDefault());
    window.addEventListener("dragleave", () => { if (--depth <= 0) { depth = 0; show(false); } });
    window.addEventListener("drop", (e) => { e.preventDefault(); depth = 0; show(false); });
  }

  /* ---------- Botão magnético ---------- */
  function magnetic(wrap, force = 0.3) {
    if (!FINE || RM) return;
    const el = wrap.firstElementChild;
    const xTo = gsap.quickTo(el, "x", { duration: 0.8, ease: "elastic.out(1, 0.4)" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.8, ease: "elastic.out(1, 0.4)" });
    wrap.addEventListener("pointermove", (e) => {
      const r = wrap.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * force);
      yTo((e.clientY - (r.top + r.height / 2)) * force);
    });
    wrap.addEventListener("pointerleave", () => { xTo(0); yTo(0); });
  }

  /* ---------- Tema ---------- */
  function bindTheme() {
    $("#themeToggle").addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("maxpdf-theme", next); } catch (e) { /* sem armazenamento */ }
    });
  }

  /* ---------- Abertura ---------- */
  function intro() {
    const pre = $(".preloader");
    document.documentElement.classList.add("ready");
    const enterApp = () => {
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.from(".sidebar", { x: -30, autoAlpha: 0, duration: 0.7 })
        .from(".brand, .nav-label, .nav-item, .sidebar-foot", { x: -16, autoAlpha: 0, duration: 0.5, stagger: 0.05 }, "<0.15")
        .add(() => { switchTool(state.active, true); movePill(false); }, "<0.1")
        .from(actionbar, { yPercent: 140, autoAlpha: 0, duration: 0.8, ease: "expo.out" }, "<0.3");
    };
    if (RM) { pre.remove(); switchTool(state.active, true); movePill(false); return; }
    // A logo se monta: fundo, folha de trás, folha da frente, dobra e o "M" se desenhando.
    const m = $(".lp-m", pre);
    const L = m.getTotalLength();
    gsap.set(m, { strokeDasharray: L, strokeDashoffset: L });
    gsap.set(".lp-bg, .lp-back, .lp-front, .lp-fold", { transformOrigin: "50% 50%" });
    gsap.timeline()
      .from(".lp-bg", { scale: 0.4, rotate: -25, autoAlpha: 0, duration: 0.7, ease: "back.out(1.7)" })
      .from(".lp-back", { y: 60, rotate: 10, autoAlpha: 0, duration: 0.55, ease: "power3.out" }, "-=0.3")
      .from(".lp-front", { y: 80, autoAlpha: 0, duration: 0.6, ease: "back.out(1.6)" }, "-=0.4")
      .from(".lp-fold", { scale: 0, transformOrigin: "100% 0%", duration: 0.35, ease: "back.out(2.5)" }, "-=0.25")
      .to(m, { strokeDashoffset: 0, duration: 0.55, ease: "power2.inOut" }, "-=0.15")
      .from(".preloader-word span", { yPercent: 110, duration: 0.6, stagger: 0.08, ease: "expo.out" }, "-=0.45")
      .to(".preloader-mark", { scale: 0.92, autoAlpha: 0, duration: 0.4, ease: "power2.in" }, "+=0.15")
      .to(pre, { clipPath: "inset(0 0 100% 0)", duration: 0.7, ease: "expo.inOut" }, "-=0.1")
      .add(enterApp, "-=0.45")
      .add(() => pre.remove());
  }

  /* ---------- Simulação (somente fora do app, para preview) ---------- */
  function createMockApi() {
    const q = Object.fromEntries(ORDER.filter((k) => !TOOLS[k].single).map((k) => [k, []]));
    let split = null, sort = "name_asc", n = 0;
    const fake = (tool) => {
      n++;
      const img = tool === "images";
      const name = img ? `Foto_${String(n).padStart(3, "0")}.jpg` : tool === "word2pdf" ? `Oficio_${n}_2026.docx` : `Lei_${n}_2026.pdf`;
      return { name, path: `Documentos\\Câmara\\${name}`, full: `C:\\Users\\Max\\Documentos\\Câmara\\${name}`, size: `${(Math.random() * 4 + 0.2).toFixed(1)} MB` };
    };
    let org = null;
    const orgPages = Array.from({ length: 14 }, (_, i) => (i === 4 ? { w: 842, h: 595 } : { w: 595, h: 842 }));
    const st = (tool) => tool === "split" ? { tool, file: split }
      : tool === "organize" ? { tool, file: org, pages: org ? orgPages : [] }
      : { tool, items: q[tool].slice(), sort };
    // Miniatura falsa: uma folha com o número da página.
    const fakeThumb = (i) => {
      const { w, h } = orgPages[i];
      const hue = (i * 47) % 360;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="#fff"/>` +
        `<rect x="40" y="40" width="${w - 80}" height="70" rx="10" fill="hsl(${hue} 70% 60%)"/>` +
        [0, 1, 2, 3, 4, 5].map((k) => `<rect x="40" y="${160 + k * 50}" width="${w - 80 - (k % 3) * 90}" height="16" rx="8" fill="#d8dce6"/>`).join("") +
        `<text x="50%" y="${h - 80}" font-family="Arial" font-size="120" font-weight="700" text-anchor="middle" fill="hsl(${hue} 60% 45%)">${i + 1}</text></svg>`;
      return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
    };
    const delay = (v) => new Promise((r) => setTimeout(() => r(v), 120));
    return {
      set_active() {}, get_info: () => delay({ version: "preview", wordAvailable: !location.search.includes("noword") }), get_state: (tool) => delay(st(tool)),
      pick_files: (tool) => {
        if (tool === "split") { split = { name: "Relatorio_Anual.pdf", full: "C:\\Docs\\Relatorio_Anual.pdf", size: "8.4 MB" }; return delay({ state: st(tool) }); }
        if (tool === "organize") { org = { name: "Ata_Sessao_2026.pdf", full: "C:\\Docs\\Ata_Sessao_2026.pdf", size: "3.1 MB" }; return delay({ state: st(tool), added: 1 }); }
        const k = 3 + ((Math.random() * 4) | 0);
        for (let i = 0; i < k; i++) q[tool].push(fake(tool));
        return delay({ state: st(tool), added: k, skipped: 0, duplicates: 0 });
      },
      pick_folder: (tool) => {
        let c = 0;
        window.maxpdf.receive({ event: "scan", payload: { tool, count: 0, done: false } });
        const it = setInterval(() => {
          c += 7;
          window.maxpdf.receive({ event: "scan", payload: { tool, count: c, done: false } });
          if (c >= 21) {
            clearInterval(it);
            for (let i = 0; i < 6; i++) q[tool].push(fake(tool));
            window.maxpdf.receive({ event: "scan", payload: { tool, count: 6, added: 6, done: true } });
            window.maxpdf.receive({ event: "state", payload: st(tool) });
          }
        }, 300);
        return delay(true);
      },
      organize_thumbs: (idx) => new Promise((r) => setTimeout(() => r(Object.fromEntries(idx.map((i) => [i, fakeThumb(i)]))), 250)),
      remove: (tool, idx) => { if (tool === "split") split = null; else if (tool === "organize") org = null; else idx.sort((a, b) => b - a).forEach((i) => q[tool].splice(i, 1)); return delay(st(tool)); },
      clear: (tool) => { if (tool === "split") split = null; else if (tool === "organize") org = null; else q[tool] = []; if (tool === "merge") sort = "name_asc"; return delay(st(tool)); },
      move: (tool, a, b) => { const [x] = q[tool].splice(a, 1); q[tool].splice(b, 0, x); if (tool === "merge") sort = "custom"; return delay(st(tool)); },
      set_sort: (mode) => {
        sort = mode;
        const k = (s) => s.name.replace(/\d+/g, (d) => d.padStart(8, "0"));
        if (mode === "name_asc") q.merge.sort((a, b) => k(a).localeCompare(k(b)));
        if (mode === "name_desc") q.merge.sort((a, b) => k(b).localeCompare(k(a)));
        if (mode === "modified") q.merge.sort(() => Math.random() - 0.5);
        return delay(st("merge"));
      },
      validate_pages: (s) => {
        const ok = /^\s*\d+(\s*-\s*\d+)?(\s*,\s*\d+(\s*-\s*\d+)?)*\s*$/.test(s);
        return delay(ok ? { ok, count: s.split(",").length } : { ok, message: "Formato inválido. Use algo como 1-3, 5, 8-10." });
      },
      open_folder() {}, cancel() { this._cancel = true; },
      run(tool, opts) {
        const total = tool === "split" ? 12 : tool === "organize" ? opts.plan.length : q[tool].length;
        let i = 0; this._cancel = false; const t0 = Date.now();
        const it = setInterval(() => {
          i++;
          window.maxpdf.receive({ event: "progress", payload: { tool, current: i, total, label: tool === "split" ? `pagina_${i}.pdf` : tool === "organize" ? `página ${opts.plan[i - 1].i + 1}` : (q[tool][i - 1] || {}).name, elapsed: (Date.now() - t0) / 1000 } });
          if (i >= total || this._cancel) {
            clearInterval(it);
            const failed = total > 4 ? 1 : 0;
            window.maxpdf.receive({ event: "done", payload: { tool, noun: tool === "split" || tool === "organize" ? "página" : tool === "images" ? "imagem" : tool === "word2pdf" ? "documento" : "arquivo", total, succeeded: i - failed, failed, processed: i, cancelled: this._cancel, elapsed: "3 s", outputDir: "C:\\Saida", summary: tool === "compress" ? "De 45,2 MB para 6,8 MB (85% menor, 38,4 MB economizados)." : null, errors: failed ? [{ item: "Lei_2_2026.pdf", message: "PDF protegido por senha" }] : [] } });
          }
        }, 260);
        return delay({ started: true });
      },
    };
  }

  /* ---------- Início ---------- */
  function init() {
    hydrateIcons();
    buildNav();
    $("#main").appendChild(actionbar);
    $("[data-run]", actionbar).addEventListener("click", startRun);
    $("[data-cancel]", actionbar).addEventListener("click", async () => {
      $("[data-prog-label]").textContent = "Cancelando… o arquivo atual termina antes.";
      $("[data-cancel]").disabled = true;
      (await whenApi).cancel(state.running);
      setTimeout(() => ($("[data-cancel]").disabled = false), 400);
    });
    magnetic($(".magnet-wrap", actionbar));
    bindTheme();
    bindDropOverlay();
    window.addEventListener("resize", () => { movePill(false); $$(".seg").forEach((s) => moveSeg(s, null, true)); });

    whenApi.then(async (a) => {
      api = a;
      const info = await a.get_info();
      state.wordAvailable = info.wordAvailable !== false;
      if (!state.wordAvailable) {
        $$(".nav-item").filter((b) => TOOLS[b.dataset.tool].word).forEach((b) => b.classList.add("unavailable"));
        if (TOOLS[state.active].word) renderView();
      }
      $("#version").textContent = `v${info.version}`;
      for (const k of ORDER) {
        const s = await a.get_state(k);
        if (s) applyState(s);
      }
    });
    document.fonts.ready.then(intro);
  }

  init();
})();
