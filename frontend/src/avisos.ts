import type { Emprestimo } from "./tipos.js";
import { dinheiro } from "./ui.js";

/** "11912345678" -> "(11) 91234-5678" */
export function telefoneBR(t: string | null): string {
  if (!t) {
    return "—";
  }
  const d = t.replace(/\D/g, "");
  return d.length === 11
    ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
    : d.length === 10
      ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
      : t;
}

/** Multa de um empréstimo: a gerada (devolvido) ou a estimada (ainda atrasado). */
export function celulaMulta(e: Emprestimo): string {
  if (e.multa) {
    return `${dinheiro(e.multa.valor)} <span class="selo ${e.multa.paga ? "verde" : "vermelho"}">${e.multa.paga ? "paga" : "em aberto"}</span>`;
  }
  if (e.ativo && e.atrasado) {
    return `<strong style="color:var(--vermelho)">${dinheiro(e.multaEstimada)}</strong><br><small>estimada — cresce a cada dia</small>`;
  }
  return "—";
}

