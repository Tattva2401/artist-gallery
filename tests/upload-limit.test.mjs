import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";

test("the compact transport profile uses decimal MB and cannot raise the server ceiling", async t => {
  const original = process.env.NEXT_PUBLIC_STUDIO_UPLOAD_PROFILE;
  t.after(() => {
    if (original === undefined) delete process.env.NEXT_PUBLIC_STUDIO_UPLOAD_PROFILE;
    else process.env.NEXT_PUBLIC_STUDIO_UPLOAD_PROFILE = original;
  });
  for (const [profile, limit, label] of [
    ["compact", 4_000_000, "4 MB"], ["", 12 * 1024 * 1024, "12 MiB"],
    ["99999999", 12 * 1024 * 1024, "12 MiB"],
  ]) {
    process.env.NEXT_PUBLIC_STUDIO_UPLOAD_PROFILE = profile;
    const load = createJiti(import.meta.url, { moduleCache: false, tryNative: false });
    const { uploadSizeError, maxUploadBytes, uploadLimitLabel } = load("../lib/studio/rules.ts");
    assert.equal(maxUploadBytes, limit);
    assert.equal(uploadLimitLabel, label);
    assert.match(uploadSizeError(0), /non-empty/);
    assert.equal(uploadSizeError(limit), "");
    assert.ok(uploadSizeError(limit + 1).includes(label));
    const { prepareImage } = load("../lib/studio/images.ts");
    await assert.rejects(prepareImage({ size: limit + 1 }), { message: uploadSizeError(limit + 1) });
  }
});
