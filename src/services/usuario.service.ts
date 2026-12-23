import { CADASTRO_STATUS } from "../constants/cadastro.enum.js";
import { logger } from "../config/logger.js";
import { supabaseAdmin } from "../config/supabase.js";
import { obterMensagemErro } from "../utils/erro.helper.js";
import { messages } from "../constants/messages.js";
import { cleanString, onlyNumbers, toLocalDateString } from "../utils/utils.js";
import { AppError } from "../errors/AppError.js";
import { atribuicaoPerfilService } from "./atribuicao-perfil.service.js";
import { colaboradorClienteService } from "./colaborador-cliente.service.js";
import { invalidateDashboardLoteCache } from "./financeiro.service.js";
import { PIX_TYPES } from "../constants/financeiro.enum.js";
import { Usuario } from "../types/database.js";
import { ExecutorAcao } from "../types/request.type.js";
import { podeGerenciarPerfil } from "../utils/executor.helper.js";
import { createUsuarioSchema, updateUsuarioSchema } from "../schemas/usuario.schema.js";
import { z } from "zod";

type CreateUsuarioDTO = z.infer<typeof createUsuarioSchema>;
type UpdateUsuarioDTO = z.infer<typeof updateUsuarioSchema>;

export const usuarioService = {
    async createUsuario(data: CreateUsuarioDTO, executor: ExecutorAcao): Promise<Usuario> {
        const emailNormalizado = data.email?.toLowerCase().trim();
        if (!emailNormalizado) throw new AppError(messages.usuario.erro.emailObrigatorio);
        if (!data.nome_completo) throw new AppError(messages.usuario.erro.nomeObrigatorio);
        if (!data.perfil_id) throw new AppError(messages.usuario.erro.perfilObrigatorio);

        await atribuicaoPerfilService.validarNovoUsuario(data.perfil_id, executor);

        const cpfDigits = onlyNumbers(data.cpf);
        const tempPassword = cpfDigits.substring(0, 6);

        const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
            email: emailNormalizado,
            password: tempPassword,
            email_confirm: true,
            user_metadata: {
                nome_completo: data.nome_completo
            }
        });

        if (authError) {
            if (authError.message?.includes("already been registered") || authError.status === 422) {
                throw new AppError(messages.usuario.erro.emailJaExiste, 400);
            }
            logger.error({ error: obterMensagemErro(authError) }, "[createUsuario] Erro no Auth");
            throw authError;
        }

        if (!authUser?.user) {
            throw new AppError(messages.usuario.erro.criarAuth, 500);
        }

        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { links, turnos, silent, created_at, updated_at, ...rest } = data;

        const usuarioData: Partial<Usuario> = {
            ...rest,
            id: authUser.user.id,
            email: emailNormalizado,
            nome_completo: cleanString(data.nome_completo || ""),
            perfil_id: Number(data.perfil_id),
            cpf: onlyNumbers(data.cpf || ""),
            cnpj: data.cnpj ? onlyNumbers(data.cnpj) : null,
            telefone: data.telefone ? onlyNumbers(data.telefone) : null,
            telefone_recado: onlyNumbers(data.telefone_recado) || null,
            status: (data.status as CADASTRO_STATUS) || CADASTRO_STATUS.ATIVO,
            tipo_chave_pix: data.tipo_chave_pix || PIX_TYPES.CPF,
            chave_pix: data.chave_pix || null,
            senha_padrao: data.status === CADASTRO_STATUS.PENDENTE ? false : true
        } as Partial<Usuario>;


        const { error } = await supabaseAdmin
            .from("usuarios")
            .insert([usuarioData]);

        if (error) {
            logger.error({ error: obterMensagemErro(error) }, "[createUsuario] Erro no Banco");
            await supabaseAdmin.auth.admin.deleteUser(authUser.user.id);

            if (error.code === '23505') {
                if (error.message?.includes('cpf')) {
                    throw new AppError(messages.usuario.erro.cpfJaExiste, 409);
                }
                if (error.message?.includes('email')) {
                    throw new AppError(messages.usuario.erro.emailJaExiste, 409);
                }
            }
            throw error;
        }

        return this.getUsuario(authUser.user.id);
    },

    async updateUsuario(id: string, data: UpdateUsuarioDTO, executor: ExecutorAcao): Promise<Usuario> {
        if (!id) throw new AppError(messages.usuario.erro.idObrigatorio);

        if (data.status === CADASTRO_STATUS.INATIVO) {
            if (executor.id === id) {
                throw new AppError(messages.usuario.erro.autoDesativacao);
            }
        }

        const { data: usuarioAtual, error: fetchError } = await supabaseAdmin
            .from("usuarios")
            .select("email, cpf, senha_padrao, perfil_id")
            .eq("id", id)
            .single();

        if (fetchError) {
            logger.error({ error: obterMensagemErro(fetchError) }, "[updateUsuario] Erro ao buscar usuário atual");
            throw fetchError;
        }

        if (data.perfil_id !== undefined) {
            await atribuicaoPerfilService.validarTroca(usuarioAtual.perfil_id, data.perfil_id, executor);
        }

        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { links, turnos, cliente_id, empresa_id, ativo, silent, created_at, updated_at, ...rest } = data;

        const usuarioData: Partial<Usuario> = { ...rest } as Partial<Usuario>;

        if (data.nome_completo !== undefined) usuarioData.nome_completo = cleanString(data.nome_completo || "");
        
        if (data.email !== undefined) {
            const novoEmail = data.email.toLowerCase().trim();
            usuarioData.email = novoEmail;

            if (novoEmail !== usuarioAtual.email?.toLowerCase().trim()) {
                const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(id, {
                    email: novoEmail
                });

                if (authError) {
                    logger.error({ error: obterMensagemErro(authError) }, "[updateUsuario] Falha ao atualizar email no Auth");
                    throw authError;
                }
            }
        }

        if (data.cpf !== undefined) {
            const novoCpf = onlyNumbers(data.cpf || "");
            usuarioData.cpf = novoCpf;

            if (usuarioAtual.senha_padrao) {
                const cpfAtual = onlyNumbers(usuarioAtual.cpf || "");
                if (novoCpf !== cpfAtual) {
                    const novaSenha = novoCpf.substring(0, 6);
                    const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(id, {
                        password: novaSenha
                    });

                    if (authError) {
                        logger.error({ error: obterMensagemErro(authError) }, "[updateUsuario] Falha ao atualizar senha no Auth");
                        throw authError;
                    }
                }
            }
        }
        if (data.telefone !== undefined) usuarioData.telefone = data.telefone ? onlyNumbers(data.telefone) : null;
        if (data.telefone_recado !== undefined) {
            usuarioData.telefone_recado = onlyNumbers(data.telefone_recado) || null;
        }
        if (data.cnpj !== undefined) {
            usuarioData.cnpj = data.cnpj ? onlyNumbers(data.cnpj) : null;
        }
        if (data.tipo_chave_pix !== undefined) {
            usuarioData.tipo_chave_pix = data.tipo_chave_pix || PIX_TYPES.CPF;
        }
        if (data.status !== undefined) {
            usuarioData.status = data.status as CADASTRO_STATUS;
        }
        if (data.chave_pix !== undefined) {
            usuarioData.chave_pix = data.chave_pix || null;
        }

        const { error } = await supabaseAdmin
            .from("usuarios")
            .update(usuarioData)
            .eq("id", id);

        if (error) {
            logger.error({ error: obterMensagemErro(error) }, "[updateUsuario] Erro no Banco");
            if (error.code === '23505') {
                if (error.message?.includes('cpf')) {
                    throw new AppError(messages.usuario.erro.cpfJaExiste, 409);
                }
                if (error.message?.includes('email')) {
                    throw new AppError(messages.usuario.erro.emailJaExiste, 409);
                }
            }
            throw error;
        }

        if (data.status === CADASTRO_STATUS.INATIVO) {
            const dataEncerramento = toLocalDateString(new Date());
            await supabaseAdmin
                .from("colaborador_clientes")
                .update({ data_fim: dataEncerramento })
                .eq("colaborador_id", id)
                .is("data_fim", null);
        }

        invalidateDashboardLoteCache();

        return this.getUsuario(id);
    },

    async getUsuario(id: string): Promise<Usuario> {
        const { data, error } = await supabaseAdmin
            .from("usuarios")
            .select("*, perfil:perfis(*, perfil_permissoes(*, permissao:permissoes(*)))")
            .eq("id", id)
            .single();
        if (error) throw error;

        const links = await colaboradorClienteService.listLinks(id);

        return { ...data, links } as Usuario;
    },

    async listUsuarios(filtros?: {
        searchTerm?: string;
        perfil_id?: number;
        cliente_id?: number;
        empresa_id?: number;
        status?: string;
        page?: number;
        pageSize?: number;
        all?: boolean;
    }): Promise<Usuario[] | { data: Usuario[]; total: number; page: number; pageSize: number }> {
        const hasClienteFilter = Boolean(filtros?.cliente_id && filtros.cliente_id.toString() !== 'todos');
        const hasEmpresaFilter = Boolean(filtros?.empresa_id && filtros.empresa_id.toString() !== 'todos');
        const isFilteredByLink = hasClienteFilter || hasEmpresaFilter;

        const selectQuery = isFilteredByLink
            ? "*, perfil:perfis(*, perfil_permissoes(*, permissao:permissoes(*))), links:colaborador_clientes!inner(*, cliente:clientes(nome_fantasia), empresa:empresas(nome_fantasia), horarios:colaborador_cliente_horarios(*))"
            : "*, perfil:perfis(*, perfil_permissoes(*, permissao:permissoes(*))), links:colaborador_clientes(*, cliente:clientes(nome_fantasia), empresa:empresas(nome_fantasia), horarios:colaborador_cliente_horarios(*))";

        let query = supabaseAdmin
            .from("usuarios")
            .select(selectQuery, { count: "exact" })
            .order("nome_completo", { ascending: true });

        if (filtros?.searchTerm) {
            const term = filtros.searchTerm.trim();
            if (term) {
                query = query.or(
                    `nome_completo.ilike.%${term}%,email.ilike.%${term}%,cpf.ilike.%${term}%`
                );
            }
        }

        if (filtros?.perfil_id) query = query.eq("perfil_id", filtros.perfil_id);

        if (filtros?.status && filtros.status !== "todos") {
            if (filtros.status === 'ativo') {
                query = query.eq("status", CADASTRO_STATUS.ATIVO);
            } else if (filtros.status === 'inativo') {
                query = query.eq("status", CADASTRO_STATUS.INATIVO);
            } else if (filtros.status === 'pendente') {
                query = query.eq("status", CADASTRO_STATUS.PENDENTE);
            } else {
                query = query.eq("status", filtros.status.toUpperCase());
            }
        }

        if (hasClienteFilter) {
            query = query.eq("links.cliente_id", filtros!.cliente_id);
            query = query.is("links.data_fim", null);
        }

        if (hasEmpresaFilter) {
            query = query.eq("links.empresa_id", filtros!.empresa_id);
            query = query.is("links.data_fim", null);
        }

        const isPaginated = Boolean(filtros?.page && !filtros?.all);
        const page = Math.max(1, filtros?.page || 1);
        const pageSize = Math.max(1, filtros?.pageSize || 10);

        if (isPaginated) {
            const from = (page - 1) * pageSize;
            const to = from + pageSize - 1;
            query = query.range(from, to);
        }

        const { data: users, count, error } = await query;
        if (error) throw error;

        const resultData = (users || []) as Usuario[];

        if (isPaginated) {
            return {
                data: resultData,
                total: count || 0,
                page,
                pageSize
            };
        }

        return resultData;
    },

    async deleteUsuario(id: string, executorId?: string): Promise<void> {
        if (!id) throw new AppError(messages.usuario.erro.idObrigatorio);

        if (executorId === id) {
            throw new AppError(messages.usuario.erro.autoExclusao);
        }

        const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(id);
        if (authError) {
            logger.warn({ error: obterMensagemErro(authError) }, "User not found in Auth during delete, attempting DB delete");
        }

        await supabaseAdmin.from("colaborador_clientes").delete().eq("colaborador_id", id);

        const { error } = await supabaseAdmin
            .from("usuarios")
            .delete()
            .eq("id", id);

        if (error) throw error;
    },

    async updateStatus(id: string, novoStatus: string, executorId?: string): Promise<string> {
        if (novoStatus === CADASTRO_STATUS.INATIVO && executorId === id) {
            throw new AppError(messages.usuario.erro.autoDesativacao);
        }

        const { error } = await supabaseAdmin
            .from("usuarios")
            .update({ status: novoStatus })
            .eq("id", id);

        if (error) throw new AppError(`${messages.usuario.erro.atualizarStatus} ${novoStatus}.`, 500);

        if (novoStatus === CADASTRO_STATUS.INATIVO) {
            const now = new Date();
            const dataOcorrencia = toLocalDateString(now);

            try {
                await supabaseAdmin
                    .from("colaborador_clientes")
                    .update({ data_fim: dataOcorrencia })
                    .eq("colaborador_id", id)
                    .is("data_fim", null);
            } catch (err) {
                logger.error({ error: obterMensagemErro(err) }, "[updateStatus] Erro ao encerrar vinculos ativos");
            }

            try {
                let { data: tipoOcorrencia } = await supabaseAdmin
                    .from("tipos_ocorrencia")
                    .select("id, impacto_financeiro")
                    .ilike("descricao", "%desligamento%")
                    .limit(1);

                if (!tipoOcorrencia || tipoOcorrencia.length === 0) {
                    const { data: tipoOutros } = await supabaseAdmin
                        .from("tipos_ocorrencia")
                        .select("id, impacto_financeiro")
                        .ilike("descricao", "%outros%")
                        .limit(1);
                    tipoOcorrencia = tipoOutros;
                }

                if (tipoOcorrencia && tipoOcorrencia.length > 0) {
                    const tipo = tipoOcorrencia[0];

                    const formatter = new Intl.DateTimeFormat('pt-BR', {
                        timeZone: 'America/Sao_Paulo',
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric'
                    });
                    const dataFormatada = formatter.format(now);
                    const observacao = `Desativado na data ${dataFormatada}`;

                    await supabaseAdmin
                        .from("ocorrencias")
                        .insert([{
                            colaborador_id: id,
                            tipo_id: tipo.id,
                            data_ocorrencia: dataOcorrencia,
                            observacao: observacao,
                            impacto_financeiro: tipo.impacto_financeiro || false,
                            tipo_lancamento: "SAIDA",
                            criado_por: executorId || null
                        }]);
                }
            } catch (err) {
                logger.error({ error: obterMensagemErro(err) }, "[updateStatus] Erro ao gerar ocorrencia de desligamento");
            }
        }

        invalidateDashboardLoteCache();

        return novoStatus;
    },

    async resetPassword(id: string, executor: ExecutorAcao): Promise<void> {
        if (!id) throw new AppError(messages.usuario.erro.idObrigatorio);

        const { data: usuarioAtual, error: fetchError } = await supabaseAdmin
            .from("usuarios")
            .select("cpf, perfil:perfis(nome)")
            .eq("id", id)
            .single();

        if (fetchError || !usuarioAtual?.cpf) {
            logger.error({ error: obterMensagemErro(fetchError) }, "[resetPassword] Erro ao buscar usuário atual ou CPF não encontrado");
            throw new AppError("Usuário ou CPF não encontrado para redefinição de senha.", 404);
        }

        const perfilAlvo = (usuarioAtual.perfil as unknown as { nome: string } | null)?.nome;
        if (executor.id !== id && !podeGerenciarPerfil(executor, perfilAlvo)) {
            throw new AppError(messages.usuario.erro.resetarSenhaAdministrativo, 403, { usuarioAlvoId: id });
        }

        const cpfDigits = onlyNumbers(usuarioAtual.cpf);
        if (cpfDigits.length < 6) {
             throw new AppError("CPF inválido curto demais para gerar a senha.");
        }

        const novaSenha = cpfDigits.substring(0, 6);

        const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(id, {
            password: novaSenha
        });

        if (authError) {
            logger.error({ error: obterMensagemErro(authError) }, "[resetPassword] Falha ao atualizar senha no Auth");
            throw new AppError("Erro ao redefinir a senha no provedor de autenticação.", 500);
        }

        const { error: dbError } = await supabaseAdmin
            .from("usuarios")
            .update({ senha_padrao: true })
            .eq("id", id);

        if (dbError) {
             logger.error({ error: obterMensagemErro(dbError) }, "[resetPassword] Falha ao atualizar flag");
             throw new AppError("Senha alterada, mas falhou ao atualizar a flag no banco.", 500);
        }
    },
};