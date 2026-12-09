import type { ToraVirtual } from './toras-virtuais';
import { validarVirtuais } from './toras-virtuais-sync';

export async function lerCopiaVirtuais(bytes: ArrayBuffer, nome: string, empresa: string, autex: string): Promise<ToraVirtual[]> {
  if (/\.json$/i.test(nome)) {
    const copia = JSON.parse(new TextDecoder().decode(bytes));
    if (copia.formato !== 'gestor-florestal-toras-virtuais' || copia.versao !== 1 || copia.empresaId !== empresa || copia.autex !== autex) throw new Error('Cópia incompatível com a empresa/AUTEX selecionada.');
    return validarVirtuais(copia.toras, empresa, autex);
  }
  if (!/\.xlsx$/i.test(nome)) throw new Error('Escolha uma cópia JSON ou toras_sugeridas_*.xlsx.');
  const XLSX = await import('xlsx');
  const wb = XLSX.read(bytes, { type: 'array' });
  const ws = wb.Sheets['Toras sugeridas'];
  if (!ws) throw new Error('A planilha não contém a aba Toras sugeridas.');
  const linhas = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  const inicio = linhas.findIndex(l => l[0] === 'TIPO' && l[1] === 'AUTEX' && l[2] === 'Árvore');
  if (inicio < 0) throw new Error('Cabeçalho de toras sugeridas não encontrado.');
  const numero = (v: unknown) => typeof v === 'number' ? v : Number(String(v).replace('%', '').replace(',', '.'));
  const toras = linhas.slice(inicio + 1).filter(l => l.some(v => v !== '')).map(l => {
    if (!String(l[0]).startsWith('VIRTUAL')) throw new Error('A planilha contém dados que não são virtuais.');
    return { id: crypto.randomUUID(), criadaEm: new Date().toISOString(), empresaId: empresa,
      autex: String(l[1]), arvore: numero(l[2]), secao: String(l[3]).trim().toUpperCase(), especie: String(l[4]), nomeCientifico: null,
      percentualProjetado: numero(l[5]), volumeProjetado: numero(l[6]), dTopo1: numero(l[7]), dTopo2: numero(l[8]),
      dPe1: numero(l[9]), dPe2: numero(l[10]), comprimento: numero(l[11]) };
  });
  if (!toras.length) throw new Error('A planilha não contém seções virtuais.');
  return validarVirtuais(toras, empresa, autex);
}
