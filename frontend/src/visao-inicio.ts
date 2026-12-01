import { esc } from "./ui.js";

/** Frases sobre leitura mostradas na entrada (uma por visita, com opção de trocar). */
const FRASES: { texto: string; autor: string }[] = [
  { texto: "Um país se faz com homens e livros.", autor: "Monteiro Lobato" },
  { texto: "Sempre imaginei que o paraíso fosse uma espécie de biblioteca.", autor: "Jorge Luis Borges" },
  { texto: "Ler é sonhar pela mão de outrem.", autor: "Fernando Pessoa" },
  { texto: "Um leitor vive mil vidas antes de morrer. Quem nunca lê vive apenas uma.", autor: "George R. R. Martin" },
  { texto: "Um livro é um sonho que você segura nas mãos.", autor: "Neil Gaiman" },
];

/** Tela de entrada para visitantes: frase motivadora + botão para o acervo. */
export function mostrarInicio(raiz: HTMLElement, irAoAcervo: () => void, irAoLogin: () => void): void {
  let indice = Math.floor(Math.random() * FRASES.length);

  raiz.innerHTML = `
    <section class="inicio">
      <span class="inicio-etiqueta">✦ Bem-vindo à Biblioteca ✦</span>
      <blockquote class="frase" id="frase"></blockquote>
      <div class="inicio-acoes">
        <button type="button" class="botao-acervo" id="ir-acervo">
          Entrar no acervo
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
        </button>
        <button type="button" class="botao-conta" id="ir-login">Já tenho conta · Entrar</button>
      </div>
      <button type="button" class="outra-frase" id="outra-frase">↻ Outra frase</button>
    </section>`;

  const frase = raiz.querySelector<HTMLElement>("#frase");

  function desenharFrase(): void {
    const f = FRASES[indice];
    if (!frase || !f) {
      return;
    }
    frase.classList.remove("aparecer");
    void frase.offsetWidth; // reinicia a animação de entrada
    frase.innerHTML = `<p>${esc(f.texto)}</p><cite>— ${esc(f.autor)}</cite>`;
    frase.classList.add("aparecer");
  }

  raiz.querySelector("#ir-acervo")?.addEventListener("click", irAoAcervo, { once: true });
  raiz.querySelector("#ir-login")?.addEventListener("click", irAoLogin);
  raiz.querySelector("#outra-frase")?.addEventListener("click", () => {
    indice = (indice + 1) % FRASES.length;
    desenharFrase();
  });
  desenharFrase();
}
