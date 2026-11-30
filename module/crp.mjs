// module/crp.mjs

import { CRPActor } from "./actor/actor.mjs";
import {
  CRPActorData,
  CRPNPCKnechtData,
  CRPNPCRycerzData,
} from "./actor/actor-data.mjs";
import { CRP } from "./config.mjs";
import { CRPActorSheet } from "./actor/actor-sheet.mjs";
import { CRPNPCKnechtSheet } from "./actor/npc-knecht-sheet.mjs";
import { CRPNPCRycerzSheet } from "./actor/npc-rycerz-sheet.mjs";
import { CRPGMPanel } from "./gm-panel.mjs";
import { CRPItem } from "./item/item.mjs";
import {
  CRPWeaponData,
  CRPArmorData,
  CRPShieldData,
  CRPStuffData,
  CRPLanguageData,
  CRPOriginData,
  CRPTraitData,
} from "./item/item-data.mjs";
import {
  CRPWeaponSheet,
  CRPArmorSheet,
  CRPShieldSheet,
  CRPStuffSheet,
  CRPLanguageSheet,
  CRPOriginSheet,
  CRPTraitSheet,
} from "./item/item-sheet.mjs";
import { CRPCombat } from "./combat.mjs";
import { registerHandlebarsHelpers } from "./handlebars.mjs";
import { CRPToken } from "./tokens.mjs";
import { CRPChatMessage } from "./chat/chatMessage.mjs";
import { CRPChatLog } from "./chat/chatLog.mjs";
import { CRPSocketHandler } from "./socket-handler.mjs";
import { CRPClockItem, CRPClockModel, CRPClockApp } from "./app/clock.mjs";

Hooks.once("init", () => {
  game.settings.register("crp", "characterSheetsLocked", {
    scope: "world",
    config: false,
    type: Boolean,
    default: false,
    onChange: refreshCharacterSheetLocks,
  });
  game.settings.register("crp", "clockThemes", {
    scope: "client", // osobno dla każdego gracza, zapis w przeglądarce
    config: false, // bez wpisu w menu ustawień
    type: Object,
    default: {}, // { [uuid itemu]: "klucz_motywu" }
  });

  // NAJPIERW MODELE ITEMÓW (PRZED WSZYSTKIM)
  CONFIG.Item = CONFIG.Item || {};
  CONFIG.Item.documentClass = CRPItem;

  CONFIG.Item.dataModels = {
    weapon: CRPWeaponData,
    armor: CRPArmorData,
    shield: CRPShieldData,
    stuff: CRPStuffData,
    language: CRPLanguageData,
    origin: CRPOriginData,
    trait: CRPTraitData,
    flaw: CRPTraitData,
    clock: CRPClockModel,
  };

  CONFIG.Actor.documentClass = CRPActor;

  CONFIG.Actor.dataModels = {
    character: CRPActorData,
    npc: CRPNPCKnechtData,
    "npc-knecht": CRPNPCKnechtData,
    "npc-rycerz": CRPNPCRycerzData,
    creature: CRPActorData,
  };

  CONFIG.CRP = CRP;
  CONFIG.Combat.documentClass = CRPCombat;
  foundry.documents.collections.Actors.registerSheet("crp", CRPActorSheet, {
    types: ["character"],
    makeDefault: true,
  });

  foundry.documents.collections.Actors.registerSheet("crp", CRPNPCKnechtSheet, {
    types: ["npc"],
    makeDefault: true,
  });

  foundry.documents.collections.Actors.registerSheet("crp", CRPNPCKnechtSheet, {
    types: ["npc-knecht"],
    makeDefault: true,
  });

  foundry.documents.collections.Actors.registerSheet("crp", CRPNPCRycerzSheet, {
    types: ["npc-rycerz"],
    makeDefault: true,
  });

  foundry.documents.collections.Items.registerSheet("crp", CRPWeaponSheet, {
    types: ["weapon"],
    makeDefault: true,
  });

  foundry.documents.collections.Items.registerSheet("crp", CRPArmorSheet, {
    types: ["armor"],
    makeDefault: true,
  });

  foundry.documents.collections.Items.registerSheet("crp", CRPShieldSheet, {
    types: ["shield"],
    makeDefault: true,
  });

  foundry.documents.collections.Items.registerSheet("crp", CRPStuffSheet, {
    types: ["stuff"],
    makeDefault: true,
  });

  foundry.documents.collections.Items.registerSheet("crp", CRPLanguageSheet, {
    types: ["language"],
    makeDefault: true,
  });

  foundry.documents.collections.Items.registerSheet("crp", CRPOriginSheet, {
    types: ["origin"],
    makeDefault: true,
  });

  foundry.documents.collections.Items.registerSheet("crp", CRPTraitSheet, {
    types: ["trait", "flaw"],
    makeDefault: true,
  });
  foundry.documents.collections.Items.registerSheet("crp", CRPClockItem, {
    types: ["clock"],
    makeDefault: true,
  });
  CONFIG.Combat = CONFIG.Combat || {};
  CONFIG.Token.objectClass = CRPToken;

  CRPToken.initializeHooks();
  // ======================
  // OVERRIDE INITIATIVE ROLL
  // ======================
  game.socket;
  CONFIG.ChatMessage.documentClass = CRPChatMessage;
  CONFIG.ui.chat = CRPChatLog;
  CONFIG.statusEffects["agonia"] = {
    id: "agonia",
    name: "CRP.Status.Agonia",
    img: "systems/crp/assets/agonia.png",
    hud: true,
  };
  game.system.socketHandler = new CRPSocketHandler();
  registerHandlebarsHelpers();
  const templates = [
    "systems/crp/templates/chat/skill-roll.hbs",
    "systems/crp/templates/chat/damage.hbs",
  ];

  foundry.applications.handlebars.loadTemplates(templates);
});
Hooks.once("ready", async () => {
  const currentLang = game.settings.get("core", "language");

  if (currentLang !== "pl") {
    console.log(`Language is ${currentLang}, switching to Polish...`);

    await game.settings.set("core", "language", "pl");

    // reload to apply changes
    window.location.reload();
  }
  const allClock = game.items.filter((i) => i.type === "clock");
  allClock.forEach(async (clock) => {
    if (clock.system.avtiveClock) {
      if (game.user.isGM) {
        clock.sheet.render({ force: true });
      } else {
        CRPClockApp.show(clock);
      }
    }
  });
});
Hooks.on("getSceneControlButtons", (controls) => {
  if (game.user.isGM) {
    controls.tokens.tools.crpTools = {
      name: "crpTools",
      title: "CRP GM Panel",
      icon: "",
      button: true,
      onChange: () => new CRPGMPanel().render(true),
    };
    controls.tokens.tools.crpClock = {
      name: "crpClock",
      title: "Zegar Postępu",
      icon: "",
      button: true,
      onChange: async () => {
        const allClock = game.items.filter((i) => i.type === "clock");
        let activeClock = false;
        allClock.forEach(async (clock) => {
          if (clock.system.avtiveClock) {
            if (game.user.isGM) {
              clock.sheet.render({ force: true });
              activeClock = true;
            }
          }
        });
        if (!activeClock) {
          const content = await foundry.applications.handlebars.renderTemplate(
            "systems/crp/templates/dialogs/wybor-zegara.hbs",
            {
              allClock: allClock,
            },
          );
          await new foundry.applications.api.DialogV2({
            window: {
              title: "Wybór Zegaru",
            },
            content: content,
            buttons: [
              {
                action: "create",
                label: "Stwórz Nowy",
                callback: async (event, button, dialog) => {
                  const clock = await Item.create({
                    name: "Nowy Zegar",
                    type: "clock", // <-- change to your system's item type
                  });
                  clock.sheet.render({ force: true });
                },
              },
              {
                action: "select",
                label: "Wybierz",
                callback: async (event, button, dialog) => {
                  const select =
                    dialog.element.querySelector(".existing-clock");
                  const clock = await fromUuid(select.value);
                  clock?.sheet.render({ force: true });
                },
              },
            ],
          }).render({ force: true });
        }
      },
    };
  }
});

Hooks.once("diceSoNiceReady", async (dice3d) => {
  dice3d.addSystem({ id: "crp", name: "Corona Regni Poloniae" }, "preferred");

  dice3d.addColorset(
    {
      name: "crp",
      description: "Corona Regni Poloniae",
      category: "Colors",
      foreground: "#ffffff",
      background: "#000000",
      outline: "gray",
      texture: "none",
    },
    "preferred",
  );

  dice3d.addDicePreset(
    {
      type: "d10",
      labels: [
        "systems/crp/assets/orzel-kostka.webp",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "systems/crp/assets/tarcza_kostka.webp",
      ],
      system: "crp",
      labelScale: 0.5,
    },
    "d10",
  );
});
function refreshCharacterSheetLocks(locked) {
  for (const sheet of document.querySelectorAll(".crp-sheet")) {
    sheet
      .querySelectorAll(".crp-attr-value, .crp-skill-value, .crp-pd-value")
      .forEach((input) => {
        input.disabled = locked;
      });
  }

  for (const actor of game.actors) {
    if (actor.sheet?.rendered) {
      actor.sheet?.render(true);
    }
  }
}
