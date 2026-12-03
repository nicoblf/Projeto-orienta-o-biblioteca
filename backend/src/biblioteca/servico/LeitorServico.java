package biblioteca.servico;

import biblioteca.excecao.RecursoNaoEncontradoException;
import biblioteca.excecao.RegraNegocioException;
import biblioteca.modelo.CategoriaLeitor;
import biblioteca.modelo.Leitor;
import biblioteca.repositorio.CategoriaRepositorio;
import biblioteca.repositorio.UsuarioRepositorio;
import biblioteca.util.SenhaUtil;
import java.util.List;

/** Cadastro de leitores e consulta das categorias (RF03). */
public class LeitorServico {

    private final UsuarioRepositorio usuarios;
    private final CategoriaRepositorio categorias;

    public LeitorServico(UsuarioRepositorio usuarios, CategoriaRepositorio categorias) {
        this.usuarios = usuarios;
        this.categorias = categorias;
    }

    public Leitor cadastrar(String nome, String email, String senha, String matricula, int categoriaId, String telefone) {
        if (telefone == null || telefone.isBlank()) {
            throw new RegraNegocioException("O telefone é obrigatório.");
        }
        CategoriaLeitor categoria = categorias.buscarPorId(categoriaId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Categoria não encontrada."));
        Leitor leitor = new Leitor(nome, email, senha, matricula, categoria, telefone);
        if (usuarios.buscarPorEmail(leitor.getEmail()).isPresent()) {
            throw new RegraNegocioException("Já existe um usuário com o e-mail " + leitor.getEmail() + ".");
        }
        if (usuarios.buscarLeitorPorMatricula(leitor.getMatricula()).isPresent()) {
            throw new RegraNegocioException("Já existe um leitor com a matrícula " + leitor.getMatricula() + ".");
        }
        usuarios.salvar(leitor);
        return leitor;
    }

    /**
     * Cadastro feito pelo bibliotecário: o sistema gera uma senha provisória, entregue ao leitor,
     * que será obrigado a trocá-la no primeiro login.
     */
    public AdministracaoServico.ComSenha<Leitor> cadastrarComSenhaProvisoria(String nome, String email, String matricula,
                                                                            int categoriaId, String telefone) {
        String senha = SenhaUtil.gerarSenhaProvisoria();
        Leitor leitor = cadastrar(nome, email, senha, matricula, categoriaId, telefone);
        leitor.definirSenhaProvisoria(senha);
        usuarios.salvar(leitor);
        return new AdministracaoServico.ComSenha<>(leitor, senha);
    }

    /** Categorias que podem ser escolhidas no autocadastro público. */
    public static final List<String> CATEGORIAS_AUTOCADASTRO = List.of("Aluno", "Professor");

    /** Autocadastro público: o próprio leitor escolhe se é aluno ou professor (padrão: aluno). */
    public Leitor autocadastrar(String nomeCategoria, String nome, String email, String senha, String matricula,
                                String telefone) {
        String escolhida = nomeCategoria == null || nomeCategoria.isBlank() ? "Aluno" : nomeCategoria.trim();
        if (CATEGORIAS_AUTOCADASTRO.stream().noneMatch(c -> c.equalsIgnoreCase(escolhida))) {
            throw new RegraNegocioException("Categoria inválida: escolha Aluno ou Professor.");
        }
        CategoriaLeitor categoria = categorias.listar().stream()
                .filter(c -> c.getNome().equalsIgnoreCase(escolhida))
                .findFirst()
                .orElseThrow(() -> new RegraNegocioException("Categoria " + escolhida + " não configurada."));
        return cadastrar(nome, email, senha, matricula, categoria.getId(), telefone);
    }

    public Leitor buscarPorMatricula(String matricula) {
        return usuarios.buscarLeitorPorMatricula(matricula == null ? "" : matricula)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Leitor com matrícula " + matricula + " não encontrado."));
    }

    public List<Leitor> listar() {
        return usuarios.listarLeitores();
    }

    public List<CategoriaLeitor> listarCategorias() {
        return categorias.listar();
    }
}
