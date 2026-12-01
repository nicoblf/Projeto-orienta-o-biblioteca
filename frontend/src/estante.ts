// Fundo decorativo: uma estante cheia de livros, desenhada em SVG (sem imagens externas).
// O desenho é sempre o mesmo (gerador pseudoaleatório com semente fixa) e o CSS aplica o desfoque.

const LARGURA = 1600;
const ALTURA_PRATELEIRA = 200;
const PRATELEIRAS = 4;

const CORES = [
  "#7a2e2e", "#5e2222", "#8c4a2b", "#6b4a33", "#4a3223", "#8a6a2f", "#a07a3a",
  "#2c3e66", "#2f5d46", "#2f5f66", "#5b3a5e", "#c9b48a", "#3b2a20", "#9a5b33",
];

/** Gerador pseudoaleatório simples (mulberry32) para a estante sair igual a cada visita. */
function gerador(semente: number): () => number {
  let a = semente;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function desenharEstante(): string {
  const rnd = gerador(42);
  const entre = (min: number, max: number): number => Math.round(min + rnd() * (max - min));
  const partes: string[] = [];

  for (let r = 0; r < PRATELEIRAS; r++) {
    const topo = r * ALTURA_PRATELEIRA;
    const tabua = topo + ALTURA_PRATELEIRA - 22;
    partes.push(`<rect x="0" y="${topo}" width="${LARGURA}" height="${ALTURA_PRATELEIRA}" fill="#1f130b"/>`);

    let x = entre(0, 20);
    while (x < LARGURA) {
      if (rnd() < 0.06) {
        x += entre(20, 60); // espaço vazio na prateleira
        continue;
      }
      const w = entre(16, 40);
      const h = entre(112, 165);
      const y = tabua - h;
      const cor = CORES[Math.floor(rnd() * CORES.length)] ?? "#6b4a33";
      partes.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${cor}"/>`);
      partes.push(`<rect x="${x}" y="${y}" width="${Math.max(3, w * 0.18)}" height="${h}" fill="#000" opacity=".18"/>`);
      if (rnd() < 0.65) {
        partes.push(`<rect x="${x}" y="${y + 12}" width="${w}" height="3" fill="#d4ad5a" opacity=".85"/>`);
        partes.push(`<rect x="${x}" y="${y + h - 18}" width="${w}" height="3" fill="#d4ad5a" opacity=".85"/>`);
      }
      if (rnd() < 0.4) {
        partes.push(`<rect x="${x + w * 0.2}" y="${y + h * 0.35}" width="${w * 0.6}" height="${h * 0.22}" fill="#efe2c4" opacity=".35"/>`);
      }
      x += w + entre(1, 3);
    }
    partes.push(`<rect x="0" y="${tabua}" width="${LARGURA}" height="22" fill="#5a3820"/>`);
    partes.push(`<rect x="0" y="${tabua}" width="${LARGURA}" height="3" fill="#8a5a33"/>`);
    partes.push(`<rect x="0" y="${tabua + 19}" width="${LARGURA}" height="3" fill="#2a1a0f"/>`);
  }

  const altura = PRATELEIRAS * ALTURA_PRATELEIRA;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LARGURA}" height="${altura}" viewBox="0 0 ${LARGURA} ${altura}">${partes.join("")}</svg>`;
}

/** Coloca a estante como fundo fixo da página. */
export function montarEstante(): void {
  const el = document.getElementById("estante");
  if (!el) {
    return;
  }
  el.style.backgroundImage = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(desenharEstante())}")`;
}
