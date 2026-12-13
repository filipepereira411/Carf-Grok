/* Reempacota o APK gerado pelo aapt2 no Windows.
   Problemas que isto resolve:
   1. o aapt2 grava os assets com "\" no nome, e o AssetManager do Android
      só encontra "assets/site/admin/index.html";
   2. as entradas que o Android exige sem compressão (resources.arsc para
      targetSdk 30+, classes.dex) ficam guardadas com o método "store".
   O .NET (ZipArchive do PowerShell) ignora CompressionLevel.NoCompression,
   por isso o zip é escrito à mão aqui, com o crc32 do node:zlib.

   Uso: node reempacotar.mjs <base.apk> <saida.apk> <classes.dex> */
import { readFileSync, writeFileSync } from 'node:fs';
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

const [, , caminhoBase, caminhoSaida, caminhoDex] = process.argv;
if (!caminhoBase || !caminhoSaida || !caminhoDex) {
  console.error('Uso: node reempacotar.mjs <base.apk> <saida.apk> <classes.dex>');
  process.exit(1);
}

const SEM_COMPRESSAO = new Set(['resources.arsc', 'classes.dex']);

/* ---------- leitura do APK do aapt2 ---------- */

const base = readFileSync(caminhoBase);

function encontrarEocd(buf) {
  for (let i = buf.length - 22; i >= 0; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) return i;
  }
  throw new Error('APK sem end-of-central-directory.');
}

const eocd = encontrarEocd(base);
const total = base.readUInt16LE(eocd + 10);
let ponteiro = base.readUInt32LE(eocd + 16);

const entradas = [];
for (let i = 0; i < total; i += 1) {
  if (base.readUInt32LE(ponteiro) !== 0x02014b50) throw new Error('Central directory corrompida.');
  const metodo = base.readUInt16LE(ponteiro + 10);
  const hora = base.readUInt16LE(ponteiro + 12);
  const data = base.readUInt16LE(ponteiro + 14);
  const tamanhoComprimido = base.readUInt32LE(ponteiro + 20);
  const tamanhoOriginal = base.readUInt32LE(ponteiro + 24);
  const nomeLen = base.readUInt16LE(ponteiro + 28);
  const extraLen = base.readUInt16LE(ponteiro + 30);
  const comentarioLen = base.readUInt16LE(ponteiro + 32);
  const local = base.readUInt32LE(ponteiro + 42);
  const nome = base.toString('utf8', ponteiro + 46, ponteiro + 46 + nomeLen);

  const inicioDados = local + 30 + base.readUInt16LE(local + 26) + base.readUInt16LE(local + 28);
  const bruto = base.subarray(inicioDados, inicioDados + tamanhoComprimido);

  let conteudo;
  if (metodo === 0) conteudo = bruto;
  else if (metodo === 8) conteudo = inflateRawSync(bruto);
  else throw new Error('Método de compressão não suportado: ' + metodo);

  entradas.push({ nome: nome.replace(/\\/g, '/'), hora, data, conteudo, tamanhoOriginal });
  ponteiro += 46 + nomeLen + extraLen + comentarioLen;
}

/* ---------- escrita do APK final ---------- */

const dex = readFileSync(caminhoDex);
const lista = entradas.filter((e) => e.nome !== 'classes.dex');
lista.push({ nome: 'classes.dex', hora: 0, data: 0, conteudo: dex, tamanhoOriginal: dex.length });

const locais = [];
const central = [];
let deslocamento = 0;
let agora = null;

function carimbo(hora, data) {
  if (hora || data) return { hora, data };
  if (!agora) {
    const d = new Date(Date.UTC(2026, 0, 1, 12, 0, 0));
    agora = {
      hora: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1),
      data: ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate()
    };
  }
  return agora;
}

for (const item of lista) {
  const nome = Buffer.from(item.nome, 'utf8');
  const guardar = SEM_COMPRESSAO.has(item.nome);
  const dados = guardar ? item.conteudo : deflateRawSync(item.conteudo, { level: 9 });
  const metodo = guardar ? 0 : 8;
  const crc = crc32(item.conteudo) >>> 0;
  const { hora, data } = carimbo(item.hora, item.data);

  const cabecalho = Buffer.alloc(30);
  cabecalho.writeUInt32LE(0x04034b50, 0);
  cabecalho.writeUInt16LE(20, 4);
  cabecalho.writeUInt16LE(0x0800, 6); // nomes em UTF-8
  cabecalho.writeUInt16LE(metodo, 8);
  cabecalho.writeUInt16LE(hora, 10);
  cabecalho.writeUInt16LE(data, 12);
  cabecalho.writeUInt32LE(crc, 14);
  cabecalho.writeUInt32LE(dados.length, 18);
  cabecalho.writeUInt32LE(item.conteudo.length, 22);
  cabecalho.writeUInt16LE(nome.length, 26);
  cabecalho.writeUInt16LE(0, 28);

  locais.push(cabecalho, nome, dados);

  const entrada = Buffer.alloc(46);
  entrada.writeUInt32LE(0x02014b50, 0);
  entrada.writeUInt16LE(20, 4);
  entrada.writeUInt16LE(20, 6);
  entrada.writeUInt16LE(0x0800, 8);
  entrada.writeUInt16LE(metodo, 10);
  entrada.writeUInt16LE(hora, 12);
  entrada.writeUInt16LE(data, 14);
  entrada.writeUInt32LE(crc, 16);
  entrada.writeUInt32LE(dados.length, 20);
  entrada.writeUInt32LE(item.conteudo.length, 24);
  entrada.writeUInt16LE(nome.length, 28);
  entrada.writeUInt32LE(0, 30); // extra + comentário
  entrada.writeUInt16LE(0, 34); // disco
  entrada.writeUInt32LE(0, 36); // atributos internos
  entrada.writeUInt32LE(0, 38); // atributos externos
  entrada.writeUInt32LE(deslocamento, 42);

  central.push(entrada, nome);
  deslocamento += cabecalho.length + nome.length + dados.length;
}

const diretorio = Buffer.concat(central);
const fim = Buffer.alloc(22);
fim.writeUInt32LE(0x06054b50, 0);
fim.writeUInt16LE(lista.length, 8);
fim.writeUInt16LE(lista.length, 10);
fim.writeUInt32LE(diretorio.length, 12);
fim.writeUInt32LE(deslocamento, 16);

writeFileSync(caminhoSaida, Buffer.concat([...locais, diretorio, fim]));

/* ---------- verificação ---------- */

const conferir = readFileSync(caminhoSaida);
let fora = conferir.length - 22;
while (fora > 0 && conferir.readUInt32LE(fora) !== 0x06054b50) fora -= 1;
const quantas = conferir.readUInt16LE(fora + 10);
let pos = conferir.readUInt32LE(fora + 16);
const metodos = {};
for (let i = 0; i < quantas; i += 1) {
  const metodo = conferir.readUInt16LE(pos + 10);
  const nomeLen = conferir.readUInt16LE(pos + 28);
  const nome = conferir.toString('utf8', pos + 46, pos + 46 + nomeLen);
  metodos[nome] = metodo;
  if (nome.includes('\\')) throw new Error('Nome com "\\" no APK: ' + nome);
  pos += 46 + nomeLen + conferir.readUInt16LE(pos + 30) + conferir.readUInt16LE(pos + 32);
}

for (const obrigatorio of ['AndroidManifest.xml', 'resources.arsc', 'classes.dex']) {
  if (!(obrigatorio in metodos)) throw new Error('Falta ' + obrigatorio + ' no APK.');
}
for (const nome of SEM_COMPRESSAO) {
  if (metodos[nome] !== 0) throw new Error(nome + ' ficou comprimido (método ' + metodos[nome] + ').');
}

console.log('APK reempacotado: ' + caminhoSaida + ' (' + quantas + ' entradas)');
