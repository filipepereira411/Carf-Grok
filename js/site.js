/* CARF — comportamento comum a todas as páginas */
(function () {
  "use strict";

  var cabecalho = document.querySelector(".header");
  var botaoMenu = document.querySelector(".nav-toggle");
  var nav = document.getElementById("nav-principal");

  if (botaoMenu && nav) {
    botaoMenu.addEventListener("click", function () {
      var aberto = nav.classList.toggle("aberto");
      botaoMenu.setAttribute("aria-expanded", String(aberto));
    });
    nav.addEventListener("click", function (evento) {
      if (evento.target.closest("a")) {
        nav.classList.remove("aberto");
        botaoMenu.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", function (evento) {
      if (evento.key === "Escape" && nav.classList.contains("aberto")) {
        nav.classList.remove("aberto");
        botaoMenu.setAttribute("aria-expanded", "false");
        botaoMenu.focus();
      }
    });
  }

  function atualizarCabecalho() {
    if (cabecalho) cabecalho.classList.toggle("is-fixo", window.scrollY > 8);
  }
  atualizarCabecalho();
  window.addEventListener("scroll", atualizarCabecalho, { passive: true });

  var alvos = document.querySelectorAll(".seccao, .grelha-modelos, .chamada, .numeros, .config__palco");
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var observador = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (entrada) {
        if (entrada.isIntersecting) {
          entrada.target.classList.add("esta-visivel");
          observador.unobserve(entrada.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });

    alvos.forEach(function (alvo) {
      alvo.classList.add("revelar");
      observador.observe(alvo);
    });
  }

  document.querySelectorAll("[data-ano]").forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });
})();
