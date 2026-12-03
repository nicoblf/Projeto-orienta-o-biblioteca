// Animação de "entrar no acervo": um catálogo encadernado sobe, a capa abre, a folha de rosto vira
// e as páginas mostram o acervo de verdade (assuntos e títulos vindos da API). Por fim a câmera
// mergulha na página da direita e a tela do acervo aparece por trás.
// Clicar ou apertar qualquer tecla pula a animação.

import { api } from "./api.js";
import type { Livro } from "./tipos.js";
import { esc } from "./ui.js";

/** Linha do tempo (ms). */
const T = {
  subir: [0, 500],
  abrirCapa: [550, 1350],
  virarFolha: [1300, 1900],
  mergulho: [2050, 2650],
  apagarTexto: [2100, 2350],
  sumir: [2500, 2850],
} as const;
const TROCA_DE_TELA = T.mergulho[0];

const POR_PAGINA = 11;

function paginaAssuntos(livros: Livro[]): string {
  const porAssunto = new Map<string, number>();
  livros.forEach((l) => porAssunto.set(l.assunto, (porAssunto.get(l.assunto) ?? 0) + 1));
  const assuntos = [...porAssunto].sort((a, b) => a[0].localeCompare(b[0], "pt-BR")).slice(0, POR_PAGINA - 3);
  const exemplares = livros.reduce((s, l) => s + l.total, 0);
  const livres = livros.reduce((s, l) => s + l.disponiveis, 0);
  return `
    <div class="pg-cabeca"><span>2</span><span>Biblioteca</span></div>
    <h3 class="pg-titulo">Do acervo</h3>
    <p class="pg-resumo">${livros.length} títulos em ${exemplares} exemplares,
      dos quais ${livres} estão hoje nas estantes.</p>
    <h4 class="pg-secao">Assuntos</h4>
    <ul class="indice">${assuntos
      .map(([a, n]) => `<li><span class="t">${esc(a)}</span><span class="pontos"></span><span class="n">${n}</span></li>`)
      .join("")}</ul>`;
}

function paginaTitulos(livros: Livro[]): string {
  const titulos = [...livros].sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR")).slice(0, POR_PAGINA);
  const resto = livros.length - titulos.length;
  return `
    <div class="pg-cabeca"><span>Catálogo</span><span>3</span></div>
    <h4 class="pg-secao">Títulos</h4>
    <ul class="indice titulos">${titulos
      .map(
        (l) => `<li><span class="t">${esc(l.titulo)}</span><span class="pontos"></span><span class="n">${esc(l.autor)}</span></li>`,
      )
      .join("")}</ul>
    ${resto > 0 ? `<p class="pg-continua">e mais ${resto}…</p>` : ""}`;
}

/** Guarda marmorizada com o ex-libris colado, tudo num SVG só (sem imagem externa). */
const GUARDA = (() => {
  const cores = ["#2c3a44", "#7a2f22", "#c9a25e", "#3d5a6b", "#e6d8b8", "#5a2318"];
  const faixas = Array.from({ length: 30 }, (_, i) => {
    const cor = cores[(i * 7) % cores.length] ?? "#2c3a44";
    return `<rect x="-40" y="${i * 14 - 20}" width="340" height="${8 + (i % 3) * 4}" fill="${cor}"/>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 370" preserveAspectRatio="none">
    <defs><filter id="m" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency=".018 .045" numOctaves="3" seed="11"/>
      <feDisplacementMap in="SourceGraphic" scale="46" xChannelSelector="R" yChannelSelector="G"/>
    </filter></defs>
    <rect width="260" height="370" fill="#2c3a44"/>
    <g filter="url(#m)" opacity=".9">${faixas}</g>
    <rect width="260" height="370" fill="#1a0f08" opacity=".25"/>
    <g transform="translate(66 150)">
      <rect width="128" height="66" fill="#f3e9d4" stroke="#8a6a3f" stroke-width="1.2"/>
      <rect x="5" y="5" width="118" height="56" fill="none" stroke="#8a6a3f" stroke-width=".7"/>
      <text x="64" y="26" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="11" fill="#8a6a3f">Ex libris</text>
      <text x="64" y="47" text-anchor="middle" font-family="Georgia, serif" font-size="14" letter-spacing="1.6" fill="#4a2f1a">BIBLIOTECA</text>
    </g>
  </svg>`;
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
})();

function montarPalco(): HTMLElement {
  const palco = document.createElement("div");
  palco.className = "abertura";
  palco.setAttribute("aria-hidden", "true");
  palco.innerHTML = `
    <div class="catalogo">
      <div class="pagina direita bloco"><div class="pg-conteudo" id="pg-titulos"></div></div>
      <div class="folha">
        <div class="face frente rosto">
          <span class="rosto-titulo">Catálogo<br>do acervo</span>
          <span class="rosto-fio"></span>
          <span class="rosto-ano">${new Date().getFullYear()}</span>
        </div>
        <div class="face verso"><div class="pg-conteudo" id="pg-assuntos"></div></div>
      </div>
      <div class="capa">
        <div class="face frente couro">
          <div class="couro-moldura">
            <span class="couro-sup">Biblioteca</span>
            <strong>Catálogo<br>do Acervo</strong>
            <span class="couro-fio"></span>
          </div>
        </div>
        <div class="face verso guarda"></div>
      </div>
    </div>`;
  // via JS: a URL do SVG tem aspas e quebraria um atributo style="..."
  palco.querySelector<HTMLElement>(".guarda")!.style.backgroundImage = GUARDA;
  return palco;
}

/**
 * Mostra o catálogo abrindo e, no meio da animação, executa `trocarTela`.
 * A animação toca mesmo com "reduzir movimento" ligado no sistema (no Windows, "Efeitos de animação"
 * desligado ativa essa opção): ela só acontece quando a pessoa clica e pode ser pulada com clique ou tecla.
 */
export async function abrirLivro(trocarTela: () => Promise<void> | void): Promise<void> {
  const palco = montarPalco();
  document.body.appendChild(palco);
  document.body.classList.add("abrindo");

  const catalogo = palco.querySelector<HTMLElement>(".catalogo")!;
  const capa = palco.querySelector<HTMLElement>(".capa")!;
  const folha = palco.querySelector<HTMLElement>(".folha")!;

  void api
    .buscarLivros("")
    .then((livros) => {
      palco.querySelector("#pg-assuntos")!.innerHTML = paginaAssuntos(livros);
      palco.querySelector("#pg-titulos")!.innerHTML = paginaTitulos(livros);
    })
    .catch(() => undefined); // sem dados, as páginas ficam em branco; a tela do acervo mostra o erro

  // Escala para a página da direita cobrir a tela inteira no mergulho (o zoom é centrado nela
  // e o translateX final a traz para o meio da tela).
  const pagina = palco.querySelector<HTMLElement>(".bloco")!.getBoundingClientRect();
  const escala = Math.max(window.innerWidth / pagina.width, window.innerHeight / pagina.height) * 1.1;

  const animacoes: Animation[] = [];
  const jaAnimados = new Set<HTMLElement>();
  const animar = (el: HTMLElement, quadros: Keyframe[], [ini, fim]: readonly [number, number], easing: string): void => {
    // Só a primeira animação de cada elemento vale "antes de começar"; as seguintes não podem
    // sobrescrever as anteriores enquanto esperam a vez.
    const fill: FillMode = jaAnimados.has(el) ? "forwards" : "both";
    jaAnimados.add(el);
    animacoes.push(el.animate(quadros, { delay: ini, duration: fim - ini, easing, fill }));
  };
  // Mesma lista de funções em todos os quadros para a interpolação ficar suave. O translateX vem
  // primeiro (é aplicado por último), então não é ampliado pelo scale: -25% = meia página.
  const pose = (y: number, inclinacao: number, s: number, x: number): string =>
    `translateX(${x}%) translateY(${y}px) rotateX(${inclinacao}deg) scale(${s})`;

  animar(palco, [{ opacity: 0 }, { opacity: 1 }], [0, 250], "ease-out");
  // Sem animar a opacidade do livro: opacity força o Chrome a achatar o 3D e a capa passaria por cima das páginas.
  animar(catalogo, [{ transform: pose(220, 24, 0.9, -25) }, { transform: pose(0, 22, 1, -25) }], T.subir, "cubic-bezier(.2,.7,.3,1)");
  animar(catalogo, [{ transform: pose(0, 22, 1, -25) }, { transform: pose(0, 8, 1, 0) }], T.abrirCapa, "cubic-bezier(.45,.05,.3,1)");
  animar(catalogo, [{ transform: pose(0, 8, 1, 0) }, { transform: pose(0, 0, escala, -25) }], T.mergulho, "cubic-bezier(.5,0,.75,0)");

  // A capa e a folha giram na lombada; o translateZ muda para quem virou por último ficar por cima.
  animar(capa, [{ transform: "translateZ(6px) rotateY(0deg)" }, { transform: "translateZ(1px) rotateY(-180deg)" }], T.abrirCapa, "cubic-bezier(.45,.05,.3,1)");
  animar(folha, [{ transform: "translateZ(3px) rotateY(0deg)" }, { transform: "translateZ(5px) rotateY(-179deg)" }], T.virarFolha, "cubic-bezier(.4,0,.25,1)");
  // Luz: a face escurece quando fica de lado.
  for (const [el, faixa] of [[capa, T.abrirCapa], [folha, T.virarFolha]] as const) {
    const frente = el.querySelector<HTMLElement>(".frente")!;
    const verso = el.querySelector<HTMLElement>(".verso")!;
    animar(frente, [{ filter: "brightness(1)" }, { filter: "brightness(.55)" }], [faixa[0], (faixa[0] + faixa[1]) / 2], "ease-in");
    animar(verso, [{ filter: "brightness(.55)" }, { filter: "brightness(1)" }], [(faixa[0] + faixa[1]) / 2, faixa[1]], "ease-out");
  }
  // No mergulho o texto some primeiro: a passagem fica "papel em branco -> acervo".
  palco.querySelectorAll<HTMLElement>(".pg-conteudo").forEach((el) =>
    animar(el, [{ opacity: 1 }, { opacity: 0 }], T.apagarTexto, "ease-out"),
  );
  animar(palco, [{ opacity: 1 }, { opacity: 0 }], T.sumir, "ease-in");

  let troca: Promise<void> | null = null;
  const trocar = (): Promise<void> => (troca ??= Promise.resolve(trocarTela()).then(() => undefined));
  const relogio = window.setTimeout(() => void trocar(), TROCA_DE_TELA);
  const pular = (): void => {
    window.clearTimeout(relogio);
    void trocar();
    animacoes.forEach((a) => a.finish());
  };
  palco.addEventListener("click", pular);
  document.addEventListener("keydown", pular);

  try {
    await Promise.all(animacoes.map((a) => a.finished));
  } catch {
    // animação cancelada: segue para a limpeza
  } finally {
    document.removeEventListener("keydown", pular);
    window.clearTimeout(relogio);
    palco.remove();
    document.body.classList.remove("abrindo");
  }
  await trocar();
}
