import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";

const COOKIE = "athar_admin";
const MEMBER_COOKIE = "athar_member";
const LEADER_COOKIE = "athar_leader";
const WEEK = 60 * 60 * 24 * 7;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function sessionSecret() {
  return process.env.ADMIN_SESSION_SECRET ?? "";
}

export function passwordsMatch(input: string, expected: string) {
  const left = createHash("sha256").update(input).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

function sign(payload: string) {
  return createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
}

export async function readAdminSession() {
  await connection();
  if (!sessionSecret()) return false;
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value ?? "";
  const [version, exp, mac] = raw.split(".");
  if (version !== "v1" || !exp || !mac) return false;

  const expected = sign(`${version}.${exp}`);
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return false;

  const expires = Number(exp);
  return Number.isFinite(expires) && expires > Date.now();
}

export async function writeAdminSession() {
  const payload = `v1.${Date.now() + WEEK * 1000}`;
  const jar = await cookies();
  jar.set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: WEEK,
  });
}

export async function clearAdminSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

async function readSignedCookie(name: string, version: string) {
  await connection();
  if (!sessionSecret()) return false;
  const jar = await cookies();
  const raw = jar.get(name)?.value ?? "";
  const [found, exp, mac] = raw.split(".");
  if (found !== version || !exp || !mac) return false;

  const expected = sign(`${found}.${exp}`);
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return false;

  const expires = Number(exp);
  return Number.isFinite(expires) && expires > Date.now();
}

function writeSignedCookie(name: string, version: string) {
  const payload = `${version}.${Date.now() + WEEK * 1000}`;
  return cookies().then((jar) => {
    jar.set(name, `${payload}.${sign(payload)}`, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: WEEK,
    });
  });
}

export async function readMemberSession() {
  return readSignedCookie(MEMBER_COOKIE, "m1");
}

export async function writeMemberSession() {
  await writeSignedCookie(MEMBER_COOKIE, "m1");
}

export async function clearMemberSession() {
  const jar = await cookies();
  jar.delete(MEMBER_COOKIE);
}

export async function readLeaderSession(): Promise<{ groupId: string } | null> {
  await connection();
  if (!sessionSecret()) return null;
  const jar = await cookies();
  const raw = jar.get(LEADER_COOKIE)?.value ?? "";
  const [version, groupId, exp, mac] = raw.split(".");
  if (version !== "l1" || !groupId || !UUID_RE.test(groupId) || !exp || !mac) return null;

  const expected = sign(`${version}.${groupId}.${exp}`);
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;

  const expires = Number(exp);
  if (!Number.isFinite(expires) || expires <= Date.now()) return null;
  return { groupId };
}

export async function writeLeaderSession(groupId: string) {
  if (!UUID_RE.test(groupId)) return;
  const payload = `l1.${groupId}.${Date.now() + WEEK * 1000}`;
  const jar = await cookies();
  jar.set(LEADER_COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: WEEK,
  });
}

export async function clearLeaderSession() {
  const jar = await cookies();
  jar.delete(LEADER_COOKIE);
}

export function hashPasscode(passcode: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(passcode, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPasscode(passcode: string, stored: string) {
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const derived = scryptSync(passcode, salt, 32);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}
