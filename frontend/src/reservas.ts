// Exibição de reservas (RF11), usada pelas telas do leitor e do bibliotecário.

import type { Reserva } from "./tipos.js";
import { data, esc } from "./ui.js";

/** Selo da situação, com o detalhe que importa em cada caso (posição na fila, prazo de retirada...). */
export function situacaoReserva(r: Reserva): string {
  switch (r.situacao) {
    case "NA_FILA":
      return `<span class="selo amarelo">Na fila · ${r.posicaoFila}º de ${r.tamanhoFila}</span>
        <br><small>aguardando a devolução de um exemplar</small>`;
    case "AGUARDANDO_RETIRADA":
      return `<span class="selo verde">Separado para retirada</span>
        <br><small>tombo ${esc(r.codigoTombo)} · retirar até <strong>${data(r.dataLimiteRetirada)}</strong></small>`;
    case "ATENDIDA":
      return `<span class="selo cinza">Retirado em ${data(r.dataEncerramento)}</span>`;
    case "CANCELADA":
      return `<span class="selo cinza">Cancelada em ${data(r.dataEncerramento)}</span>`;
    case "EXPIRADA":
      return `<span class="selo vermelho">Expirou em ${data(r.dataEncerramento)}</span><br><small>não retirado no prazo</small>`;
  }
}
