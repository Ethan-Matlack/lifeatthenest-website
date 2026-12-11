#!/usr/bin/env node
/**
 * Create the "Shop Picks" content type: hand-picked groups of products at
 * /shop/picks/<slug>, one per newsletter (or any other roundup). Old picks
 * stay up, and /shop/picks lists them all. Mirrors seed/seed.json, which
 * only applies to brand-new sites.
 *
 *   node scripts/create-picks.mjs                      # local dev site, dry run
 *   node scripts/create-picks.mjs --apply              # local, do it
 *   EMDASH_TOKEN=... node scripts/create-picks.mjs --url https://lifeatthenest.com --apply
 *
 * Each step is skipped if it already exists, so re-running is safe. Nothing
 * is deleted or changed if it exists. Live needs a token with schema:read
 * and schema:write.
 */
const args = process.argv.slice(2);
const BASE = (args.includes("--url") ? args[args.indexOf("--url") + 1] : "http://localhost:4321").replace(/\/$/, "");
const APPLY = args.includes("--apply");
const API = `${BASE}/_emdash/api`;

const COLLECTION = {
	slug: "picks",
	label: "Shop Picks",
	labelSingular: "Shop Pick",
	description: "Hand-picked groups of products (e.g. one per newsletter), each with its own page to link to.",
	icon: "gift",
	supports: ["drafts", "revisions", "preview", "scheduling", "seo"],
	urlPattern: "/shop/picks/{slug}",
};

const RELATION = {
	slug: "picks_products",
	parentCollection: "picks",
	childCollection: "products",
	parentLabel: "Shop Picks",
	parentLabelSingular: "Shop Pick",
	childLabel: "Products",
	childLabelSingular: "Product",
};

const FIELDS = [
	{ slug: "title", label: "Title", type: "string", required: true, searchable: true, validation: { minLength: 1, maxLength: 120 } },
	{
		slug: "summary",
		label: "Short description (shows on cards and in Google)",
		type: "text",
		options: { rows: 3 },
		validation: { maxLength: 160 },
	},
	{
		slug: "hero_image",
		label: "Cover photo (optional; shown on the card on /shop/picks and when shared. Without one, the first product's photo is used)",
		type: "image",
		validation: { allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"] },
	},
	{ slug: "intro", label: "Intro (optional)", type: "portableText" },
	{
		slug: "products",
		label: "Products (in the order they should appear)",
		type: "reference",
		validation: { relation: RELATION.slug, relationSide: "parent", targetCollection: "products", multiple: true },
	},
];

// ── auth ───────────────────────────────────────────────────────────────────
const headers = { "Content-Type": "application/json", "X-EmDash-Request": "1" };
if (process.env.EMDASH_TOKEN) {
	headers.Authorization = `Bearer ${process.env.EMDASH_TOKEN}`;
} else if (/^http:\/\/(localhost|127\.0\.0\.1)/.test(BASE)) {
	const res = await fetch(`${API}/auth/dev-bypass`, { redirect: "manual" });
	headers.cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
} else {
	console.error("Set EMDASH_TOKEN for a non-local site.");
	process.exit(1);
}

async function api(path, method = "GET", body) {
	const res = await fetch(`${API}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
	const json = await res.json().catch(() => ({}));
	if (!res.ok) throw Object.assign(new Error(`${method} ${path} -> ${res.status}: ${JSON.stringify(json).slice(0, 400)}`), { status: res.status });
	return json.data;
}

// ── run ────────────────────────────────────────────────────────────────────
console.log(`${APPLY ? "APPLYING" : "DRY RUN (add --apply to make changes)"} on ${BASE}\n`);
const step = (text) => console.log(`   ${text}`);

let existing = null;
try {
	const data = await api(`/schema/collections/${COLLECTION.slug}?includeFields=true`);
	existing = data.item ?? data;
} catch (error) {
	if (error.status !== 404) throw error;
}

if (existing) step(`collection \`${COLLECTION.slug}\` already exists`);
else {
	step(`create collection \`${COLLECTION.slug}\``);
	if (APPLY) await api("/schema/collections", "POST", COLLECTION);
}

const relations = (await api("/relations")).relations ?? [];
if (relations.some((r) => r.slug === RELATION.slug)) step(`relation \`${RELATION.slug}\` already exists`);
else {
	step(`create relation \`${RELATION.slug}\` (picks -> products)`);
	if (APPLY) await api("/relations", "POST", RELATION);
}

const have = new Set((existing?.fields ?? []).map((f) => f.slug));
for (const field of FIELDS) {
	if (have.has(field.slug)) {
		step(`field \`${field.slug}\` already exists`);
		continue;
	}
	step(`add field \`${field.slug}\` (${field.type})`);
	if (APPLY) await api(`/schema/collections/${COLLECTION.slug}/fields`, "POST", field);
}

// Keep fields in the order above (new fields are added at the end).
if (APPLY || existing) {
	const now = await api(`/schema/collections/${COLLECTION.slug}?includeFields=true`).catch(() => null);
	const current = ((now?.item ?? now)?.fields ?? []).map((f) => f.slug);
	const wanted = [...FIELDS.map((f) => f.slug).filter((s) => current.includes(s)), ...current.filter((s) => !FIELDS.some((f) => f.slug === s))];
	if (current.length && JSON.stringify(current) !== JSON.stringify(wanted)) {
		step("reorder fields");
		if (APPLY) await api(`/schema/collections/${COLLECTION.slug}/fields/reorder`, "POST", { fieldSlugs: wanted });
	}
}

if (!existing?.titleField) {
	step("set title field to `title`");
	if (APPLY) await api(`/schema/collections/${COLLECTION.slug}`, "PUT", { titleField: "title" });
}

console.log(APPLY ? "\nDone." : "\nNothing was changed (dry run).");
