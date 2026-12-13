/* CARF — instalação como aplicação (PWA) */
(function () {
  'use strict';

  var suportaServico = 'serviceWorker' in navigator;
  var seguro = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';

  if (suportaServico && seguro) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {
        /* sem service worker o site continua a funcionar normalmente */
      });
    });
  }

  var botao = document.getElementById('btn-instalar');
  var convite = null;

  window.addEventListener('beforeinstallprompt', function (evento) {
    evento.preventDefault();
    convite = evento;
    if (botao) {
      botao.hidden = false;
      botao.disabled = false;
    }
  });

  window.addEventListener('appinstalled', function () {
    convite = null;
    if (botao) {
      botao.hidden = true;
      botao.textContent = 'App instalada';
    }
  });

  if (botao) {
    botao.addEventListener('click', async function () {
      if (!convite) {
        botao.textContent = 'Usa o menu do browser';
        return;
      }
      convite.prompt();
      try {
        await convite.userChoice;
      } catch (erro) {
        /* o utilizador pode fechar o diálogo */
      }
      convite = null;
      botao.hidden = true;
    });
  }
})();
