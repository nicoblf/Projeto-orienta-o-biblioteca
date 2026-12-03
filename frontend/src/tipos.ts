// Tipos que espelham as classes do modelo Java (Fase 2) como chegam da API.

export type Perfil = "LEITOR" | "BIBLIOTECARIO" | "ADMIN";

export interface Sessao {
  token: string;
  nome: string;
  perfil: Perfil;
  /** Senha provisória: o usuário precisa trocá-la antes de usar o sistema. */
  trocarSenha: boolean;
}

export interface UsuarioAdmin {
  id: number;
  nome: string;
  email: string;
  perfil: Perfil;
  identificacao: string | null;
  senhaProvisoria: boolean;
  ativo: boolean;
}

export interface RegistroLog {
  id: number;
  dataHora: string;
  usuario: string | null;
  perfil: Perfil | null;
  acao: string;
  detalhe: string | null;
  resultado: string | null;
  sucesso: boolean;
  ip: string | null;
}

export interface Livro {
  id: number;
  titulo: string;
  autor: string;
  editora: string;
  isbn: string;
  assunto: string;
  disponiveis: number;
  total: number;
  /** Leitores na fila de reserva deste título (RF11). */
  naFila: number;
}

export type SituacaoExemplar = "DISPONIVEL" | "EMPRESTADO" | "RESERVADO" | "BAIXADO";

export interface Exemplar {
  id: number;
  codigoTombo: string;
  livroId: number;
  titulo: string;
  situacao: SituacaoExemplar;
  dataBaixa: string | null;
  motivoBaixa: string | null;
  /** Quando RESERVADO: para quem o exemplar está separado. */
  reservadoPara: { reservaId: number; leitor: string; matricula: string; telefone: string | null; dataLimiteRetirada: string } | null;
}

export interface Categoria {
  id: number;
  nome: string;
  prazoDias: number;
  limiteObras: number;
  valorMultaDiaria: number;
  limiteRenovacoes: number;
}

export interface Leitor {
  id: number;
  nome: string;
  email: string;
  matricula: string;
  telefone: string | null;
  categoria: string;
  emprestimosAtivos: number;
  limiteObras: number;
  possuiPendencias: boolean;
  podeEmprestar: boolean;
  ativo: boolean;
}

export interface Multa {
  id: number;
  valor: number;
  dataGeracao: string;
  paga: boolean;
}

export interface Emprestimo {
  id: number;
  leitor: string;
  matricula: string;
  titulo: string;
  codigoTombo: string;
  bibliotecario: string;
  dataEmprestimo: string;
  dataPrevista: string;
  dataDevolucao: string | null;
  qtdRenovacoes: number;
  ativo: boolean;
  atrasado: boolean;
  diasAtraso: number;
  multaEstimada: number;
  telefone: string | null;
  podeRenovar: boolean;
  motivoNaoRenova: string | null;
  /** Leitores na fila de reserva do título deste empréstimo. */
  filaReserva: number;
  /** Depois da devolução: nome de quem tinha reserva e recebeu o exemplar separado. */
  separadoPara: string | null;
  multa: Multa | null;
}

export interface Painel {
  emprestimosAtivos: number;
  emprestimosAtrasados: number;
  devolucoesHoje: number;
  multasEmAberto: number;
  valorMultasEmAberto: number;
  titulos: number;
  exemplares: number;
  exemplaresDisponiveis: number;
  exemplaresBaixados: number;
  exemplaresReservados: number;
  reservasNaFila: number;
}

export type SituacaoReserva = "NA_FILA" | "AGUARDANDO_RETIRADA" | "ATENDIDA" | "CANCELADA" | "EXPIRADA";

/** Reserva de um título (RF11). */
export interface Reserva {
  id: number;
  livroId: number;
  titulo: string;
  autor: string;
  leitor: string;
  matricula: string;
  telefone: string | null;
  situacao: SituacaoReserva;
  ativa: boolean;
  /** 1 = próximo a ser atendido; 0 quando não está mais esperando. */
  posicaoFila: number;
  tamanhoFila: number;
  dataSolicitacao: string;
  /** Exemplar separado para o leitor (quando aguardando retirada). */
  codigoTombo: string | null;
  dataAviso: string | null;
  dataLimiteRetirada: string | null;
  dataEncerramento: string | null;
}
