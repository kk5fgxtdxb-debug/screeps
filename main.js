// Screeps AI - Z世代向けドーパミン爆発システム
// Adaptive Load Management - CPU/メモリに応じて機能を動的に制御

const Sentry = require("@sentry/browser");

Sentry.init({
  dsn: "https://a2fb8f53973b3a46d63d378d2160bcb0@o4510911569199104.ingest.us.sentry.io/4511117816037376",
  sendDefaultPii: true,
  integrations: [
    Sentry.browserTracingIntegration(),
    Sentry.replayIntegration(),
  ],
  tracesSampleRate: 0.1,
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
});

const posthog = require('posthog-js');

posthog.init(process.env.POSTHOG_API_KEY, {
  api_host: 'https://us.i.posthog.com',
  defaults: '2026-01-30'
});

Sentry.getCurrentScope().setTag('posthog_session_id', posthog.get_session_id());

const roleHarvester = require('role.harvester');
const roleUpgrader = require('role.upgrader');
const roleBuilder = require('role.builder');
const roleRepairer = require('role.repairer');
const roleExplorer = require('role.explorer');
const roleMedic = require('role.medic');
const roleTransporter = require('role.transporter');
const roleScout = require('role.scout');
const defenseManager = require('defense.manager');
const utilsMemory = require('utils.memory');
const logger = require('utils.logging');
const EmotionSystem = require('utils.emotions');
const memVis = require('memory.visualizer');
const autoTutorial = require('tutorial.auto');
const gamification = require('gamification');
const vfx = require('visual.effects');
const autoEvolution = require('auto.evolution');
const adaptiveSystem = require('system.adaptive');
const dashboard = require('utils.dashboard');

// ⚡ PERFORMANCE OPTIMIZATION: Hoisted configurations and logic functions
// Moving these outside the loop prevents redundant object allocation and function re-definition every tick.
const TARGET_CREEPS_NORMAL = {
    harvester: 2,
    upgrader: 1,
    builder: 1,
    repairer: 1,
};

const TARGET_CREEPS_ADVANCED = {
    harvester: 2,
    upgrader: 2,
    builder: 2,
    repairer: 1,
    transporter: 1,
    scout: 1,
    medic: 1,
    explorer: 1,
};

const BODY_CONFIGS = {
    harvester: [[WORK, WORK, CARRY, MOVE], 300],
    upgrader: [[WORK, WORK, CARRY, MOVE], 300],
    builder: [[WORK, CARRY, CARRY, MOVE], 300],
    repairer: [[WORK, CARRY, MOVE], 200],
    transporter: [[CARRY, CARRY, MOVE, MOVE], 200],
    scout: [[MOVE], 50],
    medic: [[HEAL, MOVE], 300],
    explorer: [[MOVE], 50],
};

/**
 * ⚡ PERFORMANCE OPTIMIZATION: Hoisted creep logic function.
 */
function runCreepLogic(creep, role, isEmotionsEnabled) {
    // 😊 Emotions (NORMAL以上)
    if (isEmotionsEnabled) {
        EmotionSystem.display(creep);
    }

    // Run role logic
    switch (role) {
        case 'harvester':
            roleHarvester.run(creep);
            break;
        case 'upgrader':
            roleUpgrader.run(creep);
            break;
        case 'builder':
            roleBuilder.run(creep);
            break;
        case 'repairer':
            roleRepairer.run(creep);
            break;
        case 'explorer':
            if (adaptiveSystem.isEnabled('advancedRoles')) {
                roleExplorer.run(creep);
            }
            break;
        case 'medic':
            if (adaptiveSystem.isEnabled('advancedRoles')) {
                roleMedic.run(creep);
            }
            break;
        case 'transporter':
            if (adaptiveSystem.isEnabled('advancedRoles')) {
                roleTransporter.run(creep);
            }
            break;
        case 'scout':
            if (adaptiveSystem.isEnabled('advancedRoles')) {
                roleScout.run(creep);
            }
            break;
        default:
            if (adaptiveSystem.isEnabled('logging')) {
                logger.warn('Unknown role: ' + role);
            }
            creep.memory.role = 'harvester';
    }
}

/**
 * ⚡ PERFORMANCE OPTIMIZATION: Hoisted defense logic function.
 */
function runDefenseLogic(room) {
    defenseManager.run(room);
}

function handlePeriodicTasks(systemMode) {
    const isLoggingEnabled = adaptiveSystem.isEnabled('logging');
    const isGamificationEnabled = adaptiveSystem.isEnabled('gamification');
    const isMemoryVisualizerEnabled = adaptiveSystem.isEnabled('memoryVisualizer');
    const isAutoEvolutionEnabled = adaptiveSystem.isEnabled('autoEvolution');

    if (systemMode === adaptiveSystem.MODE.EMERGENCY && Game.time % 100 === 0) {
        adaptiveSystem.emergencyCleanup();
    }

    if (isLoggingEnabled) {
        logger.init();
    }

    if (isGamificationEnabled) {
        gamification.init();
        gamification.updateStreak();
    }

    if (isMemoryVisualizerEnabled) {
        if (Game.time % 20 === 0) {
            memVis.recordSnapshot();
        }
        if (Game.time % 200 === 0) {
            memVis.cleanup();
            utilsMemory.cleanCache();
        }
        if (Game.time % 2000 === 0) {
            memVis.backup();
        }
    }

    if (isGamificationEnabled) {
        if (Game.time % 100 === 0) {
            gamification.checkMilestones();
        }
        gamification.renderDashboard();
    }

    if (isAutoEvolutionEnabled && Game.time % 1000 === 0) {
        autoEvolution.run();
    }
}

function processCreeps(isLoggingEnabled, isEmotionsEnabled) {
    const creepCounts = {};
    for (const creep of Object.values(Game.creeps)) {
        const creep = Game.creeps[name];
        let role = creep.memory.role;

        if (role === undefined || role === null) {
            role = 'harvester';
            creep.memory.role = role;
            if (isLoggingEnabled) {
                logger.warn('Creep ' + name + ' had no role, set to harvester');
            }
        }

        creepCounts[role] = (creepCounts[role] || 0) + 1;

        if (isLoggingEnabled) {
            logger.tryCatch(runCreepLogic, 'creep_' + name, creep, role, isEmotionsEnabled);
        } else {
            try {
                runCreepLogic(creep, role, isEmotionsEnabled);
            } catch (e) {
                Sentry.captureException(e);
                }
        }
    }
    return creepCounts;
}

function handleSpawning(spawn, creepCounts, targetCreeps, isLoggingEnabled) {
    if (spawn.spawning) {
        const spawningCreep = Game.creeps[spawn.spawning.name];
        const role = spawningCreep.memory.role;
        spawn.room.visual.text('🛠️' + role, spawn.pos.x + 1, spawn.pos.y, {
            align: 'left',
            opacity: 0.8,
            stroke: '#000000',
            strokeWidth: 0.05,
        });

        const isVisualEffectsEnabled = adaptiveSystem.isEnabled('visualEffects');
        if (isVisualEffectsEnabled) {
            const progress =
                (spawn.spawning.needTime - spawn.spawning.remainingTime) / spawn.spawning.needTime;
            vfx.progressBar(
                { x: spawn.pos.x, y: spawn.pos.y + 1, roomName: spawn.room.name },
                progress,
                1,
                'SPAWNING'
            );
        }

        if (isVisualEffectsEnabled && Game.time % 5 === 0) {
            vfx.stars(spawn.pos, 5);
        }

        return;
    }

    for (const role in targetCreeps) {
        const current = creepCounts[role] || 0;
        const target = targetCreeps[role];

        if (current < target) {
            const newName = role + '_' + Game.time;
            const body = getBodyForRole(role, spawn.room.energyAvailable);

            if (body.length > 0) {
                const result = spawn.spawnCreep(body, newName, { memory: { role: role } });

                if (result === OK) {
                    if (isLoggingEnabled) {
                        logger.info('Spawning new ' + role + ': ' + newName);
                    }
                    creepCounts[role] = current + 1;

                    const isVisualEffectsEnabled = adaptiveSystem.isEnabled('visualEffects');
                    if (isVisualEffectsEnabled) {
                        vfx.successExplosion(spawn.pos);
                    }
                    if (adaptiveSystem.isEnabled('gamification')) {
                        gamification.addXP(20, 'Spawned ' + role);
                    }

                    break;
                } else if (result !== ERR_NOT_ENOUGH_ENERGY) {
                    if (isLoggingEnabled) {
                        logger.warn('Failed to spawn ' + role + ': ' + result);
                    }
                }
            }
            break;
        }
    }
}

function handleDefenseAndDashboard(isLoggingEnabled, isVisualEffectsEnabled) {
    if (adaptiveSystem.isEnabled('defense')) {
        for (const roomName in Game.rooms) {
            const room = Game.rooms[roomName];
            if (room.controller && room.controller.my) {
                if (isVisualEffectsEnabled) {
                    dashboard.displayVisuals(room);
                }

                if (isLoggingEnabled) {
                    logger.tryCatch(runDefenseLogic, 'defense_' + roomName, room);
                } else {
                    try {
                        runDefenseLogic(room);
                    } catch (e) {
                        Sentry.captureException(e);
                        }
                }
            }
        }
    }
}

function displayStats() {
    const isLoggingEnabled = adaptiveSystem.isEnabled('logging');
    const isEmotionsEnabled = adaptiveSystem.isEnabled('emotions');
    const isGamificationEnabled = adaptiveSystem.isEnabled('gamification');

    ).toUpperCase()
    );
    .length);
    .toFixed(2) +
            '/' +
            Game.cpu.limit +
            ' (Bucket: ' +
            Game.cpu.bucket +
            ')'
    );
    .length / 1024).toFixed(1) + ' KB');

    if (isLoggingEnabled) {
        const logStats = logger.getStats();
        if (logStats.errors > 0) {
            logger.warn('Recent errors: ' + logStats.errors);
        }
    }

    if (isEmotionsEnabled) {
        const emotionStats = EmotionSystem.getStats();
        +
                ', Neutral: ' +
                emotionStats.neutral
        );
    }

    if (isGamificationEnabled) {
        const gm = Memory.gamification;
        if (gm) {
            }
    }
}

module.exports.loop = function () {
    if (!Memory.lastCleanup || Game.time - Memory.lastCleanup > 1500) {
        for (const name in Memory.creeps) {
            if (!Game.creeps[name]) { delete Memory.creeps[name]; }
        }
        Memory.lastCleanup = Game.time;
    }

    try {
        const systemMode = adaptiveSystem.evaluate();
        utilsMemory.cleanMemory();

        if (adaptiveSystem.isEnabled('tutorial') && autoTutorial.isTutorial()) {
            autoTutorial.run();
            autoTutorial.showProgress();
            return;
        }

        handlePeriodicTasks(systemMode);

        const isLoggingEnabled = adaptiveSystem.isEnabled('logging');
        const isVisualEffectsEnabled = adaptiveSystem.isEnabled('visualEffects');
        const isAdvancedRolesEnabled = adaptiveSystem.isEnabled('advancedRoles');
        const isEmotionsEnabled = adaptiveSystem.isEnabled('emotions');

        const targetCreeps = isAdvancedRolesEnabled ? TARGET_CREEPS_ADVANCED : TARGET_CREEPS_NORMAL;

        const creepCounts = processCreeps(isLoggingEnabled, isEmotionsEnabled);

        for (const spawnName in Game.spawns) {
            const spawn = Game.spawns[spawnName];
            handleSpawning(spawn, creepCounts, targetCreeps, isLoggingEnabled);
        }

        if (adaptiveSystem.isEnabled('socialInteractions') && Game.time % 100 === 0) {
            const creeps = Object.values(Game.creeps);
            for (let i = 0; i < creeps.length; i++) {
                for (let j = i + 1; j < creeps.length; j++) {
                    if (Math.random() > 0.7) {
                        EmotionSystem.interact(creeps[i], creeps[j]);
                    }
                }
            }
        }

        handleDefenseAndDashboard(isLoggingEnabled, isVisualEffectsEnabled);

        if (Game.time % 100 === 0) {
            displayStats();
        }
    } catch (e) {
        Sentry.captureException(e);
        if (e.stack) {
            const safeStack = logger.getSafeStack(e.stack);
            }
    }
};

function getBodyForRole(role, energy) {
    const bodyConfig = BODY_CONFIGS[role] || [[MOVE, WORK, CARRY], 200];
    const cost = bodyConfig[1];
    const parts = bodyConfig[0];

    if (energy >= cost) {
        return parts;
    }

    return [MOVE, WORK, CARRY];
}

// ==============================================
// ⌨️ CONSOLE COMMANDS
// ==============================================

// ⚡ Adaptive System
global.adaptive = adaptiveSystem.showDashboard.bind(adaptiveSystem);
global.mode = adaptiveSystem.setMode.bind(adaptiveSystem);

// 😊 Emotion commands
global.e = EmotionSystem.getStats.bind(EmotionSystem);
global.ec = EmotionSystem.checkCreep.bind(EmotionSystem);

// 💾 Memory commands
global.m = memVis.showStats.bind(memVis);
global.mh = memVis.showHistory.bind(memVis);
global.ml = memVis.showLeaderboard.bind(memVis);
global.md = memVis.readDiary.bind(memVis);
global.mm = memVis.showMap.bind(memVis);
global.mc = memVis.cleanup.bind(memVis);
global.mb = memVis.backup.bind(memVis);
global.mr = memVis.restore.bind(memVis);

// 🎮 Tutorial commands
global.t = autoTutorial.showProgress.bind(autoTutorial);
global.ts = autoTutorial.skipIfPossible.bind(autoTutorial);

// ✨ Gamification commands
global.g = gamification.showDashboard.bind(gamification);
global.gr = gamification.reset.bind(gamification);

// 🤖 Auto Evolution commands
global.evo = autoEvolution.showDashboard.bind(autoEvolution);
global.evor = autoEvolution.reset.bind(autoEvolution);

// Helper function
global.help = function () {
    - system dashboard');
    - force mode (0=EMERGENCY, 1=MINIMAL, 2=NORMAL, 3=FULL)');
    - emotion stats');
    - check creep');
    - memory stats');
    - history');
    - leaderboard');
    - cleanup');
    - dashboard');
    - dashboard');
};

if (!Memory.helpShown) {
    Memory.helpShown = true;
    global.help();
}
