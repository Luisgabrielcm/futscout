import type { Prisma } from "../app/generated/prisma/client"
import type { PlayerSort } from "./playerCatalogParams"

function getOrderBy(
  sort: PlayerSort = "overall-desc"
): Prisma.PlayerOrderByWithRelationInput[] {
  switch (sort) {
    case 'wage-asc': case 'wage-desc': case 'contract-asc': case 'contract-desc': case 'clause-asc': case 'clause-desc':
      throw Error('FC27_ECONOMIC_REQUIRES_CONTEXT_PROJECTION')
    case "position-asc":
      return [{ position: "asc" }, { officialOverall: "desc" }, { name: "asc" }]
    case "position-desc":
      return [{ position: "desc" }, { officialOverall: "desc" }, { name: "asc" }]
    case "nationality-asc": case "nationality-desc":
      return [{ nationality: sort.endsWith("-asc") ? "asc" : "desc" }, { officialOverall: "desc" }, { name: "asc" }]
    case "club-asc": case "club-desc":
      return [{ club: { name: sort.endsWith("-asc") ? "asc" : "desc" } }, { officialOverall: "desc" }, { name: "asc" }]
    case "league-asc": case "league-desc":
      return [{ club: { league: { name: sort.endsWith("-asc") ? "asc" : "desc" } } }, { officialOverall: "desc" }, { name: "asc" }]
    /* ======================================
       OVERALL MENOR → MAIOR
    ====================================== */

    case "overall-asc":
      return [
        {
          officialOverall:
            "asc",
        },

        {
          name:
            "asc",
        },
      ]

    /* ======================================
       POTENCIAL
    ====================================== */

    case "potential-desc":
    case "potential-asc":
      throw new Error("FUTSCOUT_POTENTIAL_REQUIRES_DERIVED_SQL_ORDER")

    /* ======================================
       MAIS JOVEM

       Data de nascimento mais recente
       significa jogador mais jovem.
    ====================================== */

    case "age-asc":
    case "age-desc":
      return [
        {
          dateOfBirth:
            { sort: sort === "age-asc" ? "desc" : "asc", nulls: "last" },
        },

        {
          officialOverall:
            "desc",
        },

        {
          name:
            "asc",
        },
      ]

    /* ======================================
       MAIS BARATO
    ====================================== */

    case "value-asc":

    /* ======================================
       MAIS CARO
    ====================================== */

    case "value-desc":
      throw new Error("ECONOMIC_MARKET_VALUE_REQUIRES_CURRENT_SQL_ORDER")

    /* ======================================
       MAIOR RITMO
    ====================================== */

    case "pace-desc":
      return [
        {
          attributes: {
            pace:
              "desc",
          },
        },

        {
          officialOverall:
            "desc",
        },

        {
          name:
            "asc",
        },
      ]

    /* ======================================
       MAIOR PASSE
    ====================================== */

    case "passing-desc":
      return [
        {
          attributes: {
            passing:
              "desc",
          },
        },

        {
          officialOverall:
            "desc",
        },

        {
          name:
            "asc",
        },
      ]

    /* ======================================
       MAIOR DRIBLE
    ====================================== */

    case "dribbling-desc":
      return [
        {
          attributes: {
            dribbling:
              "desc",
          },
        },

        {
          officialOverall:
            "desc",
        },

        {
          name:
            "asc",
        },
      ]

    /* ======================================
       NOME A → Z
    ====================================== */

    case "name-asc":
      return [
        {
          name:
            "asc",
        },
      ]

    /* ======================================
       NOME Z → A
    ====================================== */

    case "name-desc":
      return [
        {
          name:
            "desc",
        },
      ]

    /* ======================================
       OVERALL MAIOR → MENOR
    ====================================== */

    case "overall-desc":
    default:
      return [
        {
          officialOverall:
            "desc",
        },

        {
          name:
            "asc",
        },
      ]
  }
}

export function getPlayerOrderBy(sort: PlayerSort = "overall-desc"): Prisma.PlayerOrderByWithRelationInput[] {
  return [...getOrderBy(sort), { id: "asc" }]
}
