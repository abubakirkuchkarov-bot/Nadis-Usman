/**
 * Creates the owner account in the PRODUCTION database, or sets a new password for it.
 * Run: npm run owner:production   (needs `vercel login` and the linked project)
 * The password is typed by the owner, is not shown and is not saved anywhere.
 * `-- --local` uses DATABASE_URL from the environment instead (for testing).
 */
import { execSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import readline from "node:readline";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { parse } from "dotenv";
import { PrismaClient } from "../src/generated/prisma/client";

function productionUrl(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "nds-"));
  try {
    const file = path.join(dir, "env");
    execSync(`vercel env pull "${file}" --environment=production --yes`, { stdio: "ignore" });
    const url = parse(readFileSync(file)).DATABASE_URL ?? "";
    if (!url || /@(localhost|127\.0\.0\.1)/.test(url)) throw new Error("Не удалось получить адрес базы с Vercel. Выполните: vercel login");
    return url;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

let muted = false;
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
const out = rl as unknown as { _writeToOutput?: (s: string) => void };
const write = out._writeToOutput?.bind(rl);
out._writeToOutput = (s) => { if (!muted || s.includes("\n")) write?.(s); };
const lines = rl[Symbol.asyncIterator]();
async function ask(question: string, hidden = false) {
  process.stdout.write(question);
  muted = hidden;
  const { value } = await lines.next();
  muted = false;
  return String(value ?? "").trim();
}

async function main() {
  const url = process.argv.includes("--local") ? process.env.DATABASE_URL! : productionUrl();
  console.log(`База: ${new URL(url).hostname}`);
  const email = (await ask("E-mail владельца: ")).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Неверный e-mail");
  const password = await ask("Новый пароль (не меньше 12 символов, на экране не виден): ", true);
  if (password.length < 12) throw new Error("Пароль короче 12 символов");
  if ((await ask("Повторите пароль: ", true)) !== password) throw new Error("Пароли не совпали");

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.staffUser.findUnique({ where: { email } });
    if (user && user.role !== "OWNER") throw new Error("Этот e-mail уже занят другим сотрудником");
    if (user) {
      await prisma.staffUser.update({ where: { id: user.id }, data: { passwordHash } });
      await prisma.staffSession.deleteMany({ where: { staffId: user.id } });
      console.log("Готово: пароль владельца изменён.");
    } else {
      await prisma.staffUser.create({ data: { email, name: "Owner", role: "OWNER", passwordHash } });
      console.log("Готово: владелец создан.");
    }
  } finally {
    await prisma.$disconnect();
  }
}

main()
  .catch((e) => { console.error(`Ошибка: ${e instanceof Error ? e.message : e}`); process.exitCode = 1; })
  .finally(() => rl.close());
