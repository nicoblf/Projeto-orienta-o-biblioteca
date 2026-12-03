package biblioteca.modelo;

import biblioteca.excecao.RegraNegocioException;
import java.time.LocalDate;

/**
 * Pedido de um leitor por um TÍTULO sem exemplar disponível (RF11). A fila é por ordem de solicitação
 * e a reserva é sobre o Livro, não sobre uma cópia: qualquer exemplar devolvido atende o primeiro da fila.
 *
 * Ciclo de vida: NA_FILA -> (devolução de um exemplar) AGUARDANDO_RETIRADA -> ATENDIDA (empréstimo)
 * ou EXPIRADA (não retirou no prazo). Enquanto ativa, pode ser CANCELADA.
 */
public class Reserva implements Identificavel {

    /** Dias que o leitor tem para retirar o exemplar separado, contados a partir do aviso. */
    public static final int PRAZO_RETIRADA_DIAS = 3;

    private int id;
    private final Leitor leitor;
    private final Livro livro;
    private final LocalDate dataSolicitacao;
    private SituacaoReserva situacao = SituacaoReserva.NA_FILA;
    private Exemplar exemplar;          // exemplar separado (quando AGUARDANDO_RETIRADA)
    private LocalDate dataAviso;
    private LocalDate dataLimiteRetirada;
    private LocalDate dataEncerramento;

    /** Construtor restrito ao pacote: a reserva nasce de Leitor.reservar(), que valida as regras. */
    Reserva(Leitor leitor, Livro livro, LocalDate dataSolicitacao) {
        this.leitor = leitor;
        this.livro = livro;
        this.dataSolicitacao = dataSolicitacao;
    }

    /** Reconstrói uma reserva gravada no banco e a liga ao seu livro. */
    public static Reserva restaurar(int id, Leitor leitor, Livro livro, LocalDate dataSolicitacao,
                                    SituacaoReserva situacao, Exemplar exemplar, LocalDate dataAviso,
                                    LocalDate dataLimiteRetirada, LocalDate dataEncerramento) {
        Reserva r = new Reserva(leitor, livro, dataSolicitacao);
        r.id = id;
        r.situacao = situacao;
        r.exemplar = exemplar;
        r.dataAviso = dataAviso;
        r.dataLimiteRetirada = dataLimiteRetirada;
        r.dataEncerramento = dataEncerramento;
        livro.adicionarReserva(r);
        return r;
    }

    public boolean isAtiva() {
        return situacao == SituacaoReserva.NA_FILA || situacao == SituacaoReserva.AGUARDANDO_RETIRADA;
    }

    /** Posição na fila de espera do título (1 = próximo a ser atendido); 0 se não está esperando. */
    public int getPosicaoFila() {
        return livro.posicaoNaFila(this);
    }

    /** Um exemplar devolvido foi separado para este leitor: fica RESERVADO e o leitor é avisado. */
    void separar(Exemplar e, LocalDate hoje) {
        e.alterarSituacao(SituacaoExemplar.RESERVADO);
        this.exemplar = e;
        this.situacao = SituacaoReserva.AGUARDANDO_RETIRADA;
        this.dataLimiteRetirada = hoje.plusDays(PRAZO_RETIRADA_DIAS);
        notificar(hoje);
    }

    /**
     * Avisa o leitor que há exemplar separado para ele. O aviso aparece nas notificações do sistema
     * (sino) e na tela "Meus empréstimos"; o envio por e-mail/mensagem é uma evolução futura.
     */
    public void notificar(LocalDate hoje) {
        this.dataAviso = hoje;
    }

    /**
     * O leitor retirou um exemplar do título: a reserva foi atendida. Se o exemplar separado para ele
     * não foi o retirado, ele é liberado e devolvido (para seguir ao próximo da fila).
     */
    Exemplar atender(LocalDate hoje, Exemplar retirado) {
        Exemplar sobra = retirado == exemplar ? null : encerrar(SituacaoReserva.ATENDIDA, hoje);
        this.situacao = SituacaoReserva.ATENDIDA;
        this.dataEncerramento = hoje;
        return sobra;
    }

    /** Cancela a reserva. Se havia exemplar separado, ele é liberado e devolvido para quem o recebe. */
    public Exemplar cancelar(LocalDate hoje) {
        if (!isAtiva()) {
            throw new RegraNegocioException("Esta reserva já foi encerrada.");
        }
        return encerrar(SituacaoReserva.CANCELADA, hoje);
    }

    /** Passou o prazo de retirada? */
    public boolean prazoVencido(LocalDate hoje) {
        return situacao == SituacaoReserva.AGUARDANDO_RETIRADA && hoje.isAfter(dataLimiteRetirada);
    }

    Exemplar expirar(LocalDate hoje) {
        return encerrar(SituacaoReserva.EXPIRADA, hoje);
    }

    private Exemplar encerrar(SituacaoReserva fim, LocalDate hoje) {
        Exemplar liberado = null;
        if (situacao == SituacaoReserva.AGUARDANDO_RETIRADA && exemplar != null
                && exemplar.getSituacao() == SituacaoExemplar.RESERVADO) {
            exemplar.alterarSituacao(SituacaoExemplar.DISPONIVEL);
            liberado = exemplar;
        }
        this.situacao = fim;
        this.dataEncerramento = hoje;
        return liberado;
    }

    @Override
    public int getId() {
        return id;
    }

    @Override
    public void setId(int id) {
        this.id = id;
    }

    public Leitor getLeitor() {
        return leitor;
    }

    public Livro getLivro() {
        return livro;
    }

    public LocalDate getDataSolicitacao() {
        return dataSolicitacao;
    }

    public SituacaoReserva getSituacao() {
        return situacao;
    }

    public Exemplar getExemplar() {
        return exemplar;
    }

    public LocalDate getDataAviso() {
        return dataAviso;
    }

    public LocalDate getDataLimiteRetirada() {
        return dataLimiteRetirada;
    }

    public LocalDate getDataEncerramento() {
        return dataEncerramento;
    }
}
