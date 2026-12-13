/* CARF — autenticação local (demonstração)
   Contas de cliente e de administração guardadas no localStorage do navegador.
   - Palavras-passe derivadas com PBKDF2-SHA256 (150 000 iterações, sal por conta)
   - Verificação em dois passos opcional (TOTP, compatível com Google/ Microsoft Authenticator)
   - Códigos de recuperação de uso único
   - Sessões com expiração (12 horas)

   LIMITAÇÃO IMPORTANTE: sem servidor não existe autorização real. Qualquer pessoa com
   acesso ao navegador pode ler/altear o localStorage. Numa aplicação de produção estas
   verificações têm de correr no servidor (ex.: Supabase Auth, Better Auth, Auth.js). */
(function (global) {
  'use strict';

  var CHAVE_CONTAS = 'carf:contas';
  var CHAVE_SESSAO = 'carf:sessao';
  var CHAVE_DESAFIO = 'carf:2fa-pendente';
  var CHAVE_ADMIN_SEG = 'carf:admin-seguranca';
  var CHAVE_ADMIN_CRED = 'carf:admin-credencial';

  var CONVITE_ADMIN = 'CARF-ADMIN-2026';
  var ADMIN_PADRAO = {
    id: 'admin-principal',
    nome: 'Filipe Pereira',
    email: 'filipepereira8708311@hotmail.com',
    telefone: '+351 928 037 083',
    papel: 'admin',
    criadoEm: '2026-01-01T00:00:00.000Z'
  };

  var ITERACOES = 150000;
  var DURACAO_SESSAO = 12 * 60 * 60 * 1000;
  var DURACAO_DESAFIO = 5 * 60 * 1000;
  var MAX_TENTATIVAS = 5;
  var ALFABETO_CODIGOS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  /* ---------- utilidades ---------- */

  function normalizarEmail(email) {
    return String(email || '').trim().toLowerCase();
  }

  function hex(bytes) {
    return Array.from(new Uint8Array(bytes)).map(function (b) {
      return b.toString(16).padStart(2, '0');
    }).join('');
  }

  function bytesBase64(bytes) {
    var texto = '';
    var lista = new Uint8Array(bytes);
    for (var i = 0; i < lista.length; i += 1) texto += String.fromCharCode(lista[i]);
    return global.btoa(texto);
  }

  function base64Bytes(texto) {
    var bruto = global.atob(String(texto || ''));
    var bytes = new Uint8Array(bruto.length);
    for (var i = 0; i < bruto.length; i += 1) bytes[i] = bruto.charCodeAt(i);
    return bytes;
  }

  function aleatorio(tamanho) {
    var bytes = new Uint8Array(tamanho);
    global.crypto.getRandomValues(bytes);
    return bytes;
  }

  function iguais(a, b) {
    var x = String(a || '');
    var y = String(b || '');
    if (x.length !== y.length) return false;
    var diferenca = 0;
    for (var i = 0; i < x.length; i += 1) diferenca |= x.charCodeAt(i) ^ y.charCodeAt(i);
    return diferenca === 0;
  }

  function exigirCrypto() {
    if (!global.crypto || !global.crypto.subtle || !global.TextEncoder) {
      throw new Error('Este navegador não suporta WebCrypto. Usa um navegador atualizado.');
    }
  }

  /* ---------- palavras-passe ---------- */

  async function derivar(password, saltBase64, iteracoes) {
    exigirCrypto();
    var sal = base64Bytes(saltBase64);
    var chave = await global.crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(String(password)),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    var bits = await global.crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: sal, iterations: iteracoes || ITERACOES, hash: 'SHA-256' },
      chave,
      256
    );
    return bytesBase64(bits);
  }

  async function criarCredencial(password) {
    exigirCrypto();
    var sal = bytesBase64(aleatorio(16));
    return {
      algoritmo: 'PBKDF2-SHA256',
      iteracoes: ITERACOES,
      salt: sal,
      hash: await derivar(password, sal, ITERACOES)
    };
  }

  async function hashLegado(password) {
    exigirCrypto();
    var dados = new TextEncoder().encode('carf-salt:' + String(password));
    var buf = await global.crypto.subtle.digest('SHA-256', dados);
    return hex(buf);
  }

  async function verificarCredencial(cred, password) {
    if (!cred || !cred.hash) return false;
    if (cred.algoritmo === 'PBKDF2-SHA256' && cred.salt) {
      var calculado = await derivar(password, cred.salt, cred.iteracoes);
      return iguais(calculado, cred.hash);
    }
    return iguais(await hashLegado(password), cred.hash);
  }

  async function hashCodigoRecuperacao(segredo, codigo) {
    exigirCrypto();
    var texto = 'carf-recuperacao:' + String(segredo) + ':' + normalizarCodigo(codigo);
    var buf = await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
    return hex(buf);
  }

  /* ---------- armazenamento ---------- */

  function lerJSON(chave, alternativa) {
    try {
      var bruto = global.localStorage.getItem(chave);
      if (!bruto) return alternativa;
      var valor = JSON.parse(bruto);
      return valor == null ? alternativa : valor;
    } catch (e) {
      return alternativa;
    }
  }

  function escreverJSON(chave, valor) {
    global.localStorage.setItem(chave, JSON.stringify(valor));
  }

  function contas() {
    var lista = lerJSON(CHAVE_CONTAS, []);
    return Array.isArray(lista) ? lista : [];
  }

  function guardarContas(lista) {
    escreverJSON(CHAVE_CONTAS, lista);
  }

  function credencialAdmin() {
    return lerJSON(CHAVE_ADMIN_CRED, null);
  }

  function segurancaAdmin() {
    return lerJSON(CHAVE_ADMIN_SEG, { ativo: false });
  }

  function contaPorId(id, papel) {
    if (!id) return null;
    if (id === ADMIN_PADRAO.id) return ADMIN_PADRAO;
    var encontrada = contas().find(function (c) { return c.id === id; });
    if (encontrada && papel && encontrada.papel !== papel) return null;
    return encontrada || null;
  }

  function segurancaDe(conta) {
    if (!conta) return null;
    if (conta.id === ADMIN_PADRAO.id) {
      var seg = segurancaAdmin();
      return seg && seg.ativo ? seg : null;
    }
    return conta.doisFatores && conta.doisFatores.ativo ? conta.doisFatores : null;
  }

  function guardarSeguranca(conta, seg) {
    if (conta.id === ADMIN_PADRAO.id) {
      escreverJSON(CHAVE_ADMIN_SEG, seg);
      return;
    }
    var lista = contas();
    var idx = lista.findIndex(function (c) { return c.id === conta.id; });
    if (idx < 0) throw new Error('Conta não encontrada.');
    lista[idx].doisFatores = seg;
    guardarContas(lista);
  }

  function contaPublica(c) {
    if (!c) return null;
    return {
      id: c.id,
      nome: c.nome,
      email: c.email,
      telefone: c.telefone || '',
      papel: c.papel || 'cliente',
      criadoEm: c.criadoEm,
      doisFatores: !!segurancaDe(c)
    };
  }

  /* ---------- sessão ---------- */

  function guardarSessao(conta) {
    var pub = contaPublica(conta);
    pub.criadaEm = new Date().toISOString();
    pub.expiraEm = new Date(Date.now() + DURACAO_SESSAO).toISOString();
    escreverJSON(CHAVE_SESSAO, pub);
    return pub;
  }

  function atual() {
    var sessao = lerJSON(CHAVE_SESSAO, null);
    if (!sessao || !sessao.id) return null;
    if (sessao.expiraEm && Date.now() > Date.parse(sessao.expiraEm)) {
      global.localStorage.removeItem(CHAVE_SESSAO);
      return null;
    }
    return sessao;
  }

  function sair() {
    global.localStorage.removeItem(CHAVE_SESSAO);
  }

  function exigir(papel, urlRedirect) {
    var u = atual();
    if (!u || (papel && u.papel !== papel)) {
      var destino = urlRedirect || (papel === 'admin' ? 'admin/login.html' : 'login.html');
      if (global.location) global.location.href = destino;
      return null;
    }
    return u;
  }

  function refrescarSessao(conta) {
    var sessao = atual();
    if (!sessao || sessao.id !== conta.id) return sessao;
    var pub = contaPublica(conta);
    pub.criadaEm = sessao.criadaEm;
    pub.expiraEm = sessao.expiraEm;
    escreverJSON(CHAVE_SESSAO, pub);
    return pub;
  }

  /* ---------- desafio de dois passos ---------- */

  function criarDesafio(conta, papel) {
    var desafio = {
      id: conta.id,
      papel: papel,
      email: conta.email,
      nome: conta.nome,
      tentativas: 0,
      criadoEm: new Date().toISOString(),
      expiraEm: new Date(Date.now() + DURACAO_DESAFIO).toISOString()
    };
    escreverJSON(CHAVE_DESAFIO, desafio);
    return desafio;
  }

  function desafioPendente() {
    var desafio = lerJSON(CHAVE_DESAFIO, null);
    if (!desafio || !desafio.id) return null;
    if (desafio.expiraEm && Date.now() > Date.parse(desafio.expiraEm)) {
      global.localStorage.removeItem(CHAVE_DESAFIO);
      return null;
    }
    return desafio;
  }

  function cancelarDesafio() {
    global.localStorage.removeItem(CHAVE_DESAFIO);
  }

  function normalizarCodigo(codigo) {
    return String(codigo || '').replace(/[^0-9a-zA-Z]/g, '').toUpperCase();
  }

  async function verificarSegundoFator(seg, codigo) {
    if (!seg || !seg.ativo) return true;
    var limpo = normalizarCodigo(codigo);
    if (!limpo) return false;

    if (/^\d{6}$/.test(limpo)) {
      if (await global.CARFTotp.verificar(seg.segredo, limpo)) return true;
    }

    if (limpo.length >= 8) {
      var calculado = await hashCodigoRecuperacao(seg.segredo, limpo);
      var lista = Array.isArray(seg.codigos) ? seg.codigos : [];
      var posicao = lista.findIndex(function (item) {
        return !item.usadoEm && iguais(item.hash, calculado);
      });
      if (posicao >= 0) {
        lista[posicao].usadoEm = new Date().toISOString();
        seg.codigos = lista;
        return true;
      }
    }
    return false;
  }

  /* ---------- entrada / registo ---------- */

  async function entrar(dados) {
    dados = dados || {};
    var identificador = normalizarEmail(dados.email || dados.utilizador);
    var password = String(dados.password || '');
    var papel = dados.papel === 'admin' ? 'admin' : 'cliente';

    if (!identificador) throw new Error('Indica o teu email.');
    if (!password) throw new Error('Indica a tua palavra-passe.');

    var conta = null;
    var lista = contas();

    if (papel === 'admin' && (identificador === ADMIN_PADRAO.email || identificador === 'admin')) {
      var cred = credencialAdmin();
      var valida = cred ? await verificarCredencial(cred, password) : password === 'admin';
      if (valida) conta = ADMIN_PADRAO;
    }

    if (!conta) {
      var encontrada = lista.find(function (c) { return c.email === identificador; });
      if (!encontrada) throw new Error('Email ou palavra-passe incorretos.');
      if (encontrada.papel !== papel) {
        throw new Error(papel === 'admin'
          ? 'Esta conta não tem permissões de administrador.'
          : 'Esta conta é de administrador. Usa o acesso de administração.');
      }

      var credencial = encontrada.senha || { hash: encontrada.passwordHash };
      if (!(await verificarCredencial(credencial, password))) {
        throw new Error('Email ou palavra-passe incorretos.');
      }

      if (!encontrada.senha && encontrada.passwordHash) {
        encontrada.senha = await criarCredencial(password);
        delete encontrada.passwordHash;
        guardarContas(lista);
      }

      conta = encontrada;
    }

    if (segurancaDe(conta)) {
      criarDesafio(conta, papel);
      return { mfa: true, papel: papel, conta: contaPublica(conta) };
    }

    return guardarSessao(conta);
  }

  async function confirmarDesafio(codigo) {
    var desafio = desafioPendente();
    if (!desafio) throw new Error('A verificação expirou. Inicia sessão novamente.');

    var conta = contaPorId(desafio.id, desafio.papel);
    if (!conta) {
      cancelarDesafio();
      throw new Error('Conta não encontrada.');
    }

    var seg = segurancaDe(conta);
    if (!seg) {
      cancelarDesafio();
      return guardarSessao(conta);
    }

    if (await verificarSegundoFator(seg, codigo)) {
      if (conta.id !== ADMIN_PADRAO.id) {
        var lista = contas();
        var idx = lista.findIndex(function (c) { return c.id === conta.id; });
        if (idx >= 0) {
          lista[idx].doisFatores = conta.doisFatores;
          guardarContas(lista);
        }
      } else {
        guardarSeguranca(conta, seg);
      }
      cancelarDesafio();
      return guardarSessao(conta);
    }

    desafio.tentativas = (desafio.tentativas || 0) + 1;
    if (desafio.tentativas >= MAX_TENTATIVAS) {
      cancelarDesafio();
      throw new Error('Demasiadas tentativas. Por segurança, inicia sessão novamente.');
    }
    escreverJSON(CHAVE_DESAFIO, desafio);
    throw new Error('Código inválido. Tentativas restantes: ' + (MAX_TENTATIVAS - desafio.tentativas) + '.');
  }

  async function registar(dados) {
    dados = dados || {};
    var nome = String(dados.nome || '').trim();
    var email = normalizarEmail(dados.email);
    var telefone = String(dados.telefone || '').trim();
    var password = String(dados.password || '');
    var papel = dados.papel === 'admin' ? 'admin' : 'cliente';

    if (nome.length < 2) throw new Error('Indica o teu nome (mínimo 2 caracteres).');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Email inválido.');
    if (password.length < 8) throw new Error('A palavra-passe deve ter pelo menos 8 caracteres.');

    if (papel === 'admin') {
      var convite = String(dados.convite || '').trim();
      if (convite !== CONVITE_ADMIN) {
        throw new Error('Código de convite de administração inválido.');
      }
    }

    var lista = contas();
    if (email === ADMIN_PADRAO.email || lista.some(function (c) { return c.email === email; })) {
      throw new Error('Já existe uma conta registada com este email.');
    }

    var nova = {
      id: 'usr-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      nome: nome,
      email: email,
      telefone: telefone,
      papel: papel,
      senha: await criarCredencial(password),
      doisFatores: { ativo: false },
      criadoEm: new Date().toISOString()
    };

    lista.push(nova);
    guardarContas(lista);
    return guardarSessao(nova);
  }

  async function recuperar(dados) {
    dados = dados || {};
    var email = normalizarEmail(dados.email);
    var password = String(dados.password || '');
    var papelEsperado = dados.papel === 'admin' ? 'admin' : 'cliente';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Email inválido.');
    if (password.length < 8) throw new Error('A nova palavra-passe deve ter pelo menos 8 caracteres.');
    if (email === ADMIN_PADRAO.email) throw new Error('A conta do administrador principal não pode ser redefinida por aqui.');

    var lista = contas();
    var idx = lista.findIndex(function (c) { return c.email === email; });
    if (idx === -1) throw new Error('Não existe nenhuma conta registada com este email.');

    if (lista[idx].papel !== papelEsperado) {
      throw new Error(papelEsperado === 'admin'
        ? 'Esta conta não é de administrador.'
        : 'Esta conta é de administrador. Usa a área de administração.');
    }

    if (segurancaDe(lista[idx])) {
      var codigo = dados.codigo;
      if (!normalizarCodigo(codigo)) {
        throw new Error('Esta conta tem verificação em dois passos. Indica o código da app autenticadora ou um código de recuperação.');
      }
      if (!(await verificarSegundoFator(segurancaDe(lista[idx]), codigo))) {
        throw new Error('Código de verificação inválido.');
      }
    }

    lista[idx].senha = await criarCredencial(password);
    lista[idx].doisFatores = lista[idx].doisFatores || { ativo: false };
    delete lista[idx].passwordHash;
    guardarContas(lista);
    return contaPublica(lista[idx]);
  }

  /* ---------- gestão de contas ---------- */

  function listarContas() {
    var lista = contas().map(contaPublica);
    return [contaPublica(ADMIN_PADRAO)].concat(lista);
  }

  function removerConta(id) {
    if (id === ADMIN_PADRAO.id) throw new Error('Não é possível remover o administrador principal.');
    guardarContas(contas().filter(function (c) { return c.id !== id; }));
    var u = atual();
    if (u && u.id === id) sair();
  }

  /* ---------- segurança da conta (2FA / palavra-passe) ---------- */

  function contaDaSessao() {
    var sessao = atual();
    if (!sessao) throw new Error('Sessão expirada. Inicia sessão novamente.');
    var conta = contaPorId(sessao.id, sessao.papel);
    if (!conta) throw new Error('Conta não encontrada.');
    return conta;
  }

  async function confirmarIdentidade(dados) {
    dados = dados || {};
    var conta = contaDaSessao();
    var password = String(dados.password || '');
    var cred = conta.id === ADMIN_PADRAO.id
      ? (credencialAdmin() || { hash: 'admin' })
      : (conta.senha || { hash: conta.passwordHash });
    var valida = conta.id === ADMIN_PADRAO.id && !credencialAdmin()
      ? password === 'admin'
      : await verificarCredencial(cred, password);
    if (!valida) throw new Error('Palavra-passe incorreta.');

    var seg = segurancaDe(conta);
    if (seg) {
      if (!(await verificarSegundoFator(seg, dados.codigo))) {
        throw new Error('Indica um código válido da app autenticadora ou um código de recuperação.');
      }
      guardarSeguranca(conta, seg);
    }
    return conta;
  }

  function estado2FA() {
    var conta = contaDaSessao();
    var seg = segurancaDe(conta);
    if (!seg) return { ativo: false, codigosRestantes: 0, totalCodigos: 0 };
    var codigos = Array.isArray(seg.codigos) ? seg.codigos : [];
    return {
      ativo: true,
      criadoEm: seg.criadoEm,
      totalCodigos: codigos.length,
      codigosRestantes: codigos.filter(function (c) { return !c.usadoEm; }).length
    };
  }

  function novoCodigoRecuperacao() {
    var bruto = '';
    for (var i = 0; i < 8; i += 1) {
      bruto += ALFABETO_CODIGOS[Math.floor(Math.random() * ALFABETO_CODIGOS.length)];
    }
    return bruto.slice(0, 4) + '-' + bruto.slice(4);
  }

  async function gerarCodigos(segredo, quantidade) {
    var lista = [];
    for (var i = 0; i < (quantidade || 10); i += 1) {
      var codigo = novoCodigoRecuperacao();
      lista.push({ codigo: codigo, hash: await hashCodigoRecuperacao(segredo, codigo) });
    }
    return lista;
  }

  async function ativar2FA(dados) {
    dados = dados || {};
    var conta = contaDaSessao();
    if (segurancaDe(conta)) throw new Error('A verificação em dois passos já está ativa.');

    var segredo = dados.segredo || global.CARFTotp.segredoAleatorio();
    if (!(await global.CARFTotp.verificar(segredo, dados.codigo))) {
      throw new Error('O código não corresponde. Confirma a hora do dispositivo e tenta novamente.');
    }

    var codigos = await gerarCodigos(segredo, 10);
    var seg = {
      ativo: true,
      segredo: segredo,
      criadoEm: new Date().toISOString(),
      codigos: codigos.map(function (c) { return { hash: c.hash, usadoEm: null }; })
    };
    guardarSeguranca(conta, seg);
    refrescarSessao(conta);
    return { codigos: codigos.map(function (c) { return c.codigo; }) };
  }

  async function regenerarCodigos(dados) {
    var conta = await confirmarIdentidade(dados);
    var seg = segurancaDe(conta);
    if (!seg) throw new Error('A verificação em dois passos não está ativa.');
    var codigos = await gerarCodigos(seg.segredo, 10);
    seg.codigos = codigos.map(function (c) { return { hash: c.hash, usadoEm: null }; });
    guardarSeguranca(conta, seg);
    return { codigos: codigos.map(function (c) { return c.codigo; }) };
  }

  async function desativar2FA(dados) {
    var conta = await confirmarIdentidade(dados);
    if (!segurancaDe(conta)) throw new Error('A verificação em dois passos não está ativa.');
    guardarSeguranca(conta, { ativo: false });
    refrescarSessao(conta);
    return true;
  }

  async function alterarPassword(dados) {
    dados = dados || {};
    var conta = contaDaSessao();
    var atualTexto = String(dados.atual || '');
    var nova = String(dados.nova || '');
    if (nova.length < 8) throw new Error('A nova palavra-passe deve ter pelo menos 8 caracteres.');
    if (nova === atualTexto) throw new Error('A nova palavra-passe tem de ser diferente da atual.');

    var cred = conta.id === ADMIN_PADRAO.id
      ? (credencialAdmin() || { hash: 'admin' })
      : (conta.senha || { hash: conta.passwordHash });
    var valida = conta.id === ADMIN_PADRAO.id && !credencialAdmin()
      ? atualTexto === 'admin'
      : await verificarCredencial(cred, atualTexto);
    if (!valida) throw new Error('A palavra-passe atual está incorreta.');

    var novo = await criarCredencial(nova);
    if (conta.id === ADMIN_PADRAO.id) {
      escreverJSON(CHAVE_ADMIN_CRED, novo);
    } else {
      var lista = contas();
      var idx = lista.findIndex(function (c) { return c.id === conta.id; });
      if (idx < 0) throw new Error('Conta não encontrada.');
      lista[idx].senha = novo;
      delete lista[idx].passwordHash;
      guardarContas(lista);
    }
    return true;
  }

  global.CARFAuth = {
    CONVITE_ADMIN: CONVITE_ADMIN,
    ADMIN_PADRAO: ADMIN_PADRAO,
    DURACAO_SESSAO: DURACAO_SESSAO,
    registar: registar,
    entrar: entrar,
    confirmarDesafio: confirmarDesafio,
    desafioPendente: desafioPendente,
    cancelarDesafio: cancelarDesafio,
    recuperar: recuperar,
    sair: sair,
    atual: atual,
    exigir: exigir,
    confirmarIdentidade: confirmarIdentidade,
    listarContas: listarContas,
    removerConta: removerConta,
    estado2FA: estado2FA,
    ativar2FA: ativar2FA,
    desativar2FA: desativar2FA,
    regenerarCodigos: regenerarCodigos,
    alterarPassword: alterarPassword,
    contaDaSessao: contaDaSessao
  };
})(window);
