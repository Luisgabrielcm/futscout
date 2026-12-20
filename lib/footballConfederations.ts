import { getCountryFlag } from "./countryFlags"

// FIFA association affiliation. A nationality alone never establishes a call-up.
// https://inside.fifa.com/associations
const members = {
  AFC: "AF AU BH BD BT BN KH CN TW GU HK IN ID IR IQ JP JO KP KR KW KG LA LB MO MY MV MN MM NP OM PK PS PH QA SA SG LK SY TJ TH TL TM AE UZ VN YE",
  CAF: "DZ AO BJ BW BF BI CM CV CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW",
  Concacaf: "AI AG AW BS BB BZ BM VG CA KY CR CU CW DM DO SV GD GT GY HT HN JM MX MS NI PA PR KN LC VC SR TT TC US VI",
  CONMEBOL: "AR BO BR CL CO EC PY PE UY VE",
  OFC: "AS CK FJ NC NZ PG WS SB PF TO VU",
  UEFA: "AL AD AM AT AZ BY BE BA BG HR CY CZ DK GB-ENG EE FO FI FR GE DE GI GR HU IS IL IT KZ XK LV LI LT LU MT MD ME NL GB-NIR MK NO PL PT IE RO RU SM GB-SCT RS SK SI ES SE CH TR UA GB-WLS",
} as const
const byCode = new Map(Object.entries(members).flatMap(([name, codes]) => codes.split(" ").map(code => [code, name] as const)))
export function footballConfederation(country: string | null | undefined) {
  const code = getCountryFlag(country)?.code
  if (country?.trim().toLowerCase() === "chinese taipei") return "AFC"
  return code ? byCode.get(code) : undefined
}
