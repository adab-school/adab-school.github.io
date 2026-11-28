const encoder = new TextEncoder();

export function asciiDigits(text) {
  return text.replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15));
}

export function normalizeName(text) {
  return text.normalize("NFKC").toLowerCase()
    .replace(/[يى]/gu, "ی").replace(/ك/gu, "ک")
    .replace(/[\s\u200b-\u200f\u202a-\u202e\u2060\ufeff\u0640\u064b-\u065f\u0670\u2010-\u2014-]/gu, "");
}

export function parseStudentId(value) {
  const match = /^adab\s*0*([1-9][0-9]{0,3})$/i.exec(asciiDigits(value).trim());
  return match ? Number(match[1]) : null;
}

export async function recordId(school, classId, row) {
  const hash = await crypto.subtle.digest("SHA-256", encoder.encode(`adab:v1:${school}:${classId}:${row}`));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

const decode = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));

export async function openRecord(record, id, name) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(normalizeName(name)), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt: decode(record.salt) },
    material, { name: "AES-GCM", length: 256 }, false, ["decrypt"],
  );
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: decode(record.iv), additionalData: encoder.encode(id) },
    key, decode(record.ciphertext),
  );
  return JSON.parse(new TextDecoder().decode(plaintext));
}
