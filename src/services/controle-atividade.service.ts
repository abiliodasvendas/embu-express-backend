import { supabaseAdmin } from "../config/supabase.js";
import { CADASTRO_STATUS } from "../constants/cadastro.enum.js";
import { FilterOptions } from "../constants/filters.enum.js";
import { AusenciaManual, ausenciaManualRepository } from "../repositories/ausencia-manual.repository.js";
import type { ColaboradorCliente, HorarioTrabalhoTurno, RegistroPonto, Usuario } from "../types/database.js";
import {
    calcularJanelaTurno,
    calcularSituacaoAtividade,
    calcularStatusSaidaPontoAberto,
    calcularStatusSemRegistro,
    MomentoReferencia,
    obterMomentoReferencia
} from "../utils/situacao-atividade.helper.js";
import { extractDateOnly, formatPoint, getDayOfWeekBR } from "../utils/utils.js";
import { bloqueiaTurno } from "./bloqueio-inicio.service.js";
import { configuracaoService } from "./configuracao.service.js";

export interface FiltrosControleAtividade {
    data_referencia: string;
    usuario_id?: string;
    cliente_id?: string | number;
    searchTerm?: string;
}

interface TurnoDoDia {
    link: ColaboradorCliente;
    usuario: Usuario;
    horario: HorarioTrabalhoTurno;
}

type UsuarioComTurnos = Usuario & { links?: ColaboradorCliente[] };

const TOLERANCIA_ATRASO_PADRAO_MIN = 15;

const valorDoFiltro = (valor?: string | number): string | null =>
    valor && valor !== FilterOptions.TODOS ? String(valor) : null;

const isVigente = (link: ColaboradorCliente, dataReferencia: string): boolean => {
    const dataInicio = extractDateOnly(link.data_inicio) || extractDateOnly(link.created_at);
    const dataFim = extractDateOnly(link.data_fim);
    return (!dataInicio || dataInicio <= dataReferencia) && (!dataFim || dataFim >= dataReferencia);
};

const isPontoDoTurno = (ponto: RegistroPonto, { link, horario }: TurnoDoDia): boolean => {
    if (ponto.usuario_id !== link.colaborador_id) return false;
    if (ponto.colaborador_cliente_id) return String(ponto.colaborador_cliente_id) === String(link.id);
    return ponto.cliente_id === link.cliente_id && ponto.detalhes_calculo?.entrada?.turno_base === horario.hora_inicio;
};

const compararPorNome = (a: RegistroPonto, b: RegistroPonto): number =>
    (a.usuario?.nome_completo?.toLowerCase() || "").localeCompare(b.usuario?.nome_completo?.toLowerCase() || "");

const montarPontoDoTurno = (ponto: RegistroPonto, turno: TurnoDoDia, momento: MomentoReferencia): RegistroPonto => {
    const registro: RegistroPonto = {
        ...formatPoint(ponto),
        usuario: turno.usuario,
        cliente: ponto.cliente ?? turno.link.cliente
    };
    const janela = calcularJanelaTurno(turno.horario.hora_inicio, turno.horario.hora_fim);
    if (registro.saida_hora || !janela) return registro;

    return { ...registro, status_saida: calcularStatusSaidaPontoAberto(janela, momento) ?? registro.status_saida };
};

const montarTurnoSemRegistro = (
    { link, usuario, horario }: TurnoDoDia,
    dataReferencia: string,
    momento: MomentoReferencia,
    toleranciaAtraso: number
): RegistroPonto => {
    const janela = calcularJanelaTurno(horario.hora_inicio, horario.hora_fim) ?? { inicio: 0, fim: 0 };

    return {
        id: link.id,
        usuario_id: link.colaborador_id,
        data_referencia: dataReferencia,
        usuario,
        entrada_hora: null,
        saida_hora: null,
        ...calcularStatusSemRegistro(janela, momento, toleranciaAtraso),
        cliente_id: link.cliente_id,
        cliente: link.cliente,
        colaborador_cliente: link,
        empresa_id: link.empresa_id,
        colaborador_cliente_id: link.id,
        detalhes_calculo: {
            entrada: {
                turno_base: horario.hora_inicio,
                tolerancia: toleranciaAtraso,
                diff_minutos: momento.isHoje ? Math.max(0, momento.minutoAtual - janela.inicio) : 0
            },
            saida: { turno_base: horario.hora_fim, tolerancia: 0, diff_minutos: 0 },
            resumo: {
                horas_trabalhadas: "--:--",
                horas_pausa: "0h 0min",
                pausa_total: 0,
                pausa_configurada: horario.tolerancia_pausa_min ?? 0,
                pausa_extra: 0,
                km_trabalhado: 0,
                km_pausa: 0
            }
        },
        ausente: true
    };
};

const comSituacao = (registro: RegistroPonto, momento: MomentoReferencia, ausencias: AusenciaManual[]): RegistroPonto => {
    const ausenciaManual = !registro.entrada_hora && ausencias.some(ausencia =>
        ausencia.usuario_id === registro.usuario_id && bloqueiaTurno(ausencia, registro.colaborador_cliente_id ?? null)
    );
    const janela = calcularJanelaTurno(
        registro.detalhes_calculo?.entrada?.turno_base,
        registro.detalhes_calculo?.saida?.turno_base
    );

    return {
        ...registro,
        ausencia_manual: ausenciaManual,
        situacao: calcularSituacaoAtividade({ registro, janela, momento, ausenciaManual })
    };
};

export const controleAtividadeService = {
    async listarDoDia(filtros: FiltrosControleAtividade): Promise<RegistroPonto[]> {
        const { data_referencia: dataReferencia } = filtros;
        const [usuarios, pontos, ausencias, configTolerancia] = await Promise.all([
            this.buscarUsuariosComTurnos(filtros),
            this.buscarPontosDoDia(filtros),
            ausenciaManualRepository.listarPorData(dataReferencia),
            configuracaoService.getConfiguracao("tolerancia_amarelo_min")
        ]);

        const momento = obterMomentoReferencia(dataReferencia);
        const toleranciaAtraso = Number(configTolerancia?.valor || TOLERANCIA_ATRASO_PADRAO_MIN);
        const pontosUsados = new Set<number>();

        const registrosDosTurnos = this.listarTurnosDoDia(usuarios, dataReferencia).map(turno => {
            const ponto = pontos.find(p => !pontosUsados.has(p.id) && isPontoDoTurno(p, turno));
            if (!ponto) return montarTurnoSemRegistro(turno, dataReferencia, momento, toleranciaAtraso);
            pontosUsados.add(ponto.id);
            return montarPontoDoTurno(ponto, turno, momento);
        });

        const registrosForaDaEscala = pontos
            .filter(ponto => !pontosUsados.has(ponto.id))
            .map(ponto => ({
                ...formatPoint(ponto),
                usuario: usuarios.find(usuario => usuario.id === ponto.usuario_id) ?? ponto.usuario
            }));

        return [...registrosDosTurnos, ...registrosForaDaEscala]
            .map(registro => comSituacao(registro, momento, ausencias))
            .sort(compararPorNome);
    },

    listarTurnosDoDia(usuarios: UsuarioComTurnos[], dataReferencia: string): TurnoDoDia[] {
        const diaSemana = getDayOfWeekBR(`${dataReferencia}T12:00:00Z`);

        return usuarios.flatMap(usuario =>
            (usuario.links ?? []).flatMap(link => {
                const horario = link.horarios?.find(h => h.dia_semana === diaSemana);
                return horario && isVigente(link, dataReferencia) ? [{ link, usuario, horario }] : [];
            })
        );
    },

    async buscarUsuariosComTurnos({ usuario_id, cliente_id, searchTerm }: FiltrosControleAtividade): Promise<UsuarioComTurnos[]> {
        const clienteId = valorDoFiltro(cliente_id);
        const usuarioId = valorDoFiltro(usuario_id);
        let query = supabaseAdmin
            .from("usuarios")
            .select("*, perfil:perfis(*), links:colaborador_clientes!inner(*, cliente:clientes(*), unidade:unidades_cliente(*), horarios:colaborador_cliente_horarios(*))")
            .eq("status", CADASTRO_STATUS.ATIVO);

        if (clienteId) query = query.eq("links.cliente_id", clienteId);
        if (usuarioId) query = query.eq("id", usuarioId);
        if (searchTerm) query = query.or(`nome_completo.ilike.%${searchTerm}%,cpf.ilike.%${searchTerm}%`);

        const { data, error } = await query;
        if (error) throw error;
        return (data ?? []) as unknown as UsuarioComTurnos[];
    },

    async buscarPontosDoDia({ data_referencia, usuario_id, cliente_id }: FiltrosControleAtividade): Promise<RegistroPonto[]> {
        const clienteId = valorDoFiltro(cliente_id);
        const usuarioId = valorDoFiltro(usuario_id);
        let query = supabaseAdmin
            .from("registros_ponto")
            .select("*, cliente:clientes(nome_fantasia), colaborador_cliente:colaborador_clientes(unidade:unidades_cliente(nome_unidade)), usuario:usuarios!registros_ponto_usuario_id_fkey(*), pausas:registros_pausas(*)")
            .eq("data_referencia", data_referencia);

        if (usuarioId) query = query.eq("usuario_id", usuarioId);
        if (clienteId) query = query.eq("cliente_id", clienteId);

        const { data, error } = await query;
        if (error) throw error;
        return (data ?? []) as unknown as RegistroPonto[];
    }
};
