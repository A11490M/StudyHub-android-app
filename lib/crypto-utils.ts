// SHA-256 password hashing using the Web Crypto API
// Works on both React Native (via JSI) and Web

export async function hashPassword(password: string): Promise<string> {
  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(password + "studyhub_salt_v1");
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch (_) {
    // Fallback: simple deterministic hash if crypto.subtle unavailable
    let hash = 0;
    const str = password + "studyhub_salt_v1";
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(16).padStart(8, "0");
  }
}

export async function verifyPassword(input: string, hashed: string): Promise<boolean> {
  const inputHash = await hashPassword(input);
  return inputHash === hashed;
}
