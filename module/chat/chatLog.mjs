import { CRPRoll } from "../rolls/roll.mjs";
import { CRPActorSelector } from "../app/character-selector.mjs";

export class CRPChatLog extends foundry.applications.sidebar.tabs.ChatLog {
  static DEFAULT_OPTIONS = {
    ...super.DEFAULT_OPTIONS,
    classes: [...(super.DEFAULT_OPTIONS.classes ?? []), "crp-chat-log"],
    actions: {
      ...super.DEFAULT_OPTIONS.actions,
      useFate: CRPChatLog.#onUseFate,
      applyDamage: CRPChatLog.#onApplyDamage,
      restoreHealth: CRPChatLog.#onRestoreHealth,
      maneuverTest: CRPChatLog.#maneuverTest,
      opositeTest: CRPChatLog.#opositeTest,
      skillTest: CRPChatLog.#skillTest,
      useOposite: CRPChatLog.#SkillOpositeTest,
    },
  };

  static async #onApplyDamage(event, target) {
    event.preventDefault();
    const messageId = target.closest(".crp-chat").dataset.messageId;
    const message = await game.messages.get(messageId);
    const crp = message.system.crp;
    const defenderUuid = crp.defender.defenderId;
    const defenderActor = await fromUuid(defenderUuid);
    if (game.user.isGM || defenderActor.isOwner) {
      const damage = crp.damage.total;
      await defenderActor.applyDamage(damage);
      await message.update({
        "system.crp.damage.canApplyDamage": false,
      });
      message.regenerateOpositeRoll();
    } else {
      ui.notifications.warn("Nie kontrolujesz tej postaci");
    }
  }
  static async #onRestoreHealth(event, target) {
    event.preventDefault();
    const messageId = target.closest(".crp-chat").dataset.messageId;
    const message = await game.messages.get(messageId);
    const crp = message.system.crp;
    const defenderUuid = crp.defender.defenderId;
    const defenderActor = await fromUuid(defenderUuid);
    if (game.user.isGM || defenderActor.isOwner) {
      const damage = crp.damage.total;
      await defenderActor.restoreHealth(damage);
      await message.update({
        "system.crp.damage.canApplyDamage": true,
      });
      message.regenerateOpositeRoll();
    } else {
      ui.notifications.warn("Nie kontrolujesz tej postaci");
    }
  }

  static async #onUseFate(event, target) {
    event.preventDefault();

    const messageId = target.closest(".crp-chat").dataset.messageId;
    const message = game.messages.get(messageId);
    const crp = message.system.crp;
    const type = target.dataset.type;
    const isOposite = target.closest(".crp-oposite-roll") !== null;
    const ataker = target.closest(".crp-attaker");
    let roll;
    let actor;

    switch (type) {
      case "skillRoll": {
        roll = crp;
        if (isOposite) {
          if (ataker) {
            actor = await fromUuid(roll.atackerRoll.uuid);
          } else {
            actor = await fromUuid(roll.defenderRoll.uuid);
          }
        } else {
          actor = await game.actors.get(roll.actor._id);
        }
        if (!game.user.isGM && !actor.isOwner) {
          ui.notifications.warn("Nie kontrolujesz tej postaci");
          return;
        }
        if (isOposite) {
          if (ataker) {
            roll.atackerRoll.reRoll = true;
            roll.atackerRoll.allowFate = false;
            roll.atackerRoll.chat = false;
            const spendFate = await actor.spendFate(1);
            if (!spendFate) return;
            const atackerRoll = await CRPRoll.skill(roll.atackerRoll);
            atackerRoll.resultsText = "";
            atackerRoll.rollLabel += " Wynik Po użyciu Doli";
            if (roll.defenderRoll) {
              await CRPRoll.opositeTest({
                attacker: roll.attacker,
                atackerRoll: atackerRoll,
                defender: roll.defender,
                defenderRoll: roll.defenderRoll,
                messageId: messageId,
                attack: roll.attack,
              });
            } else {
              message.update({ ["system.crp.atackerRoll"]: atackerRoll });
              message.regenerateOpositeRoll();
            }
          } else {
            roll.defenderRoll.reRoll = true;
            roll.defenderRoll.allowFate = false;
            roll.defenderRoll.chat = false;
            roll.defenderRoll.actor = actor;
            const spendFate = await actor.spendFate(1);
            if (!spendFate) return;
            const defenderRoll = await CRPRoll.skill(roll.defenderRoll);
            defenderRoll.resultsText = "";
            defenderRoll.rollLabel += " Wynik po użyciu Doli";
            await CRPRoll.opositeTest({
              attacker: roll.attacker,
              atackerRoll: roll.atackerRoll,
              defender: roll.defender,
              defenderRoll: defenderRoll,
              messageId: messageId,
              attack: roll.attack,
            });
          }
        } else {
          const oposote = message.getFlag("crp", "oposite");

          if (oposote) {
            const defender = target.dataset?.side;
            if (defender) {
              actor = await fromUuid(crp.defender.uuid);
              const spendFate = await actor.spendFate(1);
              if (!spendFate) return;
              const roll = await CRPRoll.skill({
                actor: actor,
                modyfiers: crp.defender.modyfiers,
                allowFate: false,
                rollLabel: `${crp.defender.rollLabel} przerzut z Użycia Doli`,
                reRoll: true,
                chat: false,
                oposite: true,
              });
              const result = await CRPRoll.opositeTestResult(crp, roll);
              await message.update({
                "system.crp": {
                  ...crp,
                  defender: roll,
                  oposite: false,
                  results: result,
                },
              });
            } else {
              const spendFate = await actor.spendFate(1);
              if (!spendFate) return;
              const roll = await CRPRoll.skill({
                actor: actor,
                modyfiers: crp.modyfiers,
                allowFate: false,
                rollLabel: `${crp.rollLabel} przerzut z Użycia Doli`,
                reRoll: true,
                chat: false,
                oposite: true,
              });
              const result = await CRPRoll.opositeTestResult(
                roll,
                crp.defender,
              );
              await message.update({
                "system.crp": {
                  ...roll,
                  defender: crp.defender,
                  oposite: false,
                  results: result,
                },
              });
            }

            await message.regenerateSkillRoll();
          } else {
            const spendFate = await actor.spendFate(1);
            if (!spendFate) return;
            await CRPRoll.skill({
              actor: actor,
              modyfiers: crp.modyfiers,
              allowFate: false,
              rollLabel: crp.rollLabel + "przerzut z Użycia Doli",
              reRoll: true,
              chat: true,
            });

            await message.update({ ["system.crp.usedFate"]: true });
            message.regenerateSkillRoll();
          }
        }
        return;
      }
      default:
        return;
    }
  }

  static async #maneuverTest(event, target) {
    event.preventDefault();

    const messageId = target.closest(".crp-chat").dataset.messageId;
    const message = game.messages.get(messageId);
    const maneuver = message.system.crp;
    const attacker = await game.actors.get(maneuver.actor._id);
    const targets = [...game.user.targets];
    const requireOpponent = maneuver.oponentTest !== "none";
    const requireOwnTest = maneuver.ownTest !== "none";

    if (targets.length > 1 && requireOpponent) {
      ui.notifications.info("Wybierz tylko jeden cel");
      return;
    }

    if (targets.length === 0 && requireOpponent) {
      ui.notifications.info("Wybierz cel");
      return;
    }

    if (requireOwnTest && !requireOpponent) {
      const skillKey = maneuver.ownTest;
      const attrKey = attacker.getAttributeKey(skillKey);

      await attacker.rollSkill({
        attrKey: attrKey,
        skillKey: skillKey,
        reRoll: false,
        allowFate: true,
        agonia: false,
        chat: true,
        useManeuver: true,
      });
      maneuver.madeTest = true;
      message.update({ ["system.crp"]: maneuver });
      message.maneuverToChat();
      return;
    }
    if (requireOwnTest && requireOpponent) {
      const defenderActor = targets[0];
      await attacker.opositeTest({
        attacker: {
          actor: attacker.id,
          attackerSkillKey: maneuver.ownTest,
          attackerAttrKey: attacker.getAttributeKey(maneuver.ownTest),
          allowFate: true,
          reRoll: false,
          useManeuver: true,
          chat: false,
          agonia: false,
        },
        defender: {
          defenderId: defenderActor.actor.uuid,
          defenderName: defenderActor.name,
          defenderSkillKey: maneuver.oponentTest,
          allowFate: true,
          reRoll: false,
          useManeuver: true,
          chat: false,
          agonia: false,
        },
      });
      maneuver.madeTest = true;
      message.update({ ["system.crp"]: maneuver });
      message.maneuverToChat();
    }
  }
  static async #opositeTest(event, target) {
    event.preventDefault();
    const messageId = target.closest(".crp-chat").dataset.messageId;
    const message = game.messages.get(messageId);
    const selectedSkill = target.dataset.skill;
    const shield = target.dataset.shield === "true";
    const data = message.system.crp;
    data.defender.defenderSkill = selectedSkill;
    const defenderData = data.defender;
    const defenderActor = await fromUuid(defenderData.defenderId);
    Object.assign(data.defender, { shield: shield });
    await defenderActor.opositeTest({
      attacker: data.attacker,
      atackerRoll: data.atackerRoll,
      defender: data.defender,
      atackRoll: true,
      messageId: messageId,
      attack: data.attack,
    });
  }
  static async #skillTest(event, target) {
    event.preventDefault();
    const messageId = target.closest(".crp-chat").dataset.messageId;
    const message = game.messages.get(messageId);
    const data = message.system.crp;
    data.atackerRoll.maneuver.additionaTestAfterHit =
      data.atackerRoll.maneuver.additionaTestAfterHit.map((element) => ({
        ...element,
        disable: true,
      }));
    const defenderActor = await fromUuid(data.defender.defenderId);
    const skillKey = target.dataset.skill;
    const attrKey = await defenderActor.getAttributeKey(skillKey);
    await message.update({
      ["syste.crp"]: data,
    });
    message.regenerateOpositeRoll();
    await defenderActor.rollSkill({
      attrKey: attrKey,
      skillKey: skillKey,
      reRoll: false,
      allowFate: true,
      agonia: false,
      chat: true,
      useManeuver: false,
    });
  }
  async postOne(message, options = {}) {
    await super.postOne(message, { ...options, scroll: false });
    if (!options.before && message.visible) this.#slideToBottom();
  }

  async updateMessage(message, options = {}) {
    const log = this.element?.querySelector(".chat-scroll");
    const top = log?.scrollTop;
    await super.updateMessage(message, options);

    const isLast = game.messages.contents.at(-1)?.id === message.id;
    if (!log || !isLast || !message.visible) return;

    log.scrollTop = top;
    this.#slideToBottom();
  }

  #slideToBottom() {
    const log = this.element?.querySelector(".chat-scroll");
    if (!log) return;
    requestAnimationFrame(() =>
      log.scrollTo({ top: log.scrollHeight, behavior: "smooth" }),
    );
  }
  static async #SkillOpositeTest(event, target) {
    event.preventDefault();
    const messageId = target.closest(".crp-chat").dataset.messageId;
    const message = game.messages.get(messageId);
    const isGM = game.user.isGM;
    const user = game.user;
    let userActor = user.character;
    if (isGM) {
      const selectedToken = canvas.tokens.controlled;
      if (selectedToken.length > 1) {
        ui.notifications.warn("Wybierz tylko jeden token");
        return;
      } else if (selectedToken.length === 1) {
        userActor = selectedToken[0].actor;
      } else {
        const uuid = await CRPActorSelector.prompt();
        if (uuid) {
          userActor = await fromUuid(uuid);
        }
      }
    } else {
      if (userActor === null) {
        const ownActors = game.actors.filter((actor) => actor.isOwner);

        if (ownActors.length === 1) {
          userActor = ownActors[0];
        } else if (ownActors.length === 0) {
          ui.notifications.warn("Nie kontrolujesz żadnej postaci");
          return;
        } else if (ownActors.length > 1) {
          const content = await foundry.applications.handlebars.renderTemplate(
            `systems/crp/templates/dialogs/select-actor.hbs`,
            { actors: ownActors },
          );
          await foundry.applications.api.DialogV2.confirm({
            title: game.i18n.localize("CRP.ui.dialog.selectActor.title"),
            content: content,
            callback: async (result) => {
              if (result.confirmed) {
                const selectedActorId = result.formData.actor;
                const selectedActor = game.actors.get(selectedActorId);
                userActor = selectedActor;
              } else {
                ui.notifications.warn("Nie wybrano postaci");
                return;
              }
            },
          });
        }
      }
    }
    const isNPC = userActor.type !== "character";
    const npcAttr = userActor.system.npc.attributes;
    const actorSkill = userActor.sheet._prepareAttributesList();
    const skillselection = await foundry.applications.handlebars.renderTemplate(
      `systems/crp/templates/dialogs/skill-selection.hbs`,
      { attributesList: actorSkill, isNPC: isNPC, npcAttr: npcAttr },
    );
    const selectedSkill = await foundry.applications.api.DialogV2.wait({
      content: skillselection,
      classes: ["crp-dialog", "skill-selection"],
      window: {
        title: "Wybierz umiejętność",
        icon: "fa-solid fa-user",
      },
      position: {
        width: 920,
        height: "auto",
      },
      rejectClose: false, // zamknięcie okna zwraca null zamiast błędu
      buttons: [
        {
          action: "rzuc",
          label: "Rzuć",
          callback: (event, button) => {
            const checked = button.form.querySelector(
              'input[name="selected-skill"]:checked',
            );
            return checked?.dataset.skill ?? null;
          },
        },
        {
          action: "cancel",
          label: "Anuluj",
          callback: () => null,
        },
      ],
    });

    if (!selectedSkill) return; // anulowano, zamknięto lub nic nie wybrano

    const attrKey = await userActor.getAttributeKey(selectedSkill);
    const defender = await userActor.rollSkill({
      attrKey,
      skillKey: selectedSkill,
      reRoll: false,
      allowFate: true,
      agonia: false,
      chat: false,
      useManeuver: false,
      oposite: false,
    });
    const attaker = message.system.crp;
    const result = CRPRoll.opositeTestResult(attaker, defender);
    const crp = foundry.utils.deepClone(message.system.crp);

    await message.update({
      "system.crp": {
        ...crp,
        oposite: false,
        defender,
        results: result,
      },
    });
    message.regenerateSkillRoll();
  }
}
