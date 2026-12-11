// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emailImageUrl, escapeHtml, renderPickEmail, themeEmailColors, withUtm } from "./pick-email.ts";

const colors = { olive: "#111111", cream: "#eeeeee", muted: "#555555", border: "#cccccc" };
const PAGE = withUtm("https://lifeatthenest.com/shop/picks/december", "december");

test("withUtm tags the link for Kit", () => {
	const u = new URL(PAGE);
	assert.equal(u.searchParams.get("utm_source"), "kit");
	assert.equal(u.searchParams.get("utm_medium"), "email");
	assert.equal(u.searchParams.get("utm_campaign"), "december");
});

test("emailImageUrl resizes same-site images to a square JPEG by path", () => {
	assert.equal(
		emailImageUrl("https://lifeatthenest.com/_emdash/api/media/file/a.jpg", "https://lifeatthenest.com", true),
		"https://lifeatthenest.com/cdn-cgi/image/width=564,height=564,fit=cover,format=jpeg,quality=80/_emdash/api/media/file/a.jpg",
	);
});

test("emailImageUrl passes other hosts as a full URL, and leaves images alone without resizing", () => {
	assert.equal(
		emailImageUrl("https://media.example.com/a.jpg", "https://lifeatthenest.com", true),
		"https://lifeatthenest.com/cdn-cgi/image/width=564,height=564,fit=cover,format=jpeg,quality=80/https://media.example.com/a.jpg",
	);
	assert.equal(emailImageUrl("http://localhost:4321/x.jpg", "http://localhost:4321", false), "http://localhost:4321/x.jpg");
});

test("products link to their spot on the pick page, two per row", () => {
	const html = renderPickEmail({
		title: "December Picks",
		pageUrl: PAGE,
		colors,
		products: [
			{ id: "trivet", title: "Trivet", blurb: "Handy", imageUrl: "https://x.test/t.jpg" },
			{ id: "oven", title: "Dutch Oven", imageUrl: null },
			{ id: "jar", title: "Jar", imageUrl: null },
		],
	});
	assert.match(html, /utm_campaign=december#product-trivet/);
	assert.equal((html.match(/<td width="50%"/g) ?? []).length, 4); // 3 products + 1 filler
	assert.equal((html.match(/<img /g) ?? []).length, 1);
	// Photos fill the card (282px inside a 300px half), with no narrower cap.
	assert.match(html, /<img [^>]*width="282"[^>]*style="display:block;width:100%;height:auto;/);
	assert.doesNotMatch(html, /amazon\.com/i);
	assert.doesNotMatch(html, /<style|<script|var\(--/);
	// No heading or per-card buttons: one button, "See all the picks".
	assert.equal((html.match(/border-radius:999px/g) ?? []).length, 1);
	assert.doesNotMatch(html, /Shop now|font-size:26px/);
});

test("text is escaped", () => {
	assert.equal(escapeHtml(`<b>"Tom" & 'Jerry'</b>`), "&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jerry&#39;&lt;/b&gt;");
	const html = renderPickEmail({
		title: "Salt & <Pepper>",
		pageUrl: PAGE,
		colors,
		products: [{ id: "a", title: `"Best" mill`, imageUrl: null }],
	});
	assert.match(html, /<!-- Shop Picks: Salt &amp; &lt;Pepper&gt;/);
	assert.match(html, /&quot;Best&quot; mill/);
});

test("email colours come from the real theme.css", () => {
	const css = readFileSync(new URL("../styles/theme.css", import.meta.url), "utf8");
	const theme = themeEmailColors(css);
	for (const value of Object.values(theme)) assert.match(value, /^#[0-9a-f]{3,8}$/i);
	assert.throws(() => themeEmailColors("--color-olive: var(--x);"), /--color-olive/);
});
