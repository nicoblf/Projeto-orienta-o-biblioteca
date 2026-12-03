package biblioteca.servico;

import biblioteca.excecao.AcessoNegadoException;
import biblioteca.excecao.RecursoNaoEncontradoException;
import biblioteca.modelo.Exemplar;
import biblioteca.modelo.Leitor;
import biblioteca.modelo.Livro;
import biblioteca.modelo.Reserva;
import biblioteca.modelo.SituacaoReserva;
import biblioteca.modelo.Usuario;
import biblioteca.repositorio.ReservaRepositorio;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;

/**
 * Fila de reservas por título (RF11). Como os demais serviços, só busca os objetos e chama o modelo:
 * as regras ficam em Leitor.reservar(), Livro.encaminharExemplar() e na própria Reserva.
 */
public class ReservaServico {

    private final ReservaRepositorio reservas;
    private final AcervoServico acervo;
    private final LeitorServico leitores;

    public ReservaServico(ReservaRepositorio reservas, AcervoServico acervo, LeitorServico leitores) {
        this.reservas = reservas;
        this.acervo = acervo;
        this.leitores = leitores;
    }

    /** O próprio leitor entra na fila de um título. */
    public Reserva reservar(Leitor leitor, int livroId) {
        acervo.processarReservasVencidas();
        Livro livro = acervo.buscarLivro(livroId);
        Reserva reserva = leitor.reservar(livro, LocalDate.now());
        reservas.salvar(reserva);
        return reserva;
    }

    /** O bibliotecário coloca um leitor na fila (ex.: atendimento no balcão). */
    public Reserva reservarPara(String matricula, int livroId) {
        return reservar(leitores.buscarPorMatricula(matricula), livroId);
    }

    /** O leitor só cancela as próprias reservas; o bibliotecário cancela qualquer uma. */
    public Reserva cancelar(Usuario solicitante, int reservaId) {
        Reserva reserva = buscar(reservaId);
        if (solicitante instanceof Leitor l && l != reserva.getLeitor()) {
            throw new AcessoNegadoException(403, "Você só pode cancelar as suas próprias reservas.");
        }
        encerrar(reserva);
        return reserva;
    }

    /** Leitor desativado ou excluído sai das filas. Devolve true se ele tinha alguma reserva (histórico). */
    public boolean cancelarTodasDo(Leitor leitor) {
        List<Reserva> doLeitor = reservas.listar().stream().filter(r -> r.getLeitor() == leitor).toList();
        doLeitor.stream().filter(Reserva::isAtiva).forEach(this::encerrar);
        return !doLeitor.isEmpty();
    }

    private void encerrar(Reserva reserva) {
        LocalDate hoje = LocalDate.now();
        Exemplar liberado = reserva.cancelar(hoje);
        if (liberado != null) {
            // o exemplar que estava separado segue para o próximo da fila (ou fica disponível)
            reserva.getLivro().encaminharExemplar(liberado, hoje);
        }
        acervo.gravarSituacaoDo(reserva.getLivro());
    }

    public Reserva buscar(int id) {
        return reservas.buscarPorId(id).orElseThrow(() -> new RecursoNaoEncontradoException("Reserva não encontrada."));
    }

    /** Reservas em andamento: primeiro as que aguardam retirada, depois a fila de cada título em ordem. */
    public List<Reserva> listarAtivas() {
        acervo.processarReservasVencidas();
        return reservas.listar().stream()
                .filter(Reserva::isAtiva)
                .sorted(Comparator.comparing((Reserva r) -> r.getSituacao() != SituacaoReserva.AGUARDANDO_RETIRADA)
                        .thenComparing(r -> r.getLivro().getTitulo())
                        .thenComparingInt(Reserva::getPosicaoFila))
                .toList();
    }

    public List<Reserva> listarTodas() {
        acervo.processarReservasVencidas();
        return reservas.listar().stream()
                .sorted(Comparator.comparing(Reserva::getDataSolicitacao).reversed()
                        .thenComparing(Comparator.comparingInt(Reserva::getId).reversed()))
                .toList();
    }

    /** Reservas do leitor: as ativas primeiro, depois o histórico mais recente. */
    public List<Reserva> doLeitor(Leitor leitor) {
        acervo.processarReservasVencidas();
        return reservas.listar().stream()
                .filter(r -> r.getLeitor() == leitor)
                .sorted(Comparator.comparing((Reserva r) -> !r.isAtiva())
                        .thenComparing(Comparator.comparingInt(Reserva::getId).reversed()))
                .toList();
    }
}
