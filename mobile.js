/* Mobile adapter for the original Live Dashboard & Tracker. */
const SEND_MS = 15000;
let mobileBusy = false, mobilePoll = null, lastFix = null, lastFixSeen = 0;
let sending = false, lastSentFix = 0, dataBusy = false, sessionVersion = 0;
let sendResult = '', dataResult = '', activeName = '';
function escapeHtml(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function jsAttr(v) { return escapeHtml(JSON.stringify(String(v))); }
function isAndroidApp() { return window.Capacitor?.getPlatform?.() === 'android'; }
function isIOSApp() { return window.Capacitor?.getPlatform?.() === 'ios'; }
function isNativeRideApp() { return isAndroidApp() || isIOSApp(); }
function nativeTracker() { return isNativeRideApp() ? window.Capacitor?.Plugins?.RideTracker : null; }
function nativeHttp() { return window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins.CapacitorHttp : null; }
function msg(th,en) { return currentLang === 'en' ? en : th; }
function setMobileText(id,value) { const el=document.getElementById(id); if(el) el.textContent=value; }
function notice() { setMobileText('mobile-notice', [dataResult,sendResult].filter(Boolean).join(' • ') || msg('พร้อมใช้งาน','Ready')); }
function updateMobileLabels() {
  setMobileText('text-tracker-title',msg('นักปั่นส่งพิกัด GPS','Rider GPS Tracker'));
  setMobileText('text-submit-btn',msg('เริ่มส่งพิกัด GPS','Start GPS tracking'));
  setMobileText('text-tracker-wakelock-info',isNativeRideApp()?msg('Native GPS • กดหยุดเมื่อจบการปั่น','Native GPS • Stop at end of ride'):msg('Web: เปิดหน้าไว้ขณะส่งพิกัด','Web: keep page open while tracking'));
  setMobileText('text-wakelock-label',msg('การทำงานเบื้องหลัง:','Background tracking:'));
  setMobileText('wake-lock-status-text',isNativeRideApp()?msg('Native Location Service','Native location service'):msg('ไม่รองรับ','Not supported'));
  setMobileText('text-guide-step2-title',msg('สำหรับนักปั่น: ส่งพิกัด GPS','For riders: GPS tracking'));
  setMobileText('text-guide-step2-desc',msg('เลือก BIB และชื่อ แล้วกดเริ่มส่งพิกัด อนุญาต GPS และกดหยุดเมื่อจบ Android/iPhone ใช้ Native GPS เมื่อเริ่มจากแอป; Web ต้องเปิดหน้าไว้','Select BIB and name, start, allow location and stop at the end. Android/iPhone use native GPS when started in the app; web must stay open.'));
  notice();
}
function trackingUI(active,bib='',name='') {
  isTrackingActive=active; activeTrackerBib=active?bib:null; activeName=active?name:'';
  document.getElementById('tracker-form')?.classList.toggle('hidden',active);
  document.getElementById('status-card')?.classList.toggle('hidden',!active);
  document.getElementById('tab-btn-tracker')?.classList.remove('hidden');
  setMobileText('display-bib',bib); setMobileText('display-name',name);
  setMobileText('header-subtitle',active?`punYOUnai | GPS : [${bib}] ${name}`:'punYOUnai | LIVE GPS TRACKER & ROUTES');
  setMobileText('gps-status',active?msg('รอสัญญาณ GPS','Waiting for GPS'):msg('หยุดแล้ว','Stopped'));
  setMobileText('countdown-timer-text',msg('เป้าหมายทุก 15 วินาที','Target: every 15 seconds'));
  updateMobileLabels();
}
async function mobileLoadData() {
  if(dataBusy) return;
  dataBusy=true;
  try {
    let data;
    const http=nativeHttp();
    if(http) { const r=await http.get({url:CONFIG.googleSheetUrl,connectTimeout:12000,readTimeout:12000}); if(r.status<200||r.status>=300) throw Error('HTTP '+r.status); data=typeof r.data==='string'?JSON.parse(r.data):r.data; }
    else { const r=await fetch(CONFIG.googleSheetUrl,{cache:'no-store'}); if(!r.ok) throw Error('HTTP '+r.status); data=await r.json(); }
    if(!Array.isArray(data)) throw Error('Invalid rider data');
    ridersData=data.map(r=>({bib:String(r.bib??'').trim(),name:String(r.name??'นักปั่น'),lat:Number(r.lat),lng:Number(r.lng),status:String(r.status??'ACTIVE'),updatedAt:formatThaiDateTime(r.timestamp||'')})).filter(r=>r.bib&&Number.isFinite(r.lat)&&Number.isFinite(r.lng)&&Math.abs(r.lat)<=90&&Math.abs(r.lng)<=180);
    dataResult=msg('เชื่อมต่อ Dashboard แล้ว','Dashboard connected'); sortAndRender();
  } catch(e) { dataResult=msg('โหลดข้อมูลไม่สำเร็จ • แสดงข้อมูลล่าสุดที่เคยโหลด','Dashboard unavailable • showing last loaded data'); console.warn('Dashboard:',e); }
  finally {dataBusy=false; notice();}
}
function showFix(pos,bib,name) {
  if(!pos?.coords || !Number.isFinite(pos.coords.latitude)||!Number.isFinite(pos.coords.longitude))return;
  if(!pos.timestamp || pos.timestamp===lastFixSeen) return;
  lastFixSeen=pos.timestamp; lastFix=pos;
  handleGpsUpdate(pos,bib,name);
  setMobileText('gps-status',msg('ได้รับพิกัด GPS','GPS fix received'));
  if(isAutoCenterMyPos && map && activeTab==='map') map.panTo([pos.coords.latitude,pos.coords.longitude],{animate:false});
}
async function pollNative() {
  const p=nativeTracker(); if(!p) return;
  try {
    const state=await p.status();
    if(!state.active) {
      if(mobileBusy) return;
      if(isTrackingActive){ trackingUI(false); sendResult=state.message||msg('บริการ GPS หยุดแล้ว','GPS service stopped'); notice(); }
      return;
    }
    if(mobileBusy) return;
    if(!isTrackingActive) trackingUI(true,state.bib,state.name);
    if(state.fix) showFix(state.fix,state.bib,state.name);
    sendResult=state.message||msg('รอสัญญาณ GPS','Waiting for GPS');
    if(state.lastSuccess) setMobileText('countdown-timer-text',msg('ส่งล่าสุด ','Last sent ')+new Date(state.lastSuccess).toLocaleTimeString());
    notice();
  } catch(e) { sendResult=msg('อ่านสถานะ Native Service ไม่สำเร็จ','Cannot read native service status'); notice(); }
}
async function restoreMobileTracking(){ if(nativeTracker()) {await pollNative(); if(!mobilePoll)mobilePoll=setInterval(()=>{if(!document.hidden)pollNative();},2000);} }
async function mobileStart(bib,name) {
  if(mobileBusy||isTrackingActive) return;
  if(!confirm(msg('เริ่มแชร์ชื่อ BIB และตำแหน่ง GPS ไปยัง Dashboard ของกิจกรรม? ผู้ที่เข้าถึง Dashboard อาจเห็นตำแหน่งของคุณ กดหยุดเมื่อจบกิจกรรม','Share your BIB, name and GPS with the event dashboard? Dashboard viewers may see your location. Stop when finished.'))) return;
  mobileBusy=true; document.getElementById('submit-btn').disabled=true;
  try {
    if(!bib.trim()||!name.trim()||bib.length>60||name.length>150)throw Error('Invalid BIB/name');
    lastFix=null; lastFixSeen=0; lastSentFix=0; sessionVersion++;
    lastCoords={lat:0,lng:0,speed:0,accuracy:0};
    rideStartTimestamp=Date.now(); rideTotalDistanceKm=0; prevRideStatsPos=null;
    if(isNativeRideApp()) {
      const p=nativeTracker(); if(!p)throw Error('Native RideTracker plugin missing. Run the setup script for your platform.');
      await p.start({bib,name,url:CONFIG.googleSheetUrl});
      sendResult=msg('เริ่มบริการ GPS • รอพิกัด','GPS service starting • waiting for fix');
      trackingUI(true,bib,name); if(!mobilePoll) mobilePoll=setInterval(()=>{if(!document.hidden)pollNative();},2000);
    } else {
      if(!navigator.geolocation)throw Error('Geolocation unavailable');
      trackingUI(true,bib,name);
      watchId=navigator.geolocation.watchPosition(pos=>{if(isTrackingActive){showFix(pos,bib,name); if(!lastSentFix)mobileSend(bib,name);}},err=>{sendResult=msg('GPS ไม่พร้อม: ','GPS unavailable: ')+err.message; notice();},{enableHighAccuracy:true,timeout:15000,maximumAge:0});
      updateTimer=setInterval(()=>mobileSend(bib,name),SEND_MS);
      sendResult=msg('เปิดแอปไว้ขณะส่งพิกัด','Keep the app open while tracking');
    }
    notice();
  } catch(e) {trackingUI(false);showModal(String(e.message||e));}
  finally { mobileBusy=false; document.getElementById('submit-btn').disabled=false; }
}
async function mobileSend(bib,name){
  if(!isTrackingActive||isNativeRideApp()||sending||!lastFix||lastFix.timestamp===lastSentFix||Date.now()-lastFix.timestamp>60000)return;
  const pos=lastFix, version=sessionVersion; sending=true;
  const payload={bib,name,lat:pos.coords.latitude,lng:pos.coords.longitude,speed:Math.max(0,pos.coords.speed||0)*3.6,accuracy:pos.coords.accuracy||0,timestamp:new Date(pos.timestamp).toISOString()};
  try {
    let data; const http=nativeHttp();
    if(http){const r=await http.post({url:CONFIG.googleSheetUrl,headers:{'Content-Type':'application/json'},data:payload,connectTimeout:12000,readTimeout:12000}); if(r.status<200||r.status>=300)throw Error('HTTP '+r.status); data=typeof r.data==='string'?JSON.parse(r.data):r.data;}
    else {const r=await fetch(CONFIG.googleSheetUrl,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(payload)}); if(!r.ok)throw Error('HTTP '+r.status); data=await r.json();}
    if(data?.status!=='success')throw Error('Backend rejected update');
    if(version===sessionVersion){lastSentFix=pos.timestamp;sendResult=msg('ส่งพิกัดสำเร็จ','GPS update confirmed');setMobileText('countdown-timer-text',msg('ส่งล่าสุด ','Last sent ')+new Date().toLocaleTimeString());}
  }catch(e){if(version===sessionVersion)sendResult=msg('ยังไม่ได้รับการยืนยันจาก Server','Server has not confirmed update'); console.warn('Send:',e);}
  finally{sending=false;notice();}
}
async function mobileStop(){
  if(mobileBusy)return;mobileBusy=true;
  try{
    if(isNativeRideApp()){if(!nativeTracker())throw Error('Native plugin unavailable');await nativeTracker().stop();}
    sessionVersion++; if(watchId!==null){navigator.geolocation?.clearWatch(watchId);watchId=null;} if(updateTimer){clearInterval(updateTimer);updateTimer=null;}
    lastFix=null;trackingUI(false);sendResult=msg('หยุดส่งพิกัดแล้ว','GPS sharing stopped');notice();
  }catch(e){showModal(String(e.message||e));}finally{mobileBusy=false;}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){pollNative();mobileLoadData();}});
