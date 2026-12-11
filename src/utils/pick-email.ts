/**
 * Email-safe HTML for a Shop Pick, pasted into an HTML block in Kit.
 *
 * Email apps (Outlook especially) ignore most modern CSS and strip <style>
 * and scripts, so this is old-school on purpose: nested tables, a style
 * attribute on every element, fixed-size JPEG images, web-safe fonts, and
 * no CSS variables. Two products per row at every width (the row shrinks
 * on phones, like the shop's two-across grid).
 *
 * Every link goes to the pick's page on the site (never straight to Amazon:
 * affiliate links aren't allowed in email), tagged so newsletter visits show
 * up in analytics.
 */

/** Colours used in the email; plain hex, because email can't read CSS variables. */
export interface EmailColors {
	/** Headings, buttons, links */
	olive: string;
	/** Card background, button text */
	cream: string;
	muted: string;
	border: string;
}

/** Theme variable read for each email colour. */
const COLOR_VARS: Record<keyof EmailColors, string> = {
	olive: "--color-olive",
	cream: "--color-cream",
	muted: "--color-muted",
	border: "--color-border",
};

/**
 * The email colours from src/styles/theme.css (pass its text), so colours
 * are still only ever changed in the theme file. Each must be a plain hex
 * value there; throws if one isn't, rather than sending an unstyled email.
 */
export function themeEmailColors(css: string): EmailColors {
	const colors = {} as EmailColors;
	for (const [key, name] of Object.entries(COLOR_VARS) as [keyof EmailColors, string][]) {
		const match = css.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{3,8})\\s*;`));
		if (!match) throw new Error(`theme.css: ${name} must be a hex colour for the email`);
		colors[key] = match[1];
	}
	return colors;
}

const FONT_HEADING = "Georgia, 'Times New Roman', serif";
const FONT_BODY = "Helvetica, Arial, sans-serif";

/**
 * A card's inner width at full size, in px: half of the 600px email, less
 * the cell padding (2 x 8) and the card border (2 x 1). Photos are this wide
 * (Outlook uses the width attribute) and shrink with the card on phones.
 * Change it with that padding or border.
 */
export const EMAIL_IMAGE_SIZE = 600 / 2 - 2 * 8 - 2 * 1;

export interface EmailProduct {
	/** Product slug, for the #product-<slug> link on the pick page. */
	id: string;
	title: string;
	blurb?: string | null;
	/** Absolute URL of a square email-sized JPEG, or null for no photo. */
	imageUrl: string | null;
}

export interface PickEmailInput {
	title: string;
	summary?: string | null;
	/** Absolute URL of the pick's page, already tagged (see withUtm). */
	pageUrl: string;
	products: EmailProduct[];
	colors: EmailColors;
}

export function escapeHtml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

/** Adds utm_source=kit, utm_medium=email, utm_campaign=<campaign>. */
export function withUtm(url: string, campaign: string): string {
	const u = new URL(url);
	u.searchParams.set("utm_source", "kit");
	u.searchParams.set("utm_medium", "email");
	u.searchParams.set("utm_campaign", campaign);
	return u.toString();
}

/** `url` with a #fragment (kept after the query string). */
function withHash(url: string, hash: string): string {
	const u = new URL(url);
	u.hash = hash;
	return u.toString();
}

/**
 * A square, cropped JPEG of `original` at 2x EMAIL_IMAGE_SIZE through
 * Cloudflare image resizing (`resize: false` returns the original, for
 * `astro dev`, which has no /cdn-cgi/image). JPEG because Outlook can't
 * show WebP.
 */
export function emailImageUrl(original: string, siteOrigin: string, resize: boolean): string {
	if (!resize) return original;
	const src = new URL(original);
	const size = EMAIL_IMAGE_SIZE * 2;
	const options = `width=${size},height=${size},fit=cover,format=jpeg,quality=80`;
	// Same-site images are passed as a path; others as a full URL.
	const source = src.origin === new URL(siteOrigin).origin ? src.pathname + src.search : src.toString();
	return `${siteOrigin}/cdn-cgi/image/${options}${source.startsWith("/") ? "" : "/"}${source}`;
}

function button(colors: EmailColors, href: string, label: string, outline = false): string {
	const { olive, cream } = colors;
	const fill = outline
		? `background-color:${cream};color:${olive};border:1px solid ${olive};`
		: `background-color:${olive};color:${cream};border:1px solid ${olive};`;
	return `<a href="${escapeHtml(href)}" style="display:inline-block;${fill}font-family:${FONT_BODY};font-size:14px;font-weight:bold;line-height:1;text-decoration:none;white-space:nowrap;padding:11px 18px;border-radius:999px;">${escapeHtml(label)}</a>`;
}

function productCell(colors: EmailColors, product: EmailProduct, pageUrl: string): string {
	const { olive, cream, muted, border } = colors;
	const href = escapeHtml(withHash(pageUrl, `product-${product.id}`));
	const title = escapeHtml(product.title);
	const image = product.imageUrl
		? `<tr><td style="padding:0;"><a href="${href}" style="text-decoration:none;"><img src="${escapeHtml(product.imageUrl)}" width="${EMAIL_IMAGE_SIZE}" alt="${title}" style="display:block;width:100%;height:auto;border:0;border-radius:12px 12px 0 0;"></a></td></tr>`
		: "";
	const blurb = product.blurb?.trim()
		? `<p style="margin:6px 0 0;font-family:${FONT_BODY};font-size:14px;line-height:1.45;color:${muted};">${escapeHtml(product.blurb.trim())}</p>`
		: "";
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background-color:${cream};border:1px solid ${border};border-radius:12px;">${image}<tr><td style="padding:12px 14px 16px;"><a href="${href}" style="font-family:${FONT_HEADING};font-size:18px;line-height:1.3;color:${olive};text-decoration:none;">${title}</a>${blurb}<p style="margin:14px 0 0;">${button(colors, withHash(pageUrl, `product-${product.id}`), "Shop now")}</p></td></tr></table>`;
}

export function renderPickEmail({ title, summary, pageUrl, products, colors }: PickEmailInput): string {
	const { olive, muted } = colors;
	const rows: string[] = [];
	for (let i = 0; i < products.length; i += 2) {
		const pair = products.slice(i, i + 2);
		const cells = pair.map(
			(p) => `<td width="50%" valign="top" style="width:50%;padding:8px;">${productCell(colors, p, pageUrl)}</td>`,
		);
		if (cells.length === 1) cells.push(`<td width="50%" style="width:50%;padding:8px;">&nbsp;</td>`);
		rows.push(`<tr>${cells.join("")}</tr>`);
	}
	const intro = summary?.trim()
		? `<p style="margin:8px 0 0;font-family:${FONT_BODY};font-size:16px;line-height:1.5;color:${muted};">${escapeHtml(summary.trim())}</p>`
		: "";
	return [
		`<!-- Shop Picks: ${escapeHtml(title)} (from lifeatthenest.com) -->`,
		`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;margin:0 auto;border-collapse:collapse;">`,
		`<tr><td style="padding:8px 8px 8px;text-align:center;"><a href="${escapeHtml(pageUrl)}" style="font-family:${FONT_HEADING};font-size:26px;line-height:1.25;color:${olive};text-decoration:none;">${escapeHtml(title)}</a>${intro}</td></tr>`,
		`<tr><td style="padding:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">${rows.join("")}</table></td></tr>`,
		`<tr><td style="padding:16px 8px 4px;text-align:center;">${button(colors, pageUrl, "See all the picks", true)}</td></tr>`,
		`<tr><td style="padding:12px 8px 0;text-align:center;font-family:${FONT_BODY};font-size:12px;line-height:1.5;color:${muted};">Some links in the shop are affiliate links. As an Amazon Associate, I earn from qualifying purchases, at no extra cost to you.</td></tr>`,
		`</table>`,
	].join("\n");
}
