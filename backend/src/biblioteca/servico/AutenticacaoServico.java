package biblioteca.servico;

import biblioteca.excecao.AcessoNegadoException;
import biblioteca.modelo.Usuario;
import biblioteca.repositorio.SessaoRepositorio;
import biblioteca.repositorio.UsuarioRepositorio;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Login por e-mail e senha. As sessões (token -> usuário) ficam em memória para consulta rápida e
 * também no banco (só o hash do token), para sobreviverem a um reinício do servidor.
 */
public class AutenticacaoServico {

    /** Por quanto tempo uma sessão vale depois do login. */
    public static final int DURACAO_SESSAO_HORAS = 12;

    private record Sessao(Usuario usuario, LocalDateTime criadaEm) {
    }

    private final UsuarioRepositorio usuarios;
    private final SessaoRepositorio gravadas;
    /** Chave: hash SHA-256 do token. */
    private final Map<String, Sessao> sessoes = new ConcurrentHashMap<>();

    public AutenticacaoServico(UsuarioRepositorio usuarios) {
        this(usuarios, new SessaoRepositorio(null));
    }

    public AutenticacaoServico(UsuarioRepositorio usuarios, SessaoRepositorio gravadas) {
        this.usuarios = usuarios;
        this.gravadas = gravadas;
    }

    /** Recarrega do banco as sessões ainda válidas (chamado na partida, depois dos usuários). */
    public void carregarSessoes() {
        for (SessaoRepositorio.Gravada g : gravadas.carregarValidas(limite())) {
            usuarios.buscarPorId(g.usuarioId())
                    .filter(Usuario::isAtivo)
                    .ifPresent(u -> sessoes.put(g.tokenHash(), new Sessao(u, g.criadaEm())));
        }
    }

    /** Retorna o token da sessão. A mensagem de erro é a mesma para e-mail inexistente e senha errada. */
    public String login(String email, String senha) {
        if (email == null || senha == null) {
            throw new AcessoNegadoException(401, "E-mail ou senha inválidos.");
        }
        Optional<Usuario> usuario = usuarios.buscarPorEmail(email);
        if (usuario.isEmpty() || !usuario.get().isAtivo() || !usuario.get().autenticar(senha)) {
            throw new AcessoNegadoException(401, "E-mail ou senha inválidos.");
        }
        // limpeza: sessões vencidas (abas fechadas sem "Sair") não ficam acumulando
        sessoes.entrySet().removeIf(e -> !e.getValue().criadaEm().isAfter(limite()));
        gravadas.removerVencidas(limite());
        String token = UUID.randomUUID().toString();
        LocalDateTime agora = LocalDateTime.now();
        sessoes.put(hash(token), new Sessao(usuario.get(), agora));
        gravadas.gravar(hash(token), usuario.get().getId(), agora);
        return token;
    }

    public Usuario usuarioDoToken(String token) {
        if (token == null) {
            return null;
        }
        String h = hash(token);
        Sessao s = sessoes.get(h);
        if (s == null) {
            return null;
        }
        if (!s.criadaEm().isAfter(limite())) { // venceu
            sessoes.remove(h);
            gravadas.remover(h);
            return null;
        }
        return s.usuario();
    }

    public void logout(String token) {
        if (token != null) {
            sessoes.remove(hash(token));
            gravadas.remover(hash(token));
        }
    }

    /** O próprio usuário troca a senha (obrigatório quando ela é provisória). Encerra as suas outras sessões. */
    public void trocarSenha(Usuario usuario, String tokenAtual, String senhaAtual, String novaSenha) {
        if (usuario.isSenhaProvisoria()) {
            usuario.substituirSenhaProvisoria(novaSenha);
        } else {
            usuario.trocarSenha(senhaAtual, novaSenha);
        }
        usuarios.salvar(usuario);
        String atual = tokenAtual == null ? null : hash(tokenAtual);
        sessoes.entrySet().removeIf(e -> e.getValue().usuario() == usuario && !e.getKey().equals(atual));
        gravadas.removerDoUsuario(usuario.getId(), atual);
    }

    /** Derruba todas as sessões de um usuário (ex.: após o administrador redefinir a senha). */
    public void encerrarSessoesDe(Usuario usuario) {
        sessoes.values().removeIf(s -> s.usuario() == usuario);
        gravadas.removerDoUsuario(usuario.getId(), null);
    }

    private static LocalDateTime limite() {
        return LocalDateTime.now().minusHours(DURACAO_SESSAO_HORAS);
    }

    private static String hash(String token) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(d);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
