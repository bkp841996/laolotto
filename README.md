# Lotto Luo

แดชบอร์ดเจ้ามือหวยลาว 2 ตัว (port มาจาก `lao-lotto`) — Nuxt 4 + Nitro repo เดียว, เก็บข้อมูลใน Cloudflare D1, มีระบบล็อกอิน (username/password + Turnstile), deploy บน Cloudflare Pages

## โครงสร้าง

| ที่ | หน้าที่ |
| --- | --- |
| `shared/lotto/` | engine คำนวณ + validate คำสั่งแก้งวด (ใช้ทั้ง client และ server) |
| `server/api/draw/` | `GET /api/draw`, `POST /api/draw/commands` (ต้องล็อกอิน, กันเขียนทับด้วยเลข version → `409`) |
| `server/api/auth/` | ล็อกอิน 2 ขั้น: รหัสผ่าน + Turnstile → รหัส 2FA (TOTP) → session cookie |
| `server/api/users/`, `server/api/me/` | จัดการผู้ใช้ (เฉพาะ Admin) และเปลี่ยนรหัสผ่านตัวเอง |
| `migrations/` | schema D1 (`draw`, `users` + role / 2FA) |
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
pnpm build && pnpm exec wrangler pages dev dist
```

คำสั่งอื่น: `pnpm test` (engine + กันเขียนทับ), `pnpm typecheck`

## ขึ้น Cloudflare Pages

1. สร้างฐานข้อมูล แล้วเอา `database_id` ที่ได้ไปใส่ใน `wrangler.jsonc`
   ```bash
   pnpm exec wrangler login
   pnpm exec wrangler d1 create lotto-luo
   ```
2. สร้างตาราง + user บน production
   ```bash
   pnpm db:migrate:remote
   pnpm user:create somchai 'รหัสผ่านยาวๆ' --remote   # ไม่บังคับ ถ้าใช้แค่ admin จาก env
   ```
3. สร้าง Turnstile widget ใน Cloudflare Dashboard ใส่ domain ของ Pages (เช่น `lotto-luo.pages.dev`)
4. Push repo ขึ้น GitHub → Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git
   - Build command: `pnpm build`
   - Build output directory: `dist`
   - D1 binding `DB` อ่านจาก `wrangler.jsonc` ให้เอง
5. ตั้ง Environment variables (Settings → Variables and Secrets) แล้ว redeploy
   - `NUXT_APP_SECRET` — สุ่มด้วย `openssl rand -base64 32` (ใช้ seal session cookie)
   - `NUXT_PUBLIC_TURNSTILE_SITE_KEY`, `NUXT_TURNSTILE_SECRET_KEY` — จาก Turnstile widget
   - `NUXT_ADMIN_USERNAME`, `NUXT_ADMIN_PASSWORD` — บัญชี admin (ตั้งเป็น Secret) ล็อกอินได้โดยไม่ต้องมี user ใน D1
   - `NODE_VERSION` = `22`, `PNPM_VERSION` = `10.33.2` (ต้องตรงกับ `packageManager` ใน `package.json` — ค่าเริ่มต้นของ Cloudflare เป็น pnpm 9 ซึ่ง install ไม่ผ่าน)

เปลี่ยน `NUXT_APP_SECRET` เมื่อไหร่ ทุกคนจะโดน logout

## บัญชีผู้ใช้และ 2FA

- **Admin** จัดการผู้ใช้ได้ที่เมนู "ตั้งค่าระบบ" (เพิ่ม / ลบ / รีเซ็ต 2FA) — **User** ใช้แดชบอร์ดและตั้งค่างวดได้
- ทุกบัญชีใน D1 ต้องใช้ 2FA: login ครั้งแรกจะให้สแกน QR ด้วยแอป Authenticator แล้วใส่รหัส 6 หลัก ปิดเองไม่ได้
- ทำมือถือหาย: ให้ Admin กด "รีเซ็ต 2FA" ผู้ใช้จะสแกน QR ใหม่ตอน login ครั้งถัดไป
- ใส่รหัส 2FA ผิด 5 ครั้งต้องเริ่ม login ใหม่ (ผ่าน Turnstile อีกรอบ)

admin จาก env มีสิทธิ์ก่อน user ใน D1 ที่ชื่อเดียวกัน — เปลี่ยนรหัส admin = แก้ env แล้ว redeploy
