/**
 * What an image file really is, from its first bytes, regardless of its name
 * or the type the browser claimed when it was uploaded. (A photo saved from
 * Amazon can be AVIF even when it's named .jpg; the upload check trusts the
 * name, and Cloudflare can't resize some AVIF files, so it can't be turned
 * into an email-safe JPEG.)
 */

export type ImageFormat = "jpeg" | "png" | "gif" | "webp" | "avif" | "heic" | "unknown";

/** How many bytes sniffImageFormat needs. */
export const SNIFF_BYTES = 16;

/** Formats Cloudflare reliably converts to the JPEGs the email uses. */
const EMAIL_READY: ReadonlySet<ImageFormat> = new Set(["jpeg", "png", "gif", "webp"]);

const ascii = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));

export function sniffImageFormat(bytes: Uint8Array): ImageFormat {
	if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
	if (bytes.length >= 8 && ascii(bytes, 0, 8) === "\x89PNG\r\n\x1a\n") return "png";
	if (bytes.length >= 6 && /^GIF8[79]a$/.test(ascii(bytes, 0, 6))) return "gif";
	if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "webp";
	// ISO media files (AVIF, HEIC): "ftyp" at byte 4, then the brand.
	if (bytes.length >= 12 && ascii(bytes, 4, 8) === "ftyp") {
		const brand = ascii(bytes, 8, 12);
		if (brand === "avif" || brand === "avis") return "avif";
		if (["heic", "heix", "hevc", "heim", "heis", "mif1", "msf1"].includes(brand)) return "heic";
	}
	return "unknown";
}

export function isEmailReady(format: ImageFormat): boolean {
	return EMAIL_READY.has(format);
}

/** Name to show editors, e.g. "AVIF". */
export function formatLabel(format: ImageFormat): string {
	return format === "unknown" ? "an unrecognized format" : format.toUpperCase();
}

interface ImageFieldValue {
	id?: string;
	src?: string | null;
	meta?: Record<string, unknown> | null;
}

const MEDIA_PATH = "/_emdash/api/media/file/";

/**
 * The media-storage key of an uploaded image (mirrors how imageUrl in
 * seo.ts finds the file), or null for an image hosted elsewhere.
 */
export function mediaStorageKey(image: ImageFieldValue | null | undefined): string | null {
	if (!image) return null;
	if (typeof image.meta?.storageKey === "string" && image.meta.storageKey) return image.meta.storageKey;
	if (image.src) {
		const path = image.src.startsWith("/") ? image.src : URL.canParse(image.src) ? new URL(image.src).pathname : "";
		return path.startsWith(MEDIA_PATH) ? decodeURIComponent(path.slice(MEDIA_PATH.length)) || null : null;
	}
	return image.id || null;
}
