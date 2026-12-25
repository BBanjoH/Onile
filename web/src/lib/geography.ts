/**
 * Where a property is, nationally.
 *
 * Two decisions shape this file.
 *
 * First, **area is free text with suggestions, not a fixed list.** Nigeria has
 * 774 local government areas and far more named neighbourhoods, and rental
 * markets are priced at neighbourhood level in the big cities but at town
 * level elsewhere. Shipping a closed list would mean either inventing place
 * names — the fastest way to lose the trust of someone who lives there — or
 * forcing a tenant in a town we failed to list to pick "Other", which
 * destroys the comparability the whole benchmark depends on. So the lists
 * below are a starting point for the type-ahead, denser where the property
 * market is denser, and anything may be typed.
 *
 * They are not authoritative and are expected to be corrected by people who
 * live in these places. Nothing breaks when one is wrong: the suggestion is
 * simply not picked.
 *
 * Second, **everything is keyed on the normalized area name within a state.**
 * Free text means "Lekki Phase 1", "lekki phase1" and "Lekki  Phase 1" all
 * arrive, and they are the same market.
 */

export const NIGERIAN_STATES = [
  "Abia",
  "Adamawa",
  "Akwa Ibom",
  "Anambra",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Cross River",
  "Delta",
  "Ebonyi",
  "Edo",
  "Ekiti",
  "Enugu",
  "FCT (Abuja)",
  "Gombe",
  "Imo",
  "Jigawa",
  "Kaduna",
  "Kano",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Lagos",
  "Nasarawa",
  "Niger",
  "Ogun",
  "Ondo",
  "Osun",
  "Oyo",
  "Plateau",
  "Rivers",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
] as const;

export type NigerianState = (typeof NIGERIAN_STATES)[number];

export const DEFAULT_STATE: NigerianState = "Lagos";

/**
 * Suggested areas per state, offered as type-ahead options. Denser for the
 * larger property markets. Free text is always accepted, so an omission
 * costs a user one extra moment of typing, not the ability to use the tool.
 */
export const AREA_SUGGESTIONS: Record<string, string[]> = {
  Lagos: [
    "Lekki Phase 1", "Ajah", "Victoria Island", "Ikoyi", "Yaba", "Surulere",
    "Ikeja GRA", "Ikeja", "Magodo", "Gbagada", "Ogba", "Ojodu", "Maryland",
    "Festac Town", "Ipaja", "Egbeda", "Alimosho", "Isolo", "Apapa", "Ogudu",
    "Ojota", "Ikorodu", "Badagry", "Epe", "Ketu", "Mushin", "Oshodi",
    "Agege", "Ilupeju", "Anthony", "Sangotedo", "Chevron", "Ikate",
  ],
  "FCT (Abuja)": [
    "Maitama", "Asokoro", "Wuse 2", "Wuse", "Garki", "Gwarinpa", "Jabi",
    "Utako", "Life Camp", "Katampe", "Lokogoma", "Lugbe", "Kubwa", "Karu",
    "Nyanya", "Durumi", "Apo", "Guzape", "Kado", "Mabushi", "Jahi",
    "Dawaki", "Galadimawa", "Gudu", "Wuye", "Gwagwalada", "Kuje",
  ],
  Rivers: [
    "GRA Phase 1", "GRA Phase 2", "GRA Phase 3", "Old GRA", "Trans-Amadi",
    "D-Line", "Rumuokoro", "Rumuola", "Rumuigbo", "Woji", "Elelenwo",
    "Eliozu", "Ada George", "Peter Odili Road", "Mile 1", "Mile 3",
    "Diobu", "Choba", "Eneka", "Igwuruta", "Oyigbo",
  ],
  Oyo: [
    "Bodija", "New Bodija", "Jericho", "Iyaganku", "Agodi GRA",
    "Oluyole Estate", "Akobo", "Ring Road", "Challenge", "Mokola", "Dugbe",
    "Apata", "Eleyele", "Samonda", "Sango", "Ojoo", "Moniya", "Alakia",
  ],
  Kano: [
    "Nassarawa GRA", "Bompai", "Sabon Gari", "Fagge", "Tarauni", "Gwale",
    "Dala", "Hotoro", "Zoo Road", "Farm Centre", "Kabuga", "Sharada",
  ],
  Kaduna: [
    "Barnawa", "Malali", "Ungwan Rimi", "Kawo", "Narayi", "Sabon Tasha",
    "Tudun Wada", "Kaduna GRA", "Kakuri", "Gonin Gora", "Mando", "Zaria",
  ],
  Enugu: [
    "Independence Layout", "GRA", "New Haven", "Trans-Ekulu", "Achara Layout",
    "Abakpa Nike", "Emene", "Uwani", "Ogui", "Thinkers Corner", "Coal Camp",
  ],
  Delta: [
    "Asaba GRA", "Okpanam Road", "Cable Point", "Warri GRA", "Effurun",
    "Ekpan", "Udu", "Jakpa Road", "Airport Road", "Agbor",
  ],
  Edo: [
    "GRA Benin", "Ugbowo", "Ekenwan", "Sapele Road", "Airport Road",
    "Ikpoba Hill", "Ugbor", "Etete", "Oluku", "Egor", "Auchi",
  ],
  Anambra: [
    "Awka GRA", "Amawbia", "Okpuno", "Ifite", "Onitsha GRA", "Fegge",
    "Woliwo", "Nkpor", "Obosi", "Nnewi",
  ],
  Ogun: [
    "Abeokuta GRA", "Oke-Ilewo", "Ibara", "Kuto", "Ota", "Sango Ota",
    "Mowe", "Ibafo", "Magboro", "Akute", "Ijebu Ode", "Sagamu",
  ],
  "Akwa Ibom": [
    "Uyo GRA", "Ewet Housing", "Shelter Afrique", "Osongama", "Nwaniba Road",
    "Oron Road", "Ikot Ekpene Road", "Eket",
  ],
  "Cross River": [
    "Calabar GRA", "State Housing", "Satellite Town", "Marian", "Ekorinim",
    "Diamond Hill", "Big Qua", "Ikom",
  ],
  Imo: [
    "Owerri GRA", "New Owerri", "Ikenegbu", "Aladinma", "World Bank Housing",
    "Egbu", "Orji", "Okigwe",
  ],
  Abia: ["Aba GRA", "Ogbor Hill", "Umuahia GRA", "World Bank Housing", "Ariaria", "Ohafia"],
  Plateau: ["Jos GRA", "Rayfield", "Bukuru", "Angwan Rukuba", "Zaria Road", "Laranto"],
  Kwara: ["GRA Ilorin", "Tanke", "Fate Road", "Basin", "Sango", "Adewole", "Oke-Odo"],
  Osun: ["Osogbo GRA", "Oke-Fia", "Ilesa", "Ile-Ife", "Mokuro", "Ede"],
  Ondo: ["Akure GRA", "Alagbaka", "Oba-Ile", "Ijapo", "Oke-Aro", "Ondo Town", "Owo"],
  Ekiti: ["Ado-Ekiti GRA", "Adebayo", "Basiri", "Fajuyi", "Ikere-Ekiti"],
  Benue: ["Makurdi GRA", "High Level", "Wurukum", "North Bank", "Otukpo", "Gboko"],
  Nasarawa: ["Lafia GRA", "Mararaba", "Masaka", "New Nyanya", "Ado", "Keffi"],
  Niger: ["Minna GRA", "Tunga", "Chanchaga", "Bosso", "Maikunkele", "Suleja"],
  Bayelsa: ["Yenagoa GRA", "Ekeki", "Amarata", "Kpansia", "Okaka", "Swali"],
  Borno: ["Maiduguri GRA", "Bulumkutu", "Gwange", "Old GRA"],
  Bauchi: ["Bauchi GRA", "Yelwa", "Dass Road", "Gwallameji", "Azare"],
  Gombe: ["Gombe GRA", "Federal Lowcost", "Tumfure", "Pantami"],
  Adamawa: ["Yola GRA", "Jimeta", "Karewa", "Doubeli", "Mubi"],
  Taraba: ["Jalingo GRA", "Magami", "Sabon Gari", "Wukari"],
  Yobe: ["Damaturu GRA", "Gujba Road", "Bindigari", "Potiskum"],
  Sokoto: ["Sokoto GRA", "Runjin Sambo", "Gawon Nama", "Mabera"],
  Katsina: ["Katsina GRA", "Kofar Kaura", "Kofar Durbi", "Funtua"],
  Kebbi: ["Birnin Kebbi GRA", "Nassarawa", "Gesse", "Argungu"],
  Jigawa: ["Dutse GRA", "Limawa", "Hadejia", "Gumel"],
  Kogi: ["Lokoja GRA", "Adankolo", "Felele", "Ganaja", "Okene"],
  Zamfara: ["Gusau GRA", "Sabon Gari", "Tudun Wada"],
  Ebonyi: ["Abakaliki GRA", "Presco", "Kpirikpiri", "Azugwu"],
};

export function areaSuggestionsFor(state: string): string[] {
  return AREA_SUGGESTIONS[state] ?? [];
}

export function isNigerianState(value: string): value is NigerianState {
  return (NIGERIAN_STATES as readonly string[]).includes(value);
}

/**
 * The canonical form of an area name, used for every comparison.
 *
 * Strips case, spacing and punctuation entirely, so "Ikeja G.R.A.",
 * "Ikeja GRA" and "ikeja gra" are one market while "Ikeja" stays separate
 * from "Ikeja GRA" — which matters, because they are different markets.
 *
 * Known limitation: word order is not normalized, so "Phase 1 Lekki" will not
 * match "Lekki Phase 1". The type-ahead suggestions exist mostly to keep
 * people on one spelling; a synonym table is the next step once real entries
 * show which variants people actually type.
 */
export function normalizeAreaKey(area: string): string {
  return area.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * The same market, written two ways? Area names only ever mean the same place
 * within one state: there is a Sabon Gari in Kano, Zamfara and Taraba, a GRA
 * in nearly every state capital, and a Tudun Wada in several. Comparing
 * across states on area name alone would quietly price a Kano flat off Lagos
 * evidence, so state equality is always required.
 */
export function sameMarket(
  a: { state: string; area: string },
  b: { state: string; area: string },
): boolean {
  return a.state === b.state && normalizeAreaKey(a.area) === normalizeAreaKey(b.area);
}
