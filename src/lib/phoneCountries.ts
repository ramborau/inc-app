// A trimmed list of the world's most common ISO countries with E.164 dial codes.
// India is the default in the phone input. Extend as needed.

export type PhoneCountry = {
  iso: string;     // ISO-3166-1 alpha-2, uppercase (used by libphonenumber)
  name: string;
  dial: string;    // e.g. "91"
  flag: string;    // emoji flag
};

// Helper to build the regional-indicator emoji flag from an ISO-2 code.
export function flagOf(iso: string): string {
  const A = 0x1f1e6;
  const a = "A".charCodeAt(0);
  const cc = iso.toUpperCase();
  if (cc.length !== 2) return "";
  return String.fromCodePoint(A + (cc.charCodeAt(0) - a)) + String.fromCodePoint(A + (cc.charCodeAt(1) - a));
}

const RAW: Array<[string, string, string]> = [
  // [iso, name, dial]
  ["IN", "India", "91"],
  ["US", "United States", "1"],
  ["GB", "United Kingdom", "44"],
  ["AE", "United Arab Emirates", "971"],
  ["SG", "Singapore", "65"],
  ["AU", "Australia", "61"],
  ["CA", "Canada", "1"],
  ["DE", "Germany", "49"],
  ["FR", "France", "33"],
  ["IT", "Italy", "39"],
  ["ES", "Spain", "34"],
  ["NL", "Netherlands", "31"],
  ["BE", "Belgium", "32"],
  ["CH", "Switzerland", "41"],
  ["SE", "Sweden", "46"],
  ["NO", "Norway", "47"],
  ["DK", "Denmark", "45"],
  ["FI", "Finland", "358"],
  ["IE", "Ireland", "353"],
  ["PT", "Portugal", "351"],
  ["AT", "Austria", "43"],
  ["GR", "Greece", "30"],
  ["PL", "Poland", "48"],
  ["CZ", "Czechia", "420"],
  ["RO", "Romania", "40"],
  ["TR", "Türkiye", "90"],
  ["RU", "Russia", "7"],
  ["UA", "Ukraine", "380"],
  ["IL", "Israel", "972"],
  ["SA", "Saudi Arabia", "966"],
  ["QA", "Qatar", "974"],
  ["KW", "Kuwait", "965"],
  ["OM", "Oman", "968"],
  ["BH", "Bahrain", "973"],
  ["EG", "Egypt", "20"],
  ["MA", "Morocco", "212"],
  ["NG", "Nigeria", "234"],
  ["KE", "Kenya", "254"],
  ["ZA", "South Africa", "27"],
  ["JP", "Japan", "81"],
  ["KR", "South Korea", "82"],
  ["CN", "China", "86"],
  ["HK", "Hong Kong", "852"],
  ["TW", "Taiwan", "886"],
  ["TH", "Thailand", "66"],
  ["VN", "Vietnam", "84"],
  ["ID", "Indonesia", "62"],
  ["MY", "Malaysia", "60"],
  ["PH", "Philippines", "63"],
  ["NZ", "New Zealand", "64"],
  ["PK", "Pakistan", "92"],
  ["BD", "Bangladesh", "880"],
  ["LK", "Sri Lanka", "94"],
  ["NP", "Nepal", "977"],
  ["BR", "Brazil", "55"],
  ["MX", "Mexico", "52"],
  ["AR", "Argentina", "54"],
  ["CL", "Chile", "56"],
  ["CO", "Colombia", "57"],
  ["PE", "Peru", "51"],
  ["JO", "Jordan", "962"],
];

export const COUNTRIES: PhoneCountry[] = RAW.map(([iso, name, dial]) => ({
  iso,
  name,
  dial,
  flag: flagOf(iso),
}));

export const DEFAULT_COUNTRY: PhoneCountry = COUNTRIES[0]; // India

export function findCountryByIso(iso: string): PhoneCountry | undefined {
  return COUNTRIES.find((c) => c.iso === iso.toUpperCase());
}
