import { supabaseAdmin } from "../config/supabase.js";
import { CADASTRO_STATUS } from "../constants/cadastro.enum.js";
import { FilterOptions } from "../constants/filters.enum.js";
import { messages } from "../constants/messages.js";
import { PONTO_STATUS } from "../constants/ponto.enum.js";
import { AppError } from "../errors/AppError.js";
import { ColaboradorCliente, PontoLocation as DatabasePontoLocation, Pausa, RegistroPonto, Usuario } from "../types/database.js";
import { TimeRecordRules } from "../utils/timeRecordRules.js";
import { extractDateOnly, formatPoint, getDayOfWeekBR, getNowBR, onlyNumbers, toBRTime, toLocalDateString } from "../utils/utils.js";
import { configuracaoService } from "./configuracao.service.js";
import { bloqueioInicioService } from "./bloqueio-inicio.service.js";
import { ausenciaManualRepository } from "../repositories/ausencia-manual.repository.js";
import { parseTime, pontoCalculatorService } from "./ponto-calculator.service.js";

// Interfaces
export interface PontoLocation {
    latitude?: number | null;
    longitude?: number | null;
    accuracy?: number | null;
    address?: string | null;
    device?: string | null;
}

export interface PontoPayload {
    usuario_id: string;
    data_referencia: string;
    entrada_hora?: string | null;
    saida_hora?: string | null;
    entrada_km?: number | null;
    saida_km?: number | null;
    cliente_id?: number | null;
    empresa_id?: number | null;
    colaborador_cliente_id?: number | null;
    entrada_loc?: PontoLocation | null;
    saida_loc?: PontoLocation | null;
    observacao?: string | null;
    criado_por?: string;
    status_saida?: string;
}

export interface FiltrosPonto {
    data_referencia?: string;
    usuario_id?: string;
    cliente_id?: string;
    empresa_id?: number;
    incluir_todos?: boolean;
    searchTerm?: string;
}

export interface OpcoesGravacaoPonto {
    limparAusenciaManual: boolean;
}

const GRAVACAO_PAINEL: OpcoesGravacaoPonto = { limparAusenciaManual: true };
const GRAVACAO_APP: OpcoesGravacaoPonto = { limparAusenciaManual: false };

interface PausaPayload {
    ponto_id: number;
    inicio_hora?: string;
    fim_hora?: string;
    inicio_km?: number | null;
    fim_km?: number | null;
    inicio_loc?: PontoLocation | null;
    fim_loc?: PontoLocation | null;
}

// Helper para processar dados de localização
function processLocationData(loc: PontoLocation | null | undefined): DatabasePontoLocation {
    if (!loc) return { lat: 0, lng: 0, accuracy: 0, address: "" };
    return {
        lat: loc.latitude || 0,
        lng: loc.longitude || 0,
        accuracy: loc.accuracy || undefined,
        address: loc.address || undefined
    };
}


export const pontoService = {
    calcularDistancia(lat1: number, lon1: number, lat2: number, lon2: number): number {
        const R = 6371e3; // raio da Terra em metros
        const phi1 = lat1 * Math.PI/180;
        const phi2 = lat2 * Math.PI/180;
        const deltaPhi = (lat2-lat1) * Math.PI/180;
        const deltaLambda = (lon2-lon1) * Math.PI/180;

        const a = Math.sin(deltaPhi/2) * Math.sin(deltaPhi/2) +
                Math.cos(phi1) * Math.cos(phi2) *
                Math.sin(deltaLambda/2) * Math.sin(deltaLambda/2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

        return R * c;
    },

    async registrarPonto(data: PontoPayload, opcoes: OpcoesGravacaoPonto = GRAVACAO_PAINEL): Promise<RegistroPonto> {
        const entrada_hora = (data.entrada_hora ? toBRTime(data.entrada_hora) : getNowBR()) as string;
        const saida_hora = (data.saida_hora ? toBRTime(data.saida_hora) : null) as (string | null);

        const orderCheck = TimeRecordRules.validateTimeOrder(entrada_hora, saida_hora);
        if (!orderCheck.valid) throw new AppError(orderCheck.message || "Erro de ordem");


        // 1. Buscar registros do dia E registros em aberto (de qualquer dia)
        const { data: registrosConflitantes, error: fetchError } = await supabaseAdmin
            .from("registros_ponto")
            .select("id, entrada_hora, saida_hora, colaborador_cliente_id, data_referencia, detalhes_calculo")
            .eq("usuario_id", data.usuario_id)
            .or(`data_referencia.eq.${data.data_referencia},saida_hora.is.null`);

        if (fetchError) throw fetchError;

        const { status_entrada, status_saida, detalhes_calculo, saldo_minutos, melhorTurno } = await pontoCalculatorService.calculateStatus(
            data.usuario_id,
            entrada_hora,
            saida_hora,
            data.entrada_km,
            data.saida_km,
            0,
            0,
            0,
            data.cliente_id || undefined,
            undefined,
            data.colaborador_cliente_id || undefined
        );

        const now = new Date(getNowBR());
        const turnoId = melhorTurno?.id || data.colaborador_cliente_id;

        if (registrosConflitantes && registrosConflitantes.length > 0) {
            // Filtrar apenas registros que ainda são considerados "ativos" ou são da mesma data
            const registrosValidos = registrosConflitantes.filter(r => {
                if (r.data_referencia === data.data_referencia) return true;
                if (!r.saida_hora && this.isPontoAtivo(r as any, now)) return true;
                return false;
            });

            // 1. Verificar se o turno já foi registrado hoje
            if (turnoId && registrosValidos.some(r => r.colaborador_cliente_id === turnoId && r.data_referencia === data.data_referencia)) {
                throw new AppError(messages.ponto.erro.duplicidadeTurno, 400);
            }

        }

        let finalClienteId = data.cliente_id;
        let finalEmpresaId = data.empresa_id;
        let finalVinculoId = data.colaborador_cliente_id;

        if (melhorTurno) {
            if (!finalClienteId) finalClienteId = melhorTurno.cliente_id;
            if (!finalEmpresaId) finalEmpresaId = melhorTurno.empresa_id;
            if (!finalVinculoId) finalVinculoId = melhorTurno.id;
        }

        const eLoc = processLocationData(data.entrada_loc);
        const sLoc = processLocationData(data.saida_loc);

        if (!data.saida_hora) {
            console.log(`[GEOFENCING] Diagnóstico de entrada para o usuário ${data.usuario_id}:`);
            console.log(` - Localização enviada:`, data.entrada_loc ? `${data.entrada_loc.latitude}, ${data.entrada_loc.longitude} (Precisão: ${data.entrada_loc.accuracy || 0}m)` : "Nenhuma");
            console.log(` - Vínculo de colaborador (finalVinculoId):`, finalVinculoId || "Não identificado");
        }

        // Geofencing Validation (Entrada) - Valida se o App enviou a localização e se é Início de Turno (sem saida_hora)
        if (!data.saida_hora && data.entrada_loc && data.entrada_loc.latitude && data.entrada_loc.longitude && finalVinculoId) {
            const { data: linkInfo } = await supabaseAdmin
                .from('colaborador_clientes')
                .select('validar_localizacao, unidade:unidades_cliente(latitude, longitude)')
                .eq('id', finalVinculoId)
                .single();

            if (linkInfo?.validar_localizacao !== false) {
                if (linkInfo?.unidade) {
                    const { latitude, longitude } = linkInfo.unidade as any;
                    if (latitude && longitude) {
                        const config = await configuracaoService.getConfiguracao('raio_geofencing_metros');
                        if (!config?.valor) {
                            throw new AppError("Configuração de raio de geofencing não encontrada.", 500);
                        }
                        const limit = parseInt(config.valor, 10);
                        
                        const dist = this.calcularDistancia(data.entrada_loc.latitude, data.entrada_loc.longitude, latitude, longitude);
                        
                        console.log(`[GEOFENCING] Validação de local para usuário ${data.usuario_id}:`);
                        console.log(` - Local Colaborador: ${data.entrada_loc.latitude}, ${data.entrada_loc.longitude}`);
                        if ((data.entrada_loc as any).accuracy) {
                            console.log(` - Precisão GPS: ${(data.entrada_loc as any).accuracy.toFixed(1)} metros`);
                        }
                        console.log(` - Local Unidade: ${latitude}, ${longitude}`);
                        console.log(` - Distância Calculada: ${dist.toFixed(2)} metros`);
                        console.log(` - Limite Configurado: ${limit} metros`);

                        if (dist > limit) {
                            console.warn(`[GEOFENCING] BLOQUEADO: Usuário fora do raio permitido.`);
                            throw new AppError(`Localização inválida: você está fora do raio permitido.`, 403);
                        }
                    }
                }
            } else {
                console.log(`[GEOFENCING] Ignorado: Turno ${finalVinculoId} do Usuário ${data.usuario_id} possui 'validar_localizacao' configurado como false.`);
            }
        }

        const { ...rest } = data;

        const payload = {
            ...rest,
            entrada_hora,
            saida_hora,
            entrada_km: data.entrada_km ?? null,
            saida_km: data.saida_km ?? null,
            status_entrada,
            status_saida: saida_hora ? (data.status_saida || status_saida) : null,
            detalhes_calculo,
            saldo_minutos,
            cliente_id: finalClienteId,
            empresa_id: finalEmpresaId,
            colaborador_cliente_id: finalVinculoId,
            entrada_loc: eLoc,
            saida_loc: sLoc,
            entrada_lat: eLoc.lat,
            entrada_lng: eLoc.lng,
            entrada_metadata: { accuracy: eLoc.accuracy, address: eLoc.address, device: data.entrada_loc?.device },
            saida_lat: sLoc.lat,
            saida_lng: sLoc.lng,
            saida_metadata: { accuracy: sLoc.accuracy, address: sLoc.address, device: data.saida_loc?.device }
        };

        const { data: inserted, error } = await supabaseAdmin
            .from("registros_ponto")
            .insert([payload])
            .select()
            .single();

        if (error) throw error;

        // Processa bônus de feriado se houver turno vinculado
        if (inserted?.colaborador_cliente_id) {
            await this.processarBonusFeriado(inserted.usuario_id, inserted.data_referencia, String(inserted.colaborador_cliente_id));
        }

        if (opcoes.limparAusenciaManual && inserted?.entrada_hora) {
            await this.limparAusenciaManualEOcorrencia(inserted.usuario_id, inserted.data_referencia, inserted.colaborador_cliente_id);
        }

        return formatPoint(inserted as unknown as RegistroPonto);
    },

    async processarBonusFeriado(usuarioId: string, dataReferencia: string, colaboradorClienteId: string): Promise<void> {
        try {
            const { data: feriados } = await supabaseAdmin
                .from("feriados")
                .select("id, descricao")
                .eq("data", dataReferencia);

            if (!feriados || feriados.length === 0) return;

            const feriado = feriados[0];
            const configFeriado = await configuracaoService.getConfiguracao("valor_adicional_feriado");
            const valorFeriado = configFeriado?.valor ? Number(configFeriado.valor) : 0;


            let tipoOcorrenciaId = null;
            const { data: tipos } = await supabaseAdmin
                .from("tipos_ocorrencia")
                .select("id")
                .ilike("descricao", "Feriado Trabalhado");

            if (tipos && tipos.length > 0) {
                tipoOcorrenciaId = tipos[0].id;
            } else {
                const { data: novoTipo } = await supabaseAdmin
                    .from("tipos_ocorrencia")
                    .insert([{ descricao: "Feriado Trabalhado", impacto_financeiro: true }])
                    .select()
                    .single();
                tipoOcorrenciaId = novoTipo?.id;
            }

            if (!tipoOcorrenciaId) return;

            // Verifica se já existe uma ocorrência de feriado para este colaborador nesta data e turno
            const { data: existingOcorrencia } = await supabaseAdmin
                .from("ocorrencias")
                .select("id")
                .eq("colaborador_id", usuarioId)
                .eq("colaborador_cliente_id", colaboradorClienteId)
                .eq("data_ocorrencia", dataReferencia)
                .eq("tipo_id", tipoOcorrenciaId)
                .maybeSingle();

            if (!existingOcorrencia) {
                await supabaseAdmin.from("ocorrencias").insert([{
                    colaborador_id: usuarioId,
                    colaborador_cliente_id: colaboradorClienteId,
                    tipo_id: tipoOcorrenciaId,
                    data_ocorrencia: dataReferencia,
                    valor: valorFeriado,
                    impacto_financeiro: true,
                    tipo_lancamento: "ENTRADA",
                    observacao: `Inclusão automática: ${feriado.descricao || 'Feriado Trabalhado'}`,
                    criado_por: usuarioId
                }]);
            }
        } catch (error) {
            console.error("Erro ao processar bônus automático de feriado:", error);
        }
    },

    async updatePonto(id: number, data: Partial<PontoPayload> & { force_recalculate?: boolean }, opcoes: OpcoesGravacaoPonto = GRAVACAO_PAINEL): Promise<RegistroPonto> {
        const { entrada_loc: _e, saida_loc: _s, force_recalculate, ...rest } = data;
        const payload: Partial<RegistroPonto> = {
            ...rest as unknown as Partial<RegistroPonto>,
            updated_at: getNowBR()
        };

        if (data.entrada_hora || data.saida_hora !== undefined || force_recalculate) {
            const existing = await this.getPonto(id);
            if (!existing) throw new AppError(messages.ponto.erro.naoEncontrado, 404);

            const entrada = (data.entrada_hora ? toBRTime(data.entrada_hora) : existing.entrada_hora) as string;
            const saida = (data.saida_hora !== undefined ? (data.saida_hora ? toBRTime(data.saida_hora) : null) : existing.saida_hora) as (string | null);

            const entradaKmRaw = data.entrada_km !== undefined ? onlyNumbers(String(data.entrada_km)) : String(existing.entrada_km || "");
            const saidaKmRaw = data.saida_km !== undefined ? onlyNumbers(String(data.saida_km)) : String(existing.saida_km || "");

            const entradaKm = entradaKmRaw ? parseInt(entradaKmRaw, 10) : null;
            const saidaKm = saidaKmRaw ? parseInt(saidaKmRaw, 10) : null;

            if (entrada && saida) {
                const orderCheck = TimeRecordRules.validateTimeOrder(entrada, saida);
                if (!orderCheck.valid) throw new AppError(orderCheck.message || "Erro de ordem");

            }

            const { data: pausas_db } = await supabaseAdmin
                .from("registros_pausas")
                .select("inicio_hora, fim_hora, distancia_trabalho, distancia_pausa")
                .eq("ponto_id", id);

            let totalPausasMin = 0;
            let totalKmTrab = 0;
            let totalKmPausa = 0;

            if (pausas_db && pausas_db.length > 0) {
                pausas_db.forEach(p => {
                    if (p.inicio_hora && p.fim_hora) {
                        const start = new Date(p.inicio_hora).getTime();
                        const end = new Date(p.fim_hora).getTime();
                        totalPausasMin += Math.round((end - start) / 60000);
                    }
                    totalKmTrab += Number(p.distancia_trabalho || 0);
                    totalKmPausa += Number(p.distancia_pausa || 0);
                });
            }

            const clienteIdAtualValue = data.cliente_id !== undefined ? data.cliente_id : existing.cliente_id;
            const clienteMudou = data.cliente_id !== undefined && data.cliente_id !== existing.cliente_id;

            const dayOfWeek = getDayOfWeekBR(entrada);
            let snapshot: Partial<ColaboradorCliente> | undefined = undefined;
            
            // Só usa snapshot se NÃO for um reprocessamento forçado e NÃO houver mudança de cliente
            if (!force_recalculate && !clienteMudou && existing.detalhes_calculo?.entrada?.turno_base && existing.detalhes_calculo?.saida?.turno_base) {
                snapshot = {
                    horarios: [{
                        dia_semana: dayOfWeek,
                        hora_inicio: existing.detalhes_calculo.entrada.turno_base,
                        hora_fim: existing.detalhes_calculo.saida.turno_base,
                        tolerancia_pausa_min: existing.detalhes_calculo.resumo?.pausa_configurada || 0
                    } as any]
                };
            }

            let kmTrabalhadoFinal = totalKmTrab;
            if (saida && saidaKm) {
                let lastKmForExit = 0;
                const { data: lastPausaForExit } = await supabaseAdmin
                    .from("registros_pausas")
                    .select("fim_km")
                    .eq("ponto_id", id)
                    .not("fim_hora", "is", null)
                    .order("id", { ascending: false })
                    .limit(1)
                    .maybeSingle();

                lastKmForExit = lastPausaForExit?.fim_km || existing.entrada_km || 0;
                payload.saida_distancia_trabalho = Math.max(0, saidaKm - lastKmForExit);
                kmTrabalhadoFinal += payload.saida_distancia_trabalho;
            }

            const { status_entrada, status_saida, detalhes_calculo, saldo_minutos, melhorTurno } = await pontoCalculatorService.calculateStatus(
                existing.usuario_id,
                entrada,
                saida,
                entradaKm ?? undefined,
                saidaKm ?? undefined,
                Math.round(totalPausasMin),
                kmTrabalhadoFinal,
                totalKmPausa,
                clienteIdAtualValue || undefined,
                snapshot,
                existing.colaborador_cliente_id ?? undefined
            );

            if (melhorTurno) {
                if (!existing.colaborador_cliente_id || clienteMudou) {
                    payload.colaborador_cliente_id = melhorTurno.id;
                    payload.empresa_id = melhorTurno.empresa_id;
                }
            }

            payload.status_entrada = status_entrada;
            payload.status_saida = status_saida;
            payload.detalhes_calculo = detalhes_calculo;
            payload.saldo_minutos = saldo_minutos;
        }

        if (data.entrada_loc) {
            const loc = processLocationData(data.entrada_loc);
            payload.entrada_lat = loc.lat;
            payload.entrada_lng = loc.lng;
            payload.entrada_metadata = { accuracy: loc.accuracy, address: loc.address || undefined, device: data.entrada_loc?.device || undefined };
        }

        if (data.saida_loc) {
            const loc = processLocationData(data.saida_loc);
            payload.saida_lat = loc.lat;
            payload.saida_lng = loc.lng;
            payload.saida_metadata = { accuracy: loc.accuracy, address: loc.address || undefined, device: data.saida_loc?.device || undefined };
        }

        const { data: updated, error } = await supabaseAdmin
            .from("registros_ponto")
            .update(payload)
            .eq("id", id)
            .select()
            .single();

        if (error) throw error;

        // Ao atualizar um ponto (ex: preenchimento manual retroativo), verifica se deve gerar bônus de feriado
        const registro = updated as any;
        if (registro?.colaborador_cliente_id) {
            await this.processarBonusFeriado(registro.usuario_id, registro.data_referencia, String(registro.colaborador_cliente_id));
        }

        if (opcoes.limparAusenciaManual && registro?.entrada_hora) {
            await this.limparAusenciaManualEOcorrencia(registro.usuario_id, registro.data_referencia, registro.colaborador_cliente_id);
        }

        return formatPoint(updated as unknown as RegistroPonto);
    },

    async getPonto(id: number): Promise<RegistroPonto | null> {
        const { data, error } = await supabaseAdmin
            .from("registros_ponto")
            .select("*, cliente:clientes(*), usuario:usuarios!registros_ponto_usuario_id_fkey(*), colaborador_cliente:colaborador_clientes(*, cliente:clientes(nome_fantasia), unidade:unidades_cliente(*)), pausas:registros_pausas(*)")
            .eq("id", id)
            .maybeSingle();
        if (error) throw error;
        return formatPoint(data as unknown as RegistroPonto);
    },

    async listPontos(filtros?: FiltrosPonto): Promise<RegistroPonto[]> {
        if (filtros?.incluir_todos) {
            const dataRef = filtros.data_referencia || toLocalDateString(new Date());

            let userQuery = supabaseAdmin
                .from("usuarios")
                .select("*, perfil:perfis(*), links:colaborador_clientes!inner(*, cliente:clientes(*), unidade:unidades_cliente(*), horarios:colaborador_cliente_horarios(*))")
                .eq("status", CADASTRO_STATUS.ATIVO);

            if (filtros.cliente_id && filtros.cliente_id !== FilterOptions.TODOS) {
                userQuery = userQuery.eq("links.cliente_id", filtros.cliente_id);
            }

            if (filtros.searchTerm) {
                userQuery = userQuery.or(`nome_completo.ilike.%${filtros.searchTerm}%,cpf.ilike.%${filtros.searchTerm}%`);
            }

            if (filtros.usuario_id && filtros.usuario_id !== FilterOptions.TODOS) {
                userQuery = userQuery.eq("id", filtros.usuario_id);
            }

            const { data: users, error: userError } = await userQuery;
            if (userError) throw userError;

            const scaleDay = getDayOfWeekBR(dataRef + "T12:00:00Z");

            const activeLinks: (ColaboradorCliente & { usuario: Usuario })[] = [];
            users?.forEach(u => {
                u.links?.forEach((link: ColaboradorCliente) => {
                    const dataInicio = extractDateOnly(link.data_inicio) || extractDateOnly(link.created_at);
                    const dataFim = extractDateOnly(link.data_fim);
                    const isVigente = (!dataInicio || dataInicio <= dataRef) && (!dataFim || dataFim >= dataRef);
                    const matchesCliente = !filtros.cliente_id || filtros.cliente_id === FilterOptions.TODOS || String(link.cliente_id) === String(filtros.cliente_id);
                    
                    const hConfig = link.horarios?.find(h => h.dia_semana === scaleDay);
                    const naEscala = !!hConfig;

                    if (isVigente && naEscala && matchesCliente) {
                        activeLinks.push({ ...link, usuario: u as Usuario });
                    }
                });
            });

            let pontoQuery = supabaseAdmin
                .from("registros_ponto")
                .select("*, cliente:clientes(nome_fantasia), colaborador_cliente:colaborador_clientes(unidade:unidades_cliente(nome_unidade)), usuario:usuarios!registros_ponto_usuario_id_fkey(*), pausas:registros_pausas(*)")
                .eq("data_referencia", dataRef);

            if (filtros.usuario_id && filtros.usuario_id !== FilterOptions.TODOS) {
                pontoQuery = pontoQuery.eq("usuario_id", filtros.usuario_id);
            }
            if (filtros.cliente_id && filtros.cliente_id !== FilterOptions.TODOS) {
                pontoQuery = pontoQuery.eq("cliente_id", filtros.cliente_id);
            }

            const { data: pontos, error: pontoError } = await pontoQuery;
            if (pontoError) throw pontoError;

            if (activeLinks.length === 0 && (!pontos || pontos.length === 0)) return [];

            const [limiteAmarelo] = await Promise.all([
                configuracaoService.getConfiguracao("tolerancia_amarelo_min").then(d => Number(d?.valor || 15))
            ]);

            const hoje = toLocalDateString();
            const isHoje = dataRef === hoje;
            const isFuturo = dataRef > hoje;

            let nowTotalMin = 0;
            if (isHoje) {
                const nowStr = getNowBR();
                const [h, m] = parseTime(nowStr);
                nowTotalMin = h * 60 + m;
            }

            const usedPointIds = new Set<string>();
            const mappedResults = activeLinks.map(link => {
                const ponto = pontos?.find(p =>
                    p.usuario_id === link.colaborador_id &&
                    (
                        (p.colaborador_cliente_id && String(p.colaborador_cliente_id) === String(link.id))
                    )
                );

                if (ponto) {
                    usedPointIds.add(ponto.id.toString());
                    const formattedPonto = formatPoint(ponto);
                    if (!formattedPonto.saida_hora) {
                        const hConfig = link.horarios?.find(h => h.dia_semana === scaleDay);
                        const hFimStr = hConfig?.hora_fim || '00:00';
                        const hIniStr = hConfig?.hora_inicio || '00:00';

                        const [hFim, mFim] = parseTime(hFimStr);
                        const [hIni, mIni] = parseTime(hIniStr);
                        let fimMin = hFim * 60 + mFim;
                        const iniMin = hIni * 60 + mIni;
                        if (fimMin < iniMin) fimMin += 1440;
                        const isOpenTooLong = (!isHoje && !isFuturo) || (isHoje && nowTotalMin > (fimMin + 240));
                        const isOvertime = isHoje && nowTotalMin > fimMin && !isOpenTooLong;
                        if (isOvertime) formattedPonto.status_saida = PONTO_STATUS.AMARELO;
                        if (isOpenTooLong) formattedPonto.status_saida = PONTO_STATUS.PENDENTE;
                    }
                    return { ...formattedPonto, usuario: link.usuario };
                }

                let statusEntradaMock = PONTO_STATUS.AUSENTE;
                let statusSaidaMock = PONTO_STATUS.AUSENTE;

                const hConfig = link.horarios?.find(h => h.dia_semana === scaleDay);
                const hIniMock = hConfig?.hora_inicio || '00:00';
                const hFimMock = hConfig?.hora_fim || '00:00';
                const tolPausaMock = hConfig?.tolerancia_pausa_min ?? 0;

                if (isFuturo) {
                    statusEntradaMock = PONTO_STATUS.CINZA;
                    statusSaidaMock = PONTO_STATUS.CINZA;
                } else if (isHoje) {
                    const [hInicio, mInicio] = parseTime(hIniMock);
                    const [hFim, mFim] = parseTime(hFimMock);
                    const inicioMin = hInicio * 60 + mInicio;
                    let fimMin = hFim * 60 + mFim;
                    if (fimMin < inicioMin) fimMin += 1440;

                    if (nowTotalMin < inicioMin) statusEntradaMock = PONTO_STATUS.CINZA;
                    else if (nowTotalMin === inicioMin) statusEntradaMock = PONTO_STATUS.VERDE;
                    else if (nowTotalMin > fimMin) statusEntradaMock = PONTO_STATUS.AUSENTE;
                    else if (nowTotalMin <= inicioMin + limiteAmarelo) statusEntradaMock = PONTO_STATUS.AMARELO;
                    else statusEntradaMock = PONTO_STATUS.VERMELHO;

                    statusSaidaMock = nowTotalMin > fimMin ? PONTO_STATUS.AUSENTE : PONTO_STATUS.CINZA;
                }

                const [hBase, mBase] = parseTime(hIniMock);
                const inicioMinBase = hBase * 60 + mBase;

                return formatPoint({
                    id: link.id, // Using link.id as a numeric placeholder
                    usuario_id: link.colaborador_id,
                    data_referencia: dataRef,
                    usuario: link.usuario,
                    entrada_hora: null,
                    saida_hora: null,
                    status_entrada: statusEntradaMock,
                    status_saida: statusSaidaMock,
                    cliente_id: link.cliente_id,
                    cliente: link.cliente,
                    colaborador_cliente: link,
                    empresa_id: link.empresa_id,
                    colaborador_cliente_id: link.id,
                    detalhes_calculo: {
                        entrada: {
                            turno_base: hIniMock,
                            tolerancia: limiteAmarelo,
                            diff_minutos: isHoje && nowTotalMin > inicioMinBase ? nowTotalMin - inicioMinBase : 0
                        },
                        saida: {
                            turno_base: hFimMock,
                            tolerancia: 0,
                            diff_minutos: 0
                        },
                        resumo: {
                            horas_trabalhadas: "--:--",
                            horas_pausa: "0h 0min",
                            pausa_total: 0,
                            pausa_configurada: tolPausaMock,
                            pausa_extra: 0,
                            km_trabalhado: 0,
                            km_pausa: 0
                        }
                    },
                    ausente: true
                } as unknown as RegistroPonto);
            });

            const leftoverPontos = (pontos?.filter(p => !usedPointIds.has(p.id.toString())) || [])
                .filter(p => {
                    // Se estiver filtrando por cliente, as sobras também devem ser desse cliente
                    if (filtros.cliente_id && filtros.cliente_id !== FilterOptions.TODOS) {
                        return String(p.cliente_id) === String(filtros.cliente_id);
                    }
                    return true;
                });

            leftoverPontos.forEach(p => {
                const user = users?.find(u => u.id === p.usuario_id);
                mappedResults.push({ ...formatPoint(p), usuario: user || p.usuario });
            });

            const finalMapped: RegistroPonto[] = mappedResults as unknown as RegistroPonto[];
            return finalMapped.sort((a, b) => {
                const nomeA = a.usuario?.nome_completo?.toLowerCase() || "";
                const nomeB = b.usuario?.nome_completo?.toLowerCase() || "";
                if (nomeA !== nomeB) return nomeA.localeCompare(nomeB);
                return new Date(b.data_referencia).getTime() - new Date(a.data_referencia).getTime();
            });
        }

        let query = supabaseAdmin
            .from("registros_ponto")
            .select("*, cliente:clientes(nome_fantasia), colaborador_cliente:colaborador_clientes(unidade:unidades_cliente(nome_unidade)), usuario:usuarios!registros_ponto_usuario_id_fkey!inner(*, links:colaborador_clientes(cliente:clientes(nome_fantasia), unidade:unidades_cliente(nome_unidade))), pausas:registros_pausas(*)")
            .order("data_referencia", { ascending: false });

        if (filtros?.data_referencia) query = query.eq("data_referencia", filtros.data_referencia);

        if (filtros?.usuario_id && filtros.usuario_id !== FilterOptions.TODOS) query = query.eq("usuario_id", filtros.usuario_id);

        if (filtros?.cliente_id && filtros.cliente_id !== FilterOptions.TODOS) query = query.eq("cliente_id", filtros.cliente_id);

        if (filtros?.searchTerm) {
            query = query.or(`usuario.nome_completo.ilike.%${filtros.searchTerm}%,usuario.cpf.ilike.%${filtros.searchTerm}%`);
        }

        const { data, error } = await query;
        if (error) throw error;

        const results = (data || []).map(formatPoint);
        return results.sort((a, b) => {
            const nomeA = a.usuario?.nome_completo?.toLowerCase() || "";
            const nomeB = b.usuario?.nome_completo?.toLowerCase() || "";
            if (nomeA !== nomeB) return nomeA.localeCompare(nomeB);
            return new Date(b.data_referencia).getTime() - new Date(a.data_referencia).getTime();
        });
    },

    /**
     * Determina se um ponto sem saída ainda é considerado "ativo" para o colaborador.
     * Regra: Se não tem saída e foi iniciado há menos de 24 horas, está ativo.
     * Se passou de 24 horas e não foi fechado, é ignorado pela UI (libera novo ponto).
     */
    isPontoAtivo(ponto: RegistroPonto, now: Date): boolean {
        return !!ponto && !ponto.saida_hora;
    },

    async getPontoHoje(usuarioId: string): Promise<RegistroPonto[] | RegistroPonto | null> {
        const { data, error } = await supabaseAdmin
            .from("registros_ponto")
            .select("*, cliente:clientes(*), pausas:registros_pausas(*)")
            .eq("usuario_id", usuarioId)
            .is("saida_hora", null);

        if (error) throw error;
        if (!data || data.length === 0) return null;

        const now = new Date(getNowBR());

        // Retorna apenas os registros que ainda são considerados ativos (menos de 24h abertos)
        const ativos = data
            .filter(r => this.isPontoAtivo(r as unknown as RegistroPonto, now))
            .map(formatPoint);

        if (ativos.length === 0) return null;

        // Se houver apenas um, retorna o objeto para manter compatibilidade, 
        // caso contrário retorna a lista para o App tratar múltiplos ativos
        return ativos.length === 1 ? ativos[0] : ativos;
    },

    async togglePonto(usuarioId: string, location?: PontoLocation, km?: number, clienteId?: number, empresaId?: number, colaboradorClienteId?: number): Promise<{ action: 'OPEN' | 'CLOSE', record: RegistroPonto }> {
        const nowStr = getNowBR();
        const now = new Date(nowStr);

        // 1. Buscar registros abertos do usuário
        let query = supabaseAdmin
            .from("registros_ponto")
            .select("*")
            .eq("usuario_id", usuarioId)
            .is("saida_hora", null);


        const { data: openRecords, error } = await query.order("id", { ascending: false });

        if (error) throw error;

        // Tenta encontrar um registro aberto que ainda está no período de atividade (inclusive noite anterior)
        const activeRecord = openRecords?.find(r => this.isPontoAtivo(r as any, now));

        // Se encontrou um registro aberto e ativo, decide fechar
        if (activeRecord) {
            const updated = await this.updatePonto(activeRecord.id, {
                saida_hora: nowStr,
                saida_loc: location,
                saida_km: km
            }, GRAVACAO_APP);
            return { action: 'CLOSE', record: updated };
        }

        const dataReferencia = toLocalDateString(now);
        await bloqueioInicioService.validarInicio(usuarioId, colaboradorClienteId ?? null, dataReferencia, location);

        const newRecord = await this.registrarPonto({
            usuario_id: usuarioId,
            data_referencia: dataReferencia,
            entrada_hora: nowStr,
            saida_hora: null,
            criado_por: usuarioId,
            entrada_loc: location,
            entrada_km: km,
            cliente_id: clienteId,
            empresa_id: empresaId,
            colaborador_cliente_id: colaboradorClienteId
        }, GRAVACAO_APP);
        return { action: 'OPEN', record: formatPoint(newRecord) };
    },

    async deletePonto(id: number): Promise<void> {
        const { error } = await supabaseAdmin.from("registros_ponto").delete().eq("id", id);
        if (error) throw error;
    },

    async iniciarPausa(data: PausaPayload): Promise<Pausa> {
        if (!data.ponto_id) throw new AppError(messages.ponto.erro.idPontoObrigatorio);
        const inicio_hora = data.inicio_hora ? toBRTime(data.inicio_hora) : getNowBR();

        const { data: openPausas } = await supabaseAdmin
            .from("registros_pausas")
            .select("id")
            .eq("ponto_id", data.ponto_id)
            .is("fim_hora", null)
            .limit(1);

        if (openPausas && openPausas.length > 0) throw new AppError(messages.ponto.erro.pausaAberta);

        const { data: pointData } = await supabaseAdmin.from("registros_ponto").select("entrada_km").eq("id", data.ponto_id).single();
        const { data: lastPausa } = await supabaseAdmin.from("registros_pausas").select("fim_km").eq("ponto_id", data.ponto_id).not("fim_hora", "is", null).order("id", { ascending: false }).limit(1).maybeSingle();

        const lastKm = lastPausa?.fim_km || pointData?.entrada_km || 0;
        const distanciaTrabalho = data.inicio_km ? Math.max(0, data.inicio_km - lastKm) : 0;
        const loc = processLocationData(data.inicio_loc);

        const { data: inserted, error } = await supabaseAdmin
            .from("registros_pausas")
            .insert([{
                ponto_id: data.ponto_id,
                inicio_hora,
                inicio_km: data.inicio_km,
                inicio_loc: loc,
                inicio_lat: loc.lat,
                inicio_lng: loc.lng,
                inicio_metadata: { accuracy: loc.accuracy, address: loc.address, device: data.inicio_loc?.device },
                distancia_trabalho: distanciaTrabalho
            }])
            .select()
            .single();

        if (error) throw error;
        const insertedRec = inserted;
        if (insertedRec) {
            insertedRec.inicio_hora = toBRTime(insertedRec.inicio_hora);
            if (insertedRec.fim_hora) insertedRec.fim_hora = toBRTime(insertedRec.fim_hora);
            if (insertedRec.ponto_id) await this.updatePonto(insertedRec.ponto_id, { force_recalculate: true });
        }
        return insertedRec;
    },

    async finalizarPausa(id: number, data: Partial<PausaPayload>): Promise<Pausa> {
        const fim_hora = data.fim_hora ? toBRTime(data.fim_hora) : getNowBR();
        const { data: currentPausa } = await supabaseAdmin.from("registros_pausas").select("inicio_km, ponto_id").eq("id", id).single();
        if (!currentPausa) throw new AppError(messages.ponto.erro.pausaNaoEncontrada, 404);

        const distanciaPausa = (data.fim_km && currentPausa.inicio_km) ? Math.max(0, data.fim_km - currentPausa.inicio_km) : 0;
        const loc = processLocationData(data.fim_loc);

        const { data: updated, error } = await supabaseAdmin
            .from("registros_pausas")
            .update({
                fim_hora,
                fim_km: data.fim_km,
                fim_loc: loc,
                fim_lat: loc.lat,
                fim_lng: loc.lng,
                fim_metadata: { accuracy: loc.accuracy, address: loc.address, device: data.fim_loc?.device },
                distancia_pausa: distanciaPausa
            })
            .eq("id", id)
            .select()
            .single();

        if (error) throw error;
        const result = updated;
        if (result) {
            result.inicio_hora = toBRTime(result.inicio_hora);
            if (result.fim_hora) result.fim_hora = toBRTime(result.fim_hora);
            if (result.ponto_id) await this.updatePonto(result.ponto_id, { force_recalculate: true });
        }
        return result;
    },

    async getUltimoKm(usuarioId: string): Promise<number> {
        const { data: lastPontos } = await supabaseAdmin.from("registros_ponto").select("id, entrada_km, saida_km").eq("usuario_id", usuarioId).order("id", { ascending: false }).limit(1);
        const lastPonto = lastPontos?.[0] || null;

        const { data: lastPausas } = await supabaseAdmin.from("registros_pausas").select("inicio_km, fim_km").eq("ponto_id", lastPonto?.id || 0).order("id", { ascending: false }).limit(1);
        const lastPausa = lastPausas?.[0] || null;

        const kmas = [lastPonto?.entrada_km || 0, lastPonto?.saida_km || 0, lastPausa?.inicio_km || 0, lastPausa?.fim_km || 0];

        if (Math.max(...kmas) === 0) {
            const { data: absoluteLasts } = await supabaseAdmin.from("registros_ponto").select("saida_km, entrada_km").eq("usuario_id", usuarioId).not("entrada_km", "is", null).order("id", { ascending: false }).limit(1);
            if (absoluteLasts?.[0]) return absoluteLasts[0].saida_km || absoluteLasts[0].entrada_km || 0;
        }

        return Math.max(...kmas);
    },

    async getRelatorioMensal(usuarioId: string, mes: number, ano: number): Promise<unknown[]> {
        const lastDay = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
        const { data, error } = await supabaseAdmin
            .from("v_relatorio_mensal_ponto")
            .select("*")
            .eq("usuario_id", usuarioId)
            .filter("data_referencia", "gte", `${ano}-${String(mes).padStart(2, '0')}-01`)
            .filter("data_referencia", "lte", `${ano}-${String(mes).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`)
            .order("data_referencia", { ascending: false });

        if (error) throw error;
        return data || [];
    },

    async getGeolocalizacaoMensal(usuarioId: string, mes: number, ano: number) {
        const lastDay = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
        const startDate = `${ano}-${String(mes).padStart(2, '0')}-01`;
        const endDate = `${ano}-${String(mes).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

        const { data, error } = await supabaseAdmin
            .from("registros_ponto")
            .select(`
                id,
                data_referencia,
                entrada_hora,
                entrada_lat,
                entrada_lng,
                entrada_metadata,
                detalhes_calculo,
                colaborador_cliente_id,
                colaborador_cliente:colaborador_clientes(
                    id,
                    cliente:clientes(nome_fantasia),
                    unidade:unidades_cliente(nome_unidade, latitude, longitude)
                )
            `)
            .eq("usuario_id", usuarioId)
            .gte("data_referencia", startDate)
            .lte("data_referencia", endDate)
            .not("entrada_lat", "is", null)
            .neq("entrada_lat", 0);

        if (error) throw error;

        const grupos: { [key: number]: any } = {};

        for (const registro of (data || [])) {
            const vinculo = registro.colaborador_cliente as any;
            if (!vinculo) continue;

            const ccId = vinculo.id;
            const clienteNome = vinculo.cliente?.nome_fantasia || "Sem Cliente";
            const unidade = vinculo.unidade as any;
            const unidadeNome = unidade?.nome_unidade || "Sem Unidade";
            const unidadeLat = unidade?.latitude || null;
            const unidadeLng = unidade?.longitude || null;

            if (!grupos[ccId]) {
                grupos[ccId] = {
                    colaborador_cliente_id: ccId,
                    nome_fantasia_cliente: clienteNome,
                    nome_unidade: unidadeNome,
                    unidade_latitude: unidadeLat,
                    unidade_longitude: unidadeLng,
                    pontos: []
                };
            }

            grupos[ccId].pontos.push({
                id: registro.id,
                data_referencia: registro.data_referencia,
                entrada_hora: registro.entrada_hora ? toBRTime(registro.entrada_hora) : null,
                lat: registro.entrada_lat,
                lng: registro.entrada_lng,
                metadata: registro.entrada_metadata,
                detalhes_calculo: registro.detalhes_calculo
            });
        }

        return Object.values(grupos);
    },

    async limparAusenciaManualEOcorrencia(usuarioId: string, dataReferencia: string, colaboradorClienteId?: number | null): Promise<void> {
        try {
            await ausenciaManualRepository.removerDoTurno(usuarioId, dataReferencia, colaboradorClienteId ?? null);

            let tipoOcorrenciaId = null;
            const { data: tipos } = await supabaseAdmin
                .from("tipos_ocorrencia")
                .select("id")
                .ilike("descricao", "Sem Atividade");

            if (tipos && tipos.length > 0) {
                tipoOcorrenciaId = tipos[0].id;
            }

            if (tipoOcorrenciaId) {
                let query = supabaseAdmin
                    .from("ocorrencias")
                    .delete()
                    .match({ colaborador_id: usuarioId, data_ocorrencia: dataReferencia, tipo_id: tipoOcorrenciaId });
                
                if (colaboradorClienteId) {
                    query = query.eq("colaborador_cliente_id", colaboradorClienteId);
                }

                await query;
            }
        } catch (error) {
            console.error("Erro ao limpar ausência e ocorrência de Sem Atividade:", error);
        }
    }
};
