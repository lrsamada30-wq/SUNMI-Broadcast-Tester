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
