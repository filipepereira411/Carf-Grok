package pt.carf.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/* Aplicação CARF: WebView que serve o site embutido em assets/site
   através do endereço virtual https://carf.local/ (permite localStorage e
   mantém os caminhos absolutos do site a funcionar). Sem permissão de rede:
   a app funciona offline. Links externos abrem no browser do sistema. */
public class MainActivity extends Activity {

    private static final String DOMINIO = "carf.local";
    private static final String INICIO = "https://" + DOMINIO + "/index.html";
    private WebView vista;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);

        vista = new WebView(this);
        vista.setBackgroundColor(0xFF060708);
        setContentView(vista, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        WebSettings opcoes = vista.getSettings();
        opcoes.setJavaScriptEnabled(true);
        opcoes.setDomStorageEnabled(true);
        opcoes.setDatabaseEnabled(true);
        opcoes.setAllowFileAccess(false);
        opcoes.setAllowContentAccess(false);
        opcoes.setGeolocationEnabled(false);
        opcoes.setSupportZoom(false);
        opcoes.setBuiltInZoomControls(false);
        opcoes.setTextZoom(100);

        vista.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest pedido) {
                Uri uri = pedido.getUrl();
                if (uri == null || !DOMINIO.equals(uri.getHost())) return null;

                String caminho = uri.getPath();
                if (caminho == null || caminho.length() == 0 || "/".equals(caminho)) {
                    caminho = "/index.html";
                } else if (!caminho.substring(caminho.lastIndexOf('/') + 1).contains(".")) {
                    caminho = caminho + ".html";
                }

                try {
                    InputStream entrada = getAssets().open("site" + caminho);
                    return new WebResourceResponse(tipo(caminho), "utf-8", entrada);
                } catch (IOException erro) {
                    return null;
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest pedido) {
                Uri uri = pedido.getUrl();
                if (uri == null) return true;
                if (DOMINIO.equals(uri.getHost())) return false;

                String esquema = uri.getScheme();
                if ("http".equals(esquema) || "https".equals(esquema)
                        || "mailto".equals(esquema) || "tel".equals(esquema)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignorado) {
                        /* sem app que trate do link */
                    }
                    return true;
                }
                return true;
            }
        });

        if (estado != null) {
            vista.restoreState(estado);
        } else {
            vista.loadUrl(INICIO);
        }
    }

    private static String tipo(String caminho) {
        Map<String, String> tipos = new HashMap<>();
        tipos.put("html", "text/html");
        tipos.put("css", "text/css");
        tipos.put("js", "text/javascript");
        tipos.put("json", "application/json");
        tipos.put("svg", "image/svg+xml");
        tipos.put("png", "image/png");
        tipos.put("jpg", "image/jpeg");
        tipos.put("jpeg", "image/jpeg");
        tipos.put("webp", "image/webp");
        tipos.put("ico", "image/x-icon");
        tipos.put("woff", "font/woff");
        tipos.put("woff2", "font/woff2");

        int ponto = caminho.lastIndexOf('.');
        String extensao = ponto >= 0 ? caminho.substring(ponto + 1).toLowerCase() : "";
        String encontrado = tipos.get(extensao);
        return encontrado == null ? "application/octet-stream" : encontrado;
    }

    @Override
    public void onBackPressed() {
        if (vista != null && vista.canGoBack()) {
            vista.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle saida) {
        super.onSaveInstanceState(saida);
        if (vista != null) vista.saveState(saida);
    }

    @Override
    protected void onDestroy() {
        if (vista != null) {
            vista.loadUrl("about:blank");
            vista.destroy();
            vista = null;
        }
        super.onDestroy();
    }
}
