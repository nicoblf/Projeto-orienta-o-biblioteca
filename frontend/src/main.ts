import { api, sessaoAtual } from "./api.js";
import { $, aviso, esc, mensagemDe, rotularTabelas } from "./ui.js";
import { atualizarNotificacoes, configurarNotificacoes } from "./notificacoes.js";
import { abrirLivro } from "./abertura.js";
import { montarEstante } from "./estante.js";
import { mostrarConsulta } from "./visao-consulta.js";
import { mostrarInicio } from "./visao-inicio.js";
import { mostrarLogin } from "./visao-login.js";
import { mostrarMeusEmprestimos } from "./visao-leitor.js";
import { mostrarLogs, mostrarUsuariosAdmin } from "./visao-admin.js";
import { mostrarTrocaSenha } from "./visao-senha.js";
import {
  mostrarAcervo,
  mostrarAtrasos,
  mostrarBalcao,
  mostrarLeitores,
  mostrarPainel,
  mostrarReservas,
} from "./visao-bibliotecario.js";

/** `oculta`: a tela existe mas não aparece no menu (visitante usa o botão "Entrar" à direita). */
type Tela = { id: string; titulo: string; abrir: (raiz: HTMLElement) => Promise<void> | void; oculta?: boolean };

const raiz = $("#conteudo");

const ROTULO_PERFIL = { LEITOR: "leitor", BIBLIOTECARIO: "bibliotecário", ADMIN: "administrador" } as const;

function telasDisponiveis(): Tela[] {
  const sessao = sessaoAtual();
  const consulta: Tela = { id: "acervo", titulo: "Consultar acervo", abrir: mostrarConsulta };
  if (!sessao) {
    return [
      {
        id: "inicio",
        titulo: "Início",
        oculta: true,
        abrir: (r) => mostrarInicio(r, () => void abrirLivro(() => navegar("acervo")), () => navegar("login")),
      },
      { ...consulta, oculta: true },
      {
        id: "login",
        titulo: "Entrar",
        oculta: true,
        abrir: (r) => mostrarLogin(r, () => navegar("inicio"), voltar),
      },
    ];
  }
  // Senha provisória: nada além da troca de senha até que ela seja feita.
  if (sessao.trocarSenha) {
    return [{ id: "senha", titulo: "Definir nova senha", abrir: (r) => mostrarTrocaSenha(r, true, () => navegar("inicio")) }];
  }
  const trocarSenha: Tela = {
    id: "senha",
    titulo: "Trocar senha",
    oculta: true,
    abrir: (r) => mostrarTrocaSenha(r, false, () => navegar("inicio")),
  };
  if (sessao.perfil === "LEITOR") {
    return [{ id: "meus", titulo: "Meus empréstimos e reservas", abrir: mostrarMeusEmprestimos }, consulta, trocarSenha];
  }
  const balcao: Tela[] = [
    { id: "painel", titulo: "Painel", abrir: mostrarPainel },
    { id: "balcao", titulo: "Balcão", abrir: mostrarBalcao },
    { id: "atrasos", titulo: "Atrasos", abrir: mostrarAtrasos },
    { id: "reservas", titulo: "Reservas", abrir: mostrarReservas },
    { id: "acervo-adm", titulo: "Acervo", abrir: mostrarAcervo },
    { id: "leitores", titulo: "Leitores e multas", abrir: mostrarLeitores },
  ];
  // Administrador: acesso total (tudo do bibliotecário + administração).
  if (sessao.perfil === "ADMIN") {
    return [
      ...balcao,
      { id: "usuarios", titulo: "Usuários e senhas", abrir: mostrarUsuariosAdmin },
      { id: "logs", titulo: "Logs", abrir: mostrarLogs },
      consulta,
      trocarSenha,
    ];
  }
  return [...balcao, consulta, trocarSenha];
}

function desenharMenu(ativa: string): void {
  const sessao = sessaoAtual();
  const telas = telasDisponiveis();
  $("#menu").innerHTML = telas
    .filter((t) => !t.oculta)
    .map((t) => `<button data-tela="${t.id}" class="${t.id === ativa ? "ativo" : ""}">${esc(t.titulo)}</button>`)
    .join("");
  $("#usuario").innerHTML = sessao
    ? (sessao.trocarSenha ? "" : `<div id="notificacoes" class="notificacoes"></div>`) +
      `<span class="nome-usuario">${esc(sessao.nome)} <small>(${ROTULO_PERFIL[sessao.perfil] ?? sessao.perfil})</small></span>` +
      (sessao.trocarSenha ? "" : `<button id="minha-senha" class="secundario ${ativa === "senha" ? "ativo" : ""}">Trocar senha</button>`) +
      `<button id="sair" class="secundario">Sair</button>`
    : `<button id="entrar" class="${ativa === "login" ? "ativo" : ""}">Entrar</button>`;
}

/** Posição no histórico do navegador (0 = primeira tela aberta nesta aba). */
type Estado = { tela: string; indice: number };
let telaAtual: string | null = null;

/**
 * Abre uma tela. Cada troca vira uma entrada no histórico do navegador,
 * para que a seta "voltar" (do navegador ou da própria tela) leve à tela anterior.
 */
async function navegar(id: string, registrar = true): Promise<void> {
  const telas = telasDisponiveis();
  const tela = telas.find((t) => t.id === id) ?? telas[0];
  if (!tela) {
    return;
  }
  if (registrar) {
    const estado = history.state as Estado | null;
    if (telaAtual === null) {
      history.replaceState({ tela: tela.id, indice: 0 } satisfies Estado, "");
    } else if (tela.id !== telaAtual) {
      history.pushState({ tela: tela.id, indice: (estado?.indice ?? 0) + 1 } satisfies Estado, "");
    }
  }
  if (!registrar && tela.id !== id) {
    // a tela guardada não existe mais para este usuário (ex.: saiu da conta): corrige o histórico
    const estado = history.state as Estado | null;
    history.replaceState({ tela: tela.id, indice: estado?.indice ?? 0 } satisfies Estado, "");
  }
  telaAtual = tela.id;
  desenharMenu(tela.id);
  void atualizarNotificacoes();
  try {
    await tela.abrir(raiz);
  } catch (e) {
    aviso(mensagemDe(e), "erro");
  }
}

/** Volta à tela anterior; se não houver (página aberta direto), vai para a consulta do acervo. */
function voltar(): void {
  const estado = history.state as Estado | null;
  if (estado && estado.indice > 0) {
    history.back();
  } else {
    void navegar("acervo");
  }
}

window.addEventListener("popstate", (ev) => {
  const estado = ev.state as Estado | null;
  void navegar(estado?.tela ?? "inicio", false);
});

// Clicar na marca "Biblioteca" volta à tela inicial (visitante: frase de boas-vindas).
document.querySelector(".marca")?.addEventListener("click", () => void navegar("inicio"));

$("#menu").addEventListener("click", (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLButtonElement>("[data-tela]");
  if (b?.dataset["tela"]) {
    void navegar(b.dataset["tela"]);
  }
});

$("#usuario").addEventListener("click", async (ev) => {
  const alvo = ev.target as HTMLElement;
  if (alvo.closest("#entrar")) {
    await navegar("login");
  } else if (alvo.closest("#minha-senha")) {
    await navegar("senha");
  } else if (alvo.closest("#sair")) {
    await api.logout().catch(() => undefined);
    await navegar("acervo");
  }
});

// No celular as tabelas viram cartões: cada célula precisa saber o nome da sua coluna.
new MutationObserver(() => rotularTabelas(raiz)).observe(raiz, { childList: true, subtree: true });
configurarNotificacoes((tela) => void navegar(tela));

// Sessão vencida: avisa e leva ao login, em vez de deixar a tela "logada" sem funcionar.
window.addEventListener("sessao-expirada", () => {
  if (telaAtual !== "login") {
    aviso("Sua sessão expirou. Entre novamente.", "erro");
    void navegar("login");
  }
});

montarEstante();
// Ao recarregar a página (F5), continua na mesma tela: o navegador guarda a tela no histórico.
const estadoInicial = history.state as Estado | null;
if (estadoInicial?.tela) {
  telaAtual = estadoInicial.tela;
  void navegar(estadoInicial.tela, false);
} else {
  void navegar("inicio");
}
