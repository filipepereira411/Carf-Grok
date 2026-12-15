/* CARF para Windows — aplicação nativa (.NET Framework), sem Node.
   O site completo vai embutido no executável como recurso (Carf.site.zip).
   Arranca um servidor HTTP mínimo em 127.0.0.1 e abre o site numa janela
   nativa da própria app com o motor Chromium (WebView2, o mesmo do Edge).
   As DLLs do WebView2 também vão embutidas no exe: ficheiro único, sem instalação.

   Compilar com app-windows/build.mjs (csc do .NET Framework, já incluído no Windows). */
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace Carf
{
    internal static class Program
    {
        private const string Recurso = "Carf.site.zip";
        private const int PortaBase = 3873;
        private const int Tentativas = 30;

        private static ZipArchive _site;

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern bool SetDllDirectory(string pasta);

        private static readonly Dictionary<string, string> Tipos = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            { ".html", "text/html; charset=utf-8" },
            { ".css", "text/css; charset=utf-8" },
            { ".js", "text/javascript; charset=utf-8" },
            { ".json", "application/json; charset=utf-8" },
            { ".svg", "image/svg+xml" },
            { ".png", "image/png" },
            { ".jpg", "image/jpeg" },
            { ".jpeg", "image/jpeg" },
            { ".webp", "image/webp" },
            { ".ico", "image/x-icon" },
            { ".woff", "font/woff" },
            { ".woff2", "font/woff2" },
            { ".webmanifest", "application/manifest+json" }
        };

        [STAThread]
        private static void Main()
        {
            try
            {
                AppDomain.CurrentDomain.AssemblyResolve += CarregarAssemblagemEmbutida;
                PrepararWebView2();

                Stream pacote = Assembly.GetExecutingAssembly().GetManifestResourceStream(Recurso);
                if (pacote == null)
                {
                    Falhar("O site não está incluído nesta aplicação. Reinstala o CARF.");
                    return;
                }
                _site = new ZipArchive(pacote, ZipArchiveMode.Read);

                int porta = PortaEscolhida();
                TcpListener servidor = Escutar(porta, Tentativas);
                int portaAtiva = porta;

                if (servidor == null)
                {
                    int existente = PortaExistente(porta);
                    if (existente > 0) portaAtiva = existente;
                }
                else
                {
                    portaAtiva = ((IPEndPoint)servidor.LocalEndpoint).Port;
                    Thread escuta = new Thread(() => Atender(servidor));
                    escuta.IsBackground = true;
                    escuta.Start();
                }

                string url = "http://127.0.0.1:" + portaAtiva + "/";
                if (VariavelAtiva("CARF_SEM_JANELA"))
                {
                    while (true) Thread.Sleep(1000);
                }

                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new JanelaCarf(url));
            }
            catch (Exception erro)
            {
                Falhar(erro.Message);
            }
        }

        /* As DLLs geridas do WebView2 viajam dentro do exe e são carregadas da memória. */
        private static Assembly CarregarAssemblagemEmbutida(object sender, ResolveEventArgs args)
        {
            string nome = new AssemblyName(args.Name).Name;
            string recurso = nome == "Microsoft.Web.WebView2.Core" ? "Carf.WebView2.Core.dll"
                : (nome == "Microsoft.Web.WebView2.WinForms" ? "Carf.WebView2.WinForms.dll" : null);
            if (recurso == null) return null;

            using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(recurso))
            {
                if (s == null) return null;
                using (MemoryStream m = new MemoryStream())
                {
                    s.CopyTo(m);
                    return Assembly.Load(m.ToArray());
                }
            }
        }

        /* O WebView2Loader.dll nativo é extraído para %LOCALAPPDATA% (sem administrador). */
        private static void PrepararWebView2()
        {
            string pasta = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                @"CARF\webview2");
            Directory.CreateDirectory(pasta);

            string recurso = IntPtr.Size == 8 ? "Carf.WebView2Loader.x64.dll" : "Carf.WebView2Loader.x86.dll";
            string destino = Path.Combine(pasta, "WebView2Loader.dll");
            using (Stream origem = Assembly.GetExecutingAssembly().GetManifestResourceStream(recurso))
            {
                if (origem == null) throw new FileNotFoundException("Falta o motor WebView2 no executável.");
                using (FileStream saida = new FileStream(destino, FileMode.Create, FileAccess.Write))
                {
                    origem.CopyTo(saida);
                }
            }
            SetDllDirectory(pasta);
        }

        private static int PortaEscolhida()
        {
            string valor = Environment.GetEnvironmentVariable("PORT");
            int porta;
            if (!string.IsNullOrEmpty(valor) && int.TryParse(valor, out porta) && porta > 0) return porta;
            return PortaBase;
        }

        private static bool VariavelAtiva(string nome)
        {
            string v = Environment.GetEnvironmentVariable(nome);
            return !string.IsNullOrEmpty(v) && v != "0";
        }

        private static TcpListener Escutar(int porta, int tentativas)
        {
            for (int i = 0; i < tentativas; i++)
            {
                try
                {
                    TcpListener servidor = new TcpListener(IPAddress.Loopback, porta + i);
                    servidor.Start();
                    return servidor;
                }
                catch (SocketException)
                {
                    // porta ocupada: tenta a seguinte
                }
            }
            return null;
        }

        private static int PortaExistente(int portaBase)
        {
            for (int i = 0; i < Tentativas; i++)
            {
                try
                {
                    using (TcpClient teste = new TcpClient())
                    {
                        IAsyncResult ligacao = teste.BeginConnect(IPAddress.Loopback, portaBase + i, null, null);
                        if (ligacao.AsyncWaitHandle.WaitOne(150) && teste.Connected) return portaBase + i;
                    }
                }
                catch (Exception)
                {
                    // porta livre ou sem serviço: continua
                }
            }
            return 0;
        }

        /* ---------- escolha do navegador (opcional) ---------- */

        private static string CaminhoNavegador(string nome)
        {
            string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string pf86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);

            string[] candidatos;
            switch (nome)
            {
                case "edge":
                    candidatos = new[] {
                        Path.Combine(pf86, @"Microsoft\Edge\Application\msedge.exe"),
                        Path.Combine(pf, @"Microsoft\Edge\Application\msedge.exe"),
                        Path.Combine(local, @"Microsoft\Edge\Application\msedge.exe")
                    };
                    break;
                case "chrome":
                    candidatos = new[] {
                        Path.Combine(local, @"Google\Chrome\Application\chrome.exe"),
                        Path.Combine(pf86, @"Google\Chrome\Application\chrome.exe"),
                        Path.Combine(pf, @"Google\Chrome\Application\chrome.exe")
                    };
                    break;
                case "firefox":
                    candidatos = new[] {
                        Path.Combine(pf, @"Mozilla Firefox\firefox.exe"),
                        Path.Combine(pf86, @"Mozilla Firefox\firefox.exe")
                    };
                    break;
                default:
                    return null;
            }

            foreach (string candidato in candidatos)
            {
                if (File.Exists(candidato)) return candidato;
            }
            return null;
        }

        /* ---------- janela nativa com motor Chromium ---------- */

        private sealed class JanelaCarf : Form
        {
            private readonly Microsoft.Web.WebView2.WinForms.WebView2 _web;
            private readonly string _url;

            public JanelaCarf(string url)
            {
                _url = url;
                Text = "CARF";
                Width = 1280;
                Height = 880;
                StartPosition = FormStartPosition.CenterScreen;
                BackColor = Color.FromArgb(6, 7, 8);
                Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);

                MenuStrip menu = new MenuStrip();
                menu.BackColor = Color.FromArgb(18, 19, 21);
                menu.ForeColor = Color.FromArgb(244, 242, 238);

                ToolStripMenuItem abrir = Item("Abrir em", null);
                abrir.DropDown.BackColor = Color.FromArgb(18, 19, 21);
                abrir.DropDownItems.Add(Item("Janela da app (atual)", null, true));
                abrir.DropDownItems.Add(new ToolStripSeparator());
                abrir.DropDownItems.Add(Item("Microsoft Edge", () => AbrirEm("edge")));
                abrir.DropDownItems.Add(Item("Google Chrome", () => AbrirEm("chrome")));
                abrir.DropDownItems.Add(Item("Mozilla Firefox", () => AbrirEm("firefox")));
                abrir.DropDownItems.Add(Item("Navegador predefinido", () => AbrirEm("sistema")));
                menu.Items.Add(abrir);

                _web = new Microsoft.Web.WebView2.WinForms.WebView2();
                _web.Dock = DockStyle.Fill;
                _web.DefaultBackgroundColor = Color.FromArgb(6, 7, 8);
                _web.Margin = new Padding(0);

                Controls.Add(menu);
                Controls.Add(_web);
                MainMenuStrip = menu;

                Load += async (_, __) =>
                {
                    try
                    {
                        string perfil = Path.Combine(
                            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"CARF\perfil");
                        Microsoft.Web.WebView2.Core.CoreWebView2Environment opcoes =
                            await Microsoft.Web.WebView2.Core.CoreWebView2Environment.CreateAsync(null, perfil, null);
                        await _web.EnsureCoreWebView2Async(opcoes);
                        _web.CoreWebView2.Navigate(_url);
                    }
                    catch (Exception erro)
                    {
                        MessageBox.Show(this, "Não consegui iniciar o motor da app.\n" + erro.Message,
                            "CARF", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    }
                };
            }

            private static ToolStripMenuItem Item(string texto, Action acao, bool marcado = false)
            {
                ToolStripMenuItem item = new ToolStripMenuItem(texto);
                item.ForeColor = Color.FromArgb(244, 242, 238);
                item.Checked = marcado;
                if (acao != null) item.Click += (_, __) => acao();
                return item;
            }

            private void AbrirEm(string nome)
            {
                try
                {
                    string executavel = CaminhoNavegador(nome);
                    if (executavel == null)
                    {
                        Process.Start(new ProcessStartInfo(_url) { UseShellExecute = true });
                        return;
                    }
                    Process.Start(new ProcessStartInfo(executavel) { Arguments = "\"" + _url + "\"" });
                }
                catch (Exception erro)
                {
                    MessageBox.Show(this, "Não consegui abrir o navegador.\n" + erro.Message,
                        "CARF", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                }
            }
        }

        /* ---------- HTTP mínimo (GET/HEAD, sem keep-alive) ---------- */

        private static void Atender(TcpListener servidor)
        {
            while (true)
            {
                TcpClient cliente;
                try { cliente = servidor.AcceptTcpClient(); }
                catch (Exception) { return; }

                try
                {
                    using (cliente)
                    using (NetworkStream fluxo = cliente.GetStream())
                    {
                        cliente.ReceiveTimeout = 5000;
                        string pedido = LerPedido(fluxo);
                        if (pedido == null) continue;

                        string[] linhas = pedido.Split(new[] { "\r\n" }, StringSplitOptions.None);
                        string[] partes = linhas[0].Split(' ');
                        if (partes.Length < 3) { Responder(fluxo, 400, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Pedido inválido."), false); continue; }

                        string metodo = partes[0].ToUpperInvariant();
                        if (metodo != "GET" && metodo != "HEAD")
                        {
                            Responder(fluxo, 405, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Método não suportado."), false);
                            continue;
                        }

                        string caminho = CaminhoLogico(partes[1]);
                        if (caminho == null)
                        {
                            Responder(fluxo, 400, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Pedido inválido."), false);
                            continue;
                        }

                        ZipArchiveEntry entrada = _site.GetEntry(caminho);
                        if (entrada == null)
                        {
                            Responder(fluxo, 404, "text/html; charset=utf-8", Pagina404(), metodo == "HEAD");
                            continue;
                        }

                        byte[] conteudo;
                        using (Stream origem = entrada.Open())
                        using (MemoryStream memoria = new MemoryStream())
                        {
                            origem.CopyTo(memoria);
                            conteudo = memoria.ToArray();
                        }

                        Responder(fluxo, 200, Tipo(caminho), conteudo, metodo == "HEAD");
                    }
                }
                catch (Exception)
                {
                    // cliente desligou a meio: ignorar
                }
            }
        }

        private static string LerPedido(NetworkStream fluxo)
        {
            MemoryStream acumulado = new MemoryStream();
            byte[] bloco = new byte[2048];
            int total = 0;

            while (total < 8192)
            {
                int lidos;
                try { lidos = fluxo.Read(bloco, 0, bloco.Length); }
                catch (Exception) { return null; }
                if (lidos <= 0) break;

                acumulado.Write(bloco, 0, lidos);
                total += lidos;

                string texto = Encoding.UTF8.GetString(acumulado.ToArray());
                if (texto.Contains("\r\n\r\n")) return texto;
            }
            return acumulado.Length > 0 ? Encoding.UTF8.GetString(acumulado.ToArray()) : null;
        }

        /* Traduz "/conta?x=1" em "conta.html" dentro do zip. */
        private static string CaminhoLogico(string alvo)
        {
            string semQuery = alvo;
            int interroga = semQuery.IndexOf('?');
            if (interroga >= 0) semQuery = semQuery.Substring(0, interroga);
            int cardinal = semQuery.IndexOf('#');
            if (cardinal >= 0) semQuery = semQuery.Substring(0, cardinal);

            string caminho;
            try { caminho = Uri.UnescapeDataString(semQuery); }
            catch (Exception) { return null; }

            if (caminho.IndexOf('\0') >= 0) return null;
            if (caminho.EndsWith("/")) caminho += "index.html";
            if (Path.GetExtension(caminho).Length == 0) caminho += ".html";

            caminho = caminho.TrimStart('/');
            if (caminho.Length == 0) caminho = "index.html";
            if (caminho.Contains("..")) return null;
            return caminho;
        }

        private static string Tipo(string caminho)
        {
            string extensao = Path.GetExtension(caminho);
            string tipo;
            return extensao != null && Tipos.TryGetValue(extensao, out tipo) ? tipo : "application/octet-stream";
        }

        private static void Responder(NetworkStream fluxo, int estado, string tipo, byte[] corpo, bool soCabecalhos)
        {
            string linha;
            switch (estado)
            {
                case 200: linha = "HTTP/1.1 200 OK\r\n"; break;
                case 404: linha = "HTTP/1.1 404 Not Found\r\n"; break;
                case 405: linha = "HTTP/1.1 405 Method Not Allowed\r\n"; break;
                default: linha = "HTTP/1.1 400 Bad Request\r\n"; break;
            }

            StringBuilder cabecalho = new StringBuilder();
            cabecalho.Append(linha);
            cabecalho.Append("Content-Type: ").Append(tipo).Append("\r\n");
            cabecalho.Append("Content-Length: ").Append(corpo.Length).Append("\r\n");
            cabecalho.Append("Cache-Control: ").Append(tipo.StartsWith("text/html") ? "no-cache" : "public, max-age=3600").Append("\r\n");
            cabecalho.Append("X-Content-Type-Options: nosniff\r\n");
            cabecalho.Append("Connection: close\r\n\r\n");

            byte[] inicio = Encoding.ASCII.GetBytes(cabecalho.ToString());
            fluxo.Write(inicio, 0, inicio.Length);
            if (!soCabecalhos && corpo.Length > 0) fluxo.Write(corpo, 0, corpo.Length);
            fluxo.Flush();
        }

        private static byte[] Pagina404()
        {
            const string html = "<!doctype html><meta charset=\"utf-8\"><title>CARF — página não encontrada</title>" +
                "<body style=\"font-family:system-ui,sans-serif;background:#060708;color:#f4f2ee;padding:56px\">" +
                "<h1 style=\"font-weight:600\">Página não encontrada</h1>" +
                "<p><a style=\"color:#e39a4a\" href=\"/\">Voltar ao início</a></p></body>";
            return Encoding.UTF8.GetBytes(html);
        }

        private static void Falhar(string mensagem)
        {
            try
            {
                MessageBox.Show(mensagem, "CARF", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
            catch (Exception)
            {
                // sem interface gráfica disponível: termina em silêncio
            }
        }
    }
}
