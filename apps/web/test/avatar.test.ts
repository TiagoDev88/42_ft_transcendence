import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import { GET } from "../src/app/avatars/[file]/route";
import {
  AVATAR_MAX_BYTES,
  avatarDir,
  deleteAvatarFile,
  detectAvatarType,
  isAvatarFileName,
  ownAvatarFile,
  readAvatarFile,
  readAvatarUpload,
  saveAvatarFile,
} from "../src/lib/avatar-files";

// Avatar files (#42): type from the first bytes, file names, size limit, and
// the folder. No database: the routes that change User.image are covered by
// scripts/smoke/avatar.sh.

const JPG = [0xff, 0xd8, 0xff, 0xe0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const WEBP = [...Buffer.from("RIFF"), 0x24, 0x00, 0x00, 0x00, ...Buffer.from("WEBPVP8 ")];
const PDF = [...Buffer.from("%PDF-1.7\n")];

const NAME = "9b1f6e2a-4c3d-4e5f-8a7b-1c2d3e4f5a6b.webp";

// A file of `size` bytes that starts with `head`.
function bytes(head: number[], size = 64): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(Math.max(size, head.length));
  out.set(head);
  return out;
}

function upload(form: FormData | string, headers: Record<string, string> = {}): Request {
  return new Request("https://localhost/api/me/avatar", { method: "PUT", body: form, headers });
}

function formWith(file: Uint8Array<ArrayBuffer>, name = "photo.png", type = "image/png"): FormData {
  const form = new FormData();
  form.append("avatar", new File([file], name, { type }));
  return form;
}

// Every file test uses its own empty folder.
let dir: string;
before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "juno-avatar-test-"));
  process.env.AVATAR_DIR = dir;
});
after(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("detectAvatarType (magic bytes)", () => {
  test("JPG, PNG and WebP are recognised", () => {
    assert.equal(detectAvatarType(bytes(JPG)), "jpg");
    assert.equal(detectAvatarType(bytes(PNG)), "png");
    assert.equal(detectAvatarType(bytes(WEBP)), "webp");
  });

  test("a PDF, a GIF or text is refused", () => {
    assert.equal(detectAvatarType(bytes(PDF)), null);
    assert.equal(detectAvatarType(bytes([...Buffer.from("GIF89a")])), null);
    assert.equal(detectAvatarType(bytes([...Buffer.from("<svg xmlns=")])), null);
  });

  test("RIFF that is not WebP (a WAV sound) is refused", () => {
    const wav = [...Buffer.from("RIFF"), 0x24, 0, 0, 0, ...Buffer.from("WAVE")];
    assert.equal(detectAvatarType(bytes(wav)), null);
  });

  test("too short or empty is refused", () => {
    assert.equal(detectAvatarType(new Uint8Array()), null);
    assert.equal(detectAvatarType(new Uint8Array([0xff, 0xd8])), null);
    assert.equal(detectAvatarType(new Uint8Array(PNG.slice(0, 7))), null);
    assert.equal(detectAvatarType(new Uint8Array([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEB")])), null);
  });
});

describe("file names (path traversal)", () => {
  test("a UUID v4 with our extensions is valid", () => {
    assert.equal(isAvatarFileName(NAME), true);
    assert.equal(isAvatarFileName(NAME.replace(".webp", ".jpg")), true);
    assert.equal(isAvatarFileName(NAME.replace(".webp", ".png")), true);
  });

  test("anything else is refused", () => {
    for (const name of [
      "../../etc/passwd",
      `../${NAME}`,
      `${NAME}/..`,
      `a/${NAME}`,
      "photo.png",
      NAME.toUpperCase(),
      NAME.replace(".webp", ".gif"),
      NAME.replace(".webp", ".png.html"),
      `${NAME}\n`,
      `${NAME}%00.png`,
      // Version 1 UUID: not from randomUUID.
      "9b1f6e2a-4c3d-1e5f-8a7b-1c2d3e4f5a6b.png",
      "",
    ]) {
      assert.equal(isAvatarFileName(name), false, name);
    }
  });

  test("ownAvatarFile: only our own /avatars/ paths", () => {
    assert.equal(ownAvatarFile(`/avatars/${NAME}`), NAME);
    assert.equal(ownAvatarFile(null), null);
    assert.equal(ownAvatarFile(NAME), null);
    assert.equal(ownAvatarFile(`/avatars/../${NAME}`), null);
    assert.equal(ownAvatarFile(`https://example.com/avatars/${NAME}`), null);
    // An OAuth user's picture (#124) is never one of our files.
    assert.equal(ownAvatarFile("https://avatars.githubusercontent.com/u/1?v=4"), null);
  });
});

describe("readAvatarUpload (field, type and size)", () => {
  test("a PNG in the field avatar is accepted", async () => {
    const result = await readAvatarUpload(upload(formWith(bytes(PNG))));
    assert.equal(result.ok, true);
    assert.equal(result.ok && result.type, "png");
  });

  test("the type comes from the content, not from the name or Content-Type", async () => {
    // Named .png, sent as image/png, but really a PDF.
    assert.deepEqual(await readAvatarUpload(upload(formWith(bytes(PDF)))), { ok: false });
    // Named .pdf, sent as application/pdf, but really a JPG: stored as jpg.
    const result = await readAvatarUpload(upload(formWith(bytes(JPG), "x.pdf", "application/pdf")));
    assert.equal(result.ok && result.type, "jpg");
  });

  test("exactly 2 MB is accepted, one byte more is refused", async () => {
    const ok = await readAvatarUpload(upload(formWith(bytes(PNG, AVATAR_MAX_BYTES))));
    assert.equal(ok.ok, true);
    const tooBig = await readAvatarUpload(upload(formWith(bytes(PNG, AVATAR_MAX_BYTES + 1))));
    assert.deepEqual(tooBig, { ok: false });
  });

  test("a Content-Length far above 2 MB is refused before reading the body", async () => {
    const req = upload(formWith(bytes(PNG)), { "content-length": String(5 * 1024 * 1024) });
    assert.deepEqual(await readAvatarUpload(req), { ok: false });
    assert.equal(req.bodyUsed, false);
  });

  test("an empty file is refused", async () => {
    assert.deepEqual(await readAvatarUpload(upload(formWith(new Uint8Array()))), { ok: false });
  });

  test("no file, two files, or text in the field are refused", async () => {
    const empty = new FormData();
    empty.append("other", new File([bytes(PNG)], "a.png"));
    assert.deepEqual(await readAvatarUpload(upload(empty)), { ok: false });

    const two = formWith(bytes(PNG));
    two.append("avatar", new File([bytes(PNG)], "b.png"));
    assert.deepEqual(await readAvatarUpload(upload(two)), { ok: false });

    const text = new FormData();
    text.append("avatar", "not a file");
    assert.deepEqual(await readAvatarUpload(upload(text)), { ok: false });
  });

  test("a body that is not multipart is refused", async () => {
    const json = upload("{}", { "content-type": "application/json" });
    assert.deepEqual(await readAvatarUpload(json), { ok: false });
  });
});

describe("the folder", () => {
  test("save, read and delete a file", async () => {
    const data = bytes(WEBP);
    const image = await saveAvatarFile(data, "webp");
    const name = ownAvatarFile(image);
    assert.ok(name, image);
    assert.deepEqual(new Uint8Array(await readFile(path.join(dir, name))), data);
    assert.deepEqual(new Uint8Array((await readAvatarFile(name))!), data);

    await deleteAvatarFile(image);
    assert.equal(existsSync(path.join(dir, name)), false);
    assert.equal(await readAvatarFile(name), null);
    // Deleting again is not an error.
    await deleteAvatarFile(image);
  });

  test("every upload gets a new name", async () => {
    const a = await saveAvatarFile(bytes(PNG), "png");
    const b = await saveAvatarFile(bytes(PNG), "png");
    assert.notEqual(a, b);
    await deleteAvatarFile(a);
    await deleteAvatarFile(b);
  });

  test("the folder is created when it is missing", async () => {
    const nested = path.join(dir, "new", "folder");
    process.env.AVATAR_DIR = nested;
    try {
      const image = await saveAvatarFile(bytes(JPG), "jpg");
      assert.equal(existsSync(path.join(nested, ownAvatarFile(image)!)), true);
    } finally {
      process.env.AVATAR_DIR = dir;
    }
  });

  test("files that are not ours are never read or deleted", async () => {
    const outside = path.join(dir, "secret.txt");
    await writeFile(outside, "secret");
    assert.equal(await readAvatarFile("secret.txt"), null);
    assert.equal(await readAvatarFile("../secret.txt"), null);
    await deleteAvatarFile("/avatars/secret.txt");
    await deleteAvatarFile("https://example.com/secret.txt");
    assert.equal(existsSync(outside), true);
  });

  test("in production, AVATAR_DIR is required", () => {
    const env = process.env as Record<string, string | undefined>;
    const nodeEnv = env.NODE_ENV;
    env.NODE_ENV = "production";
    delete env.AVATAR_DIR;
    try {
      assert.throws(() => avatarDir(), /AVATAR_DIR is not set/);
    } finally {
      env.NODE_ENV = nodeEnv;
      env.AVATAR_DIR = dir;
    }
  });
});

describe("GET /avatars/[file]", () => {
  const get = (file: string) =>
    GET(new Request(`https://localhost/avatars/${file}`), { params: Promise.resolve({ file }) });

  test("serves our file with its type and nosniff", async () => {
    const data = bytes(PNG);
    const name = ownAvatarFile(await saveAvatarFile(data, "png"))!;

    const res = await get(name);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/png");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()), data);
    await deleteAvatarFile(`/avatars/${name}`);
  });

  test("unknown or invalid names are 404", async () => {
    await writeFile(path.join(dir, "secret.txt"), "secret");
    for (const file of [NAME, "secret.txt", "../secret.txt", "..%2Fsecret.txt", "../../etc/passwd"]) {
      const res = await get(file);
      assert.equal(res.status, 404, file);
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    }
  });
});
