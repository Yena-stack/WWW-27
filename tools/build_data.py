"""Regenerate the public aggregate explorer from the archived thesis runs and editable tables."""
import argparse
import csv
import hashlib
import itertools
import json
from pathlib import Path
import re

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
VERSION = '2026-12-15'
META = json.loads((DATA / 'catalog.js').read_text().splitlines()[0].split('=', 1)[1].rstrip(';'))
MODELS = [m['label'] for m in META['models']]
TOPICS = [q['id'] for q in META['questions']]
K = np.array([q['maximum'] for q in META['questions']])
SPECS = []
for degree in range(5):
    for dims in itertools.combinations(range(4), degree):
        for values in itertools.product(*(range((3, 2, 3, 3)[d]) for d in dims)):
            SPECS.append(dict(zip(dims, values)))
KEYS = [''.join(str(s.get(i, -1) + 1) for i in range(4)) for s in SPECS]
assert len(set(KEYS)) == 192


def encode(value):
    return json.dumps(value, separators=(',', ':'), ensure_ascii=False, allow_nan=False)


def csv_rows(path):
    with path.open(encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))


def check(x, y, tol=1e-8):
    np.testing.assert_allclose(x, y, atol=tol, rtol=0)


def tables(thesis, archive):
    def lines(name):
        return (thesis / 'tables' / (name+'.tex')).read_text().splitlines()

    def numeric(name, width):
        return [[float(v) for v in row] for line in lines(name) if '&' in line
                and len(row := re.findall(r'0\.\d{3}\b', line)) == width]

    # Keep the same precision as the published tables. Verify stored runs independently.
    result = {}
    base = csv_rows(archive / 'REACH_table3_n200_20261021/data/table3_n200_values.csv')
    methods = ['Unadjusted', 'Regression', 'REACH-adj']
    metrics = ['W1', 'mean', 'SD', 'entropy']
    for idx, (key, level) in enumerate([('country', 'national'), ('subgroup', 'marginal')]):
        main = np.array(numeric('main'+str(idx), 4)).reshape(5, 3, 4)
        for i, model in enumerate(MODELS):
            for j, method in enumerate(methods):
                row, = [r for r in base if (r['model'], r['method'], r['scope']) == (model, method, level)]
                check(main[i, j], [float(row[k]) for k in metrics], .000500001)
        result[key] = main.tolist()

    params = []
    for line in lines('params'):
        if any(model in line for model in MODELS):
            alpha, low, high = map(float, re.findall(r'0\.\d{3}', line))
            counts = list(map(int, re.findall(r'& (\d+) ', line)))
            assert len(counts) == 3 and sum(counts) == 200
            params.append(dict(alpha=alpha, low=low, high=high, counts=counts))
    assert len(params) == 5
    grid = json.loads((archive / 'REACH_multimetric_20261018/provenance/frozen.json').read_text())['candidates']
    assert len(grid) == 369
    for i, setting in enumerate(params):
        selected = np.load(archive / f'REACH_figure3_n200_20261021/data/configurations_m{i}.npy')
        assert len(selected) == 200
        choices = [grid[idx] for idx in selected]
        alpha = [c['alpha'] for c in choices]
        check([np.median(alpha), min(alpha), max(alpha)], [setting[k] for k in ('alpha','low','high')])
        check([sum(c['tau'] == tau for c in choices) for tau in (5,25,100)], setting['counts'])
    result['settings'] = params

    sizes = [0, 20, 50, 100, 200, 300, 500, 700]
    curve = np.array(numeric('sizew', 10)).reshape(len(sizes), 5, 2)
    extended = csv_rows(archive / 'REACH_extended_n_20261019/tables/model_by_sample_size.csv')
    series = {}
    for key, level in [('country', 'national'), ('subgroup', 'single_attribute')]:
        series[key] = []
        for i, model in enumerate(MODELS):
            rows = []
            for n in sizes:
                r, = [x for x in extended if (x['model'], x['scope'], int(x['n'])) == (model, level, n or 20)]
                values = [float(r[k if n else k+'_original']) for k in metrics]
                check(curve[sizes.index(n), i, int(key == 'subgroup')], values[0], .000500001)
                rows.append(dict(n=n, values=values))
            series[key].append(rows)
    result['extended'] = series
    gen = np.array(numeric('gen', 8)).reshape(2, 4, 4, 2)
    runs = csv_rows(archive / 'REACH_diagnostic_generation_20261021/data/generation_summary_n200.csv')
    for i, model in enumerate([MODELS[1], MODELS[3]]):
        for j, method in enumerate(['direct', 'vs', 'voyager', 'reach_adj']):
            for k, level in enumerate(['national', 'marginal']):
                r, = [x for x in runs if (x['model'], x['method'], x['scope']) == (model, method, level)]
                check(gen[i, j, :, k], [float(r[v]) for v in ['w1','abs_mean_gap','abs_sd_gap','abs_entropy_gap']], .000500001)
    result['generation'] = dict(country=gen[:, :, :, 0].tolist(), subgroup=gen[:, :, :, 1].tolist())
    no_persona, = numeric('persona', 2)
    result['persona'] = [[no_persona[0], None, no_persona[1], None]] + numeric('persona', 4)
    assert len(result['persona']) == 5
    for level, scope in enumerate(['national','subgroup']):
        rows = csv_rows(archive / f'REACH_working_revision_20261018/results_data/persona_{scope}.csv')
        for idx, cond in enumerate(['naive','country','basic','extended','full']):
            for mi, label in enumerate(['gpt','deepseek']):
                val = result['persona'][idx][mi*2+level]
                raw = [float(r['w1']) for r in rows if r['model']==label and r['condition']==cond]
                if val is None:
                    assert not raw
                else:
                    check([val], raw, .000500001)
    direct = (thesis / 'chapters/chapter-6.tex').read_text().split('Observed survey shares &', 1)[1]
    survey = [[float(v) for v in re.findall(r'\.\d{4}\b', line)] for line in direct.splitlines()[:9]]
    assert list(map(len, survey)) == [3]*4 + [5]*5
    for i in range(5):
        check(survey[4+i][0], result['country'][i][2][0], .000501)
        check(survey[4+i][2], result['subgroup'][i][2][0], .000501)
    result['survey'] = survey
    return result


def aggregate(groups, y, weights):
    """Tabulate valid answers once for each unique cell, then sum matching cells."""
    labels, inverse = np.unique(groups, axis=0, return_inverse=True)
    valid = np.isfinite(y) & (y >= 1) & (y <= K) & (y == np.floor(y))
    valid &= (np.isfinite(weights) & (weights > 0))[:, None]
    ii, jj = np.where(valid)
    rows = inverse.ravel()[ii] * len(K) + jj
    bins = rows * 10 + y[ii, jj].astype(int) - 1
    size = len(labels)*len(K)
    counts = np.bincount(bins, weights=weights[ii], minlength=size*10).reshape(-1, 15, 10)
    n = np.bincount(rows, minlength=size).reshape(-1, 15)
    squared = np.bincount(rows, weights=weights[ii]**2, minlength=size).reshape(-1, 15)
    out = []
    for spec in SPECS:
        use = np.ones(len(labels), bool)
        for d, value in spec.items():
            use &= labels[:, d] == value
        hist = counts[use].sum(0)
        mass = hist.sum(1)
        sw2 = squared[use].sum(0)
        p = np.divide(hist, mass[:, None], out=np.zeros_like(hist), where=mass[:, None] > 0)
        eff = np.divide(mass**2, sw2, out=np.zeros_like(mass), where=sw2 > 0)
        out.append((p, n[use].sum(0), eff))
    return tuple(map(np.stack, zip(*out)))


def publish(stats, idx):
    p, n, eff = (a[idx] for a in stats)
    return [[int(n[j]), round(float(eff[j]), 4)] +
            (np.round(p[j, :k], 10).tolist() if n[j] >= META['minimumN'] and
             eff[j] >= META['minimumEffectiveN'] else []) for j, k in enumerate(K)]


def normalized_errors(model, human):
    """Equation (5.5), vectorized over group and question."""
    def measures(p):
        scores = np.arange(1, 11)
        mean = (p*scores).sum(-1)
        sd = np.sqrt((p*(scores-mean[..., None])**2).sum(-1))
        entropy = -(p*np.log2(np.maximum(p, 1e-300))).sum(-1)
        return mean, sd, entropy
    w1 = np.abs((model-human).cumsum(-1)[..., :-1]).sum(-1)/(K-1)
    mu, sigma, h = measures(model)
    ref_mu, ref_sigma, ref_h = measures(human)
    return np.stack([w1, abs(mu-ref_mu)/(K-1), abs(sigma-ref_sigma)/(K-1),
                     abs(h-ref_h)/np.log2(K)], axis=-1)


def main(archive, thesis):
    from adjusted_shares import AdjustedShares
    shares = AdjustedShares(archive, META)
    followup = tables(thesis, archive)
    full = csv_rows(archive / 'REACH_working_revision_20261018/results_data/figure2_all_country_item_values.csv')
    held = csv_rows(archive / 'REACH_figure3_n200_20261021/data/country_item_model_metrics.csv')
    targets = [{(r['country'],r['model'],r['topic']):float(r['w1_norm']) for r in full},
               {(r['country'],r['model'],r['topic']):float(r['W1']) for r in held
                if r['scope']=='national' and r['method']=='Unadjusted'}]
    assert [len(t) for t in targets] == [2100, 2100]
    figure = csv_rows(archive / 'REACH_figure5_n200_20261021/tables/Figure5_n200_distributions.csv')
    checks = dict(fullSurvey=0, evaluation=0, filters=0, eligibleSingle=0, eligibleFour=0,
                  figure65Groups=0, nationalW1Checks=0)
    assert [q['wvs']+' & '+q['evs'] for q in META['questions']] == [
        ' & '.join(line.replace(chr(92)+'_', '_').split(' & ')[:2])
        for line in (thesis/'tables/codes.tex').read_text().splitlines() if line.startswith('Q')]
    checks['reportableBeforeAfter'] = 0
    checks['verifiedAdjustedDistributions'] = 0
    national, single = [], []
    files = {}
    for ci, country in enumerate(META['countries']):
        name = country['name']
        slug = name.replace(' ', '_')
        human = {}
        with np.load(archive / 'calibration_pilot_20261008/inputs' / (slug+'.npz')) as h:
            for key, splits in [('evaluation', ['test']), ('full', ['test','validation','calibration'])]:
                g, y, w = [np.concatenate([h[split+'_'+col] for split in splits]) for col in ['groups','y','weights']]
                assert len(g) == country['n'] - (300 if key == 'evaluation' else 0)
                checks['evaluation' if key == 'evaluation' else 'fullSurvey'] += len(g)
                human[key] = dict(w=aggregate(g, y, w), u=aggregate(g, y, np.ones(len(g))))
        models = []
        for mi, model in enumerate(MODELS):
            with np.load(archive / 'REACH_expanded_20261015/cache' / f'{mi}_{slug}.npz') as m:
                assert len(m['groups']) == 10000
                model_stats = aggregate(m['groups'], m['y'], np.ones(10000))
            models.append(model_stats)
            for sample, target in zip(['full','evaluation'], targets):
                diff = model_stats[0][0] - human[sample]['w'][0][0]
                w1 = np.abs(np.cumsum(diff, axis=1)).sum(1)/(K-1)
                check(w1,[target[name,model,topic] for topic in TOPICS])
                checks['nationalW1Checks'] += 15
        with np.load(archive / 'REACH_granular_20261016/cache' / f'reference_{slug}.npz') as ref:
            for a, key in zip(human['evaluation']['w'], ['p', 'n', 'ess']):
                check(a, ref[key])
            for mi, vals in enumerate(models):
                check(vals[1], np.repeat(ref['source_n'][mi, :, None], 15, axis=1))
            checks['eligibleSingle'] += int(ref['eligible'][1:12].sum())
            checks['eligibleFour'] += int(ref['eligible'][-54:].sum())
            eligible = ref['eligible']
        # Only export averaged errors for publicly reportable cells. Never use the
        # distance between mean distributions as a substitute for mean distance.
        adjusted, valid, national_row, single_row = [], [], [], []
        baseline_w1 = []
        distributions = []
        hp, hn, he = human['evaluation']['w']
        for mi, (mp,mn,me) in enumerate(models):
            with np.load(archive / f'REACH_figure3_n200_20261021/data/n200_m{mi}_c{ci:02}.npz') as run:
                check(hn, run['evaluation_n'])
                assert np.array_equal(eligible, run['eligible'])
                before = normalized_errors(mp,hp)
                check(before[eligible], run['initial'][eligible], 1e-7)
                after = run['detail_mean']
                ok = (eligible & (hn>=META['minimumN']) & (he>=META['minimumEffectiveN']) &
                      (mn>=META['minimumN']) & (me>=META['minimumEffectiveN']))
                assert np.isfinite(after[ok]).all()
                distributions.append(shares.reproduce(mi, name, run, hp, mp, ok))
                checks['verifiedAdjustedDistributions'] += int(ok.sum())
                valid.append(ok)
                # Preserve the original distance, including values on a rounding boundary.
                baseline_w1.append(run['initial'][...,0])
                adjusted.append(after)
                checks['reportableBeforeAfter'] += int(ok.sum())
                national_row.append(after[0].mean(0))
                attribute_means = []
                for dim in range(4):
                    means = [after[i][eligible[i]].mean(0) for i,spec in enumerate(SPECS)
                             if len(spec)==1 and dim in spec and eligible[i].any()]
                    if means:
                        attribute_means.append(np.mean(means,axis=0))
                single_row.append(np.mean(attribute_means,axis=0))
        national.append(national_row)
        single.append(single_row)
        payload = {}
        for i, code in enumerate(KEYS):
            payload[code] = {
                'h': {key:{weight:publish(stats, i) for weight,stats in by_weight.items()}
                      for key,by_weight in human.items()},
                'm':[publish(m, i) for m in models],
                'w1':[[float(a[i,j]) if ok[i,j] else None for j in range(15)]
                      for a,ok in zip(baseline_w1,valid)],
                'adjusted':[[a[i,j].tolist() if ok[i,j] else None for j in range(15)]
                            for a,ok in zip(adjusted,valid)],
                'adjustedShares':[[p[i,j,:k].tolist() if ok[i,j] else None
                                   for j,k in enumerate(K)] for p,ok in zip(distributions,valid)]}
            checks['filters'] += 1
        # Cross-check against independently saved Figure 6.5 probabilities.
        if name == 'China':
            j = TOPICS.index('monitor_emails')
            case = {}
            for idx in range(12,18):
                subset = [r for r in figure if r['country']==name and int(r['group_index'])==idx]
                def probs(key):
                    return [float(r['probability']) for r in sorted(subset, key=lambda v:int(v['score']))
                            if r['distribution']==key]
                a = payload[KEYS[idx]]
                check(a['h']['evaluation']['w'][j][2:], probs('Human survey'))
                check(a['m'][1][j][2:], probs('Unadjusted LLM'))
                p = probs('REACH-adj')
                assert len(p) == 4
                check(sum(p), 1)
                check(a['adjustedShares'][1][j], p, 1e-9)
                case[KEYS[idx]] = p
                checks['figure65Groups'] += 1
            followup['china'] = case
        files[country['file']+'.js'] = ('window.REACH_COUNTRIES=window.REACH_COUNTRIES||{};'
            f'window.REACH_COUNTRIES[{encode(name)}]={encode(payload)};\n')
        print(name, 'verified', flush=True)
    assert checks['fullSurvey'] == 45036 and checks['evaluation'] == 36636
    assert checks['eligibleSingle'] == 4451 and checks['nationalW1Checks'] == 4200
    assert checks['verifiedAdjustedDistributions'] == checks['reportableBeforeAfter'] == 158765
    for key, rows in [('country',national),('subgroup',single)]:
        check(np.mean(rows,axis=0), np.array(followup[key])[:,2,:], .000500001)
    META.update(version=VERSION, evaluationN=checks['evaluation'])
    META.pop('fingerprint', None)
    digest = hashlib.sha256(encode([META,followup]).encode())
    for filename, data in sorted(files.items()):
        digest.update(data.encode())
        (DATA / filename).write_text(data)
    META['fingerprint'] = digest.hexdigest()
    (DATA / 'catalog.js').write_text('window.REACH_META='+encode(META)+';\nwindow.REACH_FOLLOWUP='+encode(followup)+';\n')
    checks.update(version=VERSION, fingerprint=META['fingerprint'])
    (ROOT / 'validation/data_checks.json').write_text(json.dumps(checks, indent=2)+'\n')
    print(checks)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--archive', type=Path, required=True)
    parser.add_argument('--thesis', type=Path, required=True)
    args = parser.parse_args()
    main(args.archive, args.thesis)
