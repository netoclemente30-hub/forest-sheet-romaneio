import { expect, it } from 'vitest';
import { linhasCarga } from './pdf-romaneio-serrado';
import type { CargaSerrada, PacoteSerrado } from './madeira-serrada';
it('totaliza peças por comprimento entre pacotes e bitolas', () => {
  const pacote = (numero:string, n:number):PacoteSerrado => ({id:numero,empresa_id:'empresa',numero,autex:'AUTEX-LIVRE',data:'2026-11-08',observacoes:'',created_at:'',carga_id:'carga',toras_origem:[],crv_percentual:null,pmfs:null,poa:null,publico_id:null,itens:[{id:numero,pacote_id:numero,empresa_id:'empresa',especie:'Cupiúba',tipo_peca:'Viga',grossura:5,largura:15,distribuicao_pecas:{'6.0':n},total_pecas:n,volume_m3:n*0.045}]});
  const carga:CargaSerrada={id:'carga',empresa_id:'empresa',numero_carga:'Carga 01',data:'2026-11-08',cliente_nome:'Cliente',cliente_documento:'',motorista_nome:'Motorista',motorista_cpf:'',placa_veiculo:'AAA1234',placa_reboque:'',total_pecas:15,total_volume_m3:0.675,created_at:'',publico_id:null,pacotes:[pacote('25',10),pacote('23',5)]};
  const r=linhasCarga(carga);
  expect(r.pecas).toBe(15);expect(r.volume).toBeCloseTo(0.675,4);expect(r.totais['6.0']).toBe(15);expect(r.totais['1.0']).toBe(0);
  expect(r.linhas.filter(l=>l.subtotal)).toHaveLength(2);
});
import { linhasOrigemCarga } from './pdf-romaneio-serrado';
it('anexo de toras de origem é opcional, por empresa, e não altera os totais da carga', () => {
  const item = {id:'i',pacote_id:'p',empresa_id:'empresa',especie:'Cupiúba',tipo_peca:'Viga',grossura:5,largura:15,distribuicao_pecas:{'6.0':10},total_pecas:10,volume_m3:0.45};
  const pacote = (numero:string, toras_origem:string[]):PacoteSerrado => ({id:numero,empresa_id:'empresa',numero,autex:'A',data:'2026-11-08',observacoes:'',created_at:'',carga_id:'carga',toras_origem,crv_percentual:null,pmfs:null,poa:null,publico_id:null,itens:[item]});
  const carga:CargaSerrada={id:'carga',empresa_id:'empresa',numero_carga:'Carga 01',data:'2026-11-08',cliente_nome:'Cliente',cliente_documento:'',motorista_nome:'Motorista',motorista_cpf:'',placa_veiculo:'AAA1234',placa_reboque:'',total_pecas:20,total_volume_m3:0.9,created_at:'',publico_id:null,pacotes:[pacote('2',['t1']),pacote('1',['t2','t1','outra'])]};
  const tora = (publico_id:string, plaqueta:number, empresa_id='empresa') => ({publico_id,empresa_id,plaqueta,arvore:plaqueta*10,secao:null,autex:'A',especie:'Cupiúba',serrada_em:null,volume:9});
  const antes = linhasCarga(carga);
  const linhas = linhasOrigemCarga(carga,[tora('t1',7),tora('t2',3),tora('outra',1,'empresa-2')]);
  expect(linhas.map(l=>[l[0],l[1]])).toEqual([['1','3'],['1','7'],['2','7']]);
  expect(linhasOrigemCarga(carga)).toEqual([]);
  expect(linhasCarga(carga)).toEqual(antes);
  expect(antes.volume).toBeCloseTo(0.9,4);
});
