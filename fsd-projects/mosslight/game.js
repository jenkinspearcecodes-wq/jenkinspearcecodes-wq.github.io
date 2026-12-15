"use strict";

const ATTACK_DURATION = 4800;
const PLAYER_BASE_HP = 28;
const ATTACK_KEYS = {
  ArrowUp: "up",
  w: "up",
  W: "up",
  ArrowDown: "down",
  s: "down",
  S: "down",
  ArrowLeft: "left",
  a: "left",
  A: "left",
  ArrowRight: "right",
  d: "right",
  D: "right",
};

const enemyTypes = {
  wick: { name: "Wick", kind: "lantern moth", hp: 24, power: 3, defense: 0, xp: 10, color: "#f4d888" },
  mossling: { name: "Mossling", kind: "rootling", hp: 19, power: 2, defense: 0, xp: 11, color: "#b9d88b" },
  wizard: { name: "Spark Wizard", kind: "wizard", hp: 23, power: 3, defense: 0, xp: 14, color: "#8cc9ed" },
  warlock: { name: "Thorn Warlock", kind: "warlock", hp: 31, power: 4, defense: 1, xp: 20, color: "#d4a0ee" },
  wisp: { name: "Mire Wisp", kind: "wandering spirit", hp: 17, power: 2, defense: 0, xp: 12, color: "#83dfcf" },
};

const locations = {
  glade: {
    name: "Glimmer Glade",
    description: "A lantern moth floats between the ferns, watching you curiously.",
    enemies: ["wick"],
  },
  trail: {
    name: "Fern Trail",
    description: "The path winds through giant ferns. Something rustles, then a spell crackles.",
    enemies: ["mossling", "wizard"],
    loot: [{ kind: "potion", name: "Glowberry", count: 2 }],
  },
  armory: {
    name: "Old Armory",
    description: "A little stone shed is still full of adventurer gear.",
    loot: [
      { kind: "potion", name: "Glowberry", count: 1 },
      { kind: "weapon", name: "Ironwood Blade", attack: 3 },
      { kind: "armor", name: "Barkmail", defense: 2 },
    ],
  },
  archive: {
    name: "Sunken Archive",
    description: "Water laps at a flooded library. A wizard and a warlock guard its last shelf.",
    enemies: ["wizard", "warlock"],
    loot: [{ kind: "potion", name: "Glowberry", count: 1 }],
  },
  moonwell: {
    name: "Moonwell Ruins",
    description: "At the hollow's heart, two spellcasters and a wisp circle the moonlit well.",
    enemies: ["warlock", "wizard", "wisp"],
    loot: [
      { kind: "potion", name: "Glowberry", count: 2 },
      { kind: "weapon", name: "Moonstone Staff", attack: 5 },
      { kind: "armor", name: "Reedcloak", defense: 3 },
    ],
  },
};

const dialogue = document.querySelector("#dialogue");
const commands = document.querySelector("#commands");
const attackSection = document.querySelector("#attack-section");
const attackTimer = document.querySelector("#attack-timer");
const canvas = document.querySelector("#dodge-canvas");
const ctx = canvas.getContext("2d");
const playerHealth = document.querySelector("#player-health");
const healthText = document.querySelector("#health-text");
const enemyHealth = document.querySelector("#enemy-health");
const enemyName = document.querySelector("#enemy-name");
const enemySubtitle = document.querySelector("#enemy-subtitle");
const enemyHealthWrap = document.querySelector("#enemy-health-wrap");
const enemyRoster = document.querySelector("#enemy-roster");
const wickArt = document.querySelector("#wick-art");
const statsStatus = document.querySelector("#stats-status");
const levelText = document.querySelector("#level");
const xpText = document.querySelector("#xp-text");
const xpProgress = document.querySelector("#xp-progress");
const gearText = document.querySelector("#gear-text");
const turnLabel = document.querySelector("#turn-label");

let state = "intro";
let hp = PLAYER_BASE_HP;
let level = 1;
let xp = 0;
let enemies = [];
let currentLocation = "glade";
let visitedLocations = new Set();
let clearedLocations = new Set();
let lootedLocations = new Set();
let inventory = { Glowberry: 1 };
let weapons = [{ name: "Twig Knife", attack: 0 }];
let armors = [{ name: "Leaf Wrap", defense: 0 }];
let weaponIndex = 0;
let armorIndex = 0;
let selectedTargetId = null;
let player = { x: canvas.width / 2, y: canvas.height - 28, radius: 7 };
let sparks = [];
let attackStarted = 0;
let lastSpawn = new Map();
let lastHit = -Infinity;
let lastFrame = 0;

function maxHp() {
  return PLAYER_BASE_HP + (level - 1) * 4;
}

function attackPower() {
  return 5 + (level - 1) + weapons[weaponIndex].attack;
}

function defensePower() {
  return armors[armorIndex].defense;
}

function xpForNextLevel() {
  return level * 20;
}

function setDialogue(message) {
  dialogue.textContent = message;
}

function updateStatus() {
  playerHealth.max = maxHp();
  playerHealth.value = hp;
  healthText.textContent = `${hp} / ${maxHp()} HP`;
  levelText.textContent = `LV ${level}`;
  statsStatus.textContent = `ATK ${attackPower()} · DEF ${defensePower()}`;
  xpProgress.max = xpForNextLevel();
  xpProgress.value = xp;
  xpText.textContent = `${xp} / ${xpForNextLevel()} XP`;
  gearText.textContent = `${weapons[weaponIndex].name} · ${armors[armorIndex].name}`;
  updateEnemyDisplay();
}

function updateEnemyDisplay() {
  const living = enemies.filter((enemy) => enemy.hp > 0);
  const hasWick = living.length === 1 && living[0].type === "wick";
  const showWick = hasWick || (living.length === 0 && state === "intro");
  wickArt.hidden = !showWick;
  enemyHealthWrap.hidden = !hasWick;
  enemyRoster.replaceChildren();

  if (showWick) {
    enemyName.textContent = "WICK";
    enemySubtitle.textContent = "the lantern moth";
    if (hasWick) {
      enemyHealth.max = living[0].maxHp;
      enemyHealth.value = living[0].hp;
    }
    return;
  }

  enemyName.textContent = locations[currentLocation].name.toUpperCase();
  enemySubtitle.textContent = `${living.length} FOE${living.length === 1 ? "" : "S"}`;
  for (const enemy of living) {
    const card = document.createElement("div");
    card.className = "enemy-card";
    card.innerHTML = `<span class="enemy-card-name">${enemy.name}</span><span class="enemy-card-kind">${enemy.kind}</span><progress max="${enemy.maxHp}" value="${enemy.hp}" aria-label="${enemy.name} health"></progress>`;
    card.style.setProperty("--enemy-color", enemy.color);
    enemyRoster.append(card);
  }
}

function addCommand(label, icon, action, extraClass = "") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `command-button ${extraClass}`.trim();
  const symbol = document.createElement("span");
  symbol.className = "command-icon";
  symbol.setAttribute("aria-hidden", "true");
  symbol.textContent = icon;
  button.append(symbol, document.createTextNode(label));
  button.addEventListener("click", action);
  commands.append(button);
  return button;
}

function renderCommands() {
  commands.replaceChildren();
  const labels = {
    intro: "READY WHEN YOU ARE",
    explore: "CHOOSE WHERE TO GO",
    inventory: "YOUR PACK & EQUIPMENT",
    player: "WHAT WILL YOU DO?",
    "target-strike": "CHOOSE A TARGET",
    "target-act": "WHO WILL YOU REACH OUT TO?",
    "act-options": "WHAT WILL YOU SAY?",
    "target-spare": "WHO IS READY TO GO?",
    "item-menu": "CHOOSE A HEALING ITEM",
    ended: "THE END",
  };
  turnLabel.textContent = labels[state] || "WICK'S TURN — DODGE!";

  if (state === "intro") {
    addCommand("Start adventure", "✦", startGame, "restart-button");
    return;
  }

  if (state === "ended") {
    addCommand("Play again", "↻", startGame, "restart-button");
    return;
  }

  if (state === "explore") {
    addTravelChoices();
    addCommand("Open pack", "▣", openInventory);
    return;
  }

  if (state === "inventory") {
    renderInventory();
    addCommand("Back to exploring", "←", () => {
      state = "explore";
      renderCommands();
    });
    return;
  }

  if (state === "target-strike" || state === "target-act" || state === "target-spare") {
    const eligible = enemies.filter((enemy) => enemy.hp > 0 && (state !== "target-spare" || enemy.calm >= 2));
    for (const enemy of eligible) {
      addCommand(`${enemy.name} · ${enemy.hp} HP`, "✦", () => selectTarget(enemy.id), "subcommand");
    }
    addCommand("Back", "←", () => {
      state = "player";
      renderCommands();
    }, "subcommand");
    return;
  }

  if (state === "act-options") {
    addCommand("Listen carefully", "♪", () => doAct("listen"));
    addCommand("Say something kind", "♡", () => doAct("kind"));
    addCommand("Back", "←", () => {
      state = "target-act";
      renderCommands();
    }, "subcommand");
    return;
  }

  if (state === "item-menu") {
    for (const [name, count] of Object.entries(inventory)) {
      if (count > 0) addCommand(`${name} × ${count}`, "♥", () => useHealingItem(name), "subcommand");
    }
    if (!commands.childElementCount) {
      addCommand("No healing items", "·", () => {}, "subcommand").disabled = true;
    }
    addCommand("Back", "←", () => {
      state = "player";
      renderCommands();
    }, "subcommand");
    return;
  }

  if (state === "player") {
    addCommand("Strike", "⚔", () => {
      state = "target-strike";
      renderCommands();
    });
    addCommand("Act", "✦", () => {
      state = "target-act";
      renderCommands();
    });
    addCommand("Item", "♥", () => {
      state = "item-menu";
      renderCommands();
    });
    if (enemies.some((enemy) => enemy.hp > 0 && enemy.calm >= 2)) {
      addCommand("Spare", "♡", () => {
        state = "target-spare";
        renderCommands();
      }, "spare-button");
    }
  }
}

function addTravelChoices() {
  const destinations = {
    glade: ["trail", "armory"],
    trail: ["glade", "armory", ...(visitedLocations.has("armory") ? ["archive"] : [])],
    armory: ["glade", "trail", ...(visitedLocations.has("trail") ? ["archive"] : [])],
    archive: ["trail", "armory", ...(clearedLocations.has("archive") ? ["moonwell"] : [])],
    moonwell: ["archive"],
  }[currentLocation];

  for (const id of destinations) {
    const destination = locations[id];
    const status = clearedLocations.has(id) ? " · cleared" : visitedLocations.has(id) ? " · return" : "";
    addCommand(`${destination.name}${status}`, "➜", () => enterLocation(id), "subcommand");
  }
}

function renderInventory() {
  for (let index = 0; index < weapons.length; index += 1) {
    const weapon = weapons[index];
    const equipped = index === weaponIndex;
    const button = addCommand(
      `${equipped ? "Equipped" : "Equip"} ${weapon.name} · +${weapon.attack} ATK`,
      equipped ? "✓" : "⚔",
      () => {
        weaponIndex = index;
        updateStatus();
        renderCommands();
      },
      "subcommand",
    );
    button.disabled = equipped;
  }

  for (let index = 0; index < armors.length; index += 1) {
    const armor = armors[index];
    const equipped = index === armorIndex;
    const button = addCommand(
      `${equipped ? "Equipped" : "Equip"} ${armor.name} · +${armor.defense} DEF`,
      equipped ? "✓" : "⬡",
      () => {
        armorIndex = index;
        updateStatus();
        renderCommands();
      },
      "subcommand",
    );
    button.disabled = equipped;
  }

  const potions = inventory.Glowberry || 0;
  const supplies = document.createElement("p");
  supplies.className = "inventory-note";
  supplies.textContent = `Glowberries: ${potions} · restore 10 HP in battle`;
  commands.append(supplies);
}

function startGame() {
  level = 1;
  xp = 0;
  hp = PLAYER_BASE_HP;
  enemies = [];
  currentLocation = "glade";
  visitedLocations = new Set();
  clearedLocations = new Set();
  lootedLocations = new Set();
  inventory = { Glowberry: 1 };
  weapons = [{ name: "Twig Knife", attack: 0 }];
  armors = [{ name: "Leaf Wrap", defense: 0 }];
  weaponIndex = 0;
  armorIndex = 0;
  state = "explore";
  enterLocation("glade");
}

function enterLocation(id) {
  currentLocation = id;
  visitedLocations.add(id);
  const location = locations[id];
  const found = collectLoot(id);
  updateStatus();

  if (location.enemies && !clearedLocations.has(id)) {
    enemies = location.enemies.map((type, index) => {
      const base = enemyTypes[type];
      return {
        ...base,
        type,
        id: `${id}-${type}-${index}`,
        hp: base.hp,
        maxHp: base.hp,
        calm: 0,
      };
    });
    state = "player";
    attackSection.hidden = true;
    setDialogue(`${location.description}${found ? ` ${found}` : ""}`);
    updateStatus();
    renderCommands();
    return;
  }

  enemies = [];
  state = "explore";
  attackSection.hidden = true;
  setDialogue(`${location.description}${found ? ` ${found}` : ""}`);
  if (id === "moonwell" && clearedLocations.has(id)) {
    state = "ended";
    setDialogue("The hollow's lights wake one by one. You found your way home, carrying a little moonlight with you.");
  }
  updateStatus();
  renderCommands();
}

function collectLoot(id) {
  if (lootedLocations.has(id)) return "";
  lootedLocations.add(id);
  const loot = locations[id].loot || [];
  const descriptions = [];

  for (const item of loot) {
    if (item.kind === "potion") {
      inventory[item.name] = (inventory[item.name] || 0) + item.count;
      descriptions.push(`${item.count} ${item.name}${item.count > 1 ? "s" : ""}`);
    } else if (item.kind === "weapon") {
      weapons.push({ name: item.name, attack: item.attack });
      if (item.attack > weapons[weaponIndex].attack) weaponIndex = weapons.length - 1;
      descriptions.push(`${item.name} (+${item.attack} ATK)`);
    } else if (item.kind === "armor") {
      armors.push({ name: item.name, defense: item.defense });
      if (item.defense > armors[armorIndex].defense) armorIndex = armors.length - 1;
      descriptions.push(`${item.name} (+${item.defense} DEF)`);
    }
  }

  return descriptions.length ? `You found ${descriptions.join(", ")}.` : "";
}

function openInventory() {
  state = "inventory";
  setDialogue("Your finds stay with you between encounters. Better gear raises your stats as soon as you equip it.");
  renderCommands();
}

function selectTarget(id) {
  selectedTargetId = id;
  if (state === "target-strike") {
    doStrike();
  } else if (state === "target-act") {
    state = "act-options";
    renderCommands();
  } else if (state === "target-spare") {
    spareEnemy();
  }
}

function findTarget() {
  return enemies.find((enemy) => enemy.id === selectedTargetId && enemy.hp > 0);
}

function doStrike() {
  const target = findTarget();
  if (!target || state !== "target-strike") return;
  const damage = Math.max(1, attackPower() + 3 + Math.floor(Math.random() * 5) - target.defense);
  target.hp = Math.max(0, target.hp - damage);
  const levelUpText = target.hp === 0 ? grantExperience(target) : "";
  updateStatus();

  const outcome = `You strike ${target.name} for ${damage} damage.${target.hp === 0 ? ` ${target.name} is defeated.` : ""}${levelUpText}`;
  if (finishIfClear(outcome)) return;
  enemyTurn(outcome);
}

function grantExperience(enemy) {
  if (!enemy.xp) return "";
  const previousLevel = level;
  xp += enemy.xp;
  while (xp >= xpForNextLevel()) {
    xp -= xpForNextLevel();
    level += 1;
    hp = maxHp();
  }
  return level > previousLevel ? ` Level up! You reached LV ${level}; max HP and attack power increased.` : "";
}

function doAct(action) {
  const target = findTarget();
  if (!target || state !== "act-options") return;
  target.calm = Math.min(2, target.calm + 1);
  const actionText = action === "listen"
    ? `You listen to ${target.name}. It seems surprised someone noticed.`
    : `You say something kind to ${target.name}. Its shoulders loosen a little.`;
  const ending = target.calm === 2 ? ` ${target.name} seems ready to leave peacefully.` : "";
  updateStatus();
  enemyTurn(`${actionText}${ending}`);
}

function spareEnemy() {
  const target = findTarget();
  if (!target || target.calm < 2 || state !== "target-spare") return;
  enemies = enemies.filter((enemy) => enemy.id !== target.id);
  updateStatus();
  if (finishIfClear(`You spare ${target.name}. It gives a grateful nod and slips away.`)) return;
  enemyTurn(`You spare ${target.name}. The remaining foes keep fighting.`);
}

function useHealingItem(name) {
  if (state !== "item-menu" || !inventory[name] || hp >= maxHp()) return;
  inventory[name] -= 1;
  const healed = Math.min(10, maxHp() - hp);
  hp += healed;
  updateStatus();
  enemyTurn(`You eat a ${name.toLowerCase()} and recover ${healed} HP.`);
}

function finishIfClear(message) {
  if (enemies.some((enemy) => enemy.hp > 0)) return false;
  clearedLocations.add(currentLocation);
  attackSection.hidden = true;
  if (currentLocation === "moonwell") {
    state = "ended";
    setDialogue(`${message} ${locations.moonwell.name} is quiet again. The hollow's lights wake one by one; you carry a little moonlight home.`);
  } else {
    state = "explore";
    setDialogue(`${message} The way is clear. You can explore another path or check your pack.`);
  }
  updateStatus();
  renderCommands();
  return true;
}

function enemyTurn(message) {
  state = "enemy";
  attackSection.hidden = false;
  sparks = [];
  player = { x: canvas.width / 2, y: canvas.height - 28, radius: 7 };
  attackStarted = 0;
  lastSpawn = new Map();
  lastHit = -Infinity;
  lastFrame = 0;
  setDialogue(message);
  updateStatus();
  renderCommands();
  requestAnimationFrame(drawAttack);
}

function drawAttack(timestamp) {
  if (state !== "enemy") return;
  if (!attackStarted) {
    attackStarted = timestamp;
    enemies.filter((enemy) => enemy.hp > 0).forEach((enemy, index) => {
      lastSpawn.set(enemy.id, timestamp - index * 190);
    });
  }

  const elapsed = timestamp - attackStarted;
  const delta = lastFrame ? Math.min((timestamp - lastFrame) / 1000, 0.04) : 0;
  lastFrame = timestamp;
  attackTimer.textContent = `${Math.max(0, Math.ceil((ATTACK_DURATION - elapsed) / 1000))} SECONDS`;

  for (const enemy of enemies.filter((foe) => foe.hp > 0)) {
    if (timestamp - lastSpawn.get(enemy.id) > 720) {
      const aimedX = player.x + (Math.random() - 0.5) * 90;
      const originX = enemy.type === "warlock"
        ? 20 + Math.random() * (canvas.width - 40)
        : aimedX;
      sparks.push({
        x: Math.max(8, Math.min(canvas.width - 8, originX)),
        y: -8,
        vx: enemy.type === "warlock" ? (player.x - originX) * 0.2 : (Math.random() - 0.5) * 18,
        speed: 80 + enemy.power * 9 + Math.random() * 30,
        size: enemy.type === "warlock" ? 5 : 4,
        color: enemy.color,
        power: enemy.power,
      });
      lastSpawn.set(enemy.id, timestamp);
    }
  }

  sparks = sparks.filter((spark) => {
    spark.x += spark.vx * delta;
    spark.y += spark.speed * delta;
    return spark.y < canvas.height + 8;
  });

  for (const spark of sparks) {
    const distance = Math.hypot(spark.x - player.x, spark.y - player.y);
    if (distance < spark.size + player.radius && timestamp - lastHit > 780) {
      hp = Math.max(0, hp - Math.max(1, spark.power - defensePower()));
      lastHit = timestamp;
      updateStatus();
      if (hp === 0) {
        endGame("defeat");
        return;
      }
    }
  }

  paintArena(timestamp);
  if (elapsed >= ATTACK_DURATION) {
    state = "player";
    attackSection.hidden = true;
    setDialogue("The spellfire fades. The surviving foes wait for your next move.");
    renderCommands();
    return;
  }
  requestAnimationFrame(drawAttack);
}

function paintArena(timestamp) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#101a13";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "#273a2b";
  ctx.lineWidth = 1;
  for (let x = 20; x < canvas.width; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }

  for (const spark of sparks) {
    ctx.beginPath();
    ctx.fillStyle = spark.color;
    ctx.shadowColor = spark.color;
    ctx.shadowBlur = 12;
    ctx.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.shadowBlur = 12;
  ctx.shadowColor = "#f4d888";
  ctx.fillStyle = timestamp - lastHit < 180 ? "#f7b2a1" : "#f4d888";
  ctx.beginPath();
  ctx.moveTo(player.x, player.y - player.radius);
  ctx.lineTo(player.x + player.radius, player.y);
  ctx.lineTo(player.x, player.y + player.radius);
  ctx.lineTo(player.x - player.radius, player.y);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
}

function movePlayer(direction) {
  if (state !== "enemy") return;
  const step = 18;
  if (direction === "up") player.y -= step;
  if (direction === "down") player.y += step;
  if (direction === "left") player.x -= step;
  if (direction === "right") player.x += step;
  player.x = Math.max(player.radius + 2, Math.min(canvas.width - player.radius - 2, player.x));
  player.y = Math.max(player.radius + 2, Math.min(canvas.height - player.radius - 2, player.y));
}

function endGame() {
  state = "ended";
  attackSection.hidden = true;
  setDialogue("The sparks are too much this time. The hollow's creatures help you back to the entrance. Try again with better gear.");
  renderCommands();
}

document.addEventListener("keydown", (event) => {
  const direction = ATTACK_KEYS[event.key];
  if (direction && state === "enemy") {
    event.preventDefault();
    movePlayer(direction);
  }
});

document.querySelectorAll("[data-direction]").forEach((button) => {
  button.addEventListener("click", () => movePlayer(button.dataset.direction));
});

updateStatus();
renderCommands();
