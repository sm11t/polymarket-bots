"""Stage 4: label wallets as bot / human with weak labels + Spark MLlib.

Usage:
    python src/classify.py
    python src/classify.py --dev      # loose seed rules so the 6-hour sample has seeds

There is no ground truth for "this wallet is a bot". So:

1. Seed labels from rules that only an extreme wallet can meet.
     bot seed:   >= 1,000 fills, >= 3 busy days (10+ fills), on at least half
                 of its busy days it traded in 20+ of the 24 UTC hours, and a
                 median gap of <= 60 s between the blocks it trades in.
     human seed: >= 20 fills over >= 3 days, never active in more than 14
                 hours of any UTC day (it sleeps), median gap >= 5 minutes.
   Fills per block are NOT used: one market order that sweeps ten resting
   orders gives a person ten fills in one block too.
2. Train a GBT classifier on the seeds (humans down-sampled to 5x bots).
   Model A uses every feature. Model B drops the features the seed rules were
   built from (and their near-copies). If B still separates the seeds, bots
   differ from humans in ways the rules never looked at (sizes, maker share,
   price mix, two-sided quoting), so the labels describe a real behaviour type.
3. Score every wallet with >= 20 fills with model B (two views: timing rules
   make the labels, behaviour features make the prediction). p >= 0.8 -> bot,
   p <= 0.2 -> human, else uncertain. Wallets with < 20 fills -> casual
   (counted with humans in two-way comparisons, reported separately too).

Output: data/processed/wallet_scores, models/gbt_bot_classifier, and
data/processed/results/classifier_metrics.json
"""
import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from config import MODELS, RESULTS, WALLET_FEATURES, WALLET_SCORES, spark  # noqa: E402
from pyspark.ml import Pipeline  # noqa: E402
from pyspark.ml.classification import GBTClassifier  # noqa: E402
from pyspark.ml.evaluation import BinaryClassificationEvaluator  # noqa: E402
from pyspark.ml.feature import VectorAssembler  # noqa: E402
from pyspark.ml.functions import vector_to_array  # noqa: E402
from pyspark.ml.tuning import CrossValidator, ParamGridBuilder  # noqa: E402
from pyspark.sql import functions as F  # noqa: E402

MIN_FILLS = 20

# raw activity counts (fills, fills per day, months) are left out on purpose:
# the seed rules use fill counts, so a model given them would just learn
# "many fills = bot" and call every busy human a bot.
ALL_FEATURES = [
    "log_usd_mean", "log_usd_median", "usd_cv", "maker_share", "buy_share",
    "extreme_price_share", "mid_price_share", "sub_dollar_share", "weekend_share",
    "log_markets_per_day", "window_coverage", "multi_fill_block_share",
    "fills_per_active_block", "max_fills_per_block", "hour_entropy", "active_hours",
    "longest_quiet_hours", "log_gap_median", "log_gap_p10", "gap_le2s_share",
    "allday_share", "avg_hours_busy_day", "max_hours_per_day",
    "two_sided_market_share", "both_tokens_market_share",
]
# what the seed rules look at, plus features that are nearly the same thing
RULE_FEATURES = {"allday_share", "avg_hours_busy_day", "max_hours_per_day", "active_hours",
                 "longest_quiet_hours", "hour_entropy", "window_coverage",
                 "log_gap_median", "log_gap_p10", "gap_le2s_share"}
BEHAVIOUR_FEATURES = [f for f in ALL_FEATURES if f not in RULE_FEATURES]


def prepare(f):
    L = lambda c: F.log1p(F.greatest(F.col(c).cast("double"), F.lit(0.0)))  # noqa: E731
    return (f.withColumn("log_fills", L("n_fills"))
             .withColumn("log_usd_mean", L("usd_mean"))
             .withColumn("log_usd_median", L("usd_median"))
             .withColumn("log_markets_per_day", L("markets_per_day"))
             .withColumn("log_fills_per_day", L("fills_per_day"))
             .withColumn("log_gap_median", L("gap_median_s"))
             .withColumn("log_gap_p10", L("gap_p10_s"))
             .fillna(0.0, subset=ALL_FEATURES)
             .fillna(86400.0, subset=["gap_median_s", "gap_p10_s"]))


def seed_labels(f, dev=False):
    days = 0 if dev else 3
    bot = ((F.col("n_fills") >= (300 if dev else 1000)) & (F.col("busy_days") >= (0 if dev else 3))
           & (F.coalesce("allday_share", F.lit(0.0)) >= (0.0 if dev else 0.5))
           & (F.col("gap_median_s") <= 60))
    human = ((F.col("n_fills") >= MIN_FILLS) & (F.col("span_days") >= days)
             & (F.col("max_hours_per_day") <= 14) & (F.col("gap_median_s") >= (60 if dev else 300)))
    return f.withColumn("seed", F.when(bot, 1.0).when(human, 0.0))


def fit(train, features, name):
    asm = VectorAssembler(inputCols=features, outputCol="features")
    gbt = GBTClassifier(labelCol="seed", featuresCol="features", seed=7, maxIter=60)
    grid = ParamGridBuilder().addGrid(gbt.maxDepth, [3, 5]).addGrid(gbt.stepSize, [0.1, 0.2]).build()
    ev = BinaryClassificationEvaluator(labelCol="seed", metricName="areaUnderROC")
    cv = CrossValidator(estimator=Pipeline(stages=[asm, gbt]), estimatorParamMaps=grid,
                        evaluator=ev, numFolds=3, parallelism=4, seed=7)
    t = time.time()
    model = cv.fit(train)
    print(f"  {name}: cv auc={max(model.avgMetrics):.4f} in {time.time() - t:.0f}s", flush=True)
    return model.bestModel, ev


def build(dev=False):
    s = spark("classify")
    f = prepare(s.read.parquet(str(WALLET_FEATURES)))
    f = seed_labels(f, dev).cache()
    active = f.where(F.col("n_fills") >= MIN_FILLS)

    seeds = active.where(F.col("seed").isNotNull())
    n_bot = seeds.where("seed = 1").count()
    n_hum = seeds.where("seed = 0").count()
    frac = min(1.0, 5.0 * n_bot / max(n_hum, 1))
    balanced = seeds.where("seed = 1").unionByName(seeds.where("seed = 0").sample(False, frac, seed=7))
    train, test = balanced.randomSplit([0.8, 0.2], seed=7)
    train = train.cache()
    print(f"seeds: {n_bot:,} bot, {n_hum:,} human (humans sampled at {frac:.3f})")

    metrics = {"seed_bot": n_bot, "seed_human": n_hum, "human_sample_fraction": frac}
    models = {}
    for name, feats in [("A_all_features", ALL_FEATURES), ("B_behaviour_only", BEHAVIOUR_FEATURES)]:
        model, ev = fit(train, feats, name)
        pred = model.transform(test)
        auc = ev.evaluate(pred)
        pr = BinaryClassificationEvaluator(labelCol="seed", metricName="areaUnderPR").evaluate(pred)
        acc = pred.select(F.avg((F.col("prediction") == F.col("seed")).cast("int"))).first()[0]
        gbt = model.stages[-1]
        imp = sorted(zip(feats, gbt.featureImportances.toArray().tolist()), key=lambda x: -x[1])
        metrics[name] = {"test_auc": auc, "test_pr_auc": pr, "test_accuracy": acc,
                         "max_depth": gbt.getMaxDepth(), "step_size": gbt.getStepSize(),
                         "importances": imp[:12], "n_features": len(feats)}
        print(f"  {name}: test auc={auc:.4f} pr_auc={pr:.4f} acc={acc:.4f}")
        models[name] = model
    # model B scores everyone: it never saw the timing features the seed labels
    # came from, so it cannot just copy the rules (model A mostly does)
    models["B_behaviour_only"].write().overwrite().save(str(MODELS / "gbt_bot_classifier"))
    p1 = vector_to_array("probability")[1]
    scored = models["B_behaviour_only"].transform(active).withColumn("p_bot", p1)
    rules = models["A_all_features"].transform(active.select("wallet_id", *ALL_FEATURES)) \
        .select("wallet_id", p1.alias("p_bot_rules"))
    scored = scored.join(rules, "wallet_id", "left")

    cls = (F.when(F.col("p_bot") >= 0.8, "bot").when(F.col("p_bot") <= 0.2, "human").otherwise("uncertain"))
    keep = ["wallet_id", "n_fills", "usd_total", "maker_share", "n_markets", "active_hours",
            "longest_quiet_hours", "gap_median_s", "max_fills_per_block", "two_sided_market_share",
            "allday_share", "max_hours_per_day", "markets_per_day",
            "span_days", "seed", "p_bot", "p_bot_rules"]
    scored = scored.select(*keep).withColumn("cls", cls)
    casual = (f.where(F.col("n_fills") < MIN_FILLS)
              .select(*[c for c in keep if c not in ("p_bot", "p_bot_rules")])
              .withColumn("p_bot", F.lit(None).cast("double"))
              .withColumn("p_bot_rules", F.lit(None).cast("double"))
              .withColumn("cls", F.lit("casual")))
    scored.unionByName(casual).write.mode("overwrite").parquet(str(WALLET_SCORES))

    out = s.read.parquet(str(WALLET_SCORES))
    summary = (out.groupBy("cls").agg(F.count("*").alias("wallets"), F.sum("n_fills").alias("fills"),
                                      F.sum("usd_total").alias("usd")).toPandas())
    print(summary.to_string(index=False))
    metrics["class_summary"] = summary.to_dict(orient="records")
    # how many bots at other cut-offs
    sens = []
    for cut in [0.5, 0.7, 0.8, 0.9, 0.95]:
        r = out.where(F.col("p_bot").isNotNull()).select(
            F.sum((F.col("p_bot") >= cut).cast("int")).alias("wallets"),
            F.sum(F.when(F.col("p_bot") >= cut, F.col("usd_total")).otherwise(0)).alias("usd")).first()
        sens.append({"cutoff": cut, "bot_wallets": r["wallets"], "bot_usd": r["usd"]})
    metrics["cutoff_sensitivity"] = sens
    agree = out.where(F.col("p_bot").isNotNull()).select(
        F.avg(((F.col("p_bot") >= 0.5) == (F.col("p_bot_rules") >= 0.5)).cast("int"))).first()[0]
    metrics["model_A_B_agreement"] = agree
    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / "classifier_metrics.json").write_text(json.dumps(metrics, indent=2, default=float))
    print(json.dumps({k: v for k, v in metrics.items() if k != "class_summary"}, indent=1, default=float)[:3000])


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--dev", action="store_true")
    build(ap.parse_args().dev)
