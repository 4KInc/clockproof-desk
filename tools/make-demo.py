#!/usr/bin/env python3
"""Generate the six demo returns: signed histories, sample readings and ticket fields.

All of this is SAMPLE DATA. The signed histories are generated in Clockproof's record
format (v1) with demo keys; they are not recordings from a car. Readings files use a
made-up CSV layout and do not come from any real telematics provider or registry.

Each signed history is checked with Clockproof's own cp-verify.py, so the demo files are
known-good (or known-bad at a known record) before the JavaScript verifier sees them.

    python3 tools/make-demo.py --ref ../clockproof/tools/cp-verify.py --out demo

Writes demo/files/*, demo/cases.json (expected verdicts, set by hand below) and
src/demo/data.json (the same, base64, bundled into the Forge app for the demo loader).
"""
import argparse
import base64
import hashlib
import importlib.util
import json
import os
import struct

from nacl.signing import SigningKey

UM_PER_TICK = 500000  # 0.5 m per tick
CHECKPOINT_MM = 200_000_000  # demo files are thinned: the car itself writes every 100 m


def load_cpv(path):
    spec = importlib.util.spec_from_file_location("cpv", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def demo_key(n):
    return SigningKey(hashlib.sha256(f"clockproof-desk demo key {n}".encode()).digest())


class History:
    """Builds a plausible car history: one boot per driving day, ended cleanly or not."""

    def __init__(self, cpv, sk):
        self.cpv, self.sk = cpv, sk
        self.recs = []          # list of body dicts
        self.dist = 0           # mm, source A (odometer)
        self.dist_b = 0         # mm, source B (witness)
        self.boot = 1
        self.mono = 1_000_000
        self.ta = self.tb = 0
        self.flags = 0
        self.add(1, aux2=UM_PER_TICK)

    def add(self, rtype, aux=0, aux2=0):
        self.recs.append(dict(rtype=rtype, boot=self.boot, mono=self.mono, ta=self.ta, tb=self.tb,
                              dist=self.dist, dist_b=self.dist_b, aux=aux, aux2=aux2, flags=self.flags))

    def new_boot(self, clean=True):
        last_seq = len(self.recs) - 1
        self.boot += 1
        self.mono, self.ta, self.tb = 5_000_000, 0, 0
        self.add(11 if clean else 5, aux2=last_seq)

    def drive(self, km, blocker=False):
        """One driving day: a checkpoint every ~200 km (thinned from the car's 100 m for file size)."""
        mm_total = int(km * 1_000_000)
        steps = max(1, mm_total // CHECKPOINT_MM)
        uncounted = 0
        if blocker:
            self.flags = 1
            self.add(8, aux=1, aux2=2000)
        for i in range(steps):
            mm = mm_total // steps + (mm_total % steps if i == steps - 1 else 0)
            t = mm * 1000 // UM_PER_TICK
            self.mono += 1_200 * 10**9
            self.tb += t
            self.dist_b += mm
            if blocker:
                uncounted += mm
            else:
                self.ta += t
                self.dist += mm
            self.add(2)
        if blocker:
            self.flags = 0
            self.add(12, aux=1, aux2=uncounted)
        self.mono += 30 * 10**9

    def shutdown(self):
        self.add(6)

    def export(self, upto=None, tamper=None):
        cpv = self.cpv
        out = bytearray(cpv.EXPORT_MAGIC + bytes(self.sk.verify_key))
        prev = bytes(32)
        hashes = []
        for i, s in enumerate(self.recs[:upto]):
            b = struct.pack(cpv.BODY_FMT, cpv.REC_MAGIC, 1, s["rtype"], i, s["boot"], s["mono"], s["ta"], s["tb"],
                            s["dist"], s["dist_b"], -1, s["flags"], s["aux"], s["aux2"], prev, bytes(16))
            sig = self.sk.sign(b).signature
            out += b + sig
            prev = hashlib.blake2b(b, digest_size=32).digest()
            hashes.append(prev.hex())
        if tamper is not None:
            rec, delta_km = tamper
            off = cpv.HDR + rec * cpv.REC + 48
            v = struct.unpack_from("<Q", out, off)[0]
            struct.pack_into("<Q", out, off, v - delta_km * 1_000_000)
        return bytes(out), hashes


def daily(h, days, total_km, clean_every=1, blocker_days=()):
    per = total_km / days
    for d in range(days):
        if d:
            h.new_boot(clean=(d % 7 != 3))  # one power loss a week, like a real car
        h.drive(per, blocker=d in blocker_days)
        if d % 7 != 2:
            h.shutdown()


def readings_csv(rows, title):
    lines = [f"# {title}", "# SAMPLE DATA in a made-up format; not from any real provider.", "date,odometer_km,tier,source"]
    lines += [f"{d},{km},{t},{src}" for d, km, t, src in rows]
    return "\n".join(lines) + "\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ref", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--bundle", default="src/demo/data.json")
    a = ap.parse_args()
    cpv = load_cpv(a.ref)
    files_dir = os.path.join(a.out, "files")
    os.makedirs(files_dir, exist_ok=True)
    cases, files, enrolled = [], {}, {}

    def chain_file(name, data, sk, vin, anchored_seq=None, anchored_hash=None):
        files[name] = data
        enrolled[bytes(sk.verify_key).hex()] = {"vin": vin, "anchoredSeq": anchored_seq, "anchoredHash": anchored_hash}

    def text_file(name, text):
        files[name] = text.encode()

    # 1 · SETTLED — signed history verifies, continues from the anchored record, return reading matches.
    sk = demo_key(1); h = History(cpv, sk); daily(h, 300, 38950.4)
    data, hashes = h.export()
    chain_file("CP-DEMO-0001-history.cpx", data, sk, "SAMPLECP000000001", len(hashes) - 12, hashes[-12])
    text_file("CP-DEMO-0001-registry.csv", readings_csv([("2026-06-02", 31020, "B", "Registry extract (sample)")], "Registry extract"))
    cases.append(dict(key="settled", summary="Return CP-DEMO-0001: signed history matches the return reading",
                      vin="SAMPLECP000000001", returnKm=38950, returnDate="2026-11-30", allowanceKm=45000, rate="0.12",
                      files=["CP-DEMO-0001-history.cpx", "CP-DEMO-0001-registry.csv"],
                      expect=dict(verdict="SETTLED", codes=["VERIFIED"], cash=None)))

    # 2 · ROLLBACK SUSPECTED — no signed history; a trusted registry reading is higher than the return reading.
    text_file("CP-DEMO-0002-telematics.csv", readings_csv([
        ("2026-05-11", 36400, "B", "Telematics export (sample)"),
        ("2026-08-20", 44180, "B", "Telematics export (sample)")], "Telematics export"))
    text_file("CP-DEMO-0002-registry.csv", readings_csv([("2026-09-28", 46390, "B", "Registry inspection record (sample)")], "Registry extract"))
    cases.append(dict(key="rollback", summary="Return CP-DEMO-0002: registry reading is higher than the return reading",
                      vin="SAMPLECP000000002", returnKm=43210, returnDate="2026-11-30", allowanceKm=40000, rate="0.12",
                      files=["CP-DEMO-0002-telematics.csv", "CP-DEMO-0002-registry.csv"],
                      expect=dict(verdict="ROLLBACK SUSPECTED", codes=["ROLLBACK"], cash="€381.60", underKm=3180)))

    # 3 · BLOCKER SUSPECTED (the video case) — the car signed that its cluster feed stopped while the witness counted.
    sk = demo_key(3); h = History(cpv, sk)
    blocker_days = set(range(260, 300))
    # 300 driving days; on the last 40 a blocker is fitted. A counts 48,212.3 km, B counts 52,424.8 km.
    per_a = 48212.3 / 260
    per_b = 4212.5 / 40
    for d in range(300):
        if d:
            h.new_boot(clean=(d % 7 != 3))
        h.drive(per_b if d in blocker_days else per_a, blocker=d in blocker_days)
        if d % 7 != 2:
            h.shutdown()
    data, hashes = h.export()
    chain_file("CP-DEMO-0003-history.cpx", data, sk, "SAMPLECP000000003", len(hashes) - 1, hashes[-1])
    text_file("CP-DEMO-0003-service.csv", readings_csv([("2026-07-14", 41030, "C", "Service record (sample)")], "Service record"))
    cases.append(dict(key="blocker", summary="Return CP-DEMO-0003: blocker window in the signed history",
                      vin="SAMPLECP000000003", returnKm=48212, returnDate="2026-11-30", allowanceKm=45000, rate="0.12",
                      files=["CP-DEMO-0003-history.cpx", "CP-DEMO-0003-service.csv"],
                      expect=dict(verdict="BLOCKER SUSPECTED", codes=["VERIFIED", "BLOCKER SUSPECT"], cash="€505.44", underKm=4212)))

    # 4 · CHAIN VOID (hand-edited) — 3,000 km taken off one record; its signature no longer matches.
    sk = demo_key(4); h = History(cpv, sk); daily(h, 350, 61040.0)
    clean, hashes = h.export()
    tamper_rec = len(hashes) * 3 // 4
    data, _ = h.export(tamper=(tamper_rec, 3000))
    chain_file("CP-DEMO-0004-history.cpx", data, sk, "SAMPLECP000000004", len(hashes) - 1, hashes[-1])
    text_file("CP-DEMO-0004-telematics.csv", readings_csv([
        ("2026-04-02", 49870, "B", "Telematics export (sample)"),
        ("2026-09-15", 58230, "B", "Telematics export (sample)")], "Telematics export"))
    cases.append(dict(key="tampered", summary="Return CP-DEMO-0004: signed history was edited by hand",
                      vin="SAMPLECP000000004", returnKm=61040, returnDate="2026-11-30", allowanceKm=60000, rate="0.12",
                      files=["CP-DEMO-0004-history.cpx", "CP-DEMO-0004-telematics.csv"],
                      expect=dict(verdict="CHAIN VOID", codes=["TAMPERED"], badIndex=tamper_rec, cash=None)))

    # 5 · CHAIN VOID (fork) — history rewritten part-way and re-signed, after the registry anchored a later record.
    sk = demo_key(5)
    h = History(cpv, sk); daily(h, 320, 52300.0)
    orig, orig_hashes = h.export()
    fork_at = len(orig_hashes) * 6 // 10
    anchored = len(orig_hashes) * 8 // 10
    h2 = History(cpv, sk)
    h2.recs = [dict(r) for r in h.recs[:fork_at]]
    last = h2.recs[-1]
    h2.dist, h2.dist_b, h2.boot, h2.mono, h2.ta, h2.tb, h2.flags = last["dist"], last["dist_b"], last["boot"], last["mono"], last["ta"], last["tb"], 0
    # continue with lower daily distances so the rewritten history ends lower
    if h2.recs[-1]["rtype"] != 6:
        h2.add(6)
    rest_days = 320 - sum(1 for r in h.recs[:fork_at] if r["rtype"] in (5, 11)) - 1
    for d in range(rest_days):
        h2.new_boot(clean=True)
        h2.drive(40.0)
        h2.shutdown()
    forked, _ = h2.export()
    chain_file("CP-DEMO-0005-history.cpx", forked, sk, "SAMPLECP000000005", anchored, orig_hashes[anchored])
    fork_km = h2.dist // 1_000_000
    text_file("CP-DEMO-0005-inspection.csv", readings_csv([("2026-03-09", 20110, "C", "Collection inspection (sample)")], "Inspection"))
    cases.append(dict(key="fork", summary="Return CP-DEMO-0005: history rewritten after the registry anchored it",
                      vin="SAMPLECP000000005", returnKm=int(fork_km), returnDate="2026-11-30", allowanceKm=50000, rate="0.12",
                      files=["CP-DEMO-0005-history.cpx", "CP-DEMO-0005-inspection.csv"],
                      expect=dict(verdict="CHAIN VOID", codes=["FORK"], forkSeq=anchored, cash=None)))

    # 6 · CONSISTENT, NOT PROVEN — readings agree; no signed history.
    text_file("CP-DEMO-0006-telematics.csv", readings_csv([
        ("2026-02-03", 12040, "B", "Telematics export (sample)"),
        ("2026-07-21", 21880, "B", "Telematics export (sample)")], "Telematics export"))
    text_file("CP-DEMO-0006-inspection.csv", readings_csv([("2026-10-30", 27310, "C", "Collection inspection (sample)")], "Inspection"))
    cases.append(dict(key="consistent", summary="Return CP-DEMO-0006: readings agree, no signed history",
                      vin="SAMPLECP000000006", returnKm=27950, returnDate="2026-11-30", allowanceKm=30000, rate="0.12",
                      files=["CP-DEMO-0006-telematics.csv", "CP-DEMO-0006-inspection.csv"],
                      expect=dict(verdict="CONSISTENT, NOT PROVEN", codes=[], cash=None)))

    # Cross-check every signed file with the reference verifier.
    for c in cases:
        for f in c["files"]:
            if not f.endswith(".cpx"):
                continue
            data = files[f]
            pk = data[8:40]
            try:
                recs, _ = cpv.verify(data, pk)
                c.setdefault("reference", {})[f] = {"ok": True, "records": len(recs),
                                                    "km": recs[-1]["dist_mm"] / 1e6, "km_b": recs[-1]["dist_b_mm"] / 1e6}
            except cpv.ChainError as e:
                c.setdefault("reference", {})[f] = {"ok": False, "bad_index": e.index, "error": str(e)}

    for name, data in files.items():
        with open(os.path.join(files_dir, name), "wb") as fh:
            fh.write(data)
    with open(os.path.join(a.out, "cases.json"), "w") as fh:
        json.dump({"enrolled": enrolled, "cases": cases}, fh, indent=1, ensure_ascii=False)
    os.makedirs(os.path.dirname(a.bundle), exist_ok=True)
    with open(a.bundle, "w") as fh:
        json.dump({"enrolled": enrolled, "cases": cases,
                   "files": {k: base64.b64encode(v).decode() for k, v in files.items()}}, fh)
    for c in cases:
        print(c["key"], c.get("reference", {}))


if __name__ == "__main__":
    main()
