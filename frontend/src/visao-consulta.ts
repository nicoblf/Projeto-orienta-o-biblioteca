import { api, sessaoAtual } from "./api.js";
import { criarFiltroAcervo } from "./filtros-acervo.js";
import { atualizarNotificacoes } from "./notificacoes.js";
import type { Livro, Reserva } from "./tipos.js";
import { $, aviso, data, esc, mensagemDe } from "./ui.js";

type Modo = "cartoes" | "lista";
const CHAVE_MODO = "consulta.modo";

/** Paletas das "capas": cada assunto recebe sempre a mesma cor. */
const CAPAS = [
  ["#7a2e2e", "#561d1d"], // vinho
  ["#2f5d46", "#1d3d2d"], // verde
  ["#2c3e66", "#1b2846"], // azul-marinho
  ["#8a6a2f", "#5f461b"], // mostarda
  ["#5b3a5e", "#3b243e"], // ameixa
  ["#2f5f66", "#1c3f45"], // petróleo
  ["#6b4a33", "#46301f"], // marrom
  ["#8c4a2b", "#5e2f19"], // terracota
] as const;

function capaDe(assunto: string): readonly [string, string] {
  let h = 0;
  for (const c of assunto) {
    h = (h * 31 + c.charCodeAt(0)) >>> 0;
  }
  return CAPAS[h % CAPAS.length] ?? CAPAS[0];
}

function situacao(l: Livro): { classe: string; texto: string } {
  if (l.total === 0) {
    return { classe: "cinza", texto: "Sem exemplares" };
  }
  if (l.disponiveis === 0) {
    return { classe: "vermelho", texto: "Indisponível" };
  }
  if (l.disponiveis === 1 && l.total > 1) {
    return { classe: "amarelo", texto: "Último exemplar" };
  }
  return { classe: "verde", texto: "Disponível" };
}

const ICONE_BUSCA = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`;
const ICONE_GRADE = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`;
const ICONE_LISTA = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>`;

/** Consulta pública ao acervo (RF04): não exige login. */
export async function mostrarConsulta(raiz: HTMLElement): Promise<void> {
  raiz.innerHTML = `
    <div class="consulta">
      <section class="hero">
        <div class="hero-texto">
          <h2>Acervo</h2>
          <p>Pesquise por título, autor, assunto ou ISBN e veja quantos exemplares estão livres para empréstimo. A consulta é aberta a todos.</p>
        </div>
        <div class="hero-numeros" id="numeros">
          <div class="numero"><strong>—</strong><span>títulos</span></div>
          <div class="numero"><strong>—</strong><span>exemplares livres</span></div>
          <div class="numero"><strong>—</strong><span>assuntos</span></div>
        </div>
      </section>

      <section class="painel-filtros">
        <div id="filtros"></div>
        <div id="chips" class="chips"></div>
      </section>

      <div class="barra-resultado">
        <p class="contagem" id="contagem"></p>
        <div class="alternar" role="group" aria-label="Modo de exibição">
          <button type="button" data-modo="cartoes" title="Cartões">${ICONE_GRADE}<span>Cartões</span></button>
          <button type="button" data-modo="lista" title="Lista">${ICONE_LISTA}<span>Lista</span></button>
        </div>
      </div>
      <div id="resultado"></div>
    </div>`;

  const resultado = $("#resultado", raiz);
  const contagem = $("#contagem", raiz);
  const chips = $("#chips", raiz);
  let todos: Livro[] = [];
  let carregando = true;
  let modo: Modo = localStorage.getItem(CHAVE_MODO) === "lista" ? "lista" : "cartoes";
  const sessao = sessaoAtual();
  const ehLeitor = sessao?.perfil === "LEITOR" && !sessao.trocarSenha;
  /** Reservas ativas do leitor logado, por título (RF11). */
  let minhas = new Map<number, Reserva>();

  /** Reserva (RF11): o leitor entra na fila de um título sem exemplar livre. */
  function reserva(l: Livro): string {
    const fila = l.naFila > 0 ? `<small class="na-fila">${l.naFila} na fila de reserva</small>` : "";
    const minha = minhas.get(l.id);
    if (minha?.situacao === "AGUARDANDO_RETIRADA") {
      return `<div class="reserva-livro"><span class="selo verde">Separado para você</span>
        <small>retire no balcão até ${data(minha.dataLimiteRetirada)}</small></div>`;
    }
    if (minha) {
      return `<div class="reserva-livro"><span class="selo amarelo">Reservado · ${minha.posicaoFila}º de ${minha.tamanhoFila} na fila</span>
        <small>avisaremos quando um exemplar for devolvido</small></div>`;
    }
    if (l.disponiveis > 0 || l.total === 0) {
      return fila ? `<div class="reserva-livro">${fila}</div>` : "";
    }
    if (ehLeitor) {
      return `<div class="reserva-livro"><button type="button" class="secundario" data-reservar="${l.id}"
        data-titulo="${esc(l.titulo)}">Reservar</button>${fila}</div>`;
    }
    return `<div class="reserva-livro">${sessao ? "" : `<small>Entre como leitor para reservar.</small>`}${fila}</div>`;
  }

  const filtro = criarFiltroAcervo($("#filtros", raiz), desenhar);
  const campoBusca = $<HTMLInputElement>("#f-texto", raiz);
  const seletorAssunto = $<HTMLSelectElement>("#f-assunto", raiz);
  campoBusca.insertAdjacentHTML("beforebegin", `<span class="icone-busca">${ICONE_BUSCA}</span>`);
  campoBusca.parentElement?.classList.add("campo-busca");

  function desenharNumeros(): void {
    const livres = todos.reduce((s, l) => s + l.disponiveis, 0);
    const exemplares = todos.reduce((s, l) => s + l.total, 0);
    const assuntos = new Set(todos.map((l) => l.assunto)).size;
    $("#numeros", raiz).innerHTML = `
      <div class="numero"><strong>${todos.length}</strong><span>títulos</span></div>
      <div class="numero"><strong>${livres}<small>/${exemplares}</small></strong><span>exemplares livres</span></div>
      <div class="numero"><strong>${assuntos}</strong><span>assuntos</span></div>`;
  }

  function desenharChips(): void {
    const contagemPorAssunto = new Map<string, number>();
    todos.forEach((l) => contagemPorAssunto.set(l.assunto, (contagemPorAssunto.get(l.assunto) ?? 0) + 1));
    const assuntos = [...contagemPorAssunto.keys()].sort((a, b) => a.localeCompare(b, "pt-BR"));
    const atual = seletorAssunto.value;
    chips.innerHTML =
      `<button type="button" class="chip ${atual === "" ? "ativo" : ""}" data-assunto="">Todos</button>` +
      assuntos
        .map((a) => {
          const [c1] = capaDe(a);
          return `<button type="button" class="chip ${a === atual ? "ativo" : ""}" data-assunto="${esc(a)}" style="--cor:${c1}">
            <i></i>${esc(a)} <span>${contagemPorAssunto.get(a)}</span></button>`;
        })
        .join("");
  }

  function cartao(l: Livro): string {
    const [c1, c2] = capaDe(l.assunto);
    const s = situacao(l);
    const pct = l.total > 0 ? Math.round((l.disponiveis / l.total) * 100) : 0;
    return `
      <article class="livro">
        <div class="capa" style="--c1:${c1};--c2:${c2}">
          <span class="capa-assunto">${esc(l.assunto)}</span>
          <span class="capa-titulo">${esc(l.titulo)}</span>
          <span class="capa-autor">${esc(l.autor)}</span>
        </div>
        <div class="livro-corpo">
          <dl class="livro-meta">
            <div><dt>Editora</dt><dd>${esc(l.editora)}</dd></div>
            <div><dt>ISBN</dt><dd>${esc(l.isbn)}</dd></div>
          </dl>
          <div class="disponibilidade">
            <div class="disp-topo">
              <span class="selo ${s.classe}">${s.texto}</span>
              <span class="disp-num"><strong>${l.disponiveis}</strong> de ${l.total}</span>
            </div>
            <div class="medidor ${s.classe}"><div style="width:${pct}%"></div></div>
            ${reserva(l)}
          </div>
        </div>
      </article>`;
  }

  function tabela(livros: Livro[]): string {
    return `
      <div class="tabela-moderna">
        <table>
          <thead><tr><th>Título</th><th>Autor</th><th>Assunto</th><th>ISBN</th><th>Disponibilidade</th></tr></thead>
          <tbody>${livros
            .map((l) => {
              const [c1, c2] = capaDe(l.assunto);
              const s = situacao(l);
              return `<tr>
                <td><div class="titulo-linha"><span class="mini-capa" style="--c1:${c1};--c2:${c2}"></span>
                  <div><strong>${esc(l.titulo)}</strong><br><small>${esc(l.editora)}</small></div></div></td>
                <td>${esc(l.autor)}</td>
                <td><span class="tag-assunto" style="--cor:${c1}">${esc(l.assunto)}</span></td>
                <td class="isbn">${esc(l.isbn)}</td>
                <td><span class="selo ${s.classe}">${l.disponiveis} de ${l.total} disponível(is)</span>${reserva(l)}</td>
              </tr>`;
            })
            .join("")}</tbody>
        </table>
      </div>`;
  }

  function desenhar(): void {
    raiz.querySelectorAll<HTMLButtonElement>("[data-modo]").forEach((b) => {
      b.classList.toggle("ativo", b.dataset["modo"] === modo);
      b.setAttribute("aria-pressed", String(b.dataset["modo"] === modo));
    });
    chips.querySelectorAll<HTMLButtonElement>(".chip").forEach((c) =>
      c.classList.toggle("ativo", c.dataset["assunto"] === seletorAssunto.value),
    );

    if (carregando) {
      contagem.textContent = "Carregando acervo…";
      resultado.innerHTML = `<div class="grade-livros">${`<div class="livro esqueleto"><div class="capa"></div><div class="livro-corpo"><i></i><i></i><i></i></div></div>`.repeat(6)}</div>`;
      return;
    }
    const livros = filtro.filtrar(todos);
    contagem.innerHTML = `Mostrando <strong>${livros.length}</strong> de ${todos.length} título(s)`;
    if (livros.length === 0) {
      resultado.innerHTML = `
        <div class="estado-vazio">
          <div class="estado-icone">${ICONE_BUSCA}</div>
          <h3>Nenhum título encontrado</h3>
          <p>Tente outro termo de busca ou limpe os filtros.</p>
          <button type="button" class="secundario" id="limpar">Limpar filtros</button>
        </div>`;
      return;
    }
    resultado.innerHTML =
      modo === "cartoes" ? `<div class="grade-livros">${livros.map(cartao).join("")}</div>` : tabela(livros);
  }

  chips.addEventListener("click", (ev) => {
    const chip = (ev.target as HTMLElement).closest<HTMLButtonElement>(".chip");
    if (chip) {
      seletorAssunto.value = chip.dataset["assunto"] ?? "";
      seletorAssunto.dispatchEvent(new Event("input"));
    }
  });

  raiz.querySelector(".alternar")?.addEventListener("click", (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>("[data-modo]");
    if (b?.dataset["modo"]) {
      modo = b.dataset["modo"] === "lista" ? "lista" : "cartoes";
      localStorage.setItem(CHAVE_MODO, modo);
      desenhar();
    }
  });

  async function carregarMinhas(): Promise<void> {
    if (ehLeitor) {
      const lista = await api.minhasReservas();
      minhas = new Map(lista.filter((r) => r.ativa).map((r) => [r.livroId, r]));
    }
  }

  resultado.addEventListener("click", async (ev) => {
    const reservar = (ev.target as HTMLElement).closest<HTMLButtonElement>("[data-reservar]");
    if (reservar) {
      const id = Number(reservar.dataset["reservar"]);
      if (!window.confirm(`Reservar “${reservar.dataset["titulo"]}”? Você entra na fila e é avisado quando um exemplar for devolvido.`)) {
        return;
      }
      try {
        const feita = await api.reservar(id);
        aviso(`Reserva feita: você é o ${feita.posicaoFila}º da fila de “${feita.titulo}”.`, "ok");
        [todos] = await Promise.all([api.buscarLivros(""), carregarMinhas()]);
        desenhar();
        void atualizarNotificacoes();
      } catch (e) {
        aviso(mensagemDe(e), "erro");
      }
      return;
    }
    if ((ev.target as HTMLElement).closest("#limpar")) {
      raiz.querySelectorAll<HTMLInputElement | HTMLSelectElement>("#filtros input, #filtros select").forEach((el) => {
        el.value = "";
      });
      desenhar();
    }
  });

  desenhar();
  try {
    [todos] = await Promise.all([api.buscarLivros(""), carregarMinhas()]);
    carregando = false;
    filtro.popular(todos);
    desenharNumeros();
    desenharChips();
    desenhar();
  } catch (e) {
    carregando = false;
    desenhar();
    aviso(mensagemDe(e), "erro");
  }
}
