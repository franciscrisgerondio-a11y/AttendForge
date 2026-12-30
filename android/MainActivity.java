package org.attendforge.offline;
import android.Manifest;
import android.app.*;
import android.os.*;
import android.view.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.webkit.*;
import android.widget.Toast;
import android.util.Base64;
import java.io.*;
import java.util.Arrays;

public final class MainActivity extends Activity {
    static final String ORIGIN="https://appassets.androidplatform.net";
    static final String PAGE=ORIGIN+"/assets/index.html";
    WebView web;
    PermissionRequest pending;
    ValueCallback<Uri[]> chooser;
    byte[] export;
    boolean live, retried;
    // Retry from the same bundled asset if this WebView blocks the intercepted request.
    void fallback(){
        if(retried){notice("Update Android System WebView and reopen AttendForge.");return;}
        retried=true;
        new Thread(()->{
            try(InputStream file=getAssets().open("index.html");ByteArrayOutputStream bytes=new ByteArrayOutputStream()){
                byte[] buf=new byte[32768];int n;
                while((n=file.read(buf))!=-1)bytes.write(buf,0,n);
                String html=bytes.toString("UTF-8");
                runOnUiThread(()->{if(!isDestroyed())web.loadDataWithBaseURL(PAGE,html,"text/html","UTF-8",PAGE);});
            }catch(IOException e){runOnUiThread(()->notice("Reinstall the app to restore its files."));}
        }).start();
    }
    void notice(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
    boolean local(Uri u){return u!=null && PAGE.equals(u.buildUpon().fragment(null).build().toString());}
    boolean trusted(PermissionRequest r){
        return ORIGIN.equals(r.getOrigin().toString().replaceAll("/$",""))
            && Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE);
    }
    void allow(PermissionRequest r){r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});}
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        web=new WebView(this);
        setContentView(web);
        if(Build.VERSION.SDK_INT>=35){
            web.setOnApplyWindowInsetsListener((view,insets)->{
                android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                view.setPadding(bars.left,bars.top,bars.right,bars.bottom); return insets;
            });
        }
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setBlockNetworkLoads(true);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError error){
                if(r.isForMainFrame()&&local(r.getUrl()))fallback();
            }
            @Override public void onPageFinished(WebView v,String url){
                if(!local(Uri.parse(url)))return;
                v.postDelayed(()->{if(!isDestroyed())v.evaluateJavascript(
                    "Boolean(document.querySelector('#root > *'))",
                    result->{if("false".equals(result))fallback();});},3000);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !local(r.getUrl());}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                if(r.isForMainFrame()&&local(r.getUrl()))try{
                    return new WebResourceResponse("text/html","UTF-8",getAssets().open("index.html"));
                }catch(IOException ignored){}
                return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onPermissionRequest(PermissionRequest r){
                if(!trusted(r)||!live||pending!=null||web.getUrl()==null||!local(Uri.parse(web.getUrl()))){r.deny();return;}
                if(checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED){allow(r);return;}
                pending=r; requestPermissions(new String[]{Manifest.permission.CAMERA},11);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest r){if(pending==r)pending=null;}
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams p){
                if(chooser!=null){cb.onReceiveValue(null);return true;}
                chooser=cb;
                try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),12);}
                catch(Exception e){chooser=null;cb.onReceiveValue(null);notice("Open a document provider to choose a file.");}
                return true;
            }
        });
        web.addJavascriptInterface(new Exporter(),"AttendForgeFiles");
        web.loadUrl(PAGE);
    }
    public final class Exporter {
        @JavascriptInterface public void save(String name,String mime,String encoded){
            if(encoded==null||encoded.length()>70000000){runOnUiThread(()->notice("Export exceeds 50 MB."));return;}
            runOnUiThread(()->{
                if(!live||export!=null){notice("Finish the previous save first.");return;}
                try{
                    export=Base64.decode(encoded,Base64.DEFAULT);
                    Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                      .setType(mime.split(";")[0]).putExtra(Intent.EXTRA_TITLE,name.replaceAll("[^A-Za-z0-9._-]","_"));
                    startActivityForResult(intent,13);
                }catch(Exception e){export=null;notice("Could not open the save dialog.");}
            });
        }
        @JavascriptInterface public void print(){
            runOnUiThread(()->{
                if(live)((android.print.PrintManager)getSystemService(PRINT_SERVICE)).print("QR cards",web.createPrintDocumentAdapter("QR cards"),null);
            });
        }
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] results){
        super.onRequestPermissionsResult(code,names,results);
        if(code==11&&pending!=null){
            PermissionRequest r=pending;pending=null;
            if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED&&trusted(r))allow(r);else r.deny();
        }
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        Uri u=result==RESULT_OK&&data!=null?data.getData():null;
        if(u!=null&&!"content".equals(u.getScheme()))u=null;
        if(code==12&&chooser!=null){chooser.onReceiveValue(u==null?null:new Uri[]{u});chooser=null;}
        if(code==13){
            byte[] bytes=export;export=null;
            if(u==null)return;
            if(bytes==null){notice("Export interrupted. Save again.");return;}
            final Uri dest=u;
            new Thread(()->{
                try(OutputStream stream=getContentResolver().openOutputStream(dest,"wt")){
                    stream.write(bytes);
                }catch(Exception e){runOnUiThread(()->notice("Save failed. Choose another location."));return;}
                runOnUiThread(()->notice("File saved."));
            }).start();
        }
    }
    @Override protected void onResume(){super.onResume();live=true;web.onResume();}
    @Override protected void onPause(){live=false;web.onPause();super.onPause();}
    @Override protected void onStop(){
        web.evaluateJavascript("window.dispatchEvent(new Event('af-stop-camera'))",null);
        if(chooser==null&&export==null)web.evaluateJavascript("window.dispatchEvent(new Event('af-lock'))",null);
        super.onStop();
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("(()=>{const d=document.querySelector('.afAsk[open],.afDrawer[open]')||document.querySelector('dialog[open]');if(d){if(d.dispatchEvent(new Event('cancel',{cancelable:true})))d.close();return true}const back=document.querySelector('[aria-label=\"All trackers\"],[aria-label=\"Back to home\"]');if(back){back.click();return true}return false})()",result->{if(!"true".equals(result))moveTaskToBack(true);});
    }
    @Override protected void onDestroy(){if(pending!=null)pending.deny();web.destroy();super.onDestroy();}
}
