package biblioteca.web;

import biblioteca.excecao.RegraNegocioException;
import biblioteca.modelo.Leitor;
import biblioteca.modelo.Reserva;
import biblioteca.servico.ReservaServico;
import java.util.List;

/** Fila de reservas por título (RF11). */
public class ReservaControlador implements Controlador {

    private final ReservaServico reservas;

    public ReservaControlador(ReservaServico reservas) {
        this.reservas = reservas;
    }

    @Override
    public void registrar(Roteador r) {
        r.adicionar("GET", "/api/reservas", Perfil.BIBLIOTECARIO, ctx -> {
            String status = ctx.consulta("status") == null ? "ativas" : ctx.consulta("status");
            List<Reserva> lista = switch (status) {
                case "ativas" -> reservas.listarAtivas();
                case "todas" -> reservas.listarTodas();
                default -> throw new RegraNegocioException("Status inválido: use ativas ou todas.");
            };
            return Resposta.ok(lista.stream().map(Apresentacao::reserva).toList());
        });

        // Leitor: reserva para si (livroId). Bibliotecário: reserva para um leitor (matricula + livroId).
        r.adicionar("POST", "/api/reservas", Perfil.AUTENTICADO, ctx -> {
            Reserva reserva = ctx.usuario() instanceof Leitor leitor
                    ? reservas.reservar(leitor, ctx.inteiro("livroId"))
                    : reservas.reservarPara(ctx.texto("matricula"), ctx.inteiro("livroId"));
            return Resposta.criado(Apresentacao.reserva(reserva));
        });

        r.adicionar("POST", "/api/reservas/{id}/cancelar", Perfil.AUTENTICADO, ctx ->
                Resposta.ok(Apresentacao.reserva(reservas.cancelar(ctx.usuario(), ctx.idRota("id")))));

        r.adicionar("GET", "/api/minhas-reservas", Perfil.LEITOR, ctx ->
                Resposta.ok(reservas.doLeitor(ctx.leitor()).stream().map(Apresentacao::reserva).toList()));
    }
}
