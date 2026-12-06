// Pravi par ključeva za obaveštenja (VAPID). Pokreni jednom: node scripts/vapid.mjs
// i ubaci ispisane vrednosti u Netlify → Site configuration → Environment variables.
import { generateKeyPairSync } from "node:crypto";

const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const pub = publicKey.export({ format: "jwk" });
const priv = privateKey.export({ format: "jwk" });
const b64 = (buf) => buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const raw = Buffer.concat([Buffer.from([4]), Buffer.from(pub.x, "base64url"), Buffer.from(pub.y, "base64url")]);

console.log("VAPID_PUBLIC_KEY=" + b64(raw));
console.log("VAPID_PRIVATE_KEY=" + priv.d);
console.log("VAPID_SUBJECT=mailto:tvoj@email.rs");
console.log("\nPrivatni ključ nikome ne šalji i ne stavljaj na GitHub.");
