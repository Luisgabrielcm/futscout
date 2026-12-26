import * as React from "react"
import * as assets from "../../lib/visualAssets"
import * as flags from "../../lib/countryFlags"
import * as officialText from "../../lib/i18n/officialLineup"
import * as currency from "../../utils/formatCurrency"
import * as gameClubData from "../../lib/fc27ClubGameData"
const { formatCurrency } = currency
import { loadCatalogModule } from "./loadCatalogModule"

export const { default: Image } = loadCatalogModule<typeof import("../../app/components/PlayerImage")>("app/components/PlayerImage.tsx", { react: React, "../../lib/visualAssets": assets })
export const { default: Flag } = loadCatalogModule<typeof import("../../app/components/CountryFlag")>("app/components/CountryFlag.tsx", { "../../lib/countryFlags": flags, "./PlayerImage": Image })
export const officialComponents = loadCatalogModule<typeof import("../../app/components/OfficialLineupPanel")>("app/components/OfficialLineupPanel.tsx", {
  "./PlayerImage": Image, "../../utils/formatCurrency": { formatCurrency }, "../../lib/i18n/officialLineup": officialText,
})
export const { default: Card } = loadCatalogModule<typeof import("../../app/components/PlayerCard")>("app/components/PlayerCard.tsx", {
  "./PlayerImage": Image, "./CountryFlag": Flag, "./PlayerActions": () => null,
  "./ClubBadge": ({ name }: { name: string }) => React.createElement("span", null, name),
  "./LeagueLogo": () => null, "./EaAvailability": () => null,
  "../../utils/formatCurrency": currency,
})
export const clubComponents = loadCatalogModule<typeof import("../../app/components/ClubExperience")>("app/components/ClubExperience.tsx", {
  "./PlayerImage": Image, "./PlayerCard": Card, "./CountryFlag": Flag, "../../utils/formatCurrency": currency,
  "../../lib/fc27ClubGameData": gameClubData,
  "./OfficialLineupPanel": officialComponents,
})
