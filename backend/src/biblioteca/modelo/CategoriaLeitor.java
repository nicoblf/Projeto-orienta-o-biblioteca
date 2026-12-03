package biblioteca.modelo;

import biblioteca.excecao.RegraNegocioException;

/**
 * Regras que variam por tipo de leitor (aluno, professor...): prazo, limite de obras,
 * multa diária e renovações. Alterar a regra da biblioteca não exige mudar o código.
 */
public class CategoriaLeitor implements Identificavel {

    private int id;
    private final String nome;
    private final int prazoDias;
    private final int limiteObras;
    private double valorMultaDiaria;
    private final int limiteRenovacoes;

    public CategoriaLeitor(String nome, int prazoDias, int limiteObras, double valorMultaDiaria, int limiteRenovacoes) {
        if (nome == null || nome.isBlank()) {
            throw new RegraNegocioException("O nome da categoria é obrigatório.");
        }
        if (prazoDias <= 0 || limiteObras <= 0 || valorMultaDiaria < 0 || limiteRenovacoes < 0) {
            throw new RegraNegocioException("Valores inválidos para a categoria " + nome + ".");
        }
        this.nome = nome.trim();
        this.prazoDias = prazoDias;
        this.limiteObras = limiteObras;
        this.valorMultaDiaria = valorMultaDiaria;
        this.limiteRenovacoes = limiteRenovacoes;
    }

    @Override
    public int getId() {
        return id;
    }

    @Override
    public void setId(int id) {
        this.id = id;
    }

    public String getNome() {
        return nome;
    }

    public int getPrazoDias() {
        return prazoDias;
    }

    public int getLimiteObras() {
        return limiteObras;
    }

    public double getValorMultaDiaria() {
        return valorMultaDiaria;
    }

    /**
     * Novo valor da multa por dia de atraso (definido pelo administrador). Vale para as multas geradas
     * a partir de agora e para as estimativas dos atrasos em andamento; multas já geradas não mudam.
     */
    public void alterarValorMultaDiaria(double novoValor) {
        if (Double.isNaN(novoValor) || novoValor < 0 || novoValor > 1000) {
            throw new RegraNegocioException("A multa diária deve estar entre R$ 0,00 e R$ 1.000,00.");
        }
        this.valorMultaDiaria = Math.round(novoValor * 100.0) / 100.0;
    }

    public int getLimiteRenovacoes() {
        return limiteRenovacoes;
    }
}
