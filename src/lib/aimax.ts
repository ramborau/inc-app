// AImax helpers: state normalisation, BNI region → state mapping, score colouring.

export const ALL_INDIA_STATES: string[] = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttarakhand",
  "Uttar Pradesh",
  "West Bengal",
  "Jammu and Kashmir",
  "Ladakh",
  "Andaman and Nicobar",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Lakshadweep",
  "Puducherry",
];

export function slugifyState(name: string): string {
  return (name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

// Canonicalise messy state strings from the INC dataset
const STATE_ALIAS: Record<string, string> = {
  tamilnadu: "Tamil Nadu",
  "tamil nadu": "Tamil Nadu",
  kerala: "Kerala",
  karnataka: "Karnataka",
  "andhra pradesh": "Andhra Pradesh",
  "andhrapradesh": "Andhra Pradesh",
  telangana: "Telangana",
  maharashtra: "Maharashtra",
  maharshtra: "Maharashtra",
  gujarat: "Gujarat",
  rajasthan: "Rajasthan",
  delhi: "Delhi",
  "new delhi": "Delhi",
  haryana: "Haryana",
  punjab: "Punjab",
  "uttar pradesh": "Uttar Pradesh",
  "uttarpradesh": "Uttar Pradesh",
  uttarakhand: "Uttarakhand",
  goa: "Goa",
  "west bengal": "West Bengal",
  "westbengal": "West Bengal",
  odisha: "Odisha",
  jharkhand: "Jharkhand",
  bihar: "Bihar",
  chhattisgarh: "Chhattisgarh",
  chattisgarh: "Chhattisgarh",
  "c.g.": "Chhattisgarh",
  cg: "Chhattisgarh",
  "madhya pradesh": "Madhya Pradesh",
  "m.p": "Madhya Pradesh",
  mp: "Madhya Pradesh",
  assam: "Assam",
  manipur: "Manipur",
  meghalaya: "Meghalaya",
  mizoram: "Mizoram",
  nagaland: "Nagaland",
  tripura: "Tripura",
  sikkim: "Sikkim",
  "arunachal pradesh": "Arunachal Pradesh",
  "himachal pradesh": "Himachal Pradesh",
  "jammu and kashmir": "Jammu and Kashmir",
  "jammu & kashmir": "Jammu and Kashmir",
  ladakh: "Ladakh",
  pondicherry: "Puducherry",
  puducherry: "Puducherry",
  chandigarh: "Chandigarh",
  lakshadweep: "Lakshadweep",
  "andaman and nicobar": "Andaman and Nicobar",
  "andaman & nicobar": "Andaman and Nicobar",
};

export function canonState(raw: string): string {
  if (!raw) return "";
  const k = raw.trim().toLowerCase();
  return STATE_ALIAS[k] || (ALL_INDIA_STATES.includes(raw.trim()) ? raw.trim() : "");
}

// City → state lookup, used to derive states for BNI rows that only have city.
const CITY_STATE: Record<string, string> = {
  // Maharashtra
  mumbai: "Maharashtra", pune: "Maharashtra", nagpur: "Maharashtra", nashik: "Maharashtra",
  thane: "Maharashtra", "navi mumbai": "Maharashtra", aurangabad: "Maharashtra",
  kolhapur: "Maharashtra", solapur: "Maharashtra", "vasai-virar": "Maharashtra",
  // Delhi NCR
  delhi: "Delhi", "new delhi": "Delhi", noida: "Uttar Pradesh", ghaziabad: "Uttar Pradesh",
  faridabad: "Haryana", gurgaon: "Haryana", gurugram: "Haryana",
  // Karnataka
  bangalore: "Karnataka", bengaluru: "Karnataka", mysore: "Karnataka", mysuru: "Karnataka",
  mangalore: "Karnataka", mangaluru: "Karnataka", hubli: "Karnataka", belgaum: "Karnataka",
  // Tamil Nadu
  chennai: "Tamil Nadu", coimbatore: "Tamil Nadu", madurai: "Tamil Nadu",
  tiruchirappalli: "Tamil Nadu", trichy: "Tamil Nadu", salem: "Tamil Nadu",
  tirunelveli: "Tamil Nadu", erode: "Tamil Nadu", vellore: "Tamil Nadu",
  // Telangana / AP
  hyderabad: "Telangana", warangal: "Telangana", secunderabad: "Telangana",
  vijayawada: "Andhra Pradesh", visakhapatnam: "Andhra Pradesh", vizag: "Andhra Pradesh",
  guntur: "Andhra Pradesh", tirupati: "Andhra Pradesh",
  // Kerala
  kochi: "Kerala", cochin: "Kerala", thiruvananthapuram: "Kerala", trivandrum: "Kerala",
  calicut: "Kerala", kozhikode: "Kerala", thrissur: "Kerala", kollam: "Kerala",
  // Gujarat
  ahmedabad: "Gujarat", surat: "Gujarat", vadodara: "Gujarat", baroda: "Gujarat",
  rajkot: "Gujarat", gandhinagar: "Gujarat", jamnagar: "Gujarat", bhavnagar: "Gujarat",
  // Rajasthan
  jaipur: "Rajasthan", jodhpur: "Rajasthan", udaipur: "Rajasthan", kota: "Rajasthan",
  ajmer: "Rajasthan", bikaner: "Rajasthan", alwar: "Rajasthan",
  // Punjab
  ludhiana: "Punjab", amritsar: "Punjab", jalandhar: "Punjab", patiala: "Punjab",
  bathinda: "Punjab", mohali: "Punjab",
  // Haryana
  panipat: "Haryana", karnal: "Haryana", hisar: "Haryana", rohtak: "Haryana",
  ambala: "Haryana", panchkula: "Haryana", "yamuna nagar": "Haryana",
  // Himachal / J&K / Uttarakhand
  shimla: "Himachal Pradesh", manali: "Himachal Pradesh", dharamshala: "Himachal Pradesh",
  srinagar: "Jammu and Kashmir", jammu: "Jammu and Kashmir",
  dehradun: "Uttarakhand", haridwar: "Uttarakhand", rishikesh: "Uttarakhand",
  // UP
  lucknow: "Uttar Pradesh", kanpur: "Uttar Pradesh", agra: "Uttar Pradesh",
  varanasi: "Uttar Pradesh", meerut: "Uttar Pradesh", allahabad: "Uttar Pradesh",
  prayagraj: "Uttar Pradesh", bareilly: "Uttar Pradesh", aligarh: "Uttar Pradesh",
  // MP
  indore: "Madhya Pradesh", bhopal: "Madhya Pradesh", jabalpur: "Madhya Pradesh",
  gwalior: "Madhya Pradesh", ujjain: "Madhya Pradesh",
  // West Bengal
  kolkata: "West Bengal", howrah: "West Bengal", siliguri: "West Bengal",
  durgapur: "West Bengal", asansol: "West Bengal",
  // Odisha
  bhubaneswar: "Odisha", cuttack: "Odisha", rourkela: "Odisha",
  // Jharkhand
  ranchi: "Jharkhand", jamshedpur: "Jharkhand", dhanbad: "Jharkhand",
  // Bihar
  patna: "Bihar", gaya: "Bihar", bhagalpur: "Bihar",
  // Chhattisgarh
  raipur: "Chhattisgarh", bilaspur: "Chhattisgarh", durg: "Chhattisgarh",
  // Goa
  panaji: "Goa", margao: "Goa", "north goa": "Goa", "south goa": "Goa",
  // NE
  guwahati: "Assam", dibrugarh: "Assam", silchar: "Assam",
  imphal: "Manipur", shillong: "Meghalaya", aizawl: "Mizoram",
  kohima: "Nagaland", agartala: "Tripura", gangtok: "Sikkim", itanagar: "Arunachal Pradesh",
  // UTs
  chandigarh: "Chandigarh", puducherry: "Puducherry", pondicherry: "Puducherry",
  "port blair": "Andaman and Nicobar", kavaratti: "Lakshadweep",
};

export function cityToState(city: string): string {
  const k = (city || "").trim().toLowerCase();
  return CITY_STATE[k] || "";
}

// Compute a green saturation from a count vs the max count.
export function greenForCount(count: number, max: number): string {
  if (!count || !max) return "#eef2ee";
  const ratio = Math.max(0.04, Math.min(1, count / max));
  // Lerp from a very-pale green at 0.04 to brand primary at 1.
  // brand-primary = #00c307 → rgb(0,195,7)
  // base          = #eef2ee → rgb(238,242,238)
  const r = Math.round(238 + (0 - 238) * ratio);
  const g = Math.round(242 + (195 - 242) * ratio);
  const b = Math.round(238 + (7 - 238) * ratio);
  return `rgb(${r}, ${g}, ${b})`;
}

// North-belt definition for the lead-gen bot
export const NORTH_BELT_STATES = ["Rajasthan", "Delhi", "Punjab", "Gujarat", "Haryana", "Uttar Pradesh"];
export const NORTH_BELT_CITIES_LOWER = new Set([
  "jaipur", "jodhpur", "udaipur", "kota", "ajmer", "bikaner", "alwar",
  "delhi", "new delhi", "noida", "ghaziabad", "faridabad", "gurgaon", "gurugram",
  "ludhiana", "amritsar", "jalandhar", "patiala", "bathinda", "mohali", "chandigarh",
  "ahmedabad", "surat", "vadodara", "baroda", "rajkot", "gandhinagar", "jamnagar", "bhavnagar",
  "panipat", "karnal", "hisar", "rohtak", "ambala", "panchkula",
  "lucknow", "kanpur", "agra", "varanasi", "meerut", "allahabad", "prayagraj",
]);

export function inNorthBelt(city: string, region: string): boolean {
  const c = (city || "").trim().toLowerCase();
  if (NORTH_BELT_CITIES_LOWER.has(c)) return true;
  const r = (region || "").trim().toLowerCase();
  // Many BNI regions are city-based ("Mumbai West"); use region first word
  const first = r.split(/\s+/)[0];
  if (first && NORTH_BELT_CITIES_LOWER.has(first)) return true;
  return false;
}

export function priorityRank(city: string, region: string): number {
  const c = (city || "").trim().toLowerCase();
  if (c === "jaipur") return 0;
  const state = cityToState(c);
  if (state === "Rajasthan") return 1;
  if (state === "Delhi") return 2;
  if (state === "Punjab") return 3;
  if (state === "Gujarat") return 4;
  if (state === "Haryana") return 5;
  if (state === "Uttar Pradesh") return 6;
  if (inNorthBelt(c, region)) return 7;
  return 99;
}
