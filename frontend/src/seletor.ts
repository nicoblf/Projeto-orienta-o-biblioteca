// Campo de busca com lista de sugestões (combobox): digita-se parte do nome/código e escolhe-se um item.
// Teclado: ↑/↓ percorrem as sugestões, Enter escolhe, Esc fecha.

import { $, esc } from "./ui.js";

export function normalizarBusca(t: string): string {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

export interface OpcoesSeletor<T> {
  rotulo: string;
  dica: string;
  /** Texto onde a busca procura (nome, código...). */
  textoBusca: (item: T) => string;
  /** Item cujo código foi digitado por inteiro (ex.: RA ou tombo exato). */
  exato: (item: T, termo: string) => boolean;
  opcao: (item: T) => string;
  escolhido: (item: T) => string;
  /** Itens que aparecem mas não podem ser escolhidos (ex.: exemplar emprestado). */
  bloqueado?: (item: T) => boolean;
  vazio: string;
  maximo?: number;
}

export interface Seletor<T> {
  definirItens(itens: T[]): void;
  /** Item escolhido; se nada foi escolhido, tenta o código digitado por inteiro. */
  valor(): T | null;
  /** O que foi digitado (quando nenhum item foi escolhido). */
  textoDigitado(): string;
  limpar(): void;
  focar(): void;
}

let contador = 0;

export function criarSeletor<T>(destino: HTMLElement, o: OpcoesSeletor<T>): Seletor<T> {
  const id = `sel-${++contador}`;
  destino.classList.add("seletor");
  destino.innerHTML = `
    <label for="${id}">${esc(o.rotulo)}</label>
    <div class="seletor-campo">
      <input id="${id}" type="search" placeholder="${esc(o.dica)}" autocomplete="off" spellcheck="false"
        role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-lista" />
      <div class="seletor-escolhido" hidden></div>
    </div>
    <ul class="seletor-lista" id="${id}-lista" role="listbox" hidden></ul>`;

  const campo = $<HTMLInputElement>("input", destino);
  const lista = $<HTMLUListElement>(".seletor-lista", destino);
  const chip = $<HTMLElement>(".seletor-escolhido", destino);
  let itens: T[] = [];
  let achados: T[] = [];
  let ativo = -1;
  let escolhido: T | null = null;

  function abrir(): void {
    const termo = normalizarBusca(campo.value);
    achados = (termo ? itens.filter((i) => normalizarBusca(o.textoBusca(i)).includes(termo)) : itens).slice(0, o.maximo ?? 8);
    ativo = achados.findIndex((i) => !o.bloqueado?.(i));
    lista.innerHTML =
      achados.length === 0
        ? `<li class="seletor-nada">${esc(o.vazio)}</li>`
        : achados
            .map(
              (item, n) => `<li role="option" id="${id}-op${n}" data-n="${n}"
                class="${n === ativo ? "ativo" : ""} ${o.bloqueado?.(item) ? "bloqueado" : ""}"
                aria-selected="${n === ativo}" aria-disabled="${!!o.bloqueado?.(item)}">${o.opcao(item)}</li>`,
            )
            .join("");
    lista.hidden = false;
    campo.setAttribute("aria-expanded", "true");
    campo.setAttribute("aria-activedescendant", ativo >= 0 ? `${id}-op${ativo}` : "");
  }

  function fechar(): void {
    lista.hidden = true;
    campo.setAttribute("aria-expanded", "false");
  }

  function marcar(n: number): void {
    lista.querySelectorAll("li[data-n]").forEach((li) => {
      const sim = Number((li as HTMLElement).dataset["n"]) === n;
      li.classList.toggle("ativo", sim);
      li.setAttribute("aria-selected", String(sim));
      if (sim) {
        li.scrollIntoView({ block: "nearest" });
      }
    });
    ativo = n;
    campo.setAttribute("aria-activedescendant", `${id}-op${n}`);
  }

  function escolher(item: T): void {
    if (o.bloqueado?.(item)) {
      return;
    }
    escolhido = item;
    chip.innerHTML = `<span>${o.escolhido(item)}</span><button type="button" class="trocar">Trocar</button>`;
    chip.hidden = false;
    campo.hidden = true;
    fechar();
    destino.dispatchEvent(new CustomEvent("escolha", { bubbles: true }));
  }

  function desfazer(): void {
    escolhido = null;
    chip.hidden = true;
    campo.hidden = false;
    campo.value = "";
  }

  campo.addEventListener("input", abrir);
  campo.addEventListener("focus", abrir);
  campo.addEventListener("blur", () => window.setTimeout(fechar, 150));
  campo.addEventListener("keydown", (ev) => {
    if (lista.hidden && (ev.key === "ArrowDown" || ev.key === "ArrowUp")) {
      abrir();
      return;
    }
    const livres = achados.map((i, n) => (o.bloqueado?.(i) ? -1 : n)).filter((n) => n >= 0);
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      if (livres.length) {
        const pos = livres.indexOf(ativo);
        const prox = ev.key === "ArrowDown" ? (pos + 1) % livres.length : (pos - 1 + livres.length) % livres.length;
        marcar(livres[prox] ?? livres[0]!);
      }
    } else if (ev.key === "Enter") {
      const item = achados[ativo];
      if (!lista.hidden && item) {
        ev.preventDefault(); // Enter escolhe a sugestão em vez de enviar o formulário
        escolher(item);
      }
    } else if (ev.key === "Escape") {
      fechar();
    }
  });
  // mousedown (e não click) para escolher antes do blur do campo fechar a lista
  lista.addEventListener("mousedown", (ev) => {
    const li = (ev.target as HTMLElement).closest<HTMLElement>("li[data-n]");
    const item = li ? achados[Number(li.dataset["n"])] : undefined;
    if (item) {
      ev.preventDefault();
      escolher(item);
    }
  });
  chip.addEventListener("click", (ev) => {
    if ((ev.target as HTMLElement).closest(".trocar")) {
      desfazer();
      campo.focus();
    }
  });

  return {
    definirItens(novos) {
      itens = novos;
      if (!lista.hidden) {
        abrir();
      }
    },
    valor() {
      if (escolhido) {
        return escolhido;
      }
      const termo = normalizarBusca(campo.value);
      return (termo && itens.find((i) => o.exato(i, termo))) || null;
    },
    textoDigitado: () => campo.value.trim(),
    limpar: desfazer,
    focar: () => (escolhido ? undefined : campo.focus()),
  };
}
