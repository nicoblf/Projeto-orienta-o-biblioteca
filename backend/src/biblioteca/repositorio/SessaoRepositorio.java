package biblioteca.repositorio;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Sessões de login gravadas no banco, para que reiniciar o servidor não desconecte todo mundo.
 * Guarda só o HASH do token (SHA-256): quem ler a tabela não consegue usar as sessões.
 */
public class SessaoRepositorio {

    public record Gravada(String tokenHash, int usuarioId, LocalDateTime criadaEm) {
    }

    private final Banco banco;

    public SessaoRepositorio(Banco banco) {
        this.banco = banco;
    }

    public void gravar(String tokenHash, int usuarioId, LocalDateTime criadaEm) {
        if (banco != null) {
            banco.executar("INSERT INTO sessao (token_hash, usuario_id, criada_em) VALUES (?, ?, ?)",
                    tokenHash, usuarioId, Timestamp.valueOf(criadaEm));
        }
    }

    public void remover(String tokenHash) {
        if (banco != null) {
            banco.executar("DELETE FROM sessao WHERE token_hash = ?", tokenHash);
        }
    }

    /** Remove as sessões do usuário, menos a indicada (null = remove todas). */
    public void removerDoUsuario(int usuarioId, String excetoHash) {
        if (banco != null) {
            banco.executar("DELETE FROM sessao WHERE usuario_id = ? AND token_hash <> ?", usuarioId,
                    excetoHash == null ? "" : excetoHash);
        }
    }

    /** Apaga as sessões criadas até o limite (vencidas). */
    public void removerVencidas(LocalDateTime limite) {
        if (banco != null) {
            banco.executar("DELETE FROM sessao WHERE criada_em <= ?", Timestamp.valueOf(limite));
        }
    }

    /** Apaga as sessões vencidas e devolve as válidas. */
    public List<Gravada> carregarValidas(LocalDateTime criadasDepoisDe) {
        if (banco == null) {
            return List.of();
        }
        removerVencidas(criadasDepoisDe);
        return banco.consultar("SELECT token_hash, usuario_id, criada_em FROM sessao", rs -> new Gravada(
                rs.getString("token_hash"), rs.getInt("usuario_id"), rs.getTimestamp("criada_em").toLocalDateTime()));
    }
}
