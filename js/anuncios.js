/* CARF — anúncios de automóveis (metadados em localStorage, fotos em IndexedDB)
   Modelo de dados:
   { id, titulo, modelo, ano, km, preco, distrito, descricao, estado,
     fotos: [{ id, tipo, nome }], autorNome, autorEmail, criadoEm, atualizadoEm } */
(function (global) {
  "use strict";

  var CHAVE = "carf:anuncios";

  var MODELOS = ["CARF ONE", "CARF ATLÂNTICO", "CARF MINHO", "Outro elétrico"];

  var DISTRITOS = [
    "Aveiro", "Beja", "Braga", "Bragança", "Castelo Branco", "Coimbra", "Évora", "Faro",
    "Guarda", "Leiria", "Lisboa", "Portalegre", "Porto", "Santarém", "Setúbal",
    "Viana do Castelo", "Vila Real", "Viseu", "Açores", "Madeira"
  ];

  var ESTADOS = ["publicado", "reservado", "vendido"];

  function ler() {
    try {
      var lista = JSON.parse(localStorage.getItem(CHAVE) || "[]");
      return Array.isArray(lista) ? lista : [];
    } catch (e) { return []; }
  }

  function escrever(lista) {
    localStorage.setItem(CHAVE, JSON.stringify(lista));
  }

  function novoId() {
    return "a_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function agora() { return new Date().toISOString(); }

  function limparTexto(valor, maximo) {
    return String(valor == null ? "" : valor).trim().slice(0, maximo || 4000);
  }

  function numero(valor) {
    var n = Number(String(valor == null ? "" : valor).replace(/[^\d.-]/g, ""));
    return isFinite(n) ? n : 0;
  }

  function normalizar(dados) {
    return {
      titulo: limparTexto(dados.titulo, 90),
      modelo: MODELOS.indexOf(dados.modelo) >= 0 ? dados.modelo : MODELOS[0],
      ano: Math.min(2030, Math.max(1990, Math.round(numero(dados.ano)) || new Date().getFullYear())),
      km: Math.min(900000, Math.max(0, Math.round(numero(dados.km)))),
      preco: Math.min(2000000, Math.max(0, Math.round(numero(dados.preco)))),
      distrito: DISTRITOS.indexOf(dados.distrito) >= 0 ? dados.distrito : "Santarém",
      descricao: limparTexto(dados.descricao, 1600),
      estado: ESTADOS.indexOf(dados.estado) >= 0 ? dados.estado : "publicado"
    };
  }

  function listar() {
    return ler().slice().sort(function (a, b) {
      return String(b.criadoEm || "").localeCompare(String(a.criadoEm || ""));
    });
  }

  function publicados() {
    return listar().filter(function (a) { return a.estado !== "removido"; });
  }

  function obter(id) {
    return ler().find(function (a) { return a.id === id; }) || null;
  }

  function doAutor(email) {
    var e = String(email || "").toLowerCase();
    return publicados().filter(function (a) { return String(a.autorEmail || "").toLowerCase() === e; });
  }

  function validar(dados) {
    if (!dados.titulo || dados.titulo.length < 4) return "Escreve um título com pelo menos 4 caracteres.";
    if (!dados.preco || dados.preco < 100) return "Indica um preço válido (mínimo 100 €).";
    if (dados.ano < 1990 || dados.ano > 2030) return "Indica um ano entre 1990 e 2030.";
    return "";
  }

  function criar(dados, conta, fotos) {
    var limpos = normalizar(dados);
    var erro = validar(limpos);
    if (erro) throw new Error(erro);
    var lista = ler();
    var anuncio = {
      id: novoId(),
      titulo: limpos.titulo,
      modelo: limpos.modelo,
      ano: limpos.ano,
      km: limpos.km,
      preco: limpos.preco,
      distrito: limpos.distrito,
      descricao: limpos.descricao,
      estado: limpos.estado,
      fotos: (fotos || []).slice(0, 8),
      autorNome: conta && conta.nome ? conta.nome : "Cliente CARF",
      autorEmail: conta && conta.email ? String(conta.email).toLowerCase() : "",
      criadoEm: agora(),
      atualizadoEm: agora()
    };
    lista.push(anuncio);
    escrever(lista);
    return anuncio;
  }

  function atualizar(id, dados, fotos) {
    var lista = ler();
    var item = lista.find(function (a) { return a.id === id; });
    if (!item) throw new Error("Anúncio não encontrado.");
    var limpos = normalizar(dados);
    var erro = validar(limpos);
    if (erro) throw new Error(erro);
    item.titulo = limpos.titulo;
    item.modelo = limpos.modelo;
    item.ano = limpos.ano;
    item.km = limpos.km;
    item.preco = limpos.preco;
    item.distrito = limpos.distrito;
    item.descricao = limpos.descricao;
    item.estado = limpos.estado;
    if (fotos) item.fotos = fotos.slice(0, 8);
    item.atualizadoEm = agora();
    escrever(lista);
    return item;
  }

  function mudarEstado(id, estado) {
    if (ESTADOS.indexOf(estado) < 0) throw new Error("Estado inválido.");
    var lista = ler();
    var item = lista.find(function (a) { return a.id === id; });
    if (!item) throw new Error("Anúncio não encontrado.");
    item.estado = estado;
    item.atualizadoEm = agora();
    escrever(lista);
    return item;
  }

  function remover(id) {
    var lista = ler();
    var item = lista.find(function (a) { return a.id === id; });
    escrever(lista.filter(function (a) { return a.id !== id; }));
    if (item && global.CARFFotos) {
      return global.CARFFotos.apagarVarias((item.fotos || []).map(function (f) { return f.id; }));
    }
    return Promise.resolve();
  }

  function euro(valor) {
    return new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(valor || 0);
  }

  function km(valor) {
    return new Intl.NumberFormat("pt-PT").format(valor || 0) + " km";
  }

  /* As fotos podem ser ficheiros locais (src, exemplos) ou blobs em IndexedDB (id). */
  function fotoUrl(foto) {
    if (!foto) return Promise.resolve(null);
    if (foto.src) return Promise.resolve(foto.src);
    return global.CARFFotos ? global.CARFFotos.url(foto.id) : Promise.resolve(null);
  }

  /* Exemplos iniciais para a página não nascer vazia. */
  function semear() {
    if (localStorage.getItem(CHAVE) !== null) return;
    var base = {
      autorNome: "CARF Stand",
      autorEmail: "filipepereira8708311@hotmail.com",
      estado: "publicado",
      exemplo: true
    };
    function capa(src) {
      return [{ src: src, tipo: "image/svg+xml", nome: src.split("/").pop() }];
    }
    var exemplos = [
      Object.assign({}, base, {
        id: novoId(), criadoEm: "2026-11-28T10:15:00.000Z", atualizadoEm: "2026-11-28T10:15:00.000Z",
        titulo: "CARF ONE 450 kW — como novo, poucos km",
        modelo: "CARF ONE", ano: 2025, km: 8400, preco: 49900, distrito: "Santarém",
        fotos: capa("img/anuncios/exemplo-one.svg"),
        descricao: "Berlina CARF ONE em estado impecável, sempre em garagem. Autonomia de 640 km e carregamento rápido 800 V. Revisão feita na CARF STAND e garantia de fábrica até 2029. Aceita-se retoma."
      }),
      Object.assign({}, base, {
        id: novoId(), criadoEm: "2026-11-20T09:00:00.000Z", atualizadoEm: "2026-11-20T09:00:00.000Z",
        titulo: "CARF ATLÂNTICO — SUV familiar, 7 lugares",
        modelo: "CARF ATLÂNTICO", ano: 2024, km: 21800, preco: 56400, distrito: "Lisboa",
        fotos: capa("img/anuncios/exemplo-atlantico.svg"),
        descricao: "SUV ATLÂNTICO com pack família, teto panorâmico e interior em pele clara. 590 km de autonomia. Pneus novos e inspeção válida. Possibilidade de test drive na CARF STAND (FLDA), em Pontével."
      }),
      Object.assign({}, base, {
        id: novoId(), criadoEm: "2026-11-12T16:40:00.000Z", atualizadoEm: "2026-11-12T16:40:00.000Z",
        titulo: "CARF MINHO — citadino económico",
        modelo: "CARF MINHO", ano: 2025, km: 5400, preco: 27400, distrito: "Porto",
        fotos: capa("img/anuncios/exemplo-minho.svg"),
        descricao: "Citadino elétrico ideal para cidade: 420 km de autonomia, 170 kW e custos de utilização baixos. Único dono, sem acidentes. Entrega em todo o país."
      })
    ];
    escrever(exemplos);
  }

  global.CARFAnuncios = {
    MODELOS: MODELOS,
    DISTRITOS: DISTRITOS,
    ESTADOS: ESTADOS,
    semear: semear,
    listar: listar,
    publicados: publicados,
    obter: obter,
    doAutor: doAutor,
    criar: criar,
    atualizar: atualizar,
    mudarEstado: mudarEstado,
    remover: remover,
    euro: euro,
    km: km,
    fotoUrl: fotoUrl
  };
})(window);
