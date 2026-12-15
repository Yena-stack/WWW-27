# REACH Response Explorer

Compare observed survey responses with stored LLM responses. The thesis edition shows the main evaluation sample by default.

## Explore responses

Choose a country, model, survey question and group. In the survey-weighted main evaluation the chart, statistics and percentage table show the human reference alongside the original model responses and the REACH-adjusted distribution. For all five models, switch between Unadjusted and Adjusted. Full-survey and unweighted views show original responses only.

Pin group A to compare it with another group. Copy a view link to save filters or export statistics as CSV. The CSV includes adjusted shares as proportions, with blank cells for unavailable or out-of-scale results. The JSON review record includes the selected filters, results, data fingerprint and review note. The browser keeps notes locally and leaves them out of shared links.

## Evaluate adjustment

The main experiment, the extended sample-size experiment and the matched generation comparison have distinct inputs. Each section identifies the corresponding thesis table or figure. The error CSV preserves the evaluation sample size, model, comparison level and method.

See [Data and interpretation](DATA.md) for scope, suppression and reproducibility.

## Run the site

Open the root index.html or serve this directory locally.

~~~sh
python3 -m http.server 8000 --bind 127.0.0.1
~~~

The GitHub Pages source is the root of the main branch. Asset URLs are relative to the project directory. Country aggregates load on demand. The site uses no generation endpoint, tracking script or API key.

## Regenerate the aggregates

Rebuilding requires authorized access to the original experiment archives and the final thesis sources. Keep both outside the public site. The checked-in catalog supplies survey metadata and the confirmed model order. Use the original trusted archive only. The builder imports its calibration_curve analysis module to reproduce the selected runs.

~~~sh
python3 -m pip install -r tools/requirements.txt
python3 tools/build_data.py --archive /path/to/experiment-output --thesis /path/to/thesis-source
~~~

The builder validates run outputs before writing the catalog, country aggregates and validation/data_checks.json. The source survey records and model profiles are excluded from the release.

To verify the public files offline, run `python3 tools/verify_distributions.py` with NumPy installed. It checks score ranges, reporting thresholds, the data fingerprint, and agreement with the archived China example in the catalog.
