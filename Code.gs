/**
 * Google Apps Script (code.js) สำหรับระบบ ปั่นYOUไหน? น่าน...ไง! - Live Dashboard & Tracker
 * ทำหน้าที่รับข้อมูลพิกัด GPS (POST) และส่งรายการพิกัดล่าสุดของนักปั่นทั้งหมด (GET)
 * 
 * โครงสร้างคอลัมน์ใน Google Sheet (ชีตแรกหรือชีตชื่อ "Riders"):
 * A: bib | B: name | C: lat | D: lng | E: speed | F: accuracy | G: status | H: timestamp
 */

const SHEET_NAME = 'Riders'; // ชื่อแท็บชีตใน Google Sheets

/**
 * ฟังก์ชันช่วยดึงหรือสร้างชีตอัตโนมัติหากยังไม่มีหัวตาราง
 */
function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  
  if (!sheet) {
    // หากไม่มีชีตชื่อ Riders ให้ใช้ชีตแรกสุด
    sheet = ss.getSheets()[0];
  }
  
  // ตรวจสอบหัวตารางแถวที่ 1
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['bib', 'name', 'lat', 'lng', 'speed', 'accuracy', 'status', 'timestamp']);
    sheet.getRange(1, 1, 1, 8).setFontWeight('bold').setBackground('#180033').setFontColor('#CCFF00');
    sheet.setFrozenRows(1);
  }
  
  return sheet;
}

/**
 * รับคำขอ HTTP GET เพื่อส่งรายการพิกัดนักปั่นทั้งหมดกลับไปยังหน้าเว็บ (JSON)
 */
function doGet(e) {
  try {
    const sheet = getOrCreateSheet();
    const lastRow = sheet.getLastRow();
    
    if (lastRow <= 1) {
      return ContentService
        .createTextOutput(JSON.stringify([]))
        .setMimeType(ContentService.MimeType.JSON);
    }
    
    const dataRange = sheet.getRange(2, 1, lastRow - 1, 8).getValues();
    const riders = [];
    
    for (let i = 0; i < dataRange.length; i++) {
      const row = dataRange[i];
      const bib = String(row[0] || '').trim();
      const name = String(row[1] || '').trim();
      const lat = parseFloat(row[2]);
      const lng = parseFloat(row[3]);
      
      // ข้ามแถวที่ไม่มีรหัส BIB หรือพิกัดไม่ถูกต้อง
      if (!bib || isNaN(lat) || isNaN(lng)) continue;
      
      riders.push({
        bib: bib,
        name: name || 'นักปั่น',
        lat: lat,
        lng: lng,
        speed: parseFloat(row[4]) || 0,
        accuracy: parseFloat(row[5]) || 0,
        status: String(row[6] || 'ACTIVE').toUpperCase(),
        timestamp: row[7] instanceof Date ? row[7].toISOString() : String(row[7] || new Date().toISOString())
      });
    }
    
    return ContentService
      .createTextOutput(JSON.stringify(riders))
      .setMimeType(ContentService.MimeType.JSON);
      
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: 'error', message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * รับคำขอ HTTP POST จากหน้าเว็บนักปั่น เพื่อบันทึกหรืออัปเดตพิกัดล่าสุดลง Google Sheet
 */
function doPost(e) {
  // ใช้ LockService ป้องกันข้อมูลชนกันเมื่อนักปั่นหลายคนส่งพิกัดพร้อมกัน
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  
  try {
    if (!e || !e.postData || !e.postData.contents) {
      throw new Error('ไม่พบข้อมูลพิกัดที่ส่งมา (Empty Payload)');
    }
    
    const payload = JSON.parse(e.postData.contents);
    const bib = String(payload.bib || '').trim();
    const name = String(payload.name || 'นักปั่น').trim();
    const lat = parseFloat(payload.lat);
    const lng = parseFloat(payload.lng);
    const speed = parseFloat(payload.speed) || 0;
    const accuracy = parseFloat(payload.accuracy) || 0;
    const timestamp = payload.timestamp || new Date().toISOString();
    
    if (!bib || isNaN(lat) || isNaN(lng)) {
      throw new Error('ข้อมูล BIB หรือพิกัด Lat/Lng ไม่ถูกต้อง');
    }
    
    const sheet = getOrCreateSheet();
    const lastRow = sheet.getLastRow();
    let targetRowIndex = -1;
    
    // ค้นหาว่ามี BIB นี้อยู่ในตารางแล้วหรือไม่ (เพื่ออัปเดตแถวเดิมให้ทำงานเร็วและไม่เปลืองแถว)
    if (lastRow > 1) {
      const bibValues = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (let i = 0; i < bibValues.length; i++) {
        if (String(bibValues[i][0]).trim().toLowerCase() === bib.toLowerCase()) {
          targetRowIndex = i + 2; // แถวในชีตเริ่มนับจาก 1 และข้ามหัวตารางแถว 1
          break;
        }
      }
    }
    
    const rowData = [bib, name, lat, lng, speed, accuracy, 'ACTIVE', timestamp];
    
    if (targetRowIndex !== -1) {
      // อัปเดตตำแหน่งล่าสุดทับแถวเดิมของนักปั่นคนนี้
      sheet.getRange(targetRowIndex, 1, 1, 8).setValues([rowData]);
    } else {
      // เพิ่มแถวใหม่หากยังไม่มี BIB นี้
      sheet.appendRow(rowData);
    }
    
    return ContentService
      .createTextOutput(JSON.stringify({ status: 'success', bib: bib, updatedAt: timestamp }))
      .setMimeType(ContentService.MimeType.JSON);
      
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: 'error', message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}