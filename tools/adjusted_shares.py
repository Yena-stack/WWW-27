"""Reproduce mean score shares with the archived main-evaluation pipeline."""
import sys
from pathlib import Path

import numpy as np


class AdjustedShares:
    def __init__(self, archive, meta):
        # Use only with the original, trusted analysis code and inputs.
        src = (archive / 'REACH_working_revision_20261018/code').resolve()
        sys.path.insert(0, str(src))
        import calibration_curve as cc
        assert Path(cc.__file__).resolve() == src / 'calibration_curve.py'
        self.cc = cc
        assert list(cc.a.C) == [c['name'] for c in meta['countries']]
        assert list(cc.a.M) == [m['label'] for m in meta['models']]
        assert list(cc.old.TOPICS) == [q['id'] for q in meta['questions']]
        self.selected = [
            np.load(archive / f'REACH_figure3_n200_20261021/data/configurations_m{i}.npy')
            for i in range(len(cc.a.M))
        ]

    def reproduce(self, mi, country, run, reference, original, publishable):
        """Repeat each selected setting as often as it occurred in the 200 runs."""
        cc = self.cc
        settings = self.selected[mi]
        assert settings.shape == (200,) and np.array_equal(run['selected'], settings)
        pool = cc.s.POOL[country]
        assert len(pool['ids']) == 200
        assert not set(pool['ids']).intersection(cc.old.loadhuman(country)['test']['ids'])
        src = cc.s.src(mi, country)
        np.testing.assert_allclose(src['p'], original, atol=1e-10, rtol=0)
        st, _, mapping = cc.s.struct({}, mi, country, pool)
        targets = {}
        prob = np.zeros_like(original)
        errors = np.zeros_like(run['detail_mean'])
        # Same transitions as REACH_figure3_n200_20261021/code/recalculate.py.
        for index, count in zip(*np.unique(settings, return_counts=True)):
            base, level = divmod(int(index), len(cc.s.A))
            alpha = cc.s.A[level]
            if base not in targets:
                targets[base] = cc.target(st, pool, cc.s.BASES[base])
            national, target = targets[base]
            q = (1-alpha)*st['cp'] + alpha*target
            tr = cc.core.transition(st['cp'], q)
            full = np.einsum('gja,gjab->gjb', src['cp'], tr[mapping], optimize=True)
            pred = np.einsum('sg,gja->sja', src['mix'], full, optimize=True)
            np.testing.assert_allclose(pred[0], (1-alpha)*src['p'][0] + alpha*national,
                                       atol=1e-9, rtol=0)
            np.testing.assert_allclose(pred[src['n'] > 0].sum(-1), 1, atol=1e-9, rtol=0)
            assert np.all(np.isfinite(pred)) and np.min(pred) >= -1e-12
            prob += count * pred
            errors += count * cc.old.metrics(pred, reference)
        # Average errors and score shares separately as in Figure 6.5.
        np.testing.assert_allclose((errors / len(settings))[publishable],
                                   run['detail_mean'][publishable], atol=1e-9, rtol=0)
        return np.round(prob / len(settings), 10)
