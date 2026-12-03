package biblioteca.modelo;

import biblioteca.excecao.RegraNegocioException;
import java.util.ArrayList;
import java.time.LocalDate;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

/**
 * Representa o TÍTULO da obra (não a cópia física). Mantém uma composição com Exemplar:
 * um exemplar só é criado por meio de um livro e não existe sem ele.
 */
public class Livro implements Identificavel {

    private int id;
    private final String titulo;
    private final String autor;
    private final String editora;
    private final String isbn;
    private final String assunto;
    private final List<Exemplar> exemplares = new ArrayList<>();
    private final List<Reserva> reservas = new ArrayList<>();

    public Livro(String titulo, String autor, String editora, String isbn, String assunto) {
        exigir(titulo, "título");
        exigir(autor, "autor");
        exigir(editora, "editora");
        exigir(isbn, "ISBN");
        exigir(assunto, "assunto");
        this.titulo = titulo.trim();
        this.autor = autor.trim();
        this.editora = editora.trim();
        this.isbn = isbn.trim();
        this.assunto = assunto.trim();
    }

    private static void exigir(String valor, String campo) {
        if (valor == null || valor.isBlank()) {
            throw new RegraNegocioException("O campo " + campo + " é obrigatório.");
        }
    }

    /** Cria uma nova cópia física vinculada a este título (RF02). */
    public Exemplar adicionarExemplar(String codigoTombo) {
        Exemplar exemplar = new Exemplar(this, codigoTombo);
        exemplares.add(exemplar);
        return exemplar;
    }

    /** Reconstrói um exemplar gravado no banco, mantendo a composição com este livro. */
    public Exemplar restaurarExemplar(int id, String codigoTombo, SituacaoExemplar situacao,
                                      java.time.LocalDate dataBaixa, String motivoBaixa) {
        Exemplar exemplar = new Exemplar(this, codigoTombo);
        exemplar.restaurarEstado(id, situacao, dataBaixa, motivoBaixa);
        exemplares.add(exemplar);
        return exemplar;
    }

    public int qtdDisponiveis() {
        int total = 0;
        for (Exemplar e : exemplares) {
            if (e.estaDisponivel()) {
                total++;
            }
        }
        return total;
    }

    /** Exemplares ainda em circulação (exclui os baixados). */
    public int qtdTotal() {
        int total = 0;
        for (Exemplar e : exemplares) {
            if (e.getSituacao() != SituacaoExemplar.BAIXADO) {
                total++;
            }
        }
        return total;
    }

    public List<Exemplar> getExemplares() {
        return Collections.unmodifiableList(exemplares);
    }

    // ---------- Reservas (RF11): a fila é do título ----------

    /** Chamado por Leitor.reservar() e pela carga do banco (relacionamento Livro 1 — 0..* Reserva). */
    void adicionarReserva(Reserva reserva) {
        reservas.add(reserva);
    }

    public List<Reserva> getReservas() {
        return Collections.unmodifiableList(reservas);
    }

    /** Leitores esperando um exemplar, por ordem de solicitação (quem pediu primeiro é atendido primeiro). */
    public List<Reserva> filaDeEspera() {
        return reservas.stream()
                .filter(r -> r.getSituacao() == SituacaoReserva.NA_FILA)
                .sorted(Comparator.comparing(Reserva::getDataSolicitacao)
                        .thenComparingInt(r -> r.getId() == 0 ? Integer.MAX_VALUE : r.getId()))
                .toList();
    }

    public boolean possuiFilaDeEspera() {
        return reservas.stream().anyMatch(r -> r.getSituacao() == SituacaoReserva.NA_FILA);
    }

    int posicaoNaFila(Reserva reserva) {
        return filaDeEspera().indexOf(reserva) + 1;
    }

    /** Reserva ativa do leitor neste título (na fila ou aguardando retirada), se houver. */
    public Optional<Reserva> reservaAtivaDe(Leitor leitor) {
        return reservas.stream().filter(r -> r.isAtiva() && r.getLeitor() == leitor).findFirst();
    }

    /** Reserva que está segurando este exemplar (situação RESERVADO), se houver. */
    public Optional<Reserva> reservaQueSepara(Exemplar exemplar) {
        return reservas.stream()
                .filter(r -> r.getSituacao() == SituacaoReserva.AGUARDANDO_RETIRADA && r.getExemplar() == exemplar)
                .findFirst();
    }

    /**
     * Um exemplar ficou livre (devolução, cadastro ou reserva encerrada): se há fila, ele é separado
     * para o primeiro da fila, que é avisado. Devolve a reserva atendida, ou null se não havia fila.
     */
    public Reserva encaminharExemplar(Exemplar exemplar, LocalDate hoje) {
        if (!exemplar.estaDisponivel()) {
            return null;
        }
        List<Reserva> fila = filaDeEspera();
        if (fila.isEmpty()) {
            return null;
        }
        Reserva primeira = fila.get(0);
        primeira.separar(exemplar, hoje);
        return primeira;
    }

    /** Encerra as reservas cujo prazo de retirada venceu e passa o exemplar para o próximo da fila. */
    public boolean processarReservasVencidas(LocalDate hoje) {
        boolean mudou = false;
        for (Reserva r : new ArrayList<>(reservas)) {
            if (r.prazoVencido(hoje)) {
                Exemplar liberado = r.expirar(hoje);
                if (liberado != null) {
                    encaminharExemplar(liberado, hoje);
                }
                mudou = true;
            }
        }
        return mudou;
    }

    @Override
    public int getId() {
        return id;
    }

    @Override
    public void setId(int id) {
        this.id = id;
    }

    public String getTitulo() {
        return titulo;
    }

    public String getAutor() {
        return autor;
    }

    public String getEditora() {
        return editora;
    }

    public String getIsbn() {
        return isbn;
    }

    public String getAssunto() {
        return assunto;
    }
}
