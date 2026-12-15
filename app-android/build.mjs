/* ConstrÃ³i o CARF.apk (Android) sem Gradle:
   - copia o site para app-android/assets/site (a app funciona offline)
   - aapt2 compila recursos e monta o APK
   - javac + d8 compilam a MainActivity (WebView)
   - assina com a chave de demonstraÃ§Ã£o em .assinatura/ (criada na 1.Âª vez)
   Correr a partir da raiz:  node app-android/build.mjs  */
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copiarSite } from '../ferramentas/estatico.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..');
const build = join(aqui, 'build');
const dist = join(raiz, 'dist');

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT ||
  join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');

function versaoMaisRecente(pasta, padrao) {
  const regex = padrao || /^(\d+)\.(\d+)\.(\d+)$/;
  let melhor = null;
  let melhorValor = -1;
  for (const nome of readdirSync(pasta)) {
    const partes = nome.match(regex);
    if (!partes) continue;
    const valor = partes.slice(1).reduce((acc, v) => acc * 1000 + Number(v || 0), 0);
    if (valor > melhorValor) {
      melhorValor = valor;
      melhor = nome;
    }
  }
  return melhor;
}

if (!existsSync(sdk)) {
  console.error('Android SDK nÃ£o encontrado. Define ANDROID_HOME.');
  process.exit(1);
}

const buildTools = join(sdk, 'build-tools', versaoMaisRecente(join(sdk, 'build-tools')));
const plataformas = join(sdk, 'platforms');
const plataforma = versaoMaisRecente(plataformas, /^android-(\d+)$/);
const androidJar = join(plataformas, plataforma, 'android.jar');
const aapt2 = join(buildTools, 'aapt2.exe');
const d8 = join(buildTools, 'd8.bat');
const zipalign = join(buildTools, 'zipalign.exe');
const apksigner = join(buildTools, 'apksigner.bat');
function caminhoJavac() {
  if (process.env.JAVA_HOME) {
    const p = join(process.env.JAVA_HOME, 'bin', 'javac.exe');
    if (existsSync(p)) return p;
  }
  try {
    const saida = execFileSync('where', ['javac'], { encoding: 'utf8' });
    const primeiro = saida.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
    if (primeiro && existsSync(primeiro)) return primeiro;
  } catch (erro) {
    /* usa o javac do PATH */
  }
  return 'javac';
}

const ferramentas = {
  aapt2,
  d8,
  zipalign,
  apksigner,
  javac: caminhoJavac()
};

function correr(ferramenta, argumentos, opcoes) {
  if (/\.bat$/i.test(ferramenta)) {
    return execFileSync(process.env.ComSpec || 'cmd.exe', ['/c', ferramenta, ...argumentos], opcoes);
  }
  return execFileSync(ferramenta, argumentos, opcoes);
}

console.log('SDK: ' + sdk);
console.log('build-tools: ' + buildTools + ' Â· plataforma: ' + plataforma);

rmSync(build, { recursive: true, force: true });
mkdirSync(join(build, 'gen'), { recursive: true });
mkdirSync(join(build, 'classes'), { recursive: true });
mkdirSync(join(build, 'dex'), { recursive: true });
mkdirSync(dist, { recursive: true });

/* 1. Site dentro da app */
const assets = join(aqui, 'assets');
rmSync(assets, { recursive: true, force: true });
copiarSite(raiz, join(assets, 'site'));
console.log('site copiado para assets/site');

/* 2. Recursos */
execFileSync(ferramentas.aapt2, ['compile', '--dir', 'res', '-o', join(build, 'res.zip')], { cwd: aqui, stdio: 'inherit' });
execFileSync(ferramentas.aapt2, [  'link',
  '-o', join(build, 'base.apk'),
  '-I', androidJar,
  '--manifest', 'AndroidManifest.xml',
  '-A', 'assets',
  '-R', join(build, 'res.zip'),
  '--java', join(build, 'gen'),
  '--min-sdk-version', '24',
  '--target-sdk-version', '36',
  '--version-code', '2',
  '--version-name', '1.0.1',
  '--auto-add-overlay'
], { cwd: aqui, stdio: 'inherit' });
console.log('recursos ligados');

/* 3. Java -> classes -> dex */
const fontes = [
  join(build, 'gen', 'pt', 'carf', 'app', 'R.java'),
  join(aqui, 'java', 'pt', 'carf', 'app', 'MainActivity.java')
];
execFileSync(ferramentas.javac, [
  '-source', '8', '-target', '8',
  '-classpath', androidJar,
  '-d', join(build, 'classes'),
  ...fontes
], { stdio: 'inherit' });

function classesEm(pasta) {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    return statSync(caminho).isDirectory() ? classesEm(caminho) : (nome.endsWith('.class') ? [caminho] : []);
  });
}

correr(ferramentas.d8, [
  '--release',
  '--min-api', '24',
  '--lib', androidJar,
  '--output', join(build, 'dex'),
  ...classesEm(join(build, 'classes'))
], { stdio: 'inherit' });
console.log('classes convertidas para dex');

/* 4. Reempacotar: normaliza os nomes dos assets ("\" -> "/") e junta o classes.dex.
   O aapt2 no Windows grava os assets com separadores "\", que o AssetManager
   do Android nÃ£o encontra, por isso o zip Ã© refeito aqui (ver reempacotar.mjs). */
execFileSync(process.execPath, [
  join(aqui, 'reempacotar.mjs'),
  join(build, 'base.apk'),
  join(build, 'unsigned.apk'),
  join(build, 'dex', 'classes.dex')
], { stdio: 'inherit' });

/* 5. Alinhar (zipalign) */
execFileSync(ferramentas.zipalign, ['-f', '4', join(build, 'unsigned.apk'), join(build, 'aligned.apk')], { stdio: 'inherit' });

/* 6. Assinar */
const chave = join(raiz, '.assinatura', 'carf.keystore');
if (!existsSync(chave)) {
  mkdirSync(dirname(chave), { recursive: true });
  execFileSync('keytool', [
    '-genkeypair',
    '-keystore', chave,
    '-alias', 'carf',
    '-keyalg', 'RSA',
    '-keysize', '2048',
    '-validity', '10000',
    '-storepass', 'carf2026',
    '-keypass', 'carf2026',
    '-dname', 'CN=CARF, O=CARF Automoveis S.A., L=Pontevel, ST=Santarem, C=PT'
  ], { stdio: 'inherit' });
  console.log('chave de assinatura criada em .assinatura/carf.keystore');
}

correr(ferramentas.apksigner, [
  'sign',
  '--ks', chave,
  '--ks-key-alias', 'carf',
  '--ks-pass', 'pass:carf2026',
  '--key-pass', 'pass:carf2026',
  '--out', join(dist, 'CARF.apk'),
  join(build, 'aligned.apk')
], { stdio: 'inherit' });

correr(ferramentas.apksigner, ['verify', '--print-certs', join(dist, 'CARF.apk')], { stdio: 'inherit' });
console.log('\nPronto: dist/CARF.apk');
