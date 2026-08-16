const fullwidthAlnumPattern = /[０-９Ａ-Ｚａ-ｚ]/;
const lowerAsciiAlnumPattern = /^[a-z0-9]$/;

export function normalizeCirclePlaceInput(value: string): string {
  return Array.from(value)
    .map((char, index) => {
      if (index !== 3 && index !== 4) {
        return char;
      }

      return /[A-Z]/.test(char) ? char.toLowerCase() : char;
    })
    .join("");
}

export function getCirclePlaceValidationError(value: string): string {
  if (fullwidthAlnumPattern.test(value)) {
    return "全角の英数字は使用できません";
  }

  const chars = Array.from(value);
  for (const index of [3, 4]) {
    const char = chars[index];
    if (char && !lowerAsciiAlnumPattern.test(char)) {
      return "左から4文字目と5文字目は小文字の英数字で入力してください";
    }
  }

  return "";
}
