/* Escritor de ZIP mínimo (sem dependências), partilhado pelos builds.
   `entradas`: [{ nome, dados (Buffer), guardar (bool) }]
   `guardar: true` grava sem compressão (método 0); caso contrário deflate. */
import { crc32, deflateRawSync } from 'node:zlib';

export function criarZip(entradas) {
  const locais = [];
  const central = [];
  let deslocamento = 0;

  // 1 de janeiro de 2026, 12:00 (data fixa: builds reproduzíveis)
  const hora = (12 << 11) | (0 << 5) | 0;
  const data = ((2026 - 1980) << 9) | (1 << 5) | 1;

  for (const entrada of entradas) {
    const nome = Buffer.from(entrada.nome, 'utf8');
    const guardar = Boolean(entrada.guardar);
    const dados = guardar ? entrada.dados : deflateRawSync(entrada.dados, { level: 9 });
    const metodo = guardar ? 0 : 8;
    const crc = crc32(entrada.dados) >>> 0;

    const cabecalho = Buffer.alloc(30);
    cabecalho.writeUInt32LE(0x04034b50, 0);
    cabecalho.writeUInt16LE(20, 4);
    cabecalho.writeUInt16LE(0x0800, 6);
    cabecalho.writeUInt16LE(metodo, 8);
    cabecalho.writeUInt16LE(hora, 10);
    cabecalho.writeUInt16LE(data, 12);
    cabecalho.writeUInt32LE(crc, 14);
    cabecalho.writeUInt32LE(dados.length, 18);
    cabecalho.writeUInt32LE(entrada.dados.length, 22);
    cabecalho.writeUInt16LE(nome.length, 26);
    cabecalho.writeUInt16LE(0, 28);
    locais.push(cabecalho, nome, dados);

    const registo = Buffer.alloc(46);
    registo.writeUInt32LE(0x02014b50, 0);
    registo.writeUInt16LE(20, 4);
    registo.writeUInt16LE(20, 6);
    registo.writeUInt16LE(0x0800, 8);
    registo.writeUInt16LE(metodo, 10);
    registo.writeUInt16LE(hora, 12);
    registo.writeUInt16LE(data, 14);
    registo.writeUInt32LE(crc, 16);
    registo.writeUInt32LE(dados.length, 20);
    registo.writeUInt32LE(entrada.dados.length, 24);
    registo.writeUInt16LE(nome.length, 28);
    registo.writeUInt32LE(0, 30);
    registo.writeUInt32LE(0, 38);
    registo.writeUInt32LE(deslocamento, 42);
    central.push(registo, nome);

    deslocamento += cabecalho.length + nome.length + dados.length;
  }

  const diretorio = Buffer.concat(central);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(entradas.length, 8);
  fim.writeUInt16LE(entradas.length, 10);
  fim.writeUInt32LE(diretorio.length, 12);
  fim.writeUInt32LE(deslocamento, 16);

  return Buffer.concat([...locais, diretorio, fim]);
}
