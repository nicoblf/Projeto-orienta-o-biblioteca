package biblioteca.modelo;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Aluno ou professor que retira obras. Sabe dizer se possui pendências e se pode fazer um novo empréstimo. */
public class Leitor extends Usuario {

    private final String matricula;
    private final CategoriaLeitor categoria;
    private final String telefone; // somente dígitos (DDD + número); pode ser nulo em registros antigos
    private final List<Emprestimo> emprestimos = new ArrayList<>();

    public Leitor(String nome, String email, String senha, String matricula, CategoriaLeitor categoria) {
        this(nome, email, senha, matricula, categoria, null);
    }

    public Leitor(String nome, String email, String senha, String matricula, CategoriaLeitor categoria, String telefone) {
        super(nome, email, senha);
        if (matricula == null || matricula.isBlank()) {
            throw new biblioteca.excecao.RegraNegocioException("A matrícula é obrigatória.");
        }
        if (categoria == null) {
            throw new biblioteca.excecao.RegraNegocioException("A categoria do leitor é obrigatória.");
        }
        this.matricula = matricula.trim().toUpperCase();
        this.categoria = categoria;
        this.telefone = normalizarTelefone(telefone);
    }

    private Leitor(int id, String nome, String email, String senhaHash, String matricula, CategoriaLeitor categoria,
                   String telefone) {
        super(id, nome, email, senhaHash);
        this.matricula = matricula;
        this.categoria = categoria;
        this.telefone = telefone;
    }

    /** Mantém só os dígitos; exige DDD + número (10 ou 11 dígitos). Vazio/nulo = sem telefone. */
    public static String normalizarTelefone(String bruto) {
        if (bruto == null || bruto.isBlank()) {
            return null;
        }
        String digitos = bruto.replaceAll("[^0-9]", "");
        if (digitos.length() != 10 && digitos.length() != 11) {
            throw new biblioteca.excecao.RegraNegocioException("Telefone inválido: informe DDD + número (10 ou 11 dígitos).");
        }
        return digitos;
    }

    /** Reconstrói um leitor gravado no banco. */
    public static Leitor restaurar(int id, String nome, String email, String senhaHash,
                                   String matricula, CategoriaLeitor categoria, String telefone) {
        return new Leitor(id, nome, email, senhaHash, matricula, categoria, telefone);
    }

    /** Pendência = empréstimo atrasado ou multa em aberto (RF08). */
    public boolean possuiPendencias() {
        for (Emprestimo e : emprestimos) {
            if (e.estaAtrasado()) {
                return true;
            }
            if (e.getMulta() != null && !e.getMulta().isPaga()) {
                return true;
            }
        }
        return false;
    }

    public boolean possuiMultaEmAberto() {
        for (Emprestimo e : emprestimos) {
            if (e.getMulta() != null && !e.getMulta().isPaga()) {
                return true;
            }
        }
        return false;
    }

    public int qtdEmprestimosAtivos() {
        int total = 0;
        for (Emprestimo e : emprestimos) {
            if (e.estaAtivo()) {
                total++;
            }
        }
        return total;
    }

    public boolean podeEmprestar() {
        return !possuiPendencias() && qtdEmprestimosAtivos() < categoria.getLimiteObras();
    }

    /**
     * Entra na fila de espera de um título sem exemplar disponível (RF11). Só faz sentido reservar o
     * que não dá para retirar agora, e só quem poderia retirar (sem atraso nem multa) entra na fila.
     */
    public Reserva reservar(Livro livro, java.time.LocalDate hoje) {
        if (!isAtivo()) {
            throw new biblioteca.excecao.RegraNegocioException(getNome() + " está com o cadastro desativado.");
        }
        if (possuiPendencias()) {
            throw new biblioteca.excecao.RegraNegocioException(getNome()
                    + " possui atraso ou multa em aberto: regularize antes de reservar.");
        }
        if (livro.qtdTotal() == 0) {
            throw new biblioteca.excecao.RegraNegocioException("\"" + livro.getTitulo()
                    + "\" não tem exemplares em circulação; não há o que reservar.");
        }
        if (livro.qtdDisponiveis() > 0) {
            throw new biblioteca.excecao.RegraNegocioException("\"" + livro.getTitulo()
                    + "\" tem exemplar disponível agora: basta retirar no balcão.");
        }
        if (livro.reservaAtivaDe(this).isPresent()) {
            throw new biblioteca.excecao.RegraNegocioException(getNome() + " já tem reserva para \""
                    + livro.getTitulo() + "\".");
        }
        for (Emprestimo e : emprestimos) {
            if (e.estaAtivo() && e.getExemplar().getLivro() == livro) {
                throw new biblioteca.excecao.RegraNegocioException(getNome() + " já está com um exemplar de \""
                        + livro.getTitulo() + "\".");
            }
        }
        Reserva reserva = new Reserva(this, livro, hoje);
        livro.adicionarReserva(reserva);
        return reserva;
    }

    public List<Emprestimo> consultarEmprestimos() {
        return Collections.unmodifiableList(emprestimos);
    }

    /** Chamado pelo Bibliotecario ao registrar um empréstimo (relacionamento Leitor 1 — 0..* Emprestimo). */
    void adicionarEmprestimo(Emprestimo emprestimo) {
        emprestimos.add(emprestimo);
    }

    @Override
    public String getPerfil() {
        return "LEITOR";
    }

    public String getMatricula() {
        return matricula;
    }

    public String getTelefone() {
        return telefone;
    }

    public CategoriaLeitor getCategoria() {
        return categoria;
    }
}
