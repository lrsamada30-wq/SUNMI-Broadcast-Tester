package cu.xutil.visitantes;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.SslErrorHandler;
import android.net.http.SslError;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import android.webkit.RenderProcessGoneDetail;

public class MainActivity extends AppCompatActivity {
    private static final int REQ_CAMERA=4101, REQ_SCAN=4102;
    private static final String APP_URL="https://visitantes.xutil.cu/";
    private static final String ALLOWED_HOST="visitantes.xutil.cu";
    private WebView webView;
    private boolean pendingScan=false;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        webView=new WebView(this);
        setContentView(webView);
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
                if ("https".equalsIgnoreCase(uri.getScheme()) && ALLOWED_HOST.equalsIgnoreCase(uri.getHost())) return false;
                if ("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                    catch (Exception e) { Toast.makeText(MainActivity.this, "No se pudo abrir el enlace", Toast.LENGTH_SHORT).show(); }
                }
                return true;
            }
            @Override public void onPageFinished(WebView v, String url) {
                super.onPageFinished(v, url);
                if (url != null && url.startsWith(APP_URL)) {
                    v.postDelayed(() -> injectQrButton(), 300);
                }
            }
            @Override public void onReceivedSslError(WebView v, SslErrorHandler h, SslError e) {
                h.cancel();
            }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (webView != null) { webView.destroy(); webView = null; }
                Toast.makeText(MainActivity.this, "Motor web reiniciado", Toast.LENGTH_SHORT).show();
                recreate();
                return true;
            }
        });
        webView.loadUrl(APP_URL);
    }

    // El frontend ya interpreta N:, A: y CI: dentro de processScannedData().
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
        webView.evaluateJavascript(js, null);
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
                webView.evaluateJavascript("if(window.onNativeQrScanned){window.onNativeQrScanned("+quoted+");}",null);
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
