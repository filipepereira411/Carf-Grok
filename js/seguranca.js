/* CARF — painel de segurança da conta (2FA + palavra-passe)
   Usa CARFAuth (auth.js) e CARFTotp (totp.js). Desenha-se dentro de um elemento
   com o atributo data-seguranca (ver conta.html e admin/index.html). */
(function (global) {
  'use strict';

  function esc(valor) {
    return String(valor == null ? '' : valor).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function svgQr(texto) {
    if (typeof global.qrcode !== 'function') return '';
    try {
      var codigo = global.qrcode(0, 'M');
      codigo.addData(texto);
      codigo.make();
      return codigo.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    } catch (e) {
      return '';
    }
  }

  function formatarSegredo(segredo) {
    return String(segredo || '').replace(/(.{4})/g, '$1 ').trim();
  }

  function dataCurta(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('pt-PT', { dateStyle: 'medium', timeStyle: 'short' });
    } catch (e) {
      return iso;
    }
  }

  function montar(raiz) {
    if (!raiz || !global.CARFAuth || !global.CARFTotp) return;

    var estado = raiz.querySelector('[data-seguranca-corpo]') || raiz;
    var caixa = raiz.closest ? (raiz.closest('[data-seguranca]') || raiz) : raiz;
    var loginUrl = caixa.getAttribute('data-login') || 'login.html';
    var segredoPendente = '';
    var aviso = '';
    var avisoOk = false;
    var codigosVisiveis = null;

    function mensagem(texto, ok) {
      aviso = texto || '';
      avisoOk = !!ok;
    }

    function lerCampo(nome) {
      var campo = estado.querySelector('[data-campo="' + nome + '"]');
      return campo ? campo.value : '';
    }

    function render() {
      var conta = global.CARFAuth.atual();
      if (!conta) {
        estado.innerHTML = '<p class="resumo__nota">Sessão expirada. <a class="link-seta" href="' + esc(loginUrl) + '">Entrar novamente</a>.</p>';
        return;
      }

      var info;
      try {
        info = global.CARFAuth.estado2FA();
      } catch (e) {
        estado.innerHTML = '<p class="avisos">' + esc(e.message) + '</p>';
        return;
      }

      var html = '';

      if (codigosVisiveis) {
        html += '<p class="eyebrow">Códigos de recuperação</p>' +
          '<p class="resumo__nota" style="margin-top:8px">Guarda estes códigos num sítio seguro. Cada um funciona uma única vez, se perderes o telemóvel.</p>' +
          '<ul class="codigos-recuperacao" data-lista>' + codigosVisiveis.map(function (c) {
            return '<li><code>' + esc(c) + '</code></li>';
          }).join('') + '</ul>' +
          '<div class="hero__acoes" style="margin-top:14px">' +
            '<button class="btn btn--fantasma" type="button" data-acao="copiar-codigos">Copiar códigos</button>' +
            '<button class="btn" type="button" data-acao="fechar-codigos">Já guardei</button>' +
          '</div>';
        estado.innerHTML = html;
        return;
      }

      if (segredoPendente) {
        var uri = global.CARFTotp.uri(segredoPendente, conta.email, 'CARF');
        html += '<p class="resumo__nota">1. Abre a app autenticadora (Google Authenticator, Microsoft Authenticator, Authy…).<br>' +
          '2. Escaneia o código ou introduz o segredo manualmente.<br>3. Escreve o código de 6 dígitos para confirmar.</p>' +
          '<div class="qr-caixa">' + svgQr(uri) + '</div>' +
          '<p class="segredo-totp"><span>Segredo</span> <code>' + esc(formatarSegredo(segredoPendente)) + '</code></p>' +
          '<p class="resumo__nota"><a class="link-seta" href="' + esc(uri) + '">Abrir diretamente na app autenticadora</a></p>' +
          '<div class="campo" style="margin-top:16px">' +
            '<label for="codigo-ativar">Código de 6 dígitos</label>' +
            '<input id="codigo-ativar" data-campo="codigo-ativar" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000">' +
          '</div>' +
          '<div class="hero__acoes" style="margin-top:14px">' +
            '<button class="btn" type="button" data-acao="confirmar-ativacao">Ativar 2FA</button>' +
            '<button class="btn btn--fantasma" type="button" data-acao="cancelar-ativacao">Cancelar</button>' +
          '</div>';
        estado.innerHTML = html;
        return;
      }

      if (info.ativo) {
        html += '<ul class="lista-specs" style="margin:0">' +
          '<li><span>Estado</span><span class="estado-ok">Ativo</span></li>' +
          '<li><span>Ativado em</span><span>' + esc(dataCurta(info.criadoEm)) + '</span></li>' +
          '<li><span>Códigos de recuperação</span><span>' + info.codigosRestantes + ' de ' + info.totalCodigos + ' por usar</span></li>' +
        '</ul>' +
        '<p class="resumo__nota" style="margin-top:12px">Para desativar ou gerar códigos novos, confirma a palavra-passe atual e um código da app.</p>' +
        '<div class="grelha-2" style="margin-top:12px;gap:12px">' +
          '<div class="campo"><label for="seg-password">Palavra-passe atual</label>' +
            '<input id="seg-password" data-campo="password" type="password" autocomplete="current-password"></div>' +
          '<div class="campo"><label for="seg-codigo">Código ou recovery</label>' +
            '<input id="seg-codigo" data-campo="codigo" inputmode="text" autocomplete="one-time-code" placeholder="000000 ou XXXX-XXXX"></div>' +
        '</div>' +
        '<div class="hero__acoes" style="margin-top:14px">' +
          '<button class="btn btn--fantasma" type="button" data-acao="regenerar">Novos códigos de recuperação</button>' +
          '<button class="btn btn--fantasma" type="button" data-acao="desativar">Desativar 2FA</button>' +
        '</div>';
      } else {
        html += '<ul class="lista-specs" style="margin:0">' +
          '<li><span>Estado</span><span>Desativado</span></li>' +
        '</ul>' +
        '<p class="resumo__nota" style="margin-top:12px">Com a verificação em dois passos, além da palavra-passe passa a ser pedido um código de 6 dígitos gerado por uma app autenticadora. É opcional e podes desativar quando quiseres.</p>' +
        '<div class="hero__acoes" style="margin-top:14px">' +
          '<button class="btn" type="button" data-acao="comecar">Ativar verificação em dois passos</button>' +
        '</div>';
      }

      html += '<hr class="separador">' +
        '<h4 style="margin-bottom:10px">Alterar palavra-passe</h4>' +
        '<div class="grelha-2" style="gap:12px">' +
          '<div class="campo"><label for="pw-atual">Atual</label>' +
            '<input id="pw-atual" data-campo="pw-atual" type="password" autocomplete="current-password"></div>' +
          '<div class="campo"><label for="pw-nova">Nova (mínimo 8)</label>' +
            '<input id="pw-nova" data-campo="pw-nova" type="password" autocomplete="new-password" minlength="8"></div>' +
        '</div>' +
        '<div class="hero__acoes" style="margin-top:12px">' +
          '<button class="btn btn--fantasma" type="button" data-acao="alterar-password">Guardar nova palavra-passe</button>' +
        '</div>' +
        '<p class="avisos' + (avisoOk ? ' ok' : '') + '" data-aviso role="status" aria-live="polite">' + esc(aviso) + '</p>';

      estado.innerHTML = html;
    }

    async function executar(acao) {
      try {
        if (acao === 'comecar') {
          segredoPendente = global.CARFTotp.segredoAleatorio();
          mensagem('');
          render();
          return;
        }
        if (acao === 'cancelar-ativacao') {
          segredoPendente = '';
          mensagem('');
          render();
          return;
        }
        if (acao === 'confirmar-ativacao') {
          var codigo = global.CARFTotp.limparCodigo(lerCampo('codigo-ativar'));
          if (codigo.length !== 6) {
            mensagem('Escreve o código de 6 dígitos que aparece na app.');
            render();
            return;
          }
          var resultado = await global.CARFAuth.ativar2FA({ segredo: segredoPendente, codigo: codigo });
          segredoPendente = '';
          codigosVisiveis = resultado.codigos;
          mensagem('');
          render();
          return;
        }
        if (acao === 'fechar-codigos') {
          codigosVisiveis = null;
          mensagem('Verificação em dois passos ativa.', true);
          render();
          return;
        }
        if (acao === 'copiar-codigos') {
          if (!codigosVisiveis) return;
          await navigator.clipboard.writeText(codigosVisiveis.join('\n'));
          mensagem('Códigos copiados.', true);
          render();
          return;
        }
        if (acao === 'regenerar') {
          var novos = await global.CARFAuth.regenerarCodigos({
            password: lerCampo('password'),
            codigo: lerCampo('codigo')
          });
          codigosVisiveis = novos.codigos;
          mensagem('');
          render();
          return;
        }
        if (acao === 'desativar') {
          await global.CARFAuth.desativar2FA({
            password: lerCampo('password'),
            codigo: lerCampo('codigo')
          });
          mensagem('Verificação em dois passos desativada.', true);
          render();
          return;
        }
        if (acao === 'alterar-password') {
          await global.CARFAuth.alterarPassword({
            atual: lerCampo('pw-atual'),
            nova: lerCampo('pw-nova')
          });
          mensagem('Palavra-passe atualizada.', true);
          render();
          return;
        }
      } catch (erro) {
        mensagem(erro.message || 'Não foi possível concluir a operação.');
        render();
      }
    }

    raiz.addEventListener('click', function (evento) {
      var botao = evento.target.closest('[data-acao]');
      if (!botao || !raiz.contains(botao)) return;
      evento.preventDefault();
      executar(botao.getAttribute('data-acao'));
    });

    render();
    raiz.__render = render;
  }

  function iniciar() {
    document.querySelectorAll('[data-seguranca]').forEach(function (el) {
      montar(el.querySelector('[data-seguranca-corpo]') || el);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }

  global.CARFSeguranca = { montar: montar };
})(window);
