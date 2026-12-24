"""Rebuild Gen's independent WebAssembly modules from the adjacent Arena checkout."""
from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import os
import shutil
import subprocess

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'wasm'
DEFAULT = HERE.parents[2] / 'generals-rl'
ENGINE = ['game_init', 'game_board', 'game_players', 'game_observe', 'game_actions', 'game_step']
POLICY = ['packet_size', 'policy_start', 'policy_move', 'policy_end']


def sources(root):
    yield 'engine', [HERE / 'game.cpp', HERE / 'map.cpp'], ENGINE
    base = root / 'baselines' / 'src' / 'generals_baselines'
    for name in ('aggressive', 'defensive', 'expansion', 'random'):
        yield name, [HERE / 'policy.cpp', base / 'builtin' / f'{name}.cpp'], POLICY
    # The registered Anonymous baseline is separate from the offline candidate.
    anonymous = base / 'anonymous' / 'anonymous-v1' / 'anonymous-v1.cpp'
    yield 'anonymous', [HERE / 'policy.cpp', anonymous], POLICY
    for folder in sorted((root / 'heristic').iterdir()):
        # Compare numerically (v10 > v9), skipping candidate and release variants.
        versions = {int(suffix): file for file in folder.glob('policy-v*.cpp')
                    if (suffix := file.stem.removeprefix('policy-v')).isdigit()}
        if versions:
            name = folder.name.rsplit('-', 1)[-1]
            yield name, [HERE / 'policy.cpp', versions[max(versions)]], POLICY


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=DEFAULT)
    parser.add_argument('--jobs', type=int, default=3)
    parser.add_argument('targets', nargs='*', help='engine, policies or individual module names')
    args = parser.parse_args()
    env = args.root / 'env' / 'src' / 'generals'
    modules = list(sources(args.root))
    unknown = set(args.targets) - {m[0] for m in modules} - {'policies'}
    if unknown:
        parser.error(f'No sources for {unknown}')
    OUT.mkdir(exist_ok=True)

    def build(module):
        name, files, exports = module
        if args.targets and name not in args.targets and not ('policies' in args.targets and exports is POLICY):
            return
        output = OUT / (name + '.wasm')
        subprocess.run([os.environ.get('ZIG', 'zig'), 'c++', '-target', 'wasm32-wasi',
                        '-mexec-model=reactor', '-std=c++17', '-O3', '-ffp-contract=off', '-s', '-fno-exceptions',
                        '-fno-rtti', '-Wl,-z,stack-size=2097152',
                        *['-Wl,--export=' + fn for fn in exports],
                        '-I', HERE, '-I', env, '-I', env / 'protocol', *files, '-o', output], check=True)
        output.chmod(0o644)
        print(name, output.stat().st_size, flush=True)

    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        list(pool.map(build, modules))
    if not args.targets or 'anonymous' in args.targets or 'policies' in args.targets:
        base = args.root / 'baselines'
        for file in (base / 'src/generals_baselines/anonymous/anonymous-v1').glob('LICENSE*.txt'):
            shutil.copyfile(file, OUT / file.name)


if __name__ == '__main__':
    main()
