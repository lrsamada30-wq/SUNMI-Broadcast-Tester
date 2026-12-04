package cu.xutil.visitantes;

import android.Manifest;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.SslErrorHandler;
import android.net.http.SslError;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.net.URL;
import java.net.HttpURLConnection;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Pantalla principal de Visitantes.
 *
 * Compatible con Android 6.0+ (minSdk 23), incluido Android 7.1.1/API 25.
 * Mantiene el backend web, la URL configurable y el puente JavaScript para QR.
 */
public class MainActivity extends AppCompatActivity {

    private static final String TAG = "Visitantes";
    private static final int REQ_CAMERA = 4101;
    private static final int REQ_SCAN = 4102;

    private static final String DEFAULT_URL = "https://visitantes.xutil.cu/";
    private static final String PREFS = "visitantes_settings";
    private static final String KEY_APP_URL = "app_url";

    private WebView webView;
    private FrameLayout rootView;
    private TextView statusView;
    private Button settingsButton;

    private String appUrl;
    private Uri appOrigin;

    private boolean pendingScan = false;
    private boolean activityClosing = false;

    private ExecutorService networkExecutor;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);

        networkExecutor = Executors.newSingleThreadExecutor();

        try {
            initializeServer();
            initializeInterface();
            initializeWebView();
            loadApplication();
        } catch (RuntimeException e) {
            Log.e(TAG, "Error al iniciar MainActivity", e);
            showStartupError(e);
        } catch (LinkageError e) {
            // Permite mostrar información si una dependencia no puede cargarse.
            Log.e(TAG, "Error de compatibilidad al iniciar MainActivity", e);
            showStartupError(e);
        }
    }

    private void initializeServer() {
        String savedUrl = getPreferencesUrl();
        String normalized = normalizeUrl(savedUrl);

        if (normalized == null) {
            normalized = normalizeUrl(DEFAULT_URL);
        }

        if (normalized == null) {
            throw new IllegalStateException("La URL predeterminada del servidor no es válida.");
        }

        appUrl = normalized;
        appOrigin = Uri.parse(appUrl);
    }

    private void initializeInterface() {
        rootView = new FrameLayout(this);
        rootView.setBackgroundColor(Color.WHITE);

        // Usar el contexto de Activity para que WebView herede correctamente el tema.
        webView = new WebView(this);

        FrameLayout.LayoutParams webParams = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        );
        rootView.addView(webView, webParams);

        statusView = new TextView(this);
        statusView.setTextColor(Color.WHITE);
        statusView.setTextSize(14);
        statusView.setGravity(Gravity.CENTER);
        statusView.setPadding(dp(16), dp(10), dp(16), dp(10));
        statusView.setBackgroundColor(0xCC123C5A);
        statusView.setVisibility(View.GONE);

        FrameLayout.LayoutParams statusParams = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM
        );
        rootView.addView(statusView, statusParams);

        settingsButton = new Button(this);
        settingsButton.setText("⚙");
        settingsButton.setTextSize(20);
        settingsButton.setContentDescription("Configurar servidor");
        settingsButton.setMinWidth(0);
        settingsButton.setMinimumWidth(0);
        settingsButton.setPadding(dp(8), 0, dp(8), 0);

        FrameLayout.LayoutParams settingsParams = new FrameLayout.LayoutParams(
                dp(52),
                dp(48),
                Gravity.TOP | Gravity.END
        );
        settingsParams.setMargins(0, dp(8), dp(8), 0);
        rootView.addView(settingsButton, settingsParams);

        settingsButton.setOnClickListener(v -> showServerSettings());
        setContentView(rootView);
    }

    private void initializeWebView() {
        if (webView == null) {
            throw new IllegalStateException("No se pudo crear el WebView.");
        }

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }

        webView.addJavascriptInterface(new AndroidBridge(), "AndroidScanner");
        webView.setWebChromeClient(new WebChromeClient());

        webView.setWebViewClient(new WebViewClient() {

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    return routeUrl(request.getUrl());
                }
                return false;
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return routeUrl(Uri.parse(url));
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                showStatus("Conectando con el servidor...");
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);

                if (url != null && isSameOrigin(Uri.parse(url))) {
                    hideStatus();
                    view.postDelayed(() -> injectQrButton(), 300);
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request,
                                        WebResourceError error) {
                super.onReceivedError(view, request, error);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                        && request != null && request.isForMainFrame()) {
                    String description = error != null
                            ? String.valueOf(error.getDescription())
                            : "Error de conexión";
                    showStatus("No se pudo cargar Visitantes: " + description);
                }
            }

            @SuppressWarnings("deprecation")
            @Override
            public void onReceivedError(WebView view, int errorCode,
                                        String description, String failingUrl) {
                super.onReceivedError(view, errorCode, description, failingUrl);
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
                    showStatus("No se pudo cargar Visitantes: " + description);
                }
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                // Nunca ignorar errores de certificado.
                handler.cancel();
                Log.e(TAG, "Error de certificado HTTPS: " + error);
                showStatus("Error de certificado HTTPS. Compruebe la fecha y hora del equipo.");
            }
        });
    }

    private void loadApplication() {
        if (webView == null || activityClosing) {
            throw new IllegalStateException("El WebView no está disponible.");
        }

        Log.i(TAG, "Cargando servidor: " + appUrl);
        webView.loadUrl(appUrl);
    }

    private boolean routeUrl(Uri uri) {
        if (uri == null) {
            return true;
        }

        if (isSameOrigin(uri)) {
            return false;
        }

        String scheme = uri.getScheme();
        if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (ActivityNotFoundException e) {
                Toast.makeText(this, "No hay una aplicación para abrir este enlace.",
                        Toast.LENGTH_SHORT).show();
            } catch (RuntimeException e) {
                Log.e(TAG, "No se pudo abrir enlace externo", e);
                Toast.makeText(this, "No se pudo abrir el enlace externo.",
                        Toast.LENGTH_SHORT).show();
            }
        } else {
            Log.w(TAG, "Esquema externo bloqueado: " + scheme);
        }

        return true;
    }

    private boolean isSameOrigin(Uri uri) {
        return uri != null
                && appOrigin != null
                && "https".equalsIgnoreCase(uri.getScheme())
                && appOrigin.getHost() != null
                && appOrigin.getHost().equalsIgnoreCase(uri.getHost())
                && effectivePort(appOrigin) == effectivePort(uri);
    }

    private int effectivePort(Uri uri) {
        return uri.getPort() == -1 ? 443 : uri.getPort();
    }

    private String getPreferencesUrl() {
        SharedPreferences preferences = getSharedPreferences(PREFS, MODE_PRIVATE);
        return preferences.getString(KEY_APP_URL, DEFAULT_URL);
    }

    /**
     * Acepta un host o una URL HTTPS. Por seguridad no acepta credenciales,
     * parámetros ni fragmentos en la URL base configurada.
     */
    private String normalizeUrl(String value) {
        if (value == null) {
            return null;
        }

        String candidate = value.trim();
        if (candidate.isEmpty()) {
            return null;
        }

        if (!candidate.matches("(?i)^https?://.*")) {
            candidate = "https://" + candidate;
        }

        try {
            Uri uri = Uri.parse(candidate);

            if (!"https".equalsIgnoreCase(uri.getScheme())) return null;
            if (uri.getHost() == null || uri.getHost().trim().isEmpty()) return null;
            if (uri.getUserInfo() != null) return null;
            if (uri.getQuery() != null || uri.getFragment() != null) return null;

            int port = uri.getPort();
            if (port != -1 && (port < 1 || port > 65535)) return null;

            return candidate.endsWith("/") ? candidate : candidate + "/";
        } catch (RuntimeException e) {
            Log.w(TAG, "URL no válida: " + candidate, e);
            return null;
        }
    }

    private void showServerSettings() {
        if (isFinishing() || isDestroyed() || activityClosing) {
            return;
        }

        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        int padding = dp(20);
        panel.setPadding(padding, dp(8), padding, 0);

        TextView explanation = new TextView(this);
        explanation.setText("Dirección HTTPS del sistema Visitantes. "
                + "El cambio se guarda en este dispositivo y no requiere reinstalar la APK.");
        panel.addView(explanation);

        EditText urlInput = new EditText(this);
        urlInput.setSingleLine(true);
        urlInput.setHint("https://servidor/visitantes/");
        urlInput.setInputType(
                android.text.InputType.TYPE_CLASS_TEXT
                        | android.text.InputType.TYPE_TEXT_VARIATION_URI
        );
        urlInput.setText(appUrl);
        panel.addView(urlInput, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(52)));

        // El resultado de la prueba se muestra dentro del mismo diálogo.
        // Así evitamos abrir una segunda ventana encima de la configuración.
        TextView connectionResultView = new TextView(this);
        connectionResultView.setText("Pulsa «Probar conexión» para comprobar el servidor.");
        connectionResultView.setTextColor(Color.DKGRAY);
        connectionResultView.setTextSize(13);
        connectionResultView.setPadding(0, dp(10), 0, dp(8));
        panel.addView(connectionResultView, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Configuración del servidor")
                .setView(panel)
                .setNegativeButton("Cancelar", null)
                .setNeutralButton("Probar conexión", null)
                .setPositiveButton("Guardar y conectar", null)
                .create();

        dialog.setOnShowListener(ignored -> {
            Button testButton = dialog.getButton(AlertDialog.BUTTON_NEUTRAL);
            Button saveButton = dialog.getButton(AlertDialog.BUTTON_POSITIVE);

            testButton.setOnClickListener(v -> {
                String normalized = normalizeUrl(urlInput.getText().toString());
                if (normalized == null) {
                    urlInput.setError("Introduce una dirección HTTPS válida.");
                    return;
                }

                testButton.setEnabled(false);
                connectionResultView.setText("Probando conexión con:\n" + normalized
                        + "\n\nEspera la respuesta del servidor...");

                testServer(normalized, (ok, message) -> {
                    if (isFinishing() || isDestroyed() || !dialog.isShowing()) {
                        return;
                    }

                    testButton.setEnabled(true);
                    connectionResultView.setText((ok ? "RESULTADO: SERVIDOR ACCESIBLE\n\n"
                            : "RESULTADO: NO SE PUDO CONECTAR\n\n") + message);
                });
            });

            saveButton.setOnClickListener(v -> {
                String normalized = normalizeUrl(urlInput.getText().toString());
                if (normalized == null) {
                    urlInput.setError("Introduce una dirección HTTPS válida.");
                    return;
                }

                SharedPreferences preferences = getSharedPreferences(PREFS, MODE_PRIVATE);
                boolean saved = preferences.edit()
                        .putString(KEY_APP_URL, normalized)
                        .commit();

                if (!saved) {
                    Toast.makeText(this, "No se pudo guardar la dirección.",
                            Toast.LENGTH_LONG).show();
                    return;
                }

                appUrl = normalized;
                appOrigin = Uri.parse(normalized);
                dialog.dismiss();

                try {
                    if (webView != null) {
                        webView.stopLoading();
                        webView.clearHistory();
                        webView.loadUrl(appUrl);
                    }
                    Toast.makeText(this, "Servidor guardado.",
                            Toast.LENGTH_SHORT).show();
                } catch (RuntimeException e) {
                    Log.e(TAG, "No se pudo cargar la nueva dirección", e);
                    showStatus("La dirección se guardó, pero no se pudo cargar.");
                }
            });
        });

        dialog.show();
    }

    private interface ConnectionCallback {
        void result(boolean ok, String message);
    }

    private void testServer(String target, ConnectionCallback callback) {
        // Guardar una referencia local: onDestroy() puede cerrar el executor.
        final ExecutorService executor = networkExecutor;
        if (executor == null || executor.isShutdown()) {
            showConnectionTestResult(callback, false,
                    "El servicio de conexión no está disponible. "
                            + "Cierra y vuelve a abrir la aplicación.");
            return;
        }

        try {
            executor.execute(() -> {
                HttpURLConnection connection = null;
                boolean reachable = false;
                String message;

                try {
                    URL url = new URL(target);
                    connection = (HttpURLConnection) url.openConnection();
                    connection.setRequestMethod("GET");
                    connection.setConnectTimeout(15000);
                    connection.setReadTimeout(15000);
                    connection.setInstanceFollowRedirects(true);
                    connection.setUseCaches(false);
                    connection.setRequestProperty("Connection", "close");
                    connection.setRequestProperty("User-Agent", "Visitantes-Android/1.0");
                    connection.setRequestProperty("Accept", "*/*");

                    int code = connection.getResponseCode();
                    // 401, 403, 404 y 500 también confirman que el servidor respondió.
                    reachable = code >= 100 && code <= 599;
                    message = "Dirección: " + target
                            + "\nCódigo HTTP: " + code
                            + "\n" + (reachable
                            ? "El servidor respondió. La conexión de red funciona."
                            : "No se recibió una respuesta HTTP.");

                } catch (Throwable error) {
                    // En Android antiguo, algunos fallos TLS/proveedor pueden ser LinkageError,
                    // no Exception. Evitamos que un error del hilo de prueba cierre la app.
                    String detail = error.getMessage();
                    message = "No se pudo conectar con:\n" + target + "\n\n"
                            + error.getClass().getSimpleName() + ": "
                            + (detail == null || detail.trim().isEmpty()
                            ? "El dispositivo no proporcionó más detalles." : detail);
                    Log.e(TAG, "Fallo durante la prueba de conexión", error);
                } finally {
                    if (connection != null) {
                        try {
                            connection.disconnect();
                        } catch (Throwable closeError) {
                            Log.w(TAG, "No se pudo cerrar la conexión de prueba", closeError);
                        }
                    }
                }

                final boolean result = reachable;
                final String detail = message;
                try {
                    runOnUiThread(() -> showConnectionTestResult(callback, result, detail));
                } catch (Throwable dispatchError) {
                    Log.e(TAG, "No se pudo devolver el resultado a la interfaz", dispatchError);
                }
            });
        } catch (Throwable taskError) {
            Log.e(TAG, "No se pudo iniciar el hilo de prueba de conexión", taskError);
            showConnectionTestResult(callback, false,
                    "No se pudo iniciar la prueba: "
                            + taskError.getClass().getSimpleName()
                            + (taskError.getMessage() == null
                            ? "" : " - " + taskError.getMessage()));
        }
    }

    private void showConnectionTestResult(ConnectionCallback callback,
                                          boolean ok, String message) {
        if (callback == null || isFinishing() || isDestroyed() || activityClosing) {
            return;
        }

        try {
            callback.result(ok, message);
        } catch (Throwable uiError) {
            Log.e(TAG, "Error mostrando el resultado de la prueba de conexión", uiError);
            try {
                Toast.makeText(this,
                        "La prueba terminó, pero no se pudo mostrar el resultado.",
                        Toast.LENGTH_LONG).show();
            } catch (Throwable ignored) {
                // No propagar un segundo error desde la notificación.
            }
        }
    }

    private void injectQrButton() {
        if (webView == null || activityClosing || isFinishing() || isDestroyed()) {
            return;
        }

        String js = "(function(){"
                + "var field=document.getElementById('visitorId');if(!field)return;"
                + "window.onNativeQrScanned=function(value){"
                + "if(typeof value!=='string')return;"
                + "var cleanValue=value.trim();"
                + "var ci='',name='',surnames='';"
                + "if(cleanValue.toUpperCase().indexOf('CI:')!==-1){"
                + "var lines=cleanValue.split(/[\\r\\n]+/);"
                + "lines.forEach(function(line){"
                + "var cleanLine=line.trim();var upper=cleanLine.toUpperCase();"
                + "if(upper.indexOf('CI:')===0){ci=cleanLine.substring(3).trim();}"
                + "else if(upper.indexOf('N:')===0){name=cleanLine.substring(2).trim();}"
                + "else if(upper.indexOf('A:')===0){surnames=cleanLine.substring(2).trim();}"
                + "});}"
                + "var fullName=(name+' '+surnames).replace(/\\s+/g,' ').trim();"
                + "var f=document.getElementById('visitorId');if(!f)return;"
                + "var n=document.getElementById('visitorName');"
                + "if(ci){f.value=ci;}else if(!fullName){f.value=cleanValue;}"
                + "if(n){n.value=fullName;}"
                + "f.dispatchEvent(new Event('input',{bubbles:true}));"
                + "f.dispatchEvent(new Event('change',{bubbles:true}));"
                + "if(n){n.dispatchEvent(new Event('input',{bubbles:true}));"
                + "n.dispatchEvent(new Event('change',{bubbles:true}));}"
                + "};"
                + "if(document.getElementById('nativeQrScanButton'))return;"
                + "var b=document.createElement('button');"
                + "b.id='nativeQrScanButton';b.type='button';"
                + "b.textContent='\\uD83D\\uDCF7 Escanear QR';"
                + "b.style.cssText='display:block;width:100%;margin-top:8px;padding:12px;"
                + "border:0;border-radius:6px;background:#1769aa;color:#fff;"
                + "font-size:16px;font-weight:600;';"
                + "b.addEventListener('click',function(){"
                + "if(window.AndroidScanner)window.AndroidScanner.scanQr();});"
                + "field.parentNode.appendChild(b);})();";

        webView.evaluateJavascript(js, null);
    }

    private class AndroidBridge {
        @JavascriptInterface
        public void scanQr() {
            runOnUiThread(() -> {
                if (activityClosing || isFinishing() || isDestroyed()) {
                    return;
                }

                if (ContextCompat.checkSelfPermission(
                        MainActivity.this, Manifest.permission.CAMERA)
                        != PackageManager.PERMISSION_GRANTED) {
                    pendingScan = true;
                    ActivityCompat.requestPermissions(
                            MainActivity.this,
                            new String[]{Manifest.permission.CAMERA},
                            REQ_CAMERA
                    );
                } else {
                    openQrScanner();
                }
            });
        }
    }

    private void openQrScanner() {
        if (activityClosing || isFinishing() || isDestroyed()) {
            return;
        }

        pendingScan = false;
        try {
            startActivityForResult(
                    new Intent(this, QrScannerActivity.class),
                    REQ_SCAN
            );
        } catch (RuntimeException e) {
            Log.e(TAG, "No se pudo abrir el lector QR", e);
            Toast.makeText(this, "No se pudo abrir el lector QR: " + e.getMessage(),
                    Toast.LENGTH_LONG).show();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode,
                                           @NonNull String[] permissions,
                                           @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);

        if (requestCode == REQ_CAMERA) {
            if (grantResults.length > 0
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                if (pendingScan) {
                    openQrScanner();
                }
            } else {
                pendingScan = false;
                Toast.makeText(this,
                        "Se necesita permiso de cámara para leer QR.",
                        Toast.LENGTH_LONG).show();
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode == REQ_SCAN && resultCode == RESULT_OK && data != null) {
            String value = data.getStringExtra(QrScannerActivity.EXTRA_QR_VALUE);

            if (value != null && !value.trim().isEmpty()
                    && webView != null && !activityClosing
                    && !isFinishing() && !isDestroyed()) {
                String quoted = JSONObject.quote(value);
                webView.evaluateJavascript(
                        "if(window.onNativeQrScanned){window.onNativeQrScanned("
                                + quoted + ");}",
                        null
                );
            }
        }
    }

    private void showStatus(String message) {
        if (statusView != null && !activityClosing) {
            statusView.setText(message);
            statusView.setVisibility(View.VISIBLE);
        }
    }

    private void hideStatus() {
        if (statusView != null) {
            statusView.setVisibility(View.GONE);
        }
    }

    private void showStartupError(Throwable error) {
        String detail = error.getClass().getSimpleName();
        if (error.getMessage() != null) {
            detail += ": " + error.getMessage();
        }

        TextView message = new TextView(this);
        message.setText("No se pudo iniciar Visitantes.\n\n"
                + detail
                + "\n\nRevise la conexión y los registros de diagnóstico.");
        message.setTextSize(16);
        message.setTextColor(Color.DKGRAY);
        message.setPadding(dp(20), dp(20), dp(20), dp(20));

        Button retry = new Button(this);
        retry.setText("Reintentar");

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(dp(12), dp(12), dp(12), dp(12));
        layout.addView(message);
        layout.addView(retry);

        retry.setOnClickListener(v -> {
            recreate();
        });

        setContentView(layout);
    }

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    protected void onDestroy() {
        activityClosing = true;
        pendingScan = false;

        if (webView != null) {
            try {
                webView.stopLoading();
                webView.removeJavascriptInterface("AndroidScanner");
                webView.setWebChromeClient(null);
                webView.setWebViewClient(null);
                webView.destroy();
            } catch (RuntimeException e) {
                Log.w(TAG, "Error liberando WebView", e);
            }
            webView = null;
        }

        if (networkExecutor != null) {
            networkExecutor.shutdownNow();
            networkExecutor = null;
        }

        super.onDestroy();
    }
}
