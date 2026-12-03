package biblioteca.repositorio;

import biblioteca.modelo.Exemplar;
import biblioteca.modelo.Leitor;
import biblioteca.modelo.Reserva;
import biblioteca.modelo.SituacaoReserva;
import java.time.LocalDate;

/** Reservas de títulos (RF11). */
public class ReservaRepositorio extends RepositorioMemoria<Reserva> {

    private final Banco banco;

    public ReservaRepositorio() {
        this(null);
    }

    public ReservaRepositorio(Banco banco) {
        this.banco = banco;
    }

    @Override
    protected int inserir(Reserva r) {
        if (banco == null) {
            return super.inserir(r);
        }
        return banco.inserir("INSERT INTO reserva (leitor_id, livro_id, data_solicitacao, situacao, exemplar_id, "
                + "data_aviso, data_limite_retirada, data_encerramento) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                r.getLeitor().getId(), r.getLivro().getId(), r.getDataSolicitacao(), r.getSituacao().name(),
                idDe(r.getExemplar()), r.getDataAviso(), r.getDataLimiteRetirada(), r.getDataEncerramento());
    }

    @Override
    protected void atualizar(Reserva r) {
        if (banco != null) {
            banco.executar("UPDATE reserva SET situacao = ?, exemplar_id = ?, data_aviso = ?, data_limite_retirada = ?, "
                    + "data_encerramento = ? WHERE id = ?", r.getSituacao().name(), idDe(r.getExemplar()),
                    r.getDataAviso(), r.getDataLimiteRetirada(), r.getDataEncerramento(), r.getId());
        }
    }

    @Override
    protected void excluir(Reserva r) {
        if (banco != null) {
            banco.executar("DELETE FROM reserva WHERE id = ?", r.getId());
        }
    }

    private static Integer idDe(Exemplar e) {
        return e == null ? null : e.getId();
    }

    public void carregar(UsuarioRepositorio usuarios, LivroRepositorio livros, ExemplarRepositorio exemplares) {
        banco.consultar("SELECT * FROM reserva ORDER BY id", rs -> {
            Leitor leitor = (Leitor) usuarios.buscarPorId(rs.getInt("leitor_id")).orElseThrow();
            var livro = livros.buscarPorId(rs.getInt("livro_id")).orElseThrow();
            int exemplarId = rs.getInt("exemplar_id");
            Exemplar exemplar = rs.wasNull() ? null : exemplares.buscarPorId(exemplarId).orElse(null);
            Reserva r = Reserva.restaurar(rs.getInt("id"), leitor, livro,
                    rs.getObject("data_solicitacao", LocalDate.class), SituacaoReserva.valueOf(rs.getString("situacao")),
                    exemplar, rs.getObject("data_aviso", LocalDate.class),
                    rs.getObject("data_limite_retirada", LocalDate.class), rs.getObject("data_encerramento", LocalDate.class));
            adicionarCarregado(r);
            return r;
        });
    }
}
