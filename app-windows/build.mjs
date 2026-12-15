/* Constrói dist/CARF.exe — aplicação Windows nativa (.NET Framework), SEM Node.
   1. copia o site para build/site/ e empacota-o em build/site.zip
   2. gera build/AssemblyInfo.cs (nome, empresa, versão)
   3. compila Carf.cs com o csc do .NET Framework (já incluído no Windows)
   4. embute o site.zip e o ícone carf.ico no executável

   Correr a partir da raiz:  node app-windows/build.mjs [versao]  */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copiarSite } from '../ferramentas/estatico.mjs';
import { criarZip } from '../ferramentas/zip.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..');
const build = join(aqui, 'build');
const site = join(build, 'site');
const versao = (process.argv[2] || process.env.CARF_VERSAO || '1.0.1').trim();

const csc = [
  'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
  'C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe'
].find((caminho) => existsSync(caminho));

if (!csc) {
  console.error('Não encontrei o csc.exe do .NET Framework 4.');
  process.exit(1);
}

/* 1. Site -> zip */
rmSync(build, { recursive: true, force: true });
mkdirSync(build, { recursive: true });
copiarSite(raiz, site);

if (!existsSync(join(aqui, 'carf.ico'))) {
  execFileSync(process.execPath, [join(raiz, 'ferramentas', 'icone-ico.mjs')], { stdio: 'inherit' });
}

function ficheiros(pasta) {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    return statSync(caminho).isDirectory() ? ficheiros(caminho) : [caminho];
  });
}

const entradas = ficheiros(site).map((caminho) => ({
  nome: relative(site, caminho).split(sep).join('/'),
  dados: readFileSync(caminho)
}));

const zip = criarZip(entradas);
writeFileSync(join(build, 'site.zip'), zip);
console.log(`site embutido: ${entradas.length} ficheiros, ${(zip.length / 1024).toFixed(0)} KB`);

/* 2. Informação de versão (aparece nas Propriedades do .exe) */
writeFileSync(join(build, 'AssemblyInfo.cs'), `using System.Reflection;
using System.Runtime.InteropServices;

[assembly: AssemblyTitle("CARF")]
[assembly: AssemblyDescription("Aplicação Windows do site CARF")]
[assembly: AssemblyProduct("CARF")]
[assembly: AssemblyCompany("CARF Automóveis, S.A.")]
[assembly: AssemblyCopyright("© 2026 CARF Automóveis, S.A.")]
[assembly: AssemblyTrademark("CARF")]
[assembly: AssemblyVersion("${versao}.0")]
[assembly: AssemblyFileVersion("${versao}.0")]
[assembly: AssemblyInformationalVersion("${versao}")]
[assembly: ComVisible(false)]
`, 'utf8');

/* 3. Compilar */
mkdirSync(join(raiz, 'dist'), { recursive: true });
const saida = join(raiz, 'dist', 'carf.exe');

execFileSync(csc, [
  '/nologo',
  '/target:winexe',
  '/optimize+',
  '/codepage:65001',
  '/platform:anycpu',
  '/win32icon:' + join(aqui, 'carf.ico'),
  '/resource:' + join(build, 'site.zip') + ',Carf.site.zip',
  '/out:' + saida,
  '/r:System.dll',
  '/r:System.IO.Compression.dll',
  '/r:System.IO.Compression.FileSystem.dll',
  '/r:System.Windows.Forms.dll',
  '/r:System.Drawing.dll',
  '/r:' + join(aqui, 'lib', 'Microsoft.Web.WebView2.Core.dll'),
  '/r:' + join(aqui, 'lib', 'Microsoft.Web.WebView2.WinForms.dll'),
  '/resource:' + join(aqui, 'lib', 'Microsoft.Web.WebView2.Core.dll') + ',Carf.WebView2.Core.dll',
  '/resource:' + join(aqui, 'lib', 'Microsoft.Web.WebView2.WinForms.dll') + ',Carf.WebView2.WinForms.dll',
  '/resource:' + join(aqui, 'lib', 'WebView2Loader-x64.dll') + ',Carf.WebView2Loader.x64.dll',
  '/resource:' + join(aqui, 'lib', 'WebView2Loader-x86.dll') + ',Carf.WebView2Loader.x86.dll',
  join(aqui, 'Carf.cs'),
  join(build, 'AssemblyInfo.cs')
], { stdio: 'inherit' });

const info = statSync(saida);
console.log(`\nPronto: dist/carf.exe (${(info.size / 1024).toFixed(0)} KB, versão ${versao})`);
