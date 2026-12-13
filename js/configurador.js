/* CARF — configurador de veículo */
(function () {
  "use strict";

  var CHAVE = "carf:config";

  var MODELOS = {
    one: {
      nome: "CARF ONE",
      tipo: "Berlina",
      preco: 54900,
      imagem: "img/carf-one.svg",
      autonomia: "640 km"
    },
    atlantico: {
      nome: "CARF ATLÂNTICO",
      tipo: "SUV",
      preco: 62400,
      imagem: "img/carf-atlantico.svg",
      autonomia: "590 km"
    },
    minho: {
      nome: "CARF MINHO",
      tipo: "Citadino",
      preco: 29900,
      imagem: "img/carf-minho.svg",
      autonomia: "420 km"
    }
  };

  var CORES = [
    { id: "branco", nome: "Branco Neve", hex: "#e9e7e2", preco: 0 },
    { id: "cinza", nome: "Cinza Granito", hex: "#6b7076", preco: 900 },
    { id: "preto", nome: "Preto Vulcano", hex: "#14161a", preco: 900 },
    { id: "azul", nome: "Azul Atlântico", hex: "#24405c", preco: 1200 },
    { id: "cobre", nome: "Cobre Douro", hex: "#a8672f", preco: 1500 }
  ];

  var JANTES = [
    { id: "aero", nome: '19" Aero', preco: 0 },
    { id: "vector", nome: '20" Vector', preco: 1200 },
    { id: "forja", nome: '21" Forja', preco: 2400 }
  ];

  var INTERIORES = [
    { id: "sargaco", nome: "Tecido Sargaço", preco: 0 },
    { id: "cortica", nome: "Pele vegana Cortiça", preco: 1800 },
    { id: "nappa", nome: "Nappa Douro", preco: 3200 }
  ];

  var PACKS = [
    { id: "nenhum", nome: "Sem pack", preco: 0 },
    { id: "assist", nome: "CARF Assist", preco: 3500 },
    { id: "pro", nome: "CARF Assist Pro", preco: 5900 }
  ];

  var estado = {
    modelo: "one",
    cor: "branco",
    jantes: "aero",
    interior: "sargaco",
    pack: "nenhum"
  };

  var euros = new Intl.NumberFormat("pt-PT", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0
  });

  function procurar(lista, id) {
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].id === id) return lista[i];
    }
    return lista[0];
  }

  function precoTotal() {
    return MODELOS[estado.modelo].preco +
      procurar(CORES, estado.cor).preco +
      procurar(JANTES, estado.jantes).preco +
      procurar(INTERIORES, estado.interior).preco +
      procurar(PACKS, estado.pack).preco;
  }

  function carregar() {
    try {
      var guardado = JSON.parse(localStorage.getItem(CHAVE) || "{}");
      if (guardado.modelo && MODELOS[guardado.modelo]) estado.modelo = guardado.modelo;
      if (guardado.cor) estado.cor = guardado.cor;
      if (guardado.jantes) estado.jantes = guardado.jantes;
      if (guardado.interior) estado.interior = guardado.interior;
      if (guardado.pack) estado.pack = guardado.pack;
    } catch (erro) {
      console.warn("Configuração guardada inválida, a usar os valores padrão.", erro);
    }

    var parametro = new URLSearchParams(window.location.search).get("modelo");
    if (parametro && MODELOS[parametro]) estado.modelo = parametro;
  }

  function guardar() {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(estado));
    } catch (erro) {
      console.warn("Não foi possível guardar a configuração.", erro);
    }
  }

  function criarOpcao(grupo, opcao, chave, comCor) {
    var botao = document.createElement("button");
    botao.type = "button";
    botao.className = "azulejo";
    botao.dataset.id = opcao.id;
    botao.setAttribute("aria-pressed", String(estado[chave] === opcao.id));

    if (comCor) {
      var amostra = document.createElement("span");
      amostra.className = "azulejo__cor";
      amostra.style.background = opcao.hex;
      amostra.setAttribute("aria-hidden", "true");
      botao.appendChild(amostra);
    }

    var texto = document.createElement("span");
    texto.textContent = opcao.nome;
    botao.appendChild(texto);

    if (opcao.preco > 0) {
      var extra = document.createElement("small");
      extra.textContent = "+ " + euros.format(opcao.preco);
      botao.appendChild(extra);
    }

    botao.addEventListener("click", function () {
      estado[chave] = opcao.id;
      grupo.querySelectorAll(".azulejo").forEach(function (outro) {
        outro.setAttribute("aria-pressed", String(outro.dataset.id === opcao.id));
      });
      atualizar();
    });

    return botao;
  }

  function desenharGrupo(idContentor, lista, chave, comCor) {
    var contentor = document.getElementById(idContentor);
    if (!contentor) return;
    contentor.textContent = "";
    lista.forEach(function (opcao) {
      contentor.appendChild(criarOpcao(contentor, opcao, chave, comCor));
    });
  }

  function atualizar() {
    var modelo = MODELOS[estado.modelo];
    var cor = procurar(CORES, estado.cor);
    var jantes = procurar(JANTES, estado.jantes);
    var interior = procurar(INTERIORES, estado.interior);
    var pack = procurar(PACKS, estado.pack);

    var imagem = document.getElementById("carro-preview");
    if (imagem) {
      if (imagem.getAttribute("src") !== modelo.imagem) imagem.setAttribute("src", modelo.imagem);
      imagem.setAttribute("alt", "Pré-visualização do " + modelo.nome);
    }

    var palco = document.getElementById("palco");
    if (palco) palco.style.setProperty("--cor", cor.hex);

    var nomeModelo = document.getElementById("nome-modelo");
    if (nomeModelo) nomeModelo.textContent = modelo.nome;
    var tipoModelo = document.getElementById("tipo-modelo");
    if (tipoModelo) tipoModelo.textContent = modelo.tipo + " · " + modelo.autonomia;

    var totais = {
      "modelo-preco": modelo.preco,
      "cor-preco": cor.preco,
      "jantes-preco": jantes.preco,
      "interior-preco": interior.preco,
      "pack-preco": pack.preco
    };
    Object.keys(totais).forEach(function (id) {
      var alvo = document.getElementById(id);
      if (!alvo) return;
      alvo.textContent = totais[id] > 0 ? "+ " + euros.format(totais[id]) : "incluído";
    });

    var resumos = {
      "resumo-modelo": modelo.nome,
      "resumo-cor": cor.nome,
      "resumo-jantes": jantes.nome,
      "resumo-interior": interior.nome,
      "resumo-pack": pack.nome
    };
    Object.keys(resumos).forEach(function (id) {
      var alvo = document.getElementById(id);
      if (alvo) alvo.textContent = resumos[id];
    });

    var total = document.getElementById("resumo-total");
    if (total) total.textContent = euros.format(precoTotal());

    guardar();
  }

  function iniciar() {
    if (!document.getElementById("form-config")) return;

    carregar();
    desenharGrupo("opcoes-modelo", Object.keys(MODELOS).map(function (id) {
      return { id: id, nome: MODELOS[id].nome, preco: 0 };
    }), "modelo", false);
    desenharGrupo("opcoes-cor", CORES, "cor", true);
    desenharGrupo("opcoes-jantes", JANTES, "jantes", false);
    desenharGrupo("opcoes-interior", INTERIORES, "interior", false);
    desenharGrupo("opcoes-pack", PACKS, "pack", false);

    atualizar();

    var formulario = document.getElementById("form-config");
    formulario.addEventListener("submit", function (evento) {
      evento.preventDefault();
      guardar();
      window.location.href = "reservar.html?do=config";
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", iniciar);
  } else {
    iniciar();
  }
})();
