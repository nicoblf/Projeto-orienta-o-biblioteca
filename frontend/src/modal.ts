// Janela modal (elemento <dialog>): fecha com Esc, com o botão × ou clicando fora.

import { esc } from "./ui.js";

export interface Modal {
  corpo: HTMLElement;
  titulo(texto: string): void;
  fechar(): void;
}

export function abrirModal(titulo: string, aoFechar?: () => void): Modal {
  const dialogo = document.createElement("dialog");
  dialogo.className = "modal";
  dialogo.innerHTML = `
    <div class="modal-cabeca">
      <h2></h2>
      <button type="button" class="modal-fechar" aria-label="Fechar">×</button>
    </div>
    <div class="modal-corpo"></div>`;
  const h2 = dialogo.querySelector("h2")!;
  h2.innerHTML = esc(titulo);
  document.body.appendChild(dialogo);
  document.body.classList.add("com-modal");

  const fechar = (): void => dialogo.close();
  dialogo.addEventListener("close", () => {
    dialogo.remove();
    document.body.classList.remove("com-modal");
    aoFechar?.();
  });
  dialogo.querySelector(".modal-fechar")!.addEventListener("click", fechar);
  // clique no fundo escuro (fora da caixa) fecha
  dialogo.addEventListener("click", (ev) => {
    if (ev.target === dialogo) {
      fechar();
    }
  });
  dialogo.showModal();

  return {
    corpo: dialogo.querySelector<HTMLElement>(".modal-corpo")!,
    titulo: (texto) => {
      h2.innerHTML = esc(texto);
    },
    fechar,
  };
}
