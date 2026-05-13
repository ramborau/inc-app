// Map E.164 number to flag URL + country name. Lightweight subset focused on India and common variants.
// Flags via flagcdn.com (SVG).

const PREFIXES: { code: string; cc: string; name: string }[] = [
  { code: "+91", cc: "in", name: "India" },
  { code: "+1", cc: "us", name: "USA/Canada" },
  { code: "+44", cc: "gb", name: "United Kingdom" },
  { code: "+971", cc: "ae", name: "UAE" },
  { code: "+65", cc: "sg", name: "Singapore" },
  { code: "+61", cc: "au", name: "Australia" },
  { code: "+27", cc: "za", name: "South Africa" },
  { code: "+49", cc: "de", name: "Germany" },
  { code: "+33", cc: "fr", name: "France" },
  { code: "+81", cc: "jp", name: "Japan" },
  { code: "+86", cc: "cn", name: "China" },
  { code: "+7", cc: "ru", name: "Russia" },
  { code: "+34", cc: "es", name: "Spain" },
  { code: "+39", cc: "it", name: "Italy" },
  { code: "+55", cc: "br", name: "Brazil" },
  { code: "+52", cc: "mx", name: "Mexico" },
  { code: "+60", cc: "my", name: "Malaysia" },
  { code: "+62", cc: "id", name: "Indonesia" },
  { code: "+66", cc: "th", name: "Thailand" },
  { code: "+82", cc: "kr", name: "South Korea" },
  { code: "+92", cc: "pk", name: "Pakistan" },
  { code: "+880", cc: "bd", name: "Bangladesh" },
  { code: "+94", cc: "lk", name: "Sri Lanka" },
  { code: "+977", cc: "np", name: "Nepal" },
];

export function lookupCountry(e164: string | undefined | null) {
  if (!e164) return { cc: "in", name: "India", flag: "https://flagcdn.com/in.svg" };
  // Try longest prefix
  const sorted = [...PREFIXES].sort((a, b) => b.code.length - a.code.length);
  for (const p of sorted) {
    if (e164.startsWith(p.code)) return { cc: p.cc, name: p.name, flag: `https://flagcdn.com/${p.cc}.svg` };
  }
  return { cc: "in", name: "India", flag: "https://flagcdn.com/in.svg" };
}
