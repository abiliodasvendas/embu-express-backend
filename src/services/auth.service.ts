import { CADASTRO_STATUS } from "../constants/cadastro.enum.js";
import { criarClienteAutenticacao, supabaseAdmin } from "../config/supabase.js";
import { cleanString, onlyNumbers } from "../utils/utils.js";
import { AppError } from "../errors/AppError.js";

export interface AuthUser {
    id: string;
    email?: string;
    perfil_id?: number;
    perfil_nome?: string;
    senha_padrao?: boolean;
    permissoes?: string[];
}

export interface AuthSession {
    access_token: string;
    refresh_token: string;
    user: AuthUser;
}

import { messages } from "../constants/messages.js";
import { ROLES } from "../constants/permissions.enum.js";
import { PIX_TYPES } from "../constants/financeiro.enum.js";
import { loginSchema, registerSchema } from "../schemas/auth.schema.js";
import { z } from "zod";
import { Usuario } from "../types/database.js";

type RegisterDTO = z.infer<typeof registerSchema>;

export const authService = {
    async login(cpf: string, password: string): Promise<AuthSession> {
        // 1. Find user by CPF to get email
        const cpfDigits = onlyNumbers(cpf);
        if (!cpfDigits) throw new AppError(messages.auth.erro.cpfSenhaObrigatorios, 400);

        const { data: user, error: userError } = await supabaseAdmin
            .from("usuarios")
            .select(`
                id, email, status, perfil_id, senha_padrao,
                perfil:perfis(
                    nome,
                    perfil_permissoes(
                        permissao:permissoes(nome_interno)
                    )
                )
            `)
            .eq("cpf", cpfDigits)
            .single();

        if (userError || !user) {
            throw new AppError(messages.auth.erro.usuarioNaoEncontrado, 404);
        }

        if (user.status !== CADASTRO_STATUS.ATIVO) {
            if (user.status === CADASTRO_STATUS.PENDENTE) {
                throw new AppError(messages.auth.erro.cadastroPendente, 403);
            }
            if (user.status === CADASTRO_STATUS.INATIVO) {
                throw new AppError(messages.auth.erro.contaInativa, 403);
            }
            throw new AppError(messages.auth.erro.acessoNegado, 403);
        }

        // 2. Sign in with Supabase Auth
        const { data: authData, error: authError } = await criarClienteAutenticacao().auth.signInWithPassword({
            email: user.email,
            password: password
        });

        if (authError || !authData.session) {
            throw new AppError(messages.auth.erro.credenciaisInvalidas, 401, { usuarioId: user.id });
        }

        // Formatar as permissões para um array de strings simples: ["usuarios:ver", "perfis:criar"]
        // Formatar as permissões para um array de strings simples: ["usuarios:ver", "perfis:criar"]
        const rawPerfil = user.perfil as any;
        const perfilData = Array.isArray(rawPerfil) ? rawPerfil[0] : rawPerfil;

        const permissoesArray = (perfilData?.perfil_permissoes || []).map(
            (pp: any) => pp.permissao?.[0]?.nome_interno || pp.permissao?.nome_interno
        ).filter(Boolean);

        return {
            access_token: authData.session.access_token,
            refresh_token: authData.session.refresh_token,
            user: {
                ...authData.user,
                perfil_id: user.perfil_id,
                perfil_nome: perfilData?.nome,
                senha_padrao: user.senha_padrao,
                permissoes: permissoesArray
            }
        };
    },

    async refreshToken(refreshToken: string): Promise<AuthSession> {
        const { data, error } = await criarClienteAutenticacao().auth.refreshSession({ refresh_token: refreshToken });

        if (error || !data.session) {
            throw new AppError(messages.auth.erro.sessaoExpirada, 401);
        }

        return {
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
            user: data.user as AuthUser
        };
    },

    async logout(token: string): Promise<void> {
        await supabaseAdmin.auth.admin.signOut(token);
    },

    async updatePassword(token: string, newPassword: string, oldPassword?: string): Promise<AuthSession> {
        const { data: { user }, error: userError } = await supabaseAdmin.auth.getUser(token);

        if (userError || !user) {
            throw new AppError(messages.auth.erro.tokenInvalido, 401);
        }

        // Verify old password first if provided
        if (oldPassword && user.email) {
            const { error: signInError } = await criarClienteAutenticacao().auth.signInWithPassword({
                email: user.email,
                password: oldPassword
            });
            if (signInError) throw new AppError(messages.auth.erro.senhaIncorreta, 401);
        }

        const { error } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
            password: newPassword
        });

        if (error) {
            throw new AppError(`${messages.auth.erro.atualizarSenha}: ${error.message}`, 400);
        }

        // 3. Reset first access flag
        await supabaseAdmin
            .from("usuarios")
            .update({ senha_padrao: false })
            .eq("id", user.id);

        // 4. Generate new session
        const { data: sessionData, error: signInError } = await criarClienteAutenticacao().auth.signInWithPassword({
            email: user.email!,
            password: newPassword
        });

        if (signInError || !sessionData.session) {
            throw new AppError(messages.auth.erro.sessaoFalha, 500);
        }

        return {
            access_token: sessionData.session.access_token,
            refresh_token: sessionData.session.refresh_token,
            user: sessionData.user as AuthUser
        };
    },

    async selfRegister(data: RegisterDTO): Promise<Usuario> {
        const emailNormalizado = data.email?.toLowerCase().trim();
        const { password, ...profileData } = data;
        const cpfDigits = onlyNumbers(profileData.cpf);
        const isCnpj = cpfDigits.length > 11;
        const nomeLimpo = cleanString(profileData.nome_completo, true);

        // 1. Create Auth User
        const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
            email: emailNormalizado,
            password: password,
            email_confirm: true,
            user_metadata: {
                nome_completo: nomeLimpo,
                cpf: cpfDigits,
                role: ROLES.MOTOBOY
            }
        });

        if (authError) {
            if (authError.message?.includes("already been registered") || authError.status === 422) {
                throw new AppError(messages.usuario.erro.emailJaExiste, 400);
            }
            throw authError;
        }

        if (!authUser?.user) throw new AppError(messages.usuario.erro.criarAuth, 500);

        try {
            // 2. Create Profile
            // Buscar o ID dinâmico do perfil motoboy
            const { data: perfilMotoboy } = await supabaseAdmin
                .from("perfis")
                .select("id")
                .eq("nome", ROLES.MOTOBOY)
                .single();

            if (!perfilMotoboy) {
                throw new AppError(messages.auth.erro.perfilNaoEncontrado, 500);
            }

            const perfilMotoboyId = perfilMotoboy.id;

            const usuarioData = {
                id: authUser.user.id,
                email: emailNormalizado,
                nome_completo: nomeLimpo,
                cpf: isCnpj ? null : cpfDigits,
                cnpj: isCnpj ? cpfDigits : (onlyNumbers(profileData.cnpj) || null),
                rg: profileData.rg || null,
                telefone: onlyNumbers(profileData.telefone || ""),
                telefone_recado: onlyNumbers(profileData.telefone_recado) || null,
                data_nascimento: profileData.data_nascimento || null,
                nome_mae: profileData.nome_mae || null,
                endereco_completo: profileData.endereco_completo || null,
                moto_modelo: profileData.moto_modelo?.trim() === "" ? null : profileData.moto_modelo,
                moto_cor: profileData.moto_cor?.trim() === "" ? null : profileData.moto_cor,
                moto_ano: profileData.moto_ano?.trim() === "" ? null : profileData.moto_ano,
                moto_placa: profileData.moto_placa?.trim() === "" ? null : profileData.moto_placa?.toUpperCase(),
                cnh_registro: profileData.cnh_registro?.trim() === "" ? null : profileData.cnh_registro,
                cnh_vencimento: profileData.cnh_vencimento || null,
                cnh_categoria: profileData.cnh_categoria?.trim() === "" ? null : profileData.cnh_categoria?.toUpperCase(),
                chave_pix: profileData.chave_pix?.trim() === "" ? null : profileData.chave_pix,
                tipo_chave_pix: profileData.tipo_chave_pix || PIX_TYPES.CPF,
                status: CADASTRO_STATUS.PENDENTE,
                perfil_id: perfilMotoboyId
            };

            const { data: inserted, error: dbError } = await supabaseAdmin
                .from("usuarios")
                .insert([usuarioData])
                .select()
                .single();

            if (dbError) throw dbError;

            return inserted;
        } catch (error: any) {
            // Rollback Auth User if DB insert fails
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
    },
};
