/**
 * Strips disallowed ASCII control characters while preserving tabs/newlines and trims outer whitespace.
 */
export function sanitizePlainText(raw = '') {
  const input = String(raw ?? '');
  let cleaned = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (
      code === 9 || // \t
      code === 10 || // \n
      code === 13 || // \r
      (code >= 32 && code !== 127)
    ) {
      cleaned += input[i];
    }
  }
  return cleaned.trim();
}
