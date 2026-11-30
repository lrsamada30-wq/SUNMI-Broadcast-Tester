package cu.xutil.visitantes;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.appcompat.app.AppCompatActivity;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.Preview;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.content.ContextCompat;
import com.google.common.util.concurrent.ListenableFuture;
import com.google.mlkit.vision.barcode.BarcodeScanner;
import com.google.mlkit.vision.barcode.BarcodeScannerOptions;
import com.google.mlkit.vision.barcode.BarcodeScanning;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.common.InputImage;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

public class QrScannerActivity extends AppCompatActivity {
    public static final String EXTRA_QR_VALUE="qr_value";
    private PreviewView previewView;
    private ExecutorService cameraExecutor;
    private BarcodeScanner scanner;
    private final AtomicBoolean sent=new AtomicBoolean(false);

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root=new FrameLayout(this);
        previewView=new PreviewView(this);
        root.addView(previewView,new FrameLayout.LayoutParams(-1,-1));
        TextView hint=new TextView(this);
        hint.setText("Apunte la cámara al código QR");
        hint.setTextColor(0xffffffff); hint.setTextSize(18); hint.setGravity(Gravity.CENTER);
        hint.setPadding(16,22,16,22); hint.setBackgroundColor(0x99000000);
        root.addView(hint,new FrameLayout.LayoutParams(-1,ViewGroup.LayoutParams.WRAP_CONTENT,Gravity.TOP));
        setContentView(root);

        cameraExecutor=Executors.newSingleThreadExecutor();
        BarcodeScannerOptions options=new BarcodeScannerOptions.Builder()
                .setBarcodeFormats(Barcode.FORMAT_QR_CODE).build();
        scanner=BarcodeScanning.getClient(options);
        if(ContextCompat.checkSelfPermission(this,Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED) startCamera();
        else { Toast.makeText(this,"Permiso de cámara no concedido.",Toast.LENGTH_LONG).show(); finish(); }
    }

    private void startCamera() {
        ListenableFuture<ProcessCameraProvider> future=ProcessCameraProvider.getInstance(this);
        future.addListener(() -> {
            try {
                ProcessCameraProvider provider=future.get();
                Preview preview=new Preview.Builder().build();
                preview.setSurfaceProvider(previewView.getSurfaceProvider());
                ImageAnalysis analysis=new ImageAnalysis.Builder()
                        .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build();
                analysis.setAnalyzer(cameraExecutor,imageProxy -> {
                    if(sent.get()) { imageProxy.close(); return; }
                    android.media.Image media=imageProxy.getImage();
                    if(media==null) { imageProxy.close(); return; }
                    InputImage image=InputImage.fromMediaImage(media,imageProxy.getImageInfo().getRotationDegrees());
                    scanner.process(image)
                      .addOnSuccessListener(codes -> {
                          for(Barcode code:codes) {
                              String raw=code.getRawValue();
                              if(raw!=null && !raw.trim().isEmpty() && sent.compareAndSet(false,true)) {
                                  Intent result=new Intent(); result.putExtra(EXTRA_QR_VALUE,raw);
                                  setResult(RESULT_OK,result); finish(); break;
                              }
                          }
                      })
                      .addOnFailureListener(e -> android.util.Log.e("VisitantesQR","Fallo leyendo QR",e))
                      .addOnCompleteListener(task -> imageProxy.close());
                });
                provider.unbindAll();
                provider.bindToLifecycle(this,CameraSelector.DEFAULT_BACK_CAMERA,preview,analysis);
            } catch(Exception e) {
                Toast.makeText(this,"No se pudo iniciar la cámara: "+e.getMessage(),Toast.LENGTH_LONG).show();
                finish();
            }
        },ContextCompat.getMainExecutor(this));
    }
    @Override protected void onDestroy() {
        if(scanner!=null) scanner.close();
        if(cameraExecutor!=null) cameraExecutor.shutdown();
        super.onDestroy();
    }
}
