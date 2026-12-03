import { api, sessaoAtual } from "./api.js";
import { confirmarExclusaoUsuario } from "./visao-admin.js";
import { telefoneBR } from "./avisos.js";
import { barras, colunasDuplas, CORES, proporcao, rosca } from "./graficos.js";
import { criarFiltroAcervo } from "./filtros-acervo.js";
import { atualizarNotificacoes } from "./notificacoes.js";
import { criarSeletor, normalizarBusca } from "./seletor.js";
import { situacaoReserva } from "./reservas.js";
import type { Categoria, Emprestimo, Exemplar, Leitor, Livro, Painel, Reserva } from "./tipos.js";
import { $, aviso, data, dinheiro, esc, mensagemDe, rotularTabelas, tentar } from "./ui.js";
import { abrirModal } from "./modal.js";
import { ligarCopiar, quadroSenhaProvisoria } from "./visao-senha.js";

// ---------- Painel ----------

function isoDe(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function desenharGraficos(p: Painel, livros: Livro[], todos: Emprestimo[]): string {
  // 1) Situação dos exemplares.
  const emprestados = p.exemplares - p.exemplaresDisponiveis - p.exemplaresReservados;
  const situacaoExemplares = rosca(
    [
      { rotulo: "Disponíveis", valor: p.exemplaresDisponiveis, cor: CORES.verde },
      { rotulo: "Emprestados", valor: emprestados, cor: CORES.ambar },
      { rotulo: "Separados (reserva)", valor: p.exemplaresReservados, cor: CORES.azul },
      { rotulo: "Baixados", valor: p.exemplaresBaixados, cor: CORES.cinza },
    ],
    "exemplares",
  );

  // 2) Empréstimos por situação.
  const ativos = todos.filter((e) => e.ativo);
  const porSituacao = proporcao([
    { rotulo: "Em dia", valor: ativos.filter((e) => !e.atrasado).length, cor: CORES.verde },
    { rotulo: "Em atraso", valor: ativos.filter((e) => e.atrasado).length, cor: CORES.vermelho },
    { rotulo: "Devolvidos", valor: todos.length - ativos.length, cor: CORES.cinza },
  ]);

  // 3) Exemplares por assunto (disponíveis x emprestados).
  const assuntos = new Map<string, { livres: number; total: number }>();
  for (const l of livros) {
    const a = assuntos.get(l.assunto) ?? { livres: 0, total: 0 };
    a.livres += l.disponiveis;
    a.total += l.total;
    assuntos.set(l.assunto, a);
  }
  const porAssunto = barras(
    [...assuntos.entries()]
      .sort((a, b) => b[1].total - a[1].total || a[0].localeCompare(b[0], "pt-BR"))
      .map(([rotulo, a]) => ({
        rotulo,
        segmentos: [
          { valor: a.livres, cor: CORES.verde, dica: "Disponíveis" },
          { valor: a.total - a.livres, cor: CORES.ambar, dica: "Emprestados ou separados" },
        ],
      })),
    [
      { rotulo: "Disponíveis", cor: CORES.verde },
      { rotulo: "Emprestados ou separados", cor: CORES.ambar },
    ],
  );

  // 4) Movimento dos últimos 7 dias: empréstimos e devoluções.
  const dias: { rotulo: string; valores: [number, number] }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const iso = isoDe(d);
    dias.push({
      rotulo: i === 0 ? "hoje" : `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`,
      valores: [todos.filter((e) => e.dataEmprestimo === iso).length, todos.filter((e) => e.dataDevolucao === iso).length],
    });
  }
  const movimento = colunasDuplas(dias, [
    { rotulo: "Empréstimos", cor: CORES.couro },
    { rotulo: "Devoluções", cor: CORES.ambar },
  ]);

  return `
    <article class="grafico"><h3>Situação dos exemplares</h3>${situacaoExemplares}</article>
    <article class="grafico"><h3>Empréstimos por situação</h3>${porSituacao}</article>
    <article class="grafico"><h3>Exemplares por assunto</h3>${porAssunto}</article>
    <article class="grafico"><h3>Movimento nos últimos 7 dias</h3>${movimento}</article>`;
}

export async function mostrarPainel(raiz: HTMLElement): Promise<void> {
  raiz.innerHTML = `
    <section class="cartao"><h2>Painel</h2><div id="cartoes" class="grade indicadores"></div></section>
    <section class="cartao"><h2>Gráficos</h2><div id="graficos" class="graficos"></div></section>`;
  try {
    const [p, livros, todos] = await Promise.all([api.painel(), api.buscarLivros(""), api.listarEmprestimos("todos")]);
    $("#graficos", raiz).innerHTML = desenharGraficos(p, livros, todos);
    const item = (rotulo: string, valor: string | number, extra = "", destaque = false): string =>
      `<div class="indicador ${destaque ? "alerta" : ""}"><span>${rotulo}</span><strong>${valor}</strong>${extra ? `<small>${extra}</small>` : ""}</div>`;
    $("#cartoes", raiz).innerHTML = [
      item("Empréstimos ativos", p.emprestimosAtivos),
      item("Em atraso", p.emprestimosAtrasados, "", p.emprestimosAtrasados > 0),
      item("Devoluções hoje", p.devolucoesHoje),
      item("Multas em aberto", p.multasEmAberto, dinheiro(p.valorMultasEmAberto), p.multasEmAberto > 0),
      item("Títulos", p.titulos),
      item("Exemplares em circulação", p.exemplares),
      item("Exemplares disponíveis", p.exemplaresDisponiveis),
      item("Exemplares baixados", p.exemplaresBaixados),
      item("Reservas na fila", p.reservasNaFila, p.exemplaresReservados ? `${p.exemplaresReservados} separado(s) p/ retirada` : ""),
    ].join("");
  } catch (e) {
    aviso(mensagemDe(e), "erro");
  }
}

// ---------- Balcão: empréstimo e devolução ----------

function linhaEmprestimo(e: Emprestimo, comAcoes: boolean): string {
  const situacao = e.atrasado
    ? `<span class="selo vermelho">Atrasado (${e.diasAtraso} dia(s))</span><br><small>multa estimada ${dinheiro(e.multaEstimada)}</small>`
    : `<span class="selo verde">Em dia</span>`;
  const acoes = comAcoes
    ? `<td class="acoes">
         <button data-devolver="${e.id}">Devolver</button>
         <button data-renovar="${e.id}" class="secundario" ${e.podeRenovar ? "" : "disabled"}
           title="${esc(e.motivoNaoRenova ?? "Renovar o prazo")}">Renovar</button>
       </td>`
    : "";
  return `<tr>
    <td>${esc(e.leitor)}<br><small>${esc(e.matricula)} · ${esc(telefoneBR(e.telefone))}</small></td>
    <td><strong>${esc(e.titulo)}</strong><br><small>Tombo ${esc(e.codigoTombo)}</small></td>
    <td>${data(e.dataEmprestimo)}</td>
    <td>${data(e.dataPrevista)}</td>
    <td>${situacao}${e.filaReserva > 0 ? `<br><small>${e.filaReserva} na fila de reserva</small>` : ""}</td>${acoes}</tr>`;
}

function situacaoLeitor(l: Leitor): string {
  return l.podeEmprestar
    ? `<span class="selo verde">Pode emprestar</span>`
    : `<span class="selo vermelho">${l.possuiPendencias ? "Com pendências" : "Limite atingido"}</span>`;
}

/** Exemplar com o autor do livro e quantos exemplares do mesmo título estão livres. */
type ExemplarComAutor = Exemplar & { autor: string; livres: number; total: number };

export async function mostrarBalcao(raiz: HTMLElement): Promise<void> {
  raiz.innerHTML = `
    <section class="cartao">
      <h2>Registrar empréstimo</h2>
      <p class="ajuda">Busque o leitor pelo nome ou RA e o exemplar pelo código de tombo ou pelo título do livro.
        O sistema confere se o exemplar está livre e se o leitor não tem atraso, multa em aberto ou limite atingido.</p>
      <form id="emprestar" class="form-emprestimo" autocomplete="off">
        <div id="sel-leitor"></div>
        <div id="sel-exemplar"></div>
        <button type="submit">Emprestar</button>
      </form>
    </section>
    <section class="cartao">
      <div class="cabeca-lista">
        <h2>Empréstimos em aberto</h2>
        <input id="filtro-abertos" type="search" placeholder="Filtrar por leitor, RA, título ou tombo" autocomplete="off" />
      </div>
      <div id="lista"></div>
    </section>`;

  const lista = $("#lista", raiz);
  let abertos: Emprestimo[] = [];

  const seletorLeitor = criarSeletor<Leitor>($("#sel-leitor", raiz), {
    rotulo: "Leitor",
    dica: "Nome ou RA (ex.: Ana, RA2024001)",
    textoBusca: (l) => `${l.nome} ${l.matricula} ${l.email}`,
    exato: (l, t) => normalizarBusca(l.matricula) === t,
    bloqueado: (l) => !l.ativo,
    opcao: (l) => `<div class="op-linha"><strong>${esc(l.nome)}</strong>${situacaoLeitor(l)}</div>
      <small>${esc(l.matricula)} · ${esc(l.categoria)} · ${l.emprestimosAtivos}/${l.limiteObras} obras</small>`,
    escolhido: (l) => `<strong>${esc(l.nome)}</strong> <small>${esc(l.matricula)}</small> ${situacaoLeitor(l)}`,
    vazio: "Nenhum leitor com esse nome ou RA.",
  });

  const seletorExemplar = criarSeletor<ExemplarComAutor>($("#sel-exemplar", raiz), {
    rotulo: "Exemplar",
    dica: "Código de tombo ou título (ex.: TB-0008, Dom Casmurro)",
    textoBusca: (x) => `${x.codigoTombo} ${x.titulo} ${x.autor}`,
    exato: (x, t) => normalizarBusca(x.codigoTombo) === t,
    // separado para reserva: só sai para o leitor que reservou (RF11)
    bloqueado: (x) =>
      x.situacao === "RESERVADO"
        ? x.reservadoPara?.matricula !== seletorLeitor.valor()?.matricula
        : x.situacao !== "DISPONIVEL",
    opcao: (x) => `<div class="op-linha"><strong>${esc(x.titulo)}</strong>
        <span class="qtd-livres ${x.livres === 0 ? "vermelho" : x.livres === 1 && x.total > 1 ? "amarelo" : "verde"}"
          title="Exemplares deste título livres agora"><strong>${x.livres}</strong> de ${x.total} livres</span></div>
      <small>Tombo ${esc(x.codigoTombo)}${x.autor ? ` · ${esc(x.autor)}` : ""} ·
        ${
          x.situacao === "DISPONIVEL"
            ? `<span class="txt-verde">este exemplar está livre</span>`
            : x.situacao === "RESERVADO" && x.reservadoPara
              ? `<span class="txt-azul">separado para ${esc(x.reservadoPara.leitor)} até ${data(x.reservadoPara.dataLimiteRetirada)}</span>`
              : x.situacao === "EMPRESTADO" ? "este exemplar está emprestado" : "indisponível"
        }</small>`,
    escolhido: (x) => `<strong>${esc(x.titulo)}</strong> <small>Tombo ${esc(x.codigoTombo)} · ${x.livres} de ${x.total} livres</small>`,
    vazio: "Nenhum exemplar com esse tombo ou título.",
    maximo: 10,
  });

  // escolheu o leitor: o cursor já vai para o exemplar
  $("#sel-leitor", raiz).addEventListener("escolha", () => seletorExemplar.focar());

  async function carregarOpcoes(): Promise<void> {
    try {
      const [leitores, exemplares, livros] = await Promise.all([
        api.listarLeitores(),
        api.listarTodosExemplares(),
        api.buscarLivros(""),
      ]);
      const autorPorLivro = new Map(livros.map((l) => [l.id, l.autor]));
      const contagem = new Map<number, { livres: number; total: number }>();
      for (const x of exemplares.filter((x) => x.situacao !== "BAIXADO")) {
        const c = contagem.get(x.livroId) ?? { livres: 0, total: 0 };
        c.total += 1;
        c.livres += x.situacao === "DISPONIVEL" ? 1 : 0;
        contagem.set(x.livroId, c);
      }
      seletorLeitor.definirItens(
        leitores.filter((l) => l.ativo).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
      );
      // disponíveis primeiro; baixados não aparecem
      seletorExemplar.definirItens(
        exemplares
          .filter((x) => x.situacao !== "BAIXADO")
          .map((x) => ({ ...x, autor: autorPorLivro.get(x.livroId) ?? "", ...(contagem.get(x.livroId) ?? { livres: 0, total: 0 }) }))
          .sort(
            (a, b) =>
              Number(b.situacao === "DISPONIVEL") - Number(a.situacao === "DISPONIVEL") ||
              Number(b.situacao === "RESERVADO") - Number(a.situacao === "RESERVADO") ||
              a.titulo.localeCompare(b.titulo, "pt-BR") ||
              a.codigoTombo.localeCompare(b.codigoTombo),
          ),
      );
    } catch (e) {
      aviso(mensagemDe(e), "erro");
    }
  }

  function desenharLista(): void {
    const termo = normalizarBusca($<HTMLInputElement>("#filtro-abertos", raiz).value);
    const itens = termo
      ? abertos.filter((e) => normalizarBusca(`${e.leitor} ${e.matricula} ${e.titulo} ${e.codigoTombo}`).includes(termo))
      : abertos;
    lista.innerHTML =
      abertos.length === 0
        ? `<p class="vazio">Nenhum empréstimo em aberto.</p>`
        : itens.length === 0
          ? `<p class="vazio">Nenhum empréstimo em aberto para “${esc($<HTMLInputElement>("#filtro-abertos", raiz).value)}”.</p>`
          : `<p class="contagem">${itens.length} de ${abertos.length} empréstimo(s)</p>
             <table><thead><tr><th>Leitor</th><th>Exemplar</th><th>Retirada</th><th>Devolver até</th><th>Situação</th><th></th></tr></thead>
             <tbody>${itens.map((e) => linhaEmprestimo(e, true)).join("")}</tbody></table>`;
  }
  $("#filtro-abertos", raiz).addEventListener("input", desenharLista);

  async function carregar(): Promise<void> {
    try {
      abertos = await api.listarEmprestimos("ativos");
      desenharLista();
    } catch (e) {
      aviso(mensagemDe(e), "erro");
    }
  }

  async function depoisDeMudar(): Promise<void> {
    await Promise.all([carregar(), carregarOpcoes()]);
    void atualizarNotificacoes();
  }

  $("#emprestar", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const leitor = seletorLeitor.valor();
    const exemplar = seletorExemplar.valor();
    const matricula = leitor?.matricula ?? seletorLeitor.textoDigitado();
    const tombo = exemplar?.codigoTombo ?? seletorExemplar.textoDigitado();
    if (!matricula || !tombo) {
      aviso(!matricula ? "Escolha o leitor." : "Escolha o exemplar.", "erro");
      (!matricula ? seletorLeitor : seletorExemplar).focar();
      return;
    }
    if (await tentar(() => api.emprestar(matricula, tombo), "Empréstimo registrado.")) {
      seletorLeitor.limpar();
      seletorExemplar.limpar();
      await depoisDeMudar();
    }
  });

  lista.addEventListener("click", async (ev) => {
    const alvo = ev.target as HTMLElement;
    const dev = alvo.closest<HTMLButtonElement>("[data-devolver]");
    const ren = alvo.closest<HTMLButtonElement>("[data-renovar]");
    if (dev) {
      try {
        const e = await api.devolver(Number(dev.dataset["devolver"]));
        const reserva = e.separadoPara ? ` Exemplar ${e.codigoTombo} separado para ${e.separadoPara} (reserva).` : "";
        aviso(
          (e.multa ? `Devolvido com atraso. Multa gerada: ${dinheiro(e.multa.valor)}.` : "Devolução registrada.") + reserva,
          e.multa ? "erro" : "ok",
        );
        await depoisDeMudar();
      } catch (e) {
        aviso(mensagemDe(e), "erro");
      }
    } else if (ren && (await tentar(() => api.renovar(Number(ren.dataset["renovar"])), "Empréstimo renovado."))) {
      await depoisDeMudar();
    }
  });
  await Promise.all([carregar(), carregarOpcoes()]);
}

// ---------- Atrasos ----------

export async function mostrarAtrasos(raiz: HTMLElement): Promise<void> {
  raiz.innerHTML = `<section class="cartao">
    <div class="cabeca-lista">
      <h2>Empréstimos em atraso</h2>
      <div class="cabeca-controles">
        <input id="filtro-atrasos" type="search" placeholder="Filtrar por leitor, RA, título ou tombo" autocomplete="off" />
        <select id="ordem-atrasos" aria-label="Ordenar atrasos">
          <option value="dias">Mais dias de atraso</option>
          <option value="leitor">Leitor (A–Z)</option>
          <option value="titulo">Título (A–Z)</option>
          <option value="prazo">Prazo mais antigo</option>
        </select>
      </div>
    </div>
    <p class="ajuda">A multa só é gerada na devolução; o valor estimado cresce a cada dia de atraso.</p><div id="lista"></div></section>`;

  const lista = $("#lista", raiz);
  const filtro = $<HTMLInputElement>("#filtro-atrasos", raiz);
  const ordem = $<HTMLSelectElement>("#ordem-atrasos", raiz);
  let atrasados: Emprestimo[] = [];

  function desenhar(): void {
    const termo = normalizarBusca(filtro.value);
    const comparar: Record<string, (a: Emprestimo, b: Emprestimo) => number> = {
      dias: (a, b) => b.diasAtraso - a.diasAtraso,
      leitor: (a, b) => a.leitor.localeCompare(b.leitor, "pt-BR"),
      titulo: (a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"),
      prazo: (a, b) => a.dataPrevista.localeCompare(b.dataPrevista),
    };
    const itens = atrasados
      .filter((e) => !termo || normalizarBusca(`${e.leitor} ${e.matricula} ${e.titulo} ${e.codigoTombo}`).includes(termo))
      .sort(comparar[ordem.value] ?? comparar["dias"]);
    const soma = itens.reduce((s, e) => s + e.multaEstimada, 0);
    lista.innerHTML =
      atrasados.length === 0
        ? `<p class="vazio">Nenhum atraso hoje.</p>`
        : itens.length === 0
          ? `<p class="vazio">Nenhum atraso para “${esc(filtro.value)}”.</p>`
          : `<p class="contagem">${itens.length} de ${atrasados.length} atraso(s) · multa estimada somada ${dinheiro(soma)}</p>
             <table><thead><tr><th>Leitor</th><th>Exemplar</th><th>Retirada</th><th>Devolver até</th><th>Situação</th></tr></thead>
             <tbody>${itens.map((e) => linhaEmprestimo(e, false)).join("")}</tbody></table>`;
  }
  filtro.addEventListener("input", desenhar);
  ordem.addEventListener("change", desenhar);

  try {
    atrasados = await api.listarEmprestimos("atrasados");
    desenhar();
  } catch (e) {
    aviso(mensagemDe(e), "erro");
  }
}

// ---------- Reservas (RF11) ----------

/** "vence hoje", "falta 1 dia", "faltam N dias" ou "venceu" para o prazo de retirada. */
function prazoRetirada(iso: string | null): string {
  if (!iso) {
    return "";
  }
  const n = -diasDesde(iso);
  return n < 0 ? "venceu" : n === 0 ? "vence hoje" : n === 1 ? "falta 1 dia" : `faltam ${n} dias`;
}

export async function mostrarReservas(raiz: HTMLElement): Promise<void> {
  raiz.innerHTML = `
    <section class="cartao">
      <h2>Reservar para um leitor</h2>
      <p class="ajuda">Só títulos sem exemplar livre podem ser reservados. Na devolução, o exemplar fica separado
        para o primeiro da fila, que é avisado e tem 3 dias para retirar; depois disso a vez passa ao próximo.</p>
      <form id="reservar" class="form-emprestimo" autocomplete="off">
        <div id="sel-leitor-res"></div>
        <div id="sel-livro-res"></div>
        <button type="submit">Reservar</button>
      </form>
    </section>
    <section class="cartao">
      <div class="cabeca-lista">
        <h2>Reservas</h2>
        <div class="cabeca-controles">
          <input id="filtro-reservas" type="search" placeholder="Filtrar por leitor, RA, título ou tombo" autocomplete="off" />
          <select id="status-reservas" aria-label="Quais reservas mostrar">
            <option value="ativas">Em andamento</option>
            <option value="todas">Histórico completo</option>
          </select>
        </div>
      </div>
      <div id="lista-reservas"></div>
    </section>`;

  const listaEl = $("#lista-reservas", raiz);
  const filtro = $<HTMLInputElement>("#filtro-reservas", raiz);
  const status = $<HTMLSelectElement>("#status-reservas", raiz);
  let reservas: Reserva[] = [];
  /** Próxima devolução prevista de cada título (para quem está na fila saber quando deve chegar). */
  let proximaDevolucao = new Map<string, Emprestimo>();

  const seletorLeitor = criarSeletor<Leitor>($("#sel-leitor-res", raiz), {
    rotulo: "Leitor",
    dica: "Nome ou RA (ex.: Ana, RA2024001)",
    textoBusca: (l) => `${l.nome} ${l.matricula} ${l.email}`,
    exato: (l, t) => normalizarBusca(l.matricula) === t,
    opcao: (l) => `<div class="op-linha"><strong>${esc(l.nome)}</strong>${situacaoLeitor(l)}</div>
      <small>${esc(l.matricula)} · ${esc(l.categoria)}</small>`,
    escolhido: (l) => `<strong>${esc(l.nome)}</strong> <small>${esc(l.matricula)}</small>`,
    vazio: "Nenhum leitor com esse nome ou RA.",
  });
  const seletorLivro = criarSeletor<Livro>($("#sel-livro-res", raiz), {
    rotulo: "Título sem exemplar livre",
    dica: "Título, autor ou ISBN",
    textoBusca: (l) => `${l.titulo} ${l.autor} ${l.isbn}`,
    exato: (l, t) => normalizarBusca(l.isbn) === t,
    opcao: (l) => `<div class="op-linha"><strong>${esc(l.titulo)}</strong>
        <span class="qtd-livres vermelho"><strong>0</strong> de ${l.total} livres</span></div>
      <small>${esc(l.autor)} · ${l.naFila ? `${l.naFila} na fila` : "ninguém na fila"}</small>`,
    escolhido: (l) => `<strong>${esc(l.titulo)}</strong> <small>${l.naFila} na fila</small>`,
    vazio: "Nenhum título indisponível com esse nome (os que têm exemplar livre não precisam de reserva).",
  });
  $("#sel-leitor-res", raiz).addEventListener("escolha", () => seletorLivro.focar());

  async function carregarOpcoes(): Promise<void> {
    try {
      const [leitores, livros] = await Promise.all([api.listarLeitores(), api.buscarLivros("")]);
      seletorLeitor.definirItens(leitores.filter((l) => l.ativo).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")));
      seletorLivro.definirItens(
        livros.filter((l) => l.disponiveis === 0 && l.total > 0).sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR")),
      );
    } catch (e) {
      aviso(mensagemDe(e), "erro");
    }
  }

  function desenhar(): void {
    const termo = normalizarBusca(filtro.value);
    const itens = reservas.filter(
      (r) => !termo || normalizarBusca(`${r.leitor} ${r.matricula} ${r.titulo} ${r.codigoTombo ?? ""}`).includes(termo),
    );
    if (reservas.length === 0) {
      listaEl.innerHTML = `<p class="vazio">${status.value === "ativas" ? "Nenhuma reserva em andamento." : "Nenhuma reserva registrada."}</p>`;
      return;
    }
    if (itens.length === 0) {
      listaEl.innerHTML = `<p class="vazio">Nenhuma reserva para “${esc(filtro.value)}”.</p>`;
      return;
    }
    const leitorCel = (r: Reserva): string =>
      `${esc(r.leitor)}<br><small>${esc(r.matricula)} · ${esc(telefoneBR(r.telefone))}</small>`;

    if (status.value === "todas") {
      listaEl.innerHTML = `<p class="contagem">${itens.length} de ${reservas.length} reserva(s)</p>
        <table><thead><tr><th>Título</th><th>Leitor</th><th>Pedido em</th><th>Situação</th><th></th></tr></thead>
        <tbody>${itens
          .map(
            (r) => `<tr><td><strong>${esc(r.titulo)}</strong></td><td>${leitorCel(r)}</td><td>${data(r.dataSolicitacao)}</td>
              <td>${situacaoReserva(r)}</td>
              <td class="acoes">${r.ativa ? `<button class="secundario" data-cancelar="${r.id}">Cancelar</button>` : ""}</td></tr>`,
          )
          .join("")}</tbody></table>`;
      return;
    }

    const aguardando = itens.filter((r) => r.situacao === "AGUARDANDO_RETIRADA");
    const naFila = itens.filter((r) => r.situacao === "NA_FILA");
    listaEl.innerHTML = `
      <h3 class="subtitulo">Aguardando retirada <span>${aguardando.length}</span></h3>
      ${
        aguardando.length === 0
          ? `<p class="vazio">Nenhum exemplar separado no momento.</p>`
          : `<table><thead><tr><th>Leitor</th><th>Exemplar separado</th><th>Avisado em</th><th>Retirar até</th><th></th></tr></thead>
             <tbody>${aguardando
               .map((r) => {
                 const prazo = prazoRetirada(r.dataLimiteRetirada);
                 return `<tr><td>${leitorCel(r)}</td>
                   <td><strong>${esc(r.titulo)}</strong><br><small>Tombo ${esc(r.codigoTombo)}</small></td>
                   <td>${data(r.dataAviso)}</td>
                   <td>${data(r.dataLimiteRetirada)}<br><small class="${prazo === "vence hoje" ? "txt-alerta" : ""}">${prazo}</small></td>
                   <td class="acoes"><button data-emprestar="${r.id}" title="Registra o empréstimo do exemplar separado para ${esc(r.leitor)}">Confirmar retirada</button>
                     <button class="secundario" data-cancelar="${r.id}">Cancelar</button></td></tr>`;
               })
               .join("")}</tbody></table>`
      }
      <h3 class="subtitulo">Na fila <span>${naFila.length}</span></h3>
      ${
        naFila.length === 0
          ? `<p class="vazio">Ninguém esperando.</p>`
          : `<table><thead><tr><th>Título</th><th>Posição</th><th>Leitor</th><th>Pedido em</th><th>Previsão</th><th></th></tr></thead>
             <tbody>${naFila
               .map((r) => {
                 const prox = proximaDevolucao.get(r.titulo);
                 const previsao = prox
                   ? `devolução prevista<br><small>${data(prox.dataPrevista)}${prox.atrasado ? ` · <span class="txt-alerta">atrasado ${prox.diasAtraso} dia(s)</span>` : ""}</small>`
                   : "—";
                 return `<tr><td><strong>${esc(r.titulo)}</strong><br><small>${esc(r.autor)}</small></td>
                   <td><span class="posicao">${r.posicaoFila}º</span> <small>de ${r.tamanhoFila}</small></td>
                   <td>${leitorCel(r)}</td><td>${data(r.dataSolicitacao)}</td><td>${previsao}</td>
                   <td class="acoes"><button disabled title="Ainda não há exemplar devolvido para este leitor. Quando um exemplar voltar, ele fica separado e a retirada é liberada aqui.">Confirmar retirada</button>
                     <button class="secundario" data-cancelar="${r.id}">Cancelar</button></td></tr>`;
               })
               .join("")}</tbody></table>
             <p class="ajuda">A retirada é liberada quando um exemplar do título é devolvido: ele fica separado para o 1º da fila e aparece em “Aguardando retirada”.</p>`
      }`;
  }

  async function carregar(): Promise<void> {
    try {
      const [lista, ativos] = await Promise.all([
        api.listarReservas(status.value === "todas" ? "todas" : "ativas"),
        api.listarEmprestimos("ativos"),
      ]);
      reservas = lista;
      proximaDevolucao = new Map();
      for (const e of [...ativos].sort((a, b) => a.dataPrevista.localeCompare(b.dataPrevista))) {
        if (!proximaDevolucao.has(e.titulo)) {
          proximaDevolucao.set(e.titulo, e);
        }
      }
      desenhar();
    } catch (e) {
      aviso(mensagemDe(e), "erro");
    }
  }

  async function depoisDeMudar(): Promise<void> {
    await Promise.all([carregar(), carregarOpcoes()]);
    void atualizarNotificacoes();
  }

  filtro.addEventListener("input", desenhar);
  status.addEventListener("change", () => void carregar());

  $("#reservar", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const leitor = seletorLeitor.valor();
    const livro = seletorLivro.valor();
    if (!leitor || !livro) {
      aviso(!leitor ? "Escolha o leitor." : "Escolha o título.", "erro");
      (!leitor ? seletorLeitor : seletorLivro).focar();
      return;
    }
    try {
      const r = await api.reservar(livro.id, leitor.matricula);
      aviso(`Reserva feita: ${r.leitor} é o ${r.posicaoFila}º da fila de “${r.titulo}”.`, "ok");
      seletorLeitor.limpar();
      seletorLivro.limpar();
      await depoisDeMudar();
    } catch (e) {
      aviso(mensagemDe(e), "erro");
    }
  });

  listaEl.addEventListener("click", async (ev) => {
    const alvo = ev.target as HTMLElement;
    const cancelar = alvo.closest<HTMLButtonElement>("[data-cancelar]");
    const emprestar = alvo.closest<HTMLButtonElement>("[data-emprestar]");
    if (cancelar) {
      const r = reservas.find((x) => x.id === Number(cancelar.dataset["cancelar"]));
      if (r && window.confirm(`Cancelar a reserva de ${r.leitor} para “${r.titulo}”?`)
          && (await tentar(() => api.cancelarReserva(r.id), "Reserva cancelada."))) {
        await depoisDeMudar();
      }
    } else if (emprestar) {
      const r = reservas.find((x) => x.id === Number(emprestar.dataset["emprestar"]));
      if (!r?.codigoTombo
          || !window.confirm(`Confirmar que ${r.leitor} retirou “${r.titulo}” (tombo ${r.codigoTombo})?
O empréstimo é registrado agora, com o prazo da categoria do leitor.`)) {
        return;
      }
      try {
        const e = await api.emprestar(r.matricula, r.codigoTombo);
        aviso(`Retirada confirmada: “${e.titulo}” está com ${e.leitor} até ${data(e.dataPrevista)}.`, "ok");
        await depoisDeMudar();
      } catch (err) {
        aviso(mensagemDe(err), "erro");
      }
    }
  });

  await Promise.all([carregar(), carregarOpcoes()]);
}

// ---------- Acervo: livros, exemplares, baixa ----------

/** Dias corridos entre uma data ISO (aaaa-mm-dd) e hoje. */
function diasDesde(iso: string): number {
  const [a, m, d] = iso.split("-").map(Number);
  const inicio = new Date(a ?? 0, (m ?? 1) - 1, d ?? 1);
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  return Math.round((hoje.getTime() - inicio.getTime()) / 86_400_000);
}

function rotuloDias(n: number): string {
  return n === 0 ? "hoje" : n === 1 ? "há 1 dia" : `há ${n} dias`;
}

/** Modal com os exemplares de um livro: situação, com quem está e há quanto tempo. */
async function abrirModalExemplares(livro: Livro, aoMudar: () => Promise<void>): Promise<void> {
  const modal = abrirModal(`Exemplares de “${livro.titulo}”`);
  modal.corpo.innerHTML = `<p class="ajuda">Carregando…</p>`;
  let mudou = false;

  async function desenhar(): Promise<void> {
    try {
      const [itens, ativos] = await Promise.all([api.listarExemplares(livro.id), api.listarEmprestimos("ativos")]);
      const porTombo = new Map(ativos.map((e) => [e.codigoTombo, e]));
      const emUso = itens.filter((x) => x.situacao !== "BAIXADO");
      const livres = emUso.filter((x) => x.situacao === "DISPONIVEL").length;
      const separados = emUso.filter((x) => x.situacao === "RESERVADO").length;

      const linha = (x: Exemplar): string => {
        const e = porTombo.get(x.codigoTombo);
        let situacao: string;
        let comQuem = "—";
        let tempo = "—";
        if (x.situacao === "DISPONIVEL") {
          situacao = `<span class="selo verde">Disponível</span>`;
        } else if (x.situacao === "BAIXADO") {
          situacao = `<span class="selo cinza">Baixado</span>`;
          tempo = x.dataBaixa ? `Baixa em ${data(x.dataBaixa)}<br><small>${esc(x.motivoBaixa)}</small>` : "—";
        } else if (x.situacao === "RESERVADO" && x.reservadoPara) {
          const p = x.reservadoPara;
          situacao = `<span class="selo azul">Separado (reserva)</span>`;
          comQuem = `${esc(p.leitor)}<br><small>${esc(p.matricula)} · ${esc(telefoneBR(p.telefone))}</small>`;
          tempo = `retirar até ${data(p.dataLimiteRetirada)}<br><small>${prazoRetirada(p.dataLimiteRetirada)}</small>`;
        } else if (e) {
          situacao = e.atrasado
            ? `<span class="selo vermelho">Atrasado ${e.diasAtraso} dia(s)</span>`
            : `<span class="selo amarelo">Emprestado</span>`;
          comQuem = `${esc(e.leitor)}<br><small>${esc(e.matricula)} · ${esc(telefoneBR(e.telefone))}</small>`;
          tempo = `${rotuloDias(diasDesde(e.dataEmprestimo))}<br><small>desde ${data(e.dataEmprestimo)} · devolver até ${data(e.dataPrevista)}</small>`;
        } else {
          situacao = `<span class="selo amarelo">${esc(x.situacao === "RESERVADO" ? "Reservado" : x.situacao)}</span>`;
        }
        return `<tr><td><strong>${esc(x.codigoTombo)}</strong></td><td>${situacao}</td><td>${comQuem}</td><td>${tempo}</td>
          <td class="acoes">${x.situacao === "BAIXADO" || x.situacao === "RESERVADO" ? "" : `<button class="perigo" data-baixa="${x.id}" data-tombo="${esc(x.codigoTombo)}">Dar baixa</button>`}</td></tr>`;
      };

      modal.corpo.innerHTML = `
        <div class="resumo-exemplares">
          <div><strong>${livres}</strong><span>disponível(is)</span></div>
          <div><strong>${emUso.length - livres - separados}</strong><span>emprestado(s)</span></div>
          ${separados ? `<div><strong>${separados}</strong><span>separado(s) p/ reserva</span></div>` : ""}
          ${livro.naFila ? `<div><strong>${livro.naFila}</strong><span>na fila</span></div>` : ""}
          <div><strong>${itens.length - emUso.length}</strong><span>baixado(s)</span></div>
          <p><em>${esc(livro.autor)}</em> · ${esc(livro.editora)} · ISBN ${esc(livro.isbn)}</p>
        </div>
        ${
          itens.length === 0
            ? `<p class="vazio">Nenhum exemplar cadastrado ainda.</p>`
            : `<table><thead><tr><th>Tombo</th><th>Situação</th><th>Com quem</th><th>Tempo</th><th></th></tr></thead>
               <tbody>${itens.map(linha).join("")}</tbody></table>`
        }
        <form id="novo-exemplar" class="linha form-exemplar">
          <input id="tombo-novo" placeholder="Novo código de tombo (ex.: TB-0015)" required autocomplete="off" />
          <button type="submit">Adicionar exemplar</button>
        </form>`;
      rotularTabelas(modal.corpo);
    } catch (e) {
      modal.corpo.innerHTML = `<p class="vazio">${esc(mensagemDe(e))}</p>`;
    }
  }

  modal.corpo.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const campo = $<HTMLInputElement>("#tombo-novo", modal.corpo);
    if (await tentar(() => api.cadastrarExemplar(livro.id, campo.value), "Exemplar cadastrado.")) {
      mudou = true;
      await desenhar();
    }
  });
  modal.corpo.addEventListener("click", async (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>("[data-baixa]");
    if (!b) {
      return;
    }
    const motivo = window.prompt(`Motivo da baixa do exemplar ${b.dataset["tombo"]} (perda, dano...):`);
    if (motivo && (await tentar(() => api.baixarExemplar(Number(b.dataset["baixa"]), motivo), "Baixa registrada."))) {
      mudou = true;
      await desenhar();
    }
  });
  modal.corpo.closest("dialog")?.addEventListener("close", () => {
    if (mudou) {
      void aoMudar();
    }
  });
  await desenhar();
}

export async function mostrarAcervo(raiz: HTMLElement): Promise<void> {
  raiz.innerHTML = `
    <section class="cartao">
      <h2>Cadastrar livro (título)</h2>
      <form id="novo-livro" class="grade-form">
        <input id="titulo" placeholder="Título" required />
        <input id="autor" placeholder="Autor" required />
        <input id="editora" placeholder="Editora" required />
        <input id="isbn" placeholder="ISBN" required />
        <input id="assunto" placeholder="Assunto" required />
        <button type="submit">Cadastrar livro</button>
      </form>
    </section>
    <section class="cartao">
      <h2>Acervo</h2>
      <div id="filtros"></div>
      <div id="livros"></div>
    </section>`;

  const livrosEl = $("#livros", raiz);
  let todos: Livro[] = [];

  function disponibilidade(l: Livro): string {
    const classe = l.total === 0 ? "cinza" : l.disponiveis === 0 ? "vermelho" : l.disponiveis === 1 && l.total > 1 ? "amarelo" : "verde";
    const fila = l.naFila ? `<br><small class="na-fila">${l.naFila} na fila de reserva</small>` : "";
    return `<span class="qtd-livres ${classe}"><strong>${l.disponiveis}</strong> de ${l.total}</span>${fila}`;
  }

  function desenhar(): void {
    const livros = filtro.filtrar(todos);
    livrosEl.innerHTML =
      livros.length === 0
        ? `<p class="vazio">Nenhum título encontrado com esses filtros.</p>`
        : `<p class="contagem">${livros.length} de ${todos.length} título(s)</p>
        <table><thead><tr><th>Título</th><th>Autor</th><th>Assunto</th><th>ISBN</th><th>Disponíveis</th><th></th></tr></thead>
        <tbody>${livros
          .map(
            (l) => `<tr><td><strong>${esc(l.titulo)}</strong></td><td>${esc(l.autor)}</td><td>${esc(l.assunto)}</td>
            <td class="isbn">${esc(l.isbn)}</td>
            <td>${disponibilidade(l)}</td>
            <td class="acoes"><button class="secundario" data-livro="${l.id}">Exemplares</button>
              <button class="perigo" data-excluir="${l.id}" data-titulo="${esc(l.titulo)}">Excluir</button></td></tr>`,
          )
          .join("")}</tbody></table>`;
  }

  const filtro = criarFiltroAcervo($("#filtros", raiz), desenhar);

  async function carregar(): Promise<void> {
    try {
      todos = await api.buscarLivros("");
      filtro.popular(todos);
      desenhar();
    } catch (e) {
      aviso(mensagemDe(e), "erro");
    }
  }

  $("#novo-livro", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const v = (id: string): string => $<HTMLInputElement>(`#${id}`, raiz).value;
    const dados = { titulo: v("titulo"), autor: v("autor"), editora: v("editora"), isbn: v("isbn"), assunto: v("assunto") };
    if (await tentar(() => api.cadastrarLivro(dados), "Livro cadastrado.")) {
      ($("#novo-livro", raiz) as HTMLFormElement).reset();
      await carregar();
    }
  });

  livrosEl.addEventListener("click", (ev) => {
    const alvo = ev.target as HTMLElement;
    const excluir = alvo.closest<HTMLButtonElement>("[data-excluir]");
    if (excluir) {
      const id = Number(excluir.dataset["excluir"]);
      const titulo = excluir.dataset["titulo"] ?? "";
      void (async () => {
        if (!window.confirm(`Excluir o livro “${titulo}” e todos os seus exemplares? Esta ação não pode ser desfeita.`)) {
          return;
        }
        if (await tentar(() => api.excluirLivro(id), "Livro excluído.")) {
          await carregar();
        }
      })();
      return;
    }
    const b = alvo.closest<HTMLButtonElement>("[data-livro]");
    const livro = b ? todos.find((l) => l.id === Number(b.dataset["livro"])) : undefined;
    if (livro) {
      void abrirModalExemplares(livro, carregar);
    }
  });
  await carregar();
}

// ---------- Leitores e multas ----------

export async function mostrarLeitores(raiz: HTMLElement): Promise<void> {
  raiz.innerHTML = `
    <section class="cartao">
      <h2>Cadastrar leitor</h2>
      <p class="ajuda">O sistema gera uma senha provisória para o leitor, que deve trocá-la no primeiro login.</p>
      <form id="novo-leitor" class="grade-form" autocomplete="off">
        <input id="nome" name="leitor-nome" placeholder="Nome completo" required autocomplete="off" />
        <input id="email" name="leitor-contato" type="email" placeholder="E-mail do leitor" required autocomplete="off" />
        <input id="matricula" name="leitor-ra" placeholder="Matrícula / RA" required autocomplete="off" />
        <input id="telefone" name="leitor-tel" type="tel" placeholder="Telefone com DDD" required autocomplete="off" />
        <select id="categoria" required></select>
        <button type="submit">Cadastrar leitor</button>
      </form>
      <div id="senha-leitor"></div>
    </section>
    <section class="cartao" id="sec-multas">
      <div class="cabeca-lista">
        <h2>Multas em aberto</h2>
        <input id="filtro-multas" type="search" placeholder="Filtrar por leitor, RA, título ou tombo" autocomplete="off" />
      </div>
      <div id="config-multa"></div>
      <div id="multas"></div>
      <h3 class="subtitulo">Multas a gerar (livro ainda não devolvido)</h3>
      <p class="ajuda">A multa só é gerada na devolução. Enquanto o livro não volta, o valor cresce a cada dia e o leitor fica bloqueado para novos empréstimos.</p>
      <div id="multas-pendentes"></div></section>
    <section class="cartao"><h2>Leitores</h2>
      <input id="busca-leitores" type="search" placeholder="Buscar por nome, RA ou e-mail" style="width:100%;margin-bottom:12px" />
      <div id="leitores"></div></section>`;
  let cadastrados: Leitor[] = [];
  let emprestimos: Emprestimo[] = [];
  let categorias: Categoria[] = [];

  const ehAdmin = sessaoAtual()?.perfil === "ADMIN";

  /** Campo de valor com botões − e + (passo de R$ 0,50). */
  const passo = (valor: number, rotulo: string): string => `
    <div class="passo">
      <button type="button" data-passo="-0.5" aria-label="Diminuir ${esc(rotulo)}">−</button>
      <span>R$</span><input type="number" min="0" step="0.01" inputmode="decimal" value="${valor.toFixed(2)}" aria-label="${esc(rotulo)}" required />
      <button type="button" data-passo="0.5" aria-label="Aumentar ${esc(rotulo)}">+</button>
    </div>`;

  function desenharConfigMulta(): void {
    if (!ehAdmin) {
      return;
    }
    $("#config-multa", raiz).innerHTML = `
      <div class="config-multa">
        <h3>Multa por dia de atraso <small>· só administrador</small></h3>
        <p class="ajuda">Vale para as multas geradas a partir de agora e para as estimativas dos atrasos em andamento.
          Multas já geradas não mudam com isso; para elas, ajuste o valor direto na tabela abaixo.</p>
        <div class="config-linhas">${categorias
          .map(
            (c) => `<form class="config-categoria" data-categoria="${c.id}">
              <span class="config-nome">${esc(c.nome)} <small>por dia</small></span>
              ${passo(c.valorMultaDiaria, `multa diária de ${c.nome}`)}
              <button type="submit" class="secundario">Salvar</button></form>`,
          )
          .join("")}</div>
      </div>`;
  }

  function desenharMultas(): void {
    const termo = normalizarBusca($<HTMLInputElement>("#filtro-multas", raiz).value);
    const bate = (e: Emprestimo): boolean =>
      !termo || normalizarBusca(`${e.leitor} ${e.matricula} ${e.titulo} ${e.codigoTombo}`).includes(termo);
    const semResultado = `<p class="vazio">Nada encontrado para esse filtro.</p>`;

    const abertas = emprestimos.filter((e) => e.multa && !e.multa.paga);
    const comMulta = abertas.filter(bate);
    $("#multas", raiz).innerHTML =
      abertas.length === 0
        ? `<p class="vazio">Nenhuma multa em aberto.</p>`
        : comMulta.length === 0
          ? semResultado
          : `<table><thead><tr><th>Leitor</th><th>Exemplar</th><th>Dias de atraso</th><th>Valor</th><th></th></tr></thead>
             <tbody>${comMulta
               .map(
                 (e) => `<tr><td>${esc(e.leitor)}<br><small>${esc(e.matricula)}</small></td>
                 <td>${esc(e.titulo)}<br><small>Tombo ${esc(e.codigoTombo)}</small></td>
                 <td>${e.diasAtraso}</td>
                 <td>${
                   ehAdmin
                     ? `<form class="ajuste-multa" data-multa-ajuste="${e.multa?.id}">${passo(e.multa?.valor ?? 0, "valor da multa")}
                          <button type="submit" class="secundario">Salvar</button></form>`
                     : dinheiro(e.multa?.valor ?? 0)
                 }</td>
                 <td class="acoes"><button data-multa="${e.multa?.id}">Registrar pagamento</button></td></tr>`,
               )
               .join("")}</tbody></table>`;

    const todosAtrasados = emprestimos.filter((e) => e.atrasado);
    const atrasados = todosAtrasados.filter(bate);
    $("#multas-pendentes", raiz).innerHTML =
      todosAtrasados.length === 0
        ? `<p class="vazio">Nenhum empréstimo em atraso.</p>`
        : atrasados.length === 0
          ? semResultado
          : `<table><thead><tr><th>Leitor</th><th>Exemplar</th><th>Dias de atraso</th><th>Multa estimada hoje</th></tr></thead>
             <tbody>${atrasados
               .map(
                 (e) => `<tr><td>${esc(e.leitor)}<br><small>${esc(e.matricula)} · ${esc(telefoneBR(e.telefone))}</small></td>
                 <td>${esc(e.titulo)}<br><small>Tombo ${esc(e.codigoTombo)}</small></td>
                 <td>${e.diasAtraso}</td><td>${dinheiro(e.multaEstimada)}</td></tr>`,
               )
               .join("")}</tbody></table>`;
  }
  $("#filtro-multas", raiz).addEventListener("input", desenharMultas);

  // Eventos presos à seção (e não a `raiz`, que continua a mesma entre as telas).
  const secMultas = $("#sec-multas", raiz);
  // − / + nos campos de valor
  secMultas.addEventListener("click", (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>("[data-passo]");
    const campo = b?.closest(".passo")?.querySelector("input");
    if (b && campo) {
      const novo = Math.max(0, (Number(campo.value) || 0) + Number(b.dataset["passo"]));
      campo.value = novo.toFixed(2);
    }
  });

  // Salvar: multa diária da categoria ou valor de uma multa (só administrador)
  secMultas.addEventListener("submit", async (ev) => {
    const form = ev.target as HTMLFormElement;
    const valor = Number(form.querySelector<HTMLInputElement>(".passo input")?.value);
    if (form.matches(".config-categoria")) {
      ev.preventDefault();
      const categoria = categorias.find((c) => c.id === Number(form.dataset["categoria"]));
      if (categoria && (await tentar(() => api.alterarMultaDiaria(categoria.id, valor), `Multa diária de ${categoria.nome}: ${dinheiro(valor)}.`))) {
        categorias = await api.listarCategorias();
        desenharConfigMulta();
        await carregar();
        void atualizarNotificacoes();
      }
    } else if (form.matches(".ajuste-multa")) {
      ev.preventDefault();
      const id = Number(form.dataset["multaAjuste"]);
      if (await tentar(() => api.ajustarMulta(id, valor), `Valor da multa ajustado para ${dinheiro(valor)}.`)) {
        await carregar();
        void atualizarNotificacoes();
      }
    }
  });

  function desenharLeitores(): void {
    const lista = filtrarLeitores(cadastrados, $<HTMLInputElement>("#busca-leitores", raiz).value);
    $("#leitores", raiz).innerHTML = lista.length === 0
      ? `<p class="vazio">Nenhum leitor encontrado.</p>`
      : `<p class="contagem">${lista.length} de ${cadastrados.length} leitor(es)</p><table><thead><tr><th>Nome</th><th>RA / matrícula</th><th>Telefone</th><th>Categoria</th><th>Empréstimos</th><th>Situação</th>${ehAdmin ? "<th></th>" : ""}</tr></thead>
        <tbody>${lista
          .map(
            (l) => `<tr><td>${esc(l.nome)}<br><small>${esc(l.email)}</small></td><td>${esc(l.matricula)}</td><td>${esc(telefoneBR(l.telefone))}</td><td>${esc(l.categoria)}</td>
            <td>${l.emprestimosAtivos} / ${l.limiteObras}</td>
            <td>${
              !l.ativo
                ? `<span class="selo cinza">Desativado</span>`
                : `<span class="selo ${l.podeEmprestar ? "verde" : "vermelho"}">${l.podeEmprestar ? "Pode emprestar" : l.possuiPendencias ? "Com pendências" : "Limite atingido"}</span>`
            }</td>
            ${ehAdmin ? `<td>${l.ativo ? `<button class="perigo" data-excluir-leitor="${l.id}" data-nome="${esc(l.nome)}">Excluir</button>` : ""}</td>` : ""}</tr>`,
          )
          .join("")}</tbody></table>`;
  }
  $("#busca-leitores", raiz).addEventListener("input", desenharLeitores);
  $("#leitores", raiz).addEventListener("click", async (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>("[data-excluir-leitor]");
    if (b && (await confirmarExclusaoUsuario(Number(b.dataset["excluirLeitor"]), b.dataset["nome"] ?? ""))) {
      await carregar();
    }
  });


  async function carregar(): Promise<void> {
    try {
      const [leitores, todos] = await Promise.all([api.listarLeitores(), api.listarEmprestimos("todos")]);
      cadastrados = leitores;
      emprestimos = todos;
      desenharLeitores();
      desenharMultas();
    } catch (e) {
      aviso(mensagemDe(e), "erro");
    }
  }


  ligarCopiar(raiz);

  try {
    categorias = await api.listarCategorias();
    desenharConfigMulta();
    $("#categoria", raiz).innerHTML = categorias
      .map((c) => `<option value="${c.id}">${esc(c.nome)} — ${c.prazoDias} dias, ${c.limiteObras} obras</option>`)
      .join("");
  } catch (e) {
    aviso(mensagemDe(e), "erro");
  }

  $("#novo-leitor", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const v = (id: string): string => $<HTMLInputElement>(`#${id}`, raiz).value;
    const dados = { nome: v("nome"), email: v("email"), matricula: v("matricula"), telefone: v("telefone"), categoriaId: Number(v("categoria")) };
    try {
      const novo = await api.cadastrarLeitor(dados);
      aviso("Leitor cadastrado.", "ok");
      $("#senha-leitor", raiz).innerHTML = quadroSenhaProvisoria(novo.nome, novo.email, novo.senhaProvisoria);
      ($("#novo-leitor", raiz) as HTMLFormElement).reset();
      await carregar();
    } catch (e) {
      aviso(mensagemDe(e), "erro");
    }
  });

  $("#multas", raiz).addEventListener("click", async (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>("[data-multa]");
    if (b && (await tentar(() => api.quitarMulta(Number(b.dataset["multa"])), "Multa quitada."))) {
      await carregar();
      void atualizarNotificacoes();
    }
  });
  await carregar();
}

// ---------- Busca de leitores (nome, RA ou e-mail) ----------


export function filtrarLeitores(leitores: Leitor[], termo: string): Leitor[] {
  const t = normalizarBusca(termo);
  return t ? leitores.filter((l) => normalizarBusca(`${l.nome} ${l.matricula} ${l.email} ${l.telefone ?? ""}`).includes(t)) : leitores;
}
