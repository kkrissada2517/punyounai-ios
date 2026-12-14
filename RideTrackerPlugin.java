package com.punyounai.app;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.net.Uri;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.getcapacitor.JSObject;

@CapacitorPlugin(name="RideTracker", permissions={
    @Permission(alias="location", strings={Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}),
    @Permission(alias="notifications", strings={Manifest.permission.POST_NOTIFICATIONS})
})
public class RideTrackerPlugin extends Plugin {
    @PluginMethod public void start(PluginCall call) {
        String bib=call.getString("bib", "").trim(), name=call.getString("name", "").trim(), url=call.getString("url", "");
        Uri u=Uri.parse(url);
        if (bib.isEmpty() || name.isEmpty() || bib.length()>60 || name.length()>150 || !"https".equals(u.getScheme()) || !"script.google.com".equals(u.getHost()) || !u.getPath().matches("/macros/s/[A-Za-z0-9_-]+/exec")) { call.reject("Invalid BIB, name or Apps Script URL"); return; }
        if (getPermissionState("location") != PermissionState.GRANTED) {requestPermissionForAlias("location",call,"locationResult"); return;}
        afterLocation(call);
    }
    @PermissionCallback private void locationResult(PluginCall call) {
        if(getPermissionState("location") != PermissionState.GRANTED) {call.reject("Please allow precise location / กรุณาอนุญาตตำแหน่งแบบแม่นยำ");return;}
        afterLocation(call);
    }
    private void afterLocation(PluginCall call) {
        if(Build.VERSION.SDK_INT>=33 && getPermissionState("notifications")!=PermissionState.GRANTED) {requestPermissionForAlias("notifications",call,"notificationsResult");return;}
        begin(call);
    }
    @PermissionCallback private void notificationsResult(PluginCall call){begin(call);}
    private void begin(PluginCall call){
        try {
            if(RideTrackingService.isActive()){call.reject("Tracking is already active; stop first");return;}
            Intent i=new Intent(getContext(),RideTrackingService.class);
            i.putExtra("bib",call.getString("bib"));i.putExtra("name",call.getString("name"));i.putExtra("url",call.getString("url"));
            getContext().startForegroundService(i);call.resolve();
        }catch(Exception e){call.reject("Could not start GPS service: "+e.getMessage());}
    }
    @PluginMethod public void stop(PluginCall call){getContext().stopService(new Intent(getContext(),RideTrackingService.class));call.resolve();}
    @PluginMethod public void status(PluginCall call){call.resolve(RideTrackingService.snapshot());}
}
