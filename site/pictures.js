// Pictures of products from Open Food Facts and its sister sites. pipeline/build.py keeps only the first letter of the site, the language and the version.
const SITES = { f: 'food', b: 'beauty', p: 'products', e: 'petfood' };
const folder = id => id.padStart(13, '0').replace(/^(...)(...)(...)/, '$1/$2/$3/');
/** size: 100, 200 or 400 pixels. */
export const address = (id, code, size) => `https://images.open${SITES[code[0]]}facts.org/images/products/${folder(id)}/front_${code.slice(1)}.${size}.jpg`;
export const source = (id, code) => `https://world.open${SITES[code[0]]}facts.org/product/${id}`;
/** Shown when there is no picture, by the category. */
export const ICONS = ['', '🥛', '🥤', '🍎', '🥫', '🍞', '🫘', '🧊', '🥩', '🐟', '🥨', '🍫', '🍯', '🎂', '🍝', '🫒', '🍶', '🍚', '🧂', '🧴', '🧻', '🧼', '🍼', '👶', '🍷', '🐾'];
