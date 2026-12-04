# Lotto Luo

แดชบอร์ดเจ้ามือ **หวยลาว 2 ตัว** และ **หวยไทย 3 ตัว / 2 ตัว** (แยกงวดกัน) — Nuxt 4 + Nitro repo เดียว, เก็บข้อมูลใน Cloudflare D1, มีระบบล็อกอิน (username/password + Turnstile), deploy บน Cloudflare Workers

## โครงสร้าง

| ที่ | หน้าที่ |
| --- | --- |
| `shared/lotto/` | หวยลาว: engine + validate คำสั่งแก้งวด (ใช้ทั้ง client และ server) |
| `shared/lotto/thai/` | หวยไทย: state, engine (ความเสี่ยง/ผล/คัดตัว/โพยด่วน), บันทึก |
| `server/api/draw/[lottery]/` | `GET /api/draw/lao|thai`, `POST /api/draw/lao|thai/commands` (ต้องล็อกอิน, กันเขียนทับด้วยเลข version → `409`) |
| `server/api/auth/` | ล็อกอิน 2 ขั้น: รหัสผ่าน + Turnstile → รหัส 2FA (TOTP) → session cookie |
| `server/api/users/`, `server/api/me/` | จัดการผู้ใช้ (เฉพาะ Admin) และเปลี่ยนรหัสผ่านตัวเอง |
| `migrations/` | schema D1 (`draws` แถวละหวย, `users` + role / 2FA, `draw_history`, `audit_log`) |
| `scripts/create-user.ts` | สร้าง/เปลี่ยนรหัส user จาก CLI (ค่าเริ่มต้น Admin, `--user` = User) |
| `app/composables/useDraw.ts` | state ของงวด (reactive) + ค่าที่คำนวณได้ + โหลด/บันทึก |
| `app/lib/draw-view.ts` | ตรรกะหน้าจอแบบ pure (กรอง/เรียง/สรุป/CSV/เลขอั้น) มี test |
| `app/` | หน้า dashboard, หน้า login, middleware บังคับล็อกอิน — UI ทั้งหมดใช้ Nuxt UI |

## รันในเครื่อง

ต้องใช้ Node.js 22.18+ และ pnpm

```bash
pnpm install
pnpm db:migrate:local                 # สร้างตารางใน D1 local (.wrangler/)
pnpm user:create somchai 'รหัสผ่านยาวๆ'  # สร้าง user เพิ่ม (admin ตั้งใน .env ได้เลย)
pnpm dev                              # http://localhost:3000
```

สร้าง `.env` จาก `.env.example` ก่อน — ตอน dev ใส่ Turnstile test key ของ Cloudflare ได้ (`1x00000000000000000000AA` / `1x0000000000000000000000000000000AA`) ส่วน D1 Nitro จำลองผ่าน wrangler ให้

ทดสอบ build จริงบน Worker runtime: สร้าง `.dev.vars` (ดูตัวแปรจาก `.env.example`) แล้วรัน

```bash
pnpm build && pnpm exec wrangler dev   # อ่าน config ที่ Nitro สร้างไว้ใน .output/server/wrangler.json
```

คำสั่งอื่น: `pnpm test` (unit), `pnpm test:e2e` (build แล้วยิง API จริงบน workerd + D1 ชั่วคราว — ต้องมีอินเทอร์เน็ตเพราะ Turnstile test key ยังเรียก Cloudflare), `pnpm typecheck`

## ขึ้น Cloudflare Workers

โปรเจกต์ใช้ Nitro preset `cloudflare_module` — ตอน build Nitro รวม `wrangler.jsonc` เข้ากับ `main` + `assets` เป็น `.output/server/wrangler.json` และชี้ wrangler ไปหาไฟล์นั้น (`.wrangler/deploy/config.json`) จึงรัน `npx wrangler deploy` ที่ root ได้เลย

1. สร้างฐานข้อมูล แล้วเอา `database_id` ใส่ใน `wrangler.jsonc` (ตอนนี้ใส่แล้ว)
   ```bash
   pnpm exec wrangler login
   pnpm exec wrangler d1 create lotto-luo
   ```
2. สร้างตารางบน D1 จริง — **ต้องรันทุกครั้งที่มีไฟล์ใหม่ใน `migrations/`** (deploy ไม่ได้รันให้)
   ```bash
   pnpm db:migrate:remote
   pnpm user:create somchai 'รหัสผ่านยาวๆ' --remote   # ไม่บังคับ ถ้าใช้แค่ admin จาก env
   ```
3. สร้าง Turnstile widget ใน Cloudflare Dashboard ใส่ domain ของ Worker (เช่น `laolotto.<account>.workers.dev`)
4. Cloudflare Dashboard → Workers & Pages → Create → Import a repository (GitHub)
   - ชื่อ Worker ต้องตรงกับ `name` ใน `wrangler.jsonc` (`laolotto`)
   - Build command: `pnpm run build` · Deploy command: `npx wrangler deploy`
   - D1 binding `DB` อ่านจาก `wrangler.jsonc` ให้เอง
5. ตั้งค่าแล้ว redeploy
   - **Build variables:** `NODE_VERSION` = `22`, `PNPM_VERSION` = `10.33.2` (ต้องตรงกับ `packageManager` ใน `package.json` — ค่าเริ่มต้นของ Cloudflare เป็น pnpm 9 ซึ่ง install ไม่ผ่าน)
   - **Variables and Secrets (runtime):**
     - `NUXT_APP_SECRET` — สุ่มด้วย `openssl rand -base64 32` (ใช้ seal session cookie)
     - `NUXT_PUBLIC_TURNSTILE_SITE_KEY`, `NUXT_TURNSTILE_SECRET_KEY` — จาก Turnstile widget
     - `NUXT_ADMIN_USERNAME`, `NUXT_ADMIN_PASSWORD` — บัญชี admin ล็อกอินได้โดยไม่ต้องมี user ใน D1
   - `wrangler.jsonc` ตั้ง `keep_vars: true` ไว้ deploy จะไม่ลบตัวแปรที่ตั้งใน Dashboard

เปลี่ยน `NUXT_APP_SECRET` เมื่อไหร่ ทุกคนจะโดน logout

## บัญชีผู้ใช้และ 2FA

- **Admin** จัดการผู้ใช้ได้ที่เมนู "ตั้งค่าระบบ" (เพิ่ม / ลบ / รีเซ็ต 2FA), แก้ตั้งค่างวด, ปิด/เปิดรับโพย, เริ่มงวดใหม่ และดู "บันทึกการใช้งาน"
- **User** คีย์/ลบโพย ตัดส่ง ใส่ผลรางวัล และดูประวัติงวดได้ (ตั้งค่างวดดูได้อย่างเดียว)
- ทุกบัญชีใน D1 ต้องใช้ 2FA: login ครั้งแรกจะให้สแกน QR ด้วยแอป Authenticator แล้วใส่รหัส 6 หลัก ปิดเองไม่ได้
- ทำมือถือหาย: ให้ Admin กด "รีเซ็ต 2FA" ผู้ใช้จะสแกน QR ใหม่ตอน login ครั้งถัดไป
- ใส่รหัส 2FA ผิด 5 ครั้งต้องเริ่ม login ใหม่ (ผ่าน Turnstile อีกรอบ) และรหัส 6 หลักแต่ละรหัสใช้ได้ครั้งเดียว
- บัญชีที่ Admin สร้าง หรือถูก "รีเซ็ตรหัสผ่าน" ต้องตั้งรหัสใหม่ตอนเข้าใช้ครั้งแรก
- session หมดอายุใน 12 ชั่วโมง และถูกตัดทันทีเมื่อ: ลบผู้ใช้, เปลี่ยน/รีเซ็ตรหัสผ่าน, รีเซ็ต 2FA (ทุก request ตรวจกับ D1 ผ่าน `server/middleware/session-guard.ts`)

admin จาก env มีสิทธิ์ก่อน user ใน D1 ที่ชื่อเดียวกัน — เปลี่ยนรหัส admin = แก้ env แล้ว redeploy

## หวยไทย

- เมนู sidebar แยกกลุ่ม **🇱🇦 หวยลาว** (`/lao`) กับ **🇹🇭 หวยไทย** (`/thai`) — หน้าหวยไทยใช้สีแดง หวยลาวใช้สีน้ำเงิน, ประวัติงวด/บันทึกการใช้งานมี badge + แท็บกรองชนิดหวย
- ประเภทแทง: 3 ตัวบน, 3 ตัวโต๊ด, 3 ตัวหน้า, 3 ตัวท้าย, 2 ตัวบน, 2 ตัวล่าง (อัตราจ่ายเริ่มต้น 900 / 150 / 450 / 450 / 90 / 90 แก้ได้ที่ตั้งค่างวด)
- ผลรางวัล: รางวัลที่ 1 (6 หลัก → 3 ตัวบน = 3 ท้าย, 2 ตัวบน = 2 ท้าย), เลขหน้า 3 ตัว 2 ชุด, เลขท้าย 3 ตัว 2 ชุด, เลขท้าย 2 ตัว
- โต๊ดถูกเมื่อเลขสลับตรงกับ 3 ตัวบน — ค่าเริ่มต้นนับตรงตัวด้วย ปิดได้ที่ตั้งค่างวด ("โต๊ดนับเลขตรงตัวด้วย", Admin) แล้วผลรางวัล ความเสี่ยง และคัดตัวเกินเพดานใช้กติกาเดียวกัน; ความเสี่ยง "3 ตัวบนรวม" คิด 3 ตัวบน + โต๊ดทั้งกลุ่ม + 2 ตัวบน ที่ออกจากรางวัลที่ 1 ใบเดียวกัน
- โพยด่วน: `123=50*20` (บน×โต๊ด), `12=100*50` (บน×ล่าง), `456 บน 30 โต๊ด 10`, `789 หน้า 40 ท้าย 40`, `34 ล่าง 25`, `123 กลับ = 10`

## งวด ประวัติ และบันทึก

- **ปิดรับโพย** (Admin): หลังปิดเพิ่ม/ลบโพยไม่ได้ ยังตัดส่งและใส่ผลได้
- **เริ่มงวดใหม่**: งวดเดิมถูกเก็บในเมนู "ประวัติงวด" อัตโนมัติ (โพย ผล กำไร/ขาดทุน) ดูย้อนหลัง/ส่งออก CSV ได้
- **บันทึกการใช้งาน**: ใครเพิ่ม/ลบโพย ตัดส่ง ใส่ผล แก้ตั้งค่า ปิดรับ เริ่มงวดใหม่ — โพยแต่ละรายการแสดง "คนคีย์"
- **คัดลอกสรุป**: ในตารางสรุปรายลูกค้า / ผลรายลูกค้า / ประวัติงวด กดแล้ววางใน LINE ได้เลย
- สำรองข้อมูล: D1 มี Time Travel ย้อนฐานข้อมูลได้ 30 วัน — `pnpm exec wrangler d1 time-travel restore lotto-luo --timestamp <เวลา>`
