import { esc } from "./ui.js";

// Gráficos simples em HTML/SVG, sem biblioteca externa, nas cores do tema (madeira, couro, papel).

export interface Fatia {
  rotulo: string;
  valor: number;
  cor: string;
}

export const CORES = {
  verde: "#4f7f5a",
  ambar: "#c08a2e",
  vermelho: "#a8432f",
  cinza: "#b9ae97",
  couro: "#6b4a33",
  azul: "#45667f",
} as const;

function pct(valor: number, total: number): string {
  return total === 0 ? "0%" : `${Math.round((valor / total) * 100)}%`;
}

function legenda(fatias: Fatia[], total: number): string {
  return `<ul class="g-legenda">${fatias
    .map(
      (f) => `<li><i style="background:${f.cor}"></i><span>${esc(f.rotulo)}</span>
        <strong>${f.valor}</strong><small>${pct(f.valor, total)}</small></li>`,
    )
    .join("")}</ul>`;
}

/** Rosca com o total no centro e legenda com valores e percentuais. */
export function rosca(fatias: Fatia[], rotuloCentro: string): string {
  const total = fatias.reduce((s, f) => s + f.valor, 0);
  const visiveis = fatias.filter((f) => f.valor > 0);
  const folga = visiveis.length > 1 ? 1.4 : 0; // respiro entre as fatias (em % da volta)
  let inicio = 0;
  const arcos = visiveis
    .map((f) => {
      const parte = (f.valor / total) * 100;
      const arco = `<circle cx="60" cy="60" r="46" pathLength="100" fill="none" stroke="${f.cor}" stroke-width="15"
        stroke-dasharray="${Math.max(parte - folga, 0.5)} ${100 - Math.max(parte - folga, 0.5)}" stroke-dashoffset="${-inicio}">
        <title>${esc(f.rotulo)}: ${f.valor} (${pct(f.valor, total)})</title></circle>`;
      inicio += parte;
      return arco;
    })
    .join("");
  return `<div class="g-rosca">
    <svg viewBox="0 0 120 120" role="img" aria-label="${esc(rotuloCentro)}: ${total}">
      <circle cx="60" cy="60" r="46" fill="none" stroke="#efe6d4" stroke-width="15"/>
      <g transform="rotate(-90 60 60)">${arcos}</g>
      <text x="60" y="62" text-anchor="middle" class="g-rosca-total">${total}</text>
      <text x="60" y="78" text-anchor="middle" class="g-rosca-rotulo">${esc(rotuloCentro)}</text>
    </svg>
    ${legenda(fatias, total)}
  </div>`;
}

/** Uma barra única dividida em partes (proporção), com legenda. */
export function proporcao(fatias: Fatia[]): string {
  const total = fatias.reduce((s, f) => s + f.valor, 0);
  const partes = total === 0
    ? ""
    : fatias
        .filter((f) => f.valor > 0)
        .map((f) => `<div style="flex:${f.valor};background:${f.cor}" title="${esc(f.rotulo)}: ${f.valor}"></div>`)
        .join("");
  return `<div class="g-proporcao">
    <div class="g-proporcao-barra">${partes}</div>
    ${legenda(fatias, total)}
  </div>`;
}

/** Barras horizontais; cada linha pode ter segmentos (ex.: disponíveis + emprestados). */
export interface LinhaBarra {
  rotulo: string;
  segmentos: { valor: number; cor: string; dica: string }[];
}

export function barras(linhas: LinhaBarra[], series: { rotulo: string; cor: string }[] = []): string {
  if (linhas.length === 0) {
    return `<p class="vazio">Sem dados.</p>`;
  }
  const max = Math.max(1, ...linhas.map((l) => l.segmentos.reduce((s, x) => s + x.valor, 0)));
  const chaves = series.length
    ? `<div class="g-series">${series.map((s) => `<span><i style="background:${s.cor}"></i>${esc(s.rotulo)}</span>`).join("")}</div>`
    : "";
  return `${chaves}<div class="g-barras">${linhas
    .map((l) => {
      const soma = l.segmentos.reduce((s, x) => s + x.valor, 0);
      const trechos = l.segmentos
        .filter((x) => x.valor > 0)
        .map((x) => `<div style="width:${(x.valor / max) * 100}%;background:${x.cor}" title="${esc(x.dica)}: ${x.valor}"></div>`)
        .join("");
      return `<div class="g-barra">
        <div class="g-barra-topo"><span>${esc(l.rotulo)}</span><strong>${soma}</strong></div>
        <div class="g-trilho">${trechos}</div>
      </div>`;
    })
    .join("")}</div>`;
}

/** Colunas por dia com duas séries lado a lado (ex.: empréstimos e devoluções). */
export function colunasDuplas(
  dias: { rotulo: string; valores: [number, number] }[],
  series: [{ rotulo: string; cor: string }, { rotulo: string; cor: string }],
): string {
  const max = Math.max(1, ...dias.flatMap((d) => d.valores));
  const vazio = dias.every((d) => d.valores[0] === 0 && d.valores[1] === 0);
  const pilar = (v: number, cor: string, nome: string, dia: string): string =>
    `<div class="g-pilar ${v === 0 ? "zero" : ""}" style="height:${v === 0 ? 0 : Math.max((v / max) * 100, 6)}%;background:${cor}"
       title="${esc(nome)} em ${esc(dia)}: ${v}">${v > 0 ? `<span>${v}</span>` : ""}</div>`;
  return `<div class="g-series">${series.map((s) => `<span><i style="background:${s.cor}"></i>${esc(s.rotulo)}</span>`).join("")}</div>
    <div class="g-colunas ${vazio ? "vazio" : ""}">
      ${dias
        .map(
          (d) => `<div class="g-dia">
            <div class="g-pilares">${pilar(d.valores[0], series[0].cor, series[0].rotulo, d.rotulo)}${pilar(d.valores[1], series[1].cor, series[1].rotulo, d.rotulo)}</div>
            <span class="g-dia-rotulo">${esc(d.rotulo)}</span></div>`,
        )
        .join("")}
      ${vazio ? `<p class="g-sem-dados">Nenhum empréstimo ou devolução nesses dias.</p>` : ""}
    </div>`;
}
