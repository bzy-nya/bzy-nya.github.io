function policy(id, label, style, names) {
    return [id, { id, label, style, names: names.split(' ') }];
}

export const policies = new Map([
    policy('aggressive', 'Aggressive', '快攻', 'Blitz Fury Havoc Viper Striker Thunder Savage Warlord Slayer Berserk'),
    policy('expansion', 'Expansion', '拓荒', 'Explorer Pioneer Settler Vista Horizon Frontier Venture Growth Domain Nomad'),
    policy('defensive', 'Defensive', '固守', 'Guardian Bastion Fortress Shield Defender Bulwark Sentinel Warden Keeper Haven'),
    policy('random', 'Random', '随机游走', 'Chaos Gambit Fortune Chance Dice Wildcard Joker Riddle Shuffle Jester'),
    policy('anonymous', 'Anonymous', '侦猎', 'Seeker Hunter Shadow Tracker Ranger Phantom Ghost Lynx Whisper Shade'),
    policy('kestrel', 'Kestrel', '侦察', 'Kite Falcon Hawk Harrier Eagle Osprey Swift Raven Scout Sparrow'),
    policy('razor', 'Razor', '集兵突袭', 'Razor Talon Fang Sabre Katana Dagger Slash Shard Spike Spear'),
    policy('aegis', 'Aegis', '攻守权衡', 'Aegis Anchor Templar Knight Citadel Paladin Rampart Armour Helm Castle'),
    policy('meridian', 'Meridian', '定位远征', 'Atlas Compass Beacon Quest Polar Zenith Vector Voyage Sailor Polaris'),
    policy('parallax', 'Parallax', '侧翼包抄', 'Flanker Prism Mirage Shift Echo Orbit Offset Eclipse Pincer Ambush'),
    policy('tempest', 'Tempest', '节奏压制', 'Storm Gale Typhoon Surge Squall Tempest Cyclone Torrent Monsoon Gust'),
    policy('oracle', 'Oracle', '战局推演', 'Oracle Sage Prophet Vision Mystic Augur Rune Sibyl Seer Delphi'),
    policy('neon', 'Neon', '抢点强攻', 'Neon Flash Photon Pulse Ray Spark Laser Bolt Glint Flare'),
    policy('wait', 'WAIT', '原地等待', 'Sleeper Idle Still Dozer Snooze Statue Sloth Nap Pillow Yawn')
]);

export const colors = ['#e70202', '#2485e7', '#027502', '#027575', '#e37f03', '#db2fd1', '#750275', '#8d0303'];

function pick(array) {
    return array[Math.floor(Math.random() * array.length)];
}

export function createRoster(choices) {
    const fixed = new Set(choices);
    const pool = [...policies.values()].filter(p => p.id !== 'wait' && !fixed.has(p.id));
    const used = new Set();
    return choices.map((id, seat) => {
        const strategy = id ? policies.get(id) : pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
        const aiName = pick(strategy.names.filter(name => !used.has(name)));
        used.add(aiName);
        return {
            id: seat, aiName, color: colors[seat], strategy: strategy.id,
            seed: crypto.getRandomValues(new Uint32Array(1))[0]
        };
    });
}
