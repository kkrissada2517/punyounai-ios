# PunYOUnai iPhone v1.3 — สร้างแอปจาก Windows ผ่าน Codemagic

รุ่นนี้เพิ่มไฟล์ codemagic.yaml ให้กับ source v1.2 โดยคง Native GPS, GPX และ Web App เดิม ไม่ใช่ไฟล์ IPA และยังไม่ได้รัน cloud build จริง

## A. เตรียม source และทดสอบ compile ฟรี (ไม่ต้องมีบัญชีนักพัฒนา Apple)
1. แตก ZIP เปิดโฟลเดอร์ PunYOUnai-iPhone-v1.3 ซึ่งมี package.json และ codemagic.yaml
2. เพื่อความปลอดภัย ให้เปลี่ยน CONFIG.googleSheetUrl ใน www/index.html เป็น Apps Script deployment สำหรับทดสอบที่แยกจากระบบจริง ตรวจไฟล์ทั้งหมดว่าไม่มีรหัสผ่านหรือ secret ก่อนอัปโหลด Backend เดิมไม่มีการยืนยันตัวตนและไม่เหมาะสำหรับการเผยแพร่จริง
3. สมัคร https://github.com/ สร้าง repository แบบ Private (เช่น punyounai-ios) และนำไฟล์ภายในโฟลเดอร์ขึ้น GitHub ให้ codemagic.yaml อยู่ที่ root ของ repo ไม่ใช่ซ้อนในโฟลเดอร์ ZIP แนะนำ GitHub Desktop บน Windows สำหรับ commit/push ไฟล์ทั้งหมด
4. สมัคร https://codemagic.io/ เชื่อม GitHub แล้ว Add application เลือก repository และการตั้งค่าแบบ codemagic.yaml
5. เลือก Start new build และ workflow “PunYOUnai iOS - unsigned compile check” (ios-check) เพื่อทดสอบการ compile บน macOS ก่อน วิธีนี้ไม่ได้สร้าง IPA ที่ติดตั้งได้ ไม่จำเป็นต้องชำระ Apple Developer Program เพื่อรัน compile check
6. ถ้า build ล้มเหลว ดู build log โดยเฉพาะ npm, setup-ios, SPM และ Swift/Xcode แล้วแก้ก่อนทำขั้น B

## B. สร้าง IPA ที่ลงลายเซ็นและอัปโหลด TestFlight
1. สมัคร Apple Developer Program ที่ https://developer.apple.com/programs/enroll/ (99 USD/ปี หรือราคาในสกุลเงินท้องถิ่น) ด้วยบัญชีของเจ้าของแอป
2. เปิด https://developer.apple.com/account/ สร้าง App ID แบบ explicit โดยใช้ Bundle ID com.punyounai.app ถ้าชื่อนี้ใช้ไม่ได้ ให้แก้ appId ใน capacitor.config.json และ bundle_identifier ใน codemagic.yaml ให้ตรงกับ ID ใหม่ก่อน build
3. เข้า https://appstoreconnect.apple.com/ สร้างแอป iOS ชื่อ PunYOUnai (หากชื่อนี้ใช้ไม่ได้ให้เลือกชื่ออื่น), เลือก Bundle ID เดียวกันและกำหนด SKU ตามต้องการ
4. สร้าง App Store Connect API key แบบ Team ที่มีสิทธิ์ App Manager หรือ Admin สำหรับ integration ตามข้อกำหนดของ Codemagic เก็บไฟล์ .p8, Key ID, Issuer ID อย่างปลอดภัย ห้าม commit ขึ้น GitHub
5. ใน Codemagic team/personal settings > Integrations > App Store Connect (Developer Portal) เชื่อม API key แล้วตั้งชื่อ integration ให้ตรงกับ PunYOUnai-ASC ใน YAML
6. ที่ Code signing identities ของ Codemagic ให้สร้างหรือ import Apple Distribution certificate (พร้อม private key) และ fetch/create App Store provisioning profile สำหรับ Bundle ID นี้ ตามคู่มือ signing ของ Codemagic
7. เลือก workflow “PunYOUnai iOS - signed build and upload” (ios-testflight) แล้ว Start new build สคริปต์ใช้ BUILD_NUMBER ของ Codemagic สำหรับแอปใหม่ หากมี build number เดิมที่สูงกว่า ให้ปรับเป็นตัวเลขที่สูงกว่าเดิมก่อนอัปโหลด
8. เมื่อ build/export สำเร็จ จะมี IPA เป็น artifact และ Codemagic จะอัปโหลด App Store Connect โดยไม่ส่งเข้า App Store review อัตโนมัติ การตั้ง submit_to_testflight: false ป้องกันการส่ง beta review อัตโนมัติ; build ที่อัปโหลดจะปรากฏใน TestFlight หลัง Apple ประมวลผล
9. เข้า App Store Connect > My Apps > PunYOUnai > TestFlight จัดการ export compliance หากมีคำถามจาก Apple แล้วสร้าง Internal Testing group เพิ่มบัญชี Apple ของคุณ (ต้องเป็น App Store Connect user ที่มีสิทธิ์) และเลือก build
10. ติดตั้ง TestFlight จาก App Store บน iPhone เปิดคำเชิญและกด Install; external testers ต้องผ่านเงื่อนไข Beta App Review ของ Apple

## C. ก่อนใช้งานสนามจริง
- ทดสอบ GPS ขณะล็อกหน้าจอ และการส่งข้อมูล 15–30 นาทีบน iPhone จริง ทดสอบสิทธิ์ Location, Low Power Mode, อินเทอร์เน็ตขาดหาย และปุ่ม Stop
- Native GPS v1.2 ไม่ส่งต่อเมื่อ force quit และยังไม่มี offline historical queue ไม่รับประกันพิกัดต่อเนื่อง
- ต้องเพิ่มการยืนยันตัวตนและควบคุมสิทธิ์ที่ Backend รวมถึงนโยบายความเป็นส่วนตัว ก่อนเชิญนักปั่นหรือเผยแพร่จริง
- การสร้างและลงลายเซ็นยังไม่ผ่านการทดสอบจริงในสภาพแวดล้อมนี้ ต้องดูผล build ใน Codemagic และอาจต้องแก้ตาม Xcode/Capacitor template

คู่มือ: https://docs.codemagic.io/yaml-quick-start/first-signed-build/ | https://docs.codemagic.io/yaml-code-signing/signing-ios/ | https://docs.codemagic.io/yaml-publishing/distribution/ | https://capacitorjs.com/docs/v8/getting-started/environment-setup
