/* CARF — reserva de veículo (simulação, sem servidor) */
(function () {
  "use strict";

  var CHAVE_CONFIG = "carf:config";
  var CHAVE_RESERVAS = "carf:reservas";

  var MODELOS = {
    one: { nome: "CARF ONE", preco: 54900, imagem: "img/carf-one.svg" },
    atlantico: { nome: "CARF ATLÂNTICO", preco: 62400, imagem: "img/carf-atlantico.svg" },
    minho: { nome: "CARF MINHO", preco: 29900, imagem: "img/carf-minho.svg" }
  };

  var euros = new Intl.NumberFormat("pt-PT", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0
  });

  var formulario = document.getElementById("form-reserva");
  if (!formulario) return;

  var campos = {
    nome: document.getElementById("nome"),
    email: document.getElementById("email"),
    telefone: document.getElementById("telefone"),
    distrito: document.getElementById("distrito"),
    modelo: document.getElementById("modelo"),
    entrega: document.getElementById("entrega"),
    observacoes: document.getElementById("observacoes"),
    termos: document.getElementById("termos")
  };

  var config = null;

  function lerConfig() {
    try {
      var dados = JSON.parse(localStorage.getItem(CHAVE_CONFIG) || "null");
      if (dados && MODELOS[dados.modelo]) return dados;
    } catch (erro) {
      console.warn("Configuração inválida no armazenamento local.", erro);
    }
    return null;
  }

  function mostrarConfig() {
    var caixa = document.getElementById("resumo-config");
    var imagem = document.getElementById("carro-reserva");
    var nome = document.getElementById("reserva-modelo");
    var preco = document.getElementById("reserva-preco");
    var modeloAtual = MODELOS[campos.modelo.value] || MODELOS.one;

    if (imagem) imagem.setAttribute("src", modeloAtual.imagem);
    if (nome) nome.textContent = modeloAtual.nome;
    if (preco) preco.textContent = "desde " + euros.format(modeloAtual.preco);

    if (!config || !caixa) {
      if (caixa) caixa.hidden = true;
      return;
    }

    var partes = [];
    if (config.cor) partes.push("cor " + config.cor);
    if (config.jantes) partes.push("jantes " + config.jantes);
    if (config.interior) partes.push("interior " + config.interior);
    if (config.pack && config.pack !== "nenhum") partes.push("pack " + config.pack);

    caixa.hidden = false;
    caixa.textContent = "Configuração guardada: " + MODELOS[config.modelo].nome +
      (partes.length ? " · " + partes.join(" · ") : "") + ". Podes ajustá-la no configurador.";
  }

  function validar() {
    var erros = {};
    var nome = campos.nome.value.trim();
    var email = campos.email.value.trim();
    var telefone = campos.telefone.value.replace(/[\s.-]/g, "");

    if (nome.length < 3) erros.nome = "Indica o nome completo.";
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) erros.email = "Email inválido.";
    if (!/^(?:2\d{8}|9\d{8}|00351\d{9})$/.test(telefone)) erros.telefone = "Número português com 9 dígitos.";
    if (!campos.distrito.value) erros.distrito = "Escolhe o distrito.";
    if (!campos.termos.checked) erros.termos = "É necessário aceitar para continuar.";

    document.querySelectorAll("[data-erro]").forEach(function (el) {
      var chave = el.dataset.erro;
      el.textContent = erros[chave] || "";
      var campo = el.closest(".campo");
      if (campo) campo.classList.toggle("invalido", Boolean(erros[chave]));
    });

    return Object.keys(erros).length === 0;
  }

  function guardarReserva(dados) {
    var lista = [];
    try {
      lista = JSON.parse(localStorage.getItem(CHAVE_RESERVAS) || "[]");
      if (!Array.isArray(lista)) lista = [];
    } catch (erro) {
      lista = [];
    }
    lista.push(dados);
    try {
      localStorage.setItem(CHAVE_RESERVAS, JSON.stringify(lista));
    } catch (erro) {
      console.warn("Não foi possível guardar a reserva localmente.", erro);
    }
    return lista.length;
  }

  formulario.addEventListener("submit", function (evento) {
    evento.preventDefault();
    if (!validar()) {
      var primeiroErro = formulario.querySelector(".campo.invalido input, .campo.invalido select");
      if (primeiroErro) primeiroErro.focus();
      return;
    }

    var modelo = MODELOS[campos.modelo.value] || MODELOS.one;
    var reserva = {
      id: "R" + Date.now().toString(36).toUpperCase(),
      criadaEm: new Date().toISOString(),
      estado: "pendente",
      nome: campos.nome.value.trim(),
      email: campos.email.value.trim(),
      telefone: campos.telefone.value.trim(),
      distrito: campos.distrito.value,
      modelo: modelo.nome,
      entrega: campos.entrega.value || "a confirmar",
      observacoes: campos.observacoes.value.trim(),
      configuracao: config
    };

    guardarReserva(reserva);

    var sucesso = document.getElementById("sucesso");
    var texto = document.getElementById("sucesso-texto");
    if (texto) {
      texto.textContent = "Obrigado, " + reserva.nome.split(" ")[0] +
        ". Registámos o interesse no " + reserva.modelo + " (referência " + reserva.id +
        ") para entrega em " + reserva.entrega + ". Receberás um email de confirmação em " + reserva.email + ".";
    }
    if (sucesso) {
      sucesso.hidden = false;
      sucesso.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    formulario.querySelector("button[type=submit]").disabled = true;
    formulario.querySelector("button[type=submit]").textContent = "Reserva registada ✓";
  });

  campos.modelo.addEventListener("change", mostrarConfig);
  mostrarConfig();

  var pedido = new URLSearchParams(window.location.search).get("modelo");
  if (pedido && MODELOS[pedido]) {
    campos.modelo.value = pedido;
    mostrarConfig();
  }
})();
