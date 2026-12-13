/* CARF — TOTP (verificação em dois passos)
   Implementação RFC 6238 com HMAC-SHA-1 e WebCrypto, sem dependências.
   Os segredos são guardados no localStorage deste navegador (demonstração). */
(function (global) {
  'use strict';

  var ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  var PERIODO = 30;
  var DIGITOS = 6;

  function base32Codificar(bytes) {
    var bits = 0;
    var valor = 0;
    var saida = '';
    for (var i = 0; i < bytes.length; i += 1) {
      valor = (valor << 8) | bytes[i];
      bits += 8;
      while (bits >= 5) {
        saida += ALFABETO[(valor >>> (bits - 5)) & 31];
        bits -= 5;
      }
    }
    if (bits > 0) {
      saida += ALFABETO[(valor << (5 - bits)) & 31];
    }
    return saida;
  }

  function base32Descodificar(segredo) {
    var texto = String(segredo || '').replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase();
    var bits = 0;
    var valor = 0;
    var bytes = [];
    for (var i = 0; i < texto.length; i += 1) {
      var indice = ALFABETO.indexOf(texto[i]);
      if (indice < 0) throw new Error('Segredo TOTP inválido.');
      valor = (valor << 5) | indice;
      bits += 5;
      if (bits >= 8) {
        bytes.push((valor >>> (bits - 8)) & 255);
        bits -= 8;
      }
    }
    return new Uint8Array(bytes);
  }

  function segredoAleatorio() {
    var bytes = new Uint8Array(20);
    global.crypto.getRandomValues(bytes);
    return base32Codificar(bytes);
  }

  function contadorDe(quando) {
    return Math.floor((quando == null ? Date.now() : quando) / 1000 / PERIODO);
  }

  function mensagemDe(contador) {
    var msg = new Uint8Array(8);
    var n = contador;
    for (var i = 7; i >= 0; i -= 1) {
      msg[i] = n & 255;
      n = Math.floor(n / 256);
    }
    return msg;
  }

  function codigoPara(contador, segredo) {
    var chave = base32Descodificar(segredo);
    return global.crypto.subtle
      .importKey('raw', chave, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign'])
      .then(function (imp) {
        return global.crypto.subtle.sign('HMAC', imp, mensagemDe(contador));
      })
      .then(function (assinatura) {
        var h = new Uint8Array(assinatura);
        var desvio = h[h.length - 1] & 15;
        var binario = ((h[desvio] & 127) << 24) |
          ((h[desvio + 1] & 255) << 16) |
          ((h[desvio + 2] & 255) << 8) |
          (h[desvio + 3] & 255);
        var codigo = String(binario % Math.pow(10, DIGITOS));
        while (codigo.length < DIGITOS) codigo = '0' + codigo;
        return codigo;
      });
  }

  function codigoAtual(segredo) {
    return codigoPara(contadorDe(), segredo);
  }

  function limparCodigo(codigo) {
    return String(codigo || '').replace(/\D/g, '').slice(0, DIGITOS);
  }

  function verificar(segredo, codigo, janela) {
    var alvo = limparCodigo(codigo);
    if (alvo.length !== DIGITOS) return Promise.resolve(false);
    var agora = contadorDe();
    var margem = typeof janela === 'number' ? janela : 1;
    var tentativas = [];
    for (var d = -margem; d <= margem; d += 1) {
      tentativas.push(codigoPara(agora + d, segredo));
    }
    return Promise.all(tentativas).then(function (lista) {
      return lista.indexOf(alvo) >= 0;
    });
  }

  function uri(segredo, email, emissor) {
    var etiqueta = (emissor || 'CARF') + ':' + String(email || 'conta');
    return 'otpauth://totp/' + encodeURIComponent(etiqueta) +
      '?secret=' + encodeURIComponent(segredo) +
      '&issuer=' + encodeURIComponent(emissor || 'CARF') +
      '&algorithm=SHA1&digits=' + DIGITOS + '&period=' + PERIODO;
  }

  function segundosRestantes() {
    return PERIODO - (Math.floor(Date.now() / 1000) % PERIODO);
  }

  global.CARFTotp = {
    PERIODO: PERIODO,
    DIGITOS: DIGITOS,
    base32Codificar: base32Codificar,
    base32Descodificar: base32Descodificar,
    segredoAleatorio: segredoAleatorio,
    codigoAtual: codigoAtual,
    limparCodigo: limparCodigo,
    verificar: verificar,
    uri: uri,
    segundosRestantes: segundosRestantes
  };
})(window);
