/* Gera desktop/carf.ico (ícone do .exe) a partir do mesmo desenho dos PNG do site.
   ICO com vários tamanhos em PNG (suportado no Windows Vista+), com cantos
   arredondados transparentes. Sem dependências externas. */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(tipo, dados) {
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tamanho, corpo, crc]);
}

function png(largura, altura, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largura, 0);
  ihdr.writeUInt32BE(altura, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const linhas = [];
  for (let y = 0; y < altura; y += 1) {
    linhas.push(Buffer.from([0]));
    linhas.push(rgba.subarray(y * largura * 4, (y + 1) * largura * 4));
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(linhas), { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function desenhar(tamanho) {
  const escala = 4; // supersampling para suavizar o anel e os cantos
  const n = tamanho * escala;
  const centro = n / 2;
  const raio = n * 0.30;
  const espessura = n * 0.085;
  const dentro = raio - espessura;
  const abertura = Math.PI * 0.28;
  const canto = n * 0.22;

  const fundo = [6, 7, 8];
  const laranja = [227, 154, 74];

  const grande = new Float32Array(n * n * 4); // r, g, b, alpha
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;

      // máscara de quadrado arredondado
      const dxCanto = Math.max(canto - px, 0, px - (n - canto));
      const dyCanto = Math.max(canto - py, 0, py - (n - canto));
      const foraDoCanto = Math.hypot(dxCanto, dyCanto) > canto;

      const dx = px - centro;
      const dy = py - centro;
      const dist = Math.hypot(dx, dy);
      const angulo = Math.atan2(dy, dx);
      const naAbertura = Math.abs(angulo) < abertura;
      const anel = dist <= raio && dist >= dentro && !naAbertura;

      const cor = anel ? laranja : fundo;
      const i = (y * n + x) * 4;
      grande[i] = cor[0];
      grande[i + 1] = cor[1];
      grande[i + 2] = cor[2];
      grande[i + 3] = foraDoCanto ? 0 : 255;
    }
  }

  const saida = new Uint8Array(tamanho * tamanho * 4);
  const total = escala * escala;
  for (let y = 0; y < tamanho; y += 1) {
    for (let x = 0; x < tamanho; x += 1) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < escala; sy += 1) {
        for (let sx = 0; sx < escala; sx += 1) {
          const i = ((y * escala + sy) * n + (x * escala + sx)) * 4;
          const alfa = grande[i + 3] / 255;
          r += grande[i] * alfa;
          g += grande[i + 1] * alfa;
          b += grande[i + 2] * alfa;
          a += alfa;
        }
      }
      const o = (y * tamanho + x) * 4;
      if (a === 0) {
        saida[o] = 0;
        saida[o + 1] = 0;
        saida[o + 2] = 0;
        saida[o + 3] = 0;
      } else {
        saida[o] = Math.round(r / a);
        saida[o + 1] = Math.round(g / a);
        saida[o + 2] = Math.round(b / a);
        saida[o + 3] = Math.round((a / total) * 255);
      }
    }
  }
  return png(tamanho, tamanho, saida);
}

const tamanhos = [16, 24, 32, 48, 64, 128, 256];
const imagens = tamanhos.map((t) => ({ tamanho: t, dados: desenhar(t) }));

const cabecalho = Buffer.alloc(6 + imagens.length * 16);
cabecalho.writeUInt16LE(0, 0);
cabecalho.writeUInt16LE(1, 2);
cabecalho.writeUInt16LE(imagens.length, 4);

let deslocamento = cabecalho.length;
const corpos = [];
imagens.forEach((img, i) => {
  const base = 6 + i * 16;
  cabecalho[base] = img.tamanho === 256 ? 0 : img.tamanho;
  cabecalho[base + 1] = img.tamanho === 256 ? 0 : img.tamanho;
  cabecalho[base + 2] = 0;
  cabecalho[base + 3] = 0;
  cabecalho.writeUInt16LE(1, base + 4);
  cabecalho.writeUInt16LE(32, base + 6);
  cabecalho.writeUInt32LE(img.dados.length, base + 8);
  cabecalho.writeUInt32LE(deslocamento, base + 12);
  deslocamento += img.dados.length;
  corpos.push(img.dados);
});

const destino = join(raiz, 'app-windows', 'carf.ico');
mkdirSync(dirname(destino), { recursive: true });
writeFileSync(destino, Buffer.concat([cabecalho, ...corpos]));
console.log('ícone: ' + destino + ' (' + tamanhos.join(', ') + ')');
