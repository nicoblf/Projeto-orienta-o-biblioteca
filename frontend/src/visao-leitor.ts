import { api } from "./api.js";
import { celulaMulta } from "./avisos.js";
import { atualizarNotificacoes } from "./notificacoes.js";
import { situacaoReserva } from "./reservas.js";
import { $, aviso, data, esc, mensagemDe, tentar } from "./ui.js";

/** Área do leitor: seus empréstimos, prazos, multas e renovação (RF04, RF06) e suas reservas (RF11). */
export async function mostrarMeusEmprestimos(raiz: HTMLElement): Promise<void> {
  raiz.innerHTML = `
    <section class="cartao"><h2>Meus empréstimos</h2><div id="lista"></div></section>
    <section class="cartao" id="sec-reservas">
      <h2>Minhas reservas</h2>
      <p class="ajuda">Quando um título está sem exemplar livre, reserve pela <strong>Consulta do acervo</strong>.
        A fila segue a ordem dos pedidos: assim que um exemplar for devolvido, ele fica separado para o primeiro
        da fila, que é avisado aqui e no sino, e tem alguns dias para retirá-lo no balcão.</p>
      <div id="reservas"></div>
    </section>`;
  const lista = $("#lista", raiz);
  const listaReservas = $("#reservas", raiz);

  async function carregar(): Promise<void> {
    try {
      const itens = await api.meusEmprestimos();
      if (itens.length === 0) {
        lista.innerHTML = `<p class="vazio">Você ainda não tem empréstimos.</p>`;
        return;
      }
      lista.innerHTML = `
        <table>
          <thead><tr><th>Título</th><th>Retirada</th><th>Devolver até</th><th>Situação</th><th>Multa</th><th></th></tr></thead>
          <tbody>${itens
            .map((e) => {
              const situacao = !e.ativo
                ? `<span class="selo cinza">Devolvido em ${data(e.dataDevolucao)}</span>`
                : e.atrasado
                  ? `<span class="selo vermelho">Atrasado (${e.diasAtraso} dia(s))</span>`
                  : `<span class="selo verde">Em dia</span>`;
              const fila = e.ativo && e.filaReserva > 0
                ? `<br><small>${e.filaReserva} leitor(es) na fila de reserva</small>`
                : "";
              const multa = celulaMulta(e);
              const acao = e.ativo
                ? `<button data-renovar="${e.id}" ${e.podeRenovar ? "" : "disabled"} class="secundario"
                     title="${esc(e.motivoNaoRenova ?? "Renovar o prazo")}">Renovar</button>`
                : "";
              return `<tr>
                <td><strong>${esc(e.titulo)}</strong><br><small>Tombo ${esc(e.codigoTombo)}</small></td>
                <td>${data(e.dataEmprestimo)}</td>
                <td>${data(e.dataPrevista)}${e.qtdRenovacoes ? `<br><small>${e.qtdRenovacoes} renovação(ões)</small>` : ""}</td>
                <td>${situacao}${fila}</td><td>${multa}</td><td>${acao}</td></tr>`;
            })
            .join("")}</tbody>
        </table>`;
    } catch (e) {
      aviso(mensagemDe(e), "erro");
    }
  }

  async function carregarReservas(): Promise<void> {
    try {
      const itens = await api.minhasReservas();
      listaReservas.innerHTML =
        itens.length === 0
          ? `<p class="vazio">Você não tem reservas.</p>`
          : `<table>
              <thead><tr><th>Título</th><th>Pedido em</th><th>Situação</th><th></th></tr></thead>
              <tbody>${itens
                .map(
                  (r) => `<tr class="${r.situacao === "AGUARDANDO_RETIRADA" ? "linha-destaque" : ""}">
                    <td><strong>${esc(r.titulo)}</strong><br><small>${esc(r.autor)}</small></td>
                    <td>${data(r.dataSolicitacao)}</td>
                    <td>${situacaoReserva(r)}</td>
                    <td class="acoes">${r.ativa ? `<button class="secundario" data-cancelar="${r.id}" data-titulo="${esc(r.titulo)}">Cancelar reserva</button>` : ""}</td>
                  </tr>`,
                )
                .join("")}</tbody></table>`;
    } catch (e) {
      aviso(mensagemDe(e), "erro");
    }
  }

  lista.addEventListener("click", async (ev) => {
    const alvo = (ev.target as HTMLElement).closest<HTMLButtonElement>("[data-renovar]");
    if (alvo && (await tentar(() => api.renovar(Number(alvo.dataset["renovar"])), "Empréstimo renovado."))) {
      await carregar();
      void atualizarNotificacoes();
    }
  });
  listaReservas.addEventListener("click", async (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>("[data-cancelar]");
    if (!b || !window.confirm(`Cancelar a reserva de “${b.dataset["titulo"]}”? Você sai da fila.`)) {
      return;
    }
    if (await tentar(() => api.cancelarReserva(Number(b.dataset["cancelar"])), "Reserva cancelada.")) {
      await carregarReservas();
      void atualizarNotificacoes();
    }
  });
  await Promise.all([carregar(), carregarReservas()]);
}
