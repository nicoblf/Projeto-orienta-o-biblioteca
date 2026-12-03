// Sino de notificações no cabeçalho: atrasos, multas em aberto e reservas separadas para retirada (RF11).
// Equipe (bibliotecário/admin) vê os de todos os leitores; o leitor vê só os seus.

import { api, sessaoAtual } from "./api.js";
import { telefoneBR } from "./avisos.js";
import type { Emprestimo, Reserva } from "./tipos.js";
import { data, dinheiro, esc } from "./ui.js";

const ICONE_SINO = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`;

let irPara: (tela: string) => void = () => undefined;
let aberto = false;
/** Últimos empréstimos carregados e de qual sessão eles são (para não misturar ao trocar de usuário). */
let cache: { token: string; itens: Emprestimo[]; reservas: Reserva[] } | null = null;
let pedido = 0;

/** Reservas com exemplar separado, esperando o leitor retirar. */
function separadas(reservas: Reserva[]): Reserva[] {
  return reservas.filter((r) => r.situacao === "AGUARDANDO_RETIRADA");
}

function painel(itens: Emprestimo[], reservas: Reserva[], ehLeitor: boolean): string {
  const prontas = separadas(reservas);
  const atrasados = itens.filter((e) => e.ativo && e.atrasado).sort((a, b) => b.diasAtraso - a.diasAtraso);
  const multas = itens.filter((e) => e.multa && !e.multa.paga);
  const somaEstimada = atrasados.reduce((s, e) => s + e.multaEstimada, 0);
  const somaMultas = multas.reduce((s, e) => s + (e.multa?.valor ?? 0), 0);

  if (atrasados.length + multas.length + prontas.length === 0) {
    return `<div class="notif-cabeca"><strong>Notificações</strong></div>
      <p class="notif-vazio">Nenhum atraso, multa em aberto ou reserva para retirar.</p>`;
  }
  const itemReserva = (r: Reserva): string =>
    ehLeitor
      ? `<li><strong>${esc(r.titulo)}</strong>
           <span>Chegou o livro que você reservou: tombo ${esc(r.codigoTombo)}.</span>
           <span class="notif-meta">retire no balcão até ${data(r.dataLimiteRetirada)}</span></li>`
      : `<li><strong>${esc(r.leitor)}</strong> <small>${esc(r.matricula)}</small>
           <span>${esc(r.titulo)} · tombo ${esc(r.codigoTombo)}</span>
           <span class="notif-meta">tel. ${esc(telefoneBR(r.telefone))} · retirar até ${data(r.dataLimiteRetirada)}</span></li>`;

  const itemAtraso = (e: Emprestimo): string =>
    ehLeitor
      ? `<li><strong>${esc(e.titulo)}</strong>
           <span class="notif-meta">${e.diasAtraso} dia(s) de atraso · multa estimada ${dinheiro(e.multaEstimada)}</span></li>`
      : `<li><strong>${esc(e.leitor)}</strong> <small>${esc(e.matricula)}</small>
           <span>${esc(e.titulo)} · <b>${e.diasAtraso} dia(s)</b></span>
           <span class="notif-meta">tel. ${esc(telefoneBR(e.telefone))} · estimada ${dinheiro(e.multaEstimada)}</span></li>`;
  const itemMulta = (e: Emprestimo): string =>
    ehLeitor
      ? `<li><strong>${esc(e.titulo)}</strong><span class="notif-meta">${dinheiro(e.multa?.valor ?? 0)} a pagar no balcão</span></li>`
      : `<li><strong>${esc(e.leitor)}</strong> <small>${esc(e.matricula)}</small>
           <span>${esc(e.titulo)}</span><span class="notif-meta">${dinheiro(e.multa?.valor ?? 0)}</span></li>`;

  return `
    <div class="notif-cabeca"><strong>Notificações</strong></div>
    ${
      prontas.length
        ? `<h4>${ehLeitor ? "Reserva disponível" : "Reservas para retirar"} <span>${prontas.length}</span></h4>
           <ul>${prontas.map(itemReserva).join("")}</ul>`
        : ""
    }
    ${
      atrasados.length
        ? `<h4>Em atraso <span>${atrasados.length} · estimada ${dinheiro(somaEstimada)}</span></h4>
           <ul>${atrasados.map(itemAtraso).join("")}</ul>`
        : ""
    }
    ${
      multas.length
        ? `<h4>Multas em aberto <span>${multas.length} · ${dinheiro(somaMultas)}</span></h4>
           <ul>${multas.map(itemMulta).join("")}</ul>`
        : ""
    }
    ${
      ehLeitor
        ? `<p class="notif-nota">Enquanto houver atraso ou multa em aberto, novos empréstimos e renovações ficam bloqueados.
             A multa por atraso só é gerada na devolução e cresce a cada dia.</p>
           ${prontas.length ? `<div class="notif-acoes"><button type="button" class="secundario" data-ir="meus">Ver minhas reservas</button></div>` : ""}`
        : `<p class="notif-nota">A multa por atraso só é gerada na devolução; até lá, o valor estimado cresce a cada dia.</p>
           <div class="notif-acoes">
             ${atrasados.length ? `<button type="button" class="secundario" data-ir="atrasos">Ver atrasos</button>` : ""}
             ${multas.length ? `<button type="button" class="secundario" data-ir="leitores">Registrar pagamento</button>` : ""}
             ${prontas.length ? `<button type="button" class="secundario" data-ir="reservas">Ver reservas</button>` : ""}
           </div>`
    }`;
}

function desenhar(): void {
  const alvo = document.getElementById("notificacoes");
  const sessao = sessaoAtual();
  if (!alvo || !sessao) {
    return;
  }
  const doCache = cache && cache.token === sessao.token ? cache : null;
  const itens = doCache?.itens ?? [];
  const reservas = doCache?.reservas ?? [];
  const total =
    itens.filter((e) => (e.ativo && e.atrasado) || (e.multa && !e.multa.paga)).length + separadas(reservas).length;
  alvo.innerHTML = `
    <button type="button" class="sino ${total ? "pendente" : ""}" aria-haspopup="dialog" aria-expanded="${aberto}"
      aria-label="Notificações${total ? ` (${total} pendente(s))` : ""}" title="Notificações">
      ${ICONE_SINO}${total ? `<span class="contador">${total > 9 ? "9+" : total}</span>` : ""}
    </button>
    <div class="painel-notif" role="dialog" aria-label="Notificações" ${aberto ? "" : "hidden"}>
      ${painel(itens, reservas, sessao.perfil === "LEITOR")}
    </div>`;
}

/** Desenha o sino com o último estado conhecido e busca os dados atualizados. */
export async function atualizarNotificacoes(): Promise<void> {
  const sessao = sessaoAtual();
  if (!sessao || sessao.trocarSenha || !document.getElementById("notificacoes")) {
    return;
  }
  desenhar();
  const meu = ++pedido;
  try {
    const ehLeitor = sessao.perfil === "LEITOR";
    const [itens, reservas] = await Promise.all([
      ehLeitor ? api.meusEmprestimos() : api.listarEmprestimos("todos"),
      ehLeitor ? api.minhasReservas() : api.listarReservas("ativas"),
    ]);
    if (meu === pedido) {
      cache = { token: sessao.token, itens, reservas };
      desenhar();
    }
  } catch {
    // sem notificações nesta rodada; a tela atual mostra o erro, se houver
  }
}

function fechar(): void {
  if (aberto) {
    aberto = false;
    desenhar();
  }
}

/** Liga os cliques do sino (uma vez). `ir` abre uma tela do sistema. */
export function configurarNotificacoes(ir: (tela: string) => void): void {
  irPara = ir;
  document.addEventListener("click", (ev) => {
    const alvo = ev.target as HTMLElement;
    if (alvo.closest(".sino")) {
      aberto = !aberto;
      desenhar();
      if (aberto) {
        void atualizarNotificacoes();
      }
      return;
    }
    const destino = alvo.closest<HTMLElement>("#notificacoes [data-ir]");
    if (destino) {
      aberto = false;
      irPara(destino.dataset["ir"] ?? "");
      return;
    }
    if (!alvo.closest(".painel-notif")) {
      fechar();
    }
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      fechar();
    }
  });
}
