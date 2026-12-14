package com.punyounai.app;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.*;
import android.os.*;
import com.getcapacitor.JSObject;
import org.json.JSONObject;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.concurrent.*;

public class RideTrackingService extends Service implements LocationListener {
    private static final String CHANNEL="ride_gps";
    private static final int NOTIFICATION=2701;
    private static final long SEND_INTERVAL=15000;
    private static final Object LOCK=new Object();
    private static boolean active=false;
    private static String bib="",name="",message="Stopped";
    private static JSObject fix=null;
    private static long lastSuccess=0;
    private String endpoint;
    private LocationManager manager;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private volatile boolean closed=false, inFlight=false;
    private long lastAttempt=-SEND_INTERVAL;
    private static final String STOP="com.punyounai.app.STOP_RIDE";
    static boolean isActive(){synchronized(LOCK){return active;}}
    static JSObject snapshot(){synchronized(LOCK){JSObject r=new JSObject();r.put("active",active);r.put("bib",bib);r.put("name",name);r.put("message",message);r.put("lastSuccess",lastSuccess);if(fix!=null)r.put("fix",fix);return r;}}
    private static void status(String s){synchronized(LOCK){message=s;}}
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public int onStartCommand(Intent intent,int flags,int startId){
        if(intent==null||STOP.equals(intent.getAction())){stopSelf();return START_NOT_STICKY;}
        if(isActive())return START_NOT_STICKY;
        synchronized(LOCK){bib=intent.getStringExtra("bib");name=intent.getStringExtra("name");endpoint=intent.getStringExtra("url");lastSuccess=0;fix=null;message="Waiting for GPS / รอสัญญาณ GPS";}
        try {
            NotificationManager nm=getSystemService(NotificationManager.class);
            nm.createNotificationChannel(new NotificationChannel(CHANNEL,"PunYOUnai GPS",NotificationManager.IMPORTANCE_LOW));
            Intent open=new Intent(this,MainActivity.class);
            PendingIntent launch=PendingIntent.getActivity(this,1,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            Intent stop=new Intent(this,RideTrackingService.class).setAction(STOP);
            PendingIntent stopIntent=PendingIntent.getService(this,2,stop,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            Notification n=new Notification.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_menu_mylocation).setContentTitle("PunYOUnai • GPS tracking").setContentText("BIB "+bib+" | กดหยุดเมื่อจบการปั่น").setContentIntent(launch).setOngoing(true).addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel,"STOP / หยุด",stopIntent).build()).build();
            if(Build.VERSION.SDK_INT>=29)startForeground(NOTIFICATION,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);else startForeground(NOTIFICATION,n);
            if(checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)!=PackageManager.PERMISSION_GRANTED)throw new SecurityException("Precise location required");
            manager=getSystemService(LocationManager.class);
            if(!manager.isProviderEnabled(LocationManager.GPS_PROVIDER))throw new IllegalStateException("Turn on device GPS");
            manager.requestLocationUpdates(LocationManager.GPS_PROVIDER,3000L,0f,this,Looper.getMainLooper());
            synchronized(LOCK){active=true;}
        }catch(Exception e){status("GPS service error: "+e.getMessage());stopSelf();}
        return START_NOT_STICKY;
    }
    @Override public void onLocationChanged(Location loc){
        if(closed||!isActive()||loc==null||System.currentTimeMillis()-loc.getTime()>60000)return;
        JSObject coords=new JSObject();coords.put("latitude",loc.getLatitude());coords.put("longitude",loc.getLongitude());coords.put("accuracy",loc.getAccuracy());coords.put("speed",loc.hasSpeed()?loc.getSpeed():0.0);coords.put("heading",loc.hasBearing()?loc.getBearing():JSONObject.NULL);coords.put("altitude",loc.hasAltitude()?loc.getAltitude():JSONObject.NULL);
        JSObject position=new JSObject();position.put("coords",coords);position.put("timestamp",loc.getTime());
        synchronized(LOCK){fix=position;}
        long now=SystemClock.elapsedRealtime();
        if(inFlight||now-lastAttempt<SEND_INTERVAL)return;
        lastAttempt=now;inFlight=true;
        final String riderBib=bib,riderName=name;
        worker.execute(()->{
            try{
                JSONObject payload=new JSONObject();payload.put("bib",riderBib);payload.put("name",riderName);payload.put("lat",loc.getLatitude());payload.put("lng",loc.getLongitude());payload.put("speed",loc.hasSpeed()?Math.max(0,loc.getSpeed())*3.6:0);payload.put("accuracy",loc.getAccuracy());payload.put("timestamp",Instant.ofEpochMilli(loc.getTime()).toString());
                if(closed)return;
                JSONObject result=post(endpoint,payload.toString());
                if(!"success".equals(result.optString("status")))throw new IOException("Backend rejected GPS update");
                if(!closed)synchronized(LOCK){lastSuccess=System.currentTimeMillis();message="GPS sent / ส่งพิกัดสำเร็จ";}
            }catch(Exception e){if(!closed)status("Not confirmed / ยังไม่ได้รับการยืนยัน (retry next fix)");}
            finally{inFlight=false;}
        });
    }
    private JSONObject post(String url,String body)throws Exception{
        URL target=new URL(url); boolean post=true;
        for(int i=0;i<5;i++){
            if(!"https".equals(target.getProtocol())||!("script.google.com".equals(target.getHost())||"script.googleusercontent.com".equals(target.getHost())))throw new IOException("Unexpected redirect");
            HttpURLConnection c=(HttpURLConnection)target.openConnection();
            try{
                c.setConnectTimeout(12000);c.setReadTimeout(12000);c.setInstanceFollowRedirects(false);c.setRequestMethod(post?"POST":"GET");
                if(post){c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json; charset=UTF-8");try(OutputStream out=c.getOutputStream()){out.write(body.getBytes(StandardCharsets.UTF_8));}}
                int code=c.getResponseCode();
                if(code==301||code==302||code==303||code==307||code==308){String next=c.getHeaderField("Location");if(next==null)throw new IOException("Missing redirect");target=new URL(target,next);if(code!=307&&code!=308)post=false;continue;}
                if(code<200||code>=300)throw new IOException("HTTP "+code);
                try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] b=new byte[4096];int n;while((n=in.read(b))!=-1){out.write(b,0,n);if(out.size()>100000)throw new IOException("Response too large");}return new JSONObject(out.toString("UTF-8"));}
            }finally{c.disconnect();}
        }
        throw new IOException("Too many redirects");
    }
    @Override public void onProviderDisabled(String p){status("GPS disabled / GPS ถูกปิด");}
    @Override public void onProviderEnabled(String p){status("Waiting for GPS / รอสัญญาณ GPS");}
    @Override public void onStatusChanged(String p,int s,Bundle e){}
    @Override public void onDestroy(){closed=true;if(manager!=null)manager.removeUpdates(this);worker.shutdownNow();synchronized(LOCK){active=false;if(!message.startsWith("GPS service error"))message="Stopped / หยุดส่งพิกัด";}stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy();}
}
