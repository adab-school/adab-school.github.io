const staffContext = new TextEncoder();

function asciiDigits(text) {
  return text.replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15));
}

function readBase64(text) {
  return Uint8Array.from(atob(text), char => char.charCodeAt(0));
}

async function loadStaffEnvelope() {
  if (location.protocol === "file:") {
    if (!globalThis.adabStaffEnvelope) {
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "./staff-data/offline.js";
        script.onload = resolve;
        script.onerror = () => { script.remove(); reject(new Error("Data unavailable")); };
        document.head.append(script);
      });
    }
    return globalThis.adabStaffEnvelope;
  }
  const response = await fetch("./staff-data/staff.json", { cache: "no-cache" });
  if (!response.ok) throw new Error("Data unavailable");
  return response.json();
}

async function unlockStaff(envelope, code, password) {
  if (envelope?.version !== 1) throw new Error("Unsupported data");
  const material = await crypto.subtle.importKey("raw", staffContext.encode(`${code}:${password}`), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600_000, salt: readBase64(envelope.salt) },
    material, { name: "AES-GCM", length: 256 }, false, ["decrypt"],
  );
  const plaintext = await crypto.subtle.decrypt({
    name: "AES-GCM", iv: readBase64(envelope.iv), additionalData: staffContext.encode("adab:staff:v1"),
  }, key, readBase64(envelope.ciphertext));
  return JSON.parse(new TextDecoder().decode(plaintext));
}
