// Share links: stores read-only snapshots of single notes in Netlify Blobs.
import { getStore } from "@netlify/blobs";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const MAX_BYTES = 5_000_000;
const ID_PATTERN = /^[A-Za-z0-9_-]{24,64}$/;
const IMAGE_PATTERN = /^data:image\/(?:png|jpe?g|webp|gif);base64,/i;
const STORE_NAME = "shared-notes";

const digest = (value) => createHash("sha256").update(String(value)).digest();
const sameSecret = (a, b) => timingSafeEqual(digest(a), digest(b));

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "x-robots-tag": "noindex, nofollow",
      "referrer-policy": "no-referrer",
    },
  });
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readNote(req) {
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > MAX_BYTES) throw new HttpError(413, "This note is too large to share. Remove or shrink some photos.");
  const text = await req.text();
  if (Buffer.byteLength(text) > MAX_BYTES) throw new HttpError(413, "This note is too large to share. Remove or shrink some photos.");
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new HttpError(400, "The note could not be read.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "The note could not be read.");
  if (typeof body.content !== "string") throw new HttpError(400, "The note content is missing.");
  const drawing = body.drawing === undefined || body.drawing === null ? "" : body.drawing;
  if (typeof drawing !== "string" || (drawing !== "" && !IMAGE_PATTERN.test(drawing))) throw new HttpError(400, "The drawing is not a supported image.");
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 300) : "";
  return { title: title || "Untitled note", content: body.content, drawing };
}

function bearer(req) {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") || "");
  return match ? match[1] : "";
}

function tokenMatches(record, token) {
  if (!token || !record || typeof record.tokenHash !== "string") return false;
  const stored = Buffer.from(record.tokenHash, "hex");
  const given = digest(token);
  return stored.length === given.length && timingSafeEqual(stored, given);
}

export default async (req) => {
  try {
    const parts = new URL(req.url).pathname.replace(/\/+$/, "").split("/").filter(Boolean);
    const id = parts[2];
    const store = getStore(STORE_NAME);

    if (!id) {
      if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);
      const expected = process.env.SHARE_PASSCODE || "";
      if (expected.length < 8) {
        return reply({ error: "Sharing isn't set up yet. Add a SHARE_PASSCODE of at least 8 characters in Netlify, then redeploy." }, 503);
      }
      const given = req.headers.get("x-share-passcode") || "";
      if (!sameSecret(given, expected)) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        return reply({ error: "That sharing passcode isn't right." }, 401);
      }
      const note = await readNote(req);
      const newId = randomBytes(18).toString("base64url");
      const token = randomBytes(24).toString("base64url");
      const now = Date.now();
      const { modified } = await store.setJSON(
        newId,
        { ...note, createdAt: now, updatedAt: now, tokenHash: digest(token).toString("hex") },
        { onlyIfNew: true },
      );
      if (!modified) throw new Error("Link collision");
      return reply({ id: newId, token, updatedAt: now }, 201);
    }

    if (!ID_PATTERN.test(id)) return reply({ error: "This link isn't available." }, 404);

    if (req.method === "GET") {
      const record = await store.get(id, { type: "json", consistency: "strong" });
      if (!record) return reply({ error: "This link isn't available." }, 404);
      return reply({ title: record.title, content: record.content, drawing: record.drawing || "", updatedAt: record.updatedAt });
    }

    if (req.method === "PUT" || req.method === "DELETE") {
      const token = bearer(req);
      if (!token) return reply({ error: "A link key is required." }, 401);
      const record = await store.get(id, { type: "json", consistency: "strong" });
      if (!record) {
        return req.method === "DELETE" ? reply({ ok: true, missing: true }) : reply({ error: "This link isn't available." }, 404);
      }
      if (!tokenMatches(record, token)) return reply({ error: "The link key doesn't match." }, 403);
      if (req.method === "DELETE") {
        await store.delete(id);
        return reply({ ok: true });
      }
      const note = await readNote(req);
      const updatedAt = Date.now();
      await store.setJSON(id, { ...record, ...note, updatedAt });
      return reply({ updatedAt });
    }

    return reply({ error: "Method not allowed." }, 405);
  } catch (error) {
    if (error instanceof HttpError) return reply({ error: error.message }, error.status);
    console.error("share function error", error);
    return reply({ error: "Something went wrong on the server. Please try again." }, 500);
  }
};

export const config = { path: ["/api/share", "/api/share/*"] };
