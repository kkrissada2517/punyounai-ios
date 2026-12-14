# PunYOUnai — iPhone v1.2 (iOS source project)

รุ่นสำหรับ iPhone จาก v1.1: รวม Live GPS, Dashboard, GPX 5 เส้นทาง, GIF, API และฐานข้อมูล Riders เดิม พร้อม Native Swift/Core Location สำหรับการติดตามที่ผู้ใช้เริ่มเองจากหน้าจอแอป โดยไม่พึ่ง JavaScript timer ในการส่ง GPS เบื้องหลัง

**สถานะ:** Source Code ต้นแบบเท่านั้น ยังไม่ใช่ IPA ที่ลงลายเซ็นแล้ว ไม่ได้ compile ด้วย Xcode หรือทดสอบบน iPhone จริง

## ติดตั้งบน Mac

- macOS ที่รองรับ Xcode 26 ขึ้นไป, Node.js 22 ขึ้นไป, Xcode Command Line Tools และอินเทอร์เน็ตเพื่อโหลด dependencies
- iPhone iOS 15 ขึ้นไป (ขั้นต่ำของ Capacitor 8; ต้องทดสอบรุ่นที่ใช้งานจริง)
- Apple Account ของเจ้าของแอปสำหรับลงลายเซ็น ไม่ต้องส่งรหัสผ่านให้ผู้พัฒนา

แตก ZIP แล้วเปิด Terminal ในโฟลเดอร์ PunYOUnai-iPhone:

```sh
npm install
npm run ios:setup
npm run ios:open
```

สคริปต์จะสร้าง iOS project ผ่าน Capacitor, รวม Web assets และ GPX, เพิ่ม Swift plugin และสิทธิ์ Location, ตั้ง storyboard ให้ใช้ custom controller และเพิ่มไอคอน 1024×1024 จากไอคอนจักรยานเดิม หากแก้ native code ให้แก้ที่ native/ios/RideTracker.swift แล้วเรียก npm run ios:sync เพื่อ sync ใหม่ สคริปต์จะเขียนทับส่วนที่สร้างไว้ท้าย AppDelegate.swift และ AppIcon Contents.json

ใน Xcode เลือก App target > Signing & Capabilities > Automatically manage signing > Team (Apple Account ของคุณ) ใช้ Bundle ID com.punyounai.app หรือเปลี่ยนเป็นชื่อที่คุณมีสิทธิ์ใช้งาน ตรวจ Background Modes > Location updates (ตั้งใน Info.plist แล้ว หาก Xcode แสดงไม่ครบให้เปิด capability นี้) เชื่อม iPhone กับ Mac, Trust และเปิด Developer Mode ตามที่เครื่องแจ้ง เลือก iPhone เป็น Run Destination แล้วกด Run

Apple Account ฟรีใช้ทดสอบส่วนตัวได้ โดยมีข้อจำกัดอายุ provisioning ประมาณ 7 วัน สำหรับ TestFlight / App Store ต้องสมัคร Apple Developer Program และผ่านขั้นตอนการเผยแพร่ของ Apple

## ทดสอบ GPS ก่อนสนามจริง

1. สร้าง Google Sheet และ Apps Script deployment สำหรับทดสอบแยกจากฐานข้อมูลจริง แล้วแก้ CONFIG.googleSheetUrl ใน www/index.html เป็น URL ทดสอบ (HTTPS script.google.com/.../exec) จากนั้น sync ใหม่
2. กรอก BIB สำหรับทดสอบ ยินยอมแชร์ตำแหน่ง กดเริ่มติดตามจากหน้าจอแอปและเลือก Allow While Using App พร้อม Precise Location หากต้องการความแม่นยำ
3. ตรวจผลตอบกลับ GPS update confirmed และเวลาในชีตจากพิกัดจริง ล็อกหน้าจอ 15–30 นาที สลับแอป ทดสอบ Low Power Mode, สัญญาณขาดหายและกลับมาใหม่
4. กลับเข้าแอป กดหยุด ตรวจว่าไม่มีการเริ่มคำขอใหม่; คำขอที่ถึง server ก่อนกดหยุดอาจเขียนสำเร็จได้
5. ทดสอบ Force Quit, ปิดเครื่อง, ยกเลิกสิทธิ์ และเปิดใหม่: ระบบจะไม่เริ่มติดตามเองหลังถูกปิดหรือรีบูต

## ข้อจำกัด

- CLLocationManager ใช้ When In Use authorization + UIBackgroundModes=location + allowsBackgroundLocationUpdates; สามารถรับพิกัดเบื้องหลังหลังเริ่มจาก foreground เมื่อ iOS อนุญาต ไม่ใช่การรับประกันการทำงานต่อเนื่อง
- Native URLSession ส่งเมื่อมีพิกัดใหม่และผ่านช่วงอย่างน้อย 15 วินาที ไม่ใช้ timer เบื้องหลัง; เวลาจริงขึ้นกับ OS, GPS, แบตเตอรี่และเครือข่าย ไม่มี offline historical queue และไม่ส่งเมื่อถูก force quit
- สถิติระยะทางและความชันใน UI อาจไม่ครอบคลุมช่วงที่ WebView ถูกพัก เนื่องจาก native เก็บเฉพาะตำแหน่งล่าสุด; ต้องทดสอบก่อนใช้เป็นสถิติการปั่นจริง
- Backend เดิมไม่มี authentication / authorization ตาม BIB; บุคคลที่ทราบ URL อาจอ่านข้อมูลหรือเขียนทับ BIB คนอื่น ต้องเพิ่มการยืนยันตัวตน การจำกัดผู้เข้าถึง การตรวจสอบข้อมูลและ privacy policy ก่อนเปิดใช้งานสาธารณะ ห้ามฝัง secret ในแอป
- GPX ทั้ง 5 ไฟล์บรรจุในแอป แผนที่พื้นหลังและ live GPS ต้องใช้อินเทอร์เน็ต; ไม่มี CP Check-in/Brevet ใน source ที่แนบ จึงไม่เพิ่มโมดูลนั้น
- แพ็กเกจนี้ยังมี Android source เดิม แต่เน้น iPhone และไม่มีการแก้ไข deployment หรือฐานข้อมูลออนไลน์จริง
- ตรวจ syntax ของ Swift (parse only) และ JS แล้ว ไม่ใช่การ typecheck Swift กับ iOS SDK, build, signing หรือทดสอบจริง สคริปต์อาจต้องปรับตาม template ของ Xcode/Capacitor ที่ติดตั้ง

เอกสาร: https://capacitorjs.com/docs/v8/getting-started/environment-setup , https://capacitorjs.com/docs/v8/ios/custom-code , https://developer.apple.com/documentation/corelocation/handling-location-updates-in-the-background , https://developer.apple.com/help/account/basics/about-your-developer-account/
