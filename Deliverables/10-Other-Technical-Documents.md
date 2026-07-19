# Other Related Technical Documents (Index) - DriveGuard

> **เวอร์ชันเอกสาร:** 1.0
> **วันที่ปรับปรุงล่าสุด:** 19 กรกฎาคม 2569
> **สถานะ:** Draft สำหรับ Final Project
> **เอกสารที่เกี่ยวข้อง:** [README.md](../README.md), [_Documents/BRD.md](../_Documents/BRD.md), [_Documents/SRS.md](../_Documents/SRS.md), [_Documents/planning.md](../_Documents/planning.md), [_Documents/development-plan.md](../_Documents/development-plan.md), [_Documents/deployment.md](../_Documents/deployment.md)

## วัตถุประสงค์

เอกสารนี้เป็น **ดัชนี (index)** ไม่ใช่เนื้อหาหลัก — รวบรวมลิงก์ไปยังเอกสารทางเทคนิคอื่นๆ ของโปรเจกต์ DriveGuard ที่ไม่ได้ถูกจัดเป็นรายการ deliverable แยกต่างหาก (deliverable 1-9 และ 11-12) แต่ยังจำเป็นต้องอ่านประกอบเพื่อเข้าใจภาพรวมของระบบทั้งฝั่งแผนงานเดิมและสถานะจริงของโค้ด

## รายการเอกสาร

| เอกสาร | เนื้อหาโดยสรุป | ลิงก์ |
|---|---|---|
| README.md | ภาพรวมระบบ, สถาปัตยกรรม, วิธีติดตั้ง/รันโปรเจกต์ (local dev), สรุป API endpoints, ตาราง "ความแตกต่างจากแผนเดิม" — เป็นแหล่งอ้างอิงหลักของ **สถานะจริงของโค้ด** ต่างจาก `_Documents/` ที่เป็นแผนตั้งต้น | [README.md](../README.md) |
| BRD.md | Business Requirements Document — เป้าหมายเชิงธุรกิจ ปัญหา และขอบเขตของระบบ DriveGuard (เวอร์ชัน 2.1, ปรับปรุงล่าสุด 19 ก.ค. 2569) | [_Documents/BRD.md](../_Documents/BRD.md) |
| SRS.md | Software Requirements Specification — ข้อกำหนดซอฟต์แวร์เชิงฟังก์ชัน/ไม่เชิงฟังก์ชัน ปรับจากโครงสร้าง IEEE 830-1998 (เวอร์ชัน 2.1, ปรับปรุงล่าสุด 19 ก.ค. 2569) | [_Documents/SRS.md](../_Documents/SRS.md) |
| planning.md | Project Planning — แผนงานโครงการ กรอบเวลา 8 สัปดาห์ (ปรับได้) สำหรับผู้พัฒนา 1 คนหรือทีมเล็ก 2-3 คน พร้อมประวัติการแก้ไข (เวอร์ชัน 2.0, ปรับปรุงล่าสุด 18 ก.ค. 2569) | [_Documents/planning.md](../_Documents/planning.md) |
| development-plan.md | Development Plan — แปลง planning.md เป็นแผนระดับพัฒนา (สถาปัตยกรรม, โครงสร้าง repo, ticket พร้อม estimate, sprint) สำหรับ full-stack เดี่ยว 1 คน พร้อมสถานะงานจริง ณ 19 ก.ค. 2569 (เวอร์ชัน 1.0, ปรับปรุงล่าสุด 18 ก.ค. 2569) | [_Documents/development-plan.md](../_Documents/development-plan.md) |
| deployment.md | Deployment Guide — คู่มือ deploy ระบบ 3 ส่วน (backend → Render, frontend สองแอป → Vercel, database → Neon) พร้อม environment variables และข้อควรระวัง (เวอร์ชัน 1.1, ปรับปรุงล่าสุด 19 ก.ค. 2569) | [_Documents/deployment.md](../_Documents/deployment.md) |

> หมายเหตุ: เอกสาร `_Documents/database-design.md`, `_Documents/requirement.md`, `_Documents/test-plan.md` ถูกจัดเป็น deliverable แยกต่างหาก (ไม่อยู่ในดัชนีนี้) เนื่องจากมีขนาดเนื้อหาและบทบาทเทียบเท่าเอกสารหลักของโครงการ

## ข้อควรทราบก่อนอ่านเอกสารข้างต้น: README.md คือแหล่งความจริงของสถานะโค้ดจริง

เอกสารใน `_Documents/` (BRD, SRS, planning, development-plan) เป็น **แผนที่ร่างขึ้นก่อนเริ่มพัฒนา** และวางขอบเขตไว้กว้างกว่าสิ่งที่ implement จริงในปัจจุบัน โดยเฉพาะ 3 เอกสาร — `database-design.md`, `test-plan.md`, และ `development-plan.md` — ต่างระบุไว้อย่างชัดเจนในเอกสารของตนเองว่าเนื้อหาถูกตรวจสอบย้อนกลับกับโค้ดจริงแล้ว (ไม่ใช่แค่แผน) และหากเนื้อหาขัดแย้งกับโค้ด **ให้ยึดโค้ด/README.md เป็นหลักเสมอ**

ดังนั้นเมื่ออ่านเอกสารในตารางด้านบน ให้อ้างอิงคู่กับหัวข้อ [README.md § ความแตกต่างจากแผนเดิม](../README.md#ความแตกต่างจากแผนเดิม) เสมอ เพื่อไม่ให้เข้าใจผิดว่าแผนตั้งต้นตรงกับสิ่งที่ทำจริง 100%

## ประเด็นทางเทคนิคที่ควรทราบเพิ่มเติม

สรุปการตัดสินใจทางเทคนิคที่สำคัญซึ่งต่างจากแผนเดิมใน `_Documents/` (รายละเอียดเต็มอยู่ในตาราง README.md § ความแตกต่างจากแผนเดิม):

1. **face-api.js แทน DeepFace** — แผนเดิมกำหนดให้ใช้ DeepFace (ฝั่ง backend/Python) ยืนยันใบหน้าด้วย pgvector nearest-neighbor แต่ของจริงเปลี่ยนมาใช้ `face-api.js` สกัด descriptor 128 มิติ **ฝั่ง browser** แล้วเทียบ euclidean distance กับคนขับคนเดียว (ไม่ค้นทั้งฐานข้อมูล เพราะทราบ `driver_id` จาก JWT อยู่แล้ว) — เหตุผลคือลดภาระประมวลผลฝั่ง backend และใช้ประโยชน์จาก JWT ที่มีอยู่แล้วเพื่อลดขอบเขตการค้นหา
2. **REST + WebSocket แบบผสม แทนที่จะเป็น WebSocket ล้วน** — แผนเดิมสื่อสารผ่าน WebSocket ทั้งการส่ง event และรับคำสั่ง แต่ของจริงยังคงใช้ REST (`POST /api/events`) สำหรับบันทึกข้อมูล แล้วให้ backend broadcast ต่อทันทีผ่าน WebSocket (`/api/ws/control-center`) — เหตุผลคือ REST ให้ความน่าเชื่อถือของการบันทึกข้อมูล (transaction) ในขณะที่ WebSocket ใช้เฉพาะงาน real-time notification ที่ไม่จำเป็นต้อง persist โดยตรง
3. **เสียง beep ผ่าน Web Audio API แทน Web Speech API** — แผนเดิมกำหนดให้ระบบพูดเตือนด้วยเสียงสังเคราะห์ (Web Speech API) แต่เปลี่ยนเป็นเสียง beep ผ่าน Web Audio API — เอกสาร development-plan.md ระบุว่าเป็น **การตัดสินใจที่ตั้งใจแล้ว ไม่ใช่งานค้าง** เหตุผลคือ beep ตอบสนองเร็วกว่า ไม่ขึ้นกับภาษา/เสียงที่เบราว์เซอร์รองรับ และลดความเสี่ยงเรื่องความเข้ากันได้ข้ามเบราว์เซอร์
4. **Rule Model เสริม (Teachable Machine → TensorFlow.js)** — ระบบให้ admin อัปโหลด/สลับใช้งานโมเดลเสริมได้จริงผ่าน backend (`/api/rule-models/*`) และ driver-client โหลดโมเดล active มารัน inference คู่กับ EAR/MAR ยืนยันแล้วจากโค้ดจริง (`backend/app/models/rule_model.py`): ไฟล์โมเดลถูกเก็บเป็น blob ในฐานข้อมูล — `model_json` เป็น Text และ `weights_bin` เป็น LargeBinary ในตาราง `rule_models` — ไม่ใช่ระบบไฟล์ โดย comment ในโค้ดระบุเหตุผลว่าเพื่อรองรับ ephemeral disk ของ Render free-tier ที่ไม่คงสถานะไฟล์ข้ามการ deploy
5. **head pose ยังไม่ implement** — แผนเดิมกำหนดให้คำนวณมุมก้ม/เอียงศีรษะร่วมกับ EAR/MAR แต่ของจริงมีเฉพาะ EAR + MAR (ฟิลด์ `head_pose_value` มีอยู่ในฐานข้อมูลแต่ไม่เคยถูกส่งค่าจริง) — เหตุผลคือขอบเขตงานสำหรับผู้พัฒนาคนเดียวจำกัดเวลา จึงจัดลำดับความสำคัญให้ EAR/MAR (ตรวจจับหลับตา/หาว) เสร็จสมบูรณ์ก่อน

⚠️ **ช่องว่างที่ควรทราบเพิ่มเติม** (ไม่มีหลักฐานยืนยันในเอกสารที่ตรวจสอบได้ จึงไม่ควรถือเป็นข้อเท็จจริง):
- ยังไม่มีการทดสอบ stress test/load testของระบบ WebSocket ในสภาวะผู้ใช้งานพร้อมกันจำนวนมาก มีเพียงการวัด latency 1 รอบ (~1063ms)
- Unit test ของ backend (`backend/tests/`) มีแล้ว (conftest.py, test_auth.py, test_authz.py, test_face_recognition.py, test_reports_export.py, test_rule_models.py, test_trips_and_events.py รัน via `pytest`, ดู `backend/pytest.ini`) และฝั่ง driver-client มี unit test ของ EAR/MAR-related logic แล้วเช่นกัน (`driver-client/src/lib/drowsiness.test.ts`, `driver-client/src/lib/eventQueue.test.ts` รัน via `npm test` / vitest) — สถานะ T3.5 ควรตรวจสอบซ้ำกับ development-plan.md ปัจจุบัน
- มี `docker-compose.yml` ครบ 5 services (redis, db [pgvector/pgvector:pg18], backend, driver-client, control-center) พร้อม volume persist (`driveguard_pgdata`) แล้ว — และปัจจุบันมี Dockerfile สำหรับ frontend ทั้งสองแอปแล้วด้วย (`control-center/Dockerfile`, `driver-client/Dockerfile`, two-stage node:22-slim builds) นอกเหนือจาก deploy ผ่าน Vercel

## แนวทางการอ่านเอกสารตามลำดับที่แนะนำ

1. เริ่มจาก [README.md](../README.md) เพื่อเห็นภาพรวมของสถานะจริง
2. อ่าน [_Documents/BRD.md](../_Documents/BRD.md) → [_Documents/SRS.md](../_Documents/SRS.md) เพื่อเข้าใจที่มาของข้อกำหนด
3. อ่าน [_Documents/planning.md](../_Documents/planning.md) → [_Documents/development-plan.md](../_Documents/development-plan.md) เพื่อเข้าใจแผนการพัฒนาและสถานะงานจริง
4. อ่าน [_Documents/deployment.md](../_Documents/deployment.md) เมื่อต้องการติดตั้งหรือ deploy ระบบจริง
