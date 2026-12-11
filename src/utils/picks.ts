/**
 * Shop Picks helpers shared by /shop (the "Latest picks" strip) and
 * /shop/picks. A pick's card photo is its Cover photo, else the photo of its
 * first product.
 */
import { getEmDashCollection, getEmDashReferences } from "emdash";
import type { CacheHint, ContentEntry } from "emdash";
import type { Pick as ShopPick, Product } from "../../emdash-env";

type CacheFn = (hint: CacheHint | undefined) => void;

/** Published picks, newest first. */
export async function latestPicks(limit: number, cache: CacheFn) {
	const { entries, cacheHint } = await getEmDashCollection("picks", { orderBy: { published_at: "desc" }, limit });
	cache(cacheHint);
	return entries;
}

/**
 * First-product photos for picks without a Cover photo (one small query
 * each), keyed by pick id. Pass the result to PickCard's `image`.
 */
export async function pickFallbackImages(picks: ContentEntry<ShopPick>[], cache: CacheFn) {
	return new Map(
		await Promise.all(
			picks
				.filter((p) => !p.data.hero_image)
				.map(async (p) => {
					const res = await getEmDashReferences<Product>("picks", p.id, "products", { limit: 1 });
					cache(res.cacheHint);
					return [p.id, res.entries[0]?.data.image ?? null] as const;
				}),
		),
	);
}
