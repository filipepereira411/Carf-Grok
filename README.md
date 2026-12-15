# CARF

Marca fictícia de automóveis elétricos portugueses, criada como projeto de demonstração.
Site estático (HTML/CSS/JS puro, sem dependências), com configurador, reservas, uma
simulação de mercado com mapa de Portugal, classificados com fotos e área de cliente com
verificação em dois passos. Inclui ainda duas aplicações instaláveis — Windows (`.exe`) e
Android (`.apk`) — e instalação como app web (PWA).

- **Fundador / dono:** Filipe Pereira
- **Contacto:** filipepereira8708311@hotmail.com · 928 037 083
- **Morada:** CARF STAND (FLDA) · Estrada dos Luizes, 17, 2070-388 Pontével
- **Produção:** https://carf-sage.vercel.app
- **Código:** https://github.com/filipepereira411/Carf-Grok
- **Aplicações:** https://github.com/filipepereira411/Carf-Grok/releases/latest

## Páginas

| Ficheiro | Descrição |
| --- | --- |
| `index.html` | Página inicial: herói, manifesto, gama, tecnologia, chamada à reserva |
| `modelos.html` | Detalhe dos três modelos + tabela comparativa |
| `tecnologia.html` | Plataforma Axis 800 V, CARF OS, segurança |
| `configurador.html` | Configurador com preço em tempo real (guarda em `localStorage`) |
| `reservar.html` | Formulário de reserva com validação (guarda em `localStorage`) |
| `mercado.sim.html` | Simulação de mercado: mapa de Portugal, compra, venda, carteira e garagem |
| `anuncios.html` | Classificados com fotos: grelha, pesquisa, filtro por modelo e ordenação |
| `anunciar.html` | Publicar/editar anúncio com upload de fotos (cliente ou admin) |
| `detalhes.html` | Detalhe do anúncio: galeria com miniaturas, preço, especificações e contactos |
| `aifilipe.html` | AI Filipe: assistente virtual local (FAQ/chat por regras) + painel de acesso ao PC |
| `interruptor.html` | Interruptor da permissão local do AI Filipe (`localStorage: carf:pc-access`) |
| `test-drive-virtual.html` | Test drive virtual em canvas, com teclado e botões táteis |
| `lojas.html` | CARF STAND (FLDA): morada, horário, contactos e mapa esquemático |
| `login.html` / `registo.html` / `conta.html` | Área de cliente: entrar, criar conta e ver dados locais |
| `verificar2fa.html` | Desafio de verificação em dois passos (código de 6 dígitos ou de recuperação) |
| `recuperar.html` / `eliminarconta.html` | Recuperar palavra-passe e apagar a conta (com código 2FA quando ativo) |
| `admin/login.html` / `admin/registo.html` / `admin/index.html` | Administração separada: login, registo por convite e painel |
| `manifest.json` / `sw.js` | Instalação como app (PWA) e funcionamento offline |

## Gama

| Modelo | Carroçaria | Autonomia | 0–100 km/h | Potência | Desde |
| --- | --- | --- | --- | --- | --- |
| CARF ONE | Berlina | 640 km | 3,1 s | 450 kW | 54 900 € |
| CARF ATLÂNTICO | SUV | 590 km | 4,2 s | 400 kW | 62 400 € |
| CARF MINHO | Citadino | 420 km | 6,8 s | 170 kW | 29 900 € |

## Como correr localmente

### Com o servidor Express (recomendado)

O `server.js` serve o site **e** guarda anúncios/fotos no disco. Precisa de Node 18+.

```powershell
cd "C:\Users\JCPereira\Desktop\Filipe Pereira\Carf\Carf-Grok"
npm install
npm start          # ou: npm run dev  (reinicia ao guardar)
```

Abrir <http://localhost:3000>. A API fica na mesma origem (`/api/...`), por isso não há CORS.
Alterar a porta: `$env:PORT=8080; npm start`.

Este servidor é **só para uso local**: `server.js`, `package*.json`, `node_modules/`, `dados/`
e `uploads/` estão no `.vercelignore`, portanto a Vercel continua a publicar o site estático.

### Sem servidor (só ficheiros)

Também funciona sem Node: abrir o `index.html` no browser ou servir a pasta,
por exemplo `npx --yes serve . -l 4173` → <http://localhost:4173>. Nesse caso os anúncios
ficam no navegador (ver abaixo).

## Aplicações instaláveis

O `index.html` (secção **Aplicações**) aponta para os ficheiros publicados na página de
releases do GitHub, por isso os links são estáveis:

| Aplicação | Link | Como funciona |
| --- | --- | --- |
| Windows `.exe` | `releases/latest/download/carf.exe` | Aplicação **nativa** em C#/.NET Framework (~1,2 MB, sem Node, ficheiro único). O site vai embutido num zip; serve-o em `http://127.0.0.1:3873` e abre-o numa janela nativa com o motor **Chromium (WebView2, o mesmo do Edge)** — renderiza o site tal como no browser, incluindo `crypto.subtle` para login/2FA. Sai quando a janela fecha. |
| Android `.apk` | `releases/latest/download/CARF.apk` | WebView nativa que serve o site a partir de `assets/site` em `https://carf.local/`. Funciona offline, sem permissão de Internet. |
| PWA | botão **Instalar agora** | `manifest.json` + `sw.js`; o service worker guarda as páginas em cache. |

### Windows — `node app-windows/build.mjs`

1. Copia os ficheiros estáticos para `app-windows/build/site/` e empacota-os em `site.zip`.
2. Gera `AssemblyInfo.cs` com nome, empresa e versão (aparecem nas Propriedades do ficheiro).
3. Compila `app-windows/Carf.cs` com o `csc.exe` do .NET Framework, já incluído no Windows:
   `dist/carf.exe` fica com ~1,2 MB, com ícone (`carf.ico`), o site embutido e as DLLs do
   WebView2 também embutidas. Por omissão abre numa janela nativa com o motor Chromium
   (WebView2), sem barra de navegador. O menu **Abrir em** permite escolher Microsoft Edge,
   Google Chrome, Mozilla Firefox ou o navegador predefinido do sistema — a janela da app
   continua a ser a opção atual.

> Requer Windows 10/11 com o **WebView2 Runtime** (já incluído no Windows 11 e no Edge atuais).
> As DLLs de integração viajam dentro do exe; o runtime do Chromium é o do Edge/Windows.

Para testar sem abrir janela: `$env:CARF_SEM_JANELA=1` e depois abrir
<http://127.0.0.1:3873/index.html>. O teste de fumo usado foi correr o `.exe` com um
`PATH` sem Node — funciona na mesma, porque não depende de runtime nenhum instalado.

> O ícone é gerado por `node ferramentas/icone-ico.mjs` (só é preciso quando muda o desenho).

### Android — `node app-android/build.mjs`

Não usa Gradle. Usa o Android SDK (`build-tools` 36 + `platforms/android-36`) e o JDK 21:

1. Copia o site para `app-android/assets/site/`.
2. `aapt2` compila `res/` e liga o `AndroidManifest.xml` num APK base.
3. `javac` + `d8` compilam `MainActivity.java` para `classes.dex`.
4. `reempacotar.mjs` refaz o zip — o aapt2 no Windows grava os assets com `\`, o que o
   `AssetManager` não encontra — e junta o `classes.dex`; `resources.arsc` e `classes.dex`
   ficam **sem compressão**, como o Android 11+ exige.
5. `zipalign` e `apksigner` assinam com `.assinatura/carf.keystore` (criada na primeira vez).

Resultado: `dist/CARF.apk` (pacote `pt.carf.app`, minSdk 24).

> A chave `.assinatura/` e as pastas `dist/`, `app-windows/build/` e `app-android/{assets,build}/`
> estão no `.gitignore`: são artefactos de build, não código. **Guarda `.assinatura/carf.keystore`**:
> é com ela que as próximas versões do `.apk` ficam assinadas, e o Android só aceita atualizações
> com a mesma chave.

### Publicar uma versão

```powershell
git add -A; git commit -m "CARF 1.0.1"; git push
gh release create v1.0.1 dist/carf.exe dist/CARF.apk --title "CARF 1.0.1" --notes "Versão 1.0.1."
```

Os nomes `carf.exe` e `CARF.apk` têm de ficar iguais em cada release, porque é por
eles que os links `releases/latest/download/...` resolvem.

## Servidor local (`server.js`)

| Rota | Descrição |
| --- | --- |
| `GET /api/estado` | `{ ok: true, modo: "servidor", total }` — usado pelo frontend para detetar o modo |
| `GET /api/anuncios` | Lista de anúncios (filtro opcional `?autor=email`) |
| `GET /api/anuncios/:id` | Um anúncio (404 se não existir) |
| `POST /api/anuncios` | Cria anúncio; `multipart/form-data` com `dados` (JSON) e `fotos` (até 8) |
| `PUT /api/anuncios/:id` | Atualiza; `manter` (JSON com `src` das fotos a manter) + novas `fotos` |
| `PATCH /api/anuncios/:id/estado` | Muda o estado (`publicado`/`reservado`/`vendido`) |
| `DELETE /api/anuncios/:id` | Apaga o anúncio e as fotos em `uploads/` |
| `/uploads/*` | Fotos enviadas (estáticas) |

- **Onde ficam os dados:** metadados em `dados/anuncios.json`; ficheiros em `uploads/`
  (ambos ignorados pelo git e pela Vercel). Apagar `dados/anuncios.json` recria os 3 exemplos.
- **Limites:** 8 MB por ficheiro, 8 fotos, só `image/*`; título com 4+ caracteres e preço mínimo 100 €.
- **Bloqueios:** `/server.js`, `/package*.json`, `/dados/*` e `/.env*` devolvem 404.
- **Sem autenticação no servidor:** tal como o resto do site, o login é uma simulação no browser.
  Não expor este servidor na Internet sem antes acrescentar autenticação e HTTPS.


## Dados guardados no browser

Sem servidor, tudo é local; nenhum dado é enviado para terceiros. Com `npm start` os anúncios
e as fotos passam a ser servidos pelo Express (ver secção anterior).

| Chave `localStorage` | Conteúdo |
| --- | --- |
| `carf:config` | Configuração do carro (modelo, cor, jantes, interior, pack) |
| `carf:reservas` | Reservas submetidas no formulário |
| `carf:sim` | Estado da simulação de mercado (saldo, anúncios, garagem, movimentos) |
| `carf:anuncios` | Metadados dos classificados (título, preço, km, estado, lista de fotos) |
| `carf:pc-access` | Permissão local do AI Filipe (`on`/`off`) |
| `carf:contas` | Contas de cliente e administração (PBKDF2-SHA256, sal por conta) |
| `carf:sessao` | Sessão ativa, com prazo de 12 horas |
| `carf:2fa-pendente` | Desafio 2FA à espera do código (5 minutos) |

As fotos dos anúncios **não** ficam no `localStorage`: são comprimidas no browser
(máx. 1400 px, JPEG ~0,78) e guardadas em **IndexedDB** (`carf-anuncios` → loja `fotos`).
Assim evita-se o limite de ~5 MB do `localStorage`.

## Classificados com fotos (`anuncios.html`)

- **Quem pode publicar:** cliente com sessão (`login.html`) ou administrador (`admin/login.html`);
  a sessão é a mesma chave, pelo que o papel é detetado automaticamente em `anunciar.html`.
- **Upload:** arrastar e largar ou escolher ficheiros (JPG/PNG/WebP), até 8 fotos. A primeira é a capa;
  qualquer foto pode passar a capa com o botão **Capa**.
- **Detalhe:** `detalhes.html?id=…` (em produção `/detalhes?id=…`) com galeria, miniaturas,
  especificações, contactos por email/telefone e, para o dono ou admin, editar/estado/apagar.
- **Dois modos (`js/dados.js`):** o frontend tenta `GET /api/estado` no arranque.
  - **`servidor`** (quando corre `node server.js`): anúncios em `dados/anuncios.json`, fotos em
    `uploads/` — ficam guardados no PC e são visíveis em qualquer navegador que abra `localhost`.
  - **`local`** (Vercel ou ficheiros abertos diretamente): metadados em `localStorage`,
    fotos em IndexedDB. Só existem no navegador onde foram criados.
  As páginas não precisam de saber o modo: usam sempre `CARFDados.listar/obter/criar/atualizar/remover`.

## Simulação de mercado (`mercado.sim.html`)

- Mapa SVG de Portugal continental desenhado a partir de coordenadas reais (projeção linear lat/lon).
- 8 anúncios iniciais distribuídos por distrito; pinos laranja (outros) e verdes (teus).
- **Comprar**: debita a carteira virtual e envia o carro para a garagem.
- **Vender**: publica o teu carro no mapa com preço sugerido por depreciação (86%/ano + fator km).
- **Avançar 1 mês**: todos os anúncios depreciam 1,5% e somam 1 200 km.
- **Reiniciar**: repõe o estado inicial (carteira de 75 000 €).
- Contacto do vendedor nos anúncios do utilizador: Filipe Pereira.

## Estilo

- `css/estilo.css` — folha única, tema escuro com acento cobre (`#e39a4a`).
- `css/anuncios.css` — grelha de classificados, galeria e zona de upload de fotos.
- Sem fontes ou bibliotecas externas; SVGs próprios em `img/`.
- Acessibilidade: navegação por teclado, `aria-*`, foco visível, `prefers-reduced-motion`.

## Deploy

GitHub e Vercel já configurados:

```powershell
gh repo view filipepereira411/Carf-Grok --web
node "$env:APPDATA\npm\node_modules\vercel\dist\vc.js" --prod --yes   # a partir da pasta do projeto
```

O projeto Vercel é estático (`cleanUrls` ativo via `vercel.json`); não é preciso framework
nem comando de build. O `.vercelignore` mantém fora do deploy o servidor Express e as
ferramentas de build (`server.js`, `package*.json`, `node_modules/`, `dados/`, `uploads/`,
`app-windows/`, `app-android/`, `ferramentas/`, `dist/`, `.assinatura/`).
Em produção `/api/estado` devolve 404 e o site usa automaticamente o modo local.

> Neste PC a política de execução bloqueia os atalhos `.ps1` do npm/vercel; por isso o CLI é
> chamado através do `node`. Alternativa rápida: `cmd /c vercel --prod`.

## Aviso

Marca, modelos, especificações e preços são fictícios. A morada indicada é a única morada
comercial: **CARF STAND (FLDA), Estrada dos Luizes, 17, 2070-388 Pontével**. O site não vende
veículos reais e não recolhe dados para terceiros.

## Contas e verificação em dois passos

- **Cliente:** `/login.html` e `/registo.html` → `/conta.html`
- **Admin (separado):** `/admin/login.html` e `/admin/registo.html?convite=CARF-ADMIN-2026` → `/admin/`
- **Admin principal de demonstração:** email central `filipepereira8708311@hotmail.com` (ou utilizador `admin`) / palavra-passe `admin`. Criado automaticamente no primeiro login.
- O registo de admin exige convite (link ou código). Nesta demo o código base é `CARF-ADMIN-2026`.
- Os dados ficam apenas no browser (`localStorage`), sem backend. Isto é uma simulação, não segurança real.

### Como está implementado (`js/auth.js`, `js/totp.js`, `js/seguranca.js`)

- **Palavras-passe:** PBKDF2-SHA256, 150 000 iterações, sal aleatório por conta, comparação
  em tempo quase constante. Contas antigas em SHA-256 simples são migradas no primeiro login válido.
- **Sessões:** duram 12 horas e são revalidadas em cada página (`CARFAuth.exigir…`); terminar
  sessão ou mudar a palavra-passe invalida as anteriores.
- **2FA opcional (TOTP, RFC 6238):** ativa-se em `conta.html` → **Segurança** (ou no painel de
  admin) com QR code gerado no browser (`qrcode-generator`, MIT, em `js/vendor/`).
  Desativar ou regenerar códigos exige palavra-passe + código válido.
- **Códigos de recuperação:** 10 por ativação, cada um serve **uma única vez**.
- **Login com 2FA:** `entrar()` devolve `{ mfa: true }` e cria um desafio de 5 minutos;
  só depois de `confirmarDesafio(codigo)` é que existe sessão.
- **Limite de tentativas:** 5 códigos errados cancelam o desafio.

> **Limitação importante:** sem servidor, qualquer pessoa com acesso ao navegador pode ler ou
> alterar o `localStorage`. Esta autenticação serve para demonstrar o fluxo (registo, login,
> recuperação, 2FA), não para proteger dados reais. Para produção: Supabase Auth, Better Auth ou
> outro backend com as mesmas regras do lado do servidor.

