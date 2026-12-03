package biblioteca.modelo;

/** Estados de uma reserva (RF11). As duas primeiras são as "ativas", as demais encerram a reserva. */
public enum SituacaoReserva {
    /** Esperando um exemplar ser devolvido. */
    NA_FILA,
    /** Um exemplar devolvido foi separado para o leitor, que foi avisado e tem um prazo para retirar. */
    AGUARDANDO_RETIRADA,
    /** O leitor retirou o exemplar (virou empréstimo). */
    ATENDIDA,
    /** Cancelada pelo leitor ou pelo bibliotecário. */
    CANCELADA,
    /** O leitor não retirou dentro do prazo; o exemplar passou para o próximo da fila. */
    EXPIRADA
}
