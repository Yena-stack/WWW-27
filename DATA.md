# Data and interpretation

## Response samples

The diagnostic collection covers 28 countries and regions, 15 shared items and five models. Each country and model supplies 10,000 full-persona response sets. The full survey has 45,036 WVS/EVS respondents. The main evaluation has 36,636 respondents after reserving 200 for calibration and 100 for fine-tuning development in each country.

Survey weights use positive finite W_WEIGHT or gwght values for valid answers within each item and group. Unweighted results give valid responses equal weight. Survey and LLM records come from separate samples. Persona construction used full-survey attribute margins. Some evaluation summaries were inspected during method development. These are same-item comparisons across separate respondents.

## Filtering and release

Each country has 192 group combinations. Positions in a group key indicate age, gender, political orientation and religious identity. Zero means no filter. The categories in order are under 30, 30–49, 50 or older for age, male and female for gender, scores 1–3, 4–7 and 8–10 for politics, and religious, not religious and atheist for religious identity. Selecting a category excludes missing values for that attribute.

The h object contains evaluation and full survey aggregates. Each has w and u keys for weighted and unweighted results. The m array follows the five-model order in the catalog. Item arrays hold valid count, effective count and score probabilities. The public viewer omits distributions below 50 valid responses or an effective count of 30. An omitted distribution does not imply zero probability.

The thesis uses at least 20 valid survey answers, an effective count of at least 12 and at least eight profiles per model for matched aggregate analyses. Its summary tables use all eligible comparisons, including those below the viewer's display thresholds. Estimates for custom filter combinations are exploratory. A null entry in adjusted or adjustedShares means no publishable result.

## Adjusted response distributions

For the weighted main evaluation, adjustedShares stores the average probability of each score in model, item and score order. Each distribution uses the same profiles and valid count as the original model. Repetitions do not increase the sample size. The builder replays the 200 archived parameter selections, fits targets with the reserved calibration sample and applies the original score transitions. It verifies the four mean errors against the archived values before exporting any shares. Each share is rounded to ten decimal places.

The chart, frequency table and descriptive statistics use the average distribution. W₁ in both tables is the mean of the 200 run-level distances, as in the thesis. Averages of the SD and entropy errors also use individual runs. The CSV fields reach_adj_share_1 through reach_adj_share_10 are proportions. The review JSON stores the normalized shares in reachAdjustedDistribution.p. The overview and pinned group contrasts continue to use the unadjusted responses.

## Measures

Equation (5.5) defines the four errors. Normalized W₁ is the mean absolute cumulative difference across the K−1 boundaries. Mean and SD errors divide the absolute gap by K−1. Entropy error divides the absolute gap in bits by log₂ K. The w1 arrays retain unadjusted distances from the main evaluation to avoid rounding item probabilities before computing a distance. The adjusted arrays follow this order and contain mean errors across 200 repetitions. In general, averaging distances differs from taking the distance between averaged distributions. Figure 6.5 shows average score shares. Exported raw differences are model minus survey.

## Experiments

| Thesis reference | Comparison | Human reference |
| --- | --- | --- |
| Tables 6.2–6.4 | Five models, unadjusted, regression and REACH-adj, settings selected in 200 repetitions | Main evaluation |
| Table 6.5 | Unadjusted and 20, 50, 100, 200, 300, 500 or 700 calibration respondents per country | Fixed extended evaluation of 22,636 |
| Figure 6.5 | GPT-OSS-120B on Q197 in China, six age and gender groups | Main evaluation |
| Table 6.6 | Matched generation with 27,984 GPT-OSS-120B and 27,971 DeepSeek V4 Flash profiles | Main evaluation |
| Table 6.7 | Persona conditions, no calibration | Full weighted survey |
| Table 6.8 | Survey estimates, national-only adjustment and REACH-adj | Main evaluation |

The main study selected settings using 20 respondents per country, then refitted using all 200 in each calibration pool. Regression used one fitted mapping. The extended analysis moved another 500 people per country into the larger calibration pool. It kept settings fixed within each repetition and used nested samples. Attribute-level errors average over items, groups within each attribute, attributes and countries. Equal national fit can coexist with different subgroup errors.

## Verification and provenance

The builder checks all survey item codes, survey distributions and effective counts against the archived evaluation references. It checks 4,200 unadjusted national W₁ values across both survey samples and matches group-level results to the archived runs. It compares thesis table values at the precision reported in the thesis. The public files contain aggregate results only. Source survey access conditions still apply.

The confirmed model names and the original run identifiers are linked in [model identity corrections](data/model_identity_corrections.json). Display names take precedence over historical run identifiers.
