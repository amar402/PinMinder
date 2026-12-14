export function productFields(input: string) {
  const text = input.slice(0, 12000);
  const link = text.match(/https?:\/\/[^\s<>"]+/i)?.[0] ?? '';
  let url = '';
  try {
    const parsed = new URL(link);
    if (parsed.hostname && !parsed.username && !parsed.password && link.length <= 2048) url = link;
  } catch { /* A text share need not contain a URL. */ }
  const lines = text.replace(link, '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const price = /(?:[$£€₹¥]|\b(?:USD|INR|EUR|GBP|Rs\.?))\s*\d[\d,.]*/i;
  const label = /^(?:sku|brand|price|mrp|item no|style|model)\b/i;
  const name = lines.find(line => !label.test(line) && /\p{L}/u.test(line.replace(price, '')));
  const title = (name ?? '').replace(price, '').replace(/^(?:product|name):\s*/i, '').trim().slice(0,160);
  const details = lines.filter(line => line !== name);
  const amount = name?.match(price)?.[0];
  if (amount) details.unshift(amount);
  return { title, notes: details.join('\n').slice(0,4000), url };
}
