// ==== ГРАНИЦЫ РГ ====
const RG = {
    minX: -6181, maxX: -6163,
    minY: 63,    maxY: 82,
    minZ: 2072,  maxZ: 2096
};

// ==== ТОЧКИ ВОЗВРАТА ====
const POINTS = [
    { x: -6177, y: 68, z: 2089 },
    { x: -6177, y: 68, z: 2078 },
    { x: -6165, y: 68, z: 2084 }
];

// ==== ПАРАМЕТРЫ ====
const PUSH_MIN = 1.0;
const PUSH_MAX = 6.0;
const PUSH_MAX_DIST = 30.0;
const MAX_TP_STEP = 8.0;

const SCULK_BLOCK_ID = "minecraft:sculk";
const SCULK_PLACE_INTERVAL = 1; // 10 сек
const SCULK_CLEAR_INTERVAL = 1000; // 40 сек

let placedSculks = [];
let placeTimerTicks = SCULK_PLACE_INTERVAL;
let clearTimerTicks = SCULK_CLEAR_INTERVAL;

// ==== КНОПКИ/РЫЧАГИ (РАНДОМ В ПРЕДЕЛАХ МИНУТЫ) ====
const RADIUS = 6;
const TARGET_BLOCKS = [
    "minecraft:lever",
    "minecraft:stone_button",
    "minecraft:polished_blackstone_button",
    "minecraft:oak_button",
    "minecraft:spruce_button",
    "minecraft:birch_button",
    "minecraft:jungle_button",
    "minecraft:acacia_button",
    "minecraft:dark_oak_button",
    "minecraft:mangrove_button",
    "minecraft:cherry_button",
    "minecraft:bamboo_button",
    "minecraft:crimson_button",
    "minecraft:warped_button"
];

// случайный интервал 20..60 секунд (400..1200 тиков)
let buttonTimerTicks = 400 + Math.floor(Math.random() * 800);

function pressNearbyButtons() {
    const player = Player.getPlayer();
    if (!player) return;

    const pPos = player.getBlockPos();
    const px = pPos.getX();
    const py = pPos.getY();
    const pz = pPos.getZ();

    for (let x = px - RADIUS; x <= px + RADIUS; x++) {
        for (let y = py - RADIUS; y <= py + RADIUS; y++) {
            for (let z = pz - RADIUS; z <= pz + RADIUS; z++) {
                const block = World.getBlock(x, y, z);
                if (!block) continue;

                const blockId = block.getId();

                if (TARGET_BLOCKS.includes(blockId) || blockId.endsWith("_button")) {
                    try {
                        player.interactBlock(x, y, z, "up", false);
                    } catch (e) {}
                }
            }
        }
    }
}

// ==== НИК ДРУГИХ ИГРОКОВ: 30 СЕК ЦИКЛ, ЧЕРЕЗ 15 СЕК ВОЗВРАТ ====
const NICK_FAKE_DURATION = 300; // 15 сек
const NICK_ORIG_DURATION = 300; // 15 сек
let nickPhase = "fake";
let nickTimerTicks = NICK_FAKE_DURATION;

let affectedPlayerUUID = null;
let affectedOriginalName = null;

const WORDS = [
    "лох", "ЧЕ_ЗЫРИШ", "сосал?", "Л0Х", "Ghost", "Wolf", "Dragon",
    "Knight", "Creeper", "Zombie", "Skeleton", "Enderman", "Piglin",
    "Villager", "Herobrine", "Notch", "Mojang", "Minecraft", "Blaze",
    "Warden", "Wither", "Ender", "Phantom", "Shulker", "Guardian"
];

function randomString(len) {
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let s = "";
    for (let i = 0; i < len; i++) {
        s += chars[Math.floor(Math.random() * chars.length)];
    }
    return s;
}

function randomDigits(len) {
    const chars = "0123456789";
    let s = "";
    for (let i = 0; i < len; i++) {
        s += chars[Math.floor(Math.random() * chars.length)];
    }
    return s;
}

function generateRandomDisplayNick() {
    const mode = Math.floor(Math.random() * 3);
    if (mode === 0) return randomString(8);
    if (mode === 1) {
        const word = WORDS[Math.floor(Math.random() * WORDS.length)];
        return word + randomDigits(2);
    }
    return "§k" + randomString(8) + "§r";
}

// ==== СОСТОЯНИЕ ====
let teleporting = false;
let darkness = 0;
let darkRect = null;

// ==== ARGB ====
function argb(alpha, r, g, b) {
    return ((alpha & 0xFF) << 24) | ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF);
}

// ==== 2D-ОВЕРЛЕЙ ====
const draw = Hud.createDraw2D();
draw.setOnInit(JavaWrapper.methodToJava((self) => {
    darkRect = self.addRect(0, 0, 10000, 10000, argb(0, 0, 0, 0));
}));
draw.register();

function updateDarkness() {
    if (!darkRect) return;
    const alpha = Math.floor(darkness * 255);
    if (typeof darkRect.setColor === "function") {
        darkRect.setColor(argb(alpha, 0, 0, 0));
    } else if (typeof darkRect.setAlpha === "function") {
        darkRect.setAlpha(alpha);
    }
}

// ==== БЛОКИ ====
function getBlock(x, y, z) {
    try {
        if (typeof World.getBlock === "function") return World.getBlock(x, y, z);
        if (typeof World.getBlockAt === "function") return World.getBlockAt(x, y, z);
    } catch (e) {}
    return null;
}

function getBlockId(block) {
    if (!block) return "";
    try {
        if (typeof block.getId === "function") return String(block.getId());
        if (typeof block.getType === "function") return String(block.getType());
        if (typeof block.getTranslationKey === "function") return String(block.getTranslationKey());
        if (typeof block.getName === "function") return String(block.getName());
    } catch (e) {}
    return "";
}

function isAir(block) {
    if (!block) return false;
    return getBlockId(block).toLowerCase().includes("air");
}

function isBed(block) {
    if (!block) return false;
    return getBlockId(block).toLowerCase().includes("bed");
}

// ==== BlockPos ====
function makeBlockPos(x, y, z) {
    try {
        if (typeof World.getBlockPos === "function") {
            const bp = World.getBlockPos(x, y, z);
            if (bp) return bp.getRaw ? bp.getRaw() : bp;
        }
    } catch (e) {}
    try {
        if (typeof BlockPosHelper !== "undefined") {
            return new BlockPosHelper(x, y, z).getRaw();
        }
    } catch (e) {}
    try {
        const b = World.getBlock(x, y, z);
        if (b && typeof b.getBlockPos === "function") {
            const bp = b.getBlockPos();
            if (bp) return bp.getRaw ? bp.getRaw() : bp;
        }
    } catch (e) {}
    return null;
}

function getRawBlockStateAt(x, y, z) {
    const clientLevel = World.getRaw();
    if (!clientLevel) return null;
    try {
        const b = getBlock(x, y, z);
        if (b) {
            if (typeof b.getRaw === "function") {
                const raw = b.getRaw();
                if (raw) return raw;
            }
            if (typeof b.getBlockState === "function") {
                const st = b.getBlockState();
                if (st) return st.getRaw ? st.getRaw() : st;
            }
            if (typeof b.getState === "function") {
                const st = b.getState();
                if (st) return st.getRaw ? st.getRaw() : st;
            }
        }
    } catch (e) {}
    try {
        const pos = makeBlockPos(x, y, z);
        if (pos && typeof clientLevel.getBlockState === "function") {
            return clientLevel.getBlockState(pos);
        }
    } catch (e) {}
    return null;
}

// ==== СКАЛК ====
function placeRandomSculk() {
    const clientLevel = World.getRaw();
    if (!clientLevel) return;

    for (let tries = 0; tries < 10; tries++) {
        const x = RG.minX + Math.floor(Math.random() * (RG.maxX - RG.minX + 1));
        const y = RG.minY + Math.floor(Math.random() * (RG.maxY - RG.minY + 1));
        const z = RG.minZ + Math.floor(Math.random() * (RG.maxZ - RG.minZ + 1));

        const block = getBlock(x, y, z);
        if (!block || isAir(block) || isBed(block)) continue;

        const pos = makeBlockPos(x, y, z);
        if (!pos) continue;

        const prevState = getRawBlockStateAt(x, y, z);
        if (!prevState) continue;

        const sculkState = Client.getRegistryManager().getBlockState(SCULK_BLOCK_ID);
        if (!sculkState) return;
        const rawState = sculkState.getRaw ? sculkState.getRaw() : sculkState;

        const already = placedSculks.some(p => p.x === x && p.y === y && p.z === z);
        if (already) continue;

        Client.runOnMainThread(JavaWrapper.methodToJava(() => {
            try {
                clientLevel.setBlock(pos, rawState, 3);
                placedSculks.push({ x: x, y: y, z: z, prevState: prevState });
            } catch (e) {}
        }));
        return;
    }
}

function clearPlacedSculks() {
    const clientLevel = World.getRaw();
    if (!clientLevel) return;

    const toClear = placedSculks.slice();
    placedSculks = [];

    for (const p of toClear) {
        const pos = makeBlockPos(p.x, p.y, p.z);
        if (!pos) continue;
        const restoreState = p.prevState;
        if (!restoreState) continue;

        Client.runOnMainThread(JavaWrapper.methodToJava(() => {
            try {
                clientLevel.setBlock(pos, restoreState, 3);
            } catch (e) {}
        }));
    }
}

// ==== СМЕНА НИКА ДРУГОГО ИГРОКА ====
function applyNickToPlayer(uuidStr, displayNick, rawNick) {
    Client.runOnMainThread(JavaWrapper.methodToJava(() => {
        const me = Player.getPlayer();
        if (!me) return;
        const myUUID = me.getUUID();
        if (uuidStr === myUUID) return;

        let GameProfile = null;
        try { GameProfile = Java.type("com.mojang.authlib.GameProfile"); } catch (e) {}

        const playerEntities = World.getEntities("minecraft:player");
        if (playerEntities && GameProfile) {
            for (let i = 0; i < playerEntities.length; i++) {
                const p = playerEntities[i];
                if (p.getUUID() !== uuidStr) continue;

                const rawPlayer = p.getRaw();
                let uuid;
                try { uuid = java.util.UUID.fromString(uuidStr); } catch (e) {}
                if (!uuid) continue;

                const newProfile = new GameProfile(uuid, rawNick);

                let clazz = rawPlayer.getClass();
                while (clazz !== null) {
                    const fields = clazz.getDeclaredFields();
                    for (let f = 0; f < fields.length; f++) {
                        try {
                            if (fields[f].getType().getName() === "com.mojang.authlib.GameProfile") {
                                fields[f].setAccessible(true);
                                fields[f].set(rawPlayer, newProfile);
                            }
                        } catch (e) {}
                    }
                    clazz = clazz.getSuperclass();
                }
            }
        }

        const tabPlayers = World.getPlayers();
        if (tabPlayers) {
            const tabText = Chat.createTextHelperFromString(displayNick).getRaw();
            for (let j = 0; j < tabPlayers.length; j++) {
                const info = tabPlayers[j];
                try {
                    if (info.getUUID() !== uuidStr) continue;
                    info.getRaw().setTabListDisplayName(tabText);
                } catch (e) {}
            }
        }
    }));
}

function pickRandomOtherPlayer() {
    const me = Player.getPlayer();
    if (!me) return null;
    const myUUID = me.getUUID();
    const candidates = [];

    try {
        const ents = World.getEntities("minecraft:player");
        if (ents) {
            for (let i = 0; i < ents.length; i++) {
                const p = ents[i];
                if (p.getUUID() === myUUID) continue;
                candidates.push({
                    uuid: p.getUUID(),
                    name: p.getName().getString ? p.getName().getString() : String(p.getName())
                });
            }
        }
    } catch (e) {}

    if (candidates.length === 0) {
        try {
            const tab = World.getPlayers();
            if (tab) {
                for (let i = 0; i < tab.length; i++) {
                    const info = tab[i];
                    if (info.getUUID() === myUUID) continue;
                    let name = "";
                    try {
                        const n = info.getRaw().getProfile().getName();
                        name = n ? String(n) : "";
                    } catch (e) {}
                    candidates.push({ uuid: info.getUUID(), name: name });
                }
            }
        } catch (e) {}
    }

    if (candidates.length === 0) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
}

// ==== БЛОКИРОВКА ВВОДА ====
function lockInputs() {
    try {
        const mc = Client.getMinecraft();
        const opts = mc.options;
        if (opts) {
            if (opts.keyForward) opts.keyForward.setPressed(false);
            if (opts.keyBack) opts.keyBack.setPressed(false);
            if (opts.keyLeft) opts.keyLeft.setPressed(false);
            if (opts.keyRight) opts.keyRight.setPressed(false);
            if (opts.keyJump) opts.keyJump.setPressed(false);
            if (opts.keySneak) opts.keySneak.setPressed(false);
            if (opts.keySprint) opts.keySprint.setPressed(false);
        }
    } catch (e) {}
}

function zeroVelocity(p) {
    const raw = p.getRaw();
    try {
        if (typeof raw.setDeltaMovement === "function") raw.setDeltaMovement(0, 0, 0);
        else if (typeof p.setVelocity === "function") p.setVelocity(0, 0, 0);
    } catch (e) {}
}

// ==== ГРАНИЦЫ И ТЕЛЕПОРТ ====
function inRG(x, y, z) {
    return x >= RG.minX && x <= RG.maxX &&
           y >= RG.minY && y <= RG.maxY &&
           z >= RG.minZ && z <= RG.maxZ;
}

function nearestPoint(x, y, z) {
    let best = POINTS[0];
    let bestD = (x - best.x) ** 2 + (y - best.y) ** 2 + (z - best.z) ** 2;
    for (let i = 1; i < POINTS.length; i++) {
        const p = POINTS[i];
        const d = (x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2;
        if (d < bestD) { bestD = d; best = p; }
    }
    return best;
}

function closestPointInRG(x, y, z) {
    return {
        x: Math.max(RG.minX, Math.min(RG.maxX, x)),
        y: Math.max(RG.minY, Math.min(RG.maxY, y)),
        z: Math.max(RG.minZ, Math.min(RG.maxZ, z))
    };
}

function computeForce(dist) {
    if (dist <= 0) return PUSH_MIN;
    const t = Math.min(dist / PUSH_MAX_DIST, 1.0);
    return PUSH_MIN + (PUSH_MAX - PUSH_MIN) * t;
}

function pushTowardRG(p, pulses) {
    const raw = p.getRaw();
    const x = raw.getX();
    const y = raw.getY();
    const z = raw.getZ();

    const target = closestPointInRG(x, y, z);
    const dx = target.x - x;
    const dz = target.z - z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < 0.01) return;

    const force = computeForce(dist);
    const vx = (dx / dist) * force;
    const vz = (dz / dist) * force;

    for (let i = 0; i < pulses; i++) {
        if (typeof raw.setDeltaMovement === "function") {
            raw.setDeltaMovement(vx, 0.05, vz);
        } else if (typeof p.setVelocity === "function") {
            p.setVelocity(vx, 0.05, vz);
        }
        Client.waitTick(1);
    }
}

function fadeTo(target, ticks) {
    const start = darkness;
    for (let i = 1; i <= ticks; i++) {
        darkness = start + (target - start) * (i / ticks);
        updateDarkness();
        Client.waitTick(1);
    }
    darkness = target;
    updateDarkness();
}

function isAt(p, tx, ty, tz, tolerance) {
    const raw = p.getRaw();
    return Math.abs(raw.getX() - tx) <= tolerance &&
           Math.abs(raw.getY() - ty) <= tolerance &&
           Math.abs(raw.getZ() - tz) <= tolerance;
}

function stepWithRollbackCheck(p, tx, ty, tz, tolerance, maxRetries) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        p.setPos(tx, ty, tz);
        Client.waitTick(2);
        if (isAt(p, tx, ty, tz, tolerance)) {
            zeroVelocity(p);
            return true;
        }
        Client.waitTick(1);
        if (isAt(p, tx, ty, tz, tolerance)) {
            zeroVelocity(p);
            return true;
        }
        zeroVelocity(p);
        Client.waitTick(1);
    }
    return false;
}

function teleportPath(p, tx, ty, tz, tolerance) {
    const raw = p.getRaw();
    const sx = Math.round(raw.getX());
    const sy = Math.round(raw.getY());
    const sz = Math.round(raw.getZ());

    const totalDist = Math.sqrt((tx - sx) ** 2 + (ty - sy) ** 2 + (tz - sz) ** 2);
    const steps = Math.max(1, Math.ceil(totalDist / MAX_TP_STEP));

    for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const nx = Math.round(sx + (tx - sx) * t);
        const ny = Math.round(sy + (ty - sy) * t);
        const nz = Math.round(sz + (tz - sz) * t);

        if (!stepWithRollbackCheck(p, nx, ny, nz, tolerance, 2)) return false;
    }
    return true;
}

function descendToTarget(p, target) {
    if (!stepWithRollbackCheck(p, target.x, 74, target.z, 0.8, 4)) return false;
    stepWithRollbackCheck(p, target.x, 74, target.z, 0.8, 2);

    for (let y = 73; y > target.y; y--) {
        if (!isAir(getBlock(target.x, y, target.z))) continue;
        stepWithRollbackCheck(p, target.x, y, target.z, 0.8, 2);
    }

    if (!stepWithRollbackCheck(p, target.x, target.y, target.z, 0.8, 4)) return false;

    const raw = p.getRaw();
    if (Math.abs(raw.getY() - target.y) > 1.0) {
        if (!stepWithRollbackCheck(p, target.x, target.y, target.z, 0.8, 3)) return false;
    }
    return true;
}

function teleportAttempt(p, target) {
    if (!target) return false;

    p.setPos(p.getX(), 75, p.getZ());
    Client.waitTick(2);

    p.setPos(p.getX(), 80, p.getZ());
    Client.waitTick(2);

    pushTowardRG(p, 3);
    Client.waitTick(2);

    if (!teleportPath(p, target.x, 80, target.z, 0.8)) return false;
    if (!descendToTarget(p, target)) return false;

    const raw = p.getRaw();
    return inRG(raw.getX(), raw.getY(), raw.getZ());
}

function teleportSequence(p) {
    teleporting = true;
    lockInputs();

    const raw = p.getRaw();
    const target = nearestPoint(raw.getX(), raw.getY(), raw.getZ());

    try {
        fadeTo(1.0, 5);

        for (let attempt = 1; attempt <= 3; attempt++) {
            if (teleportAttempt(p, target)) break;
            pushTowardRG(p, 2);
            Client.waitTick(2);
        }

        fadeTo(0.0, 5);
    } catch (e) {
        darkness = 0;
        updateDarkness();
    } finally {
        zeroVelocity(p);
        teleporting = false;
    }
}

// ==== ОСНОВНОЙ ЦИКЛ ====
while (true) {
    // Кнопки/рычаги: случайно раз в 20..60 сек
    if (buttonTimerTicks <= 0) {
        pressNearbyButtons();
        buttonTimerTicks = 400 + Math.floor(Math.random() * 800);
    } else {
        buttonTimerTicks--;
    }

    // Ник другого игрока
    if (nickTimerTicks <= 0) {
        if (nickPhase === "fake") {
            if (affectedPlayerUUID && affectedOriginalName !== null) {
                applyNickToPlayer(affectedPlayerUUID, affectedOriginalName, affectedOriginalName);
            }
            affectedPlayerUUID = null;
            affectedOriginalName = null;
            nickPhase = "orig";
            nickTimerTicks = NICK_ORIG_DURATION;
        } else {
            const target = pickRandomOtherPlayer();
            if (target) {
                affectedPlayerUUID = target.uuid;
                affectedOriginalName = target.name;

                const fakeDisplay = generateRandomDisplayNick();
                const fakeRaw = fakeDisplay.replace(/§./g, "");

                applyNickToPlayer(target.uuid, fakeDisplay, fakeRaw);
            }
            nickPhase = "fake";
            nickTimerTicks = NICK_FAKE_DURATION;
        }
    } else {
        nickTimerTicks--;
    }

    // Скалк
    if (placeTimerTicks <= 0) {
        placeRandomSculk();
        placeTimerTicks = SCULK_PLACE_INTERVAL;
    } else {
        placeTimerTicks--;
    }

    if (clearTimerTicks <= 0) {
        clearPlacedSculks();
        clearTimerTicks = SCULK_CLEAR_INTERVAL;
    } else {
        clearTimerTicks--;
    }

    // Телепорт
    if (!teleporting) {
        const p = Player.getPlayer();
        if (p) {
            const raw = p.getRaw();
            const x = raw.getX();
            const y = raw.getY();
            const z = raw.getZ();

            if (!inRG(x, y, z)) {
                teleportSequence(p);
            }
        }
    } else {
        lockInputs();
    }

    Client.waitTick(1);
}