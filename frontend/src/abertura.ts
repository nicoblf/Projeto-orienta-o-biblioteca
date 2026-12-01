// Animação de "entrar na biblioteca": um livro se abre, as páginas viram e a câmera mergulha nele.

const DURACAO_TOTAL = 2300; // ms (precisa bater com as animações em styles.css)
const TROCA_DE_TELA = 1500; // ms: momento em que a tela de trás é trocada (o livro ainda cobre tudo)

/**
 * Mostra o livro abrindo e, no meio da animação, executa `trocarTela`.
 * Com "reduzir movimento" ativado no sistema, apenas troca a tela.
 */
export async function abrirLivro(trocarTela: () => Promise<void> | void): Promise<void> {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    await trocarTela();
    return;
  }

  const palco = document.createElement("div");
  palco.className = "abertura";
  palco.setAttribute("aria-hidden", "true");
  palco.innerHTML = `
    <div class="livro3d">
      <div class="miolo">
        <span class="miolo-titulo">Capítulo I</span>
        <span class="miolo-sub">O acervo</span>
        <i></i><i></i><i></i><i></i><i></i><i></i><i></i>
      </div>
      <div class="folha f3"></div>
      <div class="folha f2"></div>
      <div class="folha f1"></div>
      <div class="capa3d">
        <div class="capa-frente">
          <span class="ornamento">✦</span>
          <strong>Biblioteca</strong>
          <span class="capa-linha"></span>
          <small>Acervo &amp; Empréstimos</small>
        </div>
        <div class="capa-verso"></div>
      </div>
    </div>`;
  document.body.appendChild(palco);
  document.body.classList.add("abrindo");

  const espera = (ms: number): Promise<void> => new Promise((ok) => window.setTimeout(ok, ms));
  await espera(TROCA_DE_TELA);
  try {
    await trocarTela();
  } finally {
    await espera(DURACAO_TOTAL - TROCA_DE_TELA);
    palco.remove();
    document.body.classList.remove("abrindo");
  }
}
