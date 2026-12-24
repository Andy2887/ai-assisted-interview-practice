/** "test_empty_project_returns_400" reads as "Empty project returns 400". */
export function readable(name: string): string {
  const words = name.replace(/^test_?/, '').replace(/_+/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : name;
}
