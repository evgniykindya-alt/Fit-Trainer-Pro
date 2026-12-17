
(() => {
// Contextual Russian number expansion: inflect cardinal and ordinal numbers.
// Rules cover years, dates, suffixes, Roman numerals, percentages, and time.
// Case and gender use neighboring prepositions and noun endings, without a morphological dictionary.
// applyNumberRules runs first; text.js expands remaining numeric forms.
"use strict";

const CASE_INDEX = { nom: 0, gen: 1, dat: 2, acc: 3, ins: 4, prep: 5 };
const L = "А-Яа-яЁё";          // Cyrillic word boundaries without the Unicode flag.
const NOT_LETTER_BEFORE = `(?<![${L}A-Za-z])`;
const NOT_LETTER_AFTER = `(?![${L}A-Za-z+])`;
// Allow user-supplied plus stress marks between letters of a word.
const plusy = (alternatives) => alternatives.split("|").map((w) => [...w].join("\\+?")).join("|");

// Cardinals: nominative, genitive, dative, inanimate accusative, instrumental, prepositional.
const ONE = { m: ["один", "одного", "одному", "один", "одним", "одном"],
              f: ["одна", "одной", "одной", "одну", "одной", "одной"],
              n: ["одно", "одного", "одному", "одно", "одним", "одном"] };
const TWO = { m: ["два", "двух", "двум", "два", "двумя", "двух"], f: ["две", "двух", "двум", "две", "двумя", "двух"] };
TWO.n = TWO.m;
const soft = (nom, stem) => [nom, stem + "и", stem + "и", nom, nom.endsWith("ь") ? nom + "ю" : stem + "ью", stem + "и"];
const CARDINAL = {
  0: ["ноль", "ноля", "нолю", "ноль", "нолём", "ноле"],
  3: ["три", "трёх", "трём", "три", "тремя", "трёх"],
  4: ["четыре", "четырёх", "четырём", "четыре", "четырьмя", "четырёх"],
  5: soft("пять", "пят"), 6: soft("шесть", "шест"), 7: soft("семь", "сем"),
  8: ["восемь", "восьми", "восьми", "восемь", "восемью", "восьми"], 9: soft("девять", "девят"), 10: soft("десять", "десят"),
  11: soft("одиннадцать", "одиннадцат"), 12: soft("двенадцать", "двенадцат"), 13: soft("тринадцать", "тринадцат"),
  14: soft("четырнадцать", "четырнадцат"), 15: soft("пятнадцать", "пятнадцат"), 16: soft("шестнадцать", "шестнадцат"),
  17: soft("семнадцать", "семнадцат"), 18: soft("восемнадцать", "восемнадцат"), 19: soft("девятнадцать", "девятнадцат"),
  20: soft("двадцать", "двадцат"), 30: soft("тридцать", "тридцат"),
  40: ["сорок", "сорока", "сорока", "сорок", "сорока", "сорока"],
  50: ["пятьдесят", "пятидесяти", "пятидесяти", "пятьдесят", "пятьюдесятью", "пятидесяти"],
  60: ["шестьдесят", "шестидесяти", "шестидесяти", "шестьдесят", "шестьюдесятью", "шестидесяти"],
  70: ["семьдесят", "семидесяти", "семидесяти", "семьдесят", "семьюдесятью", "семидесяти"],
  80: ["восемьдесят", "восьмидесяти", "восьмидесяти", "восемьдесят", "восемьюдесятью", "восьмидесяти"],
  90: ["девяносто", "девяноста", "девяноста", "девяносто", "девяноста", "девяноста"],
  100: ["сто", "ста", "ста", "сто", "ста", "ста"],
  200: ["двести", "двухсот", "двумстам", "двести", "двумястами", "двухстах"],
  300: ["триста", "трёхсот", "трёмстам", "триста", "тремястами", "трёхстах"],
  400: ["четыреста", "четырёхсот", "четырёмстам", "четыреста", "четырьмястами", "четырёхстах"],
  500: ["пятьсот", "пятисот", "пятистам", "пятьсот", "пятьюстами", "пятистах"],
  600: ["шестьсот", "шестисот", "шестистам", "шестьсот", "шестьюстами", "шестистах"],
  700: ["семьсот", "семисот", "семистам", "семьсот", "семьюстами", "семистах"],
  800: ["восемьсот", "восьмисот", "восьмистам", "восемьсот", "восемьюстами", "восьмистах"],
  900: ["девятьсот", "девятисот", "девятистам", "девятьсот", "девятьюстами", "девятистах"],
};
// Scale nouns: singular/plural by case; 2-4 in nominative/accusative use genitive singular.
const SCALES = [
  null,
  { gender: "f", sg: ["тысяча", "тысячи", "тысяче", "тысячу", "тысячей", "тысяче"],
    pl: ["тысяч", "тысяч", "тысячам", "тысяч", "тысячами", "тысячах"], ordinal: "тысячн" },
  { gender: "m", sg: ["миллион", "миллиона", "миллиону", "миллион", "миллионом", "миллионе"],
    pl: ["миллионов", "миллионов", "миллионам", "миллионов", "миллионами", "миллионах"], ordinal: "миллионн" },
  { gender: "m", sg: ["миллиард", "миллиарда", "миллиарду", "миллиард", "миллиардом", "миллиарде"],
    pl: ["миллиардов", "миллиардов", "миллиардам", "миллиардов", "миллиардами", "миллиардах"], ordinal: "миллиардн" },
  { gender: "m", sg: ["триллион", "триллиона", "триллиону", "триллион", "триллионом", "триллионе"],
    pl: ["триллионов", "триллионов", "триллионам", "триллионов", "триллионами", "триллионах"], ordinal: "триллионн" },
];

/** Choose the noun form: one (1, 21...), few (2-4, 22...), many (5-20, 0...). */
function countClass(n) {
  const n100 = Number(BigInt(n) % 100n), n10 = n100 % 10;
  if (n100 >= 11 && n100 <= 14) return "many";
  if (n10 === 1) return "one";
  return n10 >= 2 && n10 <= 4 ? "few" : "many";
}

function tripletWords(number, c, gender) {
  const words = [], i = CASE_INDEX[c];
  if (number >= 100) words.push(CARDINAL[Math.floor(number / 100) * 100][i]);
  let rest = number % 100;
  if (rest >= 20) { words.push(CARDINAL[Math.floor(rest / 10) * 10][i]); rest %= 10; }
  if (rest === 1) words.push(ONE[gender][i]);
  else if (rest === 2) words.push(TWO[gender][i]);
  else if (rest) words.push(CARDINAL[rest][i]);
  return words;
}

function scaleWord(scale, group, c) {
  const s = SCALES[scale], cls = countClass(group), i = CASE_INDEX[c];
  if (c === "nom" || c === "acc") {
    if (cls === "one") return s.sg[i];
    return cls === "few" ? s.sg[1] : s.pl[1];
  }
  return cls === "one" ? s.sg[i] : s.pl[i];
}

/** Inflect cardinal n (BigInt|number) in case c and gender m/f/n (for 1 and 2). */
function cardinal(n, c = "nom", gender = "m") {
  n = BigInt(n);
  if (n >= 10n ** 15n) return [...n.toString()].map((d) => (d === "0" ? CARDINAL[0][0] : tripletWords(Number(d), "nom", "m")[0])).join(" ");
  if (n === 0n) return CARDINAL[0][CASE_INDEX[c]];
  const words = [];
  for (let scale = SCALES.length - 1; scale >= 0; scale--) {
    const group = Number((n / 1000n ** BigInt(scale)) % 1000n);
    if (group === 0) continue;
    words.push(...tripletWords(group, c, scale ? SCALES[scale].gender : gender));
    if (scale) words.push(scaleWord(scale, group, c));
  }
  return words.join(" ");
}

// Ordinals: stems and endings; h is hard, s has a stressed ending, t is the special third form.
const ORDINAL_STEMS = {
  0: ["нулев", "s"], 1: ["перв", "h"], 2: ["втор", "s"], 3: ["трет", "t"], 4: ["четвёрт", "h"], 5: ["пят", "h"],
  6: ["шест", "s"], 7: ["седьм", "s"], 8: ["восьм", "s"], 9: ["девят", "h"], 10: ["десят", "h"],
  11: ["одиннадцат", "h"], 12: ["двенадцат", "h"], 13: ["тринадцат", "h"], 14: ["четырнадцат", "h"],
  15: ["пятнадцат", "h"], 16: ["шестнадцат", "h"], 17: ["семнадцат", "h"], 18: ["восемнадцат", "h"],
  19: ["девятнадцат", "h"], 20: ["двадцат", "h"], 30: ["тридцат", "h"], 40: ["сороков", "s"],
  50: ["пятидесят", "h"], 60: ["шестидесят", "h"], 70: ["семидесят", "h"], 80: ["восьмидесят", "h"],
  90: ["девяност", "h"], 100: ["сот", "h"], 200: ["двухсот", "h"], 300: ["трёхсот", "h"], 400: ["четырёхсот", "h"],
  500: ["пятисот", "h"], 600: ["шестисот", "h"], 700: ["семисот", "h"], 800: ["восьмисот", "h"], 900: ["девятисот", "h"],
};
const HARD = { m: ["ый", "ого", "ому", "ый", "ым", "ом"], f: ["ая", "ой", "ой", "ую", "ой", "ой"],
               n: ["ое", "ого", "ому", "ое", "ым", "ом"], pl: ["ые", "ых", "ым", "ые", "ыми", "ых"] };
const ENDINGS = {
  h: HARD,
  s: { ...HARD, m: ["ой", "ого", "ому", "ой", "ым", "ом"] },
  t: { m: ["ий", "ьего", "ьему", "ий", "ьим", "ьем"], f: ["ья", "ьей", "ьей", "ью", "ьей", "ьей"],
       n: ["ье", "ьего", "ьему", "ье", "ьим", "ьем"], pl: ["ьи", "ьих", "ьим", "ьи", "ьими", "ьих"] },
};

function ordinalEnding(stem, type, c, gender) { return stem + ENDINGS[type][gender][CASE_INDEX[c]]; }

/** Build the combining stem for compound thousandth ordinals. */
function compoundPrefix(group) {
  const parts = [];
  if (group >= 100) parts.push(Math.floor(group / 100) === 1 ? "сто" : CARDINAL[Math.floor(group / 100) * 100][1]);
  let rest = group % 100;
  if (rest >= 20) { parts.push(rest - (rest % 10) === 90 ? "девяносто" : CARDINAL[rest - (rest % 10)][1]); rest %= 10; }
  if (rest === 1) parts.push(group === 1 ? "" : "одно");
  else if (rest === 2) parts.push("двух");
  else if (rest) parts.push(CARDINAL[rest][1]);
  return parts.join("");
}

/** Inflect ordinal n in case c and gender m/f/n/pl; only the last word changes. */
function ordinal(n, c = "nom", gender = "m") {
  n = BigInt(n);
  if (n === 0n) return ordinalEnding("нулев", "s", c, gender);
  const low = Number(n % 1000n);
  if (low !== 0) {
    const head = n - BigInt(low) > 0n ? ordinalHead(n - BigInt(low)) + " " : "";
    const words = [];
    let rest = low, last;
    if (rest % 100 === 0) last = rest;
    else {
      if (rest >= 100) { words.push(CARDINAL[Math.floor(rest / 100) * 100][0]); rest %= 100; }
      if (rest >= 20 && rest % 10 !== 0) { words.push(CARDINAL[rest - (rest % 10)][0]); rest %= 10; }
      last = rest;
    }
    const [stem, type] = ORDINAL_STEMS[last];
    words.push(ordinalEnding(stem, type, c, gender));
    return head + words.join(" ");
  }
  let scale = 1;
  while (n % 1000n ** BigInt(scale + 1) === 0n && scale < SCALES.length - 1) scale++;
  const group = Number((n / 1000n ** BigInt(scale)) % 1000n);
  const rest = n - BigInt(group) * 1000n ** BigInt(scale);
  const head = rest > 0n ? ordinalHead(rest) + " " : "";
  return head + ordinalEnding(compoundPrefix(group) + SCALES[scale].ordinal, "h", c, gender);
}

/** Uninflected ordinal prefix; omit the explicit feminine one before thousand. */
function ordinalHead(n) {
  return cardinal(n, "nom").replace(/^одна тысяча/, "тысяча");
}

// Context: prepositions before numbers and neighboring word endings.

const PREPOSITIONS = ["начиная с", "вплоть до", "более", "менее", "свыше", "около", "после", "кроме", "среди", "вокруг", "возле", "вдоль",
  "против", "ради", "между", "перед", "через", "обо", "для", "без", "над", "под", "про", "при", "во", "на", "об",
  "ко", "по", "со", "до", "от", "из", "за", "в", "о", "к", "с", "у"];
// Prepositions are case-insensitive even in rules preserving uppercase Roman numerals.
const anyCase = (word) => [...word].map((c) => (c === " " ? "\\s+" : `[${c}${c.toUpperCase()}]`)).join("");
const PREP_RE = `(?<prepw>${NOT_LETTER_BEFORE}(?<prep>${PREPOSITIONS.map(anyCase).join("|")})\\s+)?`;
const GEN_PREPS = new Set(["до", "от", "из", "у", "без", "для", "более", "менее", "свыше", "около", "после", "кроме", "среди", "вокруг", "возле",
  "вдоль", "против", "ради", "начиная с", "вплоть до"]);

function prepKey(prep) { return prep ? prep.toLowerCase().replace(/\s+/g, " ") : null; }

/** Case implied by a preposition alone; null means absent or ambiguous. */
function caseByPrep(prep) {
  const p = prepKey(prep);
  if (!p) return null;
  if (GEN_PREPS.has(p)) return "gen";
  if (p === "к" || p === "ко") return "dat";
  if (p === "о" || p === "об" || p === "обо" || p === "при") return "prep";
  if (p === "между" || p === "над" || p === "под" || p === "перед") return "ins";
  if (p === "через" || p === "про") return "acc";
  return null;
}

const ENDS = (word, ...endings) => endings.some((e) => word.endsWith(e));
const plain = (word) => (word || "").replace(/\+/g, "").toLowerCase();

/** Cardinal case from a preposition and the following word; default is nominative. */
function cardinalCase(prep, next) {
  const p = prepKey(prep), w = plain(next), fixed = caseByPrep(prep);
  if (fixed) return fixed === "acc" ? "nom" : fixed;
  if (p === "с" || p === "со") return ENDS(w, "ами", "ями", "ом", "ем", "ём", "ой", "ей", "ью") ? "ins" : "gen";
  if (p === "за") return ENDS(w, "ами", "ями", "ом", "ем", "ём") ? "ins" : "nom";
  if (p === "в" || p === "во" || p === "на") return ENDS(w, "ах", "ях") ? "prep" : "nom";
  return "nom";
}

/** Heuristic gender for 1 and 2 from the noun ending in case c. */
function genderByNoun(next, c, count) {
  const w = plain(next);
  if (!w) return "m";
  if (c === "nom" || c === "acc") {
    if (count === "one") {
      if (ENDS(w, "а", "я") || (c === "acc" && ENDS(w, "у", "ю"))) return "f";
      return ENDS(w, "о", "е", "ё") ? "n" : "m";
    }
    return ENDS(w, "ы", "и") ? "f" : "m";
  }
  if (count !== "one") return "m";
  if (c === "gen") return ENDS(w, "ы", "и") ? "f" : "m";
  if (c === "dat") return ENDS(w, "е", "и") ? "f" : "m";
  if (c === "ins") return ENDS(w, "ой", "ей", "ью") ? "f" : "m";
  return ENDS(w, "и") ? "f" : "m";
}

// Contextual expansion rules.

const MONTHS = plusy("января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря");
const YEAR_NOUNS = { "год": ["nom", false], "года": ["gen", false], "году": ["prep", false], "годом": ["ins", false],
  "годы": ["nom", true], "годов": ["gen", true], "годам": ["dat", true], "годами": ["ins", true], "годах": ["prep", true] };
const YEAR_ABBR = { prep: ["году", "годах"], dat: ["году", "годам"], gen: ["года", "годов"], acc: ["год", "годы"],
                    nom: ["год", "годы"], ins: ["годом", "годами"] };

function yearRule(text) {
  const re = new RegExp(`${PREP_RE}(?<a>\\d{1,4})(?:-[${L}]{1,3})?(?:\\s*[–—-]\\s*(?<b>\\d{1,4})(?:-[${L}]{1,3})?)?` +
    `\\s+(?<noun>(?:${plusy("годами|годах|годам|годов|годом|годы|году|года|год")})${NOT_LETTER_AFTER}|гг\\.|г\\.)`, "gi");
  return text.replace(re, (whole, ...args) => {
    const g = args.at(-1), offset = args.at(-3);
    const noun = plain(g.noun), prep = prepKey(g.prep), abbr = noun.endsWith(".");
    if (abbr && (g.a.length < 3 || (g.b && g.b.length < 3))) return whole; // Small quantities with this abbreviation are more likely grams than years.
    let c, plural;
    if (abbr) {
      plural = noun === "гг.";
      if (["в", "во", "о", "об", "обо", "при"].includes(prep)) c = "prep";
      else if (["к", "ко", "по"].includes(prep)) c = "dat";
      else if (GEN_PREPS.has(prep) || prep === "с" || prep === "со") c = "gen";
      else if (["на", "за", "через", "про"].includes(prep)) c = "acc";
      else if (new RegExp(`(?:${MONTHS})\\s*$`, "i").test(text.slice(0, offset))) c = "gen";
      else c = "nom";
    } else {
      [c, plural] = YEAR_NOUNS[noun];
      if (noun === "году" && ["к", "ко", "по"].includes(prep)) c = "dat";
    }
    const nounWord = abbr ? YEAR_ABBR[c][plural ? 1 : 0] : g.noun;
    const gender = plural && !g.b ? "pl" : "m";
    const words = ordinal(g.a, c, gender) + (g.b ? " — " + ordinal(g.b, c, gender) : "");
    return `${g.prepw ?? ""}${words} ${nounWord}`;
  });
}

/** Year ranges: first year uses genitive; second agrees with the noun. */
function yearRangeRule(text) {
  const re = new RegExp(`${NOT_LETTER_BEFORE}(?<p1>с|со|от)\\s+(?<a>\\d{3,4})\\s+(?<p2>по|до)\\s+(?<b>\\d{3,4})` +
    `\\s+(?<noun>(?:${plusy("годы|годов|года|год")})${NOT_LETTER_AFTER}|гг\\.|г\\.)`, "gi");
  return text.replace(re, (whole, ...args) => {
    const g = args.at(-1), noun = plain(g.noun), plural = noun === "гг." || noun === "годы" || noun === "годов";
    const c = ["года", "годов"].includes(noun) || prepKey(g.p2) === "до" ? "gen" : "nom";
    const nounWord = noun.endsWith(".") ? YEAR_ABBR[c][plural ? 1 : 0] : g.noun;
    return `${g.p1} ${ordinal(g.a, "gen", "m")} ${g.p2} ${ordinal(g.b, c, "m")} ${nounWord}`;
  });
}

/** Date ranges: first day uses genitive; second follows the range preposition. */
function dateRangeRule(text) {
  const re = new RegExp(`${NOT_LETTER_BEFORE}(?<p1>с|со|от)\\s+(?<a>\\d{1,2})\\s+(?<p2>по|до)\\s+(?<b>\\d{1,2})` +
    `\\s+(?<month>${MONTHS})${NOT_LETTER_AFTER}`, "gi");
  return text.replace(re, (whole, ...args) => {
    const g = args.at(-1);
    if (Number(g.a) > 31 || Number(g.b) > 31) return whole;
    const c = prepKey(g.p2) === "по" ? "acc" : "gen";
    return `${g.p1} ${ordinal(g.a, "gen", "n")} ${g.p2} ${ordinal(g.b, c, "n")} ${g.month}`;
  });
}

function dateRule(text) {
  const re = new RegExp(`${PREP_RE}(?<d>\\d{1,2})(?:-?(?:го|е|ое|ого|му))?\\s+(?<month>${MONTHS})${NOT_LETTER_AFTER}`, "gi");
  return text.replace(re, (whole, ...args) => {
    const g = args.at(-1), day = Number(g.d), prep = prepKey(g.prep);
    if (day < 1 || day > 31) return whole;
    let c = "gen";
    if (prep === "к" || prep === "ко") c = "dat";
    else if (["на", "по", "через", "про", "за"].includes(prep)) c = "acc";
    return `${g.prepw ?? ""}${ordinal(day, c, "n")} ${g.month}`;
  });
}

const DECADE_CASES = { "е": "nom", "х": "prep", "м": "dat", "ми": "ins" };

function decadeRule(text) {
  // Decade suffixes; small day numbers are handled by suffixRule instead.
  const re = new RegExp(`(?<![\\d])(?<n>\\d{2,3}0|[2-9]0)-(?<suf>ми|е|х|м)${NOT_LETTER_AFTER}`, "g");
  return text.replace(re, (whole, n, suf) => ordinal(n, DECADE_CASES[suf], "pl"));
}

const SUFFIXES = [
  [["ыми", "ими", "ми"], "pl", "ins"], [["ого", "его", "го"], "m", "gen"], [["ому", "ему", "му"], "m", "dat"],
  [["ый", "ий", "ой", "й"], "m", "nom"], [["ая", "яя", "ья", "я"], "f", "nom"], [["ую", "юю", "ю"], "f", "acc"],
  [["ое", "ее", "ье", "е"], "n", "nom"], [["ые", "ие", "ьи"], "pl", "nom"], [["ых", "их", "х"], "pl", "prep"],
  [["ым", "им"], "m", "ins"], [["ом", "ем"], "m", "prep"], [["м"], "m", null],
];

function suffixRule(text) {
  const all = SUFFIXES.flatMap(([list]) => list).sort((a, b) => b.length - a.length).join("|");
  const re = new RegExp(`${PREP_RE}(?<n>\\d+)-(?<suf>${all})${NOT_LETTER_AFTER}(?<after>\\s+(?<next>[${L}+]+))?`, "gi");
  return text.replace(re, (whole, ...args) => {
    const g = args.at(-1), suf = g.suf.toLowerCase(), prep = prepKey(g.prep), next = plain(g.next);
    let [, gender, c] = SUFFIXES.find(([list]) => list.includes(suf));
    if (["й", "ой", "ый", "ий"].includes(suf) && ENDS(next, "е", "и", "ы", "ой", "ей", "ью")) {
      // Feminine ordinal suffixes with oblique case prepositions.
      gender = "f";
      const fixed = caseByPrep(prep);
      if (fixed && fixed !== "acc") c = fixed;
      else if (ENDS(next, "ой", "ей", "ью")) c = "ins";
      else if (ENDS(next, "ы")) c = "gen";
      else c = ["к", "ко", "по"].includes(prep) ? "dat" : "prep";
    }
    if (c === null) c = ["в", "во", "на", "о", "об", "обо", "при"].includes(prep) ? "prep" : "ins";
    return `${g.prepw ?? ""}${ordinal(g.n, c, gender)}${g.after ?? ""}`;
  });
}

// Roman numerals.
const ROMAN = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

function romanValue(s) {
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const v = ROMAN[s[i]], next = ROMAN[s[i + 1]] ?? 0;
    total += v < next ? -v : v;
  }
  return total > 0 && total < 4000 && toRoman(total) === s ? total : null;
}

function toRoman(n) {
  const table = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"],
    [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = "";
  for (const [v, r] of table) while (n >= v) { out += r; n -= v; }
  return out;
}

// Numbered nouns: gender and case from their endings.
const COUNTED_NOUNS = [
  ["век", "m"], ["съезд", "m"], ["созыв", "m"], ["том", "m"], ["класс", "m"], ["раздел", "m"], ["конгресс", "m"],
  ["акт", "m"], ["сезон", "m"], ["чемпионат", "m"], ["турнир", "m"], ["этап", "m"], ["курс", "m"], ["пункт", "m"],
  ["глав", "f"], ["част", "f"], ["олимпиад", "f"], ["книг", "f"], ["сцен", "f"], ["сери", "f"], ["картин", "f"],
  ["столети", "n"], ["тысячелети", "n"], ["действи", "n"], ["явлени", "n"],
];

/** Read gender and case from COUNTED_NOUNS; return null for unknown nouns. */
function countedNoun(word, prep) {
  const w = plain(word);
  for (const [stem, gender] of COUNTED_NOUNS) {
    if (!w.startsWith(stem)) continue;
    const end = w.slice(stem.length), p = prepKey(prep);
    const dativeOrPrep = ["к", "ко", "по"].includes(p) ? "dat" : "prep";
    let c = null;
    if (gender === "m") c = { "": "nom", "а": "gen", "у": "dat", "ом": "ins", "е": "prep", "ов": "gen", "ах": "prep", "ам": "dat", "ами": "ins", "и": "nom", "ы": "nom" }[end];
    if (gender === "f") c = { "а": "nom", "ь": "nom", "я": "nom", "ы": "gen", "и": ["в", "во", "на", "о", "об", "при"].includes(p) ? "prep" : ["к", "ко", "по"].includes(p) ? "dat" : "gen", "е": dativeOrPrep, "у": "acc", "ю": "acc", "ой": "ins", "ью": "ins", "ей": "ins" }[end];
    if (gender === "n") c = { "е": "nom", "я": "gen", "ю": "dat", "ем": "ins", "и": "prep" }[end];
    if (c === undefined || c === null) return null;
    return { gender, c };
  }
  return null;
}

function romanAfterNounRule(text) {
  // Number after a noun, such as chapter IV or volume II.
  const re = new RegExp(`${PREP_RE}(?<noun>(?:[Гг]лав|[Чч]аст|[Кк]ниг|[Сс]цен|[Рр]аздел|[Дд]ействи|[Яя]влени|[Кк]артин|Том|Акт)[${L}+]*)` +
    `\\s+(?<num>[IVXLCDM]+|\\d{1,3})(?![A-Za-z0-9-])`, "g");
  return text.replace(re, (whole, ...args) => {
    const g = args.at(-1), info = countedNoun(g.noun, g.prep);
    const value = /^\d+$/.test(g.num) ? Number(g.num) : romanValue(g.num);
    if (!info || !value) return whole;
    return `${g.prepw ?? ""}${g.noun} ${ordinal(value, info.c, info.gender)}`;
  });
}

const CENTURY_ABBR = { nom: ["век", "века"], gen: ["века", "веков"], dat: ["веку", "векам"], acc: ["век", "века"],
                       ins: ["веком", "веками"], prep: ["веке", "веках"] };

function romanBeforeNounRule(text) {
  // Centuries, congresses, and ranges of Roman numerals.
  const re = new RegExp(`${PREP_RE}(?<![A-Za-z])(?<a>[IVXLCDM]+)(?:\\s*[–—-]\\s*(?<b>[IVXLCDM]+))?\\s+(?<noun>вв\\.|в\\.|[${L}+]+)`, "g");
  return text.replace(re, (whole, ...args) => {
    const g = args.at(-1);
    if (g.noun === "в." || g.noun === "вв.") {
      const a = romanValue(g.a), b = g.b ? romanValue(g.b) : null, plural = g.noun === "вв.";
      if (!a || (g.b && !b)) return whole;
      const p = prepKey(g.prep);
      let c = caseByPrep(g.prep) ?? (["в", "во", "на"].includes(p) ? "prep" : ["с", "со"].includes(p) ? "gen" : "nom");
      if (c === "acc") c = "nom";
      const words = ordinal(a, c, "m") + (b ? " — " + ordinal(b, c, "m") : "");
      return `${g.prepw ?? ""}${words} ${CENTURY_ABBR[c][plural ? 1 : 0]}`;
    }
    const info = countedNoun(g.noun, g.prep);
    const a = romanValue(g.a), b = g.b ? romanValue(g.b) : null;
    if (!info || !a || (g.b && !b)) return whole;
    const words = ordinal(a, info.c, info.gender) + (b ? " — " + ordinal(b, info.c, info.gender) : "");
    return `${g.prepw ?? ""}${words} ${g.noun}`;
  });
}

const FEMALE_NAMES = ["Екатерин", "Елизавет", "Анн", "Мари", "Изабелл", "Виктори", "Ирин", "Ольг", "Софь", "Софи",
  "Маргарит", "Елен", "Кристин", "Анастаси", "Наталь", "Евдоки"];

function monarchRule(text) {
  // Regnal numbers following personal names, with case agreement.
  const re = new RegExp(`(?<name>[А-ЯЁ][а-яё]+)\\s+(?<r>[IVX]{1,6})(?![A-Za-z0-9])`, "g");
  return text.replace(re, (whole, name, r) => {
    const value = romanValue(r);
    if (!value) return whole;
    const female = FEMALE_NAMES.some((stem) => name.startsWith(stem));
    let c;
    if (female) c = ENDS(name, "а", "я") ? "nom" : ENDS(name, "ы", "и") ? "gen" : ENDS(name, "у", "ю") ? "acc" : ENDS(name, "ой", "ей") ? "ins" : "prep";
    else c = ENDS(name, "ом", "ем", "ём") ? "ins" : ENDS(name, "а", "я") ? "gen" : ENDS(name, "у", "ю") ? "dat" : ENDS(name, "е") ? "prep" : "nom";
    const words = ordinal(value, c, female ? "f" : "m");
    return `${name} ${words[0].toUpperCase()}${words.slice(1)}`;
  });
}

const PERCENT = { one: ["процент", "процента", "проценту", "процент", "процентом", "проценте"],
                  few: ["процента", "процентов", "процентам", "процента", "процентами", "процентах"],
                  many: ["процентов", "процентов", "процентам", "процентов", "процентами", "процентах"] };

function percentRule(text) {
  const re = new RegExp(`${PREP_RE}(?<n>\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+|\\d+)(?<frac>[.,]\\d{1,3})?\\s?%`, "gi");
  return text.replace(re, (whole, ...args) => {
    const g = args.at(-1);
    if (g.frac) return `${g.prepw ?? ""}${g.n}${g.frac} процента`; // text.js expands fractions; use genitive singular for the percentage noun.
    let c = caseByPrep(g.prep) ?? (["с", "со"].includes(prepKey(g.prep)) ? "gen" : "nom");
    if (c === "acc") c = "nom";
    const n = BigInt(g.n.replace(/\D/g, "")), cls = countClass(n);
    return `${g.prepw ?? ""}${cardinal(n, c, "m")} ${PERCENT[cls][CASE_INDEX[c]]}`;
  });
}

function timeRule(text) {
  const re = new RegExp(`${PREP_RE}(?<![\\d:])(?<h>[01]?\\d|2[0-3]):(?<m>[0-5]\\d)(?![\\d:])`, "gi");
  return text.replace(re, (whole, ...args) => {
    const g = args.at(-1);
    let c = caseByPrep(g.prep) ?? "nom";
    if (c === "acc") c = "nom";
    const minutes = g.m === "00" ? "ноль ноль" : (g.m[0] === "0" ? "ноль " : "") + cardinal(Number(g.m), c, "f");
    return `${g.prepw ?? ""}${cardinal(Number(g.h), c, "m")} ${minutes}`;
  });
}

// Frequent feminine nouns with ordinal numbering; unknown nouns default to masculine.
const FEMALE_NOUNS = ["глав", "част", "страниц", "строк", "строчк", "лини", "улиц", "квартир", "палат", "комнат",
  "сери", "книг", "сцен", "картин", "недел", "задач", "лекци", "полк", "позици", "школ", "групп", "команд",
  "очеред", "аудитори", "колонк", "граф", "таблиц", "клетк", "палуб", "платформ", "секци", "ступен"];

/** Remaining integers: case from context, gender for 1 and 2 from the noun. */
function cardinalRule(text) {
  const re = new RegExp(`${PREP_RE}(?<n>\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+(?!\\d)|\\d+)(?<after>\\s+(?<next>[${L}+]+))?`, "gi");
  return text.replace(re, (whole, ...args) => {
    const g = args.at(-1), n = BigInt(g.n.replace(/\D/g, ""));
    const cls = countClass(n), next = plain(g.next), p = prepKey(g.prep);
    // Singular prepositional nouns imply an ordinal number rather than a quantity.
    if (["в", "во", "на", "о", "об", "обо", "при"].includes(p) && /[^аеиоуыэюяё]е$/.test(next) && n < 10000n) {
      const female = FEMALE_NOUNS.some((stem) => next.startsWith(stem));
      return `${g.prepw}${ordinal(n, "prep", female ? "f" : "m")}${g.after}`;
    }
    let c = cardinalCase(g.prep, g.next);
    if (c === "nom" && cls === "one" && ENDS(plain(g.next), "у", "ю")) c = "acc"; // Feminine accusative one before a duration noun.
    const last = Number(n % 100n);
    const needsGender = last % 10 === 1 && last !== 11 || (last % 10 === 2 && last !== 12 && (c === "nom" || c === "acc"));
    const gender = needsGender ? genderByNoun(g.next, c, cls) : "m";
    return `${g.prepw ?? ""}${cardinal(n, c, gender)}${g.after ?? ""}`;
  });
}

/** Apply before generic expansion; Roman numerals must precede Latin transliteration. */
function applyNumberRules(text) {
  text = romanAfterNounRule(text);
  text = romanBeforeNounRule(text);
  text = monarchRule(text);
  text = yearRangeRule(text);
  text = yearRule(text);
  text = dateRangeRule(text);
  text = dateRule(text);
  text = decadeRule(text);
  text = suffixRule(text);
  text = timeRule(text);
  text = percentRule(text);
  return text;
}

globalThis.SileroNumbers = { cardinal, ordinal, applyNumberRules, cardinalRule, countClass };

})();
(() => {
// Russian text preparation: normalization, Cyrillic detection, and preservation of source stress.
// Includes sentence splitting for bounded model input.
"use strict";

const VOWELS = "аеёиоуыэюяАЕЁИОУЫЭЮЯ";
const ACUTE = "́";
const ACUTE_RE = new RegExp(`([${VOWELS}])${ACUTE}`, "g");
const LONE_PLUS_RE = new RegExp(`\\+(?![${VOWELS}])`, "g");
const DECIMAL_RE = /(?<![\d.,])(\d+)[.,](\d{1,3})(?![\d.,]*\d)/g;
const NUMBER_RE = /\d{1,3}(?:[   ]\d{3})+(?!\d)|\d+/g;
const LATIN_RE = /[A-Za-z]+(?:'[A-Za-z]+)?/g;
const SYMBOLS = [["%", " процентов"], ["№", "номер "], ["=", " равно "], ["&", " и "]];
const UNITS = ["ноль", "один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь",
  "девять", "десять", "одиннадцать", "двенадцать", "тринадцать", "четырнадцать",
  "пятнадцать", "шестнадцать", "семнадцать", "восемнадцать", "девятнадцать"];
const TENS = ["", "", "двадцать", "тридцать", "сорок", "пятьдесят", "шестьдесят", "семьдесят",
  "восемьдесят", "девяносто"];
const HUNDREDS = ["", "сто", "двести", "триста", "четыреста", "пятьсот", "шестьсот", "семьсот",
  "восемьсот", "девятьсот"];
const SCALES = [["", "", "", false], ["тысяча", "тысячи", "тысяч", true],
  ["миллион", "миллиона", "миллионов", false], ["миллиард", "миллиарда", "миллиардов", false],
  ["триллион", "триллиона", "триллионов", false]];
const FRACTIONS = { 1: ["десятая", "десятых"], 2: ["сотая", "сотых"], 3: ["тысячная", "тысячных"] };
const LATIN_GROUPS = [["tion", "шн"], ["igh", "ай"], ["sh", "ш"], ["ch", "ч"], ["zh", "ж"], ["th", "з"],
  ["ph", "ф"], ["kh", "х"], ["ck", "к"], ["qu", "кв"], ["oo", "у"], ["ee", "и"], ["ea", "и"], ["ou", "ау"],
  ["ow", "оу"], ["ai", "эй"], ["ay", "эй"], ["ce", "се"], ["ci", "си"], ["cy", "си"]];
const LATIN_LETTERS = Object.fromEntries([..."abcdefghijklmnopqrstuvwxyz"].map((c, i) =>
  [c, ["а", "б", "к", "д", "е", "ф", "г", "х", "и", "дж", "к", "л", "м", "н", "о", "п", "к", "р", "с", "т",
    "у", "в", "в", "кс", "и", "з"][i]]));

function plural(number, one, few, many) {
  const n100 = Number(number % 100n);
  if (n100 >= 11 && n100 <= 14) return many;
  return { 1: one, 2: few, 3: few, 4: few }[Number(number % 10n)] ?? many;
}

function triplet(number, feminine) {
  const words = number >= 100 ? [HUNDREDS[Math.floor(number / 100)]] : [];
  let rest = number % 100;
  if (rest >= 20) { words.push(TENS[Math.floor(rest / 10)]); rest %= 10; }
  if (rest) words.push(feminine && (rest === 1 || rest === 2) ? (rest === 1 ? "одна" : "две") : UNITS[rest]);
  return words.join(" ");
}

/** Expand integer BigInt n below 10**15 in nominative case; larger values are read digit by digit. */
function numberWords(n, feminine = false) {
  if (n >= 10n ** 15n) return [...n.toString()].map((d) => UNITS[Number(d)]).join(" ");
  if (n === 0n) return UNITS[0];
  const words = [];
  for (let scale = SCALES.length - 1; scale >= 0; scale--) {
    const group = Number((n / 1000n ** BigInt(scale)) % 1000n);
    if (group === 0) continue;
    const [one, few, many, scaleFeminine] = SCALES[scale];
    words.push(triplet(group, scale ? scaleFeminine : feminine));
    if (scale) words.push(plural(BigInt(group), one, few, many));
  }
  return words.join(" ");
}

function decimalWords(whole, fraction) {
  const w = BigInt(whole), f = BigInt(fraction), [single, many] = FRACTIONS[fraction.length];
  return `${numberWords(w, true)} ${plural(w, "целая", "целых", "целых")} ` +
    `${numberWords(f, true)} ${plural(f, single, many, many)}`;
}

function transliterate(word) {
  const lower = word.toLowerCase().replaceAll("'", "");
  const result = [];
  let i = 0;
  while (i < lower.length) {
    const group = LATIN_GROUPS.find(([latin]) => lower.startsWith(latin, i));
    if (group) { result.push(group[1]); i += group[0].length; continue; }
    const c = lower[i];
    if (c === "y" && i === 0) result.push("й");
    else if (!(c === "e" && i === lower.length - 1 && lower.length > 3)) result.push(LATIN_LETTERS[c] ?? "");
    i += 1;
  }
  const text = result.join("") || word;
  const first = word.slice(0, 1);
  return first && first !== first.toLowerCase() ? text.slice(0, 1).toUpperCase() + text.slice(1) : text;
}

/** Normalize stress marks, symbols, Latin letters, and contextual numbers before synthesis. */
function normalizeForSilero(text) {
  text = text.replace(ACUTE_RE, "+$1").replaceAll(ACUTE, "");
  text = text.replace(LONE_PLUS_RE, " плюс ");
  for (const [symbol, words] of SYMBOLS) if (symbol !== "%") text = text.replaceAll(symbol, words);
  text = SileroNumbers.applyNumberRules(text);
  text = text.replaceAll("%", " процентов");
  text = text.replace(DECIMAL_RE, (_, whole, fraction) => decimalWords(whole, fraction));
  text = SileroNumbers.cardinalRule(text);
  text = text.replace(NUMBER_RE, (m) => numberWords(BigInt(m.replace(/\D/g, ""))));
  text = text.replace(LATIN_RE, (m) => transliterate(m));
  return text.replace(/[ \t]{2,}/g, " ").trim();
}

const CYRILLIC_RANGES = [[0x0400, 0x052f], [0x1c80, 0x1c8f], [0x2de0, 0x2dff], [0xa640, 0xa69f]];

/** Return the proportion of Cyrillic letters among all letters. */
function cyrillicRatio(text) {
  let letters = 0, cyrillic = 0;
  for (const char of text) {
    if (!/\p{L}/u.test(char)) continue;
    letters += 1;
    const code = char.codePointAt(0);
    if (CYRILLIC_RANGES.some(([low, high]) => code >= low && code <= high)) cyrillic += 1;
  }
  return letters ? cyrillic / letters : 0;
}

const PLUS_STRESS_RE = new RegExp(`\\+(?=[${VOWELS}])`, "g");
const ACUTE_STRESS_RE = new RegExp(`([${VOWELS}])${ACUTE}`, "g");
const MARKED_WORD_RE = new RegExp(`(?:[\\p{L}\\p{Nl}\\p{No}]|[+${ACUTE}])+`, "gu");

/** Keep words already stressed in source, converting acute accents to plus marks. */
function keepSourceStress(source, result) {
  const sourceWords = source.match(MARKED_WORD_RE) ?? [];
  if (sourceWords.length !== (result.match(MARKED_WORD_RE) ?? []).length) return result;
  let index = 0;
  return result.replace(MARKED_WORD_RE, (word) => {
    const original = sourceWords[index++];
    PLUS_STRESS_RE.lastIndex = 0; ACUTE_STRESS_RE.lastIndex = 0;
    if (!PLUS_STRESS_RE.test(original) && !ACUTE_STRESS_RE.test(original)) return word;
    return original.replace(ACUTE_STRESS_RE, "+$1");
  });
}

/** Split paragraphs into sentences; split long sentences at punctuation or spaces (at most maxLength). */
function splitSentences(text, maxLength = 300) {
  const paragraphs = text.split(/\n\s*\n|\r?\n/).map((p) => p.trim()).filter(Boolean);
  return paragraphs.map((paragraph) => {
    const sentences = paragraph.split(/(?<=[.!?…])\s+(?=\S)/).filter(Boolean);
    const result = [];
    for (let sentence of sentences) {
      while (sentence.length > maxLength) {
        const window = sentence.slice(0, maxLength);
        const cut = Math.max(window.lastIndexOf(", "), window.lastIndexOf("; "), window.lastIndexOf(" — "));
        const at = cut > maxLength / 3 ? cut + 1 : (window.lastIndexOf(" ") > 0 ? window.lastIndexOf(" ") : maxLength);
        result.push(sentence.slice(0, at).trim());
        sentence = sentence.slice(at).trim();
      }
      if (sentence) result.push(sentence);
    }
    return result;
  });
}

globalThis.SileroText = { normalizeForSilero, cyrillicRatio, keepSourceStress, splitSentences, numberWords };

})();
(() => {
// Browser port of Silero Stress 1.5 (MIT, snakers4/silero-stress): accentor and homograph solver.
// Includes its BERT tokenizer and line-by-line stress wrapper.
// Defaults: stress words, resolve homographs, restore contextual yo, and skip monosyllabic stress.
// The n-gram EmbeddingBag and MLP run in JavaScript float32; homograph BERT runs in ONNX.
// export_stress.py supplies stress.json, stress.bin, and bert.onnx.
"use strict";

const STRESS_VOWELS = "аоуыэиеяёю";
const PLUS_GUARD = ""; // Hide literal source plus signs while the model runs.

function isLower(c) { return c !== c.toUpperCase() && c === c.toLowerCase(); }
function isUpper(c) { return c !== c.toLowerCase() && c === c.toUpperCase(); }
function countVowels(word) { let n = 0; for (const c of word) if (STRESS_VOWELS.includes(c)) n++; return n; }

/** Float32 dense layers: W[out, in] * x[in] + b; ReLU between layers. */
function mlp(layers, x) {
  for (let l = 0; l < layers.length; l++) {
    const { weight, bias, out, inp } = layers[l];
    const y = new Float32Array(out);
    for (let o = 0; o < out; o++) {
      let s = 0;
      const row = o * inp;
      for (let i = 0; i < inp; i++) s += weight[row + i] * x[i];
      y[o] = s + bias[o];
      if (l < layers.length - 1 && y[o] < 0) y[o] = 0;
    }
    x = y;
  }
  return x;
}

function softmaxArgmax(logits) {
  let max = -Infinity, arg = 0;
  for (let i = 0; i < logits.length; i++) if (logits[i] > max) { max = logits[i]; arg = i; }
  let sum = 0;
  for (const v of logits) sum += Math.exp(v - max);
  return { arg, prob: 1 / sum }; // Argmax probability is exp(0) divided by the normalized exponential sum.
}

class Accentor {
  constructor(meta, weights) {
    this.ngrams = new Map(meta.ngrams.map((g, i) => [g, i]));
    this.unk = this.ngrams.get("UNK");
    this.exceptions = new Map(Object.entries(meta.exceptions));
    this.dim = meta.dim;
    this.emb = weights.acc_emb; // Int8Array [N, dim].
    this.scale = Math.fround(meta.scale); this.zero = Math.fround(meta.zero);
    const layers = (head) => [0, 2, 4, 6].map((i) => {
      const w = weights[`${head}.${i}.weight`];
      return { weight: w.data, bias: weights[`${head}.${i}.bias`].data, out: w.shape[0], inp: w.shape[1] };
    });
    this.stressClf = layers("stress_clf"); this.yoClf = layers("yo_clf");
  }

  /** Embed all known substrings of the boundary-marked word using their mean. */
  embed(word) {
    const text = `<${word}>`, ids = [];
    for (let n = 1; n <= word.length + 3; n++) {
      for (let i = 0; i + n <= text.length; i++) {
        const id = this.ngrams.get(text.slice(i, i + n));
        if (id !== undefined) ids.push(id);
      }
    }
    if (word.length < 1) { const id = this.ngrams.get(word); if (id !== undefined) ids.push(id); }
    if (!ids.length) ids.push(this.unk);
    const out = new Float32Array(this.dim);
    for (const id of ids) {
      for (let d = 0; d < this.dim; d++) out[d] += Math.fround(this.scale * (this.emb[id * this.dim + d] - this.zero));
    }
    for (let d = 0; d < this.dim; d++) out[d] = out[d] / ids.length;
    return out;
  }

  predict(word) {
    const e = this.embed(word);
    const stress = softmaxArgmax(mlp(this.stressClf, e)), yo = softmaxArgmax(mlp(this.yoClf, e));
    return { stressPred: stress.arg, stressProb: stress.prob, yoPred: yo.arg, yoProb: yo.prob };
  }

  tokenize(sentence) {
    const tokens = [], inputs = [], mask = [];
    for (const word of sentence.split(/([\s.,!?;:<>=()/\\]+)/)) {
      const parts = word.split("-");
      let curTokens, curMask;
      if (parts.length === 1) { curTokens = parts; curMask = [true]; }
      else {
        curTokens = [...parts.slice(0, -1).map((p) => p + "-"), parts.at(-1)];
        curMask = [...parts.slice(0, -1).map(() => true), parts.at(-1) !== "то"];
      }
      const curInputs = curTokens.map((t) => t.toLowerCase().replace(/[^А-Яа-яёЁ]/g, ""));
      tokens.push(...curTokens); inputs.push(...curInputs);
      mask.push(...curInputs.map((x, i) => x.length > 0 && curMask[i]));
    }
    return { tokens, inputs, mask };
  }

  positions(word, stressedIds, yoIds) {
    const vowelIds = [], yeIds = [];
    [...word].forEach((c, i) => { if (STRESS_VOWELS.includes(c)) vowelIds.push(i); if (c === "е") yeIds.push(i); });
    return {
      stress: stressedIds.filter((idx) => idx < vowelIds.length).map((idx) => vowelIds[idx]),
      yo: yoIds.filter((idx) => idx > 0 && idx - 1 < yeIds.length).map((idx) => yeIds[idx - 1]),
      numVowels: vowelIds.length, firstVowel: vowelIds.length ? vowelIds[0] : -1,
    };
  }

  exception(clean, raw, haveStress) {
    const [excStress, excYo] = this.exceptions.get(clean);
    const yo = (w, i) => w.slice(0, i) + (isLower(w[i]) ? "ё" : "Ё") + w.slice(i + 1);
    if (haveStress) {
      const userPositions = [...raw].map((c, i) => (c === "+" ? i : -1)).filter((i) => i >= 0);
      let word = raw.replaceAll("+", "");
      if (excYo !== -1 && userPositions.includes(excYo + 1)) word = yo(word, excYo);
      for (const pos of userPositions) word = word.slice(0, pos) + "+" + word.slice(pos);
      return word;
    }
    if (excYo !== -1) raw = yo(raw, excYo);
    return raw.slice(0, excStress) + "+" + raw.slice(excStress);
  }

  /** AccentorNgram call; homographs have already been resolved. */
  /** skipSingle excludes function words from the optional monosyllabic stress mode. */
  call(sentence, { putStress = true, putYo = true, singleVowel = false, skipSingle = null } = {}) {
    if (!(putStress || putYo)) return sentence;
    const { tokens, inputs, mask } = this.tokenize(sentence);
    const out = [];
    tokens.forEach((token, idx) => {
      let raw = token;
      const clean = inputs[idx], lower = raw.toLowerCase();
      if (!mask[idx]) { out.push(raw); return; }
      const haveStress = lower.includes("+"), haveYo = lower.includes("ё");
      if (haveStress && haveYo) { out.push(raw); return; }
      if (!haveStress && haveYo && putStress) {
        if (countVowels(lower) === 1 && !singleVowel) { out.push(raw); return; }
        const yoPositions = [...lower].map((c, i) => (c === "ё" ? i : -1)).filter((i) => i >= 0);
        yoPositions.forEach((pos, i) => { raw = raw.slice(0, pos + i) + "+" + raw.slice(pos + i); });
        out.push(raw); return;
      }
      if (this.exceptions.has(clean)) { out.push(this.exception(clean, raw, haveStress)); return; }
      const p = this.predict(clean);
      let stressedIds = [p.stressPred];
      const passedStress = p.stressProb > (putStress ? 0.5 : 1);
      let setStress = passedStress && !haveStress;
      const yoIds = [p.yoPred];
      const setYo = p.yoProb > (putYo ? 0.5 : 1);
      if (haveStress) stressedIds = lower.split("+").map((part) => countVowels(part));
      const pos = this.positions(lower, stressedIds, yoIds);
      if (pos.numVowels === 0) { out.push(raw); return; }
      for (const yoPos of pos.yo) {
        if (pos.stress.includes(yoPos) && setYo && lower[yoPos] === "е") {
          raw = raw.slice(0, yoPos) + (isLower(raw[yoPos]) ? "ё" : "Ё") + raw.slice(yoPos + 1);
        }
      }
      let stressPositions = pos.stress;
      if (pos.numVowels === 1) {
        stressPositions = [pos.firstVowel];
        setStress = singleVowel && putStress && !(skipSingle && skipSingle.has(clean));
      }
      if (!haveStress && setStress) {
        stressPositions.forEach((sp, i) => { raw = raw.slice(0, sp + i) + "+" + raw.slice(sp + i); });
      }
      out.push(raw);
    });
    return out.join("");
  }
}

// BERT BasicTokenizer and WordPiece without lowercasing, matching the upstream tokenizer.
class BertTokenizer {
  constructor(meta) {
    this.vocab = new Map(meta.vocab.map((t, i) => [t, i]).filter(([t]) => t !== ""));
    this.neverSplit = new Set(meta.never_split);
    Object.assign(this, { unk: meta.unk, cls: meta.cls, sep: meta.sep, pad: meta.pad,
                          homoStart: meta.homo_start, homoEnd: meta.homo_end });
  }

  static isPunctuation(c) {
    const cp = c.codePointAt(0);
    return (cp >= 33 && cp <= 47) || (cp >= 58 && cp <= 64) || (cp >= 91 && cp <= 96) ||
      (cp >= 123 && cp <= 126) || /\p{P}/u.test(c);
  }

  static isChinese(cp) {
    return (cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0x3400 && cp <= 0x4dbf) || (cp >= 0x20000 && cp <= 0x2a6df) ||
      (cp >= 0x2a700 && cp <= 0x2b73f) || (cp >= 0x2b740 && cp <= 0x2b81f) || (cp >= 0x2b820 && cp <= 0x2ceaf) ||
      (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0x2f800 && cp <= 0x2fa1f);
  }

  basic(text) {
    let clean = "";
    for (const c of text) {
      const cp = c.codePointAt(0);
      if (cp === 0 || cp === 0xfffd || (/\p{C}/u.test(c) && !"\t\n\r".includes(c))) continue;
      if (" \t\n\r".includes(c) || /\p{Zs}/u.test(c)) clean += " ";
      else clean += BertTokenizer.isChinese(cp) ? ` ${c} ` : c;
    }
    const out = [];
    for (const token of clean.trim().split(/\s+/).filter(Boolean)) {
      if (this.neverSplit.has(token)) { out.push(token); continue; }
      let start = true;
      const parts = [];
      for (const c of token) {
        if (BertTokenizer.isPunctuation(c)) { parts.push(c); start = true; }
        else { if (start) parts.push(""); start = false; parts[parts.length - 1] += c; }
      }
      out.push(...parts);
    }
    return out.join(" ").split(/\s+/).filter(Boolean);
  }

  wordpiece(token) {
    const chars = [...token];
    if (chars.length > 100) return ["[UNK]"];
    const pieces = [];
    let start = 0;
    while (start < chars.length) {
      let end = chars.length, found = null;
      while (start < end) {
        let sub = chars.slice(start, end).join("");
        if (start > 0) sub = "##" + sub;
        if (this.vocab.has(sub)) { found = sub; break; }
        end -= 1;
      }
      if (found === null) return ["[UNK]"];
      pieces.push(found);
      start = end;
    }
    return pieces;
  }

  encode(text) {
    const tokens = this.basic(text).flatMap((t) => this.wordpiece(t));
    return [this.cls, ...tokens.map((t) => this.vocab.get(t) ?? this.unk), this.sep];
  }
}

class HomoSolver {
  constructor(meta, bertMeta, weights, bert) {
    this.homodict = new Map(Object.entries(meta.homodict));
    this.phrases = new Map(Object.entries(meta.phrases).map(([w, p]) =>
      [w, { re: new RegExp(p.source, "i"), variants: p.variants }]));
    this.window = meta.window;
    this.tokenizer = new BertTokenizer(bertMeta);
    this.bert = bert;
    this.clf = [0, 3].map((i) => {
      const w = weights[`homo_clf.${i}.weight`];
      return { weight: w.data, bias: weights[`homo_clf.${i}.bias`].data, out: w.shape[0], inp: w.shape[1] };
    });
  }

  static cleanText(text, isStart) {
    if (!text) return "";
    text = text.replace(/[^a-zA-Zа-яА-ЯёЁ0-9\s.!?,\-]/g, "").replace(/\s+/g, " ").replace(/-{2,}/g, " - ")
      .replace(/([.!?])\1+/g, "$1").replace(/,{2,}/g, ",").replace(/\s+([.,!?])/g, "$1")
      .replace(/([.!?])\1+/g, "$1").replace(/,{2,}/g, ",").replace(/([.,!?])(?=\S)/g, "$1 ")
      .replace(/\s+/g, " ").trim();
    if (isStart) {
      text = text.replace(/^[ .,!?-]+/, "");
      if (text) text = text[0].toUpperCase() + text.slice(1).toLowerCase();
    } else {
      if (text) text = text[0] + text.slice(1).toLowerCase();
      if (text && !".!?".includes(text.at(-1))) text += ".";
    }
    return text;
  }

  predictWithPattern(phrase, text) {
    const match = phrase.re.exec(text);
    if (!match) return null;
    for (let i = 0; i < phrase.variants.length; i++) {
      if (match.groups[`g${i}`] !== undefined) return phrase.variants[i];
    }
    return null;
  }

  async call(sentence, { putStress = true, putYo = true, singleVowel = false } = {}) {
    if (!(putStress || putYo)) return sentence;
    const items = [], batch = [];
    for (const match of sentence.matchAll(/(?=.*[а-яё])[а-яё+]+/gi)) {
      const word = match[0], lower = word.toLowerCase(), start = match.index, end = start + word.length;
      if (!this.homodict.has(lower) && !this.phrases.has(lower)) continue;
      const half = Math.floor(this.window / 2);
      const before = HomoSolver.cleanText(sentence.slice(0, start), true).slice(-half);
      const after = HomoSolver.cleanText(sentence.slice(end), false).slice(0, half);
      const rawMark = `${before} [HOMO] ${lower} [/HOMO] ${after}`.trim();
      let pred = this.phrases.has(lower) ? this.predictWithPattern(this.phrases.get(lower), rawMark) : null;
      if (pred === null) {
        if (!this.homodict.has(lower)) continue;
        const ids = this.tokenizer.encode(rawMark);
        batch.push({ ids, start: ids.indexOf(this.tokenizer.homoStart), end: ids.indexOf(this.tokenizer.homoEnd),
                     item: items.length });
      }
      items.push({ start, end, word, lower, pred });
    }
    if (!items.length) return sentence;
    if (batch.length) {
      // Match the original: batch each sentence and pad without an attention mask.
      const length = Math.max(...batch.map((b) => b.ids.length));
      const ids = new BigInt64Array(batch.length * length).fill(BigInt(this.tokenizer.pad));
      batch.forEach((b, i) => b.ids.forEach((id, j) => { ids[i * length + j] = BigInt(id); }));
      const { hidden } = await this.bert.run({ input_ids: new ort.Tensor("int64", ids, [batch.length, length]) });
      const dim = hidden.dims[2], h = hidden.data;
      batch.forEach((b, i) => {
        const x = new Float32Array(2 * dim), base = i * length * dim;
        for (let d = 0; d < dim; d++) x[d] = h[base + b.start * dim + d];
        const count = b.end - (b.start + 1);
        for (let t = b.start + 1; t < b.end; t++) for (let d = 0; d < dim; d++) x[dim + d] += h[base + t * dim + d];
        for (let d = 0; d < dim; d++) x[dim + d] = x[dim + d] / count;
        const logit = mlp(this.clf, x)[0];
        const p = 1 / (1 + Math.exp(-logit));
        const index = p > 0.5 ? 1 : 0; // torch.round uses ties to even: 0.5 -> 0.
        items[b.item].pred = this.homodict.get(items[b.item].lower)[index];
      });
    }
    let result = sentence, offset = 0;
    for (const { start, end, word, pred } of items) {
      let variant = putYo ? pred : pred.replaceAll("ё", "е");
      const nVowels = [...variant].filter((c) => STRESS_VOWELS.includes(c.toLowerCase())).length;
      const stressIdx = variant.indexOf("+");
      variant = variant.replace("+", "");
      variant = [...word].map((c1, i) => (i < variant.length ? (isLower(c1) ? variant[i].toLowerCase()
        : variant[i].toUpperCase()) : "")).join("");
      if ((nVowels > 1 || singleVowel) && putStress) {
        variant = variant.slice(0, stressIdx) + "+" + variant.slice(stressIdx);
      }
      result = result.slice(0, start + offset) + variant + result.slice(end + offset);
      if ((nVowels > 1 || singleVowel) && putStress) offset += 1;
    }
    return result;
  }
}

class SileroStress {
  /** meta is stress.json; weights maps names to data/shape; bert is the ONNX session. */
  constructor(meta, weights, bert) {
    this.accentor = new Accentor(meta.acc, weights);
    this.homosolver = new HomoSolver(meta.homo, meta.bert, weights, bert);
  }

  /** Process lines while guarding literal plus signs; singleVowel enables monosyllabic stress except skipSingle. */
  async stress(text, { singleVowel = false, skipSingle = null } = {}) {
    const out = [];
    for (const line of text.split("\n")) {
      if (!line.trim()) { out.push(line); continue; }
      const guarded = line.replaceAll("+", PLUS_GUARD);
      const homo = await this.homosolver.call(guarded, { singleVowel });
      out.push(this.accentor.call(homo, { singleVowel, skipSingle }).replaceAll(PLUS_GUARD, "+"));
    }
    return out.join("\n");
  }
}

// Unstressed monosyllabic prepositions, conjunctions, and particles.
const UNSTRESSED_WORDS = new Set(["а", "и", "но", "на", "по", "за", "до", "от", "из", "у", "о", "об", "под", "над",
  "без", "для", "про", "при", "со", "во", "ко", "не", "ни", "же", "ж", "ли", "ль", "бы", "б", "то", "ведь", "лишь"]);

/** Decode stress.bin using meta.weights into named TypedArrays and shapes. */
function readWeights(meta, buffer) {
  const result = {};
  for (const [name, w] of Object.entries(meta.weights)) {
    const Type = w.dtype === "int8" ? Int8Array : Float32Array;
    const data = new Type(buffer.slice(w.offset, w.offset + w.bytes));
    result[name] = name === "acc_emb" ? data : { data, shape: w.shape };
  }
  return result;
}

globalThis.SileroStressLib = { SileroStress, readWeights, UNSTRESSED_WORDS };

})();
(() => {
// Browser Silero v5_cis_base: predictor -> acoustic -> vocoder ONNX graphs.
// Tokenization and durations mirror PartTTSModelMultiAcc_v3 and the original forward method.
"use strict";

const N_FFT = 2400;

/** Inverse real FFT matrices for the vocoder: cos_t and sin_t [N_FFT, bins]. */
function irfftMatrices() {
  const bins = N_FFT / 2 + 1, cos = new Float32Array(N_FFT * bins), sin = new Float32Array(N_FFT * bins);
  for (let n = 0; n < N_FFT; n++) {
    for (let k = 0; k < bins; k++) {
      const w = k === 0 || k === bins - 1 ? 1 : 2, angle = (2 * Math.PI * k * n) / N_FFT;
      cos[n * bins + k] = (w * Math.cos(angle)) / N_FFT;
      sin[n * bins + k] = k === 0 || k === bins - 1 ? 0 : (w * Math.sin(angle)) / N_FFT;
    }
  }
  return { cos: new ort.Tensor("float32", cos, [N_FFT, bins]), sin: new ort.Tensor("float32", sin, [N_FFT, bins]) };
}

function roundEven(x) {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

class SileroTTS {
  /** meta contains symbols, symbol_to_id, speakers, sos, eos; sessions contains the three TTS graphs. */
  constructor(meta, sessions) {
    this.meta = meta;
    this.sessions = sessions;
    this.allowed = new Set([...meta.symbols.slice(3), "^"]);
    this.matrices = irfftMatrices();
  }

  /** Russian token preparation: lowercase and retain only model symbols. */
  tokenize(text) {
    let t = text.toLowerCase().replaceAll("—", "–").replaceAll("‑", "-");
    t = [...t].filter((c) => this.allowed.has(c)).join("");
    t = t.replaceAll("^", " ^").replace(/\s+/g, " ").trim().replaceAll("^ ", "^").replace(/\^+/g, "^").trim();
    if (t.endsWith("^")) t = t.slice(0, -1).trim();
    return [...(this.meta.sos + t + this.meta.eos)].map((c) => this.meta.symbol_to_id[c]);
  }

  /** Map predicted token durations to frame indices at the original speaking rate. */
  static frameTokens(logDur) {
    const n = logDur.length, dur = new Float64Array(n);
    for (let i = 0; i < n; i++) dur[i] = roundEven(Math.max(Math.exp(logDur[i]) - 1, 0));
    dur[0] = Math.min(dur[0], 5); dur[n - 1] = Math.min(dur[n - 1], 7);
    dur[n - 2] = 13; dur[n - 3] = Math.min(dur[n - 3], 13);
    const frames = [];
    for (let i = 0; i < n; i++) for (let k = 0; k < Math.floor(dur[i] + 0.5); k++) frames.push(BigInt(i));
    return BigInt64Array.from(frames);
  }

  /** Apply the original pitch formula: p*k + (k-1)*mean_std_coef[speaker]; unvoiced zeros remain zero. */
  shiftPitch(pitch, speakerId, k) {
    if (k === 1) return pitch;
    const shift = (k - 1) * this.meta.mean_std_coef[speakerId];
    const data = Float32Array.from(pitch.data, (p) => (p === 0 ? 0 : p * k + shift));
    return new ort.Tensor("float32", data, pitch.dims);
  }

  /** Synthesize plus-marked text into float32 audio at 24 kHz; pitch=1 preserves the voice pitch. */
  async synthesize(text, voice, { pitch: k = 1 } = {}) {
    const tokens = this.tokenize(text), speakerId = this.meta.speakers[voice];
    const sequence = new ort.Tensor("int64", BigInt64Array.from(tokens.map(BigInt)), [1, tokens.length]);
    const speaker = new ort.Tensor("int64", BigInt64Array.from([BigInt(speakerId)]), [1]);
    const predicted = await this.sessions.predictor.run({ sequence, speaker });
    const pitch = this.shiftPitch(predicted.pitch, speakerId, k);
    const frames = SileroTTS.frameTokens(predicted.log_dur.data);
    const frameToken = new ort.Tensor("int64", frames, [frames.length]);
    const { mel } = await this.sessions.acoustic.run({ sequence, speaker, pitch, frame_token: frameToken });
    const { audio } = await this.sessions.vocoder.run({ mel, cos_t: this.matrices.cos, sin_t: this.matrices.sin });
    return audio.data;
  }
}

globalThis.SileroTTSLib = { SileroTTS };

})();
