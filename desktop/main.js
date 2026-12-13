/* CARF para Windows — servidor local + janela de aplicação.
   Este ficheiro é empacotado num único .exe (ver build.mjs).

   Modo empacotado: o site vém de `site-embutido.cjs`, gerado no build com todos os
   ficheiros do site em base64 (funciona sem nada ao lado do .exe).
   Modo de desenvolvimento: serve `desktop/site` ou a raiz do projeto.

   Abre o site em http://127.0.0.1:<porta> e tenta lançar Edge/Chrome em modo app. */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const EMPACOTADO = Boolean(process.pkg);
const SITE = EMPACOTADO ? require('./site-embutido.cjs') : null;
const RAIZ = EMPACOTADO
  ? null
  : (fs.existsSync(path.join(__dirname, 'site')) ? path.join(__dirname, 'site') : path.join(__dirname, '..'));

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json'
};

/* Traduz o URL para o caminho lógico dentro do site ("/conta" -> "conta.html"). */
function caminhoLogico(urlPedida) {
  let caminho;
  try {
    caminho = decodeURIComponent(String(urlPedida || '/').split('?')[0].split('#')[0]);
  } catch (erro) {
    return null;
  }
  if (caminho.includes('\0')) return null;
  if (caminho.endsWith('/')) caminho += 'index.html';
  if (!path.extname(caminho)) caminho += '.html';
  caminho = caminho.replace(/^\/+/, '');
  if (caminho.includes('..')) return null;
  return caminho;
}

function tipo(caminho) {
  return TIPOS[path.extname(caminho).toLowerCase()] || 'application/octet-stream';
}

function pagina404(resposta) {
  resposta.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
  resposta.end('<!doctype html><meta charset="utf-8"><title>CARF — não encontrado</title>' +
    '<body style="font-family:sans-serif;background:#060708;color:#f4f2ee;padding:48px">' +
    '<h1>Página não encontrada</h1><p><a style="color:#e39a4a" href="/">Voltar ao início</a></p></body>');
}

function responder(resposta, conteudo, caminho) {
  resposta.writeHead(200, {
    'Content-Type': tipo(caminho),
    'Content-Length': conteudo.length,
    'Cache-Control': tipo(caminho).startsWith('text/html') ? 'no-cache' : 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff'
  });
  resposta.end(conteudo);
}

function servir(caminho, resposta) {
  if (caminho === null) return pagina404(resposta);

  if (EMPACOTADO) {
    const base64 = SITE[caminho];
    if (!base64) return pagina404(resposta);
    responder(resposta, Buffer.from(base64, 'base64'), caminho);
    return;
  }

  const ficheiro = path.normalize(path.join(RAIZ, caminho));
  if (!ficheiro.startsWith(path.normalize(RAIZ))) return pagina404(resposta);

  fs.stat(ficheiro, function (erro, info) {
    if (erro || !info.isFile()) return pagina404(resposta);
    responder(resposta, fs.readFileSync(ficheiro), caminho);
  });
}

function abrirJanela(url) {
  if (process.env.CARF_SEM_JANELA) {
    console.log('  (CARF_SEM_JANELA definido: sem janela)');
    return;
  }

  const candidatos = [
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft\\Edge\\Application\\msedge.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft\\Edge\\Application\\msedge.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Google\\Chrome\\Application\\chrome.exe')
  ];
  const navegador = candidatos.find(function (caminho) { return fs.existsSync(caminho); });

  if (navegador) {
    const processo = spawn(navegador, [
      '--app=' + url,
      '--window-size=1280,880',
      '--user-data-dir=' + path.join(process.env.LOCALAPPDATA || process.env.TEMP || '.', 'CARF\\janela')
    ], { detached: true, stdio: 'ignore' });
    processo.unref();
    return;
  }

  spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
}

function arrancar(porta, tentativas) {
  const servidor = http.createServer(function (pedido, resposta) {
    if (pedido.method !== 'GET' && pedido.method !== 'HEAD') {
      resposta.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      resposta.end('Método não suportado.');
      return;
    }

    const caminho = caminhoLogico(pedido.url);

    if (pedido.method === 'HEAD') {
      resposta.writeHead(200, { 'Content-Type': tipo(caminho || 'index.html') });
      resposta.end();
      return;
    }

    servir(caminho, resposta);
  });

  servidor.on('error', function (erro) {
    if ((erro.code === 'EADDRINUSE' || erro.code === 'EACCES') && tentativas > 0) {
      arrancar(porta + 1, tentativas - 1);
      return;
    }
    console.error('Não foi possível abrir a porta ' + porta + ': ' + erro.message);
  });

  servidor.listen(porta, '127.0.0.1', function () {
    const url = 'http://127.0.0.1:' + porta + '/';
    console.log('');
    console.log('  CARF — aplicação para Windows');
    console.log('  ' + url);
    console.log('  (fecha esta janela para terminar)');
    console.log('');
    abrirJanela(url);
  });
}

const temSite = EMPACOTADO ? Boolean(SITE && SITE['index.html']) : fs.existsSync(path.join(RAIZ, 'index.html'));

if (!temSite) {
  console.error('Não encontrei o site ao lado da aplicação. Reinstala o CARF.');
  setTimeout(function () { process.exit(1); }, 2500);
} else {
  arrancar(Number(process.env.PORT) || 3873, 30);
}
