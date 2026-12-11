// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { isEmailReady, mediaStorageKey, sniffImageFormat } from "./image-format.ts";

const bytes = (...parts: (number[] | string)[]) =>
	new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));

test("recognizes the formats Cloudflare converts for email", () => {
	assert.equal(sniffImageFormat(bytes([0xff, 0xd8, 0xff, 0xe0])), "jpeg");
	assert.equal(sniffImageFormat(bytes([0x89], "PNG\r\n\x1a\n")), "png");
	assert.equal(sniffImageFormat(bytes("GIF89a")), "gif");
	assert.equal(sniffImageFormat(bytes("RIFF", [1, 2, 3, 4], "WEBPVP8 ")), "webp");
	for (const f of ["jpeg", "png", "gif", "webp"] as const) assert.ok(isEmailReady(f), f);
});

test("flags AVIF named .jpg (the live stock pot photo's real header)", () => {
	const avif = bytes([0, 0, 0, 0x20], "ftypavif", [0, 0, 0, 0], "avifmif1miafMA1A");
	assert.equal(sniffImageFormat(avif), "avif");
	assert.equal(isEmailReady("avif"), false);
});

test("flags HEIC (iPhone photos) and anything unrecognized", () => {
	assert.equal(sniffImageFormat(bytes([0, 0, 0, 0x18], "ftypheic")), "heic");
	assert.equal(sniffImageFormat(bytes("<svg xmlns=")), "unknown");
	assert.equal(sniffImageFormat(new Uint8Array()), "unknown");
	assert.equal(isEmailReady("heic"), false);
	assert.equal(isEmailReady("unknown"), false);
});

test("mediaStorageKey finds uploaded files and skips images hosted elsewhere", () => {
	assert.equal(mediaStorageKey({ id: "01X", meta: { storageKey: "01X.01Y.jpg" } }), "01X.01Y.jpg");
	assert.equal(mediaStorageKey({ id: "01X", src: "/_emdash/api/media/file/a%20b.jpg" }), "a b.jpg");
	assert.equal(mediaStorageKey({ src: "https://lifeatthenest.com/_emdash/api/media/file/k.png" }), "k.png");
	assert.equal(mediaStorageKey({ id: "01X", src: "https://m.media-amazon.com/images/x.jpg" }), null);
	assert.equal(mediaStorageKey({ id: "01X" }), "01X");
	assert.equal(mediaStorageKey(null), null);
});
