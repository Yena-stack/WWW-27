"""Check all published score shares, including withheld comparisons, offline."""
import hashlib
import json
from pathlib import Path

from build_data import DATA, KEYS, K, META, ROOT, encode


def verify():
    _, line = (DATA / 'catalog.js').read_text().splitlines()
    followup = json.loads(line.split('=', 1)[1].rstrip(';'))
    counts = {'published': 0, 'withheld': 0, 'chinaGroups': 0}
    digest = hashlib.sha256(encode([
        {k: v for k, v in META.items() if k != 'fingerprint'}, followup
    ]).encode())
    for country in sorted(META['countries'], key=lambda x: x['file']+'.js'):
        name = country['name']
        raw = (DATA / (country['file']+'.js')).read_text()
        digest.update(raw.encode())
        assert raw.startswith('window.REACH_COUNTRIES=window.REACH_COUNTRIES||{};'
                              f'window.REACH_COUNTRIES[{encode(name)}]=')
        cells = json.loads(raw.split(']=', 1)[1].strip().rstrip(';'))
        assert list(cells) == KEYS
        for key, cell in cells.items():
            assert len(cell['adjustedShares']) == len(META['models'])
            for i, items in enumerate(cell['adjustedShares']):
                assert len(items) == len(K)
                for j, p in enumerate(items):
                    err = cell['adjusted'][i][j]
                    assert (p is None) == (err is None) == (cell['w1'][i][j] is None)
                    if p is None:
                        counts['withheld'] += 1
                        continue
                    h, m = cell['h']['evaluation']['w'][j], cell['m'][i][j]
                    assert all(len(v) == K[j]+2 and v[0] >= META['minimumN']
                               and v[1] >= META['minimumEffectiveN'] for v in (h, m))
                    assert len(p) == K[j] and all(0 <= x <= 1 for x in p)
                    assert abs(sum(p)-1) < 1e-9
                    # Convexity bounds W1 of the mean by mean per-run W1.
                    cumulative = distance = 0
                    for target, reference in zip(p[:-1], h[2:-1]):
                        cumulative += target - reference
                        distance += abs(cumulative)
                    assert distance/(len(p)-1) <= err[0] + 1e-9
                    if (name == 'China' and i == 1 and key in followup['china']
                            and META['questions'][j]['id'] == 'monitor_emails'):
                        assert all(abs(a-b)<1e-9 for a,b in zip(p,followup['china'][key]))
                        counts['chinaGroups'] += 1
                    counts['published'] += 1
    assert digest.hexdigest() == META['fingerprint']
    checks = json.loads((ROOT / 'validation/data_checks.json').read_text())
    assert counts['published'] == checks['verifiedAdjustedDistributions']
    assert counts['chinaGroups'] == checks['figure65Groups']
    return counts


if __name__ == '__main__':
    print(verify())
