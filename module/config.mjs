// module/config.mjs

export const CRP = {};

CRP.attributes = Object.freeze({
  strength: "Siła",
  agility: "Zręczność",
  perception: "Percepcja",
  character: "Charakter",
  reason: "Rozum",
});

CRP.skills = Object.freeze({
  athletics: "Atletyka",
  twoHanded: "Broń dwuręczna",
  endurance: "Tężyzna",
  brawl: "Walka bez broni",
  intimidate: "Zastraszanie",

  oneHanded: "Broń jednoręczna",
  lightWeapons: "Broń lekka",
  craft: "Rzemiosło",
  shield: "Użycie tarczy",
  stealth: "Występek",

  empathy: "Empatia",
  disguise: "Konspiracja",
  survival: "Przetrwanie",
  awareness: "Spostrzegawczość",
  ranged: "Strzelectwo",

  charisma: "Charyzma",
  animals: "Doglądanie zwierząt",
  carousing: "Hulanka",
  gossip: "Plotkowanie",
  willpower: "Siła woli",

  literacy: "Czytanie i pisanie",
  languages: "Języki obce",
  medicine: "Leczenie",
  politics: "Polityka",
  knowledge: "Wiedza",
});

CRP.combatSkills = ["oneHanded", "twoHanded", "lightWeapons", "ranged"];

CRP.itemWeights = Object.freeze({
  M: "M",
  Ś: "Ś",
  D: "D",
  W: "W",
});

CRP.maneuvers = Object.freeze({
  none: {
    name: "CRP.Maneuvers.none.name",
    cost: 0,
    offenceModifier: 0,
    defenseModifier: 0,
    oponentTest: [{ skill: "none", label: "" }],
    oponentModifier: 0,
    ownTest: "none",
    description: "CRP.Maneuvers.none.description",
    additionaTestAfterHit: [],
  },
  assault: {
    name: "CRP.Maneuvers.assault.name",
    cost: 0,
    offenceModifier: 1,
    defenseModifier: -1,
    oponentTest: [{ skill: "none", label: "" }],
    oponentModifier: 0,
    ownTest: "none",
    description: "CRP.Maneuvers.assault.description",
    additionaTestAfterHit: [],
  },
  holdBack: {
    name: "CRP.Maneuvers.holdBack.name",
    cost: 0,
    offenceModifier: -1,
    defenseModifier: 1,
    oponentTest: [{ skill: "none", label: "" }],
    oponentModifier: 0,
    ownTest: "none",
    description: "CRP.Maneuvers.holdBack.description",
    additionaTestAfterHit: [],
  },
  charge: {
    name: "CRP.Maneuvers.charge.name",
    cost: 0,
    offenceModifier: 2,
    defenseModifier: 0,
    oponentTest: [{ skill: "none", label: "" }],
    oponentModifier: 0,
    ownTest: "none",
    description: "CRP.Maneuvers.charge.description",
    additionaTestAfterHit: [],
  },
  shieldGuard: {
    name: "CRP.Maneuvers.shieldGuard.name",
    cost: 0,
    offenceModifier: 0,
    defenseModifier: 2,
    oponentTest: [{ skill: "none", label: "" }],
    oponentModifier: 0,
    ownTest: "none",
    description: "CRP.Maneuvers.shieldGuard.description",
    additionaTestAfterHit: [],
  },
  harry: {
    name: "CRP.Maneuvers.harry.name",
    cost: 1,
    offenceModifier: 0,
    defenseModifier: 0,
    oponentTest: [{ skill: "willpower", label: "CRP.skills.willpower" }],
    oponentModifier: -2,
    ownTest: "none",
    description: "CRP.Maneuvers.harry.description",
    additionaTestAfterHit: [],
  },
  withdraw: {
    name: "CRP.Maneuvers.withdraw.name",
    cost: 1,
    offenceModifier: 0,
    defenseModifier: 0,
    oponentTest: [{ skill: "none", label: "" }],
    oponentModifier: 0,
    ownTest: "none",
    description: "CRP.Maneuvers.withdraw.description",
    additionaTestAfterHit: [],
  },
  knockdown: {
    name: "CRP.Maneuvers.knockdown.name",
    cost: 1,
    offenceModifier: 0,
    defenseModifier: 0,
    oponentTest: [{ skill: "athletics", label: "CRP.skills.athletics" }],
    oponentModifier: 0,
    ownTest: "endurance",
    description: "CRP.Maneuvers.knockdown.description",
    additionaTestAfterHit: [],
  },
  standUp: {
    name: "CRP.Maneuvers.standUp.name",
    cost: 1,
    offenceModifier: 0,
    defenseModifier: 0,
    oponentTest: [{ skill: "none", label: "" }],
    oponentModifier: 0,
    ownTest: "athletics",
    description: "CRP.Maneuvers.standUp.description",
    additionaTestAfterHit: [],
  },
  defensiveAttack: {
    name: "CRP.Maneuvers.defensiveAttack.name",
    cost: 2,
    offenceModifier: 0,
    defenseModifier: 3,
    oponentTest: [{ skill: "none", label: "" }],
    oponentModifier: 0,
    ownTest: "none",
    description: "CRP.Maneuvers.defensiveAttack.description",
    additionaTestAfterHit: [],
  },
  aimedAttack: {
    name: "CRP.Maneuvers.aimedAttack.name",
    cost: 2,
    offenceModifier: 3,
    defenseModifier: 0,
    oponentTest: [{ skill: "none", label: "" }],
    oponentModifier: 0,
    ownTest: "none",
    description: "CRP.Maneuvers.aimedAttack.description",
    additionaTestAfterHit: [],
  },
  lightningAttack: {
    name: "CRP.Maneuvers.lightningAttack.name",
    cost: 2,
    offenceModifier: 0,
    defenseModifier: 0,
    oponentTest: [{ skill: "none", label: "" }],
    oponentModifier: 0,
    ownTest: "none",
    description: "CRP.Maneuvers.lightningAttack.description",
    additionaTestAfterHit: [],
  },
  shieldBash: {
    name: "CRP.Maneuvers.shieldBash.name",
    cost: 2,
    offenceModifier: 0,
    defenseModifier: 0,
    oponentTest: [{ skill: "none", label: "" }],
    oponentModifier: 0,
    ownTest: "none",
    description: "CRP.Maneuvers.shieldBash.description",
    additionaTestAfterHit: [
      { skill: "athletics", label: "CRP.skills.athletics" },
    ],
  },
  extraDodge: {
    name: "CRP.Maneuvers.extraDodge.name",
    cost: 4,
    offenceModifier: 0,
    defenseModifier: 0,
    oponentTest: [{ skill: "none", label: "" }],
    oponentModifier: 0,
    ownTest: "none",
    description: "CRP.Maneuvers.extraDodge.description",
    additionaTestAfterHit: [],
  },
  disarm: {
    name: "CRP.Maneuvers.disarm.name",
    cost: 4,
    offenceModifier: 0,
    defenseModifier: 0,
    oponentTest: [{ skill: "none", label: "" }],
    oponentModifier: 0,
    ownTest: "none",
    description: "CRP.Maneuvers.disarm.description",
    additionaTestAfterHit: [],
  },
});

CRP.clockTypes = Object.freeze({
  race: "Wyścig z czasem",
  threat: "Zagrożenie / Śledzenie",
  chase: "Pościg",
});
CRP.quartsTypeLabels = Object.freeze({
  royal: "Królewski",
  hostile: "Wrogi",
  tailing: "Śledzenie",
});

// Które typy kwart są dozwolone dla danego typu zegara
CRP.clockQuartsTypes = Object.freeze({
  race: [],
  threat: ["royal", "hostile", "tailing"],
  chase: ["chase"],
});
CRP.quartsTypes = Object.freeze({
  royal: [
    { title: "Faza Cienia", modifier: 0 },
    { title: "Faza Czujności", modifier: -1 },
    { title: "Kontratak Informacyjny", modifier: -2 },
    { title: "Spalona Ziemia", modifier: -3 },
  ],
  hostile: [
    { title: "Faza Cienia", modifier: -1 },
    { title: "Aktywna Obława", modifier: -2 },
    { title: "Blokada", modifier: -3 },
    { title: "Loch i Topór", modifier: 0 }, // brak modyfikatora w zasadach
  ],
  tailing: [
    { title: "Rutyna", modifier: 0 },
    { title: "Niepokój", modifier: 0 },
    { title: "Kontrinwigilacja", modifier: 0 },
    { title: "Zerwanie kontaktu", modifier: 0 },
  ],
  chase: [
    { title: "Granica kontaktu", modifier: 0 },
    { title: "Rosnący dystans", modifier: 0 },
    { title: "Równe tempo", modifier: 0 },
    { title: "Deptanie po piętach", modifier: 0 },
  ],
});
