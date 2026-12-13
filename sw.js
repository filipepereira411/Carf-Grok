/* CARF — service worker (PWA)
   Guarda o site em cache para permitir instalar a app e abrir offline.
   As páginas HTML vão sempre à rede primeiro, para não mostrar versões antigas. */
'use strict';

var VERSAO = 'carf-v1';
var ESSENCIAIS = [
  '/',
  '/index.html',
  '/login.html',
  '/registo.html',
  '/recuperar.html',
  '/verificar2fa.html',
  '/conta.html',
  '/modelos.html',
  '/tecnologia.html',
  '/configurador.html',
  '/reservar.html',
  '/mercado.sim.html',
  '/anuncios.html',
  '/anunciar.html',
  '/detalhes.html',
  '/aifilipe.html',
  '/lojas.html',
  '/test-drive-virtual.html',
  '/manifest.json',
  '/css/estilo.css',
  '/css/anuncios.css',
  '/js/site.js',
  '/js/apps.js',
  '/js/auth.js',
  '/js/totp.js',
  '/js/seguranca.js',
  '/js/vendor/qrcode.js',
  '/js/dados.js',
  '/js/anuncios.js',
  '/js/fotos.js',
  '/js/configurador.js',
  '/js/reservar.js',
  '/img/favicon.svg',
  '/img/carf-one.svg',
  '/img/carf-atlantico.svg',
  '/img/carf-minho.svg',
  '/img/icone-192.png',
  '/img/icone-512.png'
];

self.addEventListener('install', function (evento) {
  evento.waitUntil(
    caches.open(VERSAO).then(function (cache) {
      return cache.addAll(ESSENCIAIS).catch(function () {});
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (evento) {
  evento.waitUntil(
    caches.keys().then(function (chaves) {
      return Promise.all(chaves.map(function (chave) {
        return chave === VERSAO ? null : caches.delete(chave);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (evento) {
  var pedido = evento.request;
  if (pedido.method !== 'GET') return;

  var url = new URL(pedido.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') === 0 || url.pathname.indexOf('/uploads/') === 0) return;

  if (pedido.mode === 'navigate') {
    evento.respondWith(
      fetch(pedido).then(function (resposta) {
        var copia = resposta.clone();
        caches.open(VERSAO).then(function (cache) { cache.put(pedido, copia); });
        return resposta;
      }).catch(function () {
        return caches.match(pedido).then(function (guardada) {
          return guardada || caches.match('/index.html');
        });
      })
    );
    return;
  }

  evento.respondWith(
    caches.match(pedido).then(function (guardada) {
      var rede = fetch(pedido).then(function (resposta) {
        if (resposta && resposta.status === 200) {
          var copia = resposta.clone();
          caches.open(VERSAO).then(function (cache) { cache.put(pedido, copia); });
        }
        return resposta;
      }).catch(function () { return guardada; });
      return guardada || rede;
    })
  );
});
