export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      aparelhos: {
        Row: {
          atualizado_em: string
          empresa_id: string
          modelo: string | null
          nome: string
          user_agent: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          empresa_id?: string
          modelo?: string | null
          nome: string
          user_agent: string
        }
        Update: {
          atualizado_em?: string
          empresa_id?: string
          modelo?: string | null
          nome?: string
          user_agent?: string
        }
        Relationships: [
          {
            foreignKeyName: "aparelhos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      arrastos_arvores: {
        Row: {
          arvore: number
          autex: string
          capturado_em: string
          criado_em: string
          empresa_id: string
          explanada_id: string | null
          gps_precisao: number
          id: string
          latitude: number
          longitude: number
          operacao_id: string
          realizado_por: string
        }
        ComputedFields: never
        Insert: {
          arvore: number
          autex: string
          capturado_em: string
          criado_em?: string
          empresa_id: string
          explanada_id?: string | null
          gps_precisao: number
          id?: string
          latitude: number
          longitude: number
          operacao_id: string
          realizado_por: string
        }
        Update: {
          arvore?: number
          autex?: string
          capturado_em?: string
          criado_em?: string
          empresa_id?: string
          explanada_id?: string | null
          gps_precisao?: number
          id?: string
          latitude?: number
          longitude?: number
          operacao_id?: string
          realizado_por?: string
        }
        Relationships: [
          {
            foreignKeyName: "arrastos_arvores_arvore_fkey"
            columns: ["empresa_id", "arvore", "autex"]
            isOneToOne: false
            referencedRelation: "arvores"
            referencedColumns: ["empresa_id", "numero", "autex"]
          },
          {
            foreignKeyName: "arrastos_arvores_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arrastos_arvores_explanada_fkey"
            columns: ["empresa_id", "autex", "explanada_id"]
            isOneToOne: false
            referencedRelation: "explanadas"
            referencedColumns: ["empresa_id", "autex", "id"]
          },
        ]
      }
      arvores: {
        Row: {
          abatida_em: string | null
          altura: number | null
          autex: string
          cap: number | null
          categoria: string | null
          created_at: string
          dap: number | null
          empresa_id: string | null
          gps_precisao: number | null
          id: string
          latitude: number | null
          localizado_em: string | null
          longitude: number | null
          nao_abatida_em: string | null
          nao_abatida_motivo: string | null
          nome_cientifico: string | null
          nome_vulgar: string
          numero: number
          picada: string | null
          volume: number | null
        }
        ComputedFields: never
        Insert: {
          abatida_em?: string | null
          altura?: number | null
          autex?: string
          cap?: number | null
          categoria?: string | null
          created_at?: string
          dap?: number | null
          empresa_id?: string | null
          gps_precisao?: number | null
          id?: string
          latitude?: number | null
          localizado_em?: string | null
          longitude?: number | null
          nao_abatida_em?: string | null
          nao_abatida_motivo?: string | null
          nome_cientifico?: string | null
          nome_vulgar?: string
          numero: number
          picada?: string | null
          volume?: number | null
        }
        Update: {
          abatida_em?: string | null
          altura?: number | null
          autex?: string
          cap?: number | null
          categoria?: string | null
          created_at?: string
          dap?: number | null
          empresa_id?: string | null
          gps_precisao?: number | null
          id?: string
          latitude?: number | null
          localizado_em?: string | null
          longitude?: number | null
          nao_abatida_em?: string | null
          nao_abatida_motivo?: string | null
          nome_cientifico?: string | null
          nome_vulgar?: string
          numero?: number
          picada?: string | null
          volume?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "arvores_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      autex: {
        Row: {
          created_at: string
          descricao: string | null
          empresa_id: string
          encerrado: boolean
          limites_especies: Json | null
          numero: string
          rota_padrao: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao?: string | null
          empresa_id?: string
          encerrado?: boolean
          limites_especies?: Json | null
          numero: string
          rota_padrao?: string
        }
        Update: {
          created_at?: string
          descricao?: string | null
          empresa_id?: string
          encerrado?: boolean
          limites_especies?: Json | null
          numero?: string
          rota_padrao?: string
        }
        Relationships: [
          {
            foreignKeyName: "autex_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      empresa_contador: {
        Row: {
          atualizado_em: string
          email: string
          empresa_id: string
          envio_automatico: boolean
          escritorio: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          email?: string
          empresa_id: string
          envio_automatico?: boolean
          escritorio?: string
        }
        Update: {
          atualizado_em?: string
          email?: string
          empresa_id?: string
          envio_automatico?: boolean
          escritorio?: string
        }
        Relationships: [
          {
            foreignKeyName: "empresa_contador_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: true
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      empresa_emitente: {
        Row: {
          atualizado_em: string
          cadastro: NonNullable<Json>
          empresa_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          cadastro?: NonNullable<Json>
          empresa_id: string
        }
        Update: {
          atualizado_em?: string
          cadastro?: NonNullable<Json>
          empresa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "empresa_emitente_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: true
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      empresa_usuarios: {
        Row: {
          created_at: string
          empresa_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          empresa_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "empresa_usuarios_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      empresas: {
        Row: {
          cnpj: string | null
          created_at: string
          id: string
          ie: string | null
          nome: string
          status: string
        }
        ComputedFields: never
        Insert: {
          cnpj?: string | null
          created_at?: string
          id?: string
          ie?: string | null
          nome: string
          status?: string
        }
        Update: {
          cnpj?: string | null
          created_at?: string
          id?: string
          ie?: string | null
          nome?: string
          status?: string
        }
        Relationships: []
      }
      explanadas: {
        Row: {
          autex: string
          criado_em: string
          criado_por: string | null
          empresa_id: string
          id: string
          latitude: number | null
          longitude: number | null
          nome: string
        }
        ComputedFields: never
        Insert: {
          autex: string
          criado_em?: string
          criado_por?: string | null
          empresa_id: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          nome: string
        }
        Update: {
          autex?: string
          criado_em?: string
          criado_por?: string | null
          empresa_id?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "explanadas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      financeiro_encargos: {
        Row: {
          competencia: string
          criado_em: string
          criado_por: string
          descricao: string
          empresa_id: string
          id: string
          pago_em: string | null
          tipo: string
          valor_centavos: number
          vencimento: string
        }
        ComputedFields: never
        Insert: {
          competencia: string
          criado_em?: string
          criado_por: string
          descricao: string
          empresa_id: string
          id?: string
          pago_em?: string | null
          tipo: string
          valor_centavos: number
          vencimento: string
        }
        Update: {
          competencia?: string
          criado_em?: string
          criado_por?: string
          descricao?: string
          empresa_id?: string
          id?: string
          pago_em?: string | null
          tipo?: string
          valor_centavos?: number
          vencimento?: string
        }
        Relationships: [
          {
            foreignKeyName: "financeiro_encargos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      financeiro_lancamentos: {
        Row: {
          autex: string | null
          categoria: string | null
          criado_by: string | null
          criado_em: string
          data: string
          descricao: string | null
          detalhes: NonNullable<Json>
          empresa_id: string
          id: string
          status: string
          subaba: string
          titulo: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          autex?: string | null
          categoria?: string | null
          criado_by?: string | null
          criado_em?: string
          data?: string
          descricao?: string | null
          detalhes?: NonNullable<Json>
          empresa_id?: string
          id?: string
          status?: string
          subaba: string
          titulo: string
          valor?: number
        }
        Update: {
          autex?: string | null
          categoria?: string | null
          criado_by?: string | null
          criado_em?: string
          data?: string
          descricao?: string | null
          detalhes?: NonNullable<Json>
          empresa_id?: string
          id?: string
          status?: string
          subaba?: string
          titulo?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "financeiro_lancamentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      financeiro_operacoes: {
        Row: {
          acao: string
          criado_em: string
          dados: NonNullable<Json>
          empresa_id: string
          operacao_id: string
          resultado: string
        }
        ComputedFields: never
        Insert: {
          acao: string
          criado_em?: string
          dados: NonNullable<Json>
          empresa_id: string
          operacao_id: string
          resultado: string
        }
        Update: {
          acao?: string
          criado_em?: string
          dados?: NonNullable<Json>
          empresa_id?: string
          operacao_id?: string
          resultado?: string
        }
        Relationships: [
          {
            foreignKeyName: "financeiro_operacoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      financeiro_recebimentos: {
        Row: {
          criado_em: string
          criado_por: string
          data: string
          empresa_id: string
          historico: string
          id: string
          receita_id: string
          valor_centavos: number
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          criado_por: string
          data: string
          empresa_id: string
          historico: string
          id?: string
          receita_id: string
          valor_centavos: number
        }
        Update: {
          criado_em?: string
          criado_por?: string
          data?: string
          empresa_id?: string
          historico?: string
          id?: string
          receita_id?: string
          valor_centavos?: number
        }
        Relationships: [
          {
            foreignKeyName: "financeiro_recebimentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financeiro_recebimentos_empresa_id_receita_id_fkey"
            columns: ["empresa_id", "receita_id"]
            isOneToOne: false
            referencedRelation: "financeiro_receitas"
            referencedColumns: ["empresa_id", "id"]
          },
        ]
      }
      financeiro_receitas: {
        Row: {
          carga: string
          cliente_documento: string
          cliente_nome: string
          criado_em: string
          criado_por: string
          data: string
          empresa_id: string
          id: string
          valor_centavos: number
        }
        ComputedFields: never
        Insert: {
          carga: string
          cliente_documento?: string
          cliente_nome: string
          criado_em?: string
          criado_por: string
          data: string
          empresa_id: string
          id?: string
          valor_centavos: number
        }
        Update: {
          carga?: string
          cliente_documento?: string
          cliente_nome?: string
          criado_em?: string
          criado_por?: string
          data?: string
          empresa_id?: string
          id?: string
          valor_centavos?: number
        }
        Relationships: [
          {
            foreignKeyName: "financeiro_receitas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_config: {
        Row: {
          atualizado_em: string
          cnpj: string | null
          empresa_id: string
          spedy_company_id: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          cnpj?: string | null
          empresa_id: string
          spedy_company_id?: string | null
        }
        Update: {
          atualizado_em?: string
          cnpj?: string | null
          empresa_id?: string
          spedy_company_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_config_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: true
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_documentos: {
        Row: {
          ambiente: string
          atualizado_em: string
          chave_acesso: string | null
          criado_em: string
          empresa_id: string
          enviado_por: string | null
          id: string
          mensagem: string | null
          numero: string | null
          origem: string | null
          payload_hash: string | null
          protocolo: string | null
          rascunho_id: string
          serie: string | null
          spedy_id: string | null
          status: string
          tentativa_em: string | null
        }
        ComputedFields: never
        Insert: {
          ambiente?: string
          atualizado_em?: string
          chave_acesso?: string | null
          criado_em?: string
          empresa_id: string
          enviado_por?: string | null
          id?: string
          mensagem?: string | null
          numero?: string | null
          origem?: string | null
          payload_hash?: string | null
          protocolo?: string | null
          rascunho_id: string
          serie?: string | null
          spedy_id?: string | null
          status?: string
          tentativa_em?: string | null
        }
        Update: {
          ambiente?: string
          atualizado_em?: string
          chave_acesso?: string | null
          criado_em?: string
          empresa_id?: string
          enviado_por?: string | null
          id?: string
          mensagem?: string | null
          numero?: string | null
          origem?: string | null
          payload_hash?: string | null
          protocolo?: string | null
          rascunho_id?: string
          serie?: string | null
          spedy_id?: string | null
          status?: string
          tentativa_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_documentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_eventos: {
        Row: {
          acao: string
          criado_em: string
          documento_id: string | null
          empresa_id: string
          id: string
          inutilizacao_id: string | null
          resultado: string | null
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          criado_em?: string
          documento_id?: string | null
          empresa_id: string
          id?: string
          inutilizacao_id?: string | null
          resultado?: string | null
          usuario_id?: string | null
        }
        Update: {
          acao?: string
          criado_em?: string
          documento_id?: string | null
          empresa_id?: string
          id?: string
          inutilizacao_id?: string | null
          resultado?: string | null
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_eventos_documento_id_fkey"
            columns: ["documento_id"]
            isOneToOne: false
            referencedRelation: "fiscal_documentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_eventos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_eventos_inutilizacao_id_fkey"
            columns: ["inutilizacao_id"]
            isOneToOne: false
            referencedRelation: "fiscal_inutilizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_inutilizacoes: {
        Row: {
          ambiente: string
          atualizado_em: string
          criado_em: string
          empresa_id: string
          enviado_por: string | null
          fim: number
          id: string
          inicio: number
          justificativa: string
          mensagem: string | null
          protocolo: string | null
          serie: number
          spedy_id: string | null
          status: string
          tentativa_em: string | null
        }
        ComputedFields: never
        Insert: {
          ambiente?: string
          atualizado_em?: string
          criado_em?: string
          empresa_id: string
          enviado_por?: string | null
          fim: number
          id?: string
          inicio: number
          justificativa: string
          mensagem?: string | null
          protocolo?: string | null
          serie: number
          spedy_id?: string | null
          status?: string
          tentativa_em?: string | null
        }
        Update: {
          ambiente?: string
          atualizado_em?: string
          criado_em?: string
          empresa_id?: string
          enviado_por?: string | null
          fim?: number
          id?: string
          inicio?: number
          justificativa?: string
          mensagem?: string | null
          protocolo?: string | null
          serie?: number
          spedy_id?: string | null
          status?: string
          tentativa_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_inutilizacoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      folha_pagamentos: {
        Row: {
          colaborador_id: string
          competencia: string
          criado_em: string
          criado_por: string
          data_pagamento: string
          empresa_id: string
          fechamento_id: string
          forma: string
          observacao: string
          operacao_id: string
          tipo: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          colaborador_id: string
          competencia: string
          criado_em?: string
          criado_por: string
          data_pagamento: string
          empresa_id: string
          fechamento_id: string
          forma: string
          observacao?: string
          operacao_id: string
          tipo: string
          valor: number
        }
        Update: {
          colaborador_id?: string
          competencia?: string
          criado_em?: string
          criado_por?: string
          data_pagamento?: string
          empresa_id?: string
          fechamento_id?: string
          forma?: string
          observacao?: string
          operacao_id?: string
          tipo?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "folha_pagamentos_fechamento_id_fkey"
            columns: ["fechamento_id"]
            isOneToOne: false
            referencedRelation: "financeiro_lancamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      funcoes_funcionarios: {
        Row: {
          atualizado_em: string
          empresa_id: string
          funcao: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          empresa_id: string
          funcao: string
          user_id: string
        }
        Update: {
          atualizado_em?: string
          empresa_id?: string
          funcao?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "funcoes_funcionarios_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      itens_pacote_serrado: {
        Row: {
          distribuicao_pecas: NonNullable<Json>
          empresa_id: string
          especie: string
          grossura: number
          id: string
          largura: number
          pacote_id: string
          tipo_peca: string
          total_pecas: number
          volume_m3: number
        }
        ComputedFields: never
        Insert: {
          distribuicao_pecas?: NonNullable<Json>
          empresa_id?: string
          especie: string
          grossura: number
          id?: string
          largura: number
          pacote_id: string
          tipo_peca: string
          total_pecas?: number
          volume_m3?: number
        }
        Update: {
          distribuicao_pecas?: NonNullable<Json>
          empresa_id?: string
          especie?: string
          grossura?: number
          id?: string
          largura?: number
          pacote_id?: string
          tipo_peca?: string
          total_pecas?: number
          volume_m3?: number
        }
        Relationships: [
          {
            foreignKeyName: "itens_pacote_serrado_pacote_id_empresa_id_fkey"
            columns: ["pacote_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "pacotes_serrados"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      mapas_exploracao: {
        Row: {
          arquivo_path: string
          atualizado_em: string
          autex: string
          created_at: string
          empresa_id: string
          enviado_por: string | null
          id: string
          nome_arquivo: string
          tamanho_bytes: number
        }
        ComputedFields: never
        Insert: {
          arquivo_path: string
          atualizado_em?: string
          autex: string
          created_at?: string
          empresa_id?: string
          enviado_por?: string | null
          id?: string
          nome_arquivo: string
          tamanho_bytes: number
        }
        Update: {
          arquivo_path?: string
          atualizado_em?: string
          autex?: string
          created_at?: string
          empresa_id?: string
          enviado_por?: string | null
          id?: string
          nome_arquivo?: string
          tamanho_bytes?: number
        }
        Relationships: [
          {
            foreignKeyName: "mapas_exploracao_empresa_autex_fkey"
            columns: ["empresa_id", "autex"]
            isOneToOne: true
            referencedRelation: "autex"
            referencedColumns: ["empresa_id", "numero"]
          },
          {
            foreignKeyName: "mapas_exploracao_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      motoristas: {
        Row: {
          cpf: string | null
          created_at: string
          empresa_id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          cpf?: string | null
          created_at?: string
          empresa_id?: string
          nome: string
        }
        Update: {
          cpf?: string | null
          created_at?: string
          empresa_id?: string
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "motoristas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      pacotes_serrados: {
        Row: {
          autex: string
          created_at: string
          crv_percentual: number | null
          data: string
          empresa_id: string
          id: string
          numero: string
          observacoes: string
          pmfs: string | null
          poa: string | null
          publico_id: string | null
          toras_origem: string[]
        }
        ComputedFields: never
        Insert: {
          autex?: string
          created_at?: string
          crv_percentual?: number | null
          data?: string
          empresa_id?: string
          id?: string
          numero: string
          observacoes?: string
          pmfs?: string | null
          poa?: string | null
          publico_id?: string | null
          toras_origem?: string[]
        }
        Update: {
          autex?: string
          created_at?: string
          crv_percentual?: number | null
          data?: string
          empresa_id?: string
          id?: string
          numero?: string
          observacoes?: string
          pmfs?: string | null
          poa?: string | null
          publico_id?: string | null
          toras_origem?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "pacotes_serrados_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      patios: {
        Row: {
          created_at: string
          empresa_id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          empresa_id?: string
          nome: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "patios_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      presencas_diarias: {
        Row: {
          colaborador_id: string | null
          criado_em: string
          data: string
          empresa_id: string
          funcionario: string
          id: string
          justificativa: string | null
          registrado_por: string
          status: string
          turno: string
        }
        ComputedFields: never
        Insert: {
          colaborador_id?: string | null
          criado_em?: string
          data: string
          empresa_id?: string
          funcionario: string
          id: string
          justificativa?: string | null
          registrado_por?: string
          status: string
          turno: string
        }
        Update: {
          colaborador_id?: string | null
          criado_em?: string
          data?: string
          empresa_id?: string
          funcionario?: string
          id?: string
          justificativa?: string | null
          registrado_por?: string
          status?: string
          turno?: string
        }
        Relationships: []
      }
      provisoes_pagamentos: {
        Row: {
          abono_pecuniario: boolean
          chave_idempotencia: string
          colaborador_id: string
          criado_em: string
          desconto_inss: number
          dias_ferias: number
          eh_historico: boolean
          empresa_id: string
          id: string
          motivo_desligamento: string | null
          observacoes: string
          pago_em: string
          referencia_ano_ou_periodo: string
          registrado_por: string
          tipo: string
          valor_bruto: number
          valor_liquido: number
        }
        ComputedFields: never
        Insert: {
          abono_pecuniario?: boolean
          chave_idempotencia: string
          colaborador_id: string
          criado_em?: string
          desconto_inss?: number
          dias_ferias?: number
          eh_historico?: boolean
          empresa_id?: string
          id?: string
          motivo_desligamento?: string | null
          observacoes?: string
          pago_em: string
          referencia_ano_ou_periodo: string
          registrado_por?: string
          tipo: string
          valor_bruto: number
          valor_liquido: number
        }
        Update: {
          abono_pecuniario?: boolean
          chave_idempotencia?: string
          colaborador_id?: string
          criado_em?: string
          desconto_inss?: number
          dias_ferias?: number
          eh_historico?: boolean
          empresa_id?: string
          id?: string
          motivo_desligamento?: string | null
          observacoes?: string
          pago_em?: string
          referencia_ano_ou_periodo?: string
          registrado_por?: string
          tipo?: string
          valor_bruto?: number
          valor_liquido?: number
        }
        Relationships: [
          {
            foreignKeyName: "provisoes_pagamentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      rastros_gps: {
        Row: {
          autex: string
          capturado_em: string
          created_at: string
          empresa_id: string
          id: string
          lat: number
          lng: number
          precisao: number | null
          sessao_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          autex: string
          capturado_em?: string
          created_at?: string
          empresa_id?: string
          id?: string
          lat: number
          lng: number
          precisao?: number | null
          sessao_id?: string | null
          user_id?: string | null
        }
        Update: {
          autex?: string
          capturado_em?: string
          created_at?: string
          empresa_id?: string
          id?: string
          lat?: number
          lng?: number
          precisao?: number | null
          sessao_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rastros_gps_empresa_autex_fkey"
            columns: ["empresa_id", "autex"]
            isOneToOne: false
            referencedRelation: "autex"
            referencedColumns: ["empresa_id", "numero"]
          },
          {
            foreignKeyName: "rastros_gps_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      registros: {
        Row: {
          acao: string
          aparelho_modelo: string | null
          aparelho_nome: string | null
          aparelho_ua: string | null
          criado_em: string
          detalhe: string | null
          empresa_id: string | null
          id: string
          lat: number | null
          lng: number | null
          mudancas: Json | null
          numero: number
          operacao_id: string | null
          reversao_de: string | null
          revertido_em: string | null
          revertido_por: string | null
          user_email: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          aparelho_modelo?: string | null
          aparelho_nome?: string | null
          aparelho_ua?: string | null
          criado_em?: string
          detalhe?: string | null
          empresa_id?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          mudancas?: Json | null
          numero?: number
          operacao_id?: string | null
          reversao_de?: string | null
          revertido_em?: string | null
          revertido_por?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          acao?: string
          aparelho_modelo?: string | null
          aparelho_nome?: string | null
          aparelho_ua?: string | null
          criado_em?: string
          detalhe?: string | null
          empresa_id?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          mudancas?: Json | null
          numero?: number
          operacao_id?: string | null
          reversao_de?: string | null
          revertido_em?: string | null
          revertido_por?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "registros_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      romaneio_carga_pacotes: {
        Row: {
          empresa_id: string
          pacote_id: string
          romaneio_id: string
        }
        ComputedFields: never
        Insert: {
          empresa_id?: string
          pacote_id: string
          romaneio_id: string
        }
        Update: {
          empresa_id?: string
          pacote_id?: string
          romaneio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "romaneio_carga_pacotes_pacote_id_empresa_id_fkey"
            columns: ["pacote_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "pacotes_serrados"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "romaneio_carga_pacotes_romaneio_id_empresa_id_fkey"
            columns: ["romaneio_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "romaneios_madeira_serrada"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      romaneios: {
        Row: {
          cliente: Json | null
          cpf: string | null
          created_at: string
          created_by: string | null
          data: string
          descricao_rota: string
          empresa_id: string | null
          id: string
          julieta: string | null
          motorista: string | null
          operacao_id: string | null
          patio: string | null
          placa: string | null
          qtd_toras: number
          recebido_em: string | null
          total_volume: number
        }
        ComputedFields: never
        Insert: {
          cliente?: Json | null
          cpf?: string | null
          created_at?: string
          created_by?: string | null
          data?: string
          descricao_rota?: string
          empresa_id?: string | null
          id?: string
          julieta?: string | null
          motorista?: string | null
          operacao_id?: string | null
          patio?: string | null
          placa?: string | null
          qtd_toras?: number
          recebido_em?: string | null
          total_volume?: number
        }
        Update: {
          cliente?: Json | null
          cpf?: string | null
          created_at?: string
          created_by?: string | null
          data?: string
          descricao_rota?: string
          empresa_id?: string | null
          id?: string
          julieta?: string | null
          motorista?: string | null
          operacao_id?: string | null
          patio?: string | null
          placa?: string | null
          qtd_toras?: number
          recebido_em?: string | null
          total_volume?: number
        }
        Relationships: [
          {
            foreignKeyName: "romaneios_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      romaneios_madeira_serrada: {
        Row: {
          cliente_documento: string
          cliente_nome: string
          created_at: string
          data: string
          empresa_id: string
          id: string
          motorista_cpf: string
          motorista_nome: string
          numero_carga: string
          placa_reboque: string
          placa_veiculo: string
          publico_id: string | null
          total_pecas: number
          total_volume_m3: number
        }
        ComputedFields: never
        Insert: {
          cliente_documento?: string
          cliente_nome: string
          created_at?: string
          data?: string
          empresa_id?: string
          id?: string
          motorista_cpf?: string
          motorista_nome: string
          numero_carga: string
          placa_reboque?: string
          placa_veiculo: string
          publico_id?: string | null
          total_pecas?: number
          total_volume_m3?: number
        }
        Update: {
          cliente_documento?: string
          cliente_nome?: string
          created_at?: string
          data?: string
          empresa_id?: string
          id?: string
          motorista_cpf?: string
          motorista_nome?: string
          numero_carga?: string
          placa_reboque?: string
          placa_veiculo?: string
          publico_id?: string | null
          total_pecas?: number
          total_volume_m3?: number
        }
        Relationships: [
          {
            foreignKeyName: "romaneios_madeira_serrada_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      romaneios_serrados_importados: {
        Row: {
          atualizado_em: string
          cab: NonNullable<Json>
          created_at: string
          empresa_id: string
          id: string
          itens: NonNullable<Json>
          revisao: number
          total_pecas: number
          total_volume_m3: number
          ultima_operacao: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          cab: NonNullable<Json>
          created_at?: string
          empresa_id: string
          id: string
          itens: NonNullable<Json>
          revisao?: number
          total_pecas: number
          total_volume_m3: number
          ultima_operacao: string
        }
        Update: {
          atualizado_em?: string
          cab?: NonNullable<Json>
          created_at?: string
          empresa_id?: string
          id?: string
          itens?: NonNullable<Json>
          revisao?: number
          total_pecas?: number
          total_volume_m3?: number
          ultima_operacao?: string
        }
        Relationships: [
          {
            foreignKeyName: "romaneios_serrados_importados_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      saldos: {
        Row: {
          atualizado_em: string
          empresa_id: string
          linhas: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          empresa_id?: string
          linhas?: NonNullable<Json>
        }
        Update: {
          atualizado_em?: string
          empresa_id?: string
          linhas?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "saldos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: true
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      toras: {
        Row: {
          arrastada_em: string | null
          arrastada_por: string | null
          arrasto_explanada_id: string | null
          arrasto_lat: number | null
          arrasto_lng: number | null
          arrasto_operacao_id: string | null
          arvore: number
          autex: string | null
          carregada: boolean
          comprimento: number | null
          created_at: string
          d_pe1: number | null
          d_pe2: number | null
          d_topo1: number | null
          d_topo2: number | null
          empresa_id: string
          especie: string | null
          etiqueta_impressa_em: string | null
          nome_cientifico: string | null
          origem: string | null
          plaqueta: number
          publico_id: string
          romaneio_id: string | null
          secao: string | null
          serrada_em: string | null
          volume: number
        }
        ComputedFields: never
        Insert: {
          arrastada_em?: string | null
          arrastada_por?: string | null
          arrasto_explanada_id?: string | null
          arrasto_lat?: number | null
          arrasto_lng?: number | null
          arrasto_operacao_id?: string | null
          arvore: number
          autex?: string | null
          carregada?: boolean
          comprimento?: number | null
          created_at?: string
          d_pe1?: number | null
          d_pe2?: number | null
          d_topo1?: number | null
          d_topo2?: number | null
          empresa_id?: string
          especie?: string | null
          etiqueta_impressa_em?: string | null
          nome_cientifico?: string | null
          origem?: string | null
          plaqueta: number
          publico_id?: string
          romaneio_id?: string | null
          secao?: string | null
          serrada_em?: string | null
          volume?: number
        }
        Update: {
          arrastada_em?: string | null
          arrastada_por?: string | null
          arrasto_explanada_id?: string | null
          arrasto_lat?: number | null
          arrasto_lng?: number | null
          arrasto_operacao_id?: string | null
          arvore?: number
          autex?: string | null
          carregada?: boolean
          comprimento?: number | null
          created_at?: string
          d_pe1?: number | null
          d_pe2?: number | null
          d_topo1?: number | null
          d_topo2?: number | null
          empresa_id?: string
          especie?: string | null
          etiqueta_impressa_em?: string | null
          nome_cientifico?: string | null
          origem?: string | null
          plaqueta?: number
          publico_id?: string
          romaneio_id?: string | null
          secao?: string | null
          serrada_em?: string | null
          volume?: number
        }
        Relationships: [
          {
            foreignKeyName: "toras_arrasto_explanada_empresa_autex_fkey"
            columns: ["empresa_id", "autex", "arrasto_explanada_id"]
            isOneToOne: false
            referencedRelation: "explanadas"
            referencedColumns: ["empresa_id", "autex", "id"]
          },
          {
            foreignKeyName: "toras_autex_fkey"
            columns: ["empresa_id", "autex"]
            isOneToOne: false
            referencedRelation: "autex"
            referencedColumns: ["empresa_id", "numero"]
          },
          {
            foreignKeyName: "toras_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "toras_romaneio_empresa_fkey"
            columns: ["empresa_id", "romaneio_id"]
            isOneToOne: false
            referencedRelation: "romaneios"
            referencedColumns: ["empresa_id", "id"]
          },
          {
            foreignKeyName: "toras_romaneio_id_fkey"
            columns: ["romaneio_id"]
            isOneToOne: false
            referencedRelation: "romaneios"
            referencedColumns: ["id"]
          },
        ]
      }
      toras_aguardando: {
        Row: {
          comprimento: number
          created_at: string
          d_pe1: number
          d_pe2: number
          d_topo1: number
          d_topo2: number
          empresa_id: string
          especie: string
          etiqueta_impressa: boolean
          etiqueta_impressa_em: string | null
          id: string
          nome_cientifico: string | null
          numero: number
          volume: number
        }
        ComputedFields: never
        Insert: {
          comprimento: number
          created_at?: string
          d_pe1: number
          d_pe2: number
          d_topo1: number
          d_topo2: number
          empresa_id?: string
          especie: string
          etiqueta_impressa?: boolean
          etiqueta_impressa_em?: string | null
          id?: string
          nome_cientifico?: string | null
          numero: number
          volume: number
        }
        Update: {
          comprimento?: number
          created_at?: string
          d_pe1?: number
          d_pe2?: number
          d_topo1?: number
          d_topo2?: number
          empresa_id?: string
          especie?: string
          etiqueta_impressa?: boolean
          etiqueta_impressa_em?: string | null
          id?: string
          nome_cientifico?: string | null
          numero?: number
          volume?: number
        }
        Relationships: []
      }
      toras_virtuais: {
        Row: {
          arvore_numero: number
          autex: string
          company_id: string
          created_at: string
          dados: NonNullable<Json>
          id: string
          secao: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          arvore_numero: number
          autex: string
          company_id: string
          created_at?: string
          dados: NonNullable<Json>
          id: string
          secao: string
          tipo?: string
        }
        Update: {
          arvore_numero?: number
          autex?: string
          company_id?: string
          created_at?: string
          dados?: NonNullable<Json>
          id?: string
          secao?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "toras_virtuais_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      toras_virtuais_operacoes: {
        Row: {
          company_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "toras_virtuais_operacoes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      veiculos: {
        Row: {
          created_at: string
          empresa_id: string
          placa: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          empresa_id?: string
          placa: string
          tipo: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          placa?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "veiculos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_minha_empresa: { Args: Record<PropertyKey, never>; Returns: string }
      cubagem_smalian_tora: {
        Args: {
          _c: number
          _df1: number
          _df2: number
          _df3: number
          _df4: number
        }
        Returns: number
      }
      editar_romaneio_toras: {
        Args: {
          _cab: Json
          _empresa: string
          _id: string
          _log: Json
          _operacao: string
          _plaquetas: number[]
        }
        Returns: string
      }
      excluir_carga_serrada: {
        Args: { _empresa: string; _id: string; _log: Json }
        Returns: undefined
      }
      excluir_manejo: { Args: { _autex: string }; Returns: undefined }
      excluir_pacote_serrado: {
        Args: { _empresa: string; _id: string; _log: Json }
        Returns: undefined
      }
      excluir_romaneio_serrado_importado: {
        Args: { _empresa: string; _id: string; _log: Json }
        Returns: undefined
      }
      excluir_romaneio_toras: {
        Args: { _empresa: string; _id: string; _log: Json }
        Returns: undefined
      }
      financeiro_registrar: {
        Args: {
          _acao: string
          _dados: Json
          _empresa: string
          _log: Json
          _operacao: string
        }
        Returns: string
      }
      financeiro_totais: {
        Args: { _empresa: string; _fim: string; _inicio: string }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      importar_ficha_manejo: {
        Args: { _arvores: Json; _empresa: string; _toras: Json }
        Returns: Json
      }
      minha_empresa: { Args: Record<PropertyKey, never>; Returns: string }
      minha_empresa_situacao: {
        Args: Record<PropertyKey, never>
        Returns: {
          limite: number
          status: string
          toras: number
        }[]
      }
      minha_funcao: { Args: Record<PropertyKey, never>; Returns: string }
      origem_tora_legada: { Args: { d: Json }; Returns: string }
      pode_fiscal: { Args: { _empresa: string }; Returns: boolean }
      pode_funcao: {
        Args: { _acao: string; _empresa: string }
        Returns: boolean
      }
      pode_operar_cadastro_arvore: {
        Args: { _empresa: string }
        Returns: boolean
      }
      pode_registrar_presenca: { Args: { _empresa: string }; Returns: boolean }
      publicar_rastreabilidade_serrada: {
        Args: { _empresa: string; _id: string; _tipo: string }
        Returns: string
      }
      rastreabilidade_serrada_publica: { Args: { _id: string }; Returns: Json }
      registrar_arrasto_arvore: {
        Args: {
          _arvore: number
          _autex: string
          _capturado_em: string
          _empresa: string
          _explanada: string
          _lat: number
          _lng: number
          _operacao: string
          _precisao: number
        }
        Returns: string
      }
      registrar_arrasto_toras: {
        Args: {
          _arvore: number
          _autex: string
          _capturado_em: string
          _empresa: string
          _explanada: string
          _lat: number
          _lng: number
          _operacao: string
          _plaquetas: number[]
          _precisao: number
        }
        Returns: number
      }
      registrar_evento: {
        Args: { _empresa: string; _log: Json }
        Returns: string
      }
      registrar_operacao: {
        Args: {
          _alvos: Json
          _dados: Json
          _empresa: string
          _log: Json
          _operacao: string
          _tipo: string
        }
        Returns: string
      }
      registrar_pagamento_folha: {
        Args: {
          _colaborador: string
          _competencia: string
          _data_pagamento: string
          _empresa: string
          _fechamento: string
          _forma: string
          _observacao: string
          _operacao: string
          _tipo: string
          _valor: number
        }
        Returns: string
      }
      registrar_provisao_pagamento: {
        Args: { _dados: Json; _log: Json }
        Returns: {
          abono_pecuniario: boolean
          chave_idempotencia: string
          colaborador_id: string
          criado_em: string
          desconto_inss: number
          dias_ferias: number
          eh_historico: boolean
          empresa_id: string
          id: string
          motivo_desligamento: string | null
          observacoes: string
          pago_em: string
          referencia_ano_ou_periodo: string
          registrado_por: string
          tipo: string
          valor_bruto: number
          valor_liquido: number
        }
        SetofOptions: {
          from: "*"
          to: "provisoes_pagamentos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reverter_registro: {
        Args: { _log: Json; _registro: string }
        Returns: string
      }
      salvar_carga_serrada: {
        Args: {
          _cab: Json
          _empresa: string
          _id: string
          _log: Json
          _pacotes: string[]
        }
        Returns: string
      }
      salvar_pacote_serrado: {
        Args: {
          _cab: Json
          _empresa: string
          _id: string
          _itens: Json
          _log: Json
        }
        Returns: string
      }
      salvar_romaneio_serrado_importado: {
        Args: {
          _cab: Json
          _empresa: string
          _id: string
          _itens: Json
          _log: Json
          _operacao: string
          _revisao: number
        }
        Returns: number
      }
      salvar_romaneio_toras: {
        Args: {
          _cab: Json
          _empresa: string
          _log: Json
          _operacao: string
          _plaquetas: number[]
        }
        Returns: string
      }
      sincronizar_toras_virtuais: {
        Args: {
          _company: string
          _log: Json
          _operacao: string
          _remover: Json
          _toras: Json
        }
        Returns: undefined
      }
      tora_publica: {
        Args: { _id: string }
        Returns: {
          abatida_em: string
          arrastada_em: string
          arvore: number
          autex: string
          carregada: boolean
          comprimento: number
          created_at: string
          d_pe1: number
          d_pe2: number
          d_topo1: number
          d_topo2: number
          destino: string
          empresa_nome: string
          especie: string
          fazenda: string
          latitude: number
          longitude: number
          nome_cientifico: string
          origem: string
          placa: string
          plaqueta: number
          romaneio_data: string
          secao: string
          serrada_em: string
          volume: number
        }[]
      }
      transferir_tora_explanada: {
        Args: {
          _autex: string
          _destino: string
          _empresa: string
          _log: Json
          _operacao: string
          _origem: string
          _plaqueta: number
        }
        Returns: string
      }
    }
    Enums: {
      app_role: "admin" | "user" | "superadmin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user", "superadmin"],
    },
  },
} as const
