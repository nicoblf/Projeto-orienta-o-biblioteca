package biblioteca.modelo;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;

/** Formata datas no padrão brasileiro para as mensagens das regras de negócio. */
final class Datas {

    private static final DateTimeFormatter BR = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private Datas() {
    }

    static String br(LocalDate data) {
        return data == null ? "-" : data.format(BR);
    }
}
