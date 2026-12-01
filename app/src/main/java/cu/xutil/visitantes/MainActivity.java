package cu.xutil.visitantes;

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.SslErrorHandler;
import android.net.http.SslError;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.app.AlertDialog;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import java.net.HttpURLConnection;
import java.net.URL;

public class MainActivity extends AppCompatActivity {
    private static final int REQ_CAMERA=4101, REQ_SCAN=4102;
    private static final String DEFAULT_URL="https://visitantes.xutil.cu/";
    private static final String PREFS="visitantes_settings";
    private static final String KEY_APP_URL="app_url";
    private WebView webView;
    private boolean pendingScan=false;
    private String appUrl;
    private Uri appOrigin;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        appUrl=normalizeUrl(getPreferencesUrl());
        if(appUrl==null) appUrl=DEFAULT_URL;
        appOrigin=Uri.parse(appUrl);

        FrameLayout root=new FrameLayout(this);
        webView=new WebView(this);
        root.addView(webView,new FrameLayout.LayoutParams(-1,-1));

        // Acceso nativo a la configuración: no depende de que cargue el servidor.
        Button settingsButton=new Button(this);
        settingsButton.setText("⚙");
        settingsButton.setTextSize(20);
        settingsButton.setContentDescription("Configurar servidor");
        settingsButton.setMinWidth(0);
        settingsButton.setMinimumWidth(0);
        settingsButton.setPadding(8,0,8,0);
        FrameLayout.LayoutParams settingsParams=new FrameLayout.LayoutParams(
                dp(52),dp(48),Gravity.TOP|Gravity.END);
        settingsParams.setMargins(0,dp(8),dp(8),0);
        root.addView(settingsButton,settingsParams);
        settingsButton.setOnClickListener(v -> showServerSettings());
        setContentView(root);

        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setDatabaseEnabled(true);
        webView.getSettings().setAllowFileAccess(false);
        webView.getSettings().setAllowContentAccess(false);
        webView.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webView.addJavascriptInterface(new AndroidBridge(),"AndroidScanner");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return route(r.getUrl());
            }
            @SuppressWarnings("deprecation")
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
                return route(Uri.parse(url));
            }
            private boolean route(Uri uri) {
                if(isSameOrigin(uri)) return false;
                if ("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                    catch (Exception e) { Toast.makeText(MainActivity.this, "No se pudo abrir el enlace", Toast.LENGTH_SHORT).show(); }
                }
                return true;
            }
            @Override public void onPageFinished(WebView v, String url) {
                super.onPageFinished(v, url);
                if (url != null && isSameOrigin(Uri.parse(url))) {
                    v.postDelayed(() -> injectQrButton(), 300);
                }
            }
            @Override public void onReceivedSslError(WebView v, SslErrorHandler h, SslError e) {
                h.cancel();
                Toast.makeText(MainActivity.this,"Error de certificado HTTPS. Se canceló la conexión.",Toast.LENGTH_LONG).show();
            }
        });
        if (webView != null) webView.loadUrl(appUrl);
    }

    private int dp(int value) { return (int)(value*getResources().getDisplayMetrics().density+0.5f); }

    private String getPreferencesUrl() {
        return getSharedPreferences(PREFS,MODE_PRIVATE).getString(KEY_APP_URL,DEFAULT_URL);
    }

    private String normalizeUrl(String value) {
        if (value == null) return null;

        String candidate = value.trim();
        if (candidate.isEmpty()) return null;

        // Si no se especifica esquema, se asume HTTPS.
        if (!candidate.matches("(?i)^https?://.*")) {
            candidate = "https://" + candidate;
        }

        try {
            Uri uri = Uri.parse(candidate);

            // Solo se permiten direcciones HTTPS con host válido.
            if (!"https".equalsIgnoreCase(uri.getScheme())) return null;
            if (uri.getHost() == null || uri.getHost().trim().isEmpty()) return null;
            if (uri.getUserInfo() != null) return null;
            if (uri.getQuery() != null || uri.getFragment() != null) return null;

            int port = uri.getPort();
            if (port != -1 && (port < 1 || port > 65535)) return null;

            return candidate.endsWith("/") ? candidate : candidate + "/";
        } catch (Exception e) {
            return null;
        }
    }

    private boolean isSameOrigin(Uri uri) {
        return uri!=null && appOrigin!=null &&
                "https".equalsIgnoreCase(uri.getScheme()) &&
                appOrigin.getHost()!=null && appOrigin.getHost().equalsIgnoreCase(uri.getHost()) &&
                effectivePort(appOrigin)==effectivePort(uri);
    }

    private int effectivePort(Uri uri) {
        return uri.getPort()==-1 ? 443 : uri.getPort();
    }

    private void showServerSettings() {
        if (isFinishing() || isDestroyed()) return;

        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);

        int pad = dp(20);
        panel.setPadding(pad, dp(8), pad, 0);

        TextView explanation = new TextView(this);
        explanation.setText(
                "Dirección HTTPS del sistema Visitantes. " +
                "El cambio se guarda en este dispositivo y no requiere reinstalar la APK."
        );
        panel.addView(explanation);

        EditText urlInput = new EditText(this);
        urlInput.setSingleLine(true);
        urlInput.setHint("https://servidor/visitantes/");
        urlInput.setInputType(
                android.text.InputType.TYPE_CLASS_TEXT |
                android.text.InputType.TYPE_TEXT_VARIATION_URI
        );
        urlInput.setText(appUrl);
        panel.addView(urlInput, new LinearLayout.LayoutParams(-1, dp(52)));

        final AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Configuración del servidor")
                .setView(panel)
                .setNegativeButton("Cancelar", null)
                .setNeutralButton("Probar conexión", null)
                .setPositiveButton("Guardar y conectar", null)
                .create();

        dialog.setOnShowListener(ignored -> {
            // El botón se obtiene después de mostrar el diálogo.
            Button testButton = dialog.getButton(AlertDialog.BUTTON_NEUTRAL);
            Button saveButton = dialog.getButton(AlertDialog.BUTTON_POSITIVE);

            if (testButton != null) {
                testButton.setOnClickListener(v -> {
                    final String normalized =
                            normalizeUrl(urlInput.getText().toString());

                    if (normalized == null) {
                        urlInput.setError(
                                "Introduce una dirección HTTPS válida, sin parámetros"
                        );
                        return;
                    }

                    testButton.setEnabled(false);
                    Toast.makeText(
                            MainActivity.this,
                            "Probando conexión...",
                            Toast.LENGTH_SHORT
                    ).show();

                    testServer(normalized, (ok, message) -> {
                        if (isFinishing() || isDestroyed() || !dialog.isShowing()) {
                            return;
                        }

                        testButton.setEnabled(true);

                        // Se utiliza el diálogo nativo de Android.
                        new AlertDialog.Builder(MainActivity.this)
                                .setTitle(ok ? "Conexión disponible" : "No se pudo conectar")
                                .setMessage(message)
                                .setPositiveButton("Aceptar", null)
                                .show();
                    });
                });
            }

            if (saveButton != null) {
                saveButton.setOnClickListener(v -> {
                    final String normalized =
                            normalizeUrl(urlInput.getText().toString());

                    if (normalized == null) {
                        urlInput.setError(
                                "Introduce una dirección HTTPS válida, sin parámetros"
                        );
                        return;
                    }

                    if (webView == null || isFinishing() || isDestroyed()) {
                        Toast.makeText(
                                MainActivity.this,
                                "La pantalla principal no está disponible",
                                Toast.LENGTH_LONG
                        ).show();
                        return;
                    }

                    // Guardar primero. commit() permite comprobar si se escribió.
                    SharedPreferences preferences =
                            getSharedPreferences(PREFS, MODE_PRIVATE);

                    boolean saved = preferences.edit()
                            .putString(KEY_APP_URL, normalized)
                            .commit();

                    if (!saved) {
                        Toast.makeText(
                                MainActivity.this,
                                "No se pudo guardar la dirección",
                                Toast.LENGTH_LONG
                        ).show();
                        return;
                    }

                    appUrl = normalized;
                    appOrigin = Uri.parse(normalized);

                    dialog.dismiss();

                    try {
                        webView.stopLoading();
                        webView.clearHistory();
                        webView.loadUrl(appUrl);

                        Toast.makeText(
                                MainActivity.this,
                                "Servidor guardado",
                                Toast.LENGTH_SHORT
                        ).show();
                    } catch (RuntimeException e) {
                        Toast.makeText(
                                MainActivity.this,
                                "La dirección se guardó, pero no se pudo cargar: " +
                                        e.getMessage(),
                                Toast.LENGTH_LONG
                        ).show();
                    }
                });
            }
        });

        dialog.show();
    }

    private interface ConnectionCallback {
        void result(boolean ok, String message);
    }

    private void testServer(String target, ConnectionCallback callback) {
        Thread worker = new Thread(() -> {
            javax.net.ssl.HttpsURLConnection connection = null;
            boolean ok = false;
            String message;

            try {
                URL url = new URL(target);
                connection = (javax.net.ssl.HttpsURLConnection) url.openConnection();

                connection.setRequestMethod("GET");
                connection.setConnectTimeout(10000);
                connection.setReadTimeout(10000);
                connection.setInstanceFollowRedirects(true);
                connection.setRequestProperty("Range", "bytes=0-0");
                connection.connect();

                int code = connection.getResponseCode();

                // Incluso 401/403 confirma que el servidor respondió.
                ok = code >= 200 && code < 500;
                message = "Servidor: " + target +
                        "\nCódigo HTTP: " + code +
                        (ok
                                ? "\nEl servidor respondió correctamente."
                                : "\nEl servidor devolvió un error.");

            } catch (Exception e) {
                message = "No se pudo establecer conexión con:\n" +
                        target + "\n\n" +
                        e.getClass().getSimpleName() + ": " +
                        (e.getMessage() == null ? "Error de conexión" : e.getMessage());

            } finally {
                if (connection != null) {
                    connection.disconnect();
                }
            }

            final boolean result = ok;
            final String detail = message;

            runOnUiThread(() -> {
                // Evita intentar actualizar una Activity que ya terminó.
                if (isFinishing() || isDestroyed()) return;
                if (callback != null) callback.result(result, detail);
            });
        }, "Visitantes-Server-Test");

        worker.start();
    }

    // El frontend interpreta N:, A: y CI: en su lógica de lectura.
    private void injectQrButton() {
        String js = "(function(){"
            + "var field=document.getElementById('visitorId');if(!field)return;"
            + "window.onNativeQrScanned=function(value){"
            + "  if(typeof value!=='string')return;"
            + "  var cleanValue=value.trim();"
            + "  var ci='',name='',surnames='';"
            + "  if(cleanValue.toUpperCase().indexOf('CI:')!==-1){"
            + "    var lines=cleanValue.split(/[\\r\\n]+/);"
            + "    lines.forEach(function(line){"
            + "      var cleanLine=line.trim();var upper=cleanLine.toUpperCase();"
            + "      if(upper.indexOf('CI:')===0){ci=cleanLine.substring(3).trim();}"
            + "      else if(upper.indexOf('N:')===0){name=cleanLine.substring(2).trim();}"
            + "      else if(upper.indexOf('A:')===0){surnames=cleanLine.substring(2).trim();}"
            + "    });"
            + "  }"
            + "  var fullName=(name+' '+surnames).replace(/\\s+/g,' ').trim();"
            + "  var f=document.getElementById('visitorId');if(!f)return;"
            + "  var n=document.getElementById('visitorName');"
            + "  if(ci){f.value=ci;}else if(!fullName){f.value=cleanValue;}"
            + "  if(n){n.value=fullName;}"
            + "  f.dispatchEvent(new Event('input',{bubbles:true}));"
            + "  f.dispatchEvent(new Event('change',{bubbles:true}));"
            + "  if(n){n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}));}"
            + "};"
            + "if(document.getElementById('nativeQrScanButton'))return;"
            + "var b=document.createElement('button');b.id='nativeQrScanButton';b.type='button';"
            + "b.textContent='\\uD83D\\uDCF7 Escanear QR';"
            + "b.style.cssText='display:block;width:100%;margin-top:8px;padding:12px;"
            + "border:0;border-radius:6px;background:#1769aa;color:#fff;font-size:16px;font-weight:600;';"
            + "b.addEventListener('click',function(){if(window.AndroidScanner)window.AndroidScanner.scanQr();});"
            + "field.parentNode.appendChild(b);})();";
        if (webView != null && !isFinishing() && !isDestroyed()) {
            webView.evaluateJavascript(js, null);
        }
    }

    private class AndroidBridge {
        @JavascriptInterface public void scanQr() {
            runOnUiThread(() -> {
                if (ContextCompat.checkSelfPermission(MainActivity.this,Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED) {
                    pendingScan=true;
                    ActivityCompat.requestPermissions(MainActivity.this,new String[]{Manifest.permission.CAMERA},REQ_CAMERA);
                } else openQrScanner();
            });
        }
    }
    private void openQrScanner() {
        pendingScan=false;
        startActivityForResult(new Intent(this,QrScannerActivity.class),REQ_SCAN);
    }
    @Override public void onRequestPermissionsResult(int requestCode,@NonNull String[] permissions,@NonNull int[] results) {
        super.onRequestPermissionsResult(requestCode,permissions,results);
        if(requestCode==REQ_CAMERA) {
            if(results.length>0 && results[0]==PackageManager.PERMISSION_GRANTED) { if(pendingScan) openQrScanner(); }
            else { pendingScan=false; Toast.makeText(this,"Se necesita permiso de cámara para leer QR.",Toast.LENGTH_LONG).show(); }
        }
    }
    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data) {
        super.onActivityResult(requestCode,resultCode,data);
        if(requestCode==REQ_SCAN && resultCode==RESULT_OK && data!=null) {
            String value=data.getStringExtra(QrScannerActivity.EXTRA_QR_VALUE);
            if(value!=null && !value.trim().isEmpty()) {
                String quoted=org.json.JSONObject.quote(value);
                if (webView != null && !isFinishing() && !isDestroyed()) {
                    webView.evaluateJavascript("if(window.onNativeQrScanned){window.onNativeQrScanned("+quoted+");}", null);
                }
            }
        }
    }
    @Override @SuppressWarnings("deprecation") public void onBackPressed() {
        if(webView!=null && webView.canGoBack()) webView.goBack(); else super.onBackPressed();
    }
    @Override protected void onDestroy() {
        if(webView!=null) { webView.removeJavascriptInterface("AndroidScanner"); webView.destroy(); webView=null; }
        super.onDestroy();
    }
}
