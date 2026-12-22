import { PONTO_STATUS, SITUACAO_ATIVIDADE } from "../constants/ponto.enum.js";
import type { RegistroPonto } from "../types/database.js";
import { getNowBR, parseTime, toLocalDateString } from "./utils.js";

export const MINUTOS_PRESTES_A_INICIAR = 15;
const MINUTOS_POR_DIA = 1440;
const LIMITE_PONTO_ABERTO_MIN = 240;

export interface JanelaTurno {
    inicio: number;
    fim: number;
}

export interface MomentoReferencia {
    isHoje: boolean;
    isFuturo: boolean;
    minutoAtual: number;
}

interface DadosSituacao {
    registro: Pick<RegistroPonto, "entrada_hora" | "saida_hora">;
    janela: JanelaTurno | null;
    momento: MomentoReferencia;
    ausenciaManual: boolean;
}

const paraMinutos = (horario: string): number => {
    const [horas, minutos] = parseTime(horario);
    return horas * 60 + minutos;
};

export function calcularJanelaTurno(horaInicio?: string | null, horaFim?: string | null): JanelaTurno | null {
    if (!horaInicio || !horaFim) return null;
    const inicio = paraMinutos(horaInicio);
    const fim = paraMinutos(horaFim);
    return { inicio, fim: fim <= inicio ? fim + MINUTOS_POR_DIA : fim };
}

export function obterMomentoReferencia(dataReferencia: string, agora: Date = new Date()): MomentoReferencia {
    const hoje = toLocalDateString(agora);
    return {
        isHoje: dataReferencia === hoje,
        isFuturo: dataReferencia > hoje,
        minutoAtual: paraMinutos(getNowBR(agora))
    };
}

export function calcularSituacaoAtividade({ registro, janela, momento, ausenciaManual }: DadosSituacao): SITUACAO_ATIVIDADE {
    const { isHoje, isFuturo, minutoAtual } = momento;

    if (registro.saida_hora) return SITUACAO_ATIVIDADE.FINALIZADO;
    if (registro.entrada_hora) {
        const passouDoFim = isHoje && !!janela && minutoAtual > janela.fim;
        return passouDoFim ? SITUACAO_ATIVIDADE.HORA_EXTRA : SITUACAO_ATIVIDADE.TRABALHANDO;
    }

    if (ausenciaManual) return SITUACAO_ATIVIDADE.SEM_ATIVIDADE;
    if (isFuturo) return SITUACAO_ATIVIDADE.AGUARDANDO_INICIO;
    if (!isHoje) return SITUACAO_ATIVIDADE.SEM_ATIVIDADE;
    if (!janela) return SITUACAO_ATIVIDADE.AGUARDANDO_INICIO;
    if (minutoAtual > janela.fim) return SITUACAO_ATIVIDADE.SEM_ATIVIDADE;
    if (minutoAtual > janela.inicio) return SITUACAO_ATIVIDADE.ATRASADO;
    if (janela.inicio - minutoAtual <= MINUTOS_PRESTES_A_INICIAR) return SITUACAO_ATIVIDADE.PRESTES_A_INICIAR;
    return SITUACAO_ATIVIDADE.AGUARDANDO_INICIO;
}

export function calcularStatusSemRegistro(
    janela: JanelaTurno,
    momento: MomentoReferencia,
    toleranciaAtraso: number
): { status_entrada: PONTO_STATUS; status_saida: PONTO_STATUS } {
    const { isHoje, isFuturo, minutoAtual } = momento;

    if (isFuturo) return { status_entrada: PONTO_STATUS.CINZA, status_saida: PONTO_STATUS.CINZA };
    if (!isHoje || minutoAtual > janela.fim) return { status_entrada: PONTO_STATUS.AUSENTE, status_saida: PONTO_STATUS.AUSENTE };

    const atraso = minutoAtual - janela.inicio;
    const status_saida = PONTO_STATUS.CINZA;
    if (atraso < 0) return { status_entrada: PONTO_STATUS.CINZA, status_saida };
    if (atraso === 0) return { status_entrada: PONTO_STATUS.VERDE, status_saida };
    if (atraso <= toleranciaAtraso) return { status_entrada: PONTO_STATUS.AMARELO, status_saida };
    return { status_entrada: PONTO_STATUS.VERMELHO, status_saida };
}

export function calcularStatusSaidaPontoAberto(janela: JanelaTurno, momento: MomentoReferencia): PONTO_STATUS | null {
    const { isHoje, isFuturo, minutoAtual } = momento;

    if (isFuturo) return null;
    if (!isHoje || minutoAtual > janela.fim + LIMITE_PONTO_ABERTO_MIN) return PONTO_STATUS.PENDENTE;
    return minutoAtual > janela.fim ? PONTO_STATUS.AMARELO : null;
}
