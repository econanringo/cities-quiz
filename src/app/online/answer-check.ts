export function normalizePrefecture(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/\s/g, '')
    .replace(/[都府県]$/, '');
}

export function isCorrectPrefecture(input: string, prefectures: string[]): boolean {
  const normalized = normalizePrefecture(input);
  return prefectures.some(prefecture => normalizePrefecture(prefecture) === normalized);
}
