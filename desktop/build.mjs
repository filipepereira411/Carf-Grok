/* Constrói o CARF-Setup.exe:
   1. copia o site para desktop/site (para correr sem empacotar)
   2. gera desktop/site-embutido.cjs com todos os ficheiros em base64
   3. empacota com @yao-pkg/pkg (Node 22, Windows x64)
   Correr a partir da raiz:  node desktop/build.mjs  */
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copiarSite } from '../ferramentas/estatico.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..');
const destino = join(aqui, 'site');
const embutido = join(aqui, 'site-embutido.cjs');

rmSync(destino, { recursive: true, force: true });
copiarSite(raiz, destino);

/* Todos os ficheiros do site num módulo: { "index.html": "<base64>", ... }.
   O pkg não estava a incluir a pasta site/ de forma fiável, e assim o .exe fica
   independente de ficheiros externos. */
function ficheiros(pasta) {
  const lista = [];
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) lista.push(...ficheiros(caminho));
    else lista.push(caminho);
  }
  return lista;
}

const mapa = {};
for (const caminho of ficheiros(destino)) {
  const chave = relative(destino, caminho).split(sep).join('/');
  mapa[chave] = readFileSync(caminho).toString('base64');
}

writeFileSync(embutido, "'use strict';\nmodule.exports = " + JSON.stringify(mapa) + ';\n');
console.log(`site embutido: ${Object.keys(mapa).length} ficheiros`);

mkdirSync(join(raiz, 'dist'), { recursive: true });
rmSync(join(raiz, 'dist', 'CARF-Setup.exe'), { force: true });

const npx = process.env.npm_execpath || join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npx-cli.js');

console.log('A empacotar o .exe (pode demorar alguns minutos)…');
try {
  execFileSync(process.execPath, [
    npx, '--yes', '@yao-pkg/pkg', 'main.js',
    '--target', 'node22-win-x64',
    '--output', join(raiz, 'dist', 'CARF-Setup.exe')
  ], { cwd: aqui, stdio: 'inherit' });
  console.log('\nPronto: dist/CARF-Setup.exe');
} catch (erro) {
  console.error('Falhou o empacotamento: ' + erro.message);
  process.exitCode = 1;
}
