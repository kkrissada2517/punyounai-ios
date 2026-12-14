const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
process.chdir(path.resolve(__dirname,'..'));
const cap=(...args)=>cp.execFileSync(process.execPath,[path.resolve('node_modules/@capacitor/cli/bin/capacitor'),...args],{stdio:'inherit'});
cp.execFileSync(process.execPath,['scripts/prepare-web.cjs'],{stdio:'inherit'});
if(!fs.existsSync('android/app/src/main/AndroidManifest.xml'))cap('add','android');
const vars='android/variables.gradle';
if(fs.existsSync(vars)){let v=fs.readFileSync(vars,'utf8');v=v.replace(/minSdkVersion\s*=\s*(\d+)/,(m,n)=>'minSdkVersion = '+Math.max(26,Number(n)));fs.writeFileSync(vars,v);}
const java='android/app/src/main/java/com/punyounai/app'; fs.mkdirSync(java,{recursive:true});
for(const f of ['RideTrackerPlugin.java','RideTrackingService.java'])fs.copyFileSync('native/android/'+f,java+'/'+f);
fs.writeFileSync(java+'/MainActivity.java',`package com.punyounai.app;\nimport android.os.Bundle;\nimport com.getcapacitor.BridgeActivity;\npublic class MainActivity extends BridgeActivity {\n  @Override public void onCreate(Bundle savedInstanceState) {\n    registerPlugin(RideTrackerPlugin.class);\n    super.onCreate(savedInstanceState);\n  }\n}\n`);
const manifest='android/app/src/main/AndroidManifest.xml';let xml=fs.readFileSync(manifest,'utf8');
for(const p of ['ACCESS_FINE_LOCATION','ACCESS_COARSE_LOCATION','FOREGROUND_SERVICE','FOREGROUND_SERVICE_LOCATION','POST_NOTIFICATIONS','INTERNET'])if(!xml.includes('android.permission.'+p+'"'))xml=xml.replace('</manifest>',`    <uses-permission android:name="android.permission.${p}" />\n</manifest>`);
if(!xml.includes('RideTrackingService'))xml=xml.replace('</application>','    <service android:name=".RideTrackingService" android:exported="false" android:foregroundServiceType="location" android:stopWithTask="false" />\n    </application>');
xml=xml.replace(/android:icon="@mipmap\/ic_launcher"/g,'android:icon="@mipmap/ic_punyounai"').replace(/android:roundIcon="@mipmap\/ic_launcher_round"/g,'android:roundIcon="@mipmap/ic_punyounai"');
fs.writeFileSync(manifest,xml);
fs.cpSync('native/android/icons','android/app/src/main/res',{recursive:true,force:true});
cap('sync','android');console.log('Android project ready. npm run android:open');
