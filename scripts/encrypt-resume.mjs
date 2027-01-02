// Builds the gated resume for /generate: compiles resume/resume.typ WITH the
// real phone number, then encrypts the resulting PDF so the static site ships
// only ciphertext. The page decrypts it in the browser and shows the PDF.
//
//   First time, or to change the password:
//     CONTACT_PHONE="+65 ..." PASSWORD="..." node scripts/encrypt-resume.mjs
//   Every time after that:
//     pnpm resume:gated        (no password or phone needed)
//
// Output: public/generate/resume.enc.json  (ciphertext of the PDF bytes)
//
// It also encrypts the other documents (transcripts and so on) with the same key,
// into public/generate/documents.enc.json. They live OUTSIDE the repo, in
// ~/.config/kohan/documents (or $GATED_DOCS_DIR), listed in its documents.json:
//   [{ "title": "Polytechnic transcript", "file": "poly.pdf", "drive": "<file id>" }]
// "drive" is optional: the document's id on drive.kohan.sh, for its "Open in Drive" link.
// Titles and file names are inside the ciphertext too. CI has no such folder, so
// there the existing documents file is left alone.
//
// Given PASSWORD, the script derives the AES key with PBKDF2 once and saves the
// derived key, its salt and the phone number to a local key file OUTSIDE the
// repo (~/.config/kohan/gated-resume.json, or $GATED_KEY_FILE). Later runs reuse
// that key and salt, so the same /generate password keeps working and the
// password itself is never needed again. The key file decrypts the gated resume:
// never commit or share it. With no PASSWORD and no key file, a random
// passphrase is generated and printed. The plaintext PDF is written to a temp
// file only, then deleted.

import { execFileSync } from "child_process";
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "fs";
import { resolve, join, dirname } from "path";
import { tmpdir, homedir } from "os";
import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes, timingSafeEqual } from "crypto";

const ITERATIONS = 600_000; // OWASP 2023 floor for PBKDF2-HMAC-SHA256
const KEY_BYTES = 32; // AES-256
const SALT_BYTES = 16;
const NONCE_BYTES = 12;

const ROOT = resolve(import.meta.dirname, "..");
const RESUME_TYP = join(ROOT, "resume", "resume.typ");
const OUT_DIR = join(ROOT, "public", "generate");
const OUT = join(OUT_DIR, "resume.enc.json");
const TMP_PDF = join(tmpdir(), `gated-resume-${process.pid}.pdf`);
const KEY_FILE = process.env.GATED_KEY_FILE || join(homedir(), ".config", "kohan", "gated-resume.json");

const saved = existsSync(KEY_FILE) ? JSON.parse(readFileSync(KEY_FILE, "utf8")) : null;

const phone = (process.env.CONTACT_PHONE || saved?.phone || "").trim();
if (!phone) {
  console.error("  ✗ Set CONTACT_PHONE so the gated PDF carries the real number:");
  console.error('     CONTACT_PHONE="+65 ..." PASSWORD="..." node scripts/encrypt-resume.mjs');
  process.exit(1);
}

// 1. Compile the resume with the real phone into a temp PDF.
try {
  execFileSync("typst", ["compile", RESUME_TYP, "--input", `phone=${phone}`, TMP_PDF], {
    stdio: "inherit",
  });
} catch {
  console.error("  ✗ typst compile failed (is typst installed?).");
  process.exit(1);
}
const pdf = readFileSync(TMP_PDF);
rmSync(TMP_PDF, { force: true });

if (!pdf.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
  console.error("  ✗ compiled output is not a PDF.");
  process.exit(1);
}

// 2. Get the AES key: derive it from PASSWORD, reuse the saved key, or (first
//    run with neither) derive it from a fresh random passphrase.
const b62 = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const randomPassphrase = (n = 24) => {
  const bytes = randomBytes(n);
  let out = "";
  for (let i = 0; i < n; i += 1) out += b62[bytes[i] % b62.length];
  return out;
};

let salt;
let key;
let generatedPassword = null;
if (process.env.PASSWORD || !saved) {
  const password = process.env.PASSWORD || (generatedPassword = randomPassphrase());
  salt = randomBytes(SALT_BYTES);
  key = pbkdf2Sync(password, salt, ITERATIONS, KEY_BYTES, "sha256");
} else {
  if (saved.iterations !== ITERATIONS || saved.keyBytes !== KEY_BYTES) {
    console.error(`  ✗ ${KEY_FILE} uses different KDF settings; re-run once with PASSWORD=...`);
    process.exit(1);
  }
  salt = Buffer.from(saved.salt, "base64");
  key = Buffer.from(saved.key, "base64");
}

// Save (or refresh) the local key file so later runs need no password or phone.
mkdirSync(dirname(KEY_FILE), { recursive: true });
writeFileSync(
  KEY_FILE,
  JSON.stringify(
    {
      note: "Derived key for kohan.sh/generate. It decrypts the gated resume: never commit or share.",
      kdf: "PBKDF2",
      hash: "SHA-256",
      iterations: ITERATIONS,
      keyBytes: KEY_BYTES,
      salt: salt.toString("base64"),
      key: key.toString("base64"),
      phone,
    },
    null,
    2,
  ) + "\n",
  { mode: 0o600 },
);

// 3. Encrypt the PDF bytes (AES-256-GCM, fresh random nonce every run).
const nonce = randomBytes(NONCE_BYTES);
const cipher = createCipheriv("aes-256-gcm", key, nonce);
const ct = Buffer.concat([cipher.update(pdf), cipher.final()]);
const tag = cipher.getAuthTag();

const b64 = (buf) => Buffer.from(buf).toString("base64");
const blob = {
  kdf: "PBKDF2",
  hash: "SHA-256",
  iterations: ITERATIONS,
  keyBytes: KEY_BYTES,
  cipher: "AES-256-GCM",
  salt: b64(salt),
  nonce: b64(nonce),
  tag: b64(tag),
  ciphertext: b64(ct),
  pdfBytes: pdf.length,
};

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT, JSON.stringify(blob, null, 2) + "\n");

// Same key, fresh nonce: every other document in one encrypted bundle.
const DOCS_DIR = process.env.GATED_DOCS_DIR || join(homedir(), ".config", "kohan", "documents");
const DOCS_LIST = join(DOCS_DIR, "documents.json");
const DOCS_OUT = join(OUT_DIR, "documents.enc.json");
if (existsSync(DOCS_LIST)) {
  const docs = JSON.parse(readFileSync(DOCS_LIST, "utf8")).map(({ title, file, drive }) => {
    const bytes = readFileSync(join(DOCS_DIR, file));
    if (!bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
      console.error(`  ✗ ${file} is not a PDF.`);
      process.exit(1);
    }
    return { title, file, drive, data: b64(bytes) };
  });
  const plain = Buffer.from(JSON.stringify(docs));
  const docNonce = randomBytes(NONCE_BYTES);
  const docCipher = createCipheriv("aes-256-gcm", key, docNonce);
  const docCt = Buffer.concat([docCipher.update(plain), docCipher.final()]);
  writeFileSync(DOCS_OUT, JSON.stringify({ nonce: b64(docNonce), tag: b64(docCipher.getAuthTag()), ciphertext: b64(docCt) }) + "\n");
  const check = createDecipheriv("aes-256-gcm", key, docNonce);
  check.setAuthTag(docCipher.getAuthTag());
  if (!timingSafeEqual(Buffer.concat([check.update(docCt), check.final()]), plain)) {
    console.error("  ✗ documents round-trip verification failed.");
    process.exit(1);
  }
  console.log(`  ✓ Encrypted ${docs.length} other document(s) -> public/generate/documents.enc.json`);
} else if (process.env.PASSWORD && existsSync(DOCS_OUT)) {
  console.warn("  ! The password changed but the documents folder is missing: documents.enc.json still needs the old one.");
}

// 4. Round-trip: decrypt and compare to the source PDF before shipping.
const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(blob.nonce, "base64"));
decipher.setAuthTag(Buffer.from(blob.tag, "base64"));
const back = Buffer.concat([decipher.update(Buffer.from(blob.ciphertext, "base64")), decipher.final()]);
if (!timingSafeEqual(back, pdf)) {
  console.error("  ✗ round-trip verification failed.");
  process.exit(1);
}

// The old contact-JSON blob is obsolete once the PDF is the gated artifact.
rmSync(join(OUT_DIR, "contact.enc.json"), { force: true });

console.log("\n  ✓ Encrypted resume PDF -> public/generate/resume.enc.json");
console.log(`      ${(pdf.length / 1024).toFixed(1)} KB PDF, ${blob.kdf}-${blob.hash} ${ITERATIONS.toLocaleString()} iters, ${blob.cipher}`);
console.log(`      key file: ${KEY_FILE}`);
if (generatedPassword) {
  console.log("\n  PASSWORD for /generate (save this; re-run with PASSWORD=... to change it):");
  console.log(`    ${generatedPassword}`);
}
