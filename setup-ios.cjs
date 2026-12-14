const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
process.chdir(path.resolve(__dirname,'..'));
if(process.platform!=='darwin')throw Error('iOS build requires macOS and Xcode');
const run=(bin,args)=>cp.execFileSync(bin,args,{stdio:'inherit'});
const cap=(...args)=>run(process.execPath,[path.resolve('node_modules/@capacitor/cli/bin/capacitor'),...args]);
run(process.execPath,['scripts/prepare-web.cjs']);
const app='ios/App/App';
if(!fs.existsSync(app+'/Info.plist'))cap('add','ios');
const file=app+'/Info.plist';
const plist=(key,type,value)=>{try{cp.execFileSync('/usr/libexec/PlistBuddy',['-c','Delete '+key,file],{stdio:'ignore'});}catch{};run('/usr/libexec/PlistBuddy',['-c',`Add ${key} ${type}${value===undefined?'':' '+value}`,file]);};
plist(':NSLocationWhenInUseUsageDescription','string','แชร์พิกัด GPS ระหว่างการปั่น เมื่อกดเริ่มส่งพิกัด / Share GPS during your ride, after you start tracking.');
// Preserve other background modes if an existing Xcode project has any.
let modes='';try{modes=cp.execFileSync('/usr/libexec/PlistBuddy',['-c','Print :UIBackgroundModes',file],{encoding:'utf8',stdio:['ignore','pipe','ignore']});}catch{}
if(!modes){run('/usr/libexec/PlistBuddy',['-c','Add :UIBackgroundModes array',file]);}
if(!/^\s*location\s*$/m.test(modes)){const count=modes.split('\n').filter(l=>l.trim()&&!/Array\s*\{|^\s*\}/.test(l)).length;run('/usr/libexec/PlistBuddy',['-c',`Add :UIBackgroundModes:${count} string location`,file]);}
const delegate=app+'/AppDelegate.swift', marker='// PUNYOUnai native GPS generated code';
let swift=fs.readFileSync(delegate,'utf8').split(marker)[0].trimEnd();
fs.writeFileSync(delegate,swift+'\n\n'+marker+'\n'+fs.readFileSync('native/ios/RideTracker.swift','utf8'));
const storyboard=app+'/Base.lproj/Main.storyboard';let xml=fs.readFileSync(storyboard,'utf8');
if(!xml.includes('customClass="PunRideViewController"')){if(!xml.includes('customClass="CAPBridgeViewController"'))throw Error('Unexpected storyboard template: set custom class to PunRideViewController in Xcode');xml=xml.replace(/customClass="CAPBridgeViewController"\s+customModule="Capacitor"/,'customClass="PunRideViewController" customModule="App" customModuleProvider="target"');if(!xml.includes('customClass="PunRideViewController"'))throw Error('Storyboard replacement failed');fs.writeFileSync(storyboard,xml);}
const iconDir=app+'/Assets.xcassets/AppIcon.appiconset';fs.mkdirSync(iconDir,{recursive:true});fs.copyFileSync('native/ios/AppIcon.png',iconDir+'/PunYOUnai.png');fs.writeFileSync(iconDir+'/Contents.json',JSON.stringify({images:[{filename:'PunYOUnai.png',idiom:'universal',platform:'ios',size:'1024x1024'}],info:{author:'xcode',version:1}},null,2));
cap('sync','ios');console.log('iPhone source ready; open Xcode, configure Signing and test on physical device.');
