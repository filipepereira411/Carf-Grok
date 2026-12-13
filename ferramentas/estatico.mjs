/* Lista e cópia dos ficheiros estáticos do site, partilhada pelos builds
   do Windows (desktop/build.mjs) e do Android (app-android/build.mjs). */
import { cpSync, copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export const PASTAS = ['admin', 'css', 'js', 'img'];

export const FICHEIROS = ['manifest.json', 'sw.js'];

export const PAGINAS = [
  'index.html', 'login.html', 'registo.html', 'recuperar.html', 'verificar2fa.html',
  'conta.html', 'eliminarconta.html', 'modelos.html', 'tecnologia.html', 'configurador.html',
  'reservar.html', 'mercado.sim.html', 'anuncios.html', 'anunciar.html', 'detalhes.html',
  'aifilipe.html', 'interruptor.html', 'lojas.html', 'test-drive-virtual.html'
];

export function copiarSite(raiz, destino) {
  mkdirSync(destino, { recursive: true });
  for (const pasta of PASTAS) {
    const origem = join(raiz, pasta);
    if (!existsSync(origem)) continue;
    cpSync(origem, join(destino, pasta), { recursive: true });
  }
  for (const ficheiro of FICHEIROS) {
    const origem = join(raiz, ficheiro);
    if (!existsSync(origem)) continue;
    copyFileSync(origem, join(destino, ficheiro));
  }
  for (const pagina of PAGINAS) {
    const origem = join(raiz, pagina);
    if (!existsSync(origem)) {
      console.warn('  aviso: falta ' + pagina);
      continue;
    }
    copyFileSync(origem, join(destino, pagina));
  }
}
