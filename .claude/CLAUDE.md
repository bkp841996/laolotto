# lotto-luo — เจ้ามือหวยลาว 2 ตัว + หวยไทย 3/2 ตัว (แยกงวด)

<!-- ตรวจทานล่าสุด: 2026-12-04 — แก้โครงสร้าง/คำสั่ง/ไฟล์เมื่อไหร่ ให้อัปเดตไฟล์นี้กับ README.md ไปพร้อมกัน -->

Nuxt 4 (SPA, `ssr: false`) + Nitro server routes, deploy ที่ Cloudflare Workers (`nitro.preset: cloudflare_module`), ฐานข้อมูล Cloudflare D1, UI ใช้ Nuxt UI v4 + Tailwind v4 ทั้งหมด
persona / workflow (รอ "OK" ก่อนแก้โค้ด ฯลฯ) อยู่ใน CLAUDE.md ระดับ user แล้ว ไฟล์นี้เก็บเฉพาะเรื่องของโปรเจกต์

## คำสั่ง

- `pnpm dev` — http://localhost:3000 (Nitro จำลอง D1 ผ่าน wrangler เอง ข้อมูลอยู่ที่ `.wrangler/state/v3`)
- `pnpm test` — unit test (`node --test` ตามรายชื่อไฟล์ใน `package.json`; เพิ่มไฟล์ใหม่ต้องเพิ่มใน script ด้วย)
- `pnpm test:e2e` — build แล้วรัน `e2e/api.e2e.test.ts` กับ `wrangler dev` + D1 ชั่วคราว (ยิง HTTP จริง ~10 วิ) — แก้ server/auth/สิทธิ์ ต้องเพิ่มกรณีในไฟล์นี้
- `pnpm typecheck` — ใช้ `--checker golar` เพราะ TypeScript 7 ใช้กับ `vue-tsc` ไม่ได้
- `pnpm lint` — **พังอยู่**: typescript-eslint ยังไม่รองรับ TS 7 (ไม่ใช่ปัญหาโค้ด) อย่าเสียเวลาแก้
- `pnpm build` — output ที่ `.output/` + สร้าง `.output/server/wrangler.json` และ `.wrangler/deploy/config.json` (wrangler ที่ root จะอ่านไฟล์นี้แทน `wrangler.jsonc`)
- `pnpm db:migrate:local` / `pnpm db:migrate:remote` — apply migration
- `pnpm user:create <user> <pass> [--user] [--remote]` — สร้างบัญชีจาก CLI (ค่าเริ่มต้น admin)
- ทดสอบ build บน Worker จริง: `pnpm build && pnpm exec wrangler dev` (ต้องมี `.dev.vars`); เช็ก deploy: `pnpm exec wrangler deploy --dry-run`

ก่อนบอกว่าเสร็จ: `pnpm test` + `pnpm typecheck` ต้องผ่าน (แตะ server → `pnpm test:e2e` ด้วย)

## โครงสร้าง

- `shared/lotto/lottery.ts` — `Lottery = 'lao' | 'thai'` + ชื่อ/ธง
- `shared/lotto/engine.ts` + `state.ts` — หวยลาว (ห้ามรื้อ มี test เดิม)
- `shared/lotto/thai/` — หวยไทย: `state.ts` (`applyThaiCommand`), `engine.ts` (book/settle/auto-cut/parser/slip), `audit.ts`
- `shared/lotto/patch.ts` — `diffDraw()` ใช้กับงวดทุกชนิดใน `persistence`
- `shared/lotto/state.ts` — type `Draw`, `drawPatch()`, `applyDrawCommand()` (validate คำสั่งแก้งวดฝั่ง server)
- `server/utils/` — `db.ts` (`useDB(event)`), `draw.ts` (อ่าน/เขียนงวด), `auth.ts` (`requireAdmin`, `UserRow`), `totp.ts`, `safe-equal.ts` — export ในนี้ auto-import ให้ server routes
- `server/api/` — `draw/` (งวด), `auth/` (login + 2fa), `users/` (Admin เท่านั้น), `me/password`
- `app/composables/useDraw.ts` — `useDraw()` (ลาว) / `useThaiDraw()` (ไทย) store แยก + `startDrawSync()` sync ทั้งสองหวยจาก layout
- `app/lib/persistence.ts` — ส่ง patch + version ไป API, จัดการ 409
- `app/lib/draw-view.ts` — ตรรกะหน้าจอแบบ pure (กรอง/เรียง/สรุป/CSV/เลขอั้น) มี test
- `app/layouts/default.vue` — sidebar (`UDashboardGroup`) + เริ่ม sync งวด; หน้า `login.vue` ใช้ `layout: false`
- หน้า: `/` → redirect ไปหวยล่าสุด, `/lao` + `/lao/settings`, `/thai` + `/thai/settings` (component ไทยอยู่ `app/components/thai/`), `/history` + `/history/[id]` ประวัติงวด, `/activity` บันทึกการใช้งาน (Admin), `/settings` ตั้งค่าระบบ, `/login`
- `shared/lotto/audit.ts` — แปลงคำสั่งเป็นรายการบันทึก (`describeCommand`, `mergeDetail`)
- `migrations/000N_*.sql` — schema D1

## ข้อมูลงวด (สำคัญ)

- D1 ตาราง `draws` แถวละหวย (`lottery` PK) เก็บ JSON + `version` กันเขียนทับ: client ส่ง `{ version, command }` ไป `/api/draw/[lottery]/commands` → `409` ถ้า version ไม่ตรง
- `server/utils/draw.ts` เลือก module ต่อหวย (`LotteryModule`: initial/normalize/apply/describe/summarize) — เพิ่มหวยใหม่ = เพิ่ม module + ค่าใน CHECK ของ `draws`/`draw_history`
- เพิ่ม field ใหม่ในงวด ต้องแก้ initial + FIELDS + validation ใน apply command ของหวยนั้น ไม่งั้น server ปฏิเสธ
- แก้ state ฝั่ง client แล้วต้องเรียก `save()` เอง (ไม่มี deep watcher); ล้างฟอร์มใน callback `save(() => ...)` เพื่อไม่ให้ข้อมูลที่พิมพ์หายตอน 409
- clone state ด้วย JSON เท่านั้น — `structuredClone` ใช้กับ reactive proxy ของ Vue ไม่ได้
- กฎสิทธิ์อยู่ใน `applyDrawCommand(draw, command, actor)`: reset / `settings` / `closed` = Admin (โยน `DrawForbiddenError` → 403), งวด `closed` ห้ามแก้ `bets` (TypeError → 400); `createdBy` ประทับจาก actor เสมอ
- `editDraw` เขียน UPDATE draw + audit + เก็บประวัติ (ตอน reset) ใน `db.batch()` เดียว; statement รองมีเงื่อนไข `write_token` ให้มีผลเฉพาะเมื่อ UPDATE ชนะ lock — เพิ่ม statement ใหม่ต้องใช้ `guarded()` แบบเดียวกัน
- อ่าน state จาก D1 ผ่าน `normalizeDraw()` เสมอ (งวดเก่าอาจไม่มี field ใหม่)

## Auth / สิทธิ์

- login 2 ขั้น: รหัสผ่าน + Turnstile → รหัส TOTP 6 หลัก ระหว่างรอรหัสเก็บ `secure.pendingUserId` ใน session (ไม่ส่งถึง browser)
- 2FA บังคับทุกบัญชีใน D1; ผิดครบ 5 ครั้ง (นับใน D1 คอลัมน์ `totp_failures`) ต้อง login ใหม่
- admin จาก env (`NUXT_ADMIN_USERNAME` / `NUXT_ADMIN_PASSWORD`) มี `user.id = 0`, ข้าม 2FA โดยตั้งใจ, ชนะ user ใน D1 ที่ชื่อเดียวกัน (ไม่สนตัวพิมพ์)
- `server/middleware/session-guard.ts` ตรวจ session ทุก `/api/**` กับ D1 (`token_version`, role, `must_change_password`) — ถูกลบ/เปลี่ยนรหัส/รีเซ็ต 2FA = 401 ทันที; ต้องเปลี่ยนรหัส = 403 ยกเว้น `/api/me/password`
- ใน route ใช้ `requireAuthUser(event)` / `requireAdmin(event)` (ได้ user สดจาก D1) ห้ามเชื่อ `session.user.role` จาก cookie
- การกระทำที่ทำให้ session เดิมต้องหมดอายุ → `token_version = token_version + 1`; การกระทำเรื่องบัญชีต้อง `writeAudit()` ใน batch เดียวกัน
- รหัส TOTP ใช้ครั้งเดียว (`totp_last_step`); ตรวจรหัสผ่านผ่าน `verifyPasswordFor()` (กันเดาชื่อผู้ใช้จากเวลา)
- secret session คือ `NUXT_APP_SECRET` (nuxt-auth-utils รุ่นนี้ไม่ใช้ `NUXT_SESSION_PASSWORD` แล้ว)
- เทียบรหัสจาก env ด้วย `safeEqual()` เสมอ ห้ามใช้ `===`

## Database / migration

- เพิ่ม migration เป็นไฟล์ใหม่ `migrations/000N_*.sql` เท่านั้น ห้ามแก้ไฟล์ที่ apply ไปแล้ว
- หลังเพิ่ม: `pnpm db:migrate:local` และแจ้งผู้ใช้ให้รัน `pnpm db:migrate:remote` ก่อน deploy
- `server/draw.test.ts` รันทุก migration ด้วย `node:sqlite` (ตรวจว่าข้อมูลลาวเดิมย้ายครบ) — แก้ schema ต้องให้ test นี้ผ่าน

## Test

- ไฟล์ที่ถูก import จาก test (`app/lib/draw-view.ts`, `server/utils/totp.ts`, `server/utils/safe-equal.ts`, `shared/lotto/**`) ต้อง pure: import แบบ relative พร้อม `.ts` ห้ามใช้ alias `#shared` / `~` หรือ auto-import ของ Nuxt
- test ใช้ `node:assert` + `node:test` ไม่มี framework

## UI conventions

- ใช้ component ของ Nuxt UI ทั้งหมด (`UForm` + Zod, `UFormField`, `UInput`, `UInputNumber`, `UTable`, `UTabs`, `UModal` …) ห้ามเขียน HTML/CSS เองถ้ามี component แทนได้
- ไฟล์ `.vue` เรียง `<template>` ก่อน `<script setup lang="ts">`
- ข้อความ UI เป็นภาษาไทยทั้งหมด (เมนู: แดชบอร์ด / ตั้งค่างวด / ตั้งค่าระบบ)
- สีประจำหวย: ครอบด้วย `data-lottery="thai"` → `--ui-primary` เป็นสีแดง (`main.css`); badge ชนิดหวยในตารางรวมใช้ `color="primary"` + `data-lottery`
- Golar พลาดกับ import ที่ใช้ใน arrow function ใน template → ต่อข้อความใน script แทน
- ยืนยันการกระทำใช้ `useConfirmDialog()` (ปุ่ม ยกเลิก / ยืนยันหรือตกลง) แจ้งผลใช้ `useToast()` — ห้าม `confirm()` / `alert()`
- อย่าเปิด modal จาก item ของ `UDropdownMenu` (ชนกันแล้วกดยืนยันเอง) ใช้ปุ่มตรงแทน
- `useTemplateRef('x')` ต้องใช้ key คนละชื่อกับตัวแปรที่รับค่า ไม่งั้น ref เป็น null
- สีใช้ token ของ Nuxt UI (`text-muted`, `bg-default`, `text-success` …) ธีมอยู่ที่ `app/assets/main.css` (`:root` = light, `.dark` = dark)
- ปุ่ม/แท็บ/badge solid สีเข้มบังคับตัวขาวใน `app/app.config.ts` — เพิ่มสีใหม่ต้องเพิ่มที่นั่นด้วย
- ฟอนต์ K2D, `html { font-size: 106.25% }` → breakpoint ของ Tailwind (rem) ใหญ่ขึ้นตาม (`lg` ≈ 1088px)
- เช็ก responsive ที่ 390px / 820px / 1440px ทั้ง light และ dark

## Env และไฟล์ลับ

- ค่าที่ต้องมี (ดู `.env.example`): `NUXT_APP_SECRET`, `NUXT_PUBLIC_TURNSTILE_SITE_KEY`, `NUXT_TURNSTILE_SECRET_KEY`, `NUXT_ADMIN_USERNAME`, `NUXT_ADMIN_PASSWORD`
- ตอน dev ใช้ Turnstile test key ใน `.env` (`1x00000000000000000000AA` / `1x0000000000000000000000000000000AA`)
- ห้ามอ่าน/แสดงค่าใน `.env`, `.dev.vars` และห้าม commit ไฟล์พวกนี้ + `.wrangler/`
- แก้ `.env` ระหว่าง `pnpm dev` → server รีสตาร์ทและหน้าเว็บ reload เอง

## Deploy

Cloudflare Workers Builds ต่อกับ GitHub repo `bkp841996/laolotto`: build `pnpm run build`, deploy `npx wrangler deploy`, Worker ชื่อ `laolotto` (ต้องตรงกับ `name` ใน `wrangler.jsonc`), D1 binding `DB`
- build variables: `NODE_VERSION=22` + `PNPM_VERSION=10.33.2` (ต้องตรงกับ `packageManager` ใน `package.json`; อัปเกรด pnpm ต้องแก้ทั้งสองที่)
- runtime secrets ตั้งใน Dashboard; `keep_vars: true` กัน deploy ลบตัวแปร
- deploy ไม่รัน migration — เพิ่มไฟล์ใน `migrations/` แล้วต้องรัน `pnpm db:migrate:remote` (ต้อง `wrangler login`)
- ขั้นตอนเต็มอยู่ใน `README.md`
