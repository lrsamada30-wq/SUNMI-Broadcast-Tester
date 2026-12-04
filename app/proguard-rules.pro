
# Conservar los métodos utilizados por JavaScriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Conservar las actividades de la aplicación
-keep public class cu.xutil.visitantes.MainActivity {
    *;
}

-keep public class cu.xutil.visitantes.QrScannerActivity {
    *;
}

# Conservar las anotaciones
-keepattributes *Annotation*

# Conservar los nombres de las clases propias
-keepnames class cu.xutil.visitantes.**
