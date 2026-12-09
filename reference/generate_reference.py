#!/usr/bin/env python3
"""
Genereert 'gouden' referentie-uitkomsten uit de ORIGINELE Python-code (Emissies_Boer_2025).

De rekenfuncties worden rechtstreeks uit de originele bestanden geladen (niet herschreven),
zodat de TypeScript legacy-ports exact tegen het origineel getest worden.

Gebruik:  python3 reference/generate_reference.py
Uitvoer:  app/src/core/__golden__/*.json
"""
import json
import sys
import types
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "Emissies_Boer_2025"
OUT = ROOT / "app" / "src" / "core" / "__golden__"
OUT.mkdir(parents=True, exist_ok=True)

# NumPy 2.x heeft np.trapz verwijderd; de originele stal-app gebruikt het nog.
# (In de originele app leidt dit tot een exception -> emissie 0. Zie docs.)
if not hasattr(np, "trapz"):
    np.trapz = np.trapezoid


def streamlit_stub():
    st = types.ModuleType("streamlit")
    noop = lambda *a, **k: None  # noqa: E731
    for name in ["set_page_config", "markdown", "warning", "info", "error", "write", "success"]:
        setattr(st, name, noop)
    st.session_state = {}
    return st


sys.modules["streamlit"] = streamlit_stub()


def load_source_until(path: Path, marker: str) -> dict:
    """Voer het originele bestand uit tot aan `marker` (de UI-code daarna wordt overgeslagen)."""
    src = path.read_text(encoding="utf-8")
    idx = src.find(marker)
    if idx < 0:
        raise RuntimeError(f"marker {marker!r} niet gevonden in {path}")
    g: dict = {"__name__": "legacy", "__file__": str(path)}
    sys.path.insert(0, str(path.parent))
    exec(compile(src[:idx], str(path), "exec"), g)
    sys.path.pop(0)
    return g


def tolist(x):
    return np.asarray(x, dtype=float).tolist()


def dump(name: str, data) -> None:
    p = OUT / f"{name}.json"
    p.write_text(json.dumps(data, indent=1))
    print(f"  -> {p.relative_to(ROOT)}")


# ---------------------------------------------------------------- chemie
def gen_chemistry(stal: dict):
    cases = []
    for T in [0.0, 10.0, 20.0, 30.0]:
        for pH in [6.5, 7.3, 7.8, 8.5]:
            for EC in [10.0, 25.0, 40.0]:
                cases.append({"T_C": T, "pH": pH, "EC": EC,
                              "alpha": float(stal["calculate_alpha_improved"](T, pH, EC))})
    dump("chemistry_alpha_legacy", cases)


# ---------------------------------------------------------------- stallucht
def gen_stal(stal: dict):
    cfgs = stal["ANIMAL_CONFIGS"]
    conv = stal["convert_tan_g_per_kg_to_mol_per_m3"]
    out = []
    for animal in ["rundvee", "varkens", "kalveren"]:
        d = cfgs[animal]["defaults"]
        n = d["aantal_dieren"]
        A = n * d["mestoppervlak_per_dier"]
        V_air = n * d["stalvolume_per_dier"]
        Q_vent = d["ventilatie_lw_per_uur"] * V_air / 3600
        V_bl = A * (0.05 if animal == "kalveren" else 0.10)
        mp = {"A": A, "V_bl": V_bl, "V_air": V_air, "k_L": d["k_L_e5"] * 1e-5,
              "k_G": d["k_G_e4"] * 1e-4, "H": 0.017, "Q_vent": Q_vent}
        for (tan, pH, T) in [(d["TAN_g_per_kg"], d["pH"], d["temperatuur_C"]),
                             (1.5, 7.0, 5.0), (4.0, 8.2, 25.0)]:
            E, a = stal["simulate_daily_emission"](conv(tan), pH, T, mp, d["EC_mS_per_cm"], animal)
            out.append({"animal": animal, "params": mp, "EC": d["EC_mS_per_cm"],
                        "TAN_g_per_kg": tan, "pH": pH, "T_C": T,
                        "emission_g_NH3_per_day": float(E), "alpha": float(a)})
    dump("stal_legacy", out)


# ---------------------------------------------------------------- kelder
def gen_kelder():
    g = load_source_until(SRC / "De_mest_kelder_Chemie" / "mestkelder_app_v1_5.py",
                          "def create_volume_plot")
    runs = []
    scen = [
        ("melkvee", 180, "constant"),
        ("varkens", 60, "constant"),
        ("kalveren", 30, "seasonal_csv"),
    ]
    for animal, days, env in scen:
        d = g["MESTKELDER_CONFIGS"][animal]["defaults"]
        n = d["aantal_dieren"]
        if env == "constant":
            env_df = g["create_environmental_data"](
                "Optie 1: Vaste waarden",
                {"ph_value": d["ph_default"], "temp_value": d["temp_default"]}, days)
        else:
            import pandas as pd
            dag = np.arange(1, days + 1)
            csv = pd.DataFrame({"Dag": dag,
                                "pH": 7.2 + 0.3 * np.sin(2 * np.pi * dag / days),
                                "Temperatuur_C": 15 + 5 * np.sin(2 * np.pi * dag / days + 1.0)})
            env_df = g["create_environmental_data"]("Optie 3: CSV bestand", {"csv_data": csv}, days)
        ph_f, t_f = g["create_ph_temp_functions_from_data"](env_df)
        params = {
            "daily_production": n * d["dagelijkse_productie"],
            "tan_input": d["tan_input"], "urea_input": d["ureum_input"],
            "organic_n_input": d["organic_n_input"],
            "emission_factor": d["emission_factor"] * n,
            "ph_function": ph_f, "temp_function": t_f,
            "custom_kinetics": g["ANIMAL_PARAMETERS"][animal],
        }
        t_eval = np.linspace(0, days, days + 1)
        ic = {"volume": 0.1, "tan": 0.0, "urea": 0.0, "organic_n": 0.0}
        r = g["run_fed_batch_simulation"](params, (0, days), t_eval, ic)
        assert r["success"], r
        runs.append({
            "animal": animal, "days": days,
            "env": {"day": tolist(env_df["Dag"]), "pH": tolist(env_df["pH"]),
                    "T_C": tolist(env_df["Temperatuur_C"])},
            "params": {k: v for k, v in params.items() if k not in ("ph_function", "temp_function")},
            "initial": ic,
            "result": {k: tolist(r[k]) for k in
                       ["time", "volume", "tan_concentration", "urea_concentration",
                        "organic_n_concentration", "total_tan", "total_urea", "total_organic_n",
                        "cumulative_emissions"]},
        })
    dump("kelder_legacy", runs)


# ---------------------------------------------------------------- pluim
def gen_plume():
    sys.path.insert(0, str(SRC / "Gaussian_Plumes"))
    from models.gaussian_models import GaussianPlumeModel  # type: ignore
    m = GaussianPlumeModel()
    base = {"n_cows": 120, "emission_per_cow": 0.00038, "wind_speed": 5.0,
            "source_height": 2.0, "y_position": 0, "z_position": 1,
            "r_a": 116, "r_b": 0, "r_c": 0, "use_background": False}
    out = {"lines": [], "points": [], "deposition_flux": None}
    for model in ["classic", "reflected", "deposition"]:
        for stab in ["A", "C", "D", "F"]:
            p = dict(base, stability_class=stab)
            r = m.calculate_line_data(model, p, x_range=(50, 2000), z_heights=[0, 1, 3])
            idx = np.linspace(0, len(r["x"]) - 1, 25).astype(int)
            out["lines"].append({"model": model, "params": p,
                                 "x": tolist(r["x"][idx]),
                                 **{k: tolist(r[k][idx]) for k in ["z_0", "z_1", "z_3"]}})
    # losse punten incl. achtergrond en y != 0
    rng = np.random.default_rng(1)
    pts = np.column_stack([rng.uniform(20, 1500, 30), rng.uniform(-150, 150, 30), rng.uniform(0, 20, 30)])
    for model in ["classic", "reflected", "deposition"]:
        p = dict(base, stability_class="D", use_background=True, background_concentration=6.0)
        c = m.calculate_concentration(model, pts[:, 0], pts[:, 1], pts[:, 2], p)
        out["points"].append({"model": model, "params": p, "xyz": pts.tolist(), "c": tolist(c)})
    p = dict(base, stability_class="D")
    f = m.calculate_deposition_flux(p, x_range=(50, 1000), y_range=(-200, 200), resolution=6)
    out["deposition_flux"] = {"params": p, "x": tolist(f["x_vals"]), "y": tolist(f["y_vals"]),
                              "flux": tolist(f["flux"]), "vd": float(f["deposition_velocity"])}
    out["emission_info"] = {"params": p, **{k: float(v) for k, v in m.get_emission_info(p).items()}}
    dump("plume_legacy", out)


# ---------------------------------------------------------------- RK45-testproblemen
def gen_ode_tests():
    from scipy.integrate import solve_ivp
    res = []
    # 1. exponentieel verval
    s = solve_ivp(lambda t, y: [-0.5 * y[0]], (0, 10), [2.0], t_eval=np.linspace(0, 10, 11),
                  method="RK45", rtol=1e-8, atol=1e-10)
    res.append({"name": "decay", "t": tolist(s.t), "y": s.y.tolist()})
    # 2. Lotka-Volterra
    def lv(t, y):
        return [1.5 * y[0] - y[0] * y[1], -3 * y[1] + y[0] * y[1]]
    s = solve_ivp(lv, (0, 15), [10.0, 5.0], t_eval=np.linspace(0, 15, 31),
                  method="RK45", rtol=1e-8, atol=1e-10)
    res.append({"name": "lotka_volterra", "t": tolist(s.t), "y": s.y.tolist()})
    # 3. Van der Pol (mu=1)
    s = solve_ivp(lambda t, y: [y[1], (1 - y[0] ** 2) * y[1] - y[0]], (0, 20), [2.0, 0.0],
                  t_eval=np.linspace(0, 20, 41), method="RK45", rtol=1e-8, atol=1e-10)
    res.append({"name": "van_der_pol", "t": tolist(s.t), "y": s.y.tolist()})
    dump("ode_scipy", res)


if __name__ == "__main__":
    print("Referenties genereren uit originele Python-code ...")
    stal = load_source_until(SRC / "Ammoniak_naar_Stal_Lucht" / "Ammoniak_uit_Mest_v1_4.py",
                             "def generate_pdf_report_v13")
    gen_chemistry(stal)
    gen_stal(stal)
    gen_kelder()
    gen_plume()
    gen_ode_tests()
    print("Klaar.")
