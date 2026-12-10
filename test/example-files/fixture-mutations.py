#!/usr/bin/env python3
"""Reproducible GeoPackage fixture mutations for the post-intervention specs.

A GeoPackage (.gpkg) is a SQLite database, so these mutations are applied with
Python's stdlib ``sqlite3`` — no GDAL/ogr required. They set the "Retention
Category" attribute on individual features to exercise the BMD-531/534
post-intervention retention rules:

  - Area habitat "Lost"            -> backend maps to Created (kept, displayed)
  - Hedgerow/watercourse/tree Lost -> backend excludes at import (never shown)
  - Missing / unrecognised value   -> upload rejected (/error-file)

Legacy fixtures, plus the BMD-1109 watercourse tolerance cuts (see
build_bmd1109_watercourse_tolerance_fixtures), which are BNG Service template
files kept beside their harness sources in this folder. The fixtures in
service-template/ are copies of the harness's corpus, never edited here: see
service-template/README.md.

GOTCHA — RTree spatial-index triggers:
  gpkg feature tables carry ``rtree_<table>_<geom>_*`` triggers whose bodies
  call GDAL spatial functions (``ST_IsEmpty``, ``ST_MinX`` …) that plain
  sqlite3 does not provide. They fire on UPDATE and abort the write with
  "no such function: ST_IsEmpty". Because we only change an attribute (never
  geometry), the spatial index stays correct — so we drop those triggers, run
  the UPDATE, then recreate them verbatim from ``sqlite_master``.

Idempotent: re-running regenerates the tree fixture from its source and re-applies
the (already-committed) mixed-fixture change as a no-op.

Usage:
    python3 test/example-files/fixture-mutations.py
"""

import shutil
import sqlite3
from pathlib import Path

EX = Path(__file__).resolve().parent


def update_attr(con, table, set_clause, params):
    """UPDATE an attribute column, safely stepping around gpkg RTree triggers."""
    cur = con.cursor()
    triggers = cur.execute(
        "SELECT name, sql FROM sqlite_master "
        "WHERE type='trigger' AND tbl_name=? AND name LIKE 'rtree\\_%' ESCAPE '\\'",
        (table,),
    ).fetchall()
    for name, _ in triggers:
        cur.execute(f'DROP TRIGGER "{name}"')
    cur.execute(f'UPDATE "{table}" SET {set_clause}', params)
    for _, ddl in triggers:
        cur.execute(ddl)
    return cur.rowcount


def recut_mixed_fixture():
    """`mixed complete and incomplete.gpkg`: Lost hedgerows + Lost river.

    Areas are left untouched (H1 Retained with blank proposed columns -> Complete
    via the baseline side; H2/H3 Enhanced with blank proposed columns ->
    Incomplete). The hedgerows (H1/H2) and river (R1) are set to Lost so the
    backend excludes them at import — which also makes the file pass the strict
    retention schema (its original blank / "Null" linear values were rejected).

    Used by post-intervention-habitat-{details,list}.spec.js.
    """
    path = EX / "Post-intervention - mixed complete and incomplete.gpkg"
    con = sqlite3.connect(path)
    try:
        update_attr(
            con, "Hedgerows",
            '"Retention Category"=? WHERE "Parcel Ref" IN (?, ?)',
            ("Lost", "H1", "H2"),
        )
        update_attr(
            con, "Rivers",
            '"Retention Category"=? WHERE "Parcel Ref"=?',
            ("Lost", "R1"),
        )
        con.commit()
        _report(con, "mixed", [
            ("Habitats", "Parcel Ref"),
            ("Hedgerows", "Parcel Ref"),
            ("Rivers", "Parcel Ref"),
        ])
    finally:
        con.close()


def build_lost_tree_fixture():
    """`trees with a lost tree.gpkg`: copy of complete-with-trees, T007 -> Lost.

    T005/T006 stay Retained (listed); T007 becomes Lost so the backend drops it
    at import. Regenerated fresh from the source fixture on every run.

    Used by post-intervention-habitat-list.spec.js (lost tree exclusion).
    """
    src = EX / "Post-intervention - complete with trees.gpkg"
    dst = EX / "Post-intervention - trees with a lost tree.gpkg"
    shutil.copyfile(src, dst)
    con = sqlite3.connect(dst)
    try:
        update_attr(
            con, "Urban Trees",
            '"Retention Category"=? WHERE "Tree Ref"=?',
            ("Lost", "T007"),
        )
        con.commit()
        _report(con, "trees with a lost tree", [("Urban Trees", "Tree Ref")])
    finally:
        con.close()


def build_distinctiveness_fixture():
    """`habitat distinctiveness out of scope.gpkg`: copy of complete, H1 -> V.High.

    The distinctiveness check keys on "<Broad Habitat Type> - <Habitat Type>" and
    reads the *Proposed* columns for a post-intervention file, so H1's proposed
    pair is retargeted at "Grassland - Lowland meadows" (V.High in the engine's
    DISTINCTIVENESS_CATEGORIES). Every other parcel keeps the source fixture's
    placeholder type strings, which resolve to no band at all — so the file trips
    exactly one visible error and renders the BMD-405 single-error page.

    Used by upload-post-intervention.spec.js (distinctiveness rejection).
    """
    src = EX / "Post-intervention - complete.gpkg"
    dst = EX / "Post-intervention - habitat distinctiveness out of scope.gpkg"
    shutil.copyfile(src, dst)
    con = sqlite3.connect(dst)
    try:
        update_attr(
            con, "Habitats",
            '"Proposed Broad Habitat Type"=?, "Proposed Habitat Type"=? '
            'WHERE "Parcel Ref"=?',
            ("Grassland", "Lowland meadows", "H1"),
        )
        con.commit()
        print("\nhabitat distinctiveness out of scope:")
        for row in con.execute(
            'SELECT "Parcel Ref", "Proposed Broad Habitat Type", '
            '"Proposed Habitat Type" FROM "Habitats" WHERE "Parcel Ref"=?',
            ("H1",),
        ):
            print(f"  Habitats: {row}")
    finally:
        con.close()


def build_distinctiveness_and_missing_ref_fixture():
    """`habitat distinctiveness out of scope and missing habitat ref.gpkg`.

    Copy of the distinctiveness fixture above with H2-1's Parcel Ref set to SQL
    NULL, as `missing habitat ref.gpkg` has it. Both are data-quality checks, so
    the backend reports HABITAT_REF_MISSING beside the distinctiveness error and
    the page renders the multi-error list, where the blank ref is a heading with
    no rows under it (BMD-1086 AC7).

    Used by upload-post-intervention.spec.js (content validation errors).
    """
    src = EX / "Post-intervention - habitat distinctiveness out of scope.gpkg"
    dst = EX / (
        "Post-intervention - habitat distinctiveness out of scope and missing"
        " habitat ref.gpkg"
    )
    shutil.copyfile(src, dst)
    con = sqlite3.connect(dst)
    try:
        update_attr(
            con, "Habitats", '"Parcel Ref"=NULL WHERE "Parcel Ref"=?', ("H2-1",)
        )
        con.commit()
        print("\nhabitat distinctiveness out of scope and missing habitat ref:")
        for row in con.execute(
            'SELECT fid, "Parcel Ref", "Proposed Habitat Type" FROM "Habitats" '
            'WHERE "Parcel Ref" IS NULL OR "Parcel Ref"=?',
            ("H1",),
        ):
            print(f"  Habitats: {row}")
    finally:
        con.close()


def build_created_area_fixture():
    """`created area habitat.gpkg`: copy of complete, H2-7 -> genuinely Created.

    No shipped fixture — here or in the harness — has an area habitat whose
    GPKG "Retention Category" is literally "Created": every post-intervention
    file carries only Retained / Enhanced / Lost, and the backend *maps* a Lost
    area to Created at import. A Lost-sourced Created habitat still carries its
    baseline attributes, so it cannot exercise BMD-736's precondition
    ("Intervention type for the habitat is Created") faithfully. The harness's
    real-world bng-500 pairs do have genuine Created parcels but none of them
    clears the Beta validator (out-of-scope High distinctiveness, and their
    post-intervention habitat polygons do not tile the redline boundary).

    So H2-7 is recut here to match what a real created parcel looks like:
    Retention Category "Created" with every Baseline* attribute cleared, its
    proposed side (Lakes / Ponds (non-priority habitat), Good, Medium) left
    intact so units still calculate. Geometry is untouched, so the file still
    satisfies the area-sum-equals-redline rule.

    Used by the BMD-736 AC validation evidence spec.
    """
    src = EX / "Post-intervention - complete.gpkg"
    dst = EX / "Post-intervention - created area habitat.gpkg"
    shutil.copyfile(src, dst)
    con = sqlite3.connect(dst)
    try:
        update_attr(
            con, "Habitats",
            '"Retention Category"=?, '
            '"Baseline Broad Habitat Type"=NULL, '
            '"Baseline Habitat Type"=NULL, '
            '"Baseline Condition"=NULL, '
            '"Baseline Distinctiveness"=NULL, '
            '"Baseline Strategic Significance"=NULL '
            'WHERE "Parcel Ref"=?',
            ("Created", "H2-7"),
        )
        con.commit()
        _report(con, "created area habitat", [("Habitats", "Parcel Ref")])
    finally:
        con.close()


def build_watercourse_wc3_baseline_fixture():
    """`Baseline - watercourse ref WC3.gpkg`: river ref WC1 -> WC3.

    The post-intervention "watercourses mixed retention" fixture's only Created
    watercourse is WC3, but the shipped baseline watercourse file carries the
    ref WC1 — so a Created watercourse never has a ref-matching baseline
    feature and the "View baseline details" link is hidden for the wrong
    reason. Re-reffing the single baseline river to WC3 gives the Created
    watercourse a genuine baseline counterpart, which is what makes it possible
    to tell whether the Created watercourse page suppresses that link (as the
    Created hedgerow page does) or still resolves it by ref.

    Only the ref string changes — geometry, type, condition and encroachments
    are untouched, so the file still passes baseline validation.

    Used by the BMD-739 AC validation evidence spec.
    """
    src = EX / "Baseline - complete with watercourse refs.gpkg"
    dst = EX / "Baseline - watercourse ref WC3.gpkg"
    shutil.copyfile(src, dst)
    con = sqlite3.connect(dst)
    try:
        update_attr(
            con, "Rivers",
            '"Parcel Ref"=? WHERE "Parcel Ref"=?',
            ("WC3", "WC1"),
        )
        con.commit()
        rows = con.execute('SELECT "Parcel Ref" FROM "Rivers"').fetchall()
        print(f"\nwatercourse ref WC3 baseline:\n  Rivers: {rows}")
    finally:
        con.close()


def recut_all_unit_types_hg032():
    """`all unit and intervention types.gpkg`: HG032 proposed Poor -> Good.

    Backend PR #477 (BMD-820) nulls every proposed field of an enhancement that
    is not valid for its baseline, before the BMD-1051 strategic significance
    check runs. A Medium hedgerow must stay Medium with a strictly better
    condition, so HG032 (Moderate -> Poor) and HG031 (Good -> Moderate) were
    both rejected by BMD-820 and neither witnessed BMD-1051 any more. Moderate
    -> Good is a valid enhancement, so HG032 now reaches the BMD-1051 check,
    where its Medium Proposed Strategic Significance prices it at zero. HG031
    stays as the BMD-820 witness: recut_unenhanceable_baselines later makes it
    Moderate -> Moderate (BMD-1182 refuses a Good Medium baseline), which
    BMD-820 still rejects. HG032 is priced at zero either way, so no total
    changes. The harness's copy of this file keeps Poor.

    Used by hedgerows-post-intervention.spec.js and
    post-intervention-habitat-details.spec.js.
    """
    path = EX / "Post-intervention - all unit and intervention types.gpkg"
    con = sqlite3.connect(path)
    try:
        update_attr(
            con, "Hedgerows",
            '"Proposed Condition"=? WHERE "Parcel Ref"=?',
            ("Good", "HG032"),
        )
        con.commit()
        rows = con.execute(
            'SELECT "Parcel Ref", "Baseline Condition", "Proposed Condition" '
            'FROM "Hedgerows" WHERE "Parcel Ref"=?',
            ("HG032",),
        ).fetchall()
        print(f"\nall unit types HG032:\n  Hedgerows: {rows}")
    finally:
        con.close()


# BMD-1182 (backend PR #544) refuses the WHOLE file when an Enhanced feature's
# baseline cannot be enhanced: a Medium area habitat, hedgerow or watercourse in
# Good condition (an individual tree counts as a Medium area habitat), a Very
# Low hedgerow in any condition, or a Low hedgerow in Good condition whose type
# the metric lets become no Medium hedgerow. Each Good baseline below drops one
# step so the file imports again. Not every Low Good hedge is caught: "all unit
# and intervention types" HG040 (Native hedgerow, Good -> Poor) has a Medium
# target, so the backend accepts it and it is left alone. The hedgerows stay invalid under BMD-820 (a Medium hedge
# needs a strictly better condition), so they are still nulled at import as
# they were before; HR2 and HG012 were Good -> Good, so their proposed side
# drops with them to stay invalid rather than become a priced enhancement.
# Trees and area habitats only move their baseline units. HG001 in "net gain
# met" is Very Low, which no condition change can enhance, so it is Retained.
# HG006 in "created linear features" is a Low hedge in Good condition whose
# type has no Medium target since backend PR #551 repinned bng-library; it was
# Good -> Good and stays nulled as Moderate -> Moderate.
#   (file, table, ref column, ref, {column: value})
_ALL_TYPES = "Post-intervention - all unit and intervention types.gpkg"
_MODERATE_BASELINE = {"Baseline Condition": "Moderate"}
_MODERATE_BOTH_SIDES = {
    "Baseline Condition": "Moderate",
    "Proposed Condition": "Moderate",
}
_FAIRLY_GOOD_BASELINE = {"Baseline Condition": "Fairly Good"}
UNENHANCEABLE_BASELINE_RECUTS = [
    ("Post-intervention - hedgerows mixed retention.gpkg", "Hedgerows",
     "Parcel Ref", "HR2", _MODERATE_BOTH_SIDES),
    (_ALL_TYPES, "Habitats", "Parcel Ref", "H084", _MODERATE_BASELINE),
    (_ALL_TYPES, "Hedgerows", "Parcel Ref", "HG011", _MODERATE_BASELINE),
    (_ALL_TYPES, "Hedgerows", "Parcel Ref", "HG012", _MODERATE_BOTH_SIDES),
    (_ALL_TYPES, "Hedgerows", "Parcel Ref", "HG026", _MODERATE_BASELINE),
    (_ALL_TYPES, "Hedgerows", "Parcel Ref", "HG031", _MODERATE_BASELINE),
    *[(_ALL_TYPES, "Urban Trees", "Tree Ref", ref, _FAIRLY_GOOD_BASELINE)
      for ref in ("T018", "T027", "T029", "T033", "T053")],
    *[("Post-intervention - created linear features.gpkg", "Urban Trees",
       "Tree Ref", ref, _FAIRLY_GOOD_BASELINE)
      for ref in ("T017", "T024")],
    ("Post-intervention - created linear features.gpkg", "Hedgerows",
     "Parcel Ref", "HG006", _MODERATE_BOTH_SIDES),
    ("Post-intervention - linear net gain met.gpkg", "Habitats",
     "Parcel Ref", "H006", _MODERATE_BASELINE),
    ("Post-intervention - linear net gain met.gpkg", "Urban Trees",
     "Tree Ref", "T004", _FAIRLY_GOOD_BASELINE),
    ("Post-intervention - net gain met.gpkg", "Hedgerows",
     "Parcel Ref", "HG001", {"Retention Category": "Retained"}),
    # Fairly Good, not Moderate: Moderate cuts the baseline enough to lift the
    # watercourse gain past the 10% target (14.26%), which is the one thing
    # this fixture must not do. Fairly Good keeps it a positive gain below it.
    ("Post-intervention - watercourse gain below target.gpkg", "Rivers",
     "Parcel Ref", "R002", _FAIRLY_GOOD_BASELINE),
]


def recut_unenhanceable_baselines():
    """BMD-1182: lift every Enhanced row off an unenhanceable baseline.

    See UNENHANCEABLE_BASELINE_RECUTS. Used by
    post-intervention-habitat-details.spec.js, the area/hedgerows/watercourses
    post-intervention specs, project-summary.spec.js and
    test/utils/summary-projects.js.
    """
    for name, table, ref_col, ref, values in UNENHANCEABLE_BASELINE_RECUTS:
        con = sqlite3.connect(EX / name)
        try:
            for column, value in values.items():
                update_attr(
                    con, table,
                    f'"{column}"=? WHERE "{ref_col}"=?',
                    (value, ref),
                )
            con.commit()
            row = con.execute(
                f'SELECT "{ref_col}", "Baseline Condition", '
                f'"Proposed Condition", "Retention Category" '
                f'FROM "{table}" WHERE "{ref_col}"=?',
                (ref,),
            ).fetchone()
            assert row is not None, f"{name}: no {table} row with {ref_col}={ref}"
            print(f"unenhanceable baseline recut ({name}): {row}")
        finally:
            con.close()


def _build_all_created_fixture(src_name, dst_name, table):
    src = EX / src_name
    dst = EX / dst_name
    shutil.copyfile(src, dst)
    con = sqlite3.connect(dst)
    try:
        update_attr(con, table, '"Retention Category"=?', ("Created",))
        con.commit()
        _report(con, dst_name, [(table, "Parcel Ref")])
    finally:
        con.close()


def build_created_hedgerows_fixture():
    """`created hedgerows.gpkg`: copy of complete with hedgerows, HR1-HR3 Created.

    Backend PR #478 (BMD-1056/BMD-1066) derives the baseline from a
    post-intervention file's own rows, so a Retained or Enhanced hedgerow now
    puts hedgerows into the baseline too. Only a file whose hedgerows are all
    Created reaches the post-intervention-only state (BMD-897/BMD-919). The
    Baseline* columns are left as they are: the backend ignores them on a
    Created row.

    Used by getHedgerowGainProject in test/utils/summary-projects.js.
    """
    _build_all_created_fixture(
        "Post-intervention - complete with hedgerows.gpkg",
        "Post-intervention - created hedgerows.gpkg",
        "Hedgerows",
    )


def build_created_watercourses_fixture():
    """`created watercourses.gpkg`: copy of complete with watercourses, WC1-WC3 Created.

    The watercourse twin of build_created_hedgerows_fixture.

    Used by getWatercourseGainProject in test/utils/summary-projects.js.
    """
    _build_all_created_fixture(
        "Post-intervention - complete with watercourses.gpkg",
        "Post-intervention - created watercourses.gpkg",
        "Rivers",
    )


def build_watercourses_uplift_fixture():
    """`watercourses mixed retention uplift.gpkg`: copy of watercourses mixed retention, WC2 Good.

    Backend PR #478 (BMD-1056/BMD-1066) derives the baseline from the PI file:
    WC1 (Retained) and WC2 (Enhanced, Moderate -> Moderate). With nothing
    gained, the watercourse trading verdict became Not met, the same as the
    area verdict, so the watercourses post-intervention page could no longer
    show it reads its own verdict. Improving WC2 to Good makes the watercourse
    verdict Met again while the area verdict stays Not met.

    Used by getWatercourseInterventionTypesProject in
    test/utils/summary-projects.js.
    """
    src = EX / "Post-intervention - watercourses mixed retention.gpkg"
    dst = EX / "Post-intervention - watercourses mixed retention uplift.gpkg"
    shutil.copyfile(src, dst)
    con = sqlite3.connect(dst)
    try:
        update_attr(
            con, "Rivers",
            '"Proposed Condition"=? WHERE "Parcel Ref"=?',
            ("Good", "WC2"),
        )
        con.commit()
        rows = con.execute(
            'SELECT "Parcel Ref", "Retention Category", "Proposed Condition" '
            'FROM "Rivers"'
        ).fetchall()
        print(f"\nwatercourses mixed retention uplift:\n  Rivers: {rows}")
    finally:
        con.close()


def build_blank_riparian_fixture():
    """`Baseline - blank riparian encroachment.gpkg`: R002 riparian -> NULL.

    BMD-1059 (backend PR#476) saves a blank or unrecognised encroachment as
    null instead of reading it as "no encroachment, x1", so the watercourse is
    Incomplete and its units are cleared. A copy of `no hedgerows` (three
    Ditches rivers, the watercourses baseline grid fixture) with R002's
    riparian encroachment emptied.

    This was `unrecognised riparian encroachment` ("Severe/Severe") until
    BMD-1175 (backend #615) refused any value outside the column's list at
    upload, so only a blank now reaches the import.

    One defect only: the watercourse encroachment ("Major"), type and condition
    are untouched, so the upload still passes validation and only that field is
    nulled. Used by watercourses-baseline.spec.js.
    """
    src = EX / "Baseline - no hedgerows.gpkg"
    dst = EX / "Baseline - blank riparian encroachment.gpkg"
    shutil.copyfile(src, dst)
    con = sqlite3.connect(dst)
    try:
        update_attr(
            con, "Rivers",
            '"Baseline Encroachment into riparian zone"=? WHERE "Parcel Ref"=?',
            (None, "R002"),
        )
        con.commit()
        rows = con.execute(
            'SELECT "Parcel Ref", "Baseline Encroachment into Watercourse", '
            '"Baseline Encroachment into riparian zone" FROM "Rivers"'
        ).fetchall()
        print(f"\nblank riparian encroachment baseline:\n  Rivers: {rows}")
    finally:
        con.close()


def build_null_proposed_encroachment_fixture():
    """`Post-intervention - null proposed encroachment.gpkg`: WC2/WC3 proposed -> NULL.

    BMD-1070's developer note: a null encroachment must no longer be read as
    "no encroachment". Created and Enhanced watercourses are priced from their
    PROPOSED encroachments, so a null there must leave them unpriced.

    A copy of `watercourses mixed retention uplift` (WC1 Retained, WC2
    Enhanced, WC3 Created, all priced) with WC2's proposed watercourse
    encroachment and WC3's proposed riparian encroachment emptied. WC1 is
    untouched and stays priced as the control.

    One defect per row, so the upload still passes validation. Used by
    watercourses-post-intervention.spec.js.
    """
    src = EX / "Post-intervention - watercourses mixed retention uplift.gpkg"
    dst = EX / "Post-intervention - null proposed encroachment.gpkg"
    shutil.copyfile(src, dst)
    con = sqlite3.connect(dst)
    try:
        update_attr(
            con, "Rivers",
            '"Proposed Encroachment into Watercourse"=NULL WHERE "Parcel Ref"=?',
            ("WC2",),
        )
        update_attr(
            con, "Rivers",
            '"Proposed Encroachment into riparian zone"=NULL WHERE "Parcel Ref"=?',
            ("WC3",),
        )
        con.commit()
        rows = con.execute(
            'SELECT "Parcel Ref", "Retention Category", '
            '"Proposed Encroachment into Watercourse", '
            '"Proposed Encroachment into riparian zone" FROM "Rivers"'
        ).fetchall()
        print(f"\nnull proposed encroachment post-intervention:\n  Rivers: {rows}")
    finally:
        con.close()


_CREATED_AREA_SIGNIFICANCE = "Proposed Strategic Significance"
_CREATED_AREA_NO_TARGET = {
    "Proposed Condition": None,
    "Habitat created in advance/years": None,
    "Delay in starting habitat creation/years": None,
}

# BMD-1048 (Created area edit form). Each file is `created area habitat.gpkg`
# with H2-7's attributes changed as listed. Only `partly blank` has a journey
# test (post-intervention-habitat-details.spec.js, AC2); the rest back the
# /validate-ac-manual demos named in each entry.
_BMD1048_CREATED_AREA_VARIANTS = [
    # AC2a and AC2e: no target condition or timing; the legacy significance
    # label the file already carries maps to Low (frontend PR#448).
    ("Post-intervention - created area partly blank.gpkg", _CREATED_AREA_NO_TARGET),
    # AC2b: no dropdown value at all.
    (
        "Post-intervention - created area all blank.gpkg",
        {
            **_CREATED_AREA_NO_TARGET,
            "Proposed Broad Habitat Type": None,
            "Proposed Habitat Type": None,
            "Proposed Distinctiveness": None,
            _CREATED_AREA_SIGNIFICANCE: None,
        },
    ),
    # AC2c: no reference, which the upload refuses.
    ("Post-intervention - created area blank reference.gpkg", {"Parcel Ref": None}),
    # AC2d: the legacy label for High.
    (
        "Post-intervention - created area partly blank high significance.gpkg",
        {
            **_CREATED_AREA_NO_TARGET,
            _CREATED_AREA_SIGNIFICANCE: "Formally identified in local strategy",
        },
    ),
    # AC2f: the legacy Medium label, rejected at import (BMD-1051).
    (
        "Post-intervention - created area partly blank unsupported significance.gpkg",
        {
            **_CREATED_AREA_NO_TARGET,
            _CREATED_AREA_SIGNIFICANCE: (
                "Location ecologically desirable but not in local strategy"
            ),
        },
    ),
]

def _build_attribute_variant(src_name, dst_name, table, ref_col, ref, values):
    shutil.copyfile(EX / src_name, EX / dst_name)
    con = sqlite3.connect(EX / dst_name)
    try:
        (matches,) = con.execute(
            f'SELECT count(*) FROM "{table}" WHERE "{ref_col}"=?', (ref,)
        ).fetchone()
        if matches != 1:
            raise SystemExit(f"{dst_name}: expected 1 {ref} row, found {matches}")
        assignments = ", ".join(f'"{column}"=?' for column in values)
        update_attr(
            con, table, f'{assignments} WHERE "{ref_col}"=?',
            (*values.values(), ref),
        )
        con.commit()
        print(f"  {dst_name}: {ref} {sorted(values)}")
    finally:
        con.close()


def build_bmd1048_created_area_fixtures():
    """BMD-1048 Created area fixtures: see the variant list above."""
    print("\nBMD-1048 created area variants:")
    for dst_name, values in _BMD1048_CREATED_AREA_VARIANTS:
        _build_attribute_variant(
            "Post-intervention - created area habitat.gpkg", dst_name,
            "Habitats", "Parcel Ref", "H2-7", values,
        )


def build_bmd1049_created_hedgerow_fixture():
    """`created hedgerow partly blank.gpkg`: BMD-1049 AC2, an incomplete Created hedgerow.

    `created linear features.gpkg` with HG013 keeping its hedge type but losing
    its target condition, strategic significance and timing, so it imports
    Incomplete with type-derived values only. Used by
    post-intervention-habitat-details.spec.js ("Created hedgerow habitats — editing").
    """
    print("\nBMD-1049 created hedgerow variant:")
    _build_attribute_variant(
        "Post-intervention - created linear features.gpkg",
        "Post-intervention - created hedgerow partly blank.gpkg",
        "Hedgerows", "Parcel Ref", "HG013",
        {**_CREATED_AREA_NO_TARGET, "Proposed Strategic Significance": None},
    )


# BMD-1195 (backend #624): one blanked baseline value per layer, each on a
# Retained feature of the all-met trading pair, whose baselines are otherwise
# all Complete. Each blank is one BMD-482 incompleteness rule (AC4/AC5/AC6).
_BMD1195_BLANKS = [
    ("Post-intervention - incomplete baseline area habitat.gpkg",
     "Habitats", "H002", {"Baseline Condition": None}),
    ("Post-intervention - incomplete baseline hedgerow.gpkg",
     "Hedgerows", "HG001", {"Baseline Condition": None}),
    ("Post-intervention - incomplete baseline watercourse.gpkg",
     "Rivers", "R001", {"Baseline Encroachment into Watercourse": None}),
]


def build_bmd1195_incomplete_baseline_fixtures():
    """BMD-1195: a post-intervention file whose derived baseline is Incomplete.

    One PI variant per layer (AC1-AC3), each refused with
    BASELINE_HABITATS_INCOMPLETE naming the one blanked feature, and a Baseline
    file with all three blanks (AC6), which a baseline upload still accepts and
    saves as Incomplete.
    """
    print("\nBMD-1195 incomplete baseline variants:")
    for dst_name, table, ref, values in _BMD1195_BLANKS:
        _build_attribute_variant(
            "trading-all-met-post-intervention.gpkg", dst_name,
            table, "Parcel Ref", ref, values,
        )
    dst_name = "Baseline - incomplete habitat on every layer.gpkg"
    shutil.copyfile(EX / "trading-all-met-baseline.gpkg", EX / dst_name)
    con = sqlite3.connect(EX / dst_name)
    try:
        for _, table, ref, values in _BMD1195_BLANKS:
            (column,) = values
            update_attr(
                con, table, f'"{column}"=NULL WHERE "Parcel Ref"=?', (ref,)
            )
        con.commit()
        print(f"  {dst_name}: {[ref for _, _, ref, _ in _BMD1195_BLANKS]}")
    finally:
        con.close()


# BMD-1175 (backend #615) refuses, at upload, a drop-down value that the
# template's lists do not offer (VALUE_NOT_ALLOWED) and a text value over its
# limit (TEXT_TOO_LONG), before any other check. The recuts below keep each
# fixture failing or passing for the reason it was built for.

# The words harness #222 rewrote its own fixtures to (harness
# example-files/README.md, "Template words (BMD-1175)"). None of them enters
# the metric: the service takes a tree's habitat from Rural or Urban Tree.
_TEMPLATE_TREE_WORDS = {
    "Tree Type": {
        "Woodland tree": "Native",
        "Hedgerow tree": "Native",
        "Urban tree": "Native",
        "Rural tree": "Native",
        "Street tree": "Non-native",
        "Park/garden tree": "Non-native",
    },
    "Rural or Urban Tree": {"Urban": "Urban tree", "Rural": "Rural tree"},
}
_OLD_TREE_CATEGORIES = ("Retained", "Lost")


def rewrite_template_tree_words():
    """Every legacy fixture: Urban Trees words -> the Natural England list's words.

    Category becomes `Newly Planted` for a Created tree and `Existing` for the
    rest. Runs last, so the fixtures built above from a source are covered too.
    """
    print("\nBMD-1175 template tree words:")
    for path in sorted(EX.glob("*.gpkg")):
        con = sqlite3.connect(path)
        try:
            try:
                columns = {
                    row[1]
                    for row in con.execute('PRAGMA table_info("Urban Trees")')
                }
            except sqlite3.DatabaseError:
                continue  # not a GeoPackage, by design
            changed = 0
            for suffix, words in _TEMPLATE_TREE_WORDS.items():
                for side in ("Baseline", "Proposed"):
                    column = f"{side} {suffix}"
                    if column not in columns:
                        continue
                    for old, new in words.items():
                        changed += update_attr(
                            con, "Urban Trees",
                            f'"{column}"=? WHERE "{column}"=?', (new, old),
                        )
            if "Category" in columns:
                placeholders = ", ".join("?" for _ in _OLD_TREE_CATEGORIES)
                changed += update_attr(
                    con, "Urban Trees",
                    '"Category"=CASE WHEN "Retention Category"=\'Created\' '
                    "THEN 'Newly Planted' ELSE 'Existing' END "
                    f'WHERE "Category" IN ({placeholders})',
                    _OLD_TREE_CATEGORIES,
                )
            con.commit()
            if changed:
                print(f"  {path.name}: {changed} values")
        finally:
            con.close()


def recut_no_hedgerows_h037():
    """`Baseline - no hedgerows.gpkg`: H037 Proposed Habitat Type "Felled" -> NULL.

    An old generator word, in a column a baseline upload does not read. Runs
    before build_blank_riparian_fixture, which copies this file.
    """
    con = sqlite3.connect(EX / "Baseline - no hedgerows.gpkg")
    try:
        update_attr(
            con, "Habitats",
            '"Proposed Habitat Type"=NULL WHERE "Proposed Habitat Type"=?',
            ("Felled",),
        )
        con.commit()
        row = con.execute(
            'SELECT "Parcel Ref", "Proposed Habitat Type" FROM "Habitats" '
            'WHERE "Parcel Ref"=?', ("H037",)
        ).fetchone()
        print(f"\nno hedgerows H037: {row}")
    finally:
        con.close()


def recut_placeholder_baseline_types():
    """`blank and placeholder baseline types on every layer`: keep BASELINE_TYPE_MISSING.

    H004 "N/A" and HG011 "(no selection)" are not in their lists, so the file
    was refused with VALUE_NOT_ALLOWED before BASELINE_TYPE_MISSING was
    reached. They become '' and "Null", which both still count as blank,
    beside H002 (NULL), R003 ("Null") and T002 (''). Used by
    upload-post-intervention.spec.js.
    """
    name = "Post-intervention - blank and placeholder baseline types on every layer.gpkg"
    con = sqlite3.connect(EX / name)
    try:
        for table, column, old, new in (
            ("Habitats", "Baseline Habitat Type", "N/A", ""),
            ("Hedgerows", "Baseline Hedge Type", "(no selection)", "Null"),
        ):
            update_attr(con, table, f'"{column}"=? WHERE "{column}"=?', (new, old))
        con.commit()
        print(f"\nplaceholder baseline types: {name}")
    finally:
        con.close()


_LONG_REF_LIMIT = 99


def recut_long_padded_refs():
    """The long-and-padded pair: the 115-character H002 ref -> its first 99.

    99 characters is the Habitat Ref limit, and a ref at the limit is accepted
    (BMD-1175 AC8). The padding around each ref is kept, so the pair still
    shows the trim. Both halves now hold the same 99 characters, so H002 still
    links to its baseline. Used by getLongPaddedRefsProject in
    test/utils/summary-projects.js.
    """
    for name in (
        "Baseline - long and padded habitat refs.gpkg",
        "Post-intervention - long and padded habitat refs.gpkg",
    ):
        con = sqlite3.connect(EX / name)
        try:
            for (ref,) in con.execute('SELECT "Parcel Ref" FROM "Habitats"').fetchall():
                if ref is None or len(ref.strip()) <= _LONG_REF_LIMIT:
                    continue
                core = ref.strip()
                lead = ref[: len(ref) - len(ref.lstrip())]
                trail = ref[len(ref.rstrip()):]
                cut = f"{lead}{core[:_LONG_REF_LIMIT]}{trail}"
                update_attr(
                    con, "Habitats", '"Parcel Ref"=? WHERE "Parcel Ref"=?', (cut, ref)
                )
                print(f"\nlong ref cut to {_LONG_REF_LIMIT} ({name}): {cut!r}")
            con.commit()
        finally:
            con.close()


_CREATED_WATERCOURSE_NO_CHOICES = {
    **_CREATED_AREA_NO_TARGET,
    "Proposed Strategic Significance": None,
    "Proposed Encroachment into Watercourse": None,
    "Proposed Encroachment into riparian zone": None,
}


def build_bmd1050_created_watercourse_fixtures():
    """BMD-1050 AC2: incomplete Created watercourses, cut from WC3.

    `created watercourses.gpkg` with WC3 losing its target condition,
    strategic significance, both encroachments and timing. `partly blank`
    keeps its river type, so it imports Incomplete with type-derived values
    only (journey test "an incomplete Created watercourse shows its saved
    values..."); `all blank` loses the river type too. No journey test uses
    `all blank`: it backs the /validate-ac-manual AC2b demo (no habitat type),
    whose rule frontend created-watercourse-details.test.js covers. Not cut
    from R003: backend #615 (BMD-1175) refused the `created linear features`
    pair for its legacy tree types until rewrite_template_tree_words recut
    them.
    """
    print("\nBMD-1050 created watercourse variants:")
    for dst_name, values in [
        ("Post-intervention - created watercourse partly blank.gpkg",
         _CREATED_WATERCOURSE_NO_CHOICES),
        ("Post-intervention - created watercourse all blank.gpkg",
         {**_CREATED_WATERCOURSE_NO_CHOICES, "Proposed River Type": None}),
    ]:
        _build_attribute_variant(
            "Post-intervention - created watercourses.gpkg", dst_name,
            "Rivers", "Parcel Ref", "WC3", values,
        )


def _report(con, label, layers):
    print(f"\n{label}:")
    for table, ref in layers:
        rows = con.execute(
            f'SELECT "{ref}", "Retention Category" FROM "{table}"'
        ).fetchall()
        print(f"  {table}: {rows}")


_CULVERT_PI_FIXTURES = (
    "Post-intervention - all unit and intervention types.gpkg",
    "Post-intervention - net gain met.gpkg",
    "Post-intervention - IGGI habitat.gpkg",
    "Post-intervention - created linear features.gpkg",
    "Post-intervention - long and padded habitat refs.gpkg",
    "Post-intervention - created hedgerow partly blank.gpkg",
)


def recut_culvert_baseline_conditions():
    """Culvert Baseline Condition -> "Poor" in the PI files of the shared pairs.

    Poor is a Culvert's only condition. Good or Moderate is nulled on import,
    so the derived baseline watercourse is Incomplete, and since backend #624
    (BMD-1195) a post-intervention file with an incomplete baseline is refused.
    The Baseline files keep their old condition: a baseline-only upload still
    saves the culvert Incomplete. The negative fixtures are left alone.
    """
    for name in _CULVERT_PI_FIXTURES:
        con = sqlite3.connect(EX / name)
        try:
            update_attr(
                con, "Rivers",
                '"Baseline Condition"=? WHERE "Baseline River Type"=? '
                'AND "Baseline Condition"<>?',
                ("Poor", "Culvert", "Poor"),
            )
            con.commit()
            rows = con.execute(
                'SELECT "Parcel Ref", "Baseline Condition" FROM "Rivers" '
                'WHERE "Baseline River Type"=?', ("Culvert",)
            ).fetchall()
            print(f"\n{name} culverts: {rows}")
        finally:
            con.close()


# BMD-1109: a watercourse may lie outside the red line by a distance set by its
# type (canal 10 m, ditch 5 m, culvert 0 m, no type 10 m). The harness corpus
# has no file for the sub-cases below, so they are cut from its seed-1 files,
# copied here unchanged. These are BNG Service template files: they have no
# RTree triggers, so a geometry can be rewritten in place.
_GP_ENVELOPE_BYTES = (0, 32, 48, 48, 64)
_WATERCOURSES_BASELINE = "Watercourses Baseline"
_WATERCOURSES_PI = "Watercourses Post-Intervention"


def _gp_lines(blob):
    """The rings or lines of a GeoPackage geometry blob, as (x, y) lists."""
    import struct

    def read(offset):
        order = "<" if blob[offset] == 1 else ">"
        kind = struct.unpack(order + "I", blob[offset + 1:offset + 5])[0] % 1000
        offset += 5
        (count,) = struct.unpack(order + "I", blob[offset:offset + 4])
        offset += 4
        if kind == 2:  # LineString
            points = [struct.unpack(order + "dd", blob[offset + 16 * i:offset + 16 * i + 16]) for i in range(count)]
            return [points], offset + 16 * count
        parts = []
        for _ in range(count):  # Polygon rings, or Multi* members
            if kind == 3:
                (n,) = struct.unpack(order + "I", blob[offset:offset + 4])
                offset += 4
                parts.append([struct.unpack(order + "dd", blob[offset + 16 * i:offset + 16 * i + 16]) for i in range(n)])
                offset += 16 * n
            else:
                member, offset = read(offset)
                parts += member
        return parts, offset

    return read(8 + _GP_ENVELOPE_BYTES[(blob[3] >> 1) & 7])[0]


def _gp_map_points(blob, move):
    """A copy of a LineString/MultiLineString blob with each point moved, envelope refreshed."""
    import struct

    out = bytearray(blob)
    xs, ys = [], []

    def walk(offset):
        order = "<" if out[offset] == 1 else ">"
        kind = struct.unpack(order + "I", out[offset + 1:offset + 5])[0] % 1000
        offset += 5
        (count,) = struct.unpack(order + "I", out[offset:offset + 4])
        offset += 4
        if kind != 2:
            for _ in range(count):
                offset = walk(offset)
            return offset
        for _ in range(count):
            x, y = move(*struct.unpack(order + "dd", out[offset:offset + 16]))
            out[offset:offset + 16] = struct.pack(order + "dd", x, y)
            xs.append(x)
            ys.append(y)
            offset += 16
        return offset

    envelope = (out[3] >> 1) & 7
    walk(8 + _GP_ENVELOPE_BYTES[envelope])
    if envelope:
        order = "<" if out[3] & 1 else ">"
        out[8:40] = struct.pack(order + "dddd", min(xs), max(xs), min(ys), max(ys))
    return bytes(out)


def _nearest_on_redline(con, point):
    """(distance, nearest point) from `point` to the red line boundary's edge."""
    best = None
    for (blob,) in con.execute('SELECT geom FROM "Red Line Boundary"'):
        for ring in _gp_lines(blob):
            for (ax, ay), (bx, by) in zip(ring, ring[1:]):
                dx, dy = bx - ax, by - ay
                t = max(0, min(1, ((point[0] - ax) * dx + (point[1] - ay) * dy) / (dx * dx + dy * dy)))
                near = (ax + t * dx, ay + t * dy)
                d = ((point[0] - near[0]) ** 2 + (point[1] - near[1]) ** 2) ** 0.5
                if best is None or d < best[0]:
                    best = (d, near)
    return best


def _watercourse_geom(con, table, ref):
    return con.execute(f'SELECT geom FROM "{table}" WHERE "Habitat Ref"=?', (ref,)).fetchone()[0]


def _move_watercourse_out(con, ref, metres):
    """Move a baseline watercourse lying along the red line `metres` further out."""
    blob = _watercourse_geom(con, _WATERCOURSES_BASELINE, ref)
    line = _gp_lines(blob)[0]
    mid = line[len(line) // 2]
    distance, near = _nearest_on_redline(con, mid)
    ux, uy = (mid[0] - near[0]) / distance, (mid[1] - near[1]) / distance
    con.execute(
        f'UPDATE "{_WATERCOURSES_BASELINE}" SET geom=? WHERE "Habitat Ref"=?',
        (_gp_map_points(blob, lambda x, y: (x + ux * metres, y + uy * metres)), ref),
    )


def _inside_redline(con, point):
    """Whether `point` lies inside the red line boundary (even-odd ray cast)."""
    inside = False
    for (blob,) in con.execute('SELECT geom FROM "Red Line Boundary"'):
        for ring in _gp_lines(blob):
            for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
                if (y1 > point[1]) != (y2 > point[1]) and point[0] < (x2 - x1) * (point[1] - y1) / (y2 - y1) + x1:
                    inside = not inside
    return inside


def _end_culvert_on_redline(con, ref):
    """Pull each vertex of a culvert that lies outside onto the red line, at both stages."""
    for table in (_WATERCOURSES_BASELINE, _WATERCOURSES_PI):
        blob = _watercourse_geom(con, table, ref)
        moved = _gp_map_points(
            blob,
            lambda x, y: (x, y) if _inside_redline(con, (x, y)) else _nearest_on_redline(con, (x, y))[1],
        )
        new_line = _gp_lines(moved)[0]
        length = sum(((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5 for a, b in zip(new_line, new_line[1:]))
        con.execute(
            f'UPDATE "{table}" SET geom=?, "Length"=? WHERE "Habitat Ref"=?',
            (moved, length, ref),
        )


def build_bmd1109_watercourse_tolerance_fixtures():
    """BMD-1109 sub-cases the harness corpus lacks, each cut from a seed-1 file.

      - canal-wholly-outside-within-limit: the 2.5 m-out ditch R002 retyped Canals (AC2)
      - canal-wholly-outside-at-limit: that canal moved 7.5 m further, to exactly 10 m (AC2)
      - ditch-wholly-outside-at-limit: the 2.5 m-out ditch R002 moved to exactly 5 m (AC5)
      - culvert-on-boundary: culvert R001's outside end pulled onto the red line (AC8)
      - untyped-watercourse-wholly-outside-within-limit-baseline: the untyped R002
        given the 2.5 m-out ditch's line (AC10)
    """
    print("\nBMD-1109 watercourse tolerance fixtures:")
    ditch_outside = "ditch-wholly-outside-within-limit.gpkg"

    def cut(src_name, dst_name, change):
        shutil.copyfile(EX / src_name, EX / dst_name)
        con = sqlite3.connect(EX / dst_name)
        try:
            change(con)
            con.commit()
            print(f"  {dst_name}")
        finally:
            con.close()

    def retype_canal(con):
        con.execute(
            f'UPDATE "{_WATERCOURSES_BASELINE}" SET "Baseline River Type"=\'Canals\' '
            "WHERE \"Habitat Ref\"='R002'"
        )

    def untyped_alongside(con):
        source = sqlite3.connect(EX / ditch_outside)
        try:
            blob, length = source.execute(
                f'SELECT geom, "Length" FROM "{_WATERCOURSES_BASELINE}" WHERE "Habitat Ref"=\'R002\''
            ).fetchone()
        finally:
            source.close()
        con.execute(
            f'UPDATE "{_WATERCOURSES_BASELINE}" SET geom=?, "Length"=? WHERE "Habitat Ref"=\'R002\'',
            (blob, length),
        )

    cut(ditch_outside, "canal-wholly-outside-within-limit.gpkg", retype_canal)
    cut("canal-wholly-outside-within-limit.gpkg", "canal-wholly-outside-at-limit.gpkg",
        lambda con: _move_watercourse_out(con, "R002", 7.5))
    cut(ditch_outside, "ditch-wholly-outside-at-limit.gpkg",
        lambda con: _move_watercourse_out(con, "R002", 2.5))
    cut("culvert-outside.gpkg", "culvert-on-boundary.gpkg",
        lambda con: _end_culvert_on_redline(con, "R001"))
    cut("untyped-watercourse-outside-at-limit-baseline.gpkg",
        "untyped-watercourse-wholly-outside-within-limit-baseline.gpkg", untyped_alongside)


if __name__ == "__main__":
    recut_mixed_fixture()
    build_lost_tree_fixture()
    build_distinctiveness_fixture()
    build_distinctiveness_and_missing_ref_fixture()
    build_created_area_fixture()
    build_watercourse_wc3_baseline_fixture()
    recut_all_unit_types_hg032()
    recut_unenhanceable_baselines()
    build_created_hedgerows_fixture()
    build_created_watercourses_fixture()
    build_watercourses_uplift_fixture()
    recut_no_hedgerows_h037()
    build_blank_riparian_fixture()
    build_null_proposed_encroachment_fixture()
    build_bmd1048_created_area_fixtures()
    build_bmd1049_created_hedgerow_fixture()
    recut_placeholder_baseline_types()
    recut_long_padded_refs()
    recut_culvert_baseline_conditions()
    build_bmd1195_incomplete_baseline_fixtures()
    build_bmd1050_created_watercourse_fixtures()
    build_bmd1109_watercourse_tolerance_fixtures()
    rewrite_template_tree_words()
    print("\nDone.")
